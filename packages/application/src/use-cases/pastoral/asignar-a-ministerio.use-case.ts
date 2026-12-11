import {
  AsignarAMinisterioInput,
  AsignarAMinisterioOutput
} from "@sami/contracts";
import {
  BusinessRuleViolationError,
  DomainError,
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

/**
 * Caso de uso central: Asignación de personas a equipos ministeriales (RN-03 + RN-04).
 * - Valida existencia de Persona, Ministerio y Usuario actor (activo y autorizado).
 * - Si se solicita excepción autorizada, exige estrictamente rol ADMIN_PASTOR y justificación.
 * - Delega las reglas de elegibilidad RN-03 en Ministerio.incorporarMiembro(...).
 * - Persiste asignación y traza auditada RN-04 de forma atómica con IUnitOfWork.
 */
export class AsignarAMinisterioUseCase
  implements UseCase<AsignarAMinisterioInput, AsignarAMinisterioOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: AsignarAMinisterioInput
  ): Promise<AsignarAMinisterioOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );

      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta realizar la asignación."
        );
      }

      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede gestionar equipos ministeriales."
        );
      }

      if (!ROLES_GESTORES_MINISTERIO.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para asignar personas a ministerios."
        );
      }

      const esExcepcion = Boolean(entrada.esExcepcionAutorizada);

      if (esExcepcion) {
        if (actor.rol !== RolSistema.ADMIN_PASTOR) {
          throw new PermisoDenegadoError(
            "Solo un Pastor o Administrador puede autorizar una excepción para sumar a alguien a un ministerio."
          );
        }

        if (
          !entrada.justificacionExcepcion ||
          entrada.justificacionExcepcion.trim().length === 0
        ) {
          throw new BusinessRuleViolationError(
            "RN-03",
            "EXCEPCION_ADMIN_INCOMPLETA",
            "Para autorizar una excepción de ingreso al ministerio debés escribir la justificación pastoral o administrativa."
          );
        }
      }

      const [persona, ministerio] = await Promise.all([
        repos.personaRepository.buscarPorId(entrada.personaId),
        repos.ministerioRepository.buscarPorId(entrada.ministerioId)
      ]);

      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona que querés asignar al ministerio."
        );
      }

      if (!ministerio) {
        throw new DomainError(
          "MINISTERIO_NO_ENCONTRADO",
          "No se encontró el ministerio seleccionado."
        );
      }

      const fechaAsignacion = entrada.fechaAsignacion ?? new Date();

      const asignacion = ministerio.incorporarMiembro(persona, {
        rolEnMinisterio: entrada.rolEnMinisterio as RolEnMinisterio,
        asignadoPorId: actor.id,
        esExcepcionAutorizada: esExcepcion,
        autorizadoPorAdminId: esExcepcion ? actor.id : null,
        justificacionExcepcion: esExcepcion
          ? entrada.justificacionExcepcion ?? null
          : null,
        fechaAsignacion
      });

      const etiquetaRol =
        asignacion.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
          ? "Titular / Líder"
          : asignacion.rolEnMinisterio === RolEnMinisterio.SERVIDOR_COLABORADOR
            ? "Servidor / Colaborador"
            : "Asistente del Ministerio";

      const notaPorDefecto = asignacion.esExcepcionAutorizada
        ? `Asignado/a al ministerio "${ministerio.nombre}" como ${etiquetaRol} mediante excepción autorizada: ${asignacion.justificacionExcepcion}.`
        : `Asignado/a al ministerio "${ministerio.nombre}" como ${etiquetaRol}.`;

      const seguimientoAuditoria = new Seguimiento({
        personaId: persona.id,
        tipo: TipoSeguimiento.ASIGNACION_MINISTERIO,
        fecha: asignacion.fechaAsignacion,
        autorId: actor.id,
        nota: entrada.notaAuditoria?.trim() || notaPorDefecto,
        estadoAnterior: persona.estado,
        estadoNuevo: persona.estado,
        completado: true,
        fechaCompletado: asignacion.fechaAsignacion
      });

      persona.adjuntarSeguimiento(seguimientoAuditoria);

      await repos.ministerioRepository.guardar(ministerio);
      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimientoAuditoria);

      return {
        ministerioId: ministerio.id,
        ministerioNombre: ministerio.nombre,
        personaId: persona.id,
        personaNombreCompleto: persona.nombreCompleto,
        rolEnMinisterio: asignacion.rolEnMinisterio,
        esExcepcionAutorizada: asignacion.esExcepcionAutorizada,
        justificacionExcepcion: asignacion.justificacionExcepcion,
        fechaAsignacion: asignacion.fechaAsignacion.toISOString(),
        seguimientoId: seguimientoAuditoria.id,
        mensaje: asignacion.esExcepcionAutorizada
          ? `${persona.nombreCompleto} fue sumado/a al ministerio "${ministerio.nombre}" mediante excepción autorizada.`
          : `${persona.nombreCompleto} fue asignado/a correctamente al ministerio "${ministerio.nombre}".`
      };
    });
  }
}
