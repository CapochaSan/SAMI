import { describe, expect, it } from "vitest";
import {
  construirPlanClonadoPines,
  desplazarFechaActividadClonada,
  validarCoordenadasPinMapa,
  validarPinMapaPredio
} from "../../src/campamentos/entities/mapa-predio.rules";

describe("mapa-predio.rules (dominio puro)", () => {
  it("valida y redondea coordenadas dentro de 0..100", () => {
    expect(validarCoordenadasPinMapa(0, 100)).toEqual({ xPct: 0, yPct: 100 });
    expect(validarCoordenadasPinMapa(42.3456, 88.912)).toEqual({
      xPct: 42.35,
      yPct: 88.91
    });
  });

  it("rechaza coordenadas fuera de rango o no finitas", () => {
    expect(() => validarCoordenadasPinMapa(-0.1, 50)).toThrow(/0 y 100/);
    expect(() => validarCoordenadasPinMapa(50, 100.01)).toThrow(/0 y 100/);
    expect(() => validarCoordenadasPinMapa(Number.NaN, 50)).toThrow(
      /numéricos válidos/
    );
  });

  it("exige grupoId de tipo HABITACION y unicidad por habitación", () => {
    expect(() =>
      validarPinMapaPredio({
        tipo: "HABITACION",
        titulo: "Cabaña 1",
        xPct: 20,
        yPct: 30,
        grupoId: null
      })
    ).toThrow(/vincularse a una habitación/);

    expect(() =>
      validarPinMapaPredio({
        tipo: "HABITACION",
        titulo: "Equipo Rojo",
        xPct: 20,
        yPct: 30,
        grupoId: "grp-1",
        grupoTipo: "EQUIPO"
      })
    ).toThrow(/no es una habitación/);

    expect(() =>
      validarPinMapaPredio({
        tipo: "HABITACION",
        titulo: "Cabaña 1",
        xPct: 20,
        yPct: 30,
        grupoId: "hab-1",
        grupoTipo: "HABITACION",
        pinesExistentes: [{ id: "pin-a", tipo: "HABITACION", grupoId: "hab-1" }]
      })
    ).toThrow(/ya tiene un pin/);

    // Excluir el propio pin al moverlo sí es válido
    expect(
      validarPinMapaPredio({
        tipo: "HABITACION",
        titulo: "Cabaña 1",
        xPct: 55,
        yPct: 60,
        grupoId: "hab-1",
        grupoTipo: "HABITACION",
        pinesExistentes: [{ id: "pin-a", tipo: "HABITACION", grupoId: "hab-1" }],
        excluirPinId: "pin-a"
      })
    ).toMatchObject({ grupoId: "hab-1", xPct: 55, yPct: 60 });
  });

  it("desplaza fechas de actividades clonadas y acota al rango del nuevo campamento", () => {
    expect(
      desplazarFechaActividadClonada({
        fechaActividad: "2026-01-12",
        fechaInicioOrigen: "2026-01-10",
        fechaInicioNuevo: "2027-01-15",
        fechaFinNuevo: "2027-01-19"
      })
    ).toBe("2027-01-17");

    // Si la nueva edición es más corta, acota a fechaFinNuevo
    expect(
      desplazarFechaActividadClonada({
        fechaActividad: "2026-01-14",
        fechaInicioOrigen: "2026-01-10",
        fechaInicioNuevo: "2027-01-15",
        fechaFinNuevo: "2027-01-17"
      })
    ).toBe("2027-01-17");
  });

  it("construye plan de clonado remapeando grupoId y omitiendo habitaciones si clonarGrupos=false", () => {
    const pinesOrigen = [
      {
        tipo: "HABITACION" as const,
        grupoId: "old-hab-1",
        titulo: "Cabaña Sur",
        nota: null,
        xPct: 10,
        yPct: 20
      },
      {
        tipo: "BOTIQUIN" as const,
        grupoId: null,
        titulo: "Enfermería",
        nota: "24hs",
        xPct: 50,
        yPct: 60
      }
    ];
    const map = new Map([["old-hab-1", "new-hab-1"]]);

    expect(
      construirPlanClonadoPines({
        pinesOrigen,
        grupoIdMap: map,
        clonarGrupos: true
      })
    ).toEqual([
      {
        ...pinesOrigen[0],
        grupoId: "new-hab-1",
        iconoPersonalizado: null,
        colorHex: null
      },
      {
        ...pinesOrigen[1],
        grupoId: null,
        iconoPersonalizado: null,
        colorHex: null
      }
    ]);

    expect(
      construirPlanClonadoPines({
        pinesOrigen,
        grupoIdMap: map,
        clonarGrupos: false
      })
    ).toEqual([
      {
        ...pinesOrigen[1],
        grupoId: null,
        iconoPersonalizado: null,
        colorHex: null
      }
    ]);
  });

  it("valida iconoPersonalizado contra la whitelist y colorHex #RRGGBB", () => {
    expect(
      validarPinMapaPredio({
        tipo: "PERSONALIZADO",
        titulo: "Generador",
        xPct: 30,
        yPct: 40,
        iconoPersonalizado: "Zap",
        colorHex: "#D97706"
      })
    ).toMatchObject({
      tipo: "PERSONALIZADO",
      iconoPersonalizado: "Zap",
      colorHex: "#D97706"
    });

    expect(() =>
      validarPinMapaPredio({
        tipo: "PERSONALIZADO",
        titulo: "Pin inválido",
        xPct: 30,
        yPct: 40,
        iconoPersonalizado: "IconoNoPermitido"
      })
    ).toThrow();

    expect(() =>
      validarPinMapaPredio({
        tipo: "PERSONALIZADO",
        titulo: "Color inválido",
        xPct: 30,
        yPct: 40,
        colorHex: "azul"
      })
    ).toThrow();
  });
});
