"use client";

import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
import { samiWebApi } from "../api/sami-api";
import type {
  MaterialItemDto,
  MaterialUsuarioEstadoDto
} from "../contracts";
import {
  isRn06Route,
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "./sami-query-client";

export const MENSAJE_ERROR_ESTADO_LECTURA =
  "No pudimos guardar el cambio. Intentá nuevamente.";

export interface MaterialListCacheShape {
  total?: number;
  items: MaterialItemDto[];
  [key: string]: unknown;
}

export function applyEstadoLecturaToMaterialList(
  items: MaterialItemDto[],
  materialId: string,
  nextEstado: MaterialUsuarioEstadoDto
): MaterialItemDto[] {
  return items.map((item) =>
    item.id === materialId ? { ...item, estadoUsuario: nextEstado } : item
  );
}

export function applyEstadoLecturaToMisGuardados(
  items: MaterialItemDto[],
  material: MaterialItemDto,
  nextEstado: MaterialUsuarioEstadoDto
): MaterialItemDto[] {
  const sigueGuardado = Boolean(nextEstado.esFavorito || nextEstado.enLectura);
  const existe = items.some((item) => item.id === material.id);

  if (!sigueGuardado) {
    return items.filter((item) => item.id !== material.id);
  }
  if (existe) {
    return items.map((item) =>
      item.id === material.id ? { ...item, estadoUsuario: nextEstado } : item
    );
  }
  return [{ ...material, estadoUsuario: nextEstado }, ...items];
}

export interface ToggleEstadoLecturaVariables {
  material: MaterialItemDto;
  field: "esFavorito" | "enLectura";
  ministerioId?: string | null;
}

type SnapshotEntry = readonly [readonly unknown[], unknown];

export function useToggleEstadoLecturaMutation(options?: {
  onSuccess?: (res: {
    materialId: string;
    estadoUsuario: MaterialUsuarioEstadoDto;
  }) => void;
  onError?: (mensaje: string) => void;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      material,
      field,
      ministerioId
    }: ToggleEstadoLecturaVariables) => {
      const prev = material.estadoUsuario ?? {
        esFavorito: false,
        enLectura: false
      };
      const nextVal = !prev[field];
      return samiWebApi.actualizarEstadoLecturaMaterial(material.id, {
        [field]: nextVal,
        ministerioId: ministerioId ?? material.ministerioId ?? null
      });
    },
    onMutate: async ({ material, field }) => {
      await queryClient.cancelQueries({
        queryKey: samiQueryKeys.materialesRoot()
      });

      const prevEstado: MaterialUsuarioEstadoDto = material.estadoUsuario ?? {
        esFavorito: false,
        enLectura: false
      };
      const nextEstado: MaterialUsuarioEstadoDto = {
        ...prevEstado,
        [field]: !prevEstado[field]
      };

      const snapshots: SnapshotEntry[] = queryClient.getQueriesData({
        queryKey: samiQueryKeys.materialesRoot()
      });

      for (const [key, data] of snapshots) {
        if (!data || typeof data !== "object" || !("items" in data)) continue;
        const listData = data as MaterialListCacheShape;
        if (!Array.isArray(listData.items)) continue;

        const isMisGuardados = key.includes("mis-guardados");
        const nextItems = isMisGuardados
          ? applyEstadoLecturaToMisGuardados(listData.items, material, nextEstado)
          : applyEstadoLecturaToMaterialList(
              listData.items,
              material.id,
              nextEstado
            );

        queryClient.setQueryData(key, {
          ...listData,
          items: nextItems,
          total: typeof listData.total === "number" ? nextItems.length : listData.total
        });
      }

      return { snapshots, nextEstado, prevEstado };
    },
    onError: (_error, _variables, context) => {
      if (context?.snapshots) {
        for (const [key, data] of context.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      options?.onError?.(MENSAJE_ERROR_ESTADO_LECTURA);
    },
    onSuccess: (res, variables) => {
      const entries = queryClient.getQueriesData({
        queryKey: samiQueryKeys.materialesRoot()
      });
      for (const [key, data] of entries) {
        if (!data || typeof data !== "object" || !("items" in data)) continue;
        const listData = data as MaterialListCacheShape;
        if (!Array.isArray(listData.items)) continue;

        const isMisGuardados = key.includes("mis-guardados");
        const nextItems = isMisGuardados
          ? applyEstadoLecturaToMisGuardados(
              listData.items,
              variables.material,
              res.estadoUsuario
            )
          : applyEstadoLecturaToMaterialList(
              listData.items,
              res.materialId,
              res.estadoUsuario
            );

        queryClient.setQueryData(key, {
          ...listData,
          items: nextItems,
          total: typeof listData.total === "number" ? nextItems.length : listData.total
        });
      }
      options?.onSuccess?.(res);
    }
  });
}

function fechaIsoCordoba(offsetDias = 0): string {
  const d = new Date(Date.now() + offsetDias * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

/**
 * Prefetch de datos no confidenciales al hacer hover/focus en el sidebar desktop.
 * Bloquea estrictamente cualquier ruta asociada a RN-06 (Consejería / Confidencial).
 */
export function prefetchRutaSami(
  queryClient: QueryClient,
  href: string
): void {
  if (!href || isRn06Route(href)) {
    return;
  }

  const basePath = href.split("?")[0] ?? "";

  switch (basePath) {
    case "/dashboard":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.dashboard(),
        queryFn: () => samiWebApi.obtenerResumenDashboard(),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.misMaterialesGuardados(),
        queryFn: () => samiWebApi.listarMisMaterialesGuardados(),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/personas":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.personasLista(""),
        queryFn: () => samiWebApi.listarPersonas({}),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/familias":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.familiasLista(),
        queryFn: () => samiWebApi.listarFamilias(),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/ministerios":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.ministeriosLista(),
        queryFn: () => samiWebApi.listarMinisterios(),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/celulas":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.celulasResumen(),
        queryFn: () => samiWebApi.listarCelulas(),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/biblioteca":
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.biblioteca({}),
        queryFn: () => samiWebApi.listarBiblioteca({}),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    case "/agenda": {
      const desde = fechaIsoCordoba(0);
      const hasta = fechaIsoCordoba(14);
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.agendaCalendario({ desde, hasta }),
        queryFn: () => samiWebApi.obtenerCalendarioAgenda({ desde, hasta }),
        staleTime: SAMI_QUERY_STALE_TIME_MS
      });
      break;
    }
    default:
      break;
  }
}
