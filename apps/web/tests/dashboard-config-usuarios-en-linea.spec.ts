import { describe, expect, it } from "vitest";
import {
  DEFAULT_WIDGETS_DASHBOARD,
  normalizarConfigDashboard
} from "../src/features/dashboard/dashboard-config";

describe("normalizarConfigDashboard — USUARIOS_EN_LINEA (v2.13.2)", () => {
  it("incluye USUARIOS_EN_LINEA visible al inicio para Super-Admin sin config guardada", () => {
    const cfg = normalizarConfigDashboard(null, { esSuperAdmin: true });
    expect(cfg.widgets[0]).toEqual({
      id: "USUARIOS_EN_LINEA",
      visible: true,
      compacto: true
    });
    expect(cfg.widgets).toHaveLength(DEFAULT_WIDGETS_DASHBOARD.length);
  });

  it("inserta USUARIOS_EN_LINEA al inicio para Super-Admin con config legacy preservando orden y visibilidad", () => {
    const legacy = {
      widgets: [
        { id: "CUMPLEANOS" as const, visible: true, compacto: false },
        { id: "EMBUDO" as const, visible: false, compacto: true },
        { id: "PORTADA_IGLESIA" as const, visible: true, compacto: false }
      ],
      ministeriosFijadosIds: ["min-1"]
    };

    const cfg = normalizarConfigDashboard(legacy, { esSuperAdmin: true });
    expect(cfg.widgets[0]?.id).toBe("USUARIOS_EN_LINEA");
    expect(cfg.widgets[0]?.visible).toBe(true);
    expect(cfg.widgets[1]).toEqual({
      id: "CUMPLEANOS",
      visible: true,
      compacto: false
    });
    expect(cfg.widgets[2]).toEqual({
      id: "EMBUDO",
      visible: false,
      compacto: true
    });
    expect(cfg.widgets[3]).toEqual({
      id: "PORTADA_IGLESIA",
      visible: true,
      compacto: false
    });
    expect(cfg.ministeriosFijadosIds).toEqual(["min-1"]);
  });

  it("respeta posición y visibilidad oculta si el Super-Admin ya configuró USUARIOS_EN_LINEA", () => {
    const saved = {
      widgets: [
        { id: "PORTADA_IGLESIA" as const, visible: true },
        { id: "EMBUDO" as const, visible: true },
        { id: "USUARIOS_EN_LINEA" as const, visible: false, compacto: true }
      ],
      ministeriosFijadosIds: []
    };

    const cfg = normalizarConfigDashboard(saved, { esSuperAdmin: true });
    expect(cfg.widgets.map((w) => w.id).slice(0, 3)).toEqual([
      "PORTADA_IGLESIA",
      "EMBUDO",
      "USUARIOS_EN_LINEA"
    ]);
    expect(cfg.widgets[2]?.visible).toBe(false);
    expect(
      cfg.widgets.filter((w) => w.id === "USUARIOS_EN_LINEA")
    ).toHaveLength(1);
  });

  it("excluye completamente USUARIOS_EN_LINEA para usuarios que no son Super-Admin", () => {
    const sinFlag = normalizarConfigDashboard(null);
    const falso = normalizarConfigDashboard(
      {
        widgets: [
          { id: "USUARIOS_EN_LINEA", visible: true, compacto: true },
          { id: "EMBUDO", visible: true }
        ],
        ministeriosFijadosIds: []
      },
      { esSuperAdmin: false }
    );

    expect(
      sinFlag.widgets.some((w) => w.id === "USUARIOS_EN_LINEA")
    ).toBe(false);
    expect(
      falso.widgets.some((w) => w.id === "USUARIOS_EN_LINEA")
    ).toBe(false);
    expect(falso.widgets[0]?.id).toBe("EMBUDO");
  });
});
