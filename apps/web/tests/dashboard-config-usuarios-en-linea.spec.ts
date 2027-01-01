import { describe, expect, it } from "vitest";
import {
  DEFAULT_WIDGETS_DASHBOARD,
  moverWidgetAlFinal,
  moverWidgetAlPrincipio,
  normalizarConfigDashboard
} from "../src/features/dashboard/dashboard-config";

describe("normalizarConfigDashboard — USUARIOS_EN_LINEA y PORTADA_IGLESIA (v2.13.2 / v2.14.0)", () => {
  it("coloca PORTADA_IGLESIA primero (visible) y USUARIOS_EN_LINEA segundo para Super-Admin sin config guardada", () => {
    const cfg = normalizarConfigDashboard(null, { esSuperAdmin: true });
    expect(cfg.portadaPromovidaV214).toBe(true);
    expect(cfg.widgets[0]).toEqual({
      id: "PORTADA_IGLESIA",
      visible: true,
      compacto: false
    });
    expect(cfg.widgets[1]).toEqual({
      id: "USUARIOS_EN_LINEA",
      visible: true,
      compacto: true
    });
    expect(cfg.widgets).toHaveLength(DEFAULT_WIDGETS_DASHBOARD.length);
  });

  it("promueve PORTADA_IGLESIA al índice 0 una sola vez en configs legacy sin portadaPromovidaV214, preservando el orden del resto", () => {
    const legacy = {
      widgets: [
        { id: "CUMPLEANOS" as const, visible: true, compacto: false },
        { id: "EMBUDO" as const, visible: false, compacto: true },
        { id: "PORTADA_IGLESIA" as const, visible: false, compacto: true }
      ],
      ministeriosFijadosIds: ["min-1"]
    };

    const cfg = normalizarConfigDashboard(legacy, { esSuperAdmin: true });
    expect(cfg.portadaPromovidaV214).toBe(true);
    expect(cfg.widgets[0]).toEqual({
      id: "PORTADA_IGLESIA",
      visible: true,
      compacto: false
    });
    expect(cfg.widgets[1]?.id).toBe("USUARIOS_EN_LINEA");
    expect(cfg.widgets[2]).toEqual({
      id: "CUMPLEANOS",
      visible: true,
      compacto: false
    });
    expect(cfg.widgets[3]).toEqual({
      id: "EMBUDO",
      visible: false,
      compacto: true
    });
    expect(
      cfg.widgets.filter((w) => w.id === "PORTADA_IGLESIA")
    ).toHaveLength(1);
    expect(cfg.ministeriosFijadosIds).toEqual(["min-1"]);
  });

  it("respeta permanentemente ocultar o bajar PORTADA_IGLESIA cuando portadaPromovidaV214 ya es true", () => {
    const saved = {
      portadaPromovidaV214: true,
      widgets: [
        { id: "EMBUDO" as const, visible: true },
        { id: "USUARIOS_EN_LINEA" as const, visible: false, compacto: true },
        { id: "PORTADA_IGLESIA" as const, visible: false, compacto: false }
      ],
      ministeriosFijadosIds: []
    };

    const cfg = normalizarConfigDashboard(saved, { esSuperAdmin: true });
    expect(cfg.portadaPromovidaV214).toBe(true);
    expect(cfg.widgets.map((w) => w.id).slice(0, 3)).toEqual([
      "EMBUDO",
      "USUARIOS_EN_LINEA",
      "PORTADA_IGLESIA"
    ]);
    expect(cfg.widgets[1]?.visible).toBe(false);
    expect(cfg.widgets[2]?.visible).toBe(false);
    expect(
      cfg.widgets.filter((w) => w.id === "USUARIOS_EN_LINEA")
    ).toHaveLength(1);
  });

  it("excluye completamente USUARIOS_EN_LINEA para usuarios que no son Super-Admin", () => {
    const sinFlag = normalizarConfigDashboard(null);
    const falso = normalizarConfigDashboard(
      {
        portadaPromovidaV214: true,
        widgets: [
          { id: "USUARIOS_EN_LINEA", visible: true, compacto: true },
          { id: "EMBUDO", visible: true },
          { id: "PORTADA_IGLESIA", visible: false }
        ],
        ministeriosFijadosIds: []
      },
      { esSuperAdmin: false }
    );

    expect(
      sinFlag.widgets.some((w) => w.id === "USUARIOS_EN_LINEA")
    ).toBe(false);
    expect(sinFlag.widgets[0]?.id).toBe("PORTADA_IGLESIA");
    expect(
      falso.widgets.some((w) => w.id === "USUARIOS_EN_LINEA")
    ).toBe(false);
    expect(falso.widgets[0]?.id).toBe("EMBUDO");
    expect(falso.widgets[1]?.visible).toBe(false);
    expect(falso.portadaPromovidaV214).toBe(true);
  });

  it("asigna portadaAjuste 'blur' por defecto y preserva 'cover', 'solid' y 'natural' sin alterar portadaPromovidaV214", () => {
    expect(normalizarConfigDashboard(null).portadaAjuste).toBe("blur");

    for (const modo of ["cover", "blur", "solid", "natural"] as const) {
      const cfg = normalizarConfigDashboard({
        portadaPromovidaV214: true,
        portadaAjuste: modo,
        widgets: [{ id: "PORTADA_IGLESIA", visible: true }],
        ministeriosFijadosIds: []
      });
      expect(cfg.portadaAjuste).toBe(modo);
      expect(cfg.portadaPromovidaV214).toBe(true);
    }

    const invalido = normalizarConfigDashboard({
      portadaPromovidaV214: true,
      portadaAjuste: "invalido" as unknown as "blur",
      widgets: [{ id: "PORTADA_IGLESIA", visible: true }],
      ministeriosFijadosIds: []
    });
    expect(invalido.portadaAjuste).toBe("blur");
    expect(invalido.portadaPromovidaV214).toBe(true);
  });

  it("moverWidgetAlPrincipio y moverWidgetAlFinal reordenan en 0ms sin mutar ni perder configuración (v2.16.0)", () => {
    const base = normalizarConfigDashboard(
      {
        portadaPromovidaV214: true,
        portadaAjuste: "solid",
        widgets: [
          { id: "EMBUDO", visible: true, compacto: true },
          { id: "CUMPLEANOS", visible: true, compacto: true },
          { id: "PORTADA_IGLESIA", visible: true, compacto: false },
          { id: "PLAN_LECTURA_HOY", visible: true, compacto: true }
        ],
        ministeriosFijadosIds: ["m-1"]
      },
      { esSuperAdmin: false }
    );

    const alPrincipio = moverWidgetAlPrincipio(base.widgets, "PLAN_LECTURA_HOY");
    expect(alPrincipio[0]?.id).toBe("PLAN_LECTURA_HOY");
    expect(alPrincipio).toHaveLength(base.widgets.length);
    // No muta el arreglo original
    expect(base.widgets[0]?.id).toBe("EMBUDO");

    const alFinal = moverWidgetAlFinal(alPrincipio, "PLAN_LECTURA_HOY");
    expect(alFinal[alFinal.length - 1]?.id).toBe("PLAN_LECTURA_HOY");
    expect(alFinal).toHaveLength(base.widgets.length);

    expect(base.portadaPromovidaV214).toBe(true);
    expect(base.portadaAjuste).toBe("solid");
  });
});
