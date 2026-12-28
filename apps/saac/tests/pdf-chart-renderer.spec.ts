import { describe, expect, it } from "vitest";
import {
  computeDonutSegments,
  normalizeBarItems
} from "../src/lib/exporters/pdf-chart-renderer";

describe("pdf-chart-renderer geometry helpers", () => {
  it("dibuja un anillo continuo de 2*PI cuando hay una sola categoría (100%)", () => {
    const res = computeDonutSegments([
      { label: "Mujeres", value: 42, color: "#1B4D3E" }
    ]);
    expect(res.total).toBe(42);
    expect(res.segments).toHaveLength(1);
    expect(res.segments[0]!.isFullCircle).toBe(true);
    expect(res.segments[0]!.percent).toBe(100);
    expect(
      res.segments[0]!.endAngle - res.segments[0]!.startAngle
    ).toBeCloseTo(Math.PI * 2, 5);
  });

  it("reparte proporcionalmente múltiples segmentos y descarta valores en 0", () => {
    const res = computeDonutSegments([
      { label: "Mujeres", value: 60, color: "#1B4D3E" },
      { label: "Hombres", value: 40, color: "#C87A32" },
      { label: "Sin dato", value: 0, color: "#999999" }
    ]);
    expect(res.total).toBe(100);
    expect(res.segments).toHaveLength(2);
    expect(res.segments[0]!.isFullCircle).toBe(false);
    expect(res.segments[0]!.percent).toBe(60);
    expect(res.segments[1]!.percent).toBe(40);
    const totalAngle = res.segments.reduce(
      (acc, s) => acc + (s.endAngle - s.startAngle),
      0
    );
    expect(totalAngle).toBeCloseTo(Math.PI * 2, 5);
  });

  it("normaliza barras horizontales respecto al valor máximo", () => {
    const res = normalizeBarItems([
      { label: "Celíaco", value: 4, color: "#8C5A2B" },
      { label: "Vegetariano", value: 2, color: "#4A6741" }
    ]);
    expect(res.max).toBe(4);
    expect(res.total).toBe(6);
    expect(res.bars[0]!.ratio).toBe(1);
    expect(res.bars[1]!.ratio).toBe(0.5);
    expect(res.bars[0]!.percent).toBeCloseTo(66.7, 1);
  });
});
