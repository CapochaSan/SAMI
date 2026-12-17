import {
  DomainError,
  PermisoDenegadoError,
  RolSistema,
  Usuario,
  UsuarioInactivoError,
  esRolAdminTecnico
} from "@sami/domain";
import { IPasswordHasher } from "../../ports/password-hasher.port";
import { IUsuarioRepository } from "../../ports/usuario.repository";

export interface AdministrarUsuarioResultado {
  id: string;
  email: string;
  rol: RolSistema;
  activo: boolean;
  esAncianoOPastor: boolean;
  mensaje: string;
}

/**
 * Administración de usuarios por parte de un ADMIN_PASTOR:
 * - Resetear contraseña temporal
 * - Activar / desactivar estado de la cuenta
 * - Asignar / cambiar rol y habilitación de consejería (esAncianoOPastor)
 */
export class AdministrarUsuarioUseCase {
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly passwordHasher: IPasswordHasher
  ) {}

  private async validarAdminYObjetivo(
    actorUsuarioId: string,
    objetivoUsuarioId: string
  ): Promise<{ actor: Usuario; objetivo: Usuario }> {
    const actor = await this.usuarioRepository.buscarPorId(actorUsuarioId);
    if (!actor) {
      throw new PermisoDenegadoError(
        "No se encontró el usuario administrador que solicita la operación."
      );
    }
    if (!actor.activo) {
      throw new UsuarioInactivoError();
    }
    if (!esRolAdminTecnico(actor.rol)) {
      throw new PermisoDenegadoError(
        "Solo un Administrador o Pastor autorizado puede administrar cuentas de usuario."
      );
    }

    const objetivo =
      await this.usuarioRepository.buscarPorId(objetivoUsuarioId);
    if (!objetivo) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "No se encontró el usuario indicado."
      );
    }

    if (
      actor.iglesiaId &&
      objetivo.iglesiaId &&
      actor.iglesiaId !== objetivo.iglesiaId
    ) {
      throw new PermisoDenegadoError(
        "No tenés permisos para administrar cuentas de otra iglesia."
      );
    }

    return { actor, objetivo };
  }

  public async resetearPassword(params: {
    actorUsuarioId: string;
    objetivoUsuarioId: string;
    nuevaPassword: string;
  }): Promise<AdministrarUsuarioResultado> {
    const { objetivo } = await this.validarAdminYObjetivo(
      params.actorUsuarioId,
      params.objetivoUsuarioId
    );

    const hash = await this.passwordHasher.hash(params.nuevaPassword);
    objetivo.actualizarPasswordHash(hash);
    await this.usuarioRepository.guardar(objetivo);

    return {
      id: objetivo.id,
      email: objetivo.email.valor,
      rol: objetivo.rol,
      activo: objetivo.activo,
      esAncianoOPastor: objetivo.esAncianoOPastor,
      mensaje: `Contraseña actualizada correctamente para ${objetivo.email.valor}.`
    };
  }

  public async cambiarEstado(params: {
    actorUsuarioId: string;
    objetivoUsuarioId: string;
    activo: boolean;
  }): Promise<AdministrarUsuarioResultado> {
    const { actor, objetivo } = await this.validarAdminYObjetivo(
      params.actorUsuarioId,
      params.objetivoUsuarioId
    );

    if (actor.id === objetivo.id && !params.activo) {
      throw new PermisoDenegadoError(
        "No podés desactivar tu propia cuenta mientras estás conectado."
      );
    }

    if (params.activo) {
      objetivo.activar();
    } else {
      objetivo.desactivar();
    }

    await this.usuarioRepository.guardar(objetivo);

    return {
      id: objetivo.id,
      email: objetivo.email.valor,
      rol: objetivo.rol,
      activo: objetivo.activo,
      esAncianoOPastor: objetivo.esAncianoOPastor,
      mensaje: params.activo
        ? `La cuenta de ${objetivo.email.valor} fue reactivada.`
        : `La cuenta de ${objetivo.email.valor} fue desactivada y ya no podrá ingresar.`
    };
  }

  public async actualizarRol(params: {
    actorUsuarioId: string;
    objetivoUsuarioId: string;
    rol: RolSistema;
    esAncianoOPastor?: boolean;
  }): Promise<AdministrarUsuarioResultado> {
    const { actor, objetivo } = await this.validarAdminYObjetivo(
      params.actorUsuarioId,
      params.objetivoUsuarioId
    );

    if (actor.id === objetivo.id && !esRolAdminTecnico(params.rol)) {
      throw new PermisoDenegadoError(
        "No podés quitarte el rol de Administrador a vos mismo."
      );
    }

    objetivo.cambiarRol(params.rol);
    if (params.esAncianoOPastor !== undefined) {
      objetivo.actualizarHabilitacionPastoral(params.esAncianoOPastor);
    } else if (params.rol === RolSistema.ADMIN_SISTEMA) {
      objetivo.actualizarHabilitacionPastoral(false);
    } else if (
      params.rol === RolSistema.ADMIN_PASTOR ||
      params.rol === RolSistema.PASTOR_ANCIANO
    ) {
      objetivo.actualizarHabilitacionPastoral(true);
    }

    await this.usuarioRepository.guardar(objetivo);

    return {
      id: objetivo.id,
      email: objetivo.email.valor,
      rol: objetivo.rol,
      activo: objetivo.activo,
      esAncianoOPastor: objetivo.esAncianoOPastor,
      mensaje: `Permisos actualizados correctamente para ${objetivo.email.valor}.`
    };
  }
}
