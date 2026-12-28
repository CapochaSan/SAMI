import { describe, expect, it } from "vitest";
import {
  calcularResumenFinancieroCampamento,
  DomainError,
  MontoMonetario,
  resolverTarifaAplicableInscripcion,
  validarMotivoTarifaManual
} from "../src/campamentos";

describe("Tarifas diferenciadas y motivo obligatorio (Fase 9)", () => {
  it("aplica precedencia estricta: MANUAL > CATALOGO > BASE usando MontoMonetario", () => {
    const base = MontoMonetario.desdeDecimal(100000);
    const profe = MontoMonetario.desdeDecimal(60000);
    const catalogo = MontoMonetario.desdeDecimal(75000.5);
    const manual = MontoMonetario.desdeDecimal(42500.25);

    const rManual = resolverTarifaAplicableInscripcion({
      rol: "ACAMPANTE",
      costoBase: base,
      costoProfe: profe,
      costoPersonalizado: manual,
      tarifaDiferenciadaId: null,
      tarifaDiferenciadaMonto: catalogo
    });
    expect(rManual.origen).toBe("MANUAL");
    expect(rManual.monto.aDecimal()).toBe(42500.25);

    const rCatalogo = resolverTarifaAplicableInscripcion({
      rol: "ACAMPANTE",
      costoBase: base,
      costoProfe: profe,
      costoPersonalizado: manual,
      tarifaDiferenciadaId: "tar-1",
      tarifaDiferenciadaMonto: catalogo
    });
    expect(rCatalogo.origen).toBe("CATALOGO");
    expect(rCatalogo.monto.aDecimal()).toBe(75000.5);

    const rProfe = resolverTarifaAplicableInscripcion({
      rol: "PROFE",
      costoBase: base,
      costoProfe: profe,
      costoPersonalizado: null,
      tarifaDiferenciadaId: null
    });
    expect(rProfe.origen).toBe("BASE");
    expect(rProfe.monto.aDecimal()).toBe(60000);

    const resumen = calcularResumenFinancieroCampamento({
      costoBase: base,
      costoProfe: profe,
      inscripciones: [
        { id: "i1", rol: "ACAMPANTE", costoPersonalizado: manual },
        {
          id: "i2",
          rol: "ACAMPANTE",
          costoPersonalizado: null,
          tarifaDiferenciadaId: "tar-1",
          tarifaDiferenciadaMonto: catalogo
        },
        { id: "i3", rol: "PROFE", costoPersonalizado: null }
      ],
      pagos: [],
      movimientos: []
    });

    expect(resumen.totalPresupuesto.aDecimal()).toBe(177500.75);
    expect(resumen.estadosCuenta.map((e) => e.origenTarifa)).toEqual([
      "MANUAL",
      "CATALOGO",
      "BASE"
    ]);
  });

  it("exige motivo de al menos 5 caracteres para tarifa manual personalizada", () => {
    expect(() => validarMotivoTarifaManual(null)).toThrow(DomainError);
    expect(() => validarMotivoTarifaManual("   ")).toThrow(DomainError);
    expect(() => validarMotivoTarifaManual("abc")).toThrow(DomainError);
    expect(validarMotivoTarifaManual("  Descuento hermanos  ")).toBe(
      "Descuento hermanos"
    );
  });
});
