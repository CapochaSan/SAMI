import { RolSistemaDb, UsuarioRecord } from "@prisma/client";
import { Email, RolSistema, Usuario } from "@sami/domain";

export class UsuarioMapper {
  public static aDominio(registro: UsuarioRecord): Usuario {
    return new Usuario({
      id: registro.id,
      email: Email.crear(registro.email),
      passwordHash: registro.passwordHash,
      rol: registro.rol as RolSistema,
      activo: registro.activo,
      esAncianoOPastor: registro.esAncianoOPastor,
      personaId: registro.personaId,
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
      personaId: usuario.personaId
    };
  }
}
