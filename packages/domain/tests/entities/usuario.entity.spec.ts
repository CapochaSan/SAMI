import { describe, expect, it } from "vitest";
import {
  DomainError,
  Email,
  PermisoDenegadoError,
  RolSistema,
  Usuario,
  UsuarioInactivoError
} from "../../src";

describe("Entidad Usuario", () => {
  it("crea un usuario activo con acceso habilitado para ADMIN_PASTOR, LIDER_MINISTERIO y SERVIDOR", () => {
    for (const rol of [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]) {
      const usuario = new Usuario({
        email: Email.crear("usuario@iglesia.org"),
        passwordHash: "$2a$10$hashvalido",
        rol,
        activo: true,
        personaId: "persona-1"
      });

      expect(usuario.puedeIniciarSesion()).toBe(true);
      expect(() => usuario.verificarAccesoSistema()).not.toThrow();
    }
  });

  it("bloquea el acceso si el usuario está inactivo con UsuarioInactivoError", () => {
    const usuario = new Usuario({
      email: Email.crear("inactivo@iglesia.org"),
      passwordHash: "$2a$10$hashvalido",
      rol: RolSistema.LIDER_MINISTERIO,
      activo: false
    });

    expect(usuario.puedeIniciarSesion()).toBe(false);
    expect(() => usuario.verificarAccesoSistema()).toThrowError(
      UsuarioInactivoError
    );
  });

  it("bloquea el acceso si el rol es MIEMBRO con PermisoDenegadoError", () => {
    const usuario = new Usuario({
      email: Email.crear("miembro@iglesia.org"),
      passwordHash: "$2a$10$hashvalido",
      rol: RolSistema.MIEMBRO,
      activo: true
    });

    expect(usuario.puedeIniciarSesion()).toBe(false);
    expect(() => usuario.verificarAccesoSistema()).toThrowError(
      PermisoDenegadoError
    );
  });

  it("rechaza crear usuario sin passwordHash", () => {
    expect(
      () =>
        new Usuario({
          email: Email.crear("sinhash@iglesia.org"),
          passwordHash: "   ",
          rol: RolSistema.ADMIN_PASTOR
        })
    ).toThrowError(DomainError);
  });
});
