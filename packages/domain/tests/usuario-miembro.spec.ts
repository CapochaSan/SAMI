import { describe, expect, it } from "vitest";
import {
  Email,
  EstadoVinculacion,
  PermisoDenegadoError,
  RolSistema,
  Usuario,
  UsuarioInactivoError
} from "../src";

describe("Usuario — acceso controlado para RolSistema.MIEMBRO", () => {
  it("permite iniciar sesión a un MIEMBRO activo vinculado a iglesia (ACTIVO_EN_IGLESIA)", () => {
    const u = new Usuario({
      email: Email.crear("miembro@riodevida.org"),
      passwordHash: "hash-valido",
      rol: RolSistema.MIEMBRO,
      activo: true,
      iglesiaId: "ig-1",
      estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
    });

    expect(u.puedeIniciarSesion()).toBe(true);
    expect(() => u.verificarAccesoSistema()).not.toThrow();
  });

  it("bloquea a un MIEMBRO inactivo", () => {
    const u = new Usuario({
      email: Email.crear("inactivo@riodevida.org"),
      passwordHash: "hash-valido",
      rol: RolSistema.MIEMBRO,
      activo: false,
      iglesiaId: "ig-1",
      estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
    });

    expect(u.puedeIniciarSesion()).toBe(false);
    expect(() => u.verificarAccesoSistema()).toThrow(UsuarioInactivoError);
  });

  it("bloquea a un MIEMBRO sin iglesia vinculada (SIN_IGLESIA)", () => {
    const u = new Usuario({
      email: Email.crear("siniglesia@riodevida.org"),
      passwordHash: "hash-valido",
      rol: RolSistema.MIEMBRO,
      activo: true,
      iglesiaId: null,
      estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
    });

    expect(u.puedeIniciarSesion()).toBe(false);
    expect(() => u.verificarAccesoSistema()).toThrow(PermisoDenegadoError);
  });
});
