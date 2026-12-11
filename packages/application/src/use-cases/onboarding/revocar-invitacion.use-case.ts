import {
  DomainError,
  IInvitacionIglesiaRepository,
  PermisoDenegadoError
} from "@sami/domain";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";

export interface RevocarInvitacionInput {
  actorUsuarioId: string;
  invitacionId: string;
}

export interface RevocarInvitacionOutput {
  invitacionId: string;
  estado: string;
  mensaje: string;
}

export class RevocarInvitacionUseCase
  implements UseCase<RevocarInvitacionInput, RevocarInvitacionOutput>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly invitacionRepository: IInvitacionIglesiaRepository
  ) {}

  public async ejecutar(
    input: RevocarInvitacionInput
  ): Promise<RevocarInvitacionOutput> {
    const actor = await this.usuarioRepository.buscarPorId(
      input.actorUsuarioId
    );
    if (!actor || !actor.activo || !actor.esAdminPastor() || !actor.iglesiaId) {
      throw new PermisoDenegadoError(
        "Solo un Pastor o Administrador activo puede revocar invitaciones."
      );
    }

    const invitacion = await this.invitacionRepository.buscarPorId(
      input.invitacionId
    );
    if (!invitacion || invitacion.iglesiaId !== actor.iglesiaId) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "No encontramos la invitación solicitada."
      );
    }

    invitacion.revocar();
    await this.invitacionRepository.guardar(invitacion);

    return {
      invitacionId: invitacion.id,
      estado: invitacion.estado,
      mensaje: `La invitación para ${invitacion.emailInvitado.valor} fue revocada.`
    };
  }
}
