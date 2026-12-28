import { jsPDF } from "jspdf";
import { formatARS, formatDateAR, formatDNI } from "@/lib/format";
import { APP_DISPLAY_VERSION } from "@/lib/version";

export interface PaymentReceiptData {
  pagoId: string;
  comprobante?: string | null;
  fecha: string;
  campamentoNombre: string;
  participanteNombre: string;
  participanteDni?: string | null;
  concepto?: string | null;
  cuotaNumero?: number | null;
  medioPago?: string | null;
  montoAbonado: string | number;
  saldoPendienteActualizado: string | number;
}

const CHURCH_NAME = "Iglesia Cristiana Evangélica Río de Vida · Río II";

function parseMoneyToCents(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Math.round(raw * 100) : 0;
  }
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return 0;
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  }
  const neg = Boolean(match[1]);
  const whole = Number(match[2] ?? "0");
  const frac = Number(((match[3] ?? "") + "00").slice(0, 2));
  const total = whole * 100 + frac;
  return neg && total !== 0 ? -total : total;
}

function centsToMoneyString(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.round(cents) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

export function normalizeMoneyString(raw: string | number | null | undefined): string {
  return centsToMoneyString(parseMoneyToCents(raw));
}

export function computeUpdatedPendingBalance(
  prevSaldo: string | number | null | undefined,
  paidAmount: string | number | null | undefined
): string {
  const prevCents = Math.max(0, parseMoneyToCents(prevSaldo));
  const paidCents = Math.max(0, parseMoneyToCents(paidAmount));
  return centsToMoneyString(Math.max(0, prevCents - paidCents));
}

export function formatMedioPagoLabel(medioPago?: string | null): string {
  const m = (medioPago ?? "").trim().toUpperCase();
  if (m === "EFECTIVO") return "Efectivo (Caja)";
  if (m.includes("TRANSF")) return "Transferencia";
  if (m.includes("MERCADO")) return "Mercado Pago";
  if (!m) return "Efectivo (Caja)";
  return medioPago!.trim();
}

function hasRealDni(dni?: string | null): boolean {
  if (!dni) return false;
  const trimmed = dni.trim();
  if (!trimmed || trimmed.startsWith("SAMI-")) return false;
  return /^\d+$/.test(trimmed.replace(/\./g, ""));
}

function resolveConcepto(data: PaymentReceiptData): string {
  const base = data.concepto?.trim();
  if (data.cuotaNumero && base) return `Cuota ${data.cuotaNumero} · ${base}`;
  if (data.cuotaNumero) return `Cuota ${data.cuotaNumero}`;
  if (base) return base;
  return "Pago a cuenta";
}

function resolveComprobanteLabel(data: PaymentReceiptData): string {
  const c = data.comprobante?.trim();
  if (c) return c;
  return `REC-${data.pagoId.slice(0, 8).toUpperCase()}`;
}

export function formatReceiptWhatsAppText(data: PaymentReceiptData): string {
  const monto = normalizeMoneyString(data.montoAbonado);
  const saldo = normalizeMoneyString(data.saldoPendienteActualizado);
  const dniText = hasRealDni(data.participanteDni)
    ? formatDNI(data.participanteDni!)
    : null;

  const lines = [
    `*Comprobante de Pago*`,
    `${CHURCH_NAME}`,
    `Campamento: ${data.campamentoNombre}`,
    `Comprobante: ${resolveComprobanteLabel(data)}`,
    `Fecha: ${formatDateAR(data.fecha)}`,
    `Participante: ${data.participanteNombre}${dniText ? ` (DNI ${dniText})` : ""}`,
    `Concepto: ${resolveConcepto(data)}`,
    `Medio de pago: ${formatMedioPagoLabel(data.medioPago)}`,
    `Monto abonado: ${formatARS(monto)}`,
    `Saldo pendiente actualizado: ${formatARS(saldo)}`
  ];
  return lines.join("\n");
}

export function buildReceiptFilename(
  data: PaymentReceiptData,
  format: "a4" | "80mm"
): string {
  const slug = data.participanteNombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const rec = resolveComprobanteLabel(data)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "");
  return `comprobante-${slug || "pago"}-${rec || "rec"}-${format}.pdf`;
}

export function resolveReceiptStampLabel(
  saldoPendiente: string | number | null | undefined
): "PAGADO" | "A CUENTA" {
  return parseMoneyToCents(saldoPendiente) <= 0 ? "PAGADO" : "A CUENTA";
}

function drawPerforationLine(
  pdf: jsPDF,
  x1: number,
  x2: number,
  y: number
): void {
  pdf.setDrawColor(168, 162, 152);
  pdf.setLineWidth(0.35);
  pdf.setLineDashPattern([1.6, 1.4], 0);
  pdf.line(x1, y, x2, y);
  pdf.setLineDashPattern([], 0);
}

export function buildPaymentReceiptPdfDoc(
  data: PaymentReceiptData,
  format: "a4" | "80mm" = "a4"
): { pdf: jsPDF; filename: string } {
  const filename = buildReceiptFilename(data, format);
  const monto = normalizeMoneyString(data.montoAbonado);
  const saldo = normalizeMoneyString(data.saldoPendienteActualizado);
  const stampLabel = resolveReceiptStampLabel(saldo);
  const isPaid = stampLabel === "PAGADO";
  const compLabel = resolveComprobanteLabel(data);
  const conceptoLabel = resolveConcepto(data);
  const medioLabel = formatMedioPagoLabel(data.medioPago);
  const dniText = hasRealDni(data.participanteDni)
    ? formatDNI(data.participanteDni!)
    : "No informado";

  if (format === "80mm") {
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [80, 148]
    });
    drawPerforationLine(pdf, 4, 76, 5);
    let y = 11;
    pdf.setFontSize(9.5);
    pdf.setFont("helvetica", "bold");
    const churchLines = pdf.splitTextToSize(CHURCH_NAME, 70) as string[];
    for (const line of churchLines) {
      pdf.text(line, 40, y, { align: "center" });
      y += 4;
    }
    y += 1;
    pdf.setFontSize(8);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(90);
    pdf.text(data.campamentoNombre, 40, y, { align: "center" });
    y += 5;

    pdf.setDrawColor(180);
    pdf.line(5, y, 75, y);
    y += 5;

    pdf.setTextColor(20);
    pdf.setFontSize(9);
    pdf.setFont("helvetica", "bold");
    pdf.text("TICKET DE PAGO", 40, y, { align: "center" });
    y += 5;

    pdf.setFontSize(8);
    pdf.setFont("helvetica", "normal");
    const rows: Array<[string, string]> = [
      ["Comprobante:", compLabel],
      ["Fecha:", formatDateAR(data.fecha)],
      ["Participante:", data.participanteNombre],
      ["DNI:", dniText],
      ["Concepto:", conceptoLabel],
      ["Medio:", medioLabel]
    ];
    for (const [label, value] of rows) {
      pdf.setFont("helvetica", "bold");
      pdf.text(label, 5, y);
      pdf.setFont("helvetica", "normal");
      const wrapped = pdf.splitTextToSize(value, 45) as string[];
      pdf.text(wrapped, 75, y, { align: "right" });
      y += Math.max(4.5, wrapped.length * 4);
    }

    y += 2;
    pdf.line(5, y, 75, y);
    y += 6;

    pdf.setFontSize(10);
    pdf.setFont("helvetica", "bold");
    pdf.text("MONTO ABONADO", 5, y);
    pdf.text(formatARS(monto), 75, y, { align: "right" });
    y += 6;

    pdf.setFontSize(8.5);
    pdf.setFont("helvetica", "normal");
    pdf.text("Saldo pendiente actualizado", 5, y);
    pdf.setFont("helvetica", "bold");
    pdf.text(formatARS(saldo), 75, y, { align: "right" });
    y += 10;

    pdf.setDrawColor(isPaid ? 45 : 180, isPaid ? 106 : 83, isPaid ? 79 : 9);
    pdf.setTextColor(isPaid ? 45 : 180, isPaid ? 106 : 83, isPaid ? 79 : 9);
    pdf.setLineWidth(0.5);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.text(stampLabel, 40, y + 2, { align: "center", angle: -8 });
    pdf.setLineWidth(0.2);
    y += 9;

    drawPerforationLine(pdf, 4, 76, y);
    y += 5;
    pdf.setFontSize(7.2);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(110);
    pdf.text("Gracias por tu aporte.", 40, y, { align: "center" });

    return { pdf, filename };
  }

  // Formato A4 editorial limpio
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();

  drawPerforationLine(pdf, 14, pageW - 14, 10);

  pdf.setFillColor(242, 246, 243);
  pdf.roundedRect(14, 14, pageW - 28, 30, 3, 3, "F");
  pdf.setDrawColor(213, 226, 217);
  pdf.roundedRect(14, 14, pageW - 28, 30, 3, 3, "S");

  pdf.setTextColor(45, 106, 79);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(CHURCH_NAME.toUpperCase(), 20, 24);

  pdf.setTextColor(21, 36, 28);
  pdf.setFontSize(16);
  pdf.text("Comprobante de Pago", 20, 33);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.5);
  pdf.setTextColor(82, 104, 90);
  pdf.text(data.campamentoNombre, 20, 39);

  pdf.setTextColor(21, 36, 28);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.text(`N° ${compLabel}`, pageW - 20, 28, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(82, 104, 90);
  pdf.text(`Fecha: ${formatDateAR(data.fecha)}`, pageW - 20, 35, {
    align: "right"
  });

  let y = 58;
  pdf.setDrawColor(225, 225, 225);
  pdf.roundedRect(14, 50, pageW - 28, 66, 3, 3, "S");

  const detailRows: Array<[string, string]> = [
    ["Participante", data.participanteNombre],
    ["DNI", dniText],
    ["Concepto / Imputación", conceptoLabel],
    ["Medio de pago", medioLabel],
    ["Referencia de sistema", data.pagoId]
  ];
  for (const [label, value] of detailRows) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(90);
    pdf.text(label, 20, y);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(25);
    const wrapped = pdf.splitTextToSize(value, 110) as string[];
    pdf.text(wrapped, 75, y);
    y += Math.max(10, wrapped.length * 5.5 + 3);
  }

  // Totales
  const boxY = 126;
  pdf.setFillColor(45, 106, 79);
  pdf.roundedRect(14, boxY, (pageW - 34) / 2, 24, 3, 3, "F");
  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text("MONTO ABONADO", 20, boxY + 8);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(formatARS(monto), 20, boxY + 18);

  const rightX = 14 + (pageW - 34) / 2 + 6;
  pdf.setFillColor(248, 248, 246);
  pdf.setDrawColor(210, 210, 205);
  pdf.roundedRect(rightX, boxY, (pageW - 34) / 2, 24, 3, 3, "FD");
  pdf.setTextColor(90);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.text("SALDO PENDIENTE ACTUALIZADO", rightX + 6, boxY + 8);
  pdf.setTextColor(25);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text(formatARS(saldo), rightX + 6, boxY + 18);

  // Sello tipográfico sobrio rotado (PAGADO / A CUENTA)
  pdf.setDrawColor(isPaid ? 45 : 180, isPaid ? 106 : 83, isPaid ? 79 : 9);
  pdf.setTextColor(isPaid ? 45 : 180, isPaid ? 106 : 83, isPaid ? 79 : 9);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text(stampLabel, pageW - 36, 100, { align: "center", angle: -10 });

  // Borde troquelado inferior tipo talonario
  drawPerforationLine(pdf, 14, pageW - 14, 158);

  pdf.setTextColor(120);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(
    `Documento emitido desde ${APP_DISPLAY_VERSION} · Iglesia Río de Vida (Río II).`,
    14,
    166
  );

  return { pdf, filename };
}

export function buildPaymentReceiptBlob(
  data: PaymentReceiptData,
  format: "a4" | "80mm" = "a4"
): { blob: Blob; filename: string } {
  const { pdf, filename } = buildPaymentReceiptPdfDoc(data, format);
  return { blob: pdf.output("blob"), filename };
}

/**
 * Descarga o comparte el PDF del comprobante sin navegar nunca la SPA/PWA.
 * En iOS Safari/PWA intenta `navigator.share` con el archivo PDF cuando está soportado;
 * en caso contrario dispara una descarga con `<a download>` y revoca la URL de forma diferida.
 */
export async function downloadPaymentReceiptPdf(
  data: PaymentReceiptData,
  format: "a4" | "80mm" = "a4"
): Promise<void> {
  const { blob, filename } = buildPaymentReceiptBlob(data, format);

  if (
    typeof navigator !== "undefined" &&
    typeof File !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  ) {
    try {
      const pdfFile = new File([blob], filename, { type: "application/pdf" });
      if (navigator.canShare({ files: [pdfFile] })) {
        await navigator.share({
          files: [pdfFile],
          title: `Comprobante · ${data.participanteNombre}`
        });
        return;
      }
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        return;
      }
      // Si falla share, continuar con descarga segura por <a download>
    }
  }

  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}
