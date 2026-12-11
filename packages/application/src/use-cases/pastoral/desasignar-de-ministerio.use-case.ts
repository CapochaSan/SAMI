import {
  DomainError,
  PermisoDenegadoError,
  RolSistema,
  Seguimiento,
  TipoSeguimiento
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

export interface DesasignarDeMinisterioInput {
  ministerioId: string;
  personaId: string;
  actorUsuarioId: string;
  motivo?: string;
}

export interface DesasignarDeMinisterioOutput {
  ministerioId: string;
  ministerioNombre: string;
  personaId: string;
  personaNombre: string;
  seguimientoAuditoriaId: string;
  mensaje: string;
}

export class DesasignarDeMinisterioUseCase
  implements
    UseCase<DesasignarDeMinisterioInput, DesasignarDeMinisterioOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    input: DesasignarDeMinisterioInput
  ): Promise<DesasignarDeMinisterioOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        input.actorUsuarioId
      );
      if (!actor || !actor.activo) {
        throw new PermisoDenegadoError(
          "Tu usuario no está activo para modificar asignaciones ministeriales."
        );
      }

      if (
        actor.rol !== RolSistema.ADMIN_PASTOR &&
        actor.rol !== RolSistema.LIDER_MINISTERIO
      ) {
        throw new PermisoDenegadoError(
          "Solo un Pastor, Administrador o Líder de Ministerio puede quitar integrantes de un equipo."
        );
      }

      const [ministerio, persona] = await Promise.all([
        repos.ministerioRepository.buscarPorId(input.ministerioId),
        repos.personaRepository.buscarPorId(input.personaId)
      ]);

      if (!ministerio) {
        throw new DomainError(
          "MINISTERIO_NO_ENCONTRADO",
          "No encontramos el ministerio indicado."
        );
      }
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No encontramos a la persona indicada."
        );
      }

      ministerio.desasignarMiembro(persona.id);

      const seguimiento = new Seguimiento({
        personaId: persona.id,
        tipo: TipoSeguimiento.ASIGNACION_MINISTERIO,
        fecha: new Date(),
        autorId: actor.id,
        nota:
          input.motivo?.trim() ||
          `Baja lógica de ${persona.nombreCompleto} en el ministerio "${ministerio.nombre}".`,
        completado: true
      });

      await repos.ministerioRepository.guardar(ministerio);
      await repos.seguimientoRepository.guardar(seguimiento);

      return {
        ministerioId: ministerio.id,
        ministerioNombre: ministerio.nombre,
        personaId: persona.id,
        personaNombre: persona.nombreCompleto,
        seguimientoAuditoriaId: seguimiento.id,
        mensaje: `${persona.nombreCompleto} fue dado de baja del ministerio "${ministerio.nombre}".`
      };
    });
  }
}
