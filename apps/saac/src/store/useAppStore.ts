import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_BRAND_THEME_ID,
  getBrandTheme,
  type BrandThemeId
} from "@/lib/themes";
import type { AppSection } from "@/types/campamentos";

export type ThemeMode = "light" | "dark";
export type SettingsSubViewId = "cuenta" | "apariencia" | "offline" | "sistema";

interface AppState {
  theme: ThemeMode;
  brandTheme: BrandThemeId;
  activeSection: AppSection;
  activeCampamentoId: string | null;
  activeInscripcionId: string | null;
  activeCamperInitialTab: "datos" | "salud" | "cuenta";
  groupsInitialTab: "EQUIPO" | "HABITACION" | "DEVOCIONAL" | "SERVICIO";
  showArchivedEvents: boolean;
  campOfflineMode: boolean;
  isOnline: boolean;
  lastSyncedAt: string | null;
  mobileDrawerOpen: boolean;
  createEventOpen: boolean;
  globalSearchOpen: boolean;
  quickEnrollRequested: number;
  financeQuickAction: "pago" | "egreso" | "ofrenda" | null;
  settingsTab: "apariencia" | "cuenta" | "sistema";
  settingsSubView: SettingsSubViewId | null;
  mobilePagerCount: number;

  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setBrandTheme: (brandTheme: BrandThemeId) => void;
  setActiveSection: (section: AppSection) => void;
  setActiveCampamentoId: (campamentoId: string | null) => void;
  setActiveInscripcionId: (inscripcionId: string | null) => void;
  openCamperProfile: (
    inscripcionId: string,
    initialTab?: "datos" | "salud" | "cuenta"
  ) => void;
  openGroupsTab: (
    tab: "EQUIPO" | "HABITACION" | "DEVOCIONAL" | "SERVICIO" | "MAPA"
  ) => void;
  setShowArchivedEvents: (show: boolean) => void;
  setCampOfflineMode: (active: boolean) => void;
  setIsOnline: (online: boolean) => void;
  setLastSyncedAt: (iso: string | null) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setCreateEventOpen: (open: boolean) => void;
  setGlobalSearchOpen: (open: boolean) => void;
  requestQuickEnroll: () => void;
  setFinanceQuickAction: (action: "pago" | "egreso" | "ofrenda" | null) => void;
  setSettingsTab: (tab: "apariencia" | "cuenta" | "sistema") => void;
  openSettingsSubView: (subView: SettingsSubViewId | null) => void;
  pushMobilePagerMode: () => void;
  popMobilePagerMode: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      theme: "light",
      brandTheme: DEFAULT_BRAND_THEME_ID,
      activeSection: "dashboard",
      activeCampamentoId: null,
      activeInscripcionId: null,
      activeCamperInitialTab: "datos",
      groupsInitialTab: "EQUIPO",
      showArchivedEvents: false,
      campOfflineMode: false,
      isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
      lastSyncedAt: null,
      mobileDrawerOpen: false,
      createEventOpen: false,
      globalSearchOpen: false,
      quickEnrollRequested: 0,
      financeQuickAction: null,
      settingsTab: "apariencia",
      settingsSubView: null,
      mobilePagerCount: 0,

      toggleTheme: () =>
        set((state) => {
          const nextDark = state.theme === "light";
          const nextBrand: BrandThemeId = nextDark
            ? state.brandTheme === "mono-claro"
              ? "mono-oscuro"
              : "bosque-nocturno"
            : state.brandTheme === "mono-oscuro"
              ? "mono-claro"
              : DEFAULT_BRAND_THEME_ID;
          return { theme: nextDark ? "dark" : "light", brandTheme: nextBrand };
        }),

      setTheme: (theme) =>
        set((state) => ({
          theme,
          brandTheme:
            theme === "dark"
              ? getBrandTheme(state.brandTheme).isDark
                ? state.brandTheme
                : "bosque-nocturno"
              : getBrandTheme(state.brandTheme).isDark
                ? DEFAULT_BRAND_THEME_ID
                : state.brandTheme
        })),

      setBrandTheme: (brandTheme) => {
        const meta = getBrandTheme(brandTheme);
        set({ brandTheme: meta.id, theme: meta.isDark ? "dark" : "light" });
      },

      setActiveSection: (activeSection) =>
        set((state) => ({
          activeSection,
          activeInscripcionId: null,
          settingsSubView:
            activeSection === "settings" ? state.settingsSubView : null
        })),

      setActiveCampamentoId: (activeCampamentoId) =>
        set({ activeCampamentoId, activeInscripcionId: null }),

      setActiveInscripcionId: (activeInscripcionId) =>
        set({ activeInscripcionId, activeCamperInitialTab: "datos" }),

      openCamperProfile: (activeInscripcionId, initialTab = "datos") =>
        set({
          activeSection: "campers",
          activeInscripcionId,
          activeCamperInitialTab: initialTab
        }),

      openGroupsTab: (groupsInitialTab) => {
        if (groupsInitialTab === "MAPA") {
          set({ activeSection: "mapa", activeInscripcionId: null });
          return;
        }
        set({
          activeSection: "subgroups",
          activeInscripcionId: null,
          groupsInitialTab
        });
      },

      setShowArchivedEvents: (showArchivedEvents) => set({ showArchivedEvents }),
      setCampOfflineMode: (campOfflineMode) => set({ campOfflineMode }),
      setIsOnline: (isOnline) => set({ isOnline }),
      setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
      setMobileDrawerOpen: (mobileDrawerOpen) => set({ mobileDrawerOpen }),
      setCreateEventOpen: (createEventOpen) => set({ createEventOpen }),
      setGlobalSearchOpen: (globalSearchOpen) => set({ globalSearchOpen }),
      requestQuickEnroll: () =>
        set((state) => ({
          activeSection: "campers",
          activeInscripcionId: null,
          quickEnrollRequested: state.quickEnrollRequested + 1
        })),
      setFinanceQuickAction: (financeQuickAction) =>
        set({ financeQuickAction }),
      setSettingsTab: (settingsTab) =>
        set({
          settingsTab,
          settingsSubView: settingsTab === "sistema" ? "sistema" : settingsTab
        }),
      openSettingsSubView: (settingsSubView) =>
        set((state) => ({
          settingsSubView,
          activeSection: settingsSubView ? "settings" : state.activeSection,
          activeInscripcionId: settingsSubView
            ? null
            : state.activeInscripcionId,
          settingsTab:
            settingsSubView === "offline" || settingsSubView === "sistema"
              ? "sistema"
              : settingsSubView === "cuenta" || settingsSubView === "apariencia"
                ? settingsSubView
                : state.settingsTab
        })),
      pushMobilePagerMode: () =>
        set((state) => ({ mobilePagerCount: state.mobilePagerCount + 1 })),
      popMobilePagerMode: () =>
        set((state) => ({
          mobilePagerCount: Math.max(0, state.mobilePagerCount - 1)
        }))
    }),
    {
      name: "saac-app-preferences",
      partialize: (state) => ({
        theme: state.theme,
        brandTheme: state.brandTheme,
        activeCampamentoId: state.activeCampamentoId,
        campOfflineMode: state.campOfflineMode,
        lastSyncedAt: state.lastSyncedAt
      })
    }
  )
);
