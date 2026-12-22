import {
  DomainError,
  Email,
  IPersonaRepository,
  PermisoDenegadoError,
  RolSistema,
  Usuario
} from "@sami/domain";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";
import { UseCase } from "../../use-case.interface";
import { UsuarioAutenticadoResumen } from "./login.use-case";

const MIN_LONGITUD_PASSWORD = 8;

export interface RegistrarUsuarioInput {
  solicitanteRol: RolSistema;
  email: string;
  password: string;
  rol: RolSistema;
  personaId?: string | null;
  activo?: boolean;
}

export class RegistrarUsuarioUseCase
  implements UseCase<RegistrarUsuarioInput, UsuarioAutenticadoResumen>
{
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly personaRepository: IPersonaRepository,
    private readonly passwordHasher: IPasswordHasher
  ) {}

  public async ejecutar(
    entrada: RegistrarUsuarioInput
  ): Promise<UsuarioAutenticadoResumen> {
    if (entrada.solicitanteRol !== RolSistema.ADMIN_PASTOR) {
      throw new PermisoDenegadoError(
        "Solo un Pastor o Administrador puede registrar nuevos usuarios en el sistema."
      );
    }

    const emailVo = Email.crear(entrada.email);

    if (
      typeof entrada.password !== "string" ||
      entrada.password.length < MIN_LONGITUD_PASSWORD
    ) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        `La contraseña debe tener al menos ${MIN_LONGITUD_PASSWORD} caracteres.`
      );
    }

    const existentePorEmail =
      await this.usuarioRepository.buscarPorEmail(emailVo);
    if (existentePorEmail) {
      throw new DomainError(
        "EMAIL_DUPLICADO",
        "Ya existe un usuario registrado con ese correo electrónico."
      );
    }

    const personaIdNormalizado = entrada.personaId?.trim() || null;

    if (personaIdNormalizado) {
      const persona =
        await this.personaRepository.buscarPorId(personaIdNormalizado);
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "La persona indicada para vincular al usuario no existe."
        );
      }

      const usuarioVinculado =
        await this.usuarioRepository.buscarPorPersonaId(personaIdNormalizado);
      if (usuarioVinculado) {
        throw new DomainError(
          "USUARIO_INVALIDO",
          "La persona indicada ya tiene una cuenta de usuario asociada."
        );
      }
    }

    const passwordHash = await this.passwordHasher.hash(entrada.password);

    const usuario = new Usuario({
      email: emailVo,
      passwordHash,
      rol: entrada.rol,
      activo: entrada.activo ?? true,
      personaId: personaIdNormalizado
    });

    await this.usuarioRepository.guardar(usuario);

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
