import { describe, expect, it } from "vitest";
import {
  calcularPorcentajeDesdeRect,
  filtrarPinesMapa
} from "../src/lib/mapa-predio.utils";
import type { MapaPredioPinDto } from "../src/types/campamentos";

const mockPines: MapaPredioPinDto[] = [
  {
    id: "p1",
    campamentoId: "c1",
    tipo: "HABITACION",
    grupoId: "g1",
    titulo: "Cabaña 1",
    nota: null,
    xPct: 25,
    yPct: 50,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    habitacion: null
  },
  {
    id: "p2",
    campamentoId: "c1",
    tipo: "BOTIQUIN",
    grupoId: null,
    titulo: "Botiquín",
    nota: "Guardia",
    xPct: 75,
    yPct: 20,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    habitacion: null
  }
];

describe("mapa-predio.utils (SAAC)", () => {
  it("calcula coordenadas porcentuales relativas y acota entre 0 y 100", () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(calcularPorcentajeDesdeRect(300, 150, rect)).toEqual({
      xPct: 50,
      yPct: 50
    });
    expect(calcularPorcentajeDesdeRect(50, 300, rect)).toEqual({
      xPct: 0,
      yPct: 100
    });
  });

  it("filtra pines por Todos, Habitaciones y Operativos", () => {
    expect(filtrarPinesMapa(mockPines, "ALL")).toHaveLength(2);
    expect(filtrarPinesMapa(mockPines, "HABITACION").map((p) => p.id)).toEqual([
      "p1"
    ]);
    expect(filtrarPinesMapa(mockPines, "OPERATIVO").map((p) => p.id)).toEqual([
      "p2"
    ]);
  });
});
