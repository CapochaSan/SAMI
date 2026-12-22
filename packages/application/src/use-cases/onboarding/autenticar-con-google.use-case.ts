import { LoginGoogleSchema } from "@sami/contracts";
import {
  DomainError,
  Email,
  EstadoVinculacion,
  IInvitacionIglesiaRepository,
  ProveedorAuth,
  RolSistema,
  Usuario
} from "@sami/domain";
import { IGoogleTokenVerifier } from "../../ports/google-token-verifier.port";
import { ITokenService } from "../../ports/token-service.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { LoginOutput } from "../auth/login.use-case";

export interface AutenticarConGoogleInput {
  idToken: string;
  ahora?: Date;
}

export class AutenticarConGoogleUseCase
  implements UseCase<AutenticarConGoogleInput, LoginOutput>
{
  constructor(
    private readonly googleTokenVerifier: IGoogleTokenVerifier,
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    private readonly tokenService: ITokenService
  ) {}

  public async ejecutar(input: AutenticarConGoogleInput): Promise<LoginOutput> {
    const validacion = LoginGoogleSchema.safeParse({ idToken: input.idToken });
    if (!validacion.success) {
      throw new DomainError(
        "CREDENCIALES_INVALIDAS",
        validacion.error.issues[0]?.message ??
          "La credencial de Google no es válida."
      );
    }

    const ahora = input.ahora ?? new Date();
    const perfilGoogle = await this.googleTokenVerifier.verificarIdToken(
      validacion.data.idToken
    );

    const emailVo = Email.crear(perfilGoogle.email);

    let usuario: Usuario | null = null;
    if (this.usuarioRepository.buscarPorGoogleSub) {
      usuario = await this.usuarioRepository.buscarPorGoogleSub(
        perfilGoogle.sub
      );
    }
    if (!usuario) {
      usuario = await this.usuarioRepository.buscarPorEmail(emailVo);
      if (usuario && !usuario.googleSub) {
        usuario.vincularGoogle(perfilGoogle.sub);
      }
      if (usuario && !usuario.avatarUrl && perfilGoogle.picture) {
        usuario.actualizarAvatarUrl(perfilGoogle.picture);
      }
    }

    // Buscar invitación pendiente vigente para auto-vinculación si corresponde
    const invitacionesPendientes =
      await this.invitacionRepository.buscarPendientesPorEmail(emailVo);
    const invitacionVigente = invitacionesPendientes.find((i) =>
      i.estaVigente(ahora)
    );

    if (!usuario) {
      if (invitacionVigente) {
        invitacionVigente.aceptar(ahora);
        await this.invitacionRepository.guardar(invitacionVigente);

        usuario = new Usuario({
          email: emailVo,
          passwordHash: "GOOGLE_OAUTH_SIN_PASSWORD",
          rol: invitacionVigente.rolAsignado,
          activo: true,
          esAncianoOPastor:
            invitacionVigente.rolAsignado === RolSistema.ADMIN_PASTOR,
          personaId: invitacionVigente.personaIdOpcional,
          iglesiaId: invitacionVigente.iglesiaId,
          proveedorAuth: ProveedorAuth.GOOGLE,
          googleSub: perfilGoogle.sub,
          avatarUrl: perfilGoogle.picture ?? null,
          estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
        });
      } else {
        usuario = new Usuario({
          email: emailVo,
          passwordHash: "GOOGLE_OAUTH_SIN_PASSWORD",
          rol: RolSistema.SERVIDOR,
          activo: true,
          esAncianoOPastor: false,
          personaId: null,
          iglesiaId: null,
          proveedorAuth: ProveedorAuth.GOOGLE,
          googleSub: perfilGoogle.sub,
          avatarUrl: perfilGoogle.picture ?? null,
          estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
        });
      }
      await this.usuarioRepository.guardar(usuario);
    } else {
      // Si el usuario ya existía sin iglesia y tiene una invitación pendiente, lo vinculamos
      if (!usuario.tieneIglesiaActiva() && invitacionVigente) {
        invitacionVigente.aceptar(ahora);
        await this.invitacionRepository.guardar(invitacionVigente);
        usuario.vincularAIglesia({
          iglesiaId: invitacionVigente.iglesiaId,
          rol: invitacionVigente.rolAsignado,
          personaId: invitacionVigente.personaIdOpcional,
          esAncianoOPastor:
            invitacionVigente.rolAsignado === RolSistema.ADMIN_PASTOR
        });
      }
      await this.usuarioRepository.guardar(usuario);
    }

    usuario.verificarAccesoSistema();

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
