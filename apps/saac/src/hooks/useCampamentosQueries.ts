import { useQuery } from "@tanstack/react-query";
import { campamentoOfflineStore } from "@/lib/offline/campamento-offline-store";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import type {
  ActividadCronogramaCampamentoDto,
  CampamentoListItem,
  CategoriaActividadCampamentoDto,
  GrupoConIntegrantes,
  InscripcionDetalle,
  MapaPredioResponseDto,
  ResumenFinancieroCampamentoDto,
  VehiculoConPasajeros
} from "@/types/campamentos";

function useCanFetchOnline(): boolean {
  const isOnline = useAppStore((s) => s.isOnline);
  const isOfflineSession = useAuthStore((s) => s.isOfflineSession);
  return isOnline && !isOfflineSession;
}

export function useCampamentosQuery(enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery<CampamentoListItem[]>({
    queryKey: ["campamentos"],
    enabled,
    queryFn: async () => {
      if (isOnline) {
        try {
          const data = await campamentosAdapter.listar();
          await campamentoOfflineStore.saveCampamentos(data);
          useAppStore.getState().setLastSyncedAt(new Date().toISOString());
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getCampamentos();
          if (cached.length > 0) return cached;
          throw err;
        }
      }
      return campamentoOfflineStore.getCampamentos();
    }
  });
}

export function useInscripcionesQuery(campamentoId: string | null) {
  const isOnline = useCanFetchOnline();
  return useQuery<InscripcionDetalle[]>({
    queryKey: ["inscripciones", campamentoId],
    enabled: Boolean(campamentoId),
    queryFn: async () => {
      if (!campamentoId) return [];
      if (isOnline) {
        try {
          const data = await campamentosAdapter.listarInscripciones(campamentoId);
          await campamentoOfflineStore.saveInscripciones(campamentoId, data);
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getInscripciones(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (await campamentoOfflineStore.getInscripciones(campamentoId)) ?? [];
    }
  });
}

export function useGruposQuery(campamentoId: string | null, enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery<GrupoConIntegrantes[]>({
    queryKey: ["grupos", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (!campamentoId) return [];
      if (isOnline) {
        try {
          const data = await campamentosAdapter.listarGrupos(campamentoId);
          await campamentoOfflineStore.saveGrupos(campamentoId, data);
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getGrupos(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (await campamentoOfflineStore.getGrupos(campamentoId)) ?? [];
    }
  });
}

export function useVehiculosQuery(campamentoId: string | null, enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery<VehiculoConPasajeros[]>({
    queryKey: ["vehiculos", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (!campamentoId) return [];
      if (isOnline) {
        try {
          const data = await campamentosAdapter.listarVehiculos(campamentoId);
          await campamentoOfflineStore.saveVehiculos(campamentoId, data);
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getVehiculos(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (await campamentoOfflineStore.getVehiculos(campamentoId)) ?? [];
    }
  });
}

export function useCronogramaCategoriasQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery<CategoriaActividadCampamentoDto[]>({
    queryKey: ["cronograma-categorias", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (!campamentoId) return [];
      if (isOnline) {
        try {
          const data =
            await campamentosAdapter.listarCategoriasCronograma(campamentoId);
          await campamentoOfflineStore.saveCategorias(campamentoId, data);
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getCategorias(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (await campamentoOfflineStore.getCategorias(campamentoId)) ?? [];
    }
  });
}

export function useCronogramaActividadesQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery<ActividadCronogramaCampamentoDto[]>({
    queryKey: ["actividades", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (!campamentoId) return [];
      if (isOnline) {
        try {
          const data =
            await campamentosAdapter.listarActividadesCronograma(campamentoId);
          await campamentoOfflineStore.saveActividades(campamentoId, data);
          return data;
        } catch (err) {
          const cached =
            await campamentoOfflineStore.getActividades(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (await campamentoOfflineStore.getActividades(campamentoId)) ?? [];
    }
  });
}

export function useResumenFinancieroQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery<ResumenFinancieroCampamentoDto>({
    queryKey: ["finanzas-resumen", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (isOnline) {
        try {
          const data = await campamentosAdapter.obtenerResumenFinanciero(
            campamentoId!
          );
          await campamentoOfflineStore.saveFinanzasResumen(campamentoId!, data);
          return data;
        } catch (err) {
          const cached =
            await campamentoOfflineStore.getFinanzasResumen(campamentoId!);
          if (cached) return cached;
          throw err;
        }
      }
      const cached =
        await campamentoOfflineStore.getFinanzasResumen(campamentoId!);
      if (cached) return cached;
      throw new Error("Sin conexión y sin datos financieros guardados.");
    }
  });
}

export function usePagosQuery(campamentoId: string | null, enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery({
    queryKey: ["pagos", campamentoId],
    enabled: Boolean(campamentoId) && enabled && isOnline,
    queryFn: () => campamentosAdapter.listarPagos(campamentoId!)
  });
}

export function useMovimientosQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery({
    queryKey: ["movimientos", campamentoId],
    enabled: Boolean(campamentoId) && enabled && isOnline,
    queryFn: () => campamentosAdapter.listarMovimientos(campamentoId!)
  });
}

export function usePlanesCuotasQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery({
    queryKey: ["planes-cuotas", campamentoId],
    enabled: Boolean(campamentoId) && enabled && isOnline,
    queryFn: () => campamentosAdapter.listarPlanesCuotas(campamentoId!)
  });
}

export function useTarifasDiferenciadasQuery(
  campamentoId: string | null,
  enabled = true
) {
  const isOnline = useCanFetchOnline();
  return useQuery({
    queryKey: ["tarifas", campamentoId],
    enabled: Boolean(campamentoId) && enabled && isOnline,
    queryFn: () => campamentosAdapter.listarTarifas(campamentoId!)
  });
}

export function useEmergenciaQuery(campamentoId: string | null, enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery({
    queryKey: ["emergencia", campamentoId],
    enabled: Boolean(campamentoId) && enabled && isOnline,
    queryFn: () => campamentosAdapter.obtenerEmergencia(campamentoId!)
  });
}

const MAPA_IMAGE_CACHE = "saac-mapa-images-v1";

async function precacheMapaImage(url: string | null | undefined): Promise<void> {
  if (!url || typeof window === "undefined" || !("caches" in window)) return;
  try {
    const cache = await window.caches.open(MAPA_IMAGE_CACHE);
    const absoluteUrl = resolveMapaImageUrl(url);
    if (!absoluteUrl) return;
    await cache.add(absoluteUrl).catch(() => {});
  } catch {
    // Fallback silencioso si el navegador restringe Cache API
  }
}

export function resolveMapaImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const apiBase = (
    (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api/v1"
  ).replace(/\/$/, "");
  if (url.startsWith("/api/v1/")) {
    const origin = apiBase.endsWith("/api/v1")
      ? apiBase.slice(0, -"/api/v1".length)
      : apiBase;
    return `${origin}${url}`;
  }
  return url;
}

export function useMapaPredioQuery(campamentoId: string | null, enabled = true) {
  const isOnline = useCanFetchOnline();
  return useQuery<MapaPredioResponseDto>({
    queryKey: ["mapa-predio", campamentoId],
    enabled: Boolean(campamentoId) && enabled,
    queryFn: async () => {
      if (!campamentoId) {
        return {
          mapaModo: "IMAGEN",
          mapaPredioUrl: null,
          mapaPredioActualizadoEn: null,
          mapaElementos: [],
          mapaConfig: null,
          pines: []
        };
      }
      if (isOnline) {
        try {
          const data = await campamentosAdapter.obtenerMapa(campamentoId);
          await campamentoOfflineStore.saveMapaPredio(campamentoId, data);
          void precacheMapaImage(data.mapaPredioUrl);
          return data;
        } catch (err) {
          const cached = await campamentoOfflineStore.getMapaPredio(campamentoId);
          if (cached) return cached;
          throw err;
        }
      }
      return (
        (await campamentoOfflineStore.getMapaPredio(campamentoId)) ?? {
          mapaModo: "IMAGEN",
          mapaPredioUrl: null,
          mapaPredioActualizadoEn: null,
          mapaElementos: [],
          mapaConfig: null,
          pines: []
        }
      );
    }
  });
}
