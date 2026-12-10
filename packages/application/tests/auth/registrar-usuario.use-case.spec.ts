import { beforeEach, describe, expect, it } from "vitest";
import {
  DomainError,
  Email,
  PermisoDenegadoError,
  PersonaFactory,
  RolSistema
} from "@sami/domain";
import { RegistrarUsuarioUseCase } from "../../src";
import {
  FakePasswordHasher,
  InMemoryPersonaRepository,
  InMemoryUsuarioRepository
} from "../helpers/in-memory-auth.fakes";

describe("RegistrarUsuarioUseCase", () => {
  let usuarioRepo: InMemoryUsuarioRepository;
  let personaRepo: InMemoryPersonaRepository;
  let passwordHasher: FakePasswordHasher;
  let registrarUseCase: RegistrarUsuarioUseCase;

  beforeEach(() => {
    usuarioRepo = new InMemoryUsuarioRepository();
    personaRepo = new InMemoryPersonaRepository();
    passwordHasher = new FakePasswordHasher();
    registrarUseCase = new RegistrarUsuarioUseCase(
      usuarioRepo,
      personaRepo,
      passwordHasher
    );
  });

  it("permite a un ADMIN_PASTOR registrar un nuevo usuario sin personaId y guarda la contraseña hasheada", async () => {
    const creado = await registrarUseCase.ejecutar({
      solicitanteRol: RolSistema.ADMIN_PASTOR,
      email: "nuevo.servidor@iglesia.org",
      password: "PasswordSegura2026!",
      rol: RolSistema.SERVIDOR
    });

    expect(creado.email).toBe("nuevo.servidor@iglesia.org");
    expect(creado.rol).toBe(RolSistema.SERVIDOR);
    expect(creado.activo).toBe(true);
    expect(creado.personaId).toBeNull();

    const guardado = await usuarioRepo.buscarPorEmail(
      Email.crear("nuevo.servidor@iglesia.org")
    );
    expect(guardado).not.toBeNull();
    expect(guardado?.passwordHash).toBe("hashed::PasswordSegura2026!");
  });

  it("permite vincular el usuario a una Persona existente (relación 1:1)", async () => {
    const { persona } = PersonaFactory.crearVisitanteNuevo({
      id: "persona-100",
      nombre: "Marta",
      apellido: "López",
      telefono: "+54 11 4567-8900",
      fechaVisita: new Date("2026-01-10T10:00:00.000Z")
    });
    await personaRepo.guardar(persona);

    const creado = await registrarUseCase.ejecutar({
      solicitanteRol: RolSistema.ADMIN_PASTOR,
      email: "marta.lider@iglesia.org",
      password: "PasswordSegura2026!",
      rol: RolSistema.LIDER_MINISTERIO,
      personaId: "persona-100"
    });

    expect(creado.personaId).toBe("persona-100");
  });

  it("bloquea el registro si el solicitante no tiene rol ADMIN_PASTOR", async () => {
    for (const rolNoAutorizado of [
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR,
      RolSistema.MIEMBRO
    ]) {
      await expect(
        registrarUseCase.ejecutar({
          solicitanteRol: rolNoAutorizado,
          email: "intento@iglesia.org",
          password: "PasswordSegura2026!",
          rol: RolSistema.SERVIDOR
        })
      ).rejects.toThrowError(PermisoDenegadoError);
    }
  });

  it("rechaza registrar un usuario si el email ya está registrado (unicidad)", async () => {
    await registrarUseCase.ejecutar({
      solicitanteRol: RolSistema.ADMIN_PASTOR,
      email: "duplicado@iglesia.org",
      password: "PasswordSegura2026!",
      rol: RolSistema.SERVIDOR
    });

    await expect(
      registrarUseCase.ejecutar({
        solicitanteRol: RolSistema.ADMIN_PASTOR,
        email: "  DUPLICADO@IGLESIA.ORG ",
        password: "OtraPassword2026!",
        rol: RolSistema.LIDER_MINISTERIO
      })
    ).rejects.toThrowError(/Ya existe un usuario registrado con ese correo/i);
  });

  it("rechaza registrar si el personaId indicado no existe o ya está asociado a otro usuario", async () => {
    await expect(
      registrarUseCase.ejecutar({
        solicitanteRol: RolSistema.ADMIN_PASTOR,
        email: "vinculo.invalido@iglesia.org",
        password: "PasswordSegura2026!",
        rol: RolSistema.LIDER_MINISTERIO,
        personaId: "persona-inexistente"
      })
    ).rejects.toThrowError(/persona indicada.*no existe/i);

    const { persona } = PersonaFactory.crearVisitanteNuevo({
      id: "persona-200",
      nombre: "Jorge",
      apellido: "Ruiz",
      telefono: "+54 11 4567-8901",
      fechaVisita: new Date("2026-01-12T10:00:00.000Z")
    });
    await personaRepo.guardar(persona);

    await registrarUseCase.ejecutar({
      solicitanteRol: RolSistema.ADMIN_PASTOR,
      email: "jorge1@iglesia.org",
      password: "PasswordSegura2026!",
      rol: RolSistema.LIDER_MINISTERIO,
      personaId: "persona-200"
    });

    await expect(
      registrarUseCase.ejecutar({
        solicitanteRol: RolSistema.ADMIN_PASTOR,
        email: "jorge2@iglesia.org",
        password: "PasswordSegura2026!",
        rol: RolSistema.SERVIDOR,
        personaId: "persona-200"
      })
    ).rejects.toThrowError(/ya tiene una cuenta de usuario asociada/i);
  });

  it("rechaza contraseñas menores a 8 caracteres", async () => {
    await expect(
      registrarUseCase.ejecutar({
        solicitanteRol: RolSistema.ADMIN_PASTOR,
        email: "corta@iglesia.org",
        password: "1234567",
        rol: RolSistema.SERVIDOR
      })
    ).rejects.toThrowError(DomainError);
  });
});
