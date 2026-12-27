import { create } from "zustand";
import { persist } from "zustand/middleware";
import { campamentoOfflineStore } from "@/lib/offline/campamento-offline-store";
import type { UsuarioPerfilDto } from "@/types/campamentos";

export const OFFLINE_SESSION_TOKEN = "OFFLINE_SESSION";

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UsuarioPerfilDto | null;
  lastOfflineUser: UsuarioPerfilDto | null;
  isOfflineSession: boolean;
  setSession: (
    accessToken: string,
    refreshToken: string | null,
    user: UsuarioPerfilDto
  ) => void;
  updateUser: (user: UsuarioPerfilDto) => void;
  enterOfflineSession: () => boolean;
  markSessionExpiredOffline: () => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      accessToken: null,
      refreshToken: null,
      user: null,
      lastOfflineUser: null,
      isOfflineSession: false,

      setSession: (accessToken, refreshToken, user) =>
        set({
          accessToken,
          refreshToken,
          user,
          lastOfflineUser: user,
          isOfflineSession: false
        }),

      updateUser: (user) =>
        set((state) => ({
          user,
          lastOfflineUser: state.user ? user : state.lastOfflineUser
        })),

      enterOfflineSession: () => {
        const saved = get().lastOfflineUser;
        if (!saved) return false;
        set({
          accessToken: OFFLINE_SESSION_TOKEN,
          user: saved,
          isOfflineSession: true
        });
        return true;
      },

      markSessionExpiredOffline: () => {
        const current = get().user ?? get().lastOfflineUser;
        if (!current) {
          set({
            accessToken: null,
            refreshToken: null,
            user: null,
            isOfflineSession: false
          });
          return;
        }
        set({
          accessToken: OFFLINE_SESSION_TOKEN,
          user: current,
          lastOfflineUser: current,
          isOfflineSession: true
        });
      },

      logout: () => {
        void campamentoOfflineStore.purgeAll().catch(() => {
          // Best-effort purge en dispositivos sin IndexedDB
        });
        set({
          accessToken: null,
          refreshToken: null,
          user: null,
          isOfflineSession: false,
          lastOfflineUser: null
        });
      }
    }),
    {
      name: "saac-v2-auth-storage",
      onRehydrateStorage: () => (state) => {
        if (state && state.accessToken === OFFLINE_SESSION_TOKEN) {
          state.isOfflineSession = true;
        }
      }
    }
  )
);
