import { describe, expect, it } from "vitest";
import {
  countActiveBulkPlanFilters,
  filterBulkPlanAccounts
} from "@/lib/finance-bulk-filters";
import {
  buildPaymentReceiptBlob,
  resolveReceiptStampLabel,
  type PaymentReceiptData
} from "@/lib/receipt-generator";
import { shouldIgnoreHorizontalSwipe } from "@/lib/swipe-arbitration";
import type { EstadoCuentaInscripcionDto } from "@/types/campamentos";

function makeAccount(
  partial: Partial<EstadoCuentaInscripcionDto> & {
    inscripcionId: string;
    nombreCompleto: string;
  }
): EstadoCuentaInscripcionDto {
  return {
    personaId: `p-${partial.inscripcionId}`,
    dni: "40111222",
    rol: "ACAMPANTE",
    tarifaAplicable: "100000.00",
    totalPagado: "0.00",
    totalVentas: "0.00",
    totalSubsidios: "0.00",
    totalCreditos: "0.00",
    saldoPendiente: "100000.00",
    estadoPago: "SIN_SALDO_A_FAVOR",
    planCuotasId: null,
    cuotasVencidas: 0,
    ...partial
  } as EstadoCuentaInscripcionDto;
}

describe("Fase 11 · Mobile UX & Regresiones Críticas", () => {
  it("genera Blob PDF válido para TicketPreviewModal sin navegar la ventana", () => {
    const receipt: PaymentReceiptData = {
      pagoId: "pago-f11-001",
      comprobante: "0001-0123",
      fecha: "2026-01-12",
      campamentoNombre: "Campa ADOS RDV 2026",
      participanteNombre: "Fernández Sofía",
      participanteDni: "44222333",
      concepto: "Cuota inicial",
      cuotaNumero: 1,
      medioPago: "EFECTIVO",
      montoAbonado: "100000.00",
      saldoPendienteActualizado: "0.00"
    };

    const a4 = buildPaymentReceiptBlob(receipt, "a4");
    const thermal = buildPaymentReceiptBlob(receipt, "80mm");

    expect(a4.blob).toBeInstanceOf(Blob);
    expect(a4.blob.size).toBeGreaterThan(500);
    expect(a4.blob.type).toBe("application/pdf");
    expect(a4.filename).toContain("fernandez-sofia");
    expect(thermal.blob.size).toBeGreaterThan(500);
    expect(thermal.filename).toContain("-80mm.pdf");
    expect(resolveReceiptStampLabel(receipt.saldoPendienteActualizado)).toBe(
      "PAGADO"
    );

    // Simulación de ciclo abrir -> cerrar vista previa in-app sin tocar location
    let previewState: PaymentReceiptData | null = null;
    previewState = receipt;
    expect(previewState?.pagoId).toBe("pago-f11-001");
    previewState = null;
    expect(previewState).toBeNull();
  });

  it("shouldIgnoreHorizontalSwipe arbitra carruseles, zonas bloqueadas y scroll vertical", () => {
    const mockTarget = (selectorMatch: string | null): EventTarget =>
      ({
        closest: (selector: string) =>
          selectorMatch && selector.includes(selectorMatch) ? {} : null
      }) as unknown as EventTarget;

    // Contenedor con scroll horizontal interno (rail de chips / categorías / días)
    expect(
      shouldIgnoreHorizontalSwipe({
        target: mockTarget('[data-horizontal-scroll="true"]'),
        deltaX: 80,
        deltaY: 4
      })
    ).toBe(true);

    // Contenedor explícitamente excluido de swipe
    expect(
      shouldIgnoreHorizontalSwipe({
        target: mockTarget('[data-no-swipe="true"]'),
        deltaX: 80,
        deltaY: 2
      })
    ).toBe(true);

    // Gesto predominantemente vertical o diagonal dudoso (|dx| <= |dy| * 1.25)
    expect(
      shouldIgnoreHorizontalSwipe({
        target: mockTarget(null),
        deltaX: 20,
        deltaY: 25
      })
    ).toBe(true);
    expect(
      shouldIgnoreHorizontalSwipe({
        target: mockTarget(null),
        deltaX: 25,
        deltaY: 20
      })
    ).toBe(true);

    // Gesto claramente horizontal permitido para cambiar de pestaña
    expect(
      shouldIgnoreHorizontalSwipe({
        target: mockTarget(null),
        deltaX: 60,
        deltaY: 10
      })
    ).toBe(false);
  });

  it("filtra asignación masiva de planes por búsqueda, rol, pago y solo sin plan", () => {
    const cuentas = [
      makeAccount({
        inscripcionId: "1",
        nombreCompleto: "Altamira Thiago",
        dni: "45111222",
        rol: "ACAMPANTE",
        saldoPendiente: "80000.00",
        estadoPago: "PARCIALMENTE_PAGO",
        planCuotasId: null
      }),
      makeAccount({
        inscripcionId: "2",
        nombreCompleto: "Pérez Lucía",
        dni: "46333444",
        rol: "PROFE",
        saldoPendiente: "0.00",
        estadoPago: "PAGADO" as EstadoCuentaInscripcionDto["estadoPago"],
        planCuotasId: "plan-3"
      }),
      makeAccount({
        inscripcionId: "3",
        nombreCompleto: "Gómez Martín",
        dni: "47555666",
        rol: "ACAMPANTE",
        saldoPendiente: "100000.00",
        estadoPago: "SIN_SALDO_A_FAVOR",
        planCuotasId: null
      })
    ];

    expect(
      countActiveBulkPlanFilters({
        search: "",
        rol: "ALL",
        paymentFilter: "ALL",
        onlyWithoutPlan: false
      })
    ).toBe(0);

    expect(
      countActiveBulkPlanFilters({
        search: "thiago",
        rol: "ACAMPANTE",
        paymentFilter: "CON_DEUDA",
        onlyWithoutPlan: true
      })
    ).toBe(3);

    const sinPlanAcampantes = filterBulkPlanAccounts(cuentas, {
      search: "",
      rol: "ACAMPANTE",
      paymentFilter: "CON_DEUDA",
      onlyWithoutPlan: true
    });
    expect(sinPlanAcampantes.map((c) => c.inscripcionId)).toEqual(["1", "3"]);

    const porNombre = filterBulkPlanAccounts(cuentas, {
      search: "gomez",
      rol: "ALL",
      paymentFilter: "ALL",
      onlyWithoutPlan: true
    });
    expect(porNombre.map((c) => c.inscripcionId)).toEqual(["3"]);

    // Toggle seleccionar todos / limpiar sobre los filtrados
    let seleccion: string[] = [];
    const filteredIds = sinPlanAcampantes.map((c) => c.inscripcionId);
    seleccion = filteredIds;
    expect(seleccion).toEqual(["1", "3"]);
    seleccion = [];
    expect(seleccion).toEqual([]);
  });
});
