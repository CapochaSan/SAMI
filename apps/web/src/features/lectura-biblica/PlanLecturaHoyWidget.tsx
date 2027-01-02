"use client";

import { ArrowRight, BookOpenCheck, Check, Minus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PlanLecturaDiaControls } from "./PlanLecturaDiaControls";
import {
  contarPasajesLeidos,
  MESES_CORTOS,
  toggleDiaCompletoProgreso,
  togglePasajeProgreso,
  useActualizarProgresoLectura,
  usePlanLecturaResumen
} from "./usePlanLectura";

export interface PlanLecturaHoyWidgetProps {
  verPlanHref?: string;
}

export function PlanLecturaHoyWidget({
  verPlanHref = "/biblioteca?tab=plan-lectura"
}: PlanLecturaHoyWidgetProps = {}) {
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const resumenQuery = usePlanLecturaResumen();
  const progresoMutation = useActualizarProgresoLectura({
    onError: (msg) => setErrorToast(msg)
  });

  useEffect(() => {
    if (!errorToast) return;
    const t = window.setTimeout(() => setErrorToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [errorToast]);

  const resumen = resumenQuery.data;
  const esDesdeDia1 = resumen?.preferencia.readingPlanMode === "from_day_1";
  const count = resumen ? contarPasajesLeidos(resumen.hoy.progreso) : 0;
  const esCompleto = resumen?.hoy.progreso.estado === "COMPLETO";
  const esParcial = resumen?.hoy.progreso.estado === "PARCIAL";

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 shadow-saac">
      {/* Fila 1: Checkbox maestro compacto + Título + badge + Ver plan */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {resumen ? (
            <button
              type="button"
              onClick={() => {
                const next = toggleDiaCompletoProgreso(resumen.hoy.progreso);
                progresoMutation.mutate({
                  anio: resumen.anio,
                  diaDelAnio: resumen.hoy.diaDelAnio,
                  ntLeido: next.ntLeido,
                  atLeido: next.atLeido,
                  complementarioLeido: next.complementarioLeido
                });
              }}
              aria-pressed={esCompleto}
              aria-label={
                esCompleto
                  ? "Plan de lectura de hoy completado (3/3). Tocá para desmarcar"
                  : esParcial
                    ? `Plan de lectura de hoy parcial (${count}/3). Tocá para completar`
                    : "Marcar los 3 pasajes de hoy como leídos"
              }
              className={`flex h-8 w-8 min-h-[36px] min-w-[36px] shrink-0 flex-col items-center justify-center rounded-lg border transition active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] ${
                esCompleto
                  ? "border-[#2F6B5D] bg-[#2F6B5D] text-white"
                  : esParcial
                    ? "border-[#0F4C5C]/50 bg-[#0F4C5C]/10 text-[#0F4C5C] dark:border-[#7DD3DF]/50 dark:bg-[#0F4C5C]/30 dark:text-[#7DD3DF]"
                    : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)] hover:border-[#0F4C5C]/60"
              }`}
            >
              {esCompleto ? (
                <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
              ) : esParcial ? (
                <>
                  <Minus className="h-2.5 w-2.5" strokeWidth={2.5} aria-hidden="true" />
                  <span className="text-[8.5px] font-bold leading-none tabular-nums">
                    {count}/3
                  </span>
                </>
              ) : (
                <span className="text-[9px] font-semibold leading-none tabular-nums opacity-75">
                  0/3
                </span>
              )}
            </button>
          ) : (
            <BookOpenCheck
              className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}

          <h3 className="truncate text-[14.5px] font-semibold text-[var(--text)]">
            Plan de Lectura
          </h3>

          {resumen ? (
            <span className="shrink-0 rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
              {esDesdeDia1
                ? `Día ${resumen.hoy.diaDelAnio}`
                : `${resumen.hoy.lectura.dia} ${MESES_CORTOS[resumen.hoy.lectura.mes - 1]}`}
            </span>
          ) : null}
        </div>

        <Link
          href={verPlanHref}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <span>Ver plan</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {errorToast ? (
        <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {errorToast}
        </p>
      ) : null}

      {resumenQuery.isLoading ? (
        <div className="mt-2.5 space-y-2">
          <div className="h-9 animate-pulse rounded-lg bg-[var(--surface-soft)]" />
          <div className="h-1.5 animate-pulse rounded-full bg-[var(--surface-soft)]" />
        </div>
      ) : resumen ? (
        <div className="mt-2.5 space-y-2">
          {/* Fila 2: Los 3 pasajes siempre en 1 sola fila horizontal */}
          <PlanLecturaDiaControls
            compact
            hideMasterCheckbox
            pasajeNt={resumen.hoy.lectura.pasajeNt}
            pasajeAt={resumen.hoy.lectura.pasajeAt}
            pasajeComplementario={resumen.hoy.lectura.pasajeComplementario}
            progreso={resumen.hoy.progreso}
            onToggleDia={() => {
              const next = toggleDiaCompletoProgreso(resumen.hoy.progreso);
              progresoMutation.mutate({
                anio: resumen.anio,
                diaDelAnio: resumen.hoy.diaDelAnio,
                ntLeido: next.ntLeido,
                atLeido: next.atLeido,
                complementarioLeido: next.complementarioLeido
              });
            }}
            onTogglePasaje={(p) => {
              const next = togglePasajeProgreso(resumen.hoy.progreso, p);
              progresoMutation.mutate({
                anio: resumen.anio,
                diaDelAnio: resumen.hoy.diaDelAnio,
                ntLeido: next.ntLeido,
                atLeido: next.atLeido,
                complementarioLeido: next.complementarioLeido
              });
            }}
            ariaPrefix="Plan de lectura de hoy"
          />

          {/* Fila 3: Barra finita + progreso en 1 sola línea */}
          <div className="flex items-center gap-2.5">
            <div
              role="progressbar"
              aria-valuenow={Math.round(resumen.estadisticas.porcentaje)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--surface-soft)]"
            >
              <div
                className="h-full rounded-full bg-[#2F6B5D] transition-all duration-300 dark:bg-[#4CA38E]"
                style={{
                  width: `${Math.min(100, Math.max(0, resumen.estadisticas.porcentaje))}%`
                }}
              />
            </div>
            <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]">
              <strong className="font-semibold text-[var(--text)]">
                {resumen.estadisticas.completados} / {resumen.estadisticas.total}
              </strong>{" "}
              días ·{" "}
              <span className="font-semibold text-[#2F6B5D] dark:text-[#7EC7B4]">
                {resumen.estadisticas.porcentaje}%
              </span>
            </span>
          </div>
        </div>
      ) : (
        <p className="mt-2.5 text-xs text-[var(--text-muted)]">
          No pudimos cargar tu lectura de hoy.
        </p>
      )}
    </div>
  );
}
