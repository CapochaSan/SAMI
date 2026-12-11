import { beforeEach, describe, expect, it } from "vitest";
import {
  CredencialesInvalidasError,
  Email,
  PermisoDenegadoError,
  RolSistema,
  Usuario,
  UsuarioInactivoError
} from "@sami/domain";
import { LoginUseCase } from "../../src";
import {
  FakePasswordHasher,
  FakeTokenService,
  InMemoryUsuarioRepository
} from "../helpers/in-memory-auth.fakes";

describe("LoginUseCase", () => {
  let usuarioRepo: InMemoryUsuarioRepository;
  let passwordHasher: FakePasswordHasher;
  let tokenService: FakeTokenService;
  let loginUseCase: LoginUseCase;

  beforeEach(() => {
    usuarioRepo = new InMemoryUsuarioRepository();
    passwordHasher = new FakePasswordHasher();
    tokenService = new FakeTokenService();
    loginUseCase = new LoginUseCase(usuarioRepo, passwordHasher, tokenService);
  });

  it("permite login exitoso para ADMIN_PASTOR, LIDER_MINISTERIO y SERVIDOR emitiendo accessToken, refreshToken y payload completo", async () => {
    const hash = await passwordHasher.hash("ClaveSegura2026!");
    const usuario = new Usuario({
      id: "usr-lider-1",
      email: Email.crear("lider@iglesia.org"),
      passwordHash: hash,
      rol: RolSistema.LIDER_MINISTERIO,
      activo: true,
      personaId: "persona-42"
    });
    await usuarioRepo.guardar(usuario);

    const resultado = await loginUseCase.ejecutar({
      email: "  LIDER@IGLESIA.ORG  ",
      password: "ClaveSegura2026!"
    });

    expect(resultado.accessToken).toBe("access.usr-lider-1.LIDER_MINISTERIO");
    expect(resultado.refreshToken).toBe("refresh.usr-lider-1.LIDER_MINISTERIO");
    expect(resultado.expiresIn).toBe(900);
    expect(resultado.usuario).toEqual({
      id: "usr-lider-1",
      email: "lider@iglesia.org",
      rol: RolSistema.LIDER_MINISTERIO,
      activo: true,
      esAncianoOPastor: false,
      personaId: "persona-42",
      iglesiaId: null,
      proveedorAuth: "LOCAL",
      estadoVinculacion: "SIN_IGLESIA"
    });
    expect(tokenService.ultimoPayloadEmitido).toEqual({
      sub: "usr-lider-1",
      email: "lider@iglesia.org",
      rol: RolSistema.LIDER_MINISTERIO,
      personaId: "persona-42",
      iglesiaId: null,
      estadoVinculacion: "SIN_IGLESIA"
    });
  });

  it("rechaza con CredencialesInvalidasError cuando la contraseña es incorrecta", async () => {
    const hash = await passwordHasher.hash("ClaveCorrecta123");
    await usuarioRepo.guardar(
      new Usuario({
        email: Email.crear("pastor@iglesia.org"),
        passwordHash: hash,
        rol: RolSistema.ADMIN_PASTOR,
        activo: true
      })
    );

    await expect(
      loginUseCase.ejecutar({
        email: "pastor@iglesia.org",
        password: "ClaveEquivocada"
      })
    ).rejects.toThrowError(CredencialesInvalidasError);

    await expect(
      loginUseCase.ejecutar({
        email: "pastor@iglesia.org",
        password: "ClaveEquivocada"
      })
    ).rejects.toThrowError(
      /El correo o la contraseña ingresados no son correctos/i
    );
  });

  it("rechaza con CredencialesInvalidasError cuando el usuario no existe o el correo es inválido", async () => {
    await expect(
      loginUseCase.ejecutar({
        email: "noexiste@iglesia.org",
        password: "CualquierPassword"
      })
    ).rejects.toThrowError(CredencialesInvalidasError);

    await expect(
      loginUseCase.ejecutar({
        email: "formato-invalido",
        password: "CualquierPassword"
      })
    ).rejects.toThrowError(CredencialesInvalidasError);
  });

  it("bloquea el acceso con UsuarioInactivoError cuando usuario.activo es false", async () => {
    const hash = await passwordHasher.hash("ClaveSegura2026!");
    await usuarioRepo.guardar(
      new Usuario({
        email: Email.crear("servidor.inactivo@iglesia.org"),
        passwordHash: hash,
        rol: RolSistema.SERVIDOR,
        activo: false
      })
    );

    await expect(
      loginUseCase.ejecutar({
        email: "servidor.inactivo@iglesia.org",
        password: "ClaveSegura2026!"
      })
    ).rejects.toThrowError(UsuarioInactivoError);

    await expect(
      loginUseCase.ejecutar({
        email: "servidor.inactivo@iglesia.org",
        password: "ClaveSegura2026!"
      })
    ).rejects.toThrowError(/cuenta de usuario está inactiva/i);
  });

  it("bloquea el acceso con PermisoDenegadoError cuando el rol es MIEMBRO (sin acceso en MVP)", async () => {
    const hash = await passwordHasher.hash("ClaveSegura2026!");
    await usuarioRepo.guardar(
      new Usuario({
        email: Email.crear("miembro@iglesia.org"),
        passwordHash: hash,
        rol: RolSistema.MIEMBRO,
        activo: true
      })
    );

    await expect(
      loginUseCase.ejecutar({
        email: "miembro@iglesia.org",
        password: "ClaveSegura2026!"
      })
    ).rejects.toThrowError(PermisoDenegadoError);

    await expect(
      loginUseCase.ejecutar({
        email: "miembro@iglesia.org",
        password: "ClaveSegura2026!"
      })
    ).rejects.toThrowError(/rol Miembro/i);
  });
});
