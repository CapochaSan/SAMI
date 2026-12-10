import { beforeEach, describe, expect, it } from "vitest";
import {
  EstadoPersona,
  InvalidValueObjectError,
  TipoSeguimiento
} from "@sami/domain";
import { RegistrarVisitanteUseCase } from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("RegistrarVisitanteUseCase (RN-01 + duplicado en puerta)", () => {
  let uow: FakeUnitOfWork;
  let useCase: RegistrarVisitanteUseCase;

  beforeEach(() => {
    uow = new FakeUnitOfWork();
    useCase = new RegistrarVisitanteUseCase(uow);
  });

  it("crea un VISITANTE_NUEVO solo con nombre, apellido, teléfono y fecha de visita, junto con su seguimiento inicial pendiente en una transacción", async () => {
    const resultado = await useCase.ejecutar({
      nombre: "Sofía",
      apellido: "Fernández",
      telefono: "+54 9 11 5555-1234",
      fechaVisita: new Date("2026-03-15T10:30:00.000Z"),
      email: null,
      autorId: "servidor-recepcion-1"
    });

    expect(resultado.esReingresoOExistente).toBe(false);
    expect(resultado.estado).toBe(EstadoPersona.VISITANTE_NUEVO);
    expect(resultado.telefonoNormalizado).toBe("+5491155551234");
    expect(resultado.nombreCompleto).toBe("Sofía Fernández");
    expect(uow.transaccionesConfirmadas).toBe(1);

    const todas = await uow.repos.personaRepository.listarTodas();
    expect(todas).toHaveLength(1);
    expect(todas[0]?.email).toBeNull();

    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      resultado.personaId
    );
    expect(seguimientos).toHaveLength(1);
    expect(seguimientos[0]?.tipo).toBe(TipoSeguimiento.SEGUIMIENTO_INICIAL);
    expect(seguimientos[0]?.completado).toBe(false);
  });

  it("detecta teléfono duplicado en puerta (aunque cambie el formato), no duplica la persona, agrega nota de visita/reingreso y devuelve esReingresoOExistente = true", async () => {
    const primera = await useCase.ejecutar({
      nombre: "Roberto",
      apellido: "Díaz",
      telefono: "+54 11 4321-8765",
      fechaVisita: new Date("2026-03-01T10:00:00.000Z"),
      email: "roberto@ejemplo.com",
      autorId: "servidor-1"
    });

    const segunda = await useCase.ejecutar({
      nombre: "Roberto",
      apellido: "Díaz",
      telefono: "+541143218765", // mismo número con distinto formato
      fechaVisita: new Date("2026-03-22T10:00:00.000Z"),
      email: null,
      autorId: "servidor-2",
      notaVisita: "Volvió con su familia al culto de la mañana."
    });

    expect(segunda.esReingresoOExistente).toBe(true);
    expect(segunda.personaId).toBe(primera.personaId);
    expect(segunda.mensaje).toBe(
      "Esta persona ya estaba registrada; se agregó una nueva visita a su historial."
    );

    const todas = await uow.repos.personaRepository.listarTodas();
    expect(todas).toHaveLength(1);

    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      primera.personaId
    );
    expect(seguimientos).toHaveLength(2);
    expect(seguimientos[1]?.tipo).toBe(TipoSeguimiento.REINGRESO_VISITA);
    expect(seguimientos[1]?.autorId).toBe("servidor-2");
    expect(seguimientos[1]?.nota).toContain("Volvió con su familia");
  });

  it("rechaza teléfonos inválidos antes de persistir nada", async () => {
    await expect(
      useCase.ejecutar({
        nombre: "Ana",
        apellido: "Silva",
        telefono: "123",
        fechaVisita: new Date("2026-03-15T10:00:00.000Z"),
        email: null,
        autorId: "servidor-1"
      })
    ).rejects.toThrowError(InvalidValueObjectError);

    expect(uow.transaccionesIniciadas).toBe(0);
    expect(await uow.repos.personaRepository.listarTodas()).toHaveLength(0);
  });
});
