import { describe, expect, it } from "vitest";
import {
  buildReceiptFilename,
  computeUpdatedPendingBalance,
  formatMedioPagoLabel,
  formatReceiptWhatsAppText,
  normalizeMoneyString,
  resolveReceiptStampLabel
} from "@/lib/receipt-generator";

describe("receipt-generator", () => {
  it("normaliza montos y calcula saldo restante en centavos sin NaN", () => {
    expect(normalizeMoneyString("46700.5")).toBe("46700.50");
    expect(normalizeMoneyString("1000,25")).toBe("1000.25");
    expect(normalizeMoneyString(undefined)).toBe("0.00");
    expect(normalizeMoneyString("invalido")).toBe("0.00");

    expect(computeUpdatedPendingBalance("100000.00", "46700.25")).toBe("53299.75");
    expect(computeUpdatedPendingBalance("10000.00", "15000.00")).toBe("0.00");
    expect(computeUpdatedPendingBalance("0.00", "0.00")).toBe("0.00");
  });

  it("genera el resumen formateado para WhatsApp con todos los campos clave", () => {
    const text = formatReceiptWhatsAppText({
      pagoId: "pago-1234567890",
      comprobante: "0001-0452",
      fecha: "2026-01-10",
      campamentoNombre: "Campa ADOS RDV 2026",
      participanteNombre: "Gómez Lucía",
      participanteDni: "45123456",
      concepto: "Seña inicial",
      cuotaNumero: 1,
      medioPago: "TRANSFERENCIA",
      montoAbonado: "46700.50",
      saldoPendienteActualizado: "53299.50"
    });

    expect(text).toContain("Iglesia Cristiana Evangélica Río de Vida · Río II");
    expect(text).toContain("Campa ADOS RDV 2026");
    expect(text).toContain("0001-0452");
    expect(text).toContain("Gómez Lucía");
    expect(text).toContain("45.123.456");
    expect(text).toContain("Cuota 1 · Seña inicial");
    expect(text).toContain("Transferencia");
    expect(text).toContain("46.700,50");
    expect(text).toContain("53.299,50");
    expect(text).not.toContain("NaN");
  });

  it("genera nombres de archivo seguros y etiquetas de medio de pago", () => {
    const filename = buildReceiptFilename(
      {
        pagoId: "abc12345xyz",
        fecha: "2026-01-10",
        campamentoNombre: "Campa ADOS",
        participanteNombre: "Pérez José María",
        montoAbonado: "10000.00",
        saldoPendienteActualizado: "0.00"
      },
      "80mm"
    );

    expect(filename).toBe("comprobante-perez-jose-maria-rec-abc12345-80mm.pdf");
    expect(formatMedioPagoLabel("EFECTIVO")).toBe("Efectivo (Caja)");
    expect(formatMedioPagoLabel("TRANSFERENCIA")).toBe("Transferencia");
  });

  it("determina el sello tipográfico correcto según el saldo pendiente", () => {
    expect(resolveReceiptStampLabel("0.00")).toBe("PAGADO");
    expect(resolveReceiptStampLabel(0)).toBe("PAGADO");
    expect(resolveReceiptStampLabel("-10.00")).toBe("PAGADO");
    expect(resolveReceiptStampLabel("25000.00")).toBe("A CUENTA");
    expect(resolveReceiptStampLabel("0.01")).toBe("A CUENTA");
  });
});
