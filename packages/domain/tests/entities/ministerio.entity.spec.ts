import { describe, expect, it } from "vitest";
import {
  BusinessRuleViolationError,
  DomainError,
  EstadoPersona,
  MinisterioFactory,
  Persona,
  PersonaFactory
} from "../../src";

function crearPersonaPorEstado(estado: EstadoPersona): Persona {
  const { persona } = PersonaFactory.crearVisitanteNuevo({
    nombre: "Laura",
    apellido: "Martínez",
    telefono: "+54 11 5555-0000",
    fechaVisita: new Date("2026-01-05T10:00:00.000Z")
  });

  if (estado === EstadoPersona.VISITANTE_NUEVO) return persona;

  persona.transicionarEstado({
    destino: EstadoPersona.ASISTENTE_RECURRENTE,
    autorId: "lider-1",
    nota: "Asistencia regular.",
    fecha: new Date("2026-02-01T10:00:00.000Z")
  });
  if (estado === EstadoPersona.ASISTENTE_RECURRENTE) return persona;

  persona.transicionarEstado({
    destino: EstadoPersona.EN_DISCIPULADO,
    autorId: "lider-1",
    nota: "Inició discipulado.",
    fecha: new Date("2026-03-01T10:00:00.000Z")
  });
  if (estado === EstadoPersona.EN_DISCIPULADO) return persona;

  persona.transicionarEstado({
    destino: EstadoPersona.MIEMBRO_BAUTIZADO,
    autorId: "pastor-1",
    nota: "Bautizada en iglesia local.",
    fecha: new Date("2026-04-01T10:00:00.000Z"),
    fechaBautismo: new Date("2026-04-01T09:00:00.000Z"),
    bautismoAprobadoPorId: "pastor-1"
  });
  if (estado === EstadoPersona.MIEMBRO_BAUTIZADO) return persona;

  if (estado === EstadoPersona.TRASLADADO) {
    persona.transicionarEstado({
      destino: EstadoPersona.TRASLADADO,
      autorId: "pastor-1",
      nota: "Trasladada a otra ciudad.",
      fecha: new Date("2026-05-01T10:00:00.000Z")
    });
    return persona;
  }

  if (estado === EstadoPersona.FALLECIDO) {
    persona.transicionarEstado({
      destino: EstadoPersona.FALLECIDO,
      autorId: "pastor-1",
      nota: "Partió con el Señor.",
      fecha: new Date("2026-05-15T10:00:00.000Z")
    });
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.INACTIVO,
    autorId: "pastor-1",
    nota: "Inactiva temporalmente.",
    fecha: new Date("2026-06-01T10:00:00.000Z")
  });
  return persona;
}

describe("Entidad Ministerio - RN-03 (Titularidad de Ministerios)", () => {
  it("permite asignar como titular a una persona en estado MIEMBRO_BAUTIZADO sin excepción", () => {
    const miembro = crearPersonaPorEstado(EstadoPersona.MIEMBRO_BAUTIZADO);
    const ministerio = MinisterioFactory.crear({
      nombre: "Alabanza",
      descripcion: "Equipo de música y sonido",
      titular: miembro
    });

    expect(ministerio.titularId).toBe(miembro.id);
    expect(ministerio.titularEsExcepcionAdmin).toBe(false);
    expect(ministerio.excepcionAprobadaPorAdminId).toBeNull();
  });

  it("bloquea asignar una persona TRASLADADA o FALLECIDA incluso con excepción administrativa", () => {
    const ministerio = MinisterioFactory.crear({ nombre: "Jóvenes" });

    for (const estadoSalida of [
      EstadoPersona.TRASLADADO,
      EstadoPersona.FALLECIDO
    ]) {
      const persona = crearPersonaPorEstado(estadoSalida);
      expect(() =>
        ministerio.asignarTitular(persona, {
          excepcionAprobadaPorAdmin: true,
          adminId: "admin-1",
          motivoExcepcion: "No debería permitirse"
        })
      ).toThrowError(BusinessRuleViolationError);
    }
  });

  it("bloquea asignar VISITANTE_NUEVO, ASISTENTE_RECURRENTE o EN_DISCIPULADO sin excepción de Administrador", () => {
    const ministerio = MinisterioFactory.crear({ nombre: "Bienvenida" });

    for (const estadoNoElegible of [
      EstadoPersona.VISITANTE_NUEVO,
      EstadoPersona.ASISTENTE_RECURRENTE,
      EstadoPersona.EN_DISCIPULADO
    ]) {
      const persona = crearPersonaPorEstado(estadoNoElegible);

      expect(() => ministerio.asignarTitular(persona)).toThrowError(
        BusinessRuleViolationError
      );
      expect(ministerio.titularId).toBeNull();
    }
  });

  it("permite asignar una persona en discipulado cuando existe bandera explícita de excepción aprobada por Administrador", () => {
    const enDiscipulado = crearPersonaPorEstado(EstadoPersona.EN_DISCIPULADO);
    const ministerio = MinisterioFactory.crear({ nombre: "Multimedia" });

    ministerio.asignarTitular(enDiscipulado, {
      excepcionAprobadaPorAdmin: true,
      adminId: "admin-1",
      motivoExcepcion:
        "Experiencia técnica previa y autorización temporal del consejo pastoral."
    });

    expect(ministerio.titularId).toBe(enDiscipulado.id);
    expect(ministerio.titularEsExcepcionAdmin).toBe(true);
    expect(ministerio.excepcionAprobadaPorAdminId).toBe("admin-1");
    expect(ministerio.excepcionMotivo).toContain("consejo pastoral");
  });

  it("bloquea la excepción administrativa si faltan adminId o motivoExcepcion", () => {
    const asistente = crearPersonaPorEstado(EstadoPersona.ASISTENTE_RECURRENTE);
    const ministerio = MinisterioFactory.crear({ nombre: "Servicio Social" });

    expect(() =>
      ministerio.asignarTitular(asistente, {
        excepcionAprobadaPorAdmin: true,
        adminId: "admin-1"
      })
    ).toThrowError(/motivo de la excepción/i);

    expect(() =>
      ministerio.asignarTitular(asistente, {
        excepcionAprobadaPorAdmin: true,
        motivoExcepcion: "Motivo sin admin"
      })
    ).toThrowError(/Administrador que aprueba/i);
  });

  it("bloquea asignar una persona INACTIVA incluso con bandera de excepción administrativa", () => {
    const inactiva = crearPersonaPorEstado(EstadoPersona.INACTIVO);
    const ministerio = MinisterioFactory.crear({ nombre: "Oración" });

    expect(() =>
      ministerio.asignarTitular(inactiva, {
        excepcionAprobadaPorAdmin: true,
        adminId: "admin-1",
        motivoExcepcion: "Intento sobre persona inactiva"
      })
    ).toThrowError(/estado actual es Inactivo/i);
  });

  it("impide asignar titular a un ministerio inactivo", () => {
    const miembro = crearPersonaPorEstado(EstadoPersona.MIEMBRO_BAUTIZADO);
    const ministerio = MinisterioFactory.crear({ nombre: "Eventos" });
    ministerio.desactivar();

    expect(() => ministerio.asignarTitular(miembro)).toThrowError(DomainError);
  });
});
