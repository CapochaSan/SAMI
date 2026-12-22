import { AceptarInvitacionSchema } from "@sami/contracts";
import {
  DomainError,
  IInvitacionIglesiaRepository,
  PermisoDenegadoError,
  RolSistema
} from "@sami/domain";
import { ITokenService } from "../../ports/token-service.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { LoginOutput } from "../auth/login.use-case";

export interface AceptarInvitacionInput {
  actorUsuarioId: string;
  token: string;
  ahora?: Date;
}

export class AceptarInvitacionUseCase
  implements UseCase<AceptarInvitacionInput, LoginOutput>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    private readonly tokenService: ITokenService
  ) {}

  public async ejecutar(input: AceptarInvitacionInput): Promise<LoginOutput> {
    const validacion = AceptarInvitacionSchema.safeParse({
      token: input.token
    });
    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "El código de invitación no es válido."
      );
    }

    const usuario = await this.usuarioRepository.buscarPorId(
      input.actorUsuarioId
    );
    if (!usuario || !usuario.activo) {
      throw new PermisoDenegadoError(
        "Tu usuario no está activo para aceptar invitaciones."
      );
    }

    const invitacion = await this.invitacionRepository.buscarPorToken(
      validacion.data.token
    );
    if (!invitacion) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "No encontramos ninguna invitación con ese código. Verificá que esté bien escrito."
      );
    }

    if (!invitacion.emailInvitado.equals(usuario.email)) {
      throw new PermisoDenegadoError(
        "Esta invitación fue emitida para otro correo electrónico."
      );
    }

    const ahora = input.ahora ?? new Date();
    invitacion.aceptar(ahora);

    usuario.vincularAIglesia({
      iglesiaId: invitacion.iglesiaId,
      rol: invitacion.rolAsignado,
      personaId: invitacion.personaIdOpcional,
      esAncianoOPastor: invitacion.rolAsignado === RolSistema.ADMIN_PASTOR
    });

    await this.invitacionRepository.guardar(invitacion);
    await this.usuarioRepository.guardar(usuario);

    const tokens = await this.tokenService.generarTokens({
      sub: usuario.id,
      email: usuario.email.valor,
      rol: usuario.rol,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      estadoVinculacion: usuario.estadoVinculacion,
      esSuperAdmin: usuario.esSuperAdmin
    });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      usuario: {
        id: usuario.id,
        email: usuario.email.valor,
        rol: usuario.rol,
        activo: usuario.activo,
        esAncianoOPastor: usuario.esAncianoOPastor,
        esSuperAdmin: usuario.esSuperAdmin,
        personaId: usuario.personaId,
        iglesiaId: usuario.iglesiaId,
        proveedorAuth: usuario.proveedorAuth,
        estadoVinculacion: usuario.estadoVinculacion,
        avatarUrl: usuario.avatarUrl
      }
    };
  }
}
