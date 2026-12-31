"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, HeartHandshake, Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

export function ConfiguracionAusenciasCard() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: samiQueryKeys.configAusenciasIglesia(),
    queryFn: () => samiWebApi.obtenerConfiguracionAusencias(),
    staleTime: 60_000
  });

  const [umbral, setUmbral] = useState(3);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data?.umbralAusenciasConsecutivas) {
      setUmbral(data.umbralAusenciasConsecutivas);
    }
  }, [data?.umbralAusenciasConsecutivas]);

  async function guardar(nuevo: number) {
    const clamped = Math.max(2, Math.min(10, Math.round(nuevo)));
    setUmbral(clamped);
    setGuardando(true);
    setMensaje(null);
    setError(null);
    try {
      const res = await samiWebApi.actualizarConfiguracionAusencias(clamped);
      setUmbral(res.umbralAusenciasConsecutivas);
      setMensaje(res.mensaje);
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.configAusenciasIglesia()
      });
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.alertasAusenciasRoot()
      });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el umbral de acompañamiento."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEF6E6] text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
          <HeartHandshake className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Umbral de acompañamiento por ausencias
          </h3>
          <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Avisar a encargados y pastores cuando una persona acumule esta
            cantidad de ausencias seguidas en células o clases (no aplica a
            cultos generales).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
        <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
          Ausencias consecutivas
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={guardando || umbral <= 2}
            onClick={() => void guardar(umbral - 1)}
            aria-label="Reducir umbral de ausencias"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#DCD8CE] bg-white text-[#1C1B18] hover:bg-[#EFECE6] disabled:opacity-40 dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="min-w-[2.5rem] text-center text-base font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
            {umbral}
          </span>
          <button
            type="button"
            disabled={guardando || umbral >= 10}
            onClick={() => void guardar(umbral + 1)}
            aria-label="Aumentar umbral de ausencias"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#DCD8CE] bg-white text-[#1C1B18] hover:bg-[#EFECE6] disabled:opacity-40 dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-[#FDECEC] px-3 py-2 text-xs text-[#991B1B] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {error}
        </p>
      ) : null}
      {mensaje ? (
        <p className="flex items-center gap-1.5 text-xs font-medium text-[#156A3B] dark:text-[#6EE7A0]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{mensaje}</span>
        </p>
      ) : null}
    </div>
  );
}
