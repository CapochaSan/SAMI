"use client";

import {
  Bell,
  BookOpenCheck,
  Calendar,
  ChevronDown,
  Flame,
  Info,
  SlidersHorizontal,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type {
  ProgresoDiaLecturaDto,
  ReadingPlanModeDto
} from "../../shared/contracts";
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

function formatearFechaCortaIso(iso?: string | null): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const mesIdx = Number(match[2]) - 1;
  const dia = Number(match[3]);
  const mesLabel = MESES_CORTOS[mesIdx] ?? "";
  return `${dia} ${mesLabel}`;
}

export function PlanLecturaTab() {
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<FiltroRapido>("TODOS");
  const [configInicioOpen, setConfigInicioOpen] = useState(false);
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

  const [draftFechaInicio, setDraftFechaInicio] = useState<string>("");

  useEffect(() => {
    if (!resumen) return;
    setDraftFechaInicio(
      resumen.preferencia.readingPlanStartDate ?? resumen.hoy.fechaIso
    );
  }, [resumen]);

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
        <div className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]" />
        <div className="h-20 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]" />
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
  const esDesdeDia1 = pref.readingPlanMode === "from_day_1";

  const cambiarModoPlan = (modo: ReadingPlanModeDto) => {
    const startDate =
      modo === "from_day_1"
        ? draftFechaInicio || pref.readingPlanStartDate || hoy.fechaIso
        : null;
    prefMutation.mutate({
      recordatorioActivo: pref.recordatorioActivo,
      horaRecordatorio: pref.horaRecordatorio,
      readingPlanMode: modo,
      readingPlanStartDate: startDate
    });
  };

  const guardarFechaInicio = (fecha: string) => {
    setDraftFechaInicio(fecha);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
    prefMutation.mutate({
      recordatorioActivo: pref.recordatorioActivo,
      horaRecordatorio: pref.horaRecordatorio,
      readingPlanMode: "from_day_1",
      readingPlanStartDate: fecha
    });
  };

  return (
    <div className="-mx-3.5 -mt-3 min-h-[calc(100dvh-64px)] bg-[#F7F6F2] px-3.5 py-4 [touch-action:pan-y] md:-mx-6 md:-my-6 md:px-6 md:py-6 dark:bg-[#161513]">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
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

            <button
              type="button"
              aria-expanded={configInicioOpen}
              onClick={() => setConfigInicioOpen((v) => !v)}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-soft)]"
            >
              <SlidersHorizontal
                className="h-3.5 w-3.5 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
              />
              <span>Configurar inicio</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  configInicioOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>
          <p className="text-[12.5px] text-[#6E675C] md:text-[13px] dark:text-[#A39C90]">
            {esDesdeDia1 && pref.readingPlanStartDate
              ? `Modo personal desde el Día 1 (inicio: ${formatearFechaCortaIso(pref.readingPlanStartDate)}).`
              : "Tres pasajes diarios (NT, AT y Salmos/Proverbios). Marcá el día completo o cada lectura por separado."}
          </p>
        </header>

        {/* Panel colapsable de configuración de fecha de inicio */}
        {configInicioOpen ? (
          <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={!esDesdeDia1}
                onClick={() => cambiarModoPlan("calendar")}
                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition ${
                  !esDesdeDia1
                    ? "border-[#0F4C5C] bg-[#0F4C5C]/8 dark:border-[#7DD3DF] dark:bg-[#0F4C5C]/25"
                    : "border-[var(--border)] bg-[var(--surface-soft)]/50 hover:border-[#0F4C5C]/40"
                }`}
              >
                <span className="text-[13.5px] font-semibold text-[var(--text)]">
                  Calendario real
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)]">
                  Sigue la fecha del calendario (ej. 5 Mar = Día 64)
                </span>
              </button>

              <button
                type="button"
                aria-pressed={esDesdeDia1}
                onClick={() => cambiarModoPlan("from_day_1")}
                className={`flex min-h-[54px] flex-col items-start justify-center rounded-xl border px-3.5 py-2.5 text-left transition ${
                  esDesdeDia1
                    ? "border-[#0F4C5C] bg-[#0F4C5C]/8 dark:border-[#7DD3DF] dark:bg-[#0F4C5C]/25"
                    : "border-[var(--border)] bg-[var(--surface-soft)]/50 hover:border-[#0F4C5C]/40"
                }`}
              >
                <span className="text-[13.5px] font-semibold text-[var(--text)]">
                  Desde el Día 1
                </span>
                <span className="text-[11.5px] text-[var(--text-muted)]">
                  Arrancá desde el Día 1 en la fecha que elijas
                </span>
              </button>
            </div>

            {esDesdeDia1 ? (
              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    Fecha de inicio (tu Día 1)
                  </span>
                  <input
                    type="date"
                    value={draftFechaInicio}
                    onChange={(e) => guardarFechaInicio(e.target.value)}
                    className="block box-border h-11 w-full min-w-0 max-w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] leading-tight text-[var(--text)] [&::-webkit-date-and-time-value]:text-left sm:max-w-xs"
                  />
                </label>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {hoy.estadoCiclo === "PROGRAMADO"
                    ? `Tu plan está programado para comenzar el ${formatearFechaCortaIso(pref.readingPlanStartDate)}.`
                    : `Hoy te corresponde: Día ${hoy.diaDelAnio} (${hoy.lectura.pasajeNt} · ${hoy.lectura.pasajeAt} · ${hoy.lectura.pasajeComplementario}).`}
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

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
        <section className="space-y-2.5 rounded-2xl border border-[#0F4C5C]/30 bg-[var(--surface)] p-3.5 sm:p-4 dark:border-[#7DD3DF]/25">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar
                className="h-4 w-4 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <h2 className="text-[14.5px] font-semibold text-[var(--text)]">
                {esDesdeDia1
                  ? `Lectura de Hoy · Día ${hoy.diaDelAnio}${hoy.fechaAsignadaIso ? ` (${formatearFechaCortaIso(hoy.fechaAsignadaIso)})` : ""}`
                  : `Lectura de Hoy · ${hoy.lectura.dia} de ${MESES_LARGOS[hoy.lectura.mes - 1]}`}
              </h2>
            </div>
            <span className="rounded-full bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[var(--text-muted)]">
              Día {hoy.diaDelAnio} / 365
            </span>
          </div>

          {hoy.estadoCiclo === "PROGRAMADO" ? (
            <p className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-[12px] text-[var(--text-muted)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]" />
              <span>
                Tu plan comenzará el{" "}
                <strong>{formatearFechaCortaIso(pref.readingPlanStartDate)}</strong>.
                Mientras tanto podés ver el Día 1 y no se generan atrasos.
              </span>
            </p>
          ) : hoy.esBisiesto29Feb ? (
            <p className="flex items-start gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-[12px] text-[var(--text-muted)]">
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
        <section className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-3.5 text-[13.5px]">
              <div>
                <span className="font-bold tabular-nums text-[var(--text)]">
                  {stats.completados} / {stats.total}
                </span>{" "}
                <span className="text-[var(--text-muted)]">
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
                      : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)]"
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
            className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-soft)]"
          >
            <div
              className="h-full rounded-full bg-[#2F6B5D] transition-all duration-300 dark:bg-[#4CA38E]"
              style={{
                width: `${Math.min(100, Math.max(0, stats.porcentaje))}%`
              }}
            />
          </div>
        </section>

        {/* Vista de atrasados o selector mensual Ene–Dic */}
        {filtro === "ATRASADOS" ? (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--text-muted)]">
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
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--text-muted)]">
                ¡Vas al día! No tenés lecturas atrasadas.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                {stats.primerosAtrasados.map((item) => {
                  const prog = buildProgreso(
                    resumen.progresoPorDia[item.diaDelAnio] ?? item.progreso
                  );
                  const fechaPersonal = formatearFechaCortaIso(
                    item.fechaAsignadaIso
                  );
                  return (
                    <div key={item.diaDelAnio} className="space-y-1.5 px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold tabular-nums text-[var(--text)]">
                          {esDesdeDia1 && fechaPersonal
                            ? `Día ${item.diaDelAnio} · ${fechaPersonal}`
                            : `${item.dia} de ${MESES_LARGOS[item.mes - 1]}`}
                        </span>
                        <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                          Día {item.diaDelAnio}
                        </span>
                      </div>
                      <PlanLecturaDiaControls
                        compact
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
                        ariaPrefix={`Día ${item.diaDelAnio}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-2.5">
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
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:border-[#0F4C5C]/40"
                    }`}
                  >
                    {esDesdeDia1 ? `Bloque ${mesNum}` : label}
                  </button>
                );
              })}
            </div>

            {mesQuery.isLoading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-16 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]"
                  />
                ))}
              </div>
            ) : diasMesFiltrados.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--text-muted)]">
                {filtro === "EN_PROGRESO"
                  ? `No hay lecturas en progreso en ${MESES_LARGOS[mesSeleccionado - 1]}.`
                  : "No se encontraron lecturas para este mes."}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                {diasMesFiltrados.map((item) => {
                  const fechaPersonal = formatearFechaCortaIso(
                    item.fechaAsignadaIso
                  );
                  return (
                    <div
                      key={item.diaDelAnio}
                      className={`space-y-1.5 px-3 py-2.5 sm:px-4 ${
                        item.esHoy
                          ? "bg-[#0F4C5C]/[0.06] dark:bg-[#0F4C5C]/18"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[13.5px] font-semibold tabular-nums text-[var(--text)]">
                            {esDesdeDia1 && fechaPersonal
                              ? `Día ${item.diaDelAnio} · ${fechaPersonal}`
                              : `${item.dia} de ${MESES_LARGOS[item.mes - 1]}`}
                          </span>
                          {item.esHoy ? (
                            <span className="rounded-full bg-[#0F4C5C] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                              Hoy
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                          Día {item.diaDelAnio}
                        </span>
                      </div>

                      <PlanLecturaDiaControls
                        compact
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
                        ariaPrefix={`Día ${item.diaDelAnio}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Recordatorio diario */}
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-start gap-2.5">
              <Bell
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <h3 className="text-[14.5px] font-semibold text-[var(--text)]">
                  Recordatorio diario
                </h3>
                <p className="text-[12px] text-[var(--text-muted)]">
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
                  horaRecordatorio: pref.horaRecordatorio,
                  readingPlanMode: pref.readingPlanMode,
                  readingPlanStartDate:
                    pref.readingPlanMode === "from_day_1"
                      ? (pref.readingPlanStartDate ?? hoy.fechaIso)
                      : null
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
            <label className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-muted)]">
              <span>Horario:</span>
              <select
                value={pref.horaRecordatorio}
                disabled={!pref.recordatorioActivo}
                onChange={(e) =>
                  prefMutation.mutate({
                    recordatorioActivo: pref.recordatorioActivo,
                    horaRecordatorio: e.target.value,
                    readingPlanMode: pref.readingPlanMode,
                    readingPlanStartDate:
                      pref.readingPlanMode === "from_day_1"
                        ? (pref.readingPlanStartDate ?? hoy.fechaIso)
                        : null
                  })
                }
                className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] font-semibold tabular-nums text-[var(--text)] disabled:opacity-50 md:text-[13.5px]"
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
