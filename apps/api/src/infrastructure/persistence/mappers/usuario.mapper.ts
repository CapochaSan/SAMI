import {
  EstadoVinculacionDb,
  ProveedorAuthDb,
  RolSistemaDb,
  UsuarioRecord
} from "@prisma/client";
import {
  Email,
  EstadoVinculacion,
  ProveedorAuth,
  RolSistema,
  Usuario
} from "@sami/domain";

export class UsuarioMapper {
  public static aDominio(registro: UsuarioRecord): Usuario {
    return new Usuario({
      id: registro.id,
      email: Email.crear(registro.email),
      passwordHash: registro.passwordHash,
      rol: registro.rol as RolSistema,
      activo: registro.activo,
      esAncianoOPastor: registro.esAncianoOPastor,
      esSuperAdmin: registro.esSuperAdmin,
      personaId: registro.personaId,
      iglesiaId: registro.iglesiaId,
      proveedorAuth: registro.proveedorAuth as ProveedorAuth,
      googleSub: registro.googleSub,
      avatarUrl: registro.avatarUrl,
      estadoVinculacion: registro.estadoVinculacion as EstadoVinculacion,
      creadoEn: registro.creadoEn
    });
  }

  public static aPersistencia(usuario: Usuario) {
    return {
      id: usuario.id,
      email: usuario.email.valor,
      passwordHash: usuario.passwordHash,
      rol: usuario.rol as RolSistemaDb,
      activo: usuario.activo,
      esAncianoOPastor: usuario.esAncianoOPastor,
      esSuperAdmin: usuario.esSuperAdmin,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      proveedorAuth: usuario.proveedorAuth as ProveedorAuthDb,
      googleSub: usuario.googleSub,
      avatarUrl: usuario.avatarUrl,
      estadoVinculacion: usuario.estadoVinculacion as EstadoVinculacionDb
    };
  }
}
