"use client";

import { Check, Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface SincronizarIcsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SincronizarIcsModal({
  open,
  onClose
}: SincronizarIcsModalProps) {
  const [url, setUrl] = useState("");
  const [cargando, setCargando] = useState(false);
  const [regenerando, setRegenerando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let activo = true;
    setCargando(true);
    setError(null);
    setCopiado(false);
    samiWebApi
      .obtenerTokenIcs()
      .then((res) => {
        if (activo) setUrl(res.url);
      })
      .catch((err) => {
        if (activo) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "No pudimos obtener tu enlace de calendario."
          );
        }
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [open]);

  async function manejarCopiar() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      setError("No pudimos copiar automáticamente. Seleccionalo manualmente.");
    }
  }

  async function manejarRegenerar() {
    setRegenerando(true);
    setError(null);
    setCopiado(false);
    try {
      const res = await samiWebApi.regenerarTokenIcs();
      setUrl(res.url);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos regenerar el enlace."
      );
    } finally {
      setRegenerando(false);
    }
  }

  return (
    <BottomSheet
      open={open}
      title="Sincronizar con mi calendario (.ics)"
      subtitle="Agregá esta URL en Google Calendar, Apple Calendar o Outlook para ver tus reuniones y horarios."
      onClose={onClose}
    >
      <div className="space-y-4">
        {error ? (
          <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
            {error}
          </p>
        ) : null}

        <div className="space-y-2">
          <label
            htmlFor="ics-feed-url"
            className="block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
          >
            Enlace de suscripción (.ics)
          </label>
          <input
            id="ics-feed-url"
            type="text"
            readOnly
            value={cargando ? "Generando enlace..." : url}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={cargando || !url}
            onClick={() => void manejarCopiar()}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
          >
            {copiado ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Enlace copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>Copiar enlace</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={cargando || regenerando}
            onClick={() => void manejarRegenerar()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <RefreshCw
              className={`h-4 w-4 ${regenerando ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{regenerando ? "Regenerando..." : "Regenerar enlace"}</span>
          </button>
        </div>

        <p className="rounded-xl bg-[#F7F5F0] p-3 text-xs text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
          Al regenerar el enlace se revoca inmediatamente el anterior. El calendario incluye únicamente tus reuniones generales y ministeriales (nunca datos de Consejería RN-06).
        </p>
      </div>
    </BottomSheet>
  );
}
