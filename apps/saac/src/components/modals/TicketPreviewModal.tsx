import { Copy, FileText, Receipt } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { formatARS, formatDateAR, formatDNI } from "@/lib/format";
import {
  downloadPaymentReceiptPdf,
  formatMedioPagoLabel,
  formatReceiptWhatsAppText,
  resolveReceiptStampLabel,
  type PaymentReceiptData
} from "@/lib/receipt-generator";
import { cn } from "@/lib/utils";
import { useSnackbarStore } from "@/store/useSnackbarStore";

export interface TicketPreviewModalProps {
  receipt: PaymentReceiptData | null;
  onClose: () => void;
}

/**
 * Vista previa in-app de recibo/ticket editorial.
 * Nunca navega `window.location` ni altera `window.history`, garantizando que al
 * cerrar se conserve exactamente la pestaña, filtros y posición de scroll.
 */
export function TicketPreviewModal({
  receipt,
  onClose
}: TicketPreviewModalProps) {
  const showSnackbar = useSnackbarStore((s) => s.show);

  const handleCopyWhatsApp = async () => {
    if (!receipt) return;
    try {
      await navigator.clipboard.writeText(formatReceiptWhatsAppText(receipt));
      showSnackbar({
        message: "Comprobante copiado para enviar por WhatsApp.",
        tone: "success"
      });
    } catch {
      showSnackbar({
        message: "No se pudo copiar al portapapeles.",
        tone: "error"
      });
    }
  };

  const handleDownload = async (format: "a4" | "80mm") => {
    if (!receipt) return;
    try {
      await downloadPaymentReceiptPdf(receipt, format);
    } catch {
      showSnackbar({
        message: "No se pudo generar el comprobante PDF.",
        tone: "error"
      });
    }
  };

  const stamp = receipt
    ? resolveReceiptStampLabel(receipt.saldoPendienteActualizado)
    : "A CUENTA";
  const isPaid = stamp === "PAGADO";

  return (
    <BottomSheet
      open={Boolean(receipt)}
      onClose={onClose}
      title="Comprobante de Pago"
      subtitle={receipt ? receipt.campamentoNombre : undefined}
    >
      {receipt && (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-xl border-x border-[var(--border)] bg-[var(--surface)]">
            <div
              aria-hidden="true"
              className="h-2.5 w-full border-b border-dashed border-[var(--border)] bg-[var(--bg)]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 6px 0, transparent 3.5px, var(--surface) 4px)",
                backgroundSize: "12px 10px"
              }}
            />

            <div className="relative space-y-3 p-4">
              <span
                aria-label={`Estado del pago: ${stamp}`}
                className={cn(
                  "pointer-events-none absolute right-3 top-3 inline-block -rotate-6 select-none rounded-md border-2 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.14em]",
                  isPaid
                    ? "border-emerald-700/70 bg-emerald-50/80 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-amber-700/70 bg-amber-50/80 text-amber-800 dark:border-amber-400/70 dark:bg-amber-950/50 dark:text-amber-300"
                )}
              >
                {stamp}
              </span>

              <div className="space-y-0.5 pr-20">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  Iglesia Río de Vida · Río II
                </p>
                <p className="text-[16px] font-bold text-[var(--text)]">
                  {receipt.participanteNombre}
                </p>
                <p className="text-[12.5px] tabular-nums text-[var(--text-muted)]">
                  {formatDateAR(receipt.fecha)}
                  {receipt.comprobante
                    ? ` · N° ${receipt.comprobante}`
                    : ` · REC-${receipt.pagoId.slice(0, 8).toUpperCase()}`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-dashed border-[var(--border)] pt-3 text-[12px]">
                <div>
                  <p className="text-[var(--text-muted)]">Concepto</p>
                  <p className="font-semibold text-[var(--text)]">
                    {receipt.cuotaNumero
                      ? `Cuota ${receipt.cuotaNumero}${receipt.concepto ? ` · ${receipt.concepto}` : ""}`
                      : receipt.concepto || "Pago a cuenta"}
                  </p>
                </div>
                <div>
                  <p className="text-[var(--text-muted)]">Medio de pago</p>
                  <p className="font-semibold text-[var(--text)]">
                    {formatMedioPagoLabel(receipt.medioPago)}
                  </p>
                </div>
                {receipt.participanteDni && !receipt.participanteDni.startsWith("SAMI-") && (
                  <div>
                    <p className="text-[var(--text-muted)]">DNI</p>
                    <p className="font-semibold tabular-nums text-[var(--text)]">
                      {formatDNI(receipt.participanteDni)}
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-dashed border-[var(--border)] pt-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Monto abonado
                  </p>
                  <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--primary)]">
                    {formatARS(receipt.montoAbonado)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Saldo pendiente
                  </p>
                  <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--text)]">
                    {formatARS(receipt.saldoPendienteActualizado)}
                  </p>
                </div>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="h-2.5 w-full border-t border-dashed border-[var(--border)] bg-[var(--bg)]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 6px 10px, transparent 3.5px, var(--surface) 4px)",
                backgroundSize: "12px 10px"
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void handleDownload("a4")}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[14px] font-semibold text-white"
            >
              <FileText className="h-4 w-4" />
              <span>Descargar PDF</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyWhatsApp()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 text-[14px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <Copy className="h-4 w-4" />
              <span>Copiar para WhatsApp</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownload("80mm")}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text)]"
            >
              <Receipt className="h-4 w-4" />
              <span>Ticket 80mm</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-semibold text-[var(--text)]"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
}
