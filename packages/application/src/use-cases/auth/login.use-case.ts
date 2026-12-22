import {
  CredencialesInvalidasError,
  Email,
  EstadoVinculacion,
  InvalidValueObjectError,
  ProveedorAuth,
  RolSistema
} from "@sami/domain";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { ITokenService } from "../../ports/token-service.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";

export interface LoginInput {
  email: string;
  password: string;
}

export interface UsuarioAutenticadoResumen {
  id: string;
  email: string;
  rol: RolSistema;
  activo: boolean;
  esAncianoOPastor: boolean;
  esSuperAdmin: boolean;
  personaId: string | null;
  iglesiaId: string | null;
  proveedorAuth: ProveedorAuth;
  estadoVinculacion: EstadoVinculacion;
  avatarUrl: string | null;
}

export interface LoginOutput {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  usuario: UsuarioAutenticadoResumen;
}

export class LoginUseCase implements UseCase<LoginInput, LoginOutput> {
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService
  ) {}

  public async ejecutar(entrada: LoginInput): Promise<LoginOutput> {
    if (!entrada.password || entrada.password.length === 0) {
      throw new CredencialesInvalidasError();
    }

    let emailVo: Email;
    try {
      emailVo = Email.crear(entrada.email);
    } catch (error) {
      if (error instanceof InvalidValueObjectError) {
        throw new CredencialesInvalidasError();
      }
      throw error;
    }

    const usuario = await this.usuarioRepository.buscarPorEmail(emailVo);
    if (!usuario) {
      throw new CredencialesInvalidasError();
    }

    const passwordValida = await this.passwordHasher.comparar(
      entrada.password,
      usuario.passwordHash
    );
    if (!passwordValida) {
      throw new CredencialesInvalidasError();
    }

    // Reglas de acceso: bloquea usuarios inactivos o con rol MIEMBRO en el MVP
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
