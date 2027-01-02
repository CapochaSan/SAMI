"use client";

import { QueryClient } from "@tanstack/react-query";
import { invalidatePersonasCache } from "../../features/personas/personas-directory-cache";

export const SAMI_QUERY_STALE_TIME_MS = 3 * 60 * 1000;
export const SAMI_QUERY_GC_TIME_MS = 15 * 60 * 1000;

const RN06_TOKENS = [
  "consejeria",
  "notas-confidenciales",
  "nota-confidencial",
  "procesos-pastorales",
  "proceso-pastoral",
  "disciplina",
  "auditoria-confidencial",
  "acompanamiento-pastoral",
  "solicitudes-acompanamiento",
  "acompanamiento",
  "rn06",
  "rn-06"
] as const;

export function isRn06Route(href: string): boolean {
  const normalized = href.trim().toLowerCase();
  if (!normalized) return false;
  return RN06_TOKENS.some((token) => normalized.includes(token));
}

export function isRn06QueryKey(queryKey: readonly unknown[]): boolean {
  return queryKey.some((part) => {
    if (typeof part !== "string") return false;
    const normalized = part.trim().toLowerCase();
    return RN06_TOKENS.some((token) => normalized.includes(token));
  });
}

export const samiQueryKeys = {
  dashboard: () => ["dashboard", "resumen"] as const,
  dashboardAgenda: (desde: string, hasta: string) =>
    ["agenda", "calendario", { desde, hasta, ministerioId: null }] as const,
  dashboardBandeja: () => ["dashboard", "bandeja-seguimiento"] as const,
  personasRoot: () => ["personas"] as const,
  personasLista: (cacheKey: string) => ["personas", "lista", cacheKey] as const,
  familiasRoot: () => ["familias"] as const,
  familiasLista: () => ["familias", "lista"] as const,
  ministeriosRoot: () => ["ministerios"] as const,
  ministeriosLista: () => ["ministerios", "lista"] as const,
  celulasRoot: () => ["celulas"] as const,
  celulasResumen: () => ["celulas", "resumen"] as const,
  celulasEncuentros: () => ["celulas", "encuentros"] as const,
  miAlcance: () => ["auth", "mi-alcance"] as const,
  agendaRoot: () => ["agenda"] as const,
  agendaCalendario: (params: {
    desde: string;
    hasta: string;
    ministerioId?: string;
  }) =>
    [
      "agenda",
      "calendario",
      {
        desde: params.desde,
        hasta: params.hasta,
        ministerioId: params.ministerioId ?? null
      }
    ] as const,
  materialesRoot: () => ["materiales"] as const,
  biblioteca: (params: {
    alcance?: string;
    ministerioId?: string;
    categoria?: string;
    serieId?: string;
    q?: string;
  }) => ["materiales", "biblioteca", params] as const,
  celulaMateriales: (
    celulaId: string,
    params: { categoria?: string; serieId?: string; q?: string }
  ) => ["materiales", "celula", celulaId, params] as const,
  misMaterialesGuardadosRoot: () => ["materiales", "mis-guardados"] as const,
  misMaterialesGuardados: (ministerioId?: string) =>
    ["materiales", "mis-guardados", ministerioId ?? "all"] as const,
  misProximosTurnosRoot: () => ["agenda", "mis-turnos"] as const,
  misProximosTurnos: () => ["agenda", "mis-turnos", "proximos"] as const,
  turnosReunion: (reunionId: string) =>
    ["agenda", "reunion", reunionId, "turnos"] as const,
  alertasAusenciasRoot: () => ["alertas-ausencias"] as const,
  alertasAusencias: (params?: { ambito?: string; ambitoId?: string }) =>
    [
      "alertas-ausencias",
      params?.ambito ?? "TODAS",
      params?.ambitoId ?? "ALL"
    ] as const,
  configAusenciasIglesia: () => ["iglesias", "configuracion", "ausencias"] as const,
  plantillasTurnos: () => ["agenda", "plantillas-turnos"] as const,
  detalleTurnosRoot: () => ["agenda", "detalle-turnos"] as const,
  detalleOcurrenciaTurnos: (cronogramaId: string, fecha: string) =>
    ["agenda", "detalle-turnos", "ocurrencia", cronogramaId, fecha] as const,
  detalleReunionTurnos: (reunionId: string) =>
    ["agenda", "detalle-turnos", "reunion", reunionId] as const,
  ministerioDetalle: (ministerioId: string) =>
    ["ministerios", "detalle", ministerioId] as const,
  ministerioTurnosResumenRoot: (ministerioId: string) =>
    ["ministerios", "turnos-resumen", ministerioId] as const,
  ministerioTurnosResumen: (
    ministerioId: string,
    desde: string,
    hasta: string
  ) => ["ministerios", "turnos-resumen", ministerioId, desde, hasta] as const,
  // Cancionero Congregacional (Fase 17 / v2.12.0 — completamente aislado de RN-06)
  cancioneroRoot: () => ["cancionero"] as const,
  cancioneroLista: (params: {
    q?: string;
    etiqueta?: string;
    tonalidad?: string;
    conAcordes?: boolean;
    page?: number;
    limit?: number;
  }) => ["cancionero", "lista", params] as const,
  cancioneroDetalle: (id: string) => ["cancionero", "detalle", id] as const,
  // Centro de Notificaciones Híbrido (Fase 19 / v2.14.0 — completamente aislado de RN-06)
  bandejaNotificaciones: () => ["notificaciones", "bandeja"] as const,
  // Plan de Lectura Anual Personal (Fase 20 / v2.15.0 — completamente aislado de RN-06)
  planLecturaRoot: () => ["plan-lectura"] as const,
  planLecturaResumen: (anio?: number) =>
    ["plan-lectura", "resumen", anio ?? "actual"] as const,
  planLecturaMes: (anio: number, mes: number) =>
    ["plan-lectura", "mes", anio, mes] as const,
  // Portal de Miembros (Fase 21 / v2.17.0 — completamente aislado de RN-06)
  portalRoot: () => ["portal"] as const,
  portalInicio: () => ["portal", "inicio"] as const,
  portalAgenda: (desde?: string, hasta?: string) =>
    ["portal", "agenda", desde ?? "auto", hasta ?? "auto"] as const,
  portalAgendaMes: (mes: string, soloSuscripciones: boolean) =>
    ["portal", "agenda", "mes", mes, soloSuscripciones ? "subs" : "all"] as const,
  portalSuscripciones: () => ["portal", "agenda", "suscripciones"] as const,
  portalInfo: () => ["portal", "info"] as const,
  portalAnunciosMinisterio: (ministerioId: string) =>
    ["portal", "anuncios", "ministerio", ministerioId] as const,
  portalAdminAnuncios: () => ["portal", "admin", "anuncios"] as const,
  portalAdminContactos: () => ["portal", "admin", "contactos"] as const,
  portalAdminCronogramasPublicos: () =>
    ["portal", "admin", "cronogramas-publicos"] as const
};

export function createSamiQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: SAMI_QUERY_STALE_TIME_MS,
        gcTime: SAMI_QUERY_GC_TIME_MS,
        refetchOnWindowFocus: true,
        retry: 1
      },
      mutations: {
        retry: 0
      }
    }
  });
}

export function clearSamiQueryClient(queryClient: QueryClient): void {
  queryClient.clear();
  invalidatePersonasCache();
}
