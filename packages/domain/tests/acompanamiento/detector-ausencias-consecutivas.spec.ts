import { describe, expect, it } from "vitest";
import { DetectorAusenciasConsecutivasStrategy } from "../../src/acompanamiento/detector-ausencias-consecutivas.strategy";

const personaActiva = {
  id: "p1",
  eliminado: false,
  enDisciplina: false,
  estado: "ASISTENTE_RECURRENTE"
};

describe("DetectorAusenciasConsecutivasStrategy", () => {
  it("resuelve umbral efectivo respetando override, default iglesia y límites 2..10", () => {
    expect(
      DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
        umbralIglesia: 4,
        umbralEntidad: null
      })
    ).toBe(4);
    expect(
      DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
        umbralIglesia: 4,
        umbralEntidad: 2
      })
    ).toBe(2);
    expect(
      DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
        umbralIglesia: 1,
        umbralEntidad: null
      })
    ).toBe(2);
    expect(
      DetectorAusenciasConsecutivasStrategy.resolverUmbralEfectivo({
        umbralIglesia: 20,
        umbralEntidad: null
      })
    ).toBe(10);
  });

  it("detecta racha según umbral configurable (2, 3, 5) y la reinicia ante asistencia", () => {
    const encuentros = [
      { id: "e1", fecha: "2026-10-01T20:00:00Z", totalAsistenciasRegistradas: 10, presente: true },
      { id: "e2", fecha: "2026-10-08T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e3", fecha: "2026-10-15T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e4", fecha: "2026-10-22T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false }
    ];

    expect(
      DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
        persona: personaActiva,
        fechaAlta: "2026-09-01T00:00:00Z",
        encuentros,
        umbralEfectivo: 2
      })
    ).toMatchObject({
      rachaAusencias: 3,
      umbralAplicado: 2,
      ultimoEncuentroId: "e4",
      ultimaAsistenciaFecha: "2026-10-01T20:00:00.000Z"
    });

    expect(
      DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
        persona: personaActiva,
        fechaAlta: "2026-09-01T00:00:00Z",
        encuentros,
        umbralEfectivo: 3
      })?.rachaAusencias
    ).toBe(3);

    expect(
      DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
        persona: personaActiva,
        fechaAlta: "2026-09-01T00:00:00Z",
        encuentros,
        umbralEfectivo: 5
      })
    ).toBeNull();

    // Si vino al último encuentro, racha vuelve a 0
    expect(
      DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
        persona: personaActiva,
        fechaAlta: "2026-09-01T00:00:00Z",
        encuentros: [
          ...encuentros,
          { id: "e5", fecha: "2026-10-29T20:00:00Z", totalAsistenciasRegistradas: 10, presente: true }
        ],
        umbralEfectivo: 2
      })
    ).toBeNull();
  });

  it("ignora encuentros previos al alta y encuentros sin asistencia tomada", () => {
    const res = DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
      persona: personaActiva,
      fechaAlta: "2026-10-12T00:00:00Z",
      encuentros: [
        { id: "e1", fecha: "2026-10-01T20:00:00Z", totalAsistenciasRegistradas: 8, presente: false },
        { id: "e2", fecha: "2026-10-08T20:00:00Z", totalAsistenciasRegistradas: 8, presente: false },
        { id: "e3", fecha: "2026-10-15T20:00:00Z", totalAsistenciasRegistradas: 0, presente: false },
        { id: "e4", fecha: "2026-10-22T20:00:00Z", totalAsistenciasRegistradas: 8, presente: false }
      ],
      umbralEfectivo: 2
    });
    expect(res).toBeNull();
  });

  it("suprime alerta si ultimoEncuentroEvaluadoId ya fue atendido y reactiva ante nueva ausencia", () => {
    const encuentrosBase = [
      { id: "e1", fecha: "2026-10-01T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e2", fecha: "2026-10-08T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e3", fecha: "2026-10-15T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false }
    ];

    // Gestionada en e3 -> suprimida
    expect(
      DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
        persona: personaActiva,
        fechaAlta: "2026-09-01T00:00:00Z",
        encuentros: encuentrosBase,
        gestionPrevia: { ultimoEncuentroEvaluadoId: "e3" },
        umbralEfectivo: 3
      })
    ).toBeNull();

    // Nuevo encuentro e4 con ausencia -> reactivada
    const reactivada = DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
      persona: personaActiva,
      fechaAlta: "2026-09-01T00:00:00Z",
      encuentros: [
        ...encuentrosBase,
        { id: "e4", fecha: "2026-10-22T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false }
      ],
      gestionPrevia: { ultimoEncuentroEvaluadoId: "e3" },
      umbralEfectivo: 3
    });
    expect(reactivada).toMatchObject({
      rachaAusencias: 4,
      ultimoEncuentroId: "e4"
    });
  });

  it("excluye silenciosamente personas en disciplina, eliminadas o en estados de salida", () => {
    const encuentros = [
      { id: "e1", fecha: "2026-10-01T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e2", fecha: "2026-10-08T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false },
      { id: "e3", fecha: "2026-10-15T20:00:00Z", totalAsistenciasRegistradas: 10, presente: false }
    ];

    for (const persona of [
      { ...personaActiva, enDisciplina: true },
      { ...personaActiva, eliminado: true },
      { ...personaActiva, estado: "INACTIVO" },
      { ...personaActiva, estado: "TRASLADADO" },
      { ...personaActiva, estado: "FALLECIDO" }
    ]) {
      expect(
        DetectorAusenciasConsecutivasStrategy.evaluarIntegrante({
          persona,
          fechaAlta: "2026-09-01T00:00:00Z",
          encuentros,
          umbralEfectivo: 2
        })
      ).toBeNull();
    }
  });
});
