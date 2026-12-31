import { describe, expect, it } from "vitest";
import {
  DetectorConflictoTurnoStrategy,
  MENSAJE_PERSONA_NO_HABILITADA_TURNO
} from "../../src/agenda/detector-conflicto-turno.strategy";

describe("DetectorConflictoTurnoStrategy", () => {
  it("rechaza silenciosamente personas eliminadas o en disciplina sin revelar motivo", () => {
    const ok = DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
      eliminado: false,
      enDisciplina: false
    });
    expect(ok).toEqual({ elegible: true, motivoNeutro: null });

    const disc = DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
      eliminado: false,
      enDisciplina: true
    });
    expect(disc.elegible).toBe(false);
    expect(disc.motivoNeutro).toBe(MENSAJE_PERSONA_NO_HABILITADA_TURNO);
    expect(disc.motivoNeutro?.toLowerCase()).not.toContain("disciplina");

    const del = DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
      eliminado: true,
      enDisciplina: false
    });
    expect(del.elegible).toBe(false);
    expect(del.motivoNeutro).toBe(MENSAJE_PERSONA_NO_HABILITADA_TURNO);
  });

  it("detecta solapamiento exacto y parcial, y no marca conflicto en reuniones contiguas", () => {
    const existentes = [
      {
        id: "t1",
        reunionAgendaId: "r-existing-1",
        reunionTitulo: "Reunión Jóvenes",
        rolTurno: "Sonido",
        estado: "CONFIRMADO" as const,
        fechaInicio: "2026-11-10T10:00:00.000Z",
        fechaFin: "2026-11-10T12:00:00.000Z"
      },
      {
        id: "t2",
        reunionAgendaId: "r-existing-2",
        reunionTitulo: "Ensayo Alabanza",
        rolTurno: "Guitarra",
        estado: "RECHAZADO" as const,
        fechaInicio: "2026-11-10T10:30:00.000Z",
        fechaFin: "2026-11-10T11:30:00.000Z"
      }
    ];

    // Solapamiento exacto (ignora RECHAZADO)
    const exacto = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: "r-new",
        fechaInicio: "2026-11-10T10:00:00.000Z",
        fechaFin: "2026-11-10T12:00:00.000Z"
      },
      asignacionesExistentes: existentes
    });
    expect(exacto).toHaveLength(1);
    expect(exacto[0]!.asignacionId).toBe("t1");

    // Solapamiento parcial
    const parcial = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: "r-new",
        fechaInicio: "2026-11-10T11:30:00.000Z",
        fechaFin: "2026-11-10T13:00:00.000Z"
      },
      asignacionesExistentes: existentes
    });
    expect(parcial).toHaveLength(1);

    // Contigua (12:00 - 14:00): SIN conflicto
    const contigua = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: "r-new",
        fechaInicio: "2026-11-10T12:00:00.000Z",
        fechaFin: "2026-11-10T14:00:00.000Z"
      },
      asignacionesExistentes: existentes
    });
    expect(contigua).toHaveLength(0);
  });

  it("usa fallback de +2h cuando fechaFin es null", () => {
    const conflictos = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: "r-new",
        fechaInicio: "2026-11-10T11:30:00.000Z",
        fechaFin: null
      },
      asignacionesExistentes: [
        {
          id: "t1",
          reunionAgendaId: "r-other",
          reunionTitulo: "Culto",
          rolTurno: "Recepción",
          estado: "PENDIENTE",
          fechaInicio: "2026-11-10T10:00:00.000Z",
          fechaFin: null // fallback 12:00
        }
      ]
    });
    expect(conflictos).toHaveLength(1);

    const sinConflicto = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: "r-new",
        fechaInicio: "2026-11-10T12:00:00.000Z",
        fechaFin: null
      },
      asignacionesExistentes: [
        {
          id: "t1",
          reunionAgendaId: "r-other",
          reunionTitulo: "Culto",
          rolTurno: "Recepción",
          estado: "PENDIENTE",
          fechaInicio: "2026-11-10T10:00:00.000Z",
          fechaFin: null // fallback 12:00
        }
      ]
    });
    expect(sinConflicto).toHaveLength(0);
  });
});
