import { describe, expect, it } from "vitest";
import { CalculadoraProgresoLecturaService } from "../src";

describe("CalculadoraProgresoLecturaService (Fase 20 / v2.15.0)", () => {
  it("mapea fechas calendario a 1..365 y maneja 29 de febrero sin crashear", () => {
    expect(CalculadoraProgresoLecturaService.obtenerDiaDelAnio(1, 1)).toEqual({
      diaDelAnio: 1,
      esBisiesto29Feb: false
    });
    expect(CalculadoraProgresoLecturaService.obtenerDiaDelAnio(2, 28)).toEqual({
      diaDelAnio: 59,
      esBisiesto29Feb: false
    });
    expect(CalculadoraProgresoLecturaService.obtenerDiaDelAnio(2, 29)).toEqual({
      diaDelAnio: 59,
      esBisiesto29Feb: true
    });
    expect(CalculadoraProgresoLecturaService.obtenerDiaDelAnio(3, 1)).toEqual({
      diaDelAnio: 60,
      esBisiesto29Feb: false
    });
    expect(CalculadoraProgresoLecturaService.obtenerDiaDelAnio(12, 31)).toEqual(
      {
        diaDelAnio: 365,
        esBisiesto29Feb: false
      }
    );
  });

  it("aplica toggle de día completo y toggles parciales de forma idempotente", () => {
    const vacio = {
      ntLeido: false,
      atLeido: false,
      complementarioLeido: false
    };

    const soloNt = CalculadoraProgresoLecturaService.aplicarToggleLecturaDia(
      vacio,
      { tipo: "TOGGLE_PASAJE", pasaje: "NT" }
    );
    expect(soloNt).toEqual({
      ntLeido: true,
      atLeido: false,
      complementarioLeido: false
    });
    expect(CalculadoraProgresoLecturaService.derivarEstadoDia(soloNt)).toBe(
      "PARCIAL"
    );

    const completoDesdeParcial =
      CalculadoraProgresoLecturaService.aplicarToggleLecturaDia(soloNt, {
        tipo: "TOGGLE_DIA"
      });
    expect(completoDesdeParcial).toEqual({
      ntLeido: true,
      atLeido: true,
      complementarioLeido: true
    });
    expect(
      CalculadoraProgresoLecturaService.derivarEstadoDia(completoDesdeParcial)
    ).toBe("COMPLETO");

    const desmarcado =
      CalculadoraProgresoLecturaService.aplicarToggleLecturaDia(
        completoDesdeParcial,
        { tipo: "TOGGLE_DIA" }
      );
    expect(desmarcado).toEqual(vacio);
    expect(CalculadoraProgresoLecturaService.derivarEstadoDia(desmarcado)).toBe(
      "PENDIENTE"
    );
  });

  it("calcula progreso X/365, racha tolerando hoy sin marcar y días atrasados", () => {
    const ok = { ntLeido: true, atLeido: true, complementarioLeido: true };
    const parcial = {
      ntLeido: true,
      atLeido: false,
      complementarioLeido: false
    };

    // Hoy = 5 de enero; días 1, 3, 4 completos; día 2 parcial; día 5 sin marcar
    const resSinHoy = CalculadoraProgresoLecturaService.calcularEstadisticas({
      anio: 2027,
      fechaHoyCordoba: { anio: 2027, mes: 1, dia: 5 },
      progresoPorDia: {
        1: ok,
        2: parcial,
        3: ok,
        4: ok
      }
    });

    expect(resSinHoy.completados).toBe(3);
    expect(resSinHoy.parciales).toBe(1);
    expect(resSinHoy.pasajesCompletadosTotal).toBe(10);
    expect(resSinHoy.porcentaje).toBe(0.8);
    expect(resSinHoy.rachaActual).toBe(2); // días 3 y 4 (tolera que el 5 no esté marcado)
    expect(resSinHoy.diasAtrasados).toEqual([2]);

    // Con hoy marcado completo, la racha sube a 3
    const resConHoy = CalculadoraProgresoLecturaService.calcularEstadisticas({
      anio: 2027,
      fechaHoyCordoba: { anio: 2027, mes: 1, dia: 5 },
      progresoPorDia: {
        1: ok,
        2: parcial,
        3: ok,
        4: ok,
        5: ok
      }
    });
    expect(resConHoy.completados).toBe(4);
    expect(resConHoy.rachaActual).toBe(3);
    expect(resConHoy.diasAtrasados).toEqual([2]);
  });

  it("no rompe racha en el 29 de febrero ni 1 de marzo de año bisiesto", () => {
    const ok = { ntLeido: true, atLeido: true, complementarioLeido: true };
    const res = CalculadoraProgresoLecturaService.calcularEstadisticas({
      anio: 2028,
      fechaHoyCordoba: { anio: 2028, mes: 3, dia: 1 },
      progresoPorDia: {
        58: ok,
        59: ok,
        60: ok
      }
    });
    expect(res.rachaActual).toBe(3);
    expect(res.diasAtrasados).toHaveLength(57);
  });
});
