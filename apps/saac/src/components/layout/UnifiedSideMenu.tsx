import { useEffect, useState } from "react";
import {
  BarChart3,
  Bus,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  CloudDownload,
  ExternalLink,
  HeartPulse,
  LogOut,
  Map as MapIcon,
  Palette,
  RefreshCw,
  Settings,
  Shield,
  Tent,
  Users,
  UsersRound,
  WifiOff,
  X
} from "lucide-react";
import { shouldShowReturnToSami } from "@/lib/permissions";
import { BRAND_THEMES, getBrandTheme } from "@/lib/themes";
import { cn } from "@/lib/utils";
import { APP_DISPLAY_VERSION } from "@/lib/version";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ROL_EQUIPO_LABELS,
  type AppSection,
  type CampamentoListItem
} from "@/types/campamentos";

const SAMI_WEB_URL = (
  (import.meta.env.VITE_SAMI_WEB_URL as string | undefined) ||
  (import.meta.env.VITE_SAMI_URL as string | undefined) ||
  "http://localhost:3000"
).replace(/\/$/, "");

export interface UnifiedSideMenuProps {
  activeCampamento: CampamentoListItem | null;
  visibleSections: AppSection[];
  isDragging?: boolean;
  dragProgress?: number;
  pendingSyncCount: number;
  syncingOffline: boolean;
  campOfflineMode: boolean;
  onToggleOfflineMode: () => void;
  onSyncNow?: () => Promise<void>;
}

export function UnifiedSideMenu({
  activeCampamento,
  visibleSections,
  isDragging = false,
  dragProgress = 0,
  pendingSyncCount,
  syncingOffline,
  campOfflineMode,
  onToggleOfflineMode,
  onSyncNow
}: UnifiedSideMenuProps) {
  const { user, logout } = useAuthStore();
  const {
    brandTheme,
    setBrandTheme,
    isOnline,
    lastSyncedAt,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    activeSection,
    setActiveSection,
    openSettingsSubView
  } = useAppStore();

  const [themePickerOpen, setThemePickerOpen] = useState(false);

  const visible = mobileDrawerOpen || isDragging;
  const effectiveProgress = isDragging ? dragProgress : mobileDrawerOpen ? 1 : 0;

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  if (!visible) return null;

  const currentTheme = getBrandTheme(brandTheme);
  const showReturnToSami = shouldShowReturnToSami(user);
  const rol = activeCampamento?.rolCampamento ?? null;
  const roleLabel = rol ? ROL_EQUIPO_LABELS[rol] : (user?.rol ?? "Colaborador");
  const displayName = user?.email ? user.email.split("@")[0] : "Usuario";
  const initials = (user?.email ?? "SA").slice(0, 2).toUpperCase();

  const navigateTo = (section: AppSection) => {
    setMobileDrawerOpen(false);
    setActiveSection(section);
  };

  const renderLink = (id: AppSection, label: string, Icon: typeof Users) => {
    if (!visibleSections.includes(id)) return null;
    const isActive = activeSection === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => navigateTo(id)}
        className={cn(
          "flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium transition",
          isActive
            ? "bg-[var(--primary-soft)] text-pine-700 dark:text-pine-200"
            : "text-[var(--text)] active:bg-black/[0.03]"
        )}
      >
        <Icon
          className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]"
          strokeWidth={1.75}
        />
        <span className="truncate">{label}</span>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end md:hidden"
      role="dialog"
      aria-modal={mobileDrawerOpen ? "true" : undefined}
      aria-label="Menú lateral"
    >
      <div
        onClick={() => setMobileDrawerOpen(false)}
        style={{
          opacity: effectiveProgress,
          transition: isDragging
            ? "none"
            : "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1)"
        }}
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
      />

      <aside
        style={{
          transform: `translate3d(${(1 - effectiveProgress) * 100}%, 0, 0)`,
          transition: isDragging
            ? "none"
            : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
        }}
        className="relative z-10 flex h-full w-[85vw] max-w-[320px] flex-col border-l border-[var(--border)] bg-[var(--surface)] pt-[env(safe-area-inset-top)] shadow-none"
      >
        {/* Cabecera usuario (salto directo a Mi Cuenta) */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 pb-3 pt-2.5">
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              openSettingsSubView("cuenta");
            }}
            aria-label="Ir a Mi Cuenta"
            className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 py-1.5 text-left transition active:bg-black/[0.04]"
          >
            {user?.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={displayName}
                className="h-10 w-10 shrink-0 rounded-full border border-[var(--border)] object-cover"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-pine-600 text-xs font-semibold text-white">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight text-[var(--text)]">
                {displayName}
              </p>
              <p className="truncate text-[12px] text-[var(--text-muted)]">
                {user?.email}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-pine-700 dark:text-pine-200">
                {roleLabel}
              </p>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.75}
            />
          </button>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Cerrar menú"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] active:bg-black/[0.04]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Cuerpo scrolleable */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Operación del campamento
            </p>
            {renderLink("health", "Salud y Cocina", HeartPulse)}
            {renderLink("subgroups", "Grupos y Habitaciones", UsersRound)}
            {renderLink("mapa", "Mapa del Predio", MapIcon)}
            {renderLink("schedule", "Cronograma", CalendarClock)}
            {renderLink("transport", "Transporte", Bus)}
            {renderLink("reports", "Reportes y Seguro", BarChart3)}
          </div>

          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Gestión y equipo
            </p>
            {renderLink("camp_settings", "Config. Campamento", Tent)}
            {renderLink("team", "Equipo y Usuarios", Shield)}
            {renderLink("settings", "Configuración General", Settings)}
          </div>

          {showReturnToSami && (
            <div className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Ecosistema
              </p>
              <a
                href={SAMI_WEB_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] font-medium text-[var(--text)] transition active:bg-black/[0.03]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Users
                    className="h-[18px] w-[18px] shrink-0 text-pine-700 dark:text-pine-200"
                    strokeWidth={1.75}
                  />
                  <span className="truncate">Volver a SAMI</span>
                </span>
                <ExternalLink
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                />
              </a>
            </div>
          )}

          {/* Preferencias */}
          <div className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Preferencias
            </p>

            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50">
              <button
                type="button"
                onClick={() => setThemePickerOpen((v) => !v)}
                aria-expanded={themePickerOpen}
                className="flex min-h-[48px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition active:bg-black/[0.03]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Palette
                    className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--text)]">
                      Apariencia / Tema
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {currentTheme.name}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform",
                    themePickerOpen && "rotate-180"
                  )}
                  strokeWidth={1.75}
                />
              </button>

              {themePickerOpen && (
                <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] bg-[var(--surface)]">
                  {BRAND_THEMES.map((option) => {
                    const active = option.id === currentTheme.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setBrandTheme(option.id);
                          setThemePickerOpen(false);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition active:bg-black/[0.03]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <img
                            src={option.logoSrc}
                            alt={option.name}
                            className="h-6 w-6 shrink-0 rounded-full border border-[var(--border)] object-cover"
                          />
                          <span className="truncate text-[13px] font-medium text-[var(--text)]">
                            {option.name}
                          </span>
                        </div>
                        {active && (
                          <Check
                            className="h-4 w-4 shrink-0 text-pine-600 dark:text-pine-200"
                            strokeWidth={2}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  {syncingOffline ? (
                    <RefreshCw
                      className="h-[18px] w-[18px] shrink-0 animate-spin text-pine-600"
                      strokeWidth={1.75}
                    />
                  ) : !isOnline ? (
                    <WifiOff
                      className="h-[18px] w-[18px] shrink-0 text-amber-600"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <CloudDownload
                      className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--text)]">
                      {isOnline ? "Online · Caché" : "Modo Offline"}
                    </p>
                    <p className="truncate text-[11px] tabular-nums text-[var(--text-muted)]">
                      {syncingOffline
                        ? "Sincronizando..."
                        : campOfflineMode
                          ? "Offline guardado"
                          : lastSyncedAt
                            ? `Sinc. ${new Date(lastSyncedAt).toLocaleTimeString(
                                "es-AR",
                                { hour: "2-digit", minute: "2-digit" }
                              )}`
                            : "Desactivado"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Activar o desactivar modo offline"
                  aria-checked={campOfflineMode}
                  disabled={syncingOffline}
                  onClick={onToggleOfflineMode}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
                    campOfflineMode
                      ? "bg-pine-600"
                      : "bg-stone-300 dark:bg-stone-700"
                  )}
                >
                  <span
                    className={cn(
                      "inline-block h-4 w-4 transform rounded-full bg-white transition-transform",
                      campOfflineMode ? "translate-x-6" : "translate-x-1"
                    )}
                  />
                </button>
              </div>
              {pendingSyncCount > 0 && isOnline && onSyncNow && (
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  className="mt-2 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 text-[12px] font-semibold tabular-nums text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Sincronizar ({pendingSyncCount})
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Footer fijo */}
        <div className="space-y-2 border-t border-[var(--border)] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              logout();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-transparent text-[13px] font-medium text-red-700 transition active:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:active:bg-red-950/30"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Cerrar sesión
          </button>
          <p className="text-center text-[10.5px] tabular-nums text-[var(--text-muted)]">
            {APP_DISPLAY_VERSION}
          </p>
        </div>
      </aside>
    </div>
  );
}
