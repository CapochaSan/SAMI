import type { QueryClient } from "@tanstack/react-query";
import { campamentoOfflineStore } from "@/lib/offline/campamento-offline-store";
import {
  runDebouncedOptimisticMutation,
  runOptimisticMutation
} from "@/lib/optimistic-queue";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import type {
  ActualizarLienzoMapaInputDto,
  ActualizarPinMapaInputDto,
  CrearPinMapaInputDto,
  MapaConfigDto,
  MapElementDto,
  MapaPredioPinDto,
  MapaPredioResponseDto,
  ModoMapaPredioDto
} from "@/types/campamentos";

export function mapaQueryKey(campamentoId: string) {
  return ["mapa-predio", campamentoId] as const;
}

export function crearEmptyMapaResponse(): MapaPredioResponseDto {
  return {
    mapaModo: "IMAGEN",
    mapaPredioUrl: null,
    mapaPredioActualizadoEn: null,
    mapaElementos: [],
    mapaConfig: null,
    pines: []
  };
}

function persistOfflineSnapshot(
  campamentoId: string,
  next: MapaPredioResponseDto | undefined
) {
  if (!next) return;
  void campamentoOfflineStore.saveMapaPredio(campamentoId, next).catch(() => {});
}

export function addPinOptimistic(params: {
  queryClient: QueryClient;
  campamentoId: string;
  datos: CrearPinMapaInputDto;
  onError?: (err: unknown) => void;
  onSavingChange?: (saving: boolean) => void;
  onCreated?: (pin: MapaPredioPinDto) => void;
}): string {
  const { queryClient, campamentoId, datos, onError, onSavingChange, onCreated } =
    params;
  const tempId = `tmp-pin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const tempPin: MapaPredioPinDto = {
    id: tempId,
    campamentoId,
    tipo: datos.tipo,
    grupoId: datos.grupoId ?? null,
    titulo: datos.titulo,
    nota: datos.nota ?? null,
    iconoPersonalizado: datos.iconoPersonalizado ?? null,
    colorHex: datos.colorHex ?? null,
    xPct: datos.xPct,
    yPct: datos.yPct,
    createdAt: nowIso,
    updatedAt: nowIso,
    habitacion: null
  };

  onSavingChange?.(true);
  void runOptimisticMutation<MapaPredioResponseDto, MapaPredioPinDto>({
    queryClient,
    queryKey: mapaQueryKey(campamentoId),
    invalidateOnSettle: false,
    updater: (prev) => {
      const next: MapaPredioResponseDto = {
        ...prev,
        pines: [...prev.pines, tempPin]
      };
      persistOfflineSnapshot(campamentoId, next);
      return next;
    },
    mutationFn: () => campamentosAdapter.crearPinMapa(campamentoId, datos),
    onSuccess: (created) => {
      const current = queryClient.getQueryData<MapaPredioResponseDto>(
        mapaQueryKey(campamentoId)
      );
      if (current) {
        const reconciled: MapaPredioResponseDto = {
          ...current,
          pines: current.pines.map((p) => (p.id === tempId ? created : p))
        };
        queryClient.setQueryData(mapaQueryKey(campamentoId), reconciled);
        persistOfflineSnapshot(campamentoId, reconciled);
      }
      onCreated?.(created);
      onSavingChange?.(false);
    },
    onError: (err) => {
      onSavingChange?.(false);
      onError?.(err);
    }
  }).catch(() => {});

  return tempId;
}

export function updatePinOptimistic(params: {
  queryClient: QueryClient;
  campamentoId: string;
  pinId: string;
  patch: ActualizarPinMapaInputDto;
  onError?: (err: unknown) => void;
  onSavingChange?: (saving: boolean) => void;
}): void {
  const { queryClient, campamentoId, pinId, patch, onError, onSavingChange } =
    params;
  onSavingChange?.(true);
  void runOptimisticMutation<MapaPredioResponseDto>({
    queryClient,
    queryKey: mapaQueryKey(campamentoId),
    invalidateOnSettle: false,
    updater: (prev) => {
      const next: MapaPredioResponseDto = {
        ...prev,
        pines: prev.pines.map((p) =>
          p.id === pinId
            ? {
                ...p,
                ...(patch.tipo !== undefined ? { tipo: patch.tipo } : {}),
                ...(patch.grupoId !== undefined ? { grupoId: patch.grupoId } : {}),
                ...(patch.titulo !== undefined ? { titulo: patch.titulo } : {}),
                ...(patch.nota !== undefined ? { nota: patch.nota } : {}),
                ...(patch.iconoPersonalizado !== undefined
                  ? { iconoPersonalizado: patch.iconoPersonalizado }
                  : {}),
                ...(patch.colorHex !== undefined ? { colorHex: patch.colorHex } : {}),
                ...(patch.xPct !== undefined ? { xPct: patch.xPct } : {}),
                ...(patch.yPct !== undefined ? { yPct: patch.yPct } : {}),
                updatedAt: new Date().toISOString()
              }
            : p
        )
      };
      persistOfflineSnapshot(campamentoId, next);
      return next;
    },
    mutationFn: () => campamentosAdapter.actualizarPinMapa(campamentoId, pinId, patch),
    onSuccess: (updated) => {
      const srvPin = updated as MapaPredioPinDto | undefined;
      const current = queryClient.getQueryData<MapaPredioResponseDto>(
        mapaQueryKey(campamentoId)
      );
      if (current && srvPin && srvPin.id) {
        const reconciled: MapaPredioResponseDto = {
          ...current,
          pines: current.pines.map((p) => (p.id === pinId ? srvPin : p))
        };
        queryClient.setQueryData(mapaQueryKey(campamentoId), reconciled);
        persistOfflineSnapshot(campamentoId, reconciled);
      }
      onSavingChange?.(false);
    },
    onError: (err) => {
      onSavingChange?.(false);
      onError?.(err);
    }
  }).catch(() => {});
}

export function movePinDebouncedOptimistic(params: {
  queryClient: QueryClient;
  campamentoId: string;
  pinId: string;
  xPct: number;
  yPct: number;
  debounceMs?: number;
  onError?: (err: unknown) => void;
  onSavingChange?: (saving: boolean) => void;
}): void {
  const {
    queryClient,
    campamentoId,
    pinId,
    xPct,
    yPct,
    debounceMs = 350,
    onError,
    onSavingChange
  } = params;
  onSavingChange?.(true);
  runDebouncedOptimisticMutation<MapaPredioResponseDto>({
    queryClient,
    queryKey: mapaQueryKey(campamentoId),
    debounceMs,
    updater: (prev) => {
      const next: MapaPredioResponseDto = {
        ...prev,
        pines: prev.pines.map((p) =>
          p.id === pinId ? { ...p, xPct, yPct } : p
        )
      };
      persistOfflineSnapshot(campamentoId, next);
      return next;
    },
    mutationFn: () =>
      campamentosAdapter.actualizarPinMapa(campamentoId, pinId, { xPct, yPct }),
    onSuccess: () => onSavingChange?.(false),
    onError: (err) => {
      onSavingChange?.(false);
      onError?.(err);
    }
  });
}

export function deletePinOptimistic(params: {
  queryClient: QueryClient;
  campamentoId: string;
  pinId: string;
  onError?: (err: unknown) => void;
  onSavingChange?: (saving: boolean) => void;
}): void {
  const { queryClient, campamentoId, pinId, onError, onSavingChange } = params;
  onSavingChange?.(true);
  void runOptimisticMutation<MapaPredioResponseDto>({
    queryClient,
    queryKey: mapaQueryKey(campamentoId),
    invalidateOnSettle: false,
    updater: (prev) => {
      const next: MapaPredioResponseDto = {
        ...prev,
        pines: prev.pines.filter((p) => p.id !== pinId)
      };
      persistOfflineSnapshot(campamentoId, next);
      return next;
    },
    mutationFn: () => campamentosAdapter.eliminarPinMapa(campamentoId, pinId),
    onSuccess: () => onSavingChange?.(false),
    onError: (err) => {
      onSavingChange?.(false);
      onError?.(err);
    }
  }).catch(() => {});
}

export function saveLienzoDebouncedOptimistic(params: {
  queryClient: QueryClient;
  campamentoId: string;
  patch: {
    mapaModo?: ModoMapaPredioDto;
    mapaElementos?: MapElementDto[];
    mapaConfig?: MapaConfigDto | null;
  };
  debounceMs?: number;
  onError?: (err: unknown) => void;
  onSavingChange?: (saving: boolean) => void;
}): void {
  const {
    queryClient,
    campamentoId,
    patch,
    debounceMs = 350,
    onError,
    onSavingChange
  } = params;
  onSavingChange?.(true);
  runDebouncedOptimisticMutation<MapaPredioResponseDto>({
    queryClient,
    queryKey: mapaQueryKey(campamentoId),
    debounceMs,
    updater: (prev) => {
      const next: MapaPredioResponseDto = {
        ...prev,
        ...(patch.mapaModo !== undefined ? { mapaModo: patch.mapaModo } : {}),
        ...(patch.mapaElementos !== undefined
          ? { mapaElementos: patch.mapaElementos }
          : {}),
        ...(patch.mapaConfig !== undefined
          ? { mapaConfig: patch.mapaConfig }
          : {})
      };
      persistOfflineSnapshot(campamentoId, next);
      return next;
    },
    mutationFn: () => {
      const current = queryClient.getQueryData<MapaPredioResponseDto>(
        mapaQueryKey(campamentoId)
      );
      const body: ActualizarLienzoMapaInputDto = {
        ...(patch.mapaModo !== undefined
          ? { mapaModo: patch.mapaModo }
          : current
            ? { mapaModo: current.mapaModo }
            : {}),
        ...(patch.mapaElementos !== undefined
          ? { mapaElementos: patch.mapaElementos }
          : current
            ? { mapaElementos: current.mapaElementos }
            : {}),
        ...(patch.mapaConfig !== undefined
          ? { mapaConfig: patch.mapaConfig }
          : current
            ? { mapaConfig: current.mapaConfig }
            : {})
      };
      return campamentosAdapter.actualizarLienzoMapa(campamentoId, body);
    },
    onSuccess: () => onSavingChange?.(false),
    onError: (err) => {
      onSavingChange?.(false);
      onError?.(err);
    }
  });
}
