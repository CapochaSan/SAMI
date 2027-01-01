"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import type {
  ActualizarPreferenciaLecturaDto,
  EstadoDiaLecturaDto,
  PlanLecturaMesResponseDto,
  PlanLecturaResumenResponseDto,
  ProgresoDiaLecturaDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

export const DIAS_POR_MES_PLAN_WEB = [
  31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
] as const;

export const MESES_CORTOS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic"
] as const;

export const MESES_LARGOS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
] as const;

export function derivarEstadoDiaLectura(p: {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}): EstadoDiaLecturaDto {
  const count =
    (p.ntLeido ? 1 : 0) +
    (p.atLeido ? 1 : 0) +
    (p.complementarioLeido ? 1 : 0);
  if (count === 3) return "COMPLETO";
  if (count > 0) return "PARCIAL";
  return "PENDIENTE";
}

export function contarPasajesLeidos(p: {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}): number {
  return (
    (p.ntLeido ? 1 : 0) +
    (p.atLeido ? 1 : 0) +
    (p.complementarioLeido ? 1 : 0)
  );
}

export function toggleDiaCompletoProgreso(actual: {
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}): ProgresoDiaLecturaDto {
  const todosLeidos =
    actual.ntLeido && actual.atLeido && actual.complementarioLeido;
  const next = todosLeidos
    ? { ntLeido: false, atLeido: false, complementarioLeido: false }
    : { ntLeido: true, atLeido: true, complementarioLeido: true };
  return { ...next, estado: derivarEstadoDiaLectura(next) };
}

export function togglePasajeProgreso(
  actual: {
    ntLeido: boolean;
    atLeido: boolean;
    complementarioLeido: boolean;
  },
  pasaje: "NT" | "AT" | "COMPLEMENTARIO"
): ProgresoDiaLecturaDto {
  const next =
    pasaje === "NT"
      ? { ...actual, ntLeido: !actual.ntLeido }
      : pasaje === "AT"
        ? { ...actual, atLeido: !actual.atLeido }
        : { ...actual, complementarioLeido: !actual.complementarioLeido };
  return { ...next, estado: derivarEstadoDiaLectura(next) };
}

function recomputarResumenOptimista(
  resumen: PlanLecturaResumenResponseDto,
  diaDelAnio: number,
  nextProgreso: ProgresoDiaLecturaDto
): PlanLecturaResumenResponseDto {
  const nextPorDia: PlanLecturaResumenResponseDto["progresoPorDia"] = {
    ...resumen.progresoPorDia
  };
  if (
    nextProgreso.ntLeido ||
    nextProgreso.atLeido ||
    nextProgreso.complementarioLeido
  ) {
    nextPorDia[diaDelAnio] = {
      ntLeido: nextProgreso.ntLeido,
      atLeido: nextProgreso.atLeido,
      complementarioLeido: nextProgreso.complementarioLeido
    };
  } else {
    delete nextPorDia[diaDelAnio];
  }

  let completados = 0;
  let parciales = 0;
  let pasajesCompletadosTotal = 0;
  for (let d = 1; d <= 365; d++) {
    const p = nextPorDia[d];
    if (!p) continue;
    pasajesCompletadosTotal += contarPasajesLeidos(p);
    const est = derivarEstadoDiaLectura(p);
    if (est === "COMPLETO") completados += 1;
    else if (est === "PARCIAL") parciales += 1;
  }

  const esCompleto = (d: number) => {
    const p = nextPorDia[d];
    return p ? derivarEstadoDiaLectura(p) === "COMPLETO" : false;
  };

  let rachaActual = 0;
  const diaHoy = resumen.hoy.diaDelAnio;
  let cursor = esCompleto(diaHoy) ? diaHoy : diaHoy - 1;
  while (cursor >= 1 && esCompleto(cursor)) {
    rachaActual += 1;
    cursor -= 1;
  }

  let diasAtrasadosCount = 0;
  if (resumen.hoy.estadoCiclo === "PROGRAMADO") {
    diasAtrasadosCount = 0;
  } else if (resumen.hoy.estadoCiclo === "COMPLETADO_PLAZO") {
    for (let d = 1; d <= 365; d++) {
      if (!esCompleto(d)) diasAtrasadosCount += 1;
    }
  } else {
    for (let d = 1; d < diaHoy; d++) {
      if (!esCompleto(d)) diasAtrasadosCount += 1;
    }
  }

  const primerosAtrasados = resumen.estadisticas.primerosAtrasados.map((item) =>
    item.diaDelAnio === diaDelAnio ? { ...item, progreso: nextProgreso } : item
  );

  return {
    ...resumen,
    hoy:
      resumen.hoy.diaDelAnio === diaDelAnio
        ? { ...resumen.hoy, progreso: nextProgreso }
        : resumen.hoy,
    progresoPorDia: nextPorDia,
    estadisticas: {
      ...resumen.estadisticas,
      completados,
      parciales,
      pasajesCompletadosTotal,
      porcentaje: Math.round((completados / 365) * 1000) / 10,
      rachaActual,
      diasAtrasadosCount,
      primerosAtrasados
    }
  };
}

export function usePlanLecturaResumen(anio?: number) {
  return useQuery({
    queryKey: samiQueryKeys.planLecturaResumen(anio),
    queryFn: () => samiWebApi.obtenerResumenPlanLectura(anio),
    staleTime: 60_000
  });
}

export function usePlanLecturaMes(anio: number, mes: number, enabled = true) {
  return useQuery({
    queryKey: samiQueryKeys.planLecturaMes(anio, mes),
    queryFn: () => samiWebApi.obtenerMesPlanLectura(mes, anio),
    enabled: enabled && Number.isInteger(anio) && mes >= 1 && mes <= 12,
    staleTime: 5 * 60_000
  });
}

export interface ActualizarProgresoVariables {
  anio: number;
  diaDelAnio: number;
  ntLeido: boolean;
  atLeido: boolean;
  complementarioLeido: boolean;
}

export function useActualizarProgresoLectura(options?: {
  onError?: (msg: string) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ActualizarProgresoVariables) =>
      samiWebApi.actualizarProgresoPlanLectura(payload),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({
        queryKey: samiQueryKeys.planLecturaRoot()
      });

      const nextProgreso: ProgresoDiaLecturaDto = {
        ntLeido: vars.ntLeido,
        atLeido: vars.atLeido,
        complementarioLeido: vars.complementarioLeido,
        estado: derivarEstadoDiaLectura(vars)
      };

      const resumenSnapshots =
        queryClient.getQueriesData<PlanLecturaResumenResponseDto>({
          queryKey: ["plan-lectura", "resumen"]
        });
      const mesSnapshots =
        queryClient.getQueriesData<PlanLecturaMesResponseDto>({
          queryKey: ["plan-lectura", "mes"]
        });

      for (const [key, data] of resumenSnapshots) {
        if (!data || data.anio !== vars.anio) continue;
        queryClient.setQueryData(
          key,
          recomputarResumenOptimista(data, vars.diaDelAnio, nextProgreso)
        );
      }

      for (const [key, data] of mesSnapshots) {
        if (!data || data.anio !== vars.anio) continue;
        if (!data.dias.some((d) => d.diaDelAnio === vars.diaDelAnio)) continue;
        queryClient.setQueryData(key, {
          ...data,
          dias: data.dias.map((d) =>
            d.diaDelAnio === vars.diaDelAnio
              ? { ...d, progreso: nextProgreso }
              : d
          )
        });
      }

      return { resumenSnapshots, mesSnapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.resumenSnapshots) {
        for (const [key, data] of ctx.resumenSnapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      if (ctx?.mesSnapshots) {
        for (const [key, data] of ctx.mesSnapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      options?.onError?.(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar tu progreso de lectura."
      );
    },
    onSuccess: (res) => {
      const resumenSnapshots =
        queryClient.getQueriesData<PlanLecturaResumenResponseDto>({
          queryKey: ["plan-lectura", "resumen"]
        });
      for (const [key, data] of resumenSnapshots) {
        if (!data || data.anio !== res.anio) continue;
        const actualizado = recomputarResumenOptimista(
          data,
          res.diaDelAnio,
          res.progreso
        );
        queryClient.setQueryData(key, {
          ...actualizado,
          estadisticas: {
            ...res.estadisticas,
            primerosAtrasados: actualizado.estadisticas.primerosAtrasados
          }
        });
      }
    }
  });
}

export function useActualizarPreferenciaLectura(options?: {
  onError?: (msg: string) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ActualizarPreferenciaLecturaDto) =>
      samiWebApi.actualizarPreferenciasPlanLectura(payload),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({
        queryKey: ["plan-lectura", "resumen"]
      });
      const snapshots =
        queryClient.getQueriesData<PlanLecturaResumenResponseDto>({
          queryKey: ["plan-lectura", "resumen"]
        });
      for (const [key, data] of snapshots) {
        if (!data) continue;
        queryClient.setQueryData(key, {
          ...data,
          preferencia: {
            ...data.preferencia,
            recordatorioActivo: vars.recordatorioActivo,
            horaRecordatorio: vars.horaRecordatorio,
            readingPlanMode: vars.readingPlanMode ?? data.preferencia.readingPlanMode,
            readingPlanStartDate:
              vars.readingPlanStartDate !== undefined
                ? vars.readingPlanStartDate
                : data.preferencia.readingPlanStartDate
          }
        });
      }
      return { snapshots };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshots) {
        for (const [key, data] of ctx.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      options?.onError?.(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu preferencia de recordatorio."
      );
    },
    onSuccess: (pref) => {
      const snapshots =
        queryClient.getQueriesData<PlanLecturaResumenResponseDto>({
          queryKey: ["plan-lectura", "resumen"]
        });
      for (const [key, data] of snapshots) {
        if (!data) continue;
        queryClient.setQueryData(key, {
          ...data,
          preferencia: pref
        });
      }
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.planLecturaRoot()
      });
    }
  });
}
