"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { BandejaNotificacionesDto } from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { useAuth } from "../auth/AuthContext";

const BANDEJA_VACIA: BandejaNotificacionesDto = {
  contadores: {
    pendientesAccion: 0,
    turnosPorConfirmar: 0,
    celulasSinAsistencia: 0,
    avisosNoLeidos: 0
  },
  pendientes: {
    turnosPorConfirmar: [],
    proximosTurnosConfirmados: [],
    celulasPendientesAsistencia: []
  },
  avisos: {
    persistidos: [],
    recordatoriosEnVivo: []
  }
};

export function useBandejaNotificaciones() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const enabled = Boolean(
    usuario &&
      usuario.iglesiaId &&
      usuario.estadoVinculacion === "ACTIVO_EN_IGLESIA"
  );

  const query = useQuery({
    queryKey: samiQueryKeys.bandejaNotificaciones(),
    queryFn: () => samiWebApi.obtenerBandejaNotificaciones(),
    enabled,
    staleTime: 45_000,
    refetchInterval: 90_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true
  });

  const responderTurnoOptimista = useCallback(
    async (
      turnoId: string,
      estado: "CONFIRMADO" | "RECHAZADO",
      motivoRechazo?: string | null
    ) => {
      const key = samiQueryKeys.bandejaNotificaciones();
      const prev = queryClient.getQueryData<BandejaNotificacionesDto>(key);

      queryClient.setQueryData<BandejaNotificacionesDto>(key, (old) => {
        if (!old) return old;
        const target = old.pendientes.turnosPorConfirmar.find(
          (t) => t.turnoId === turnoId
        );
        const restantes = old.pendientes.turnosPorConfirmar.filter(
          (t) => t.turnoId !== turnoId
        );
        const proximos =
          estado === "CONFIRMADO" && target
            ? [
                { ...target, estado: "CONFIRMADO" as const },
                ...old.pendientes.proximosTurnosConfirmados
              ]
                .sort(
                  (a, b) =>
                    Date.parse(a.fechaHora) - Date.parse(b.fechaHora)
                )
                .slice(0, 8)
            : old.pendientes.proximosTurnosConfirmados;

        return {
          ...old,
          contadores: {
            ...old.contadores,
            turnosPorConfirmar: restantes.length,
            pendientesAccion:
              restantes.length + old.contadores.celulasSinAsistencia
          },
          pendientes: {
            ...old.pendientes,
            turnosPorConfirmar: restantes,
            proximosTurnosConfirmados: proximos
          }
        };
      });

      try {
        await samiWebApi.responderMiTurno(turnoId, {
          estado,
          motivoRechazo:
            estado === "RECHAZADO" ? (motivoRechazo?.trim() || null) : null
        });
        void queryClient.invalidateQueries({
          queryKey: samiQueryKeys.bandejaNotificaciones()
        });
        void queryClient.invalidateQueries({
          queryKey: samiQueryKeys.misProximosTurnosRoot()
        });
        void queryClient.invalidateQueries({
          queryKey: samiQueryKeys.detalleTurnosRoot()
        });
      } catch (err) {
        if (prev) queryClient.setQueryData(key, prev);
        throw err;
      }
    },
    [queryClient]
  );

  const marcarLeidaOptimista = useCallback(
    async (id: string) => {
      const key = samiQueryKeys.bandejaNotificaciones();
      const prev = queryClient.getQueryData<BandejaNotificacionesDto>(key);
      const yaLeida = prev?.avisos.persistidos.find((a) => a.id === id)?.leidaEn;
      if (yaLeida) return;

      queryClient.setQueryData<BandejaNotificacionesDto>(key, (old) => {
        if (!old) return old;
        const nextPersistidos = old.avisos.persistidos.map((a) =>
          a.id === id ? { ...a, leidaEn: new Date().toISOString() } : a
        );
        return {
          ...old,
          contadores: {
            ...old.contadores,
            avisosNoLeidos: Math.max(0, old.contadores.avisosNoLeidos - 1)
          },
          avisos: {
            ...old.avisos,
            persistidos: nextPersistidos
          }
        };
      });

      try {
        await samiWebApi.marcarNotificacionLeida(id);
      } catch {
        if (prev) queryClient.setQueryData(key, prev);
      }
    },
    [queryClient]
  );

  const marcarTodasLeidasOptimista = useCallback(async () => {
    const key = samiQueryKeys.bandejaNotificaciones();
    const prev = queryClient.getQueryData<BandejaNotificacionesDto>(key);
    const ahoraIso = new Date().toISOString();

    queryClient.setQueryData<BandejaNotificacionesDto>(key, (old) => {
      if (!old) return old;
      return {
        ...old,
        contadores: {
          ...old.contadores,
          avisosNoLeidos: 0
        },
        avisos: {
          ...old.avisos,
          persistidos: old.avisos.persistidos.map((a) =>
            a.leidaEn ? a : { ...a, leidaEn: ahoraIso }
          )
        }
      };
    });

    try {
      await samiWebApi.marcarTodasNotificacionesLeidas();
    } catch {
      if (prev) queryClient.setQueryData(key, prev);
    }
  }, [queryClient]);

  const archivarOptimista = useCallback(
    async (id: string) => {
      const key = samiQueryKeys.bandejaNotificaciones();
      const prev = queryClient.getQueryData<BandejaNotificacionesDto>(key);
      const target = prev?.avisos.persistidos.find((a) => a.id === id);

      queryClient.setQueryData<BandejaNotificacionesDto>(key, (old) => {
        if (!old) return old;
        const eraNoLeida = Boolean(target && !target.leidaEn);
        return {
          ...old,
          contadores: {
            ...old.contadores,
            avisosNoLeidos: eraNoLeida
              ? Math.max(0, old.contadores.avisosNoLeidos - 1)
              : old.contadores.avisosNoLeidos
          },
          avisos: {
            ...old.avisos,
            persistidos: old.avisos.persistidos.filter((a) => a.id !== id)
          }
        };
      });

      try {
        await samiWebApi.archivarNotificacion(id);
      } catch {
        if (prev) queryClient.setQueryData(key, prev);
      }
    },
    [queryClient]
  );

  return {
    bandeja: query.data ?? BANDEJA_VACIA,
    isLoading: query.isLoading,
    enabled,
    refetch: query.refetch,
    responderTurnoOptimista,
    marcarLeidaOptimista,
    marcarTodasLeidasOptimista,
    archivarOptimista
  };
}
