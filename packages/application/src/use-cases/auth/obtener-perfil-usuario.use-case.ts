import { CredencialesInvalidasError } from "@sami/domain";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { UsuarioAutenticadoResumen } from "./login.use-case";

export interface ObtenerPerfilUsuarioInput {
  usuarioId: string;
}

export class ObtenerPerfilUsuarioUseCase
  implements UseCase<ObtenerPerfilUsuarioInput, UsuarioAutenticadoResumen>
{
  constructor(private readonly usuarioRepository: IUsuarioRepository) {}

  public async ejecutar(
    entrada: ObtenerPerfilUsuarioInput
  ): Promise<UsuarioAutenticadoResumen> {
    const usuario = await this.usuarioRepository.buscarPorId(entrada.usuarioId);

    if (!usuario) {
      throw new CredencialesInvalidasError(
        "Tu sesión ya no es válida. Por favor, volvé a iniciar sesión."
      );
    }

    usuario.verificarAccesoSistema();

    return {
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
    };
  }
}
