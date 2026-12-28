import { describe, expect, it } from "vitest";
import {
  CRONOGRAMA_HITOS_CATALOG,
  normalizeDayHitosConfig
} from "../src/lib/cronograma-hitos-catalog";

describe("cronograma-hitos-catalog", () => {
  it("expone exactamente 24 íconos Lucide únicos", () => {
    expect(CRONOGRAMA_HITOS_CATALOG).toHaveLength(24);
    const ids = new Set(CRONOGRAMA_HITOS_CATALOG.map((i) => i.id));
    expect(ids.size).toBe(24);
  });

  it("normaliza formato legacy de strings[]", () => {
    const res = normalizeDayHitosConfig({ "2026-01-10": ["Flame", "Music"] }, "2026-01-10");
    expect(res.ocultarEtiquetas).toBe(false);
    expect(res.hitos).toHaveLength(2);
    expect(res.hitos[0]).toMatchObject({ icono: "Flame", etiqueta: "Fogón" });
    expect(res.hitos[1]).toMatchObject({ icono: "Music", etiqueta: "Adoración" });
  });

  it("normaliza formato legacy de { icono, titulo? }[]", () => {
    const res = normalizeDayHitosConfig(
      { "2026-01-10": [{ icono: "Waves", titulo: "Tarde de Pile" }] },
      "2026-01-10"
    );
    expect(res.hitos[0]).toMatchObject({ icono: "Waves", etiqueta: "Tarde de Pile" });
  });

  it("preserva el nuevo formato con ocultarEtiquetas y etiquetas personalizadas", () => {
    const res = normalizeDayHitosConfig(
      {
        "2026-01-11": {
          ocultarEtiquetas: true,
          hitos: [{ id: "h1", icono: "Shirt", etiqueta: "Remera Azul" }]
        }
      },
      "2026-01-11"
    );
    expect(res.ocultarEtiquetas).toBe(true);
    expect(res.hitos).toEqual([
      { id: "h1", icono: "Shirt", etiqueta: "Remera Azul" }
    ]);
  });
});
