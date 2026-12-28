import { useEffect, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Check, DollarSign, Tag } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useTarifasDiferenciadasQuery } from "@/hooks/useCampamentosQueries";
import { formatARS } from "@/lib/format";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import type { CampamentoListItem, InscripcionDetalle } from "@/types/campamentos";

export interface TarifaInscripcionModalProps {
  open: boolean;
  onClose: () => void;
  campamento: CampamentoListItem;
  inscripcion: InscripcionDetalle | null;
}

type ModoTarifa = "BASE" | "CATALOGO" | "MANUAL";

export function TarifaInscripcionModal({
  open,
  onClose,
  campamento,
  inscripcion
}: TarifaInscripcionModalProps) {
  const queryClient = useQueryClient();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const { data: tarifas = [] } = useTarifasDiferenciadasQuery(
    campamento.id,
    open
  );

  const [modo, setModo] = useState<ModoTarifa>("BASE");
  const [tarifaId, setTarifaId] = useState("");
  const [montoManual, setMontoManual] = useState("");
  const [motivo, setMotivo] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tarifasActivas = tarifas.filter((t) => t.activa || t.id === tarifaId);
  const tarifaBaseMonto =
    inscripcion?.rol === "PROFE" ? campamento.costoProfe : campamento.costoBase;

  useEffect(() => {
    if (!open || !inscripcion) return;
    setError(null);
    if (inscripcion.tarifaDiferenciadaId) {
      setModo("CATALOGO");
      setTarifaId(inscripcion.tarifaDiferenciadaId);
      setMontoManual("");
      setMotivo("");
    } else if (
      inscripcion.costoPersonalizado !== null &&
      inscripcion.costoPersonalizado !== undefined
    ) {
      setModo("MANUAL");
      setTarifaId("");
      setMontoManual(String(inscripcion.costoPersonalizado));
      setMotivo(inscripcion.motivoCostoPersonalizado ?? "");
    } else {
      setModo("BASE");
      setTarifaId("");
      setMontoManual("");
      setMotivo("");
    }
  }, [inscripcion, open]);

  if (!inscripcion) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (modo === "CATALOGO" && !tarifaId) {
      setError("Seleccioná una tarifa del catálogo.");
      return;
    }

    if (modo === "MANUAL") {
      const num = Number(montoManual);
      if (!Number.isFinite(num) || num < 0) {
        setError("Ingresá un monto numérico válido (mayor o igual a 0).");
        return;
      }
      if (motivo.trim().length < 5) {
        setError(
          "Ingresá un motivo o justificación de al menos 5 caracteres para la tarifa manual."
        );
        return;
      }
    }

    setSaving(true);
    try {
      await campamentosAdapter.actualizarTarifaInscripcion(
        campamento.id,
        inscripcion.id,
        modo === "BASE"
          ? { modo: "BASE" }
          : modo === "CATALOGO"
            ? { modo: "CATALOGO", tarifaDiferenciadaId: tarifaId }
            : {
                modo: "MANUAL",
                costoPersonalizado: Number(montoManual),
                motivoCostoPersonalizado: motivo.trim()
              }
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["inscripciones", campamento.id] }),
        queryClient.invalidateQueries({
          queryKey: ["finanzas-resumen", campamento.id]
        }),
        queryClient.invalidateQueries({ queryKey: ["tarifas", campamento.id] })
      ]);

      showSnackbar({
        message: "Tarifa del participante actualizada.",
        tone: "success"
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo actualizar la tarifa."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Tarifa · ${inscripcion.apellido} ${inscripcion.nombre}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-[13px] text-[var(--text-muted)]">
          Precedencia financiera: <strong className="text-[var(--text)]">Manual &gt; Catálogo &gt; Base</strong>.
        </p>

        {/* Selector de modo */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
          {(
            [
              { id: "BASE", label: "Base" },
              { id: "CATALOGO", label: "Catálogo" },
              { id: "MANUAL", label: "Manual" }
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setModo(opt.id);
                setError(null);
              }}
              className={`min-h-[42px] rounded-lg px-2 text-[13px] font-semibold transition-colors ${
                modo === opt.id
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {modo === "BASE" && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)]/70 p-4 text-[13px]">
            <p className="font-semibold text-[var(--text)]">
              Tarifa general según rol ({inscripcion.rol === "PROFE" ? "Profe" : "Acampante"})
            </p>
            <p className="mt-1 text-[20px] font-extrabold tabular-nums text-[var(--primary)]">
              {formatARS(tarifaBaseMonto)}
            </p>
          </div>
        )}

        {modo === "CATALOGO" && (
          <div className="space-y-2">
            {tarifasActivas.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[13px] text-[var(--text-muted)]">
                Todavía no hay tarifas diferenciadas en el catálogo. Podés crearlas desde Configuración → Tarifas.
              </p>
            ) : (
              <div className="space-y-2">
                {tarifasActivas.map((t) => {
                  const selected = tarifaId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTarifaId(t.id)}
                      className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        selected
                          ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                          : "border-[var(--border)] bg-[var(--surface)]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--text)]">
                          <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                          <span className="truncate">{t.nombre}</span>
                        </p>
                        {t.descripcion && (
                          <p className="truncate text-[12px] text-[var(--text-muted)]">
                            {t.descripcion}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[14px] font-bold tabular-nums text-[var(--text)]">
                          {formatARS(t.monto)}
                        </span>
                        {selected && <Check className="h-4 w-4 text-[var(--primary)]" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {modo === "MANUAL" && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold text-[var(--text)]">
                Monto personalizado (ARS)
              </label>
              <div className="relative">
                <DollarSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  value={montoManual}
                  onChange={(e) => setMontoManual(e.target.value)}
                  placeholder="Ej. 45000"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px] tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold text-[var(--text)]">
                Motivo / justificación obligatoria{" "}
                <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. Beca parcial otorgada por pastoral / Hermano adicional / Descuento por servicio..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[15px]"
              />
              <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                Mínimo 5 caracteres ({motivo.trim().length}/5).
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
        >
          {saving ? "Guardando..." : "Guardar tarifa"}
        </button>
      </form>
    </BottomSheet>
  );
}
