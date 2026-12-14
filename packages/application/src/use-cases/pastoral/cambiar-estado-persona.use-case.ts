import {
  ActualizarDisciplinaPersonaDto,
  CambiarEstadoPersonaDto,
  EstadoPersonaDto
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
  PermisoDenegadoError,
  RolSistema,
  TipoIncorporacion,
  UsuarioInactivoError,
  esEstadoSalida
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { IServicioCelulaGateway } from "../../ports/servicio-celula.gateway";
import { UseCase } from "../../use-case.interface";

const ROLES_CAMBIO_ESTADO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

export interface CambiarEstadoPersonaInput {
  personaId: string;
  actorUsuarioId: string;
  datos: CambiarEstadoPersonaDto;
}

export interface CambiarEstadoPersonaOutput {
  personaId: string;
  nombreCompleto: string;
  estadoAnterior: EstadoPersonaDto;
  estadoActual: EstadoPersonaDto;
  estadoNombreLegible: string;
  seguimientoId: string;
  ministeriosCerrados: string[];
  mensaje: string;
}

/**
 * Ejecuta cualquier transición permitida del ciclo de vida de 7 estados de Persona
 * respetando el Patrón State, RN-02, RN-04 y cerrando automáticamente las asignaciones
 * activas en ministerios cuando la persona pasa a un estado de salida
 * (INACTIVO, TRASLADADO o FALLECIDO).
 */
export class CambiarEstadoPersonaUseCase
  implements UseCase<CambiarEstadoPersonaInput, CambiarEstadoPersonaOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: CambiarEstadoPersonaInput
  ): Promise<CambiarEstadoPersonaOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta cambiar el estado."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede modificar estados."
        );
      }
      if (!ROLES_CAMBIO_ESTADO.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Solo Pastores/Administradores o Líderes de Ministerio pueden cambiar el estado de una persona."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona solicitada."
        );
      }

      const estadoAnterior = persona.estado;
      const destino = entrada.datos.destino as EstadoPersona;

      const seguimiento =
        destino === EstadoPersona.MIEMBRO_BAUTIZADO &&
        estadoAnterior !== EstadoPersona.INACTIVO
          ? persona.promoverAMiembro({
              tipoIncorporacion:
                (entrada.datos.tipoIncorporacion as TipoIncorporacion) ??
                TipoIncorporacion.BAUTISMO_LOCAL,
              fechaBautismo: entrada.datos.fechaBautismo ?? null,
              aprobadorId: actor.id,
              notaPastoral: entrada.datos.nota,
              iglesiaOrigen: entrada.datos.iglesiaOrigen ?? null
            })
          : persona.transicionarEstado({
              destino,
              autorId: actor.id,
              nota: entrada.datos.nota,
              fechaBautismo: entrada.datos.fechaBautismo ?? undefined,
              bautismoAprobadoPorId:
                destino === EstadoPersona.MIEMBRO_BAUTIZADO
                  ? actor.id
                  : undefined
            });

      const ministeriosCerrados: string[] = [];

      if (esEstadoSalida(destino)) {
        const ministerios = await repos.ministerioRepository.listarActivos();
        for (const ministerio of ministerios) {
          if (ministerio.tieneIntegranteActivo(persona.id)) {
            ministerio.desasignarMiembro(persona.id);
            await repos.ministerioRepository.guardar(ministerio);
            ministeriosCerrados.push(ministerio.nombre);
          }
        }
      }

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimiento);

      const detalleCierre =
        ministeriosCerrados.length > 0
          ? ` Se cerraron automáticamente ${ministeriosCerrados.length} asignación(es) activa(s) en ministerios.`
          : "";

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        estadoAnterior,
        estadoActual: persona.estado,
        estadoNombreLegible: persona.estadoNombreLegible,
        seguimientoId: seguimiento.id,
        ministeriosCerrados,
        mensaje: `Estado actualizado: ${persona.nombreCompleto} ahora figura como ${persona.estadoNombreLegible}.${detalleCierre}`
      };
    });
  }
}

export interface ActualizarDisciplinaPersonaInput {
  personaId: string;
  actorUsuarioId: string;
  datos: ActualizarDisciplinaPersonaDto;
}

export interface ActualizarDisciplinaPersonaOutput {
  personaId: string;
  enDisciplina: boolean;
  fechaInicioDisciplina: string | null;
  motivoDisciplina: string | null;
  ministeriosCerrados: string[];
  ministeriosSuspendidos: string[];
  ministeriosRestaurados: string[];
  celulasAfectadas: number;
  celulasRestauradas: number;
  mensaje: string;
}

/**
 * Gestiona la situación pastoral de disciplina (exclusivo para ADMIN_PASTOR / Ancianos):
 * - Solo aplica a MIEMBRO_BAUTIZADO (regla de dominio).
 * - Al activar: suspende (reversible) o finaliza (definitivo) únicamente las asignaciones de
 *   SERVICIO (Siervo/Encargado en ministerios, Encargado en células). Nunca toca Asistentes.
 * - Al levantar: exige nota de restauración y restaura opcionalmente el servicio suspendido.
 */
export class ActualizarDisciplinaPersonaUseCase
  implements
    UseCase<ActualizarDisciplinaPersonaInput, ActualizarDisciplinaPersonaOutput>
{
  constructor(
    private readonly unitOfWork: IUnitOfWork,
    private readonly servicioCelula?: IServicioCelulaGateway
  ) {}

  public async ejecutar(
    entrada: ActualizarDisciplinaPersonaInput
  ): Promise<ActualizarDisciplinaPersonaOutput> {
    const resultado = await this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario responsable."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError();
      }
      if (
        actor.rol !== RolSistema.ADMIN_PASTOR &&
        !actor.esAncianoOPastor
      ) {
        throw new PermisoDenegadoError(
          "La situación pastoral de disciplina es exclusiva para Pastores y Ancianos."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona solicitada."
        );
      }

      persona.actualizarDisciplinaPastoral({
        enDisciplina: entrada.datos.enDisciplina,
        motivoDisciplina: entrada.datos.motivoDisciplina ?? null,
        fechaInicioDisciplina: entrada.datos.fechaInicioDisciplina ?? null,
        notaLevantamiento: entrada.datos.notaLevantamiento ?? null,
        autorId: actor.id
      });

      const ministeriosCerrados: string[] = [];
      const ministeriosSuspendidos: string[] = [];
      const ministeriosRestaurados: string[] = [];

      // Compatibilidad: el flag legado equivale a "FINALIZAR".
      const accion =
        entrada.datos.accionServicio !== "NINGUNA"
          ? entrada.datos.accionServicio
          : entrada.datos.cerrarAsignacionesActivas
            ? "FINALIZAR"
            : "NINGUNA";

      if (entrada.datos.enDisciplina && accion !== "NINGUNA") {
        const ministerios = await repos.ministerioRepository.listarActivos();
        for (const ministerio of ministerios) {
          if (accion === "SUSPENDER") {
            if (ministerio.suspenderServicioPorDisciplina(persona.id)) {
              await repos.ministerioRepository.guardar(ministerio);
              ministeriosSuspendidos.push(ministerio.nombre);
            }
          } else if (ministerio.finalizarServicioPorDisciplina(persona.id)) {
            await repos.ministerioRepository.guardar(ministerio);
            ministeriosCerrados.push(ministerio.nombre);
          }
        }
      }

      if (!entrada.datos.enDisciplina && entrada.datos.restaurarServicios) {
        const ministerios = await repos.ministerioRepository.listarActivos();
        for (const ministerio of ministerios) {
          if (ministerio.restaurarServicioSuspendido(persona.id)) {
            await repos.ministerioRepository.guardar(ministerio);
            ministeriosRestaurados.push(ministerio.nombre);
          }
        }
      }

      await repos.personaRepository.guardar(persona);

      return {
        persona,
        accion,
        ministeriosCerrados,
        ministeriosSuspendidos,
        ministeriosRestaurados
      };
    });

    const { persona, accion } = resultado;
    let celulasAfectadas = 0;
    let celulasRestauradas = 0;
    if (this.servicioCelula) {
      if (entrada.datos.enDisciplina) {
        if (accion === "SUSPENDER") {
          celulasAfectadas = await this.servicioCelula.suspenderServicio(
            persona.id
          );
        } else if (accion === "FINALIZAR") {
          celulasAfectadas = await this.servicioCelula.finalizarServicio(
            persona.id
          );
        }
      } else if (entrada.datos.restaurarServicios) {
        celulasRestauradas = await this.servicioCelula.restaurarServicio(
          persona.id
        );
      }
    }

    return {
      personaId: persona.id,
      enDisciplina: persona.enDisciplina,
      fechaInicioDisciplina:
        persona.fechaInicioDisciplina?.toISOString() ?? null,
      motivoDisciplina: persona.motivoDisciplina,
      ministeriosCerrados: resultado.ministeriosCerrados,
      ministeriosSuspendidos: resultado.ministeriosSuspendidos,
      ministeriosRestaurados: resultado.ministeriosRestaurados,
      celulasAfectadas,
      celulasRestauradas,
      mensaje: persona.enDisciplina
        ? `Situación pastoral de disciplina registrada para ${persona.nombreCompleto}.`
        : `Se levantó la situación pastoral de disciplina para ${persona.nombreCompleto}.`
    };
  }
}
