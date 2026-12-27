import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  campamentoOfflineStore,
  paseListaQueue
} from "@/lib/offline/campamento-offline-store";
import { ApiError } from "@/services/api-client";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import type { VehiculoConPasajeros } from "@/types/campamentos";

export function useOfflineSync() {
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const campOfflineMode = useAppStore((s) => s.campOfflineMode);
  const setCampOfflineMode = useAppStore((s) => s.setCampOfflineMode);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isOfflineSession = useAuthStore((s) => s.isOfflineSession);
  const showSnackbar = useSnackbarStore((s) => s.show);

  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [authBlocked, setAuthBlocked] = useState(false);

  const refreshPendingCount = useCallback(async () => {
    try {
      const c = await paseListaQueue.count();
      setPendingCount(c);
    } catch {
      setPendingCount(0);
    }
  }, []);

  useEffect(() => {
    void refreshPendingCount();
  }, [refreshPendingCount, accessToken]);

  const syncNow = useCallback(async () => {
    if (syncing || !isOnline || isOfflineSession || !accessToken) return;
    const total = await paseListaQueue.count();
    if (total === 0) return;

    setSyncing(true);
    try {
      const result = await paseListaQueue.flush(async (item) => {
        await campamentosAdapter.actualizarPaseLista(
          item.campamentoId,
          item.vehiculoId,
          {
            inscripcionId: item.inscripcionId,
            ...(item.presenteIda !== undefined
              ? { presenteIda: item.presenteIda }
              : {}),
            ...(item.presenteVuelta !== undefined
              ? { presenteVuelta: item.presenteVuelta }
              : {})
          }
        );
      });

      setPendingCount(result.remaining);
      if (result.stoppedByAuth) {
        setAuthBlocked(true);
        showSnackbar({
          message:
            result.authStatus === 401
              ? "Tu sesión venció. Volvé a iniciar sesión para sincronizar los cambios pendientes sin perderlos."
              : "Tu rol no permite sincronizar estos cambios. Revisá permisos antes de reintentar.",
          tone: "warning"
        });
      } else {
        setAuthBlocked(false);
        if (result.synced > 0) {
          useAppStore.getState().setLastSyncedAt(new Date().toISOString());
          await queryClient.invalidateQueries({ queryKey: ["vehiculos"] });
          showSnackbar({
            message: `${result.synced} cambio${result.synced === 1 ? "" : "s"} de pase de lista sincronizado${result.synced === 1 ? "" : "s"}.`,
            tone: "success"
          });
        }
      }
    } finally {
      setSyncing(false);
    }
  }, [accessToken, isOfflineSession, isOnline, queryClient, showSnackbar, syncing]);

  useEffect(() => {
    const onOnline = () => {
      void syncNow();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncNow]);

  useEffect(() => {
    if (isOnline && !isOfflineSession && accessToken && pendingCount > 0 && !authBlocked) {
      void syncNow();
    }
  }, [accessToken, authBlocked, isOfflineSession, isOnline, pendingCount, syncNow]);

  const enqueuePaseLista = useCallback(
    async (params: {
      campamentoId: string;
      vehiculoId: string;
      inscripcionId: string;
      presenteIda?: boolean;
      presenteVuelta?: boolean;
    }) => {
      // 1. Actualización optimista inmediata en React Query e IndexedDB
      queryClient.setQueryData<VehiculoConPasajeros[]>(
        ["vehiculos", params.campamentoId],
        (prev) => {
          if (!prev) return prev;
          return prev.map((v) => {
            if (v.id !== params.vehiculoId) return v;
            return {
              ...v,
              pasajeros: v.pasajeros.map((p) => {
                if (p.inscripcionId !== params.inscripcionId) return p;
                return {
                  ...p,
                  ...(params.presenteIda !== undefined
                    ? { presenteIda: params.presenteIda }
                    : {}),
                  ...(params.presenteVuelta !== undefined
                    ? { presenteVuelta: params.presenteVuelta }
                    : {})
                };
              })
            };
          });
        }
      );

      await campamentoOfflineStore
        .applyOptimisticPaseLista(
          params.campamentoId,
          params.vehiculoId,
          params.inscripcionId,
          {
            presenteIda: params.presenteIda,
            presenteVuelta: params.presenteVuelta
          }
        )
        .catch(() => {});

      // 2. Si está online y con sesión válida, intentar envío directo; ante error de red, encolar
      if (isOnline && !isOfflineSession && accessToken) {
        try {
          await campamentosAdapter.actualizarPaseLista(
            params.campamentoId,
            params.vehiculoId,
            {
              inscripcionId: params.inscripcionId,
              ...(params.presenteIda !== undefined
                ? { presenteIda: params.presenteIda }
                : {}),
              ...(params.presenteVuelta !== undefined
                ? { presenteVuelta: params.presenteVuelta }
                : {})
            }
          );
          return { queued: false };
        } catch (err) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
            await paseListaQueue.enqueue(params);
            await refreshPendingCount();
            setAuthBlocked(true);
            return { queued: true };
          }
        }
      }

      // 3. Offline o falla de red: encolar con coalescing FIFO
      await paseListaQueue.enqueue(params);
      await refreshPendingCount();
      return { queued: true };
    },
    [accessToken, isOfflineSession, isOnline, queryClient, refreshPendingCount]
  );

  const toggleCampOfflineMode = useCallback(
    async (
      campamentoId: string | null,
      opts?: {
        canFinanzas?: boolean;
        canGrupos?: boolean;
        canTransporte?: boolean;
      }
    ) => {
      if (campOfflineMode) {
        setCampOfflineMode(false);
        showSnackbar({
          message: "Modo Campamento desactivado.",
          tone: "info"
        });
        return;
      }
      if (!campamentoId) {
        setCampOfflineMode(true);
        showSnackbar({
          message: "Modo Campamento activado.",
          tone: "success"
        });
        return;
      }
      if (!isOnline || isOfflineSession || !accessToken) {
        setCampOfflineMode(true);
        showSnackbar({
          message: "Modo Campamento activado con la caché local existente.",
          tone: "warning"
        });
        return;
      }

      setSyncing(true);
      try {
        const tasks: Array<Promise<unknown>> = [
          campamentosAdapter
            .listarInscripciones(campamentoId)
            .then((data) =>
              campamentoOfflineStore.saveInscripciones(campamentoId, data)
            ),
          campamentosAdapter
            .listarCategoriasCronograma(campamentoId)
            .then((data) =>
              campamentoOfflineStore.saveCategorias(campamentoId, data)
            ),
          campamentosAdapter
            .listarActividadesCronograma(campamentoId)
            .then((data) =>
              campamentoOfflineStore.saveActividades(campamentoId, data)
            )
        ];
        if (opts?.canFinanzas) {
          tasks.push(
            campamentosAdapter
              .obtenerResumenFinanciero(campamentoId)
              .then((data) =>
                campamentoOfflineStore.saveFinanzasResumen(campamentoId, data)
              )
          );
        }
        if (opts?.canGrupos) {
          tasks.push(
            campamentosAdapter
              .listarGrupos(campamentoId)
              .then((data) =>
                campamentoOfflineStore.saveGrupos(campamentoId, data)
              )
          );
        }
        if (opts?.canTransporte) {
          tasks.push(
            campamentosAdapter
              .listarVehiculos(campamentoId)
              .then((data) =>
                campamentoOfflineStore.saveVehiculos(campamentoId, data)
              )
          );
        }
        await Promise.allSettled(tasks);
        setCampOfflineMode(true);
        useAppStore.getState().setLastSyncedAt(new Date().toISOString());
        await queryClient.invalidateQueries();
        showSnackbar({
          message:
            "Datos del campamento descargados para trabajar sin señal.",
          tone: "success"
        });
      } finally {
        setSyncing(false);
      }
    },
    [
      accessToken,
      campOfflineMode,
      isOfflineSession,
      isOnline,
      queryClient,
      setCampOfflineMode,
      showSnackbar
    ]
  );

  return {
    pendingCount,
    syncing,
    authBlocked,
    campOfflineMode,
    syncNow,
    toggleCampOfflineMode,
    enqueuePaseLista,
    refreshPendingCount
  };
}
