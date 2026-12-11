import { describe, expect, it } from "vitest";
import { RolSistema } from "@sami/contracts";
import {
  Email,
  EstadoPersona,
  MinisterioFactory,
  PermisoDenegadoError,
  Persona,
  Telefono
} from "@sami/domain";
import { BuscarGlobalUseCase } from "../../src";
import { InMemoryPersonaRepository } from "../helpers/in-memory-auth.fakes";
import { InMemoryMinisterioRepository } from "../helpers/in-memory-unit-of-work";

describe("BuscarGlobalUseCase (Búsqueda Difusa - Bloque 4B)", () => {
  async function prepararEscenario() {
    const personaRepo = new InMemoryPersonaRepository();
    const ministerioRepo = new InMemoryMinisterioRepository();

    const jose = new Persona({
      id: "p-jose",
      nombre: "José María",
      apellido: "Vagni",
      telefono: Telefono.crear("+54 9 3572 15-4488"),
      email: Email.crear("jose.vagni@ejemplo.com"),
      fechaVisita: new Date("2026-10-01T12:00:00Z"),
      estado: EstadoPersona.MIEMBRO_BAUTIZADO
    });

    const inactivo = new Persona({
      id: "p-inactivo",
      nombre: "José Luis",
      apellido: "Inactivo",
      telefono: Telefono.crear("+54 9 3572 99-0011"),
      email: Email.crear("inactivo@ejemplo.com"),
      fechaVisita: new Date("2025-01-01T12:00:00Z"),
      estado: EstadoPersona.INACTIVO
    });

    const minSensible = MinisterioFactory.crear({
      id: "m-ninos",
      nombre: "Niños y Adolescencia",
      descripcion: "Cuidado y enseñanza infantil",
      esSensible: true
    });

    const minApoyo = MinisterioFactory.crear({
      id: "m-bienvenida",
      nombre: "Recepción y Bienvenida",
      descripcion: "Atención en puerta",
      esSensible: false
    });

    await personaRepo.guardar(jose);
    await personaRepo.guardar(inactivo);
    await ministerioRepo.guardar(minSensible);
    await ministerioRepo.guardar(minApoyo);

    const useCase = new BuscarGlobalUseCase(personaRepo, ministerioRepo);
    return { useCase };
  }

  it("encuentra coincidencias ignorando acentos y mayúsculas ('Jose' -> 'José María')", async () => {
    const { useCase } = await prepararEscenario();

    const resultado = await useCase.ejecutar({
      q: "Jose",
      actorUsuarioId: "admin-1",
      actorRol: RolSistema.ADMIN_PASTOR
    });

    expect(resultado.personas.length).toBe(2);
    expect(resultado.personas.some((p) => p.id === "p-jose")).toBe(true);
    expect(resultado.personas[0]?.relevancia).toBeGreaterThan(0);
  });

  it("encuentra coincidencias tolerando errores tipográficos leves ('Vani' -> 'Vagni')", async () => {
    const { useCase } = await prepararEscenario();

    const resultado = await useCase.ejecutar({
      q: "Vani",
      actorUsuarioId: "lider-1",
      actorRol: RolSistema.LIDER_MINISTERIO
    });

    expect(resultado.personas).toHaveLength(1);
    expect(resultado.personas[0]?.id).toBe("p-jose");
    expect(resultado.personas[0]?.email).toBe("jose.vagni@ejemplo.com");
  });

  it("normaliza dígitos de teléfono con espacios o guiones ('3572 15-44')", async () => {
    const { useCase } = await prepararEscenario();

    const resultado = await useCase.ejecutar({
      q: "3572 15-44",
      actorUsuarioId: "lider-1",
      actorRol: RolSistema.LIDER_MINISTERIO
    });

    expect(resultado.personas).toHaveLength(1);
    expect(resultado.personas[0]?.id).toBe("p-jose");
  });

  it("aplica visibilidad RBAC: SERVIDOR solo ve personas activas sin email y ministerios no sensibles", async () => {
    const { useCase } = await prepararEscenario();

    const resPersonas = await useCase.ejecutar({
      q: "Jose",
      actorUsuarioId: "serv-1",
      actorRol: RolSistema.SERVIDOR
    });
    expect(resPersonas.personas).toHaveLength(1);
    expect(resPersonas.personas[0]?.id).toBe("p-jose");
    expect(resPersonas.personas[0]?.email).toBeNull();

    const resSensible = await useCase.ejecutar({
      q: "Ninos",
      actorUsuarioId: "serv-1",
      actorRol: RolSistema.SERVIDOR
    });
    expect(resSensible.ministerios).toHaveLength(0);

    const resApoyo = await useCase.ejecutar({
      q: "Recepcion",
      actorUsuarioId: "serv-1",
      actorRol: RolSistema.SERVIDOR
    });
    expect(resApoyo.ministerios).toHaveLength(1);
    expect(resApoyo.ministerios[0]?.id).toBe("m-bienvenida");
  });

  it("bloquea el acceso al rol MIEMBRO y rechaza consultas menores a 2 caracteres", async () => {
    const { useCase } = await prepararEscenario();

    await expect(
      useCase.ejecutar({
        q: "Jose",
        actorUsuarioId: "m-1",
        actorRol: RolSistema.MIEMBRO
      })
    ).rejects.toThrow(PermisoDenegadoError);

    await expect(
      useCase.ejecutar({
        q: "J",
        actorUsuarioId: "admin-1",
        actorRol: RolSistema.ADMIN_PASTOR
      })
    ).rejects.toThrow("al menos 2 caracteres");
  });
});
