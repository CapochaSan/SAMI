import { InicializarIglesiaSchema } from "@sami/contracts";
import {
  DomainError,
  Iglesia,
  IIglesiaRepository,
  PermisoDenegadoError,
  RolSistema
} from "@sami/domain";
import { ITokenService } from "../../ports/token-service.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { LoginOutput } from "../auth/login.use-case";

export interface InicializarNuevaIglesiaInput {
  actorUsuarioId: string;
  nombre: string;
  localidad?: string;
}

export interface InicializarNuevaIglesiaOutput extends LoginOutput {
  iglesia: {
    id: string;
    nombre: string;
    localidad: string;
  };
}

export class InicializarNuevaIglesiaUseCase
  implements
    UseCase<InicializarNuevaIglesiaInput, InicializarNuevaIglesiaOutput>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly iglesiaRepository: IIglesiaRepository,
    private readonly tokenService: ITokenService
  ) {}

  public async ejecutar(
    input: InicializarNuevaIglesiaInput
  ): Promise<InicializarNuevaIglesiaOutput> {
    const validacion = InicializarIglesiaSchema.safeParse({
      nombre: input.nombre,
      localidad: input.localidad
    });
    if (!validacion.success) {
      throw new DomainError(
        "VALOR_INVALIDO",
        validacion.error.issues[0]?.message ??
          "Por favor, revisá los datos de tu iglesia."
      );
    }

    const usuario = await this.usuarioRepository.buscarPorId(
      input.actorUsuarioId
    );
    if (!usuario || !usuario.activo) {
      throw new PermisoDenegadoError(
        "Tu usuario no está activo para registrar una iglesia."
      );
    }

    if (usuario.tieneIglesiaActiva()) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Tu cuenta ya se encuentra vinculada a una iglesia activa."
      );
    }

    const iglesia = new Iglesia({
      nombre: validacion.data.nombre,
      localidad: validacion.data.localidad
    });

    await this.iglesiaRepository.guardar(iglesia);

    usuario.vincularAIglesia({
      iglesiaId: iglesia.id,
      rol: RolSistema.ADMIN_PASTOR,
      esAncianoOPastor: true
    });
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
      },
      iglesia: {
        id: iglesia.id,
        nombre: iglesia.nombre,
        localidad: iglesia.localidad
      }
    };
  }
}
