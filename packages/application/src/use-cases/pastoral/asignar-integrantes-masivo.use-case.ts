import {
  AsignacionMasivaMinisterioInput,
  AsignacionMasivaMinisterioOutput,
  PersonaAsignadaMasivaItem,
  PersonaOmitidaMasivaItem
} from "@sami/contracts";
import {
  BusinessRuleViolationError,
  DomainError,
  normalizarRolEnMinisterio,
  PermisoDenegadoError,
  RolEnMinisterio,
  RolSistema,
  Seguimiento,
  TipoSeguimiento,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_GESTORES_MINISTERIO: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

function etiquetaRolMinisterio(rol: RolEnMinisterio): string {
  switch (rol) {
    case RolEnMinisterio.TITULAR_LIDER:
      return "Titular / Líder";
    case RolEnMinisterio.SERVIDOR_COLABORADOR:
      return "Servidor / Colaborador";
    case RolEnMinisterio.ASISTENTE_MINISTERIO:
      return "Asistente del Ministerio";
  }
}

/**
 * Asignación masiva de integrantes a un ministerio con 3 niveles de rol (RN-03 + RN-04).
 * Ejecuta dentro de IUnitOfWork, aplica las reglas de dominio persona por persona
 * e informa claramente cuántos fueron asignados y si alguno fue omitido por RN-03.
 */
export class AsignarIntegrantesMasivoUseCase
  implements
    UseCase<AsignacionMasivaMinisterioInput, AsignacionMasivaMinisterioOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: AsignacionMasivaMinisterioInput
  ): Promise<AsignacionMasivaMinisterioOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta realizar la asignación masiva."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede gestionar equipos ministeriales."
        );
      }
      if (!ROLES_GESTORES_MINISTERIO.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para asignar integrantes a ministerios."
        );
      }

      const esExcepcion = Boolean(entrada.esExcepcionAutorizada);
      if (esExcepcion) {
        if (actor.rol !== RolSistema.ADMIN_PASTOR) {
          throw new PermisoDenegadoError(
            "Solo un Pastor o Administrador puede autorizar excepciones de ingreso al ministerio."
          );
        }
        if (
          !entrada.justificacionExcepcion ||
          entrada.justificacionExcepcion.trim().length < 5
        ) {
          throw new BusinessRuleViolationError(
            "RN-03",
            "EXCEPCION_ADMIN_INCOMPLETA",
            "Para autorizar una excepción masiva debés escribir brevemente la justificación."
          );
        }
      }

      const ministerio = await repos.ministerioRepository.buscarPorId(
        entrada.ministerioId
      );
      if (!ministerio) {
        throw new DomainError(
          "MINISTERIO_NO_ENCONTRADO",
          "No se encontró el ministerio seleccionado."
        );
      }

      const rolNormalizado = normalizarRolEnMinisterio(entrada.rolEnMinisterio);
      const idsUnicos = [...new Set(entrada.personaIds)];
      const fechaAsignacion = entrada.fechaAsignacion ?? new Date();

      const asignados: PersonaAsignadaMasivaItem[] = [];
      const omitidos: PersonaOmitidaMasivaItem[] = [];
      const seguimientosNuevos: Seguimiento[] = [];

      for (const personaId of idsUnicos) {
        const persona = await repos.personaRepository.buscarPorId(personaId);
        if (!persona) {
          omitidos.push({
            personaId,
            nombreCompleto: "Persona no encontrada",
            motivo: "El registro de esta persona no existe en el directorio."
          });
          continue;
        }

        try {
          const asig = ministerio.incorporarMiembro(persona, {
            rolEnMinisterio: rolNormalizado,
            asignadoPorId: actor.id,
            esExcepcionAutorizada: esExcepcion,
            autorizadoPorAdminId: esExcepcion ? actor.id : null,
            justificacionExcepcion: esExcepcion
              ? entrada.justificacionExcepcion ?? null
              : null,
            fechaAsignacion
          });

          const etiqueta = etiquetaRolMinisterio(asig.rolEnMinisterio);
          const nota = asig.esExcepcionAutorizada
            ? `Asignado/a al ministerio "${ministerio.nombre}" como ${etiqueta} mediante excepción autorizada: ${asig.justificacionExcepcion}.`
            : `Asignado/a al ministerio "${ministerio.nombre}" como ${etiqueta}.`;

          const seg = new Seguimiento({
            personaId: persona.id,
            tipo: TipoSeguimiento.ASIGNACION_MINISTERIO,
            fecha: asig.fechaAsignacion,
            autorId: actor.id,
            nota,
            estadoAnterior: persona.estado,
            estadoNuevo: persona.estado,
            completado: true,
            fechaCompletado: asig.fechaAsignacion
          });

          persona.adjuntarSeguimiento(seg);
          seguimientosNuevos.push(seg);
          await repos.personaRepository.guardar(persona);

          asignados.push({
            personaId: persona.id,
            nombreCompleto: persona.nombreCompleto,
            rolEnMinisterio: asig.rolEnMinisterio,
            esExcepcionAutorizada: asig.esExcepcionAutorizada
          });
        } catch (err) {
          const motivo =
            err instanceof Error
              ? err.message
              : "No cumple los requisitos RN-03 para este rol.";
          omitidos.push({
            personaId: persona.id,
            nombreCompleto: persona.nombreCompleto,
            motivo
          });
        }
      }

      if (asignados.length > 0) {
        await repos.ministerioRepository.guardar(ministerio);
        for (const seg of seguimientosNuevos) {
          await repos.seguimientoRepository.guardar(seg);
        }
      }

      const mensaje =
        asignados.length > 0 && omitidos.length === 0
          ? `¡Listo! Se asignaron ${asignados.length} persona(s) a "${ministerio.nombre}" como ${etiquetaRolMinisterio(rolNormalizado)}.`
          : asignados.length > 0 && omitidos.length > 0
            ? `Se asignaron ${asignados.length} persona(s) a "${ministerio.nombre}" y ${omitidos.length} fue(ron) omitida(s) por reglas RN-03.`
            : `No se pudo asignar ninguna de las ${omitidos.length} persona(s) seleccionadas por reglas RN-03.`;

      return {
        ministerioId: ministerio.id,
        ministerioNombre: ministerio.nombre,
        rolEnMinisterio: rolNormalizado,
        totalSolicitados: idsUnicos.length,
        totalAsignados: asignados.length,
        totalOmitidos: omitidos.length,
        asignados,
        omitidos,
        mensaje
      };
    });
  }
}
