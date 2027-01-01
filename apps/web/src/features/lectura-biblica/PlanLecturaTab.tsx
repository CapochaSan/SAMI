"use client";

import {
  Bell,
  BookOpenCheck,
  Calendar,
  Flame,
  Info,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { ProgresoDiaLecturaDto } from "../../shared/contracts";
import { PlanLecturaDiaControls } from "./PlanLecturaDiaControls";
import {
  derivarEstadoDiaLectura,
  MESES_CORTOS,
  MESES_LARGOS,
  toggleDiaCompletoProgreso,
  togglePasajeProgreso,
  useActualizarPreferenciaLectura,
  useActualizarProgresoLectura,
  usePlanLecturaMes,
  usePlanLecturaResumen
} from "./usePlanLectura";

type FiltroRapido = "TODOS" | "ATRASADOS" | "EN_PROGRESO";

const HORAS_RECORDATORIO = Array.from({ length: 17 }, (_, i) => {
  const h = String(i + 6).padStart(2, "0");
  return `${h}:00`;
});

function buildProgreso(raw?: {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}): ProgresoDiaLecturaDto {
  const base = raw ?? {
    ntLeido: false,
    atLeido: false,
    complementarioLeido: false
  };
  return { ...base, estado: derivarEstadoDiaLectura(base) };
}

export function PlanLecturaTab() {
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroRapido>("TODOS");
  const [mesSeleccionado, setMesSeleccionado] = useState<number>(() => {
    const now = new Date();
    const m = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Argentina/Cordoba",
      month: "numeric"
    }).format(now);
    const parsed = Number(m);
    return parsed >= 1 && parsed <= 12 ? parsed : 1;
  });

  const resumenQuery = usePlanLecturaResumen();
  const resumen = resumenQuery.data;
  const anioActivo = resumen?.anio ?? new Date().getFullYear();

  const mesQuery = usePlanLecturaMes(
    anioActivo,
    mesSeleccionado,
    Boolean(resumen) && filtro !== "ATRASADOS"
  );

  const progresoMutation = useActualizarProgresoLectura({
    onError: (msg) => setErrorBanner(msg)
  });

  const prefMutation = useActualizarPreferenciaLectura({
    onError: (msg) => setErrorBanner(msg)
  });

  useEffect(() => {
    if (!errorBanner) return;
    const t = window.setTimeout(() => setErrorBanner(null), 4000);
    return () => window.clearTimeout(t);
  }, [errorBanner]);

  const diasMesFiltrados = useMemo(() => {
    const lista = mesQuery.data?.dias ?? [];
    if (filtro === "EN_PROGRESO") {
      return lista.filter((d) => d.progreso.estado === "PARCIAL");
    }
    return lista;
  }, [filtro, mesQuery.data?.dias]);

  const manejarToggleDia = (
    diaDelAnio: number,
    actual: ProgresoDiaLecturaDto
  ) => {
    const next = toggleDiaCompletoProgreso(actual);
    progresoMutation.mutate({
      anio: anioActivo,
      diaDelAnio,
      ntLeido: next.ntLeido,
      atLeido: next.atLeido,
      complementarioLeido: next.complementarioLeido
    });
  };

  const manejarTogglePasaje = (
    diaDelAnio: number,
    actual: ProgresoDiaLecturaDto,
    pasaje: "NT" | "AT" | "COMPLEMENTARIO"
  ) => {
    const next = togglePasajeProgreso(actual, pasaje);
    progresoMutation.mutate({
      anio: anioActivo,
      diaDelAnio,
      ntLeido: next.ntLeido,
      atLeido: next.atLeido,
      complementarioLeido: next.complementarioLeido
    });
  };

  if (resumenQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 py-2">
        <div className="h-36 animate-pulse rounded-2xl border border-[#DDD6C8] bg-[#EFECE4] dark:border-[#342F29] dark:bg-[#1F1D1A]" />
        <div className="h-20 animate-pulse rounded-2xl border border-[#DDD6C8] bg-[#EFECE4] dark:border-[#342F29] dark:bg-[#1F1D1A]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[#DDD6C8] bg-[#EFECE4] dark:border-[#342F29] dark:bg-[#1F1D1A]" />
      </div>
    );
  }

  if (resumenQuery.isError || !resumen) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-rose-300 bg-rose-50 px-5 py-6 text-center text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
        No pudimos cargar tu Plan de Lectura Anual. Revisá tu conexión e intentá nuevamente.
      </div>
    );
  }

  const hoy = resumen.hoy;
  const stats = resumen.estadisticas;
  const pref = resumen.preferencia;

  return (
    <div className="-mx-3.5 -mt-3 min-h-[calc(100dvh-64px)] bg-[#F7F6F2] px-3.5 py-4 [touch-action:pan-y] md:-mx-6 md:-my-6 md:px-6 md:py-6 dark:bg-[#161513]">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpenCheck
                className="h-5 w-5 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h1 className="truncate text-[20px] font-semibold tracking-tight text-[#1C1A17] md:text-[22px] dark:text-[#F4F1EA]">
                Plan de Lectura Anual
              </h1>
              <span className="shrink-0 rounded-full border border-[#DDD6C8] bg-[#EFECE4] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#5C564C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#B9B1A4]">
                {resumen.anio}
              </span>
            </div>
          </div>
          <p className="text-[12.5px] text-[#6E675C] md:text-[13px] dark:text-[#A39C90]">
            Tres pasajes diarios (NT, AT y Salmos/Proverbios). Marcá el día completo o cada lectura por separado.
          </p>
        </header>

        {errorBanner ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Cerrar aviso"
              className="rounded p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Lectura de Hoy destacada */}
        <section className="space-y-3 rounded-2xl border border-[#0F4C5C]/30 bg-[#FCFBF8] p-4 dark:border-[#7DD3DF]/25 dark:bg-[#1F1D1A]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar
                className="h-4 w-4 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 className="text-[15px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                Lectura de Hoy · {hoy.lectura.dia} de {MESES_LARGOS[hoy.lectura.mes - 1]}
              </h2>
            </div>
            <span className="rounded-full bg-[#EFECE4] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#5C564C] dark:bg-[#2A2621] dark:text-[#C5BEB2]">
              Día {hoy.diaDelAnio} / 365
            </span>
          </div>

          {hoy.esBisiesto29Feb ? (
            <p className="flex items-start gap-2 rounded-xl border border-[#DDD6C8] bg-[#F5F2EB] px-3 py-2 text-[12px] text-[#5C564C] dark:border-[#342F29] dark:bg-[#26231E] dark:text-[#C5BEB2]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]" />
              <span>
                Año bisiesto: hoy (29 de febrero) corresponde a la lectura del 28 de febrero para mantener tus 365 días alineados.
              </span>
            </p>
          ) : null}

          <PlanLecturaDiaControls
            pasajeNt={hoy.lectura.pasajeNt}
            pasajeAt={hoy.lectura.pasajeAt}
            pasajeComplementario={hoy.lectura.pasajeComplementario}
            progreso={hoy.progreso}
            onToggleDia={() => manejarToggleDia(hoy.diaDelAnio, hoy.progreso)}
            onTogglePasaje={(p) =>
              manejarTogglePasaje(hoy.diaDelAnio, hoy.progreso, p)
            }
            ariaPrefix="Lectura de hoy"
          />
        </section>

        {/* Banda compacta de estadísticas */}
        <section className="space-y-3 rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] p-4 dark:border-[#342F29] dark:bg-[#1F1D1A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-[13.5px]">
              <div>
                <span className="font-bold tabular-nums text-[#1C1A17] dark:text-[#F4F1EA]">
                  {stats.completados} / {stats.total}
                </span>{" "}
                <span className="text-[#6E675C] dark:text-[#A39C90]">
                  días ({stats.porcentaje}%)
                </span>
              </div>
              <div className="flex items-center gap-1 text-[#8C5338] dark:text-[#E1BA92]">
                <Flame className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold tabular-nums">
                  {stats.rachaActual}
                </span>
                <span className="text-[12.5px]">
                  {stats.rachaActual === 1 ? "día seguido" : "días seguidos"}
                </span>
              </div>
              {stats.parciales > 0 ? (
                <span className="rounded-full bg-[#0F4C5C]/10 px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#0F4C5C] dark:bg-[#0F4C5C]/30 dark:text-[#7DD3DF]">
                  {stats.parciales} en progreso
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "TODOS", label: "Todos" },
                  {
                    id: "ATRASADOS",
                    label:
                      stats.diasAtrasadosCount > 0
                        ? `Atrasados (${stats.diasAtrasadosCount})`
                        : "Atrasados"
                  },
                  {
                    id: "EN_PROGRESO",
                    label:
                      stats.parciales > 0
                        ? `En progreso (${stats.parciales})`
                        : "En progreso"
                  }
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFiltro(item.id)}
                  className={`min-h-[34px] rounded-full border px-3 text-[12px] font-semibold transition ${
                    filtro === item.id
                      ? "border-[#0F4C5C] bg-[#0F4C5C] text-white"
                      : "border-[#DDD6C8] bg-[#F7F6F2] text-[#4E4940] dark:border-[#342F29] dark:bg-[#26231F] dark:text-[#C5BEB2]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div
            role="progressbar"
            aria-valuenow={Math.round(stats.porcentaje)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-[#EAE5DA] dark:bg-[#2E2A25]"
          >
            <div
              className="h-full rounded-full bg-[#2F6B5D] transition-all duration-300 dark:bg-[#4CA38E]"
              style={{ width: `${Math.min(100, Math.max(0, stats.porcentaje))}%` }}
            />
          </div>
        </section>

        {/* Vista de atrasados o selector mensual Ene–Dic */}
        {filtro === "ATRASADOS" ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#5C564C] dark:text-[#A39C90]">
                Primeros días atrasados ({stats.diasAtrasadosCount})
              </h2>
              <button
                type="button"
                onClick={() => setFiltro("TODOS")}
                className="text-xs font-semibold text-[#0F4C5C] hover:underline dark:text-[#7DD3DF]"
              >
                Volver al calendario
              </button>
            </div>
            {stats.primerosAtrasados.length === 0 ? (
              <div className="rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] px-5 py-8 text-center text-sm text-[#6E675C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#A39C90]">
                ¡Vas al día! No tenés lecturas atrasadas.
              </div>
            ) : (
              <div className="divide-y divide-[#E6E0D4] overflow-hidden rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
                {stats.primerosAtrasados.map((item) => {
                  const prog = buildProgreso(
                    resumen.progresoPorDia[item.diaDelAnio] ?? item.progreso
                  );
                  return (
                    <div key={item.diaDelAnio} className="space-y-2 px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-semibold tabular-nums text-[#1C1A17] dark:text-[#F4F1EA]">
                          {item.dia} de {MESES_LARGOS[item.mes - 1]}
                        </span>
                        <span className="text-[11.5px] font-medium tabular-nums text-[#8A8275]">
                          Día {item.diaDelAnio}
                        </span>
                      </div>
                      <PlanLecturaDiaControls
                        pasajeNt={item.pasajeNt}
                        pasajeAt={item.pasajeAt}
                        pasajeComplementario={item.pasajeComplementario}
                        progreso={prog}
                        onToggleDia={() =>
                          manejarToggleDia(item.diaDelAnio, prog)
                        }
                        onTogglePasaje={(p) =>
                          manejarTogglePasaje(item.diaDelAnio, prog, p)
                        }
                        ariaPrefix={`${item.dia} ${MESES_CORTOS[item.mes - 1]}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-3">
            <div
              data-horizontal-scroll="true"
              data-no-swipe="true"
              className="no-scrollbar flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 [touch-action:pan-x_pan-y]"
            >
              {MESES_CORTOS.map((label, index) => {
                const mesNum = index + 1;
                const activo = mesSeleccionado === mesNum;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setMesSeleccionado(mesNum)}
                    className={`min-h-[38px] shrink-0 rounded-xl border px-3 text-[13px] font-semibold transition ${
                      activo
                        ? "border-[#0F4C5C] bg-[#0F4C5C] text-white"
                        : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] hover:border-[#0F4C5C]/40 dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {mesQuery.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-20 animate-pulse rounded-xl border border-[#DDD6C8] bg-[#EFECE4] dark:border-[#342F29] dark:bg-[#1F1D1A]"
                  />
                ))}
              </div>
            ) : diasMesFiltrados.length === 0 ? (
              <div className="rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] px-5 py-8 text-center text-sm text-[#6E675C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#A39C90]">
                {filtro === "EN_PROGRESO"
                  ? `No hay lecturas en progreso en ${MESES_LARGOS[mesSeleccionado - 1]}.`
                  : "No se encontraron lecturas para este mes."}
              </div>
            ) : (
              <div className="divide-y divide-[#E6E0D4] overflow-hidden rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
                {diasMesFiltrados.map((item) => (
                  <div
                    key={item.diaDelAnio}
                    className={`space-y-2 px-3.5 py-3 sm:px-4 ${
                      item.esHoy
                        ? "bg-[#0F4C5C]/[0.05] dark:bg-[#0F4C5C]/15"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-semibold tabular-nums text-[#1C1A17] dark:text-[#F4F1EA]">
                          {item.dia} de {MESES_LARGOS[item.mes - 1]}
                        </span>
                        {item.esHoy ? (
                          <span className="rounded-full bg-[#0F4C5C] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                            Hoy
                          </span>
                        ) : null}
                      </div>
                      <span className="text-[11.5px] font-medium tabular-nums text-[#8A8275]">
                        Día {item.diaDelAnio}
                      </span>
                    </div>

                    <PlanLecturaDiaControls
                      pasajeNt={item.pasajeNt}
                      pasajeAt={item.pasajeAt}
                      pasajeComplementario={item.pasajeComplementario}
                      progreso={item.progreso}
                      onToggleDia={() =>
                        manejarToggleDia(item.diaDelAnio, item.progreso)
                      }
                      onTogglePasaje={(p) =>
                        manejarTogglePasaje(item.diaDelAnio, item.progreso, p)
                      }
                      ariaPrefix={`${item.dia} ${MESES_CORTOS[item.mes - 1]}`}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Recordatorio diario */}
        <section className="space-y-3 rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] p-4 dark:border-[#342F29] dark:bg-[#1F1D1A]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Bell
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h3 className="text-[14.5px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                  Recordatorio diario
                </h3>
                <p className="text-[12px] text-[#6E675C] dark:text-[#A39C90]">
                  Te avisamos solo los pasajes que te falten leer ese día (hora de Córdoba).
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={pref.recordatorioActivo}
              aria-label="Activar recordatorio diario de lectura"
              onClick={() =>
                prefMutation.mutate({
                  recordatorioActivo: !pref.recordatorioActivo,
                  horaRecordatorio: pref.horaRecordatorio
                })
              }
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] ${
                pref.recordatorioActivo
                  ? "bg-[#2F6B5D]"
                  : "bg-[#D1CBC0] dark:bg-[#3E3932]"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                  pref.recordatorioActivo ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE6DA] pt-3 dark:border-[#302B25]">
            <label className="flex items-center gap-2 text-[13px] font-medium text-[#4E4940] dark:text-[#C5BEB2]">
              <span>Horario:</span>
              <select
                value={pref.horaRecordatorio}
                disabled={!pref.recordatorioActivo}
                onChange={(e) =>
                  prefMutation.mutate({
                    recordatorioActivo: pref.recordatorioActivo,
                    horaRecordatorio: e.target.value
                  })
                }
                className="h-10 rounded-xl border border-[#DDD6C8] bg-[#F7F6F2] px-3 text-[16px] font-semibold tabular-nums text-[#1C1A17] disabled:opacity-50 md:text-[13.5px] dark:border-[#342F29] dark:bg-[#26231F] dark:text-[#F4F1EA]"
              >
                {HORAS_RECORDATORIO.map((h) => (
                  <option key={h} value={h}>
                    {h} hs
                  </option>
                ))}
              </select>
            </label>

            <Link
              href="/configuracion?section=notificaciones"
              className="text-[12.5px] font-semibold text-[#0F4C5C] hover:underline dark:text-[#7DD3DF]"
            >
              Configurar notificaciones Push →
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
