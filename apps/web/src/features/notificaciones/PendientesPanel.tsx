"use client";

import {
  ArrowRight,
  CalendarCheck,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { BandejaNotificacionesDto } from "../../shared/contracts";

function formatearFechaCorta(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  })
    .format(dt)
    .replace(".", "");
}

export interface PendientesPanelContentProps {
  bandeja: BandejaNotificacionesDto;
  isLoading: boolean;
  onResponderTurno: (
    turnoId: string,
    estado: "CONFIRMADO" | "RECHAZADO",
    motivo?: string | null
  ) => Promise<void>;
  onNavigate?: () => void;
}

export function PendientesPanelContent({
  bandeja,
  isLoading,
  onResponderTurno,
  onNavigate
}: PendientesPanelContentProps) {
  const [rechazandoId, setRechazandoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    turnosPorConfirmar,
    celulasPendientesAsistencia,
    proximosTurnosConfirmados
  } = bandeja.pendientes;

  const sinAcciones =
    turnosPorConfirmar.length === 0 &&
    celulasPendientesAsistencia.length === 0;

  async function manejarRespuesta(
    turnoId: string,
    estado: "CONFIRMADO" | "RECHAZADO"
  ) {
    setErrorMsg(null);
    const motivoFinal = estado === "RECHAZADO" ? motivo.trim() || null : null;
    setRechazandoId(null);
    setMotivo("");
    try {
      await onResponderTurno(turnoId, estado, motivoFinal);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar tu respuesta."
      );
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-2.5 py-2">
        <div className="h-14 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
        <div className="h-14 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {errorMsg ? (
        <p
          role="alert"
          className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 py-2 text-xs font-medium text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
        >
          {errorMsg}
        </p>
      ) : null}

      {/* Turnos por confirmar */}
      {turnosPorConfirmar.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
            Turnos por confirmar ({turnosPorConfirmar.length})
          </h3>
          <ul className="divide-y divide-[#EFECE6] overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {turnosPorConfirmar.map((t) => {
              const abriendoMotivo = rechazandoId === t.turnoId;
              return (
                <li key={t.turnoId} className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={t.enlaceRuta}
                      onClick={onNavigate}
                      className="min-w-0 flex-1"
                    >
                      <p className="truncate text-[14px] font-semibold text-[#1C1B18] hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#7DD3DF]">
                        {t.rolTurno}
                        {t.grupoNombre ? ` · ${t.grupoNombre}` : ""}
                      </p>
                      <p className="truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {t.reunionTitulo} · {formatearFechaCorta(t.fechaHora)}
                      </p>
                    </Link>
                  </div>

                  {abriendoMotivo ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        placeholder="Motivo breve (opcional)"
                        className="min-h-[40px] w-full rounded-lg border border-[#DCD8CE] bg-[#FAF9F6] px-2.5 text-[16px] text-[#1C1B18] sm:text-xs dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setRechazandoId(null);
                            setMotivo("");
                          }}
                          className="min-h-[40px] rounded-lg border border-[#DCD8CE] px-2.5 text-xs font-semibold text-[#4E4B45] dark:border-[#3A3E3C] dark:text-[#D1CEC7]"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void manejarRespuesta(t.turnoId, "RECHAZADO")
                          }
                          className="min-h-[40px] rounded-lg bg-[#A82020] px-2.5 text-xs font-semibold text-white hover:bg-[#8E1A1A]"
                        >
                          Confirmar ausencia
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void manejarRespuesta(t.turnoId, "CONFIRMADO")
                        }
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657]"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Confirmar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRechazandoId(t.turnoId);
                          setMotivo("");
                        }}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-[#F4C2C2] bg-[#FDECEC] px-3 text-xs font-semibold text-[#A82020] transition hover:bg-[#FADADA] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>No puedo</span>
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* Asistencia de célula pendiente */}
      {celulasPendientesAsistencia.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A5B06] dark:text-[#FCD34D]">
            Asistencia de célula pendiente
          </h3>
          <div className="space-y-2">
            {celulasPendientesAsistencia.map((c) => (
              <div
                key={c.celulaId}
                className="flex flex-col gap-2 rounded-xl border border-[#F3D9A4] bg-[#FEF6E6] p-3 dark:border-[#5C411D] dark:bg-[#2B2214]"
              >
                <div className="flex items-start gap-2">
                  <Users
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06] dark:text-[#FCD34D]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#7A4704] dark:text-[#FDE68A]">
                      Célula {c.celulaNombre}
                    </p>
                    <p className="text-xs tabular-nums text-[#7A4704]/85 dark:text-[#FCD34D]/85">
                      Falta cargar asistencia de esta semana
                      {c.diasSinRegistro >= 7
                        ? ` (${c.diasSinRegistro} días sin registro)`
                        : ""}
                    </p>
                  </div>
                </div>
                <Link
                  href={c.enlaceRuta}
                  onClick={onNavigate}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#9A5B06] px-3 text-xs font-semibold text-white transition hover:bg-[#7A4704]"
                >
                  <span>Cargar asistencia</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Estado vacío cálido si no hay acciones pendientes */}
      {sinAcciones ? (
        <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-[#DCD8CE] bg-[#FAF9F6] px-4 py-5 text-center dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <CheckCircle2
            className="h-6 w-6 text-[#2D6A4F] dark:text-[#74A57F]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="text-[13.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Estás al día
          </p>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            No tenés turnos por confirmar ni asistencias pendientes.
          </p>
        </div>
      ) : null}

      {/* Próximos turnos confirmados (máx. 5) */}
      {proximosTurnosConfirmados.length > 0 ? (
        <section className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
            Próximos turnos confirmados
          </h3>
          <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {proximosTurnosConfirmados.slice(0, 5).map((t) => (
              <li key={t.turnoId}>
                <Link
                  href={t.enlaceRuta}
                  onClick={onNavigate}
                  className="flex min-h-[44px] items-center gap-2.5 px-3 py-2 transition hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                >
                  <CalendarCheck
                    className="h-4 w-4 shrink-0 text-[#2D6A4F] dark:text-[#74A57F]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {t.rolTurno} · {t.reunionTitulo}
                    </p>
                    <p className="truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      {formatearFechaCorta(t.fechaHora)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex items-center justify-between border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
        <span className="inline-flex items-center gap-1 text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Actualizado en vivo
        </span>
        <Link
          href="/agenda"
          onClick={onNavigate}
          className="inline-flex min-h-[36px] items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <span>Ir a Agenda</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
