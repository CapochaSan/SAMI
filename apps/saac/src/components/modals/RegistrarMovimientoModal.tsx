import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Copy,
  FileText,
  Gift,
  Receipt,
  Search,
  ShoppingBag
} from "lucide-react";
import {
  computeInstallmentBreakdown,
  normalizeSearchText
} from "@/adapters/campamentos-view.adapter";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { triggerPaymentCelebration } from "@/components/ui/CelebrationBurst";
import {
  usePlanesCuotasQuery,
  useResumenFinancieroQuery
} from "@/hooks/useCampamentosQueries";
import { formatARS, formatDateAR, formatDNI, toNumber } from "@/lib/format";
import {
  computeUpdatedPendingBalance,
  downloadPaymentReceiptPdf,
  formatReceiptWhatsAppText,
  normalizeMoneyString,
  resolveReceiptStampLabel,
  type PaymentReceiptData
} from "@/lib/receipt-generator";
import { cn } from "@/lib/utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import type { CampamentoListItem } from "@/types/campamentos";

export type MovimientoModalTab = "cobro" | "ventas" | "beca";

interface RegistrarMovimientoModalProps {
  open: boolean;
  onClose: () => void;
  campamento: CampamentoListItem;
  defaultTab?: MovimientoModalTab;
  preselectedInscripcionId?: string;
  onSuccess?: () => void;
}

function toCents(raw: string | number | null | undefined): number {
  const s = normalizeMoneyString(raw);
  const [w, f] = s.replace("-", "").split(".");
  const abs = Number(w ?? "0") * 100 + Number(((f ?? "") + "00").slice(0, 2));
  return s.startsWith("-") ? -abs : abs;
}

const VENTAS_SUGERENCIAS = [
  "Venta de Pizzas",
  "Locro solidario",
  "Rifas",
  "Empanadas",
  "Kiosco / Buffet"
];

export function RegistrarMovimientoModal({
  open,
  onClose,
  campamento,
  defaultTab = "cobro",
  preselectedInscripcionId,
  onSuccess
}: RegistrarMovimientoModalProps) {
  const queryClient = useQueryClient();
  const showSnackbar = useSnackbarStore((s) => s.show);

  const { data: resumen } = useResumenFinancieroQuery(campamento.id, open);
  const { data: planes = [] } = usePlanesCuotasQuery(campamento.id, open);

  const [tab, setTab] = useState<MovimientoModalTab>(defaultTab);
  const [participantSearch, setParticipantSearch] = useState("");
  const [selectedInscId, setSelectedInscId] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [medioPago, setMedioPago] = useState("EFECTIVO");
  const [comprobante, setComprobante] = useState("");
  const [cuotaNumero, setCuotaNumero] = useState("");
  const [concepto, setConcepto] = useState("");
  const [actividadVenta, setActividadVenta] = useState("Venta de Pizzas");
  const [motivoBeca, setMotivoBeca] = useState("Beca de ofrenda");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedReceipt, setConfirmedReceipt] =
    useState<PaymentReceiptData | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(defaultTab);
    setConfirmedReceipt(null);
    setParticipantSearch("");
    setMonto("");
    setComprobante("");
    setCuotaNumero("");
    setConcepto("");
    setFecha(new Date().toISOString().slice(0, 10));
    setMedioPago("EFECTIVO");
    if (preselectedInscripcionId) {
      setSelectedInscId(preselectedInscripcionId);
    } else if (resumen?.estadosCuenta[0]?.inscripcionId) {
      setSelectedInscId((prev) => prev || resumen.estadosCuenta[0]!.inscripcionId);
    }
  }, [defaultTab, open, preselectedInscripcionId, resumen?.estadosCuenta]);

  const cuentas = resumen?.estadosCuenta ?? [];

  const filteredCuentas = useMemo(() => {
    const q = normalizeSearchText(participantSearch);
    if (!q) return cuentas;
    return cuentas.filter((c) => {
      const hay = normalizeSearchText(`${c.nombreCompleto} ${c.dni ?? ""}`);
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [cuentas, participantSearch]);

  const selectedCuenta = useMemo(
    () => cuentas.find((c) => c.inscripcionId === selectedInscId) ?? null,
    [cuentas, selectedInscId]
  );

  const selectedPlan = useMemo(() => {
    if (!selectedCuenta?.planCuotasId) return null;
    return planes.find((p) => p.id === selectedCuenta.planCuotasId) ?? null;
  }, [planes, selectedCuenta?.planCuotasId]);

  const cuotasBreakdown = useMemo(() => {
    if (!selectedPlan || !selectedCuenta) return [];
    return computeInstallmentBreakdown(selectedPlan, selectedCuenta.totalCreditos);
  }, [selectedCuenta, selectedPlan]);

  const selectedCuota = cuotasBreakdown.find(
    (c) => String(c.numero) === cuotaNumero
  );

  const pozoDisponibleCents = toCents(resumen?.saldoDisponiblePozoOfrendas);
  const montoInputCents = toCents(monto);

  const cuotaPendienteCents = selectedCuota ? toCents(selectedCuota.pendiente) : 0;
  const showPartialCuotaAlert =
    tab === "cobro" &&
    selectedCuota !== undefined &&
    cuotaPendienteCents > 0 &&
    montoInputCents > 0 &&
    montoInputCents < cuotaPendienteCents;
  const showExcessCuotaAlert =
    tab === "cobro" &&
    selectedCuota !== undefined &&
    cuotaPendienteCents > 0 &&
    montoInputCents > cuotaPendienteCents;

  const exceedsPozo =
    tab === "beca" && montoInputCents > 0 && montoInputCents > pozoDisponibleCents;

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["finanzas-resumen", campamento.id]
      }),
      queryClient.invalidateQueries({ queryKey: ["pagos", campamento.id] }),
      queryClient.invalidateQueries({
        queryKey: ["movimientos", campamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["inscripciones", campamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["reporte-financiero", campamento.id]
      })
    ]);
  };

  const handleSelectCuota = (val: string) => {
    setCuotaNumero(val);
    if (!val) return;
    const found = cuotasBreakdown.find((c) => String(c.numero) === val);
    if (found && toCents(found.pendiente) > 0) {
      setMonto(found.pendiente);
    }
  };

  const handleCompletePending = () => {
    if (!selectedCuenta) return;
    if (toCents(selectedCuenta.saldoPendiente) > 0) {
      setMonto(normalizeMoneyString(selectedCuenta.saldoPendiente));
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!confirmedReceipt) return;
    try {
      await navigator.clipboard.writeText(
        formatReceiptWhatsAppText(confirmedReceipt)
      );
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCuenta) {
      showSnackbar({
        message: "Seleccioná un participante.",
        tone: "warning"
      });
      return;
    }
    const montoNum = Number(normalizeMoneyString(monto));
    if (!Number.isFinite(montoNum) || montoNum <= 0) {
      showSnackbar({
        message: "Ingresá un monto válido mayor a cero.",
        tone: "warning"
      });
      return;
    }

    if (tab === "beca" && toCents(montoNum) > pozoDisponibleCents) {
      showSnackbar({
        message: `El monto supera el saldo disponible en el Pozo de Ofrendas (${formatARS(resumen?.saldoDisponiblePozoOfrendas ?? "0")}).`,
        tone: "warning"
      });
      return;
    }

    setSubmitting(true);
    try {
      if (tab === "cobro") {
        const prevSaldo = selectedCuenta.saldoPendiente;
        const pago = await campamentosAdapter.registrarPago(campamento.id, {
          inscripcionId: selectedCuenta.inscripcionId,
          monto: montoNum,
          fecha,
          medioPago,
          concepto: concepto.trim() || null,
          cuotaNumero: cuotaNumero ? Number(cuotaNumero) : null,
          comprobante: comprobante.trim() || null
        });

        const updatedSaldo = computeUpdatedPendingBalance(prevSaldo, montoNum);
        await invalidateAll();
        onSuccess?.();

        if (toCents(updatedSaldo) === 0 && toCents(prevSaldo) > 0) {
          triggerPaymentCelebration();
        }

        setConfirmedReceipt({
          pagoId: pago.id,
          comprobante: pago.comprobante ?? (comprobante.trim() || null),
          fecha: pago.fecha || fecha,
          campamentoNombre: campamento.nombre,
          participanteNombre: selectedCuenta.nombreCompleto,
          participanteDni: selectedCuenta.dni,
          concepto: concepto.trim() || null,
          cuotaNumero: cuotaNumero ? Number(cuotaNumero) : null,
          medioPago,
          montoAbonado: normalizeMoneyString(montoNum),
          saldoPendienteActualizado: updatedSaldo
        });
        showSnackbar({
          message:
            toCents(updatedSaldo) === 0
              ? "Cobro registrado. ¡Cuenta 100% saldada!"
              : "Cobro registrado correctamente.",
          tone: "success"
        });
        return;
      }

      if (tab === "ventas") {
        const desc = [actividadVenta.trim(), concepto.trim()]
          .filter(Boolean)
          .join(" · ");
        await campamentosAdapter.registrarMovimiento(campamento.id, {
          tipo: "VENTA",
          categoria: "VENTA_AUTOGESTION",
          descripcion: desc || "Venta de autogestión",
          monto: montoNum,
          fecha,
          medioPago: "EFECTIVO",
          inscripcionId: selectedCuenta.inscripcionId,
          esSubsidioOfrenda: false
        });
        await invalidateAll();
        onSuccess?.();
        showSnackbar({
          message: "Crédito por venta acreditado a la cuenta.",
          tone: "success"
        });
        onClose();
        return;
      }

      // tab === "beca"
      await campamentosAdapter.registrarMovimiento(campamento.id, {
        tipo: "AJUSTE",
        categoria: "SUBSIDIO_OFRENDA",
        descripcion: motivoBeca.trim() || "Beca de ofrenda",
        monto: montoNum,
        fecha,
        medioPago: "OFRENDA",
        inscripcionId: selectedCuenta.inscripcionId,
        esSubsidioOfrenda: true
      });
      await invalidateAll();
      onSuccess?.();
      showSnackbar({
        message: "Beca de Ofrenda aplicada desde el pozo.",
        tone: "success"
      });
      onClose();
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo registrar el movimiento financiero.",
        tone: "error"
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        confirmedReceipt
          ? "Cobro confirmado"
          : "Registrar Movimiento Financiero"
      }
      subtitle={
        confirmedReceipt
          ? "Descargá el comprobante o compartilo por WhatsApp"
          : campamento.nombre
      }
    >
      {confirmedReceipt ? (() => {
        const stamp = resolveReceiptStampLabel(
          confirmedReceipt.saldoPendienteActualizado
        );
        const isPaid = stamp === "PAGADO";
        return (
        <div className="space-y-4">
          {/* Talonario físico editorial con borde superior/inferior troquelado y sello */}
          <div className="relative overflow-hidden rounded-xl border-x border-[var(--border)] bg-[var(--surface)]">
            {/* Troquelado superior */}
            <div
              aria-hidden="true"
              className="h-2.5 w-full border-b border-dashed border-[var(--border)] bg-[var(--bg)]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 6px 0, transparent 3.5px, var(--surface) 4px)",
                backgroundSize: "12px 10px"
              }}
            />

            <div className="relative p-4">
              {/* Sello tipográfico sobrio rotado */}
              <span
                aria-label={`Estado del pago: ${stamp}`}
                className={cn(
                  "pointer-events-none absolute right-3 top-3 inline-block -rotate-6 select-none rounded-md border-2 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.14em]",
                  isPaid
                    ? "border-emerald-700/70 bg-emerald-50/75 text-emerald-800 dark:border-emerald-400/70 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-amber-700/70 bg-amber-50/75 text-amber-800 dark:border-amber-400/70 dark:bg-amber-950/50 dark:text-amber-300"
                )}
              >
                {stamp}
              </span>

              <div className="flex items-start gap-3 pr-20">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--primary)]" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[15px] font-bold text-[var(--text)]">
                    Pago imputado a {confirmedReceipt.participanteNombre}
                  </p>
                  <p className="text-[12.5px] tabular-nums text-[var(--text-muted)]">
                    Fecha: {formatDateAR(confirmedReceipt.fecha)}
                    {confirmedReceipt.comprobante
                      ? ` · N° ${confirmedReceipt.comprobante}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-dashed border-[var(--border)] pt-3">
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Monto abonado
                  </p>
                  <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--primary)]">
                    {formatARS(confirmedReceipt.montoAbonado)}
                  </p>
                </div>
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Saldo pendiente
                  </p>
                  <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--text)]">
                    {formatARS(confirmedReceipt.saldoPendienteActualizado)}
                  </p>
                </div>
              </div>
            </div>

            {/* Troquelado inferior */}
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
              onClick={() => void downloadPaymentReceiptPdf(confirmedReceipt, "a4")}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[14px] font-semibold text-white"
            >
              <FileText className="h-4 w-4" />
              <span>Descargar Ticket PDF</span>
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
              onClick={() => void downloadPaymentReceiptPdf(confirmedReceipt, "80mm")}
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
        );
      })() : (
        <form onSubmit={handleSubmit} className="space-y-4 overflow-x-hidden">
          {/* 3 pestañas segmentadas */}
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
            {(
              [
                { id: "cobro", shortLabel: "Cobro", label: "Cobro", Icon: Banknote },
                { id: "ventas", shortLabel: "Ventas", label: "Ventas", Icon: ShoppingBag },
                { id: "beca", shortLabel: "Beca", label: "Beca Ofrenda", Icon: Gift }
              ] as const
            ).map((t) => {
              const Icon = t.Icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "inline-flex min-h-[42px] min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 text-[12.5px] font-semibold transition sm:gap-1.5 sm:px-2 sm:text-[13px]",
                    active
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="sm:hidden">{t.shortLabel}</span>
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Aviso de Pozo en pestaña Beca de Ofrenda */}
          {tab === "beca" && (
            <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-3.5 py-3 text-[13px]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                Saldo disponible en el Pozo de Ofrendas
              </p>
              <p className="mt-0.5 text-[20px] font-extrabold tabular-nums text-[var(--text)]">
                {formatARS(resumen?.saldoDisponiblePozoOfrendas ?? "0.00")}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Este importe se descuenta del fondo común y se acredita al participante seleccionado.
              </p>
            </div>
          )}

          {/* Participante */}
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold text-[var(--text)]">
              {tab === "beca" ? "Participante beneficiario" : "Participante"}
            </label>
            {!preselectedInscripcionId && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Filtrar participante por nombre o DNI..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px]"
                />
              </div>
            )}
            <select
              required
              disabled={Boolean(preselectedInscripcionId)}
              value={selectedInscId}
              onChange={(e) => {
                setSelectedInscId(e.target.value);
                setCuotaNumero("");
              }}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] disabled:opacity-80"
            >
              <option value="">Seleccionar participante...</option>
              {filteredCuentas.map((c) => (
                <option key={c.inscripcionId} value={c.inscripcionId}>
                  {c.nombreCompleto}
                  {c.dni && !c.dni.startsWith("SAMI-")
                    ? ` · DNI ${formatDNI(c.dni)}`
                    : ""}
                  {` · Saldo ${formatARS(c.saldoPendiente)}`}
                </option>
              ))}
            </select>
            {selectedCuenta && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[12px] tabular-nums">
                <span className="text-[var(--text-muted)]">
                  Tarifa {formatARS(selectedCuenta.tarifaAplicable)} · Abonado{" "}
                  {formatARS(selectedCuenta.totalCreditos)}
                </span>
                <span className="font-bold text-[var(--text)]">
                  Saldo pendiente: {formatARS(selectedCuenta.saldoPendiente)}
                </span>
              </div>
            )}
          </div>

          {/* Asociar a Cuota (solo en Cobro) */}
          {tab === "cobro" && selectedPlan && cuotasBreakdown.length > 0 && (
            <div className="space-y-1.5">
              <label className="block text-[13px] font-semibold text-[var(--text)]">
                Asociar a Cuota ({selectedPlan.nombre})
              </label>
              <select
                value={cuotaNumero}
                onChange={(e) => handleSelectCuota(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
              >
                <option value="">Pago a cuenta / Concepto libre</option>
                {cuotasBreakdown.map((c) => (
                  <option key={c.numero} value={String(c.numero)}>
                    Cuota {c.numero}: {c.descripcion} (vence{" "}
                    {formatDateAR(c.vencimiento)}) — Pend.{" "}
                    {formatARS(c.pendiente)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Monto + Fecha */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-[12.5px] font-semibold text-[var(--text)] sm:text-[13px]">
                  {tab === "beca" ? "Monto (ARS)" : "Monto (ARS)"}
                </label>
                {selectedCuenta &&
                  toNumber(selectedCuenta.saldoPendiente) > 0 && (
                    <button
                      type="button"
                      onClick={handleCompletePending}
                      className="text-[11.5px] font-semibold text-[var(--primary)] hover:underline sm:text-[12px]"
                    >
                      Saldar
                    </button>
                  )}
              </div>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="0.00"
                className="box-border block min-h-[44px] w-full min-w-0 max-w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label className="block text-[12.5px] font-semibold text-[var(--text)] sm:text-[13px]">
                Fecha
              </label>
              <input
                type="date"
                required
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="box-border block min-h-[44px] w-full min-w-0 max-w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>

          {showPartialCuotaAlert && selectedCuota && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Pago parcial sobre la Cuota {selectedCuota.numero}: quedarán{" "}
                <strong className="tabular-nums">
                  {formatARS(
                    computeUpdatedPendingBalance(selectedCuota.pendiente, monto)
                  )}
                </strong>{" "}
                pendientes en esa cuota.
              </span>
            </div>
          )}

          {showExcessCuotaAlert && selectedCuota && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-[12px] text-sky-900 dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                El monto supera lo pendiente de la Cuota {selectedCuota.numero} (
                {formatARS(selectedCuota.pendiente)}). El excedente se imputará a
                las cuotas siguientes o a cuenta.
              </span>
            </div>
          )}

          {exceedsPozo && (
            <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                El importe ingresado supera el saldo disponible en el Pozo de
                Ofrendas ({formatARS(resumen?.saldoDisponiblePozoOfrendas ?? "0")}).
              </span>
            </div>
          )}

          {/* Campos específicos por tab */}
          {tab === "cobro" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[var(--text)]">
                    Método de Pago
                  </label>
                  <select
                    value={medioPago}
                    onChange={(e) => setMedioPago(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
                  >
                    <option value="EFECTIVO">Efectivo (Caja)</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="MERCADO_PAGO">Mercado Pago</option>
                    <option value="OTRO">Otro</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-[var(--text)]">
                    N° Comprobante (opcional)
                  </label>
                  <input
                    type="text"
                    value={comprobante}
                    onChange={(e) => setComprobante(e.target.value)}
                    placeholder="Ej. 0001-0452"
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[13px] font-semibold text-[var(--text)]">
                  Concepto (opcional)
                </label>
                <input
                  type="text"
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  placeholder="Ej. Seña inicial, pago en efectivo..."
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
                />
              </div>
            </>
          )}

          {tab === "ventas" && (
            <>
              <div className="space-y-1.5">
                <label className="block text-[13px] font-semibold text-[var(--text)]">
                  Descripción / campaña de venta
                </label>
                <input
                  type="text"
                  required
                  value={actividadVenta}
                  onChange={(e) => setActividadVenta(e.target.value)}
                  placeholder="Ej. Venta de Pizzas, Locro, Rifas"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {VENTAS_SUGERENCIAS.map((sug) => (
                    <button
                      key={sug}
                      type="button"
                      onClick={() => setActividadVenta(sug)}
                      className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
                    >
                      {sug}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-[13px] font-semibold text-[var(--text)]">
                  Concepto / detalle (opcional)
                </label>
                <input
                  type="text"
                  value={concepto}
                  onChange={(e) => setConcepto(e.target.value)}
                  placeholder="Ej. 3 docenas entregadas"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
                />
              </div>
            </>
          )}

          {tab === "beca" && (
            <div className="space-y-1.5">
              <label className="block text-[13px] font-semibold text-[var(--text)]">
                Motivo / nota opcional
              </label>
              <input
                type="text"
                value={motivoBeca}
                onChange={(e) => setMotivoBeca(e.target.value)}
                placeholder="Ej. Beca parcial por hermanos"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px]"
              />
            </div>
          )}

          <div className="sticky bottom-0 -mx-1 bg-[var(--surface)]/95 px-1 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
            <button
              type="submit"
              disabled={submitting || exceedsPozo}
              className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-bold text-white disabled:opacity-50"
            >
              {submitting
                ? "Guardando..."
                : tab === "cobro"
                  ? "Confirmar cobro y emitir Ticket"
                  : tab === "ventas"
                    ? "Acreditar venta"
                    : "Aplicar Beca de Ofrenda"}
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
