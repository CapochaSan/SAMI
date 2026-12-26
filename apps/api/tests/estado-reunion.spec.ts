import { describe, expect, it } from "vitest";
import { resolverEstadoEfectivoReunion } from "@sami/domain";

describe("resolverEstadoEfectivoReunion", () => {
  const baseInicio = new Date("2026-12-26T20:00:00-03:00");
  const baseFin = new Date("2026-12-26T21:30:00-03:00");

  it("returns PROGRAMADA for a future meeting", () => {
    const res = resolverEstadoEfectivoReunion({
      estadoPersistido: "PROGRAMADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: baseFin,
      ahora: new Date("2026-12-26T18:00:00-03:00")
    });
    expect(res.estadoEfectivo).toBe("PROGRAMADA");
    expect(res.autoFinalizada).toBe(false);
    expect(res.enCurso).toBe(false);
  });

  it("returns enCurso=true during the meeting window", () => {
    const res = resolverEstadoEfectivoReunion({
      estadoPersistido: "PROGRAMADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: baseFin,
      ahora: new Date("2026-12-26T20:45:00-03:00")
    });
    expect(res.estadoEfectivo).toBe("PROGRAMADA");
    expect(res.enCurso).toBe(true);
    expect(res.autoFinalizada).toBe(false);
  });

  it("auto-finalizes when ahora >= fechaHoraFin", () => {
    const res = resolverEstadoEfectivoReunion({
      estadoPersistido: "PROGRAMADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: baseFin,
      ahora: new Date("2026-12-26T21:30:00-03:00")
    });
    expect(res.estadoEfectivo).toBe("FINALIZADA");
    expect(res.autoFinalizada).toBe(true);
    expect(res.enCurso).toBe(false);
  });

  it("defaults to 2h duration when fechaHoraFin is omitted", () => {
    const resEnCurso = resolverEstadoEfectivoReunion({
      estadoPersistido: "PROGRAMADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: null,
      ahora: new Date("2026-12-26T21:50:00-03:00")
    });
    expect(resEnCurso.enCurso).toBe(true);
    expect(resEnCurso.autoFinalizada).toBe(false);

    const resFin = resolverEstadoEfectivoReunion({
      estadoPersistido: "PROGRAMADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: null,
      ahora: new Date("2026-12-26T22:01:00-03:00")
    });
    expect(resFin.estadoEfectivo).toBe("FINALIZADA");
    expect(resFin.autoFinalizada).toBe(true);
  });

  it("respects CANCELADA and returns active REPROGRAMADA after rescheduling to future", () => {
    const cancelada = resolverEstadoEfectivoReunion({
      estadoPersistido: "CANCELADA",
      fechaHoraInicio: baseInicio,
      fechaHoraFin: baseFin,
      ahora: new Date("2026-12-26T23:00:00-03:00")
    });
    expect(cancelada.estadoEfectivo).toBe("CANCELADA");
    expect(cancelada.autoFinalizada).toBe(false);

    const reprogramada = resolverEstadoEfectivoReunion({
      estadoPersistido: "REPROGRAMADA",
      fechaHoraInicio: new Date("2026-12-28T20:00:00-03:00"),
      fechaHoraFin: new Date("2026-12-28T21:30:00-03:00"),
      ahora: new Date("2026-12-26T23:00:00-03:00")
    });
    expect(reprogramada.estadoEfectivo).toBe("REPROGRAMADA");
    expect(reprogramada.autoFinalizada).toBe(false);
    expect(reprogramada.enCurso).toBe(false);
  });
});
