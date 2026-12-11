import { CrearInvitacionSchema, InvitacionResumenDto } from "@sami/contracts";
import {
  DomainError,
  Email,
  generarIdDominio,
  IIglesiaRepository,
  IInvitacionIglesiaRepository,
  InvitacionIglesia,
  IPersonaRepository,
  PermisoDenegadoError,
  RolSistema
} from "@sami/domain";
import { INotificationStrategy } from "../../ports/notification-strategy.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";

export interface InvitarUsuarioAIglesiaInput {
  actorUsuarioId: string;
  emailInvitado: string;
  rolAsignado: RolSistema;
  personaIdOpcional?: string | null;
  urlBaseWeb?: string;
  ahora?: Date;
}

const DIAS_VALIDEZ_INVITACION = 7;

export class InvitarUsuarioAIglesiaUseCase
  implements UseCase<InvitarUsuarioAIglesiaInput, InvitacionResumenDto>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly iglesiaRepository: IIglesiaRepository,
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    private readonly personaRepository: IPersonaRepository,
    private readonly notificationStrategy: INotificationStrategy
  ) {}

  public async ejecutar(
    input: InvitarUsuarioAIglesiaInput
  ): Promise<InvitacionResumenDto> {
    const validacion = CrearInvitacionSchema.safeParse({
      emailInvitado: input.emailInvitado,
      rolAsignado: input.rolAsignado,
      personaIdOpcional: input.personaIdOpcional
    });
    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Los datos de la invitación no son válidos."
      );
    }

    const actor = await this.usuarioRepository.buscarPorId(
      input.actorUsuarioId
    );
    if (!actor || !actor.activo || !actor.esAdminPastor()) {
      throw new PermisoDenegadoError(
        "Solo un Pastor o Administrador activo puede enviar invitaciones."
      );
    }

    if (!actor.iglesiaId) {
      throw new PermisoDenegadoError(
        "Tu cuenta debe estar vinculada a una iglesia activa para enviar invitaciones."
      );
    }

    const iglesia = await this.iglesiaRepository.buscarPorId(actor.iglesiaId);
    if (!iglesia) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "No encontramos la iglesia asociada a tu cuenta."
      );
    }

    if (validacion.data.personaIdOpcional) {
      const persona = await this.personaRepository.buscarPorId(
        validacion.data.personaIdOpcional
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "La persona seleccionada para vincular no existe en el directorio."
        );
      }
    }

    const ahora = input.ahora ?? new Date();
    const emailInvitadoVo = Email.crear(validacion.data.emailInvitado);
    const token = `inv-${generarIdDominio().replace(/-/g, "").slice(0, 20)}`;
    const fechaExpiracion = new Date(
      ahora.getTime() + DIAS_VALIDEZ_INVITACION * 24 * 60 * 60 * 1000
    );

    const invitacion = new InvitacionIglesia({
      emailInvitado: emailInvitadoVo,
      iglesiaId: iglesia.id,
      rolAsignado: validacion.data.rolAsignado as RolSistema,
      personaIdOpcional: validacion.data.personaIdOpcional ?? null,
      invitadoPorUsuarioId: actor.id,
      token,
      fechaExpiracion,
      creadoEn: ahora
    });

    await this.invitacionRepository.guardar(invitacion);

    const baseWeb = (input.urlBaseWeb ?? "http://localhost:3000").replace(
      /\/+$/,
      ""
    );
    const enlaceAceptacion = `${baseWeb}/login?invitacion=${encodeURIComponent(invitacion.token)}`;

    if (this.notificationStrategy.enviarInvitacionIglesia) {
      await this.notificationStrategy.enviarInvitacionIglesia({
        emailDestino: invitacion.emailInvitado.valor,
        nombreIglesia: iglesia.nombre,
        rolAsignado: invitacion.rolAsignado,
        token: invitacion.token,
        enlaceAceptacion
      });
    }

    return {
      id: invitacion.id,
      emailInvitado: invitacion.emailInvitado.valor,
      iglesiaId: invitacion.iglesiaId,
      iglesiaNombre: iglesia.nombre,
      rolAsignado: invitacion.rolAsignado,
      personaIdOpcional: invitacion.personaIdOpcional,
      token: invitacion.token,
      estado: invitacion.estado,
      fechaExpiracion: invitacion.fechaExpiracion.toISOString(),
      creadoEn: invitacion.creadoEn.toISOString(),
      enlaceAceptacion
    };
  }
}
