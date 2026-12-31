"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  X,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { MiProximoTurnoItemDto } from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

function formatearFechaTurno(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
}

export function MisProximosTurnosWidget() {
  const queryClient = useQueryClient();
  const [rechazandoId, setRechazandoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: turnos = [], isLoading } = useQuery({
    queryKey: samiQueryKeys.misProximosTurnos(),
    queryFn: () => samiWebApi.listarMisProximosTurnos(),
    staleTime: 60_000
  });

  async function responderOptimista(
    turnoId: string,
    estado: "CONFIRMADO" | "RECHAZADO",
    motivoRechazo?: string
  ) {
    setErrorMsg(null);
    const key = samiQueryKeys.misProximosTurnos();
    const prev =
      queryClient.getQueryData<MiProximoTurnoItemDto[]>(key) ?? [];

    // Actualización optimista 0 ms
    queryClient.setQueryData<MiProximoTurnoItemDto[]>(key, (old = []) =>
      old.map((t) =>
        t.id === turnoId
          ? {
              ...t,
              estado,
              motivoRechazo:
                estado === "RECHAZADO" ? (motivoRechazo ?? null) : null,
              confirmadoEn: new Date().toISOString()
            }
          : t
      )
    );
    setRechazandoId(null);
    setMotivo("");

    try {
      const actualizado = await samiWebApi.responderMiTurno(turnoId, {
        estado,
        motivoRechazo:
          estado === "RECHAZADO" ? (motivoRechazo?.trim() || null) : null
      });
      queryClient.setQueryData<MiProximoTurnoItemDto[]>(key, (old = []) =>
        old.map((t) => (t.id === turnoId ? actualizado : t))
      );
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.detalleTurnosRoot()
      });
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.bandejaNotificaciones()
      });
    } catch (err) {
      // Rollback ante error
      queryClient.setQueryData<MiProximoTurnoItemDto[]>(key, prev);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar tu respuesta. Probá de nuevo."
      );
    }
  }

  return (
    <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Mis Próximos Turnos
            </h2>
            <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Confirmá tu disponibilidad para los próximos encuentros
            </p>
          </div>
        </div>
        <Link
          href="/agenda"
          className="shrink-0 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          Agenda
        </Link>
      </div>

      {errorMsg ? (
        <p className="mb-2.5 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 py-2 text-xs text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {errorMsg}
        </p>
      ) : null}

      {isLoading ? (
        <div className="h-10 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
      ) : turnos.length === 0 ? (
        <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          No tenés turnos asignados próximamente.
        </p>
      ) : (
        <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
          {turnos.map((t) => {
            const esRechazoAbierto = rechazandoId === t.id;
            return (
              <li key={t.id} className="space-y-2 py-2.5 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                        {t.rolTurno}
                      </span>
                      <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {t.reunionTitulo}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {formatearFechaTurno(t.fechaInicio)}
                      </span>
                      {t.lugar ? (
                        <span className="inline-flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3" aria-hidden="true" />
                          {t.lugar}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Estado / Acciones */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    {t.estado === "CONFIRMADO" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EC] px-2.5 py-1 text-[11px] font-semibold text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Confirmado
                      </span>
                    ) : t.estado === "RECHAZADO" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-2.5 py-1 text-[11px] font-semibold text-[#A82020] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
                        <XCircle className="h-3 w-3" aria-hidden="true" />
                        No puedo
                      </span>
                    ) : null}
                  </div>
                </div>

                {t.estado !== "CONFIRMADO" && !esRechazoAbierto ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void responderOptimista(t.id, "CONFIRMADO")}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657] sm:flex-none"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirmar</span>
                    </button>
                    {t.estado !== "RECHAZADO" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRechazandoId(t.id);
                          setMotivo("");
                        }}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#4E4B45] transition hover:border-[#F4C2C2] hover:bg-[#FDECEC] hover:text-[#A82020] sm:flex-none dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>No puedo</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {esRechazoAbierto ? (
                  <div className="space-y-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
                    <input
                      type="text"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      maxLength={200}
                      placeholder="Motivo breve opcional (ej. viaje, trabajo)"
                      className="min-h-[40px] w-full rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-xs dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setRechazandoId(null)}
                        className="min-h-[36px] rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-xs font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void responderOptimista(t.id, "RECHAZADO", motivo)
                        }
                        className="min-h-[36px] rounded-lg bg-[#A82020] px-3 text-xs font-semibold text-white hover:bg-[#8B1A1A]"
                      >
                        Avisar al líder
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
