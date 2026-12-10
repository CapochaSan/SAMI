import { describe, expect, it } from "vitest";
import {
  CategoriaEtaria,
  InvalidValueObjectError,
  RangoEtario
} from "../../src";

describe("Value Object: RangoEtario", () => {
  const fechaReferencia = new Date("2026-06-15T00:00:00.000Z");

  it("categoriza correctamente cada límite de rango etario", () => {
    const casos: Array<{
      nacimiento: string;
      edadEsperada: number;
      categoriaEsperada: CategoriaEtaria;
    }> = [
      {
        nacimiento: "2026-06-15",
        edadEsperada: 0,
        categoriaEsperada: CategoriaEtaria.NINO
      },
      {
        nacimiento: "2015-06-15",
        edadEsperada: 11,
        categoriaEsperada: CategoriaEtaria.NINO
      },
      {
        nacimiento: "2014-06-15",
        edadEsperada: 12,
        categoriaEsperada: CategoriaEtaria.ADOLESCENTE
      },
      {
        nacimiento: "2009-06-15",
        edadEsperada: 17,
        categoriaEsperada: CategoriaEtaria.ADOLESCENTE
      },
      {
        nacimiento: "2008-06-15",
        edadEsperada: 18,
        categoriaEsperada: CategoriaEtaria.JOVEN
      },
      {
        nacimiento: "1997-06-15",
        edadEsperada: 29,
        categoriaEsperada: CategoriaEtaria.JOVEN
      },
      {
        nacimiento: "1996-06-15",
        edadEsperada: 30,
        categoriaEsperada: CategoriaEtaria.ADULTO_JOVEN
      },
      {
        nacimiento: "1982-06-15",
        edadEsperada: 44,
        categoriaEsperada: CategoriaEtaria.ADULTO_JOVEN
      },
      {
        nacimiento: "1981-06-15",
        edadEsperada: 45,
        categoriaEsperada: CategoriaEtaria.ADULTO
      },
      {
        nacimiento: "1962-06-15",
        edadEsperada: 64,
        categoriaEsperada: CategoriaEtaria.ADULTO
      },
      {
        nacimiento: "1961-06-15",
        edadEsperada: 65,
        categoriaEsperada: CategoriaEtaria.ADULTO_MAYOR
      }
    ];

    for (const caso of casos) {
      const rango = RangoEtario.desdeFechaNacimiento(
        new Date(`${caso.nacimiento}T00:00:00.000Z`),
        fechaReferencia
      );
      expect(rango.edad).toBe(caso.edadEsperada);
      expect(rango.categoria).toBe(caso.categoriaEsperada);
      expect(rango.etiqueta.length).toBeGreaterThan(0);
    }
  });

  it("resta un año si aún no cumplió años en el año de referencia", () => {
    const rangoAntesDeCumple = RangoEtario.desdeFechaNacimiento(
      new Date("1996-06-16T00:00:00.000Z"),
      fechaReferencia
    );

    expect(rangoAntesDeCumple.edad).toBe(29);
    expect(rangoAntesDeCumple.categoria).toBe(CategoriaEtaria.JOVEN);
  });

  it("rechaza fechas de nacimiento futuras", () => {
    expect(() =>
      RangoEtario.desdeFechaNacimiento(
        new Date("2026-06-16T00:00:00.000Z"),
        fechaReferencia
      )
    ).toThrowError(/no puede ser posterior/i);
  });

  it("rechaza fechas inválidas o edades mayores a 130 años", () => {
    expect(() =>
      RangoEtario.desdeFechaNacimiento(new Date("invalid-date"), fechaReferencia)
    ).toThrowError(InvalidValueObjectError);

    expect(() =>
      RangoEtario.desdeFechaNacimiento(
        new Date("1890-01-01T00:00:00.000Z"),
        fechaReferencia
      )
    ).toThrowError(/edad máxima razonable/i);
  });

  it("compara igualdad correctamente entre instancias", () => {
    const a = RangoEtario.desdeFechaNacimiento(
      new Date("1990-05-01T00:00:00.000Z"),
      fechaReferencia
    );
    const b = RangoEtario.desdeFechaNacimiento(
      new Date("1990-01-10T00:00:00.000Z"),
      fechaReferencia
    );
    const c = RangoEtario.desdeFechaNacimiento(
      new Date("1980-05-01T00:00:00.000Z"),
      fechaReferencia
    );

    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});
