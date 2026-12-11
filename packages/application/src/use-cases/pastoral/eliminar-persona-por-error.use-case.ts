import {
  DomainError,
  PermisoDenegadoError,
  RolSistema,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

export interface EliminarPersonaPorErrorInput {
  personaId: string;
  actorUsuarioId: string;
  motivo: string;
}

export interface EliminarPersonaPorErrorOutput {
  personaId: string;
  nombreCompleto: string;
  motivo: string;
  mensaje: string;
}

/**
 * Eliminación lógica auditada de una Persona cargada por error (solo ADMIN_PASTOR).
 * Exige nota obligatoria (RN-04), libera asignaciones activas en ministerios y familia,
 * y oculta el registro de listados, búsquedas y estadísticas conservando la trazabilidad.
 */
export class EliminarPersonaPorErrorUseCase
  implements
    UseCase<EliminarPersonaPorErrorInput, EliminarPersonaPorErrorOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: EliminarPersonaPorErrorInput
  ): Promise<EliminarPersonaPorErrorOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que solicita la eliminación."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta está inactiva y no puede eliminar registros."
        );
      }
      if (actor.rol !== RolSistema.ADMIN_PASTOR) {
        throw new PermisoDenegadoError(
          "Solo un Pastor o Administrador puede eliminar registros cargados por error."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona que querés eliminar."
        );
      }

      const seguimiento = persona.marcarEliminadaPorError({
        actorId: actor.id,
        motivo: entrada.motivo
      });

      // Baja lógica de asignaciones ministeriales activas si tuviera
      const ministerios = await repos.ministerioRepository.listarActivos();
      for (const ministerio of ministerios) {
        if (ministerio.tieneIntegranteActivo(persona.id)) {
          ministerio.desasignarMiembro(persona.id);
          await repos.ministerioRepository.guardar(ministerio);
        }
      }

      // Quitar de grupo familiar si pertenecía a uno
      const familia = await repos.grupoFamiliarRepository.buscarPorPersonaId(
        persona.id
      );
      if (familia && familia.tieneIntegrante(persona.id)) {
        familia.quitarIntegrante(persona.id);
        if (familia.integrantes.length === 0) {
          await repos.grupoFamiliarRepository.eliminar(familia.id);
        } else {
          await repos.grupoFamiliarRepository.guardar(familia);
        }
      }

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimiento);

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        motivo: persona.motivoEliminacion ?? entrada.motivo.trim(),
        mensaje: `El registro de ${persona.nombreCompleto} fue eliminado con trazabilidad auditada.`
      };
    });
  }
}
