import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  Archive,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bus,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardCheck,
  CloudDownload,
  ExternalLink,
  HeartPulse,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Tent,
  UserPlus,
  Users,
  UsersRound,
  Wallet,
  Wifi,
  WifiOff
} from "lucide-react";
import { extractCampYear } from "@/adapters/campamentos-view.adapter";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { GlobalSearchModal } from "@/components/layout/GlobalSearchModal";
import { UnifiedSideMenu } from "@/components/layout/UnifiedSideMenu";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "@/components/mobile/ActionBottomSheet";
import { PullToRefresh } from "@/components/mobile/PullToRefresh";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { OfflineCampIllustration } from "@/components/ui/EditorialIllustrations";
import { FAB, type FABAction } from "@/components/ui/FAB";
import { ThemeSelectorMenu } from "@/components/ui/ThemeSelectorMenu";
import { useEdgeSwipeDrawer } from "@/hooks/useEdgeSwipeDrawer";
import {
  campPermisos,
  getVisibleNavigationSections,
  puedeCrearCampamento,
  shouldShowReturnToSami
} from "@/lib/permissions";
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

const SECTION_META: Record<AppSection, { label: string; Icon: typeof LayoutGrid }> = {
  dashboard: { label: "Inicio", Icon: LayoutGrid },
  campers: { label: "Campamentistas", Icon: Users },
  finance: { label: "Finanzas", Icon: Wallet },
  health: { label: "Salud y Cocina", Icon: HeartPulse },
  subgroups: { label: "Grupos", Icon: UsersRound },
  mapa: { label: "Mapa del Predio", Icon: MapIcon },
  transport: { label: "Transporte", Icon: Bus },
  schedule: { label: "Cronograma", Icon: CalendarClock },
  reports: { label: "Reportes", Icon: BarChart3 },
  team: { label: "Equipo", Icon: Users },
  camp_settings: { label: "Config. Campamento", Icon: Tent },
  settings: { label: "Configuración", Icon: Settings }
};

interface AppShellProps {
  campamentos: CampamentoListItem[];
  activeCampamento: CampamentoListItem | null;
  onRefresh: () => Promise<void>;
  pendingSyncCount?: number;
  syncingOffline?: boolean;
  syncAuthBlocked?: boolean;
  campOfflineMode?: boolean;
  onToggleOfflineMode?: (
    campamentoId: string | null,
    opts?: {
      canFinanzas?: boolean;
      canGrupos?: boolean;
      canTransporte?: boolean;
    }
  ) => Promise<void>;
  onSyncNow?: () => Promise<void>;
  children: ReactNode;
}

export function AppShell({
  campamentos,
  activeCampamento,
  onRefresh,
  pendingSyncCount = 0,
  syncingOffline = false,
  syncAuthBlocked = false,
  campOfflineMode = false,
  onToggleOfflineMode,
  onSyncNow,
  children
}: AppShellProps) {
  const { user, logout, isOfflineSession } = useAuthStore();
  const {
    theme,
    toggleTheme,
    activeSection,
    setActiveSection,
    setActiveCampamentoId,
    showArchivedEvents,
    setShowArchivedEvents,
    isOnline,
    setGlobalSearchOpen,
    mobileDrawerOpen,
    setMobileDrawerOpen,
    setCreateEventOpen,
    requestQuickEnroll,
    setFinanceQuickAction
  } = useAppStore();
  const mobilePagerMode = useAppStore((s) => s.mobilePagerCount > 0);

  const [campSwitcherOpen, setCampSwitcherOpen] = useState(false);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento?.rolCampamento ?? null;
  const isArchived = activeCampamento?.estado === "ARCHIVADO";
  const showReturnToSami = shouldShowReturnToSami(user);

  const canCreateCamp = puedeCrearCampamento(user);
  const canManageTeam =
    Boolean(activeCampamento) && campPermisos.gestionarEquipo(rol, accesoTotal);
  const canInscribir =
    Boolean(activeCampamento) &&
    !isArchived &&
    campPermisos.inscribirPersonas(rol, accesoTotal);
  const canOperateFinance =
    Boolean(activeCampamento) &&
    !isArchived &&
    campPermisos.operarFinanzas(rol, accesoTotal);
  const canFinanzasView = campPermisos.verFinanzas(rol, accesoTotal);
  const canGruposView = campPermisos.verGrupos(rol, accesoTotal);
  const canTransporteView = campPermisos.verTransporte(rol, accesoTotal);

  const activeCampamentos = useMemo(
    () => campamentos.filter((c) => c.estado !== "ARCHIVADO"),
    [campamentos]
  );
  const archivedCampamentos = useMemo(
    () => campamentos.filter((c) => c.estado === "ARCHIVADO"),
    [campamentos]
  );
  const selectorCampamentos = showArchivedEvents
    ? archivedCampamentos
    : activeCampamentos;

  const visibleSections = useMemo(
    () =>
      getVisibleNavigationSections({
        rol,
        accesoTotal,
        hasCampamento: Boolean(activeCampamento)
      }),
    [accesoTotal, activeCampamento, rol]
  );

  const handleToggleOffline = useCallback(() => {
    if (!onToggleOfflineMode) return;
    void onToggleOfflineMode(activeCampamento?.id ?? null, {
      canFinanzas: canFinanzasView,
      canGrupos: canGruposView,
      canTransporte: canTransporteView
    });
  }, [
    activeCampamento?.id,
    canFinanzasView,
    canGruposView,
    canTransporteView,
    onToggleOfflineMode
  ]);

  const edgeDrawer = useEdgeSwipeDrawer({
    isOpen: mobileDrawerOpen,
    onOpen: () => setMobileDrawerOpen(true),
    onClose: () => setMobileDrawerOpen(false),
    disabled: campSwitcherOpen || quickActionsOpen
  });

  const displayName = user?.email ? user.email.split("@")[0] : "Usuario";
  const initials = (user?.email ?? "SA").slice(0, 2).toUpperCase();
  const roleLabel = rol ? ROL_EQUIPO_LABELS[rol] : (user?.rol ?? "");

  // Mobile quick actions sheet (+)
  const mobileQuickActions: ActionSheetItem[] = [
    ...(canInscribir
      ? [
          {
            id: "qa-enroll",
            label: "Inscribir participante",
            description: "Sumar una persona desde el padrón de SAMI",
            icon: UserPlus,
            tone: "pine" as const,
            onClick: () => requestQuickEnroll()
          }
        ]
      : []),
    ...(canOperateFinance
      ? [
          {
            id: "qa-income",
            label: "Registrar cobro (Ingreso)",
            description: "Pagos directos, ventas u ofrendas",
            icon: ArrowDownLeft,
            tone: "pine" as const,
            onClick: () => {
              setActiveSection("finance");
              setFinanceQuickAction("pago");
            }
          },
          {
            id: "qa-expense",
            label: "Cargar egreso / gasto",
            description: "Registrar salida de caja del campamento",
            icon: ArrowUpRight,
            tone: "terracotta" as const,
            onClick: () => {
              setActiveSection("finance");
              setFinanceQuickAction("egreso");
            }
          }
        ]
      : []),
    ...(canTransporteView && activeCampamento
      ? [
          {
            id: "qa-bus-rollcall",
            label: "Pase de lista transporte",
            description: "Controlar embarque IDA y VUELTA",
            icon: ClipboardCheck,
            tone: "default" as const,
            onClick: () => setActiveSection("transport")
          }
        ]
      : [])
  ];

  // Desktop contextual FAB (hidden on ARCHIVADO or read-only roles)
  const fabActions: FABAction[] = [];
  if (!isArchived) {
    if (activeSection === "dashboard" && canCreateCamp) {
      fabActions.push({
        id: "fab-create-camp",
        label: "Crear Nuevo Campamento",
        icon: <Sparkles className="h-4 w-4" strokeWidth={1.75} />,
        tone: "pine",
        onClick: () => setCreateEventOpen(true)
      });
    } else if (activeSection === "finance" && canOperateFinance) {
      fabActions.push({
        id: "fab-register-income",
        label: "Registrar Cobro (Ingreso)",
        icon: <ArrowDownLeft className="h-4 w-4" strokeWidth={1.75} />,
        tone: "pine",
        onClick: () => setFinanceQuickAction("pago")
      });
      fabActions.push({
        id: "fab-register-expense",
        label: "Registrar Gasto (Egreso)",
        icon: <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />,
        tone: "terracotta",
        onClick: () => setFinanceQuickAction("egreso")
      });
    } else if (
      (activeSection === "campers" ||
        activeSection === "health" ||
        activeSection === "transport") &&
      canInscribir
    ) {
      fabActions.push({
        id: "fab-enroll-participant",
        label: "Inscribir Participante",
        icon: <UserPlus className="h-4 w-4" strokeWidth={1.75} />,
        tone: "pine",
        onClick: () => requestQuickEnroll()
      });
      if (canTransporteView) {
        fabActions.push({
          id: "fab-bus-rollcall",
          label: "Pase de Lista Transporte",
          icon: <Bus className="h-4 w-4" strokeWidth={1.75} />,
          tone: "neutral",
          onClick: () => setActiveSection("transport")
        });
      }
    } else if (canCreateCamp) {
      fabActions.push({
        id: "fab-create-camp-fallback",
        label: "Crear Nuevo Campamento",
        icon: <Sparkles className="h-4 w-4" strokeWidth={1.75} />,
        tone: "pine",
        onClick: () => setCreateEventOpen(true)
      });
    }
  }

  return (
    <div className="flex min-h-screen bg-canvas-light text-stone-900 dark:bg-canvas-dark dark:text-stone-100">
      {/* Desktop Left Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[var(--border)] bg-surface-light px-4 py-5 dark:bg-surface-dark md:flex">
        <div className="mb-5 px-2">
          <BrandLogo variant="sidebar" />
        </div>

        <nav className="flex-1 space-y-1">
          {visibleSections.map((id) => {
            const meta = SECTION_META[id];
            const Icon = meta.Icon;
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  active
                    ? "bg-pine-600 text-white"
                    : "text-stone-600 hover:bg-surface-subtle hover:text-stone-900 dark:text-stone-400 dark:hover:bg-surface-darkSubtle dark:hover:text-stone-100"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{meta.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Modo Campamento (Offline) */}
        <div className="mt-4 rounded-2xl border border-[var(--border)] bg-surface-subtle p-3.5 dark:bg-surface-darkSubtle">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <OfflineCampIllustration
                isOnline={isOnline}
                campOfflineMode={campOfflineMode}
              />
              <span className="truncate text-xs font-bold text-[var(--text)]">
                Modo Campamento
              </span>
            </div>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                campOfflineMode
                  ? "bg-pine-600 text-white"
                  : "bg-stone-200 text-stone-600 dark:bg-stone-800 dark:text-stone-400"
              )}
            >
              {campOfflineMode ? "ACTIVO" : "OFF"}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
            Sincronizá fichas médicas, transporte y grupos antes de salir a zona
            sin señal.
          </p>
          <button
            type="button"
            disabled={syncingOffline}
            onClick={handleToggleOffline}
            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-pine-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-pine-700 disabled:opacity-60"
          >
            {syncingOffline ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CloudDownload className="h-3.5 w-3.5" />
            )}
            {campOfflineMode
              ? "Desactivar Modo Offline"
              : "Activar Modo Offline"}
          </button>
        </div>

        {/* Volver a SAMI (oculto para SOLO_CAMPAMENTO) */}
        {showReturnToSami && (
          <a
            href={SAMI_WEB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] transition hover:border-pine-500/60 hover:bg-[var(--surface-subtle)]"
          >
            <span className="flex items-center gap-2">
              <Tent className="h-4 w-4 text-pine-600 dark:text-pine-400" strokeWidth={1.75} />
              <span>Volver a SAMI</span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
          </a>
        )}

        {/* User footer */}
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                useAppStore.getState().openSettingsSubView("cuenta");
              }}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition hover:bg-surface-subtle dark:hover:bg-surface-darkSubtle"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-8 w-8 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-pine-600 text-[11px] font-bold text-white">
                  {initials}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[var(--text)]">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {roleLabel}
                </p>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-center text-[10px] text-[var(--text-muted)]">
            {APP_DISPLAY_VERSION}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        {/* Mobile Header */}
        <header className="ios-header-safe flex flex-col justify-end border-b border-[var(--border)] px-3 md:hidden">
          <div className="flex h-[52px] w-full items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <BrandLogo variant="compact" className="h-6 w-6 shrink-0" />
              <button
                type="button"
                onClick={() => setCampSwitcherOpen(true)}
                aria-label="Cambiar campamento"
                className="flex min-h-[44px] min-w-0 items-center gap-1.5 text-left"
              >
                <span className="truncate text-[14px] font-semibold text-[var(--text)]">
                  {activeCampamento
                    ? activeCampamento.nombre
                    : showArchivedEvents
                      ? "Archivados"
                      : "Seleccionar campamento"}
                </span>
                <ChevronDown
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                />
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {!isOnline && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                  <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Offline</span>
                </span>
              )}
              {pendingSyncCount > 0 && isOnline && onSyncNow && (
                <button
                  type="button"
                  onClick={() => void onSyncNow()}
                  aria-label="Sincronizar cambios pendientes"
                  className="inline-flex h-9 items-center gap-1 rounded-lg bg-amber-500/15 px-2 text-[11px] font-semibold tabular-nums text-amber-800 dark:text-amber-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{pendingSyncCount}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(true)}
                aria-label="Buscar participantes o módulos"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--text-muted)] transition active:bg-black/[0.04]"
              >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </header>

        {/* Desktop Header — tuned with min-w-0 & shrink so nothing clips between 1280px and 1920px */}
        <header className="pt-safe sticky top-0 z-20 hidden items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-4 pb-3 backdrop-blur-md lg:px-6 md:flex">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 xl:gap-2">
            <select
              aria-label="Seleccionar campamento activo"
              value={activeCampamento?.id ?? ""}
              onChange={(e) => setActiveCampamentoId(e.target.value || null)}
              className="h-9 min-w-[140px] max-w-[210px] shrink truncate rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] focus:border-pine-500 focus:outline-none xl:max-w-xs xl:px-3 xl:text-sm"
            >
              {selectorCampamentos.length === 0 ? (
                <option value="">
                  {showArchivedEvents
                    ? "Sin archivados"
                    : "Sin campamentos activos"}
                </option>
              ) : (
                selectorCampamentos.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.nombre} ({extractCampYear(ev)})
                  </option>
                ))
              )}
            </select>

            {archivedCampamentos.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next = !showArchivedEvents;
                  setShowArchivedEvents(next);
                  const list = next ? archivedCampamentos : activeCampamentos;
                  if (list.length > 0) setActiveCampamentoId(list[0]!.id);
                }}
                title={
                  showArchivedEvents
                    ? "Volver a campamentos activos"
                    : "Ver campamentos archivados"
                }
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border px-2 text-[11px] font-bold tabular-nums transition xl:px-2.5",
                  showArchivedEvents
                    ? "border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>
                  {showArchivedEvents
                    ? "Archivados"
                    : `Archivo (${archivedCampamentos.length})`}
                </span>
              </button>
            )}

            {canCreateCamp && (
              <button
                type="button"
                onClick={() => setCreateEventOpen(true)}
                title="Crear nuevo campamento"
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-pine-600 px-2.5 text-xs font-semibold text-white transition hover:bg-pine-700 xl:px-3"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>
                  Nuevo<span className="hidden xl:inline"> Campa</span>
                </span>
              </button>
            )}

            {canManageTeam && (
              <button
                type="button"
                onClick={() => setActiveSection("team")}
                title="Gestionar equipo y colaboradores del campamento"
                className={cn(
                  "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold transition xl:px-3",
                  activeSection === "team"
                    ? "border-pine-600 bg-pine-600 text-white"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-pine-500/60"
                )}
              >
                <Users
                  className={cn(
                    "h-3.5 w-3.5",
                    activeSection === "team"
                      ? "text-white"
                      : "text-pine-600 dark:text-pine-400"
                  )}
                  strokeWidth={1.75}
                />
                <span className="hidden lg:inline">Equipo</span>
              </button>
            )}

            <span
              title={isOnline ? "Conectado" : "Sin conexión"}
              className={cn(
                "hidden shrink-0 items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-semibold lg:inline-flex xl:px-2.5",
                isOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200"
              )}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <WifiOff className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              <span className="hidden xl:inline">{isOnline ? "Online" : "Offline"}</span>
            </span>

            {pendingSyncCount > 0 && isOnline && onSyncNow && !syncAuthBlocked && (
              <button
                type="button"
                disabled={syncingOffline}
                onClick={() => void onSyncNow()}
                className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2.5 text-[11px] font-bold tabular-nums text-amber-900 hover:bg-amber-200 disabled:opacity-60 dark:bg-amber-900/50 dark:text-amber-200"
              >
                <RefreshCw
                  className={cn("h-3 w-3", syncingOffline && "animate-spin")}
                  strokeWidth={1.75}
                />
                <span>Sincronizar ({pendingSyncCount})</span>
              </button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Buscar participantes o módulos"
              className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-pine-500/60 hover:text-[var(--text)] xl:gap-2 xl:px-3"
            >
              <Search className="h-4 w-4" strokeWidth={1.75} />
              <span className="hidden lg:inline">Buscar...</span>
              <kbd className="hidden rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-muted)] xl:inline-block">
                Ctrl K
              </kbd>
            </button>

            <ThemeSelectorMenu />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Cambiar modo claro/oscuro"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:text-[var(--text)]"
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Sun className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </header>

        {/* Main Container */}
        <main
          className={cn(
            "mx-auto w-full max-w-7xl flex-1 sm:px-6 md:py-5",
            mobilePagerMode
              ? "max-md:overflow-hidden max-md:p-0 max-md:pb-0 md:ios-main-bottom-space"
              : "ios-main-bottom-space px-4 py-3"
          )}
        >
          {(!isOnline || isOfflineSession) && (
            <div
              className={cn(
                "mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100",
                mobilePagerMode && "max-md:mx-4 max-md:mb-2 max-md:mt-2"
              )}
            >
              <div className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                <span>
                  <strong>
                    {isOfflineSession ? "Sesión sin conexión:" : "Sin conexión:"}
                  </strong>{" "}
                  mostrando datos guardados localmente
                  {pendingSyncCount > 0
                    ? ` (${pendingSyncCount} pendiente${pendingSyncCount === 1 ? "" : "s"} de sincronizar)`
                    : ""}
                  .
                </span>
              </div>
              {isOfflineSession && isOnline && (
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-xl bg-amber-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-amber-700"
                >
                  Iniciar sesión y sincronizar
                </button>
              )}
            </div>
          )}

          {pendingSyncCount > 0 && isOnline && (
            <div
              className={cn(
                "mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200",
                mobilePagerMode && "max-md:mx-4 max-md:mb-2"
              )}
            >
              <span className="tabular-nums">
                {syncAuthBlocked
                  ? `${pendingSyncCount} cambio${pendingSyncCount === 1 ? "" : "s"} pendiente${pendingSyncCount === 1 ? "" : "s"} — volvé a iniciar sesión para sincronizar.`
                  : `${pendingSyncCount} cambio${pendingSyncCount === 1 ? "" : "s"} pendiente${pendingSyncCount === 1 ? "" : "s"} por sincronizar`}
              </span>
              {onSyncNow && !syncAuthBlocked && (
                <button
                  type="button"
                  disabled={syncingOffline}
                  onClick={() => void onSyncNow()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-700 px-3 text-[11px] font-semibold text-white disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", syncingOffline && "animate-spin")}
                  />
                  <span>
                    {syncingOffline ? "Sincronizando..." : "Sincronizar ahora"}
                  </span>
                </button>
              )}
            </div>
          )}

          {isArchived && (
            <div
              className={cn(
                "mb-3 flex items-center gap-2 rounded-xl border border-stone-300 bg-stone-100 px-3.5 py-2.5 text-xs font-medium text-stone-700 dark:border-stone-700 dark:bg-stone-800/60 dark:text-stone-200",
                mobilePagerMode && "max-md:mx-4 max-md:mb-2"
              )}
            >
              <Archive className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Este campamento está <strong>Archivado</strong> (solo lectura).
                Las acciones de edición están deshabilitadas.
              </span>
            </div>
          )}

          <PullToRefresh
            onRefresh={onRefresh}
            disabled={mobileDrawerOpen || campSwitcherOpen || quickActionsOpen}
          >
            {children}
          </PullToRefresh>
        </main>
      </div>

      {/* Floating Layers */}
      <BottomTabBar
        visibleSections={visibleSections}
        activeSection={activeSection}
        onSelect={setActiveSection}
        onOpenQuickActions={() => setQuickActionsOpen(true)}
        onOpenDrawer={() => setMobileDrawerOpen(true)}
        campOfflineMode={campOfflineMode}
      />

      <UnifiedSideMenu
        activeCampamento={activeCampamento}
        visibleSections={visibleSections}
        isDragging={edgeDrawer.isDragging}
        dragProgress={edgeDrawer.dragProgress}
        pendingSyncCount={pendingSyncCount}
        syncingOffline={syncingOffline}
        campOfflineMode={campOfflineMode}
        onToggleOfflineMode={handleToggleOffline}
        onSyncNow={onSyncNow}
      />

      <FAB actions={fabActions} />

      <ActionBottomSheet
        open={quickActionsOpen}
        onClose={() => setQuickActionsOpen(false)}
        title="Acciones rápidas"
        actions={mobileQuickActions}
      />

      {/* Mobile Camp Switcher */}
      <BottomSheet
        open={campSwitcherOpen}
        onClose={() => setCampSwitcherOpen(false)}
        title="Campamentos"
        subtitle="Seleccioná el campamento activo, consultá el archivo o creá uno nuevo"
      >
        <div className="space-y-4">
          {activeCampamentos.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Activos
              </p>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {activeCampamentos.map((ev) => {
                  const selected = ev.id === activeCampamento?.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setShowArchivedEvents(false);
                        setActiveCampamentoId(ev.id);
                        setCampSwitcherOpen(false);
                      }}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.03]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[var(--text)]">
                          {ev.nombre}
                        </p>
                        <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                          {extractCampYear(ev)}
                          {ev.lugar ? ` · ${ev.lugar}` : ""}
                        </p>
                      </div>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-pine-600 dark:text-pine-400"
                          strokeWidth={2}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {archivedCampamentos.length > 0 && (
            <div>
              <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                Archivo ({archivedCampamentos.length})
              </p>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                {archivedCampamentos.map((ev) => {
                  const selected = ev.id === activeCampamento?.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => {
                        setShowArchivedEvents(true);
                        setActiveCampamentoId(ev.id);
                        setCampSwitcherOpen(false);
                      }}
                      className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.03]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[var(--text)]">
                          {ev.nombre}
                        </p>
                        <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                          {extractCampYear(ev)} · Archivado
                        </p>
                      </div>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-pine-600 dark:text-pine-400"
                          strokeWidth={2}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {canCreateCamp && (
            <button
              type="button"
              onClick={() => {
                setCampSwitcherOpen(false);
                setCreateEventOpen(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-pine-600 px-4 text-[13px] font-semibold text-white transition hover:bg-pine-700"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Nuevo Campamento
            </button>
          )}
        </div>
      </BottomSheet>

      <GlobalSearchModal
        activeCampamentoId={activeCampamento?.id ?? null}
        visibleSections={visibleSections}
      />
    </div>
  );
}
