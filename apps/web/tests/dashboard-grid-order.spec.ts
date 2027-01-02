import { describe, expect, it } from "vitest";
import { resolverWidgetsOrdenadosDashboard } from "../src/features/dashboard/dashboard-grid-order";

describe("resolverWidgetsOrdenadosDashboard — ordenamiento real 1:1", () => {
  it("mantiene PLAN_LECTURA_HOY inmediatamente debajo de PORTADA_IGLESIA (índice 1) para Super-Admin", () => {
    const config = [
      { id: "PORTADA_IGLESIA", visible: true },
      { id: "PLAN_LECTURA_HOY", visible: true },
      { id: "USUARIOS_EN_LINEA", visible: true },
      { id: "EMBUDO", visible: true },
      { id: "ACCESOS_RAPIDOS", visible: true },
      { id: "SEGUIMIENTOS", visible: true },
      { id: "CUMPLEANOS", visible: false },
      { id: "PROXIMA_AGENDA", visible: true }
    ];

    const ordenados = resolverWidgetsOrdenadosDashboard(config, () => true);
    expect(ordenados.map((x) => x.widget.id)).toEqual([
      "PORTADA_IGLESIA",
      "PLAN_LECTURA_HOY",
      "USUARIOS_EN_LINEA",
      "EMBUDO",
      "ACCESOS_RAPIDOS",
      "SEGUIMIENTOS",
      "PROXIMA_AGENDA"
    ]);
    expect(ordenados[0]?.spanClass).toBe("col-span-full");
    expect(ordenados[1]?.spanClass).toBe("col-span-full");
    expect(ordenados[5]?.spanClass).toBe("lg:col-span-6");
  });

  it("filtra USUARIOS_EN_LINEA si no está autorizado preservando el resto del orden exacto", () => {
    const config = [
      { id: "PORTADA_IGLESIA", visible: true },
      { id: "PLAN_LECTURA_HOY", visible: true },
      { id: "USUARIOS_EN_LINEA", visible: true },
      { id: "EMBUDO", visible: true },
      { id: "ACCESOS_RAPIDOS", visible: true }
    ];

    const ordenados = resolverWidgetsOrdenadosDashboard(
      config,
      (id) => id !== "USUARIOS_EN_LINEA"
    );
    expect(ordenados.map((x) => x.widget.id)).toEqual([
      "PORTADA_IGLESIA",
      "PLAN_LECTURA_HOY",
      "EMBUDO",
      "ACCESOS_RAPIDOS"
    ]);
  });
});
