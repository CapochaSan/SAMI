"use client";

import { ArrowRight, BookOpenCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PlanLecturaDiaControls } from "./PlanLecturaDiaControls";
import {
  MESES_CORTOS,
  toggleDiaCompletoProgreso,
  togglePasajeProgreso,
  useActualizarProgresoLectura,
  usePlanLecturaResumen
} from "./usePlanLectura";

export function PlanLecturaHoyWidget() {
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

  return (
    <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <BookOpenCheck
            className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <h3 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Plan de Lectura
          </h3>
          {resumen ? (
            <span className="shrink-0 rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
              {resumen.hoy.lectura.dia} {MESES_CORTOS[resumen.hoy.lectura.mes - 1]}
            </span>
          ) : null}
        </div>
        <Link
          href="/biblioteca?tab=plan-lectura"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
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
        <div className="mt-3 space-y-2">
          <div className="h-10 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
          <div className="h-2 animate-pulse rounded-full bg-[#F2EFE9] dark:bg-[#242725]" />
        </div>
      ) : resumen ? (
        <div className="mt-3 space-y-3">
          {resumen.hoy.esBisiesto29Feb ? (
            <p className="text-[11.5px] text-[#6E6B63] dark:text-[#9E9B93]">
              29 de febrero: se muestra la lectura del 28 de febrero.
            </p>
          ) : null}

          <PlanLecturaDiaControls
            compact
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

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              <span>
                {resumen.estadisticas.completados} / {resumen.estadisticas.total} días
              </span>
              <span className="font-semibold text-[#2F6B5D] dark:text-[#7EC7B4]">
                {resumen.estadisticas.porcentaje}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.round(resumen.estadisticas.porcentaje)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#2B2E2C]"
            >
              <div
                className="h-full rounded-full bg-[#2F6B5D] transition-all duration-300 dark:bg-[#4CA38E]"
                style={{
                  width: `${Math.min(100, Math.max(0, resumen.estadisticas.porcentaje))}%`
                }}
              />
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          No pudimos cargar tu lectura de hoy.
        </p>
      )}
    </div>
  );
}
