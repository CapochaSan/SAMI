import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppSplashScreen } from "@/components/AppSplashScreen";
import { SaacMobileEdgeGlow } from "@/components/SaacMobileEdgeGlow";
import { AppShell } from "@/components/layout/AppShell";
import { CreateCampamentoSheet } from "@/components/modals/CreateCampamentoSheet";
import { SnackbarHost } from "@/components/ui/SnackbarHost";
import { TopProgressBar } from "@/components/ui/TopProgressBar";
import { useCampamentosQuery } from "@/hooks/useCampamentosQueries";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { getBrandTheme } from "@/lib/themes";
import { CampamentoSettingsPage } from "@/pages/CampamentoSettingsPage";
import { CampersPage } from "@/pages/CampersPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { ExternalInvitePage } from "@/pages/ExternalInvitePage";
import { FinancePage } from "@/pages/FinancePage";
import { GroupsRoomsPage } from "@/pages/GroupsRoomsPage";
import { HealthKitchenPage } from "@/pages/HealthKitchenPage";
import { LoginPage } from "@/pages/LoginPage";
import { MapaPredioPage } from "@/features/mapa/MapaPredioPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SchedulePage } from "@/pages/SchedulePage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TeamPage } from "@/pages/TeamPage";
import { TransportPage } from "@/pages/TransportPage";
import { authService } from "@/services/auth.service";
import { useAppStore } from "@/store/useAppStore";
import { OFFLINE_SESSION_TOKEN, useAuthStore } from "@/store/useAuthStore";

function isSsoCallbackPath(pathname: string): boolean {
  return pathname === "/auth/sso" || pathname === "/auth/sso/";
}

function readInviteTokenFromPath(): string | null {
  const m = window.location.pathname.match(/^\/invitacion\/([^/]+)\/?$/);
  return m ? decodeURIComponent(m[1]!) : null;
}

export function App() {
  const { accessToken, user } = useAuthStore();
  const {
    theme,
    brandTheme,
    activeSection,
    activeCampamentoId,
    setActiveCampamentoId,
    setIsOnline
  } = useAppStore();
  const queryClient = useQueryClient();

  const [inviteToken, setInviteToken] = useState<string | null>(() =>
    readInviteTokenFromPath()
  );
  const [ssoStatus, setSsoStatus] = useState<"idle" | "loading" | "error">(
    () => (isSsoCallbackPath(window.location.pathname) ? "loading" : "idle")
  );
  const [ssoError, setSsoError] = useState<string | null>(null);

  const {
    pendingCount,
    syncing,
    authBlocked,
    campOfflineMode,
    syncNow,
    toggleCampOfflineMode,
    enqueuePaseLista
  } = useOfflineSync();

  // Sync theme, dark class, color-scheme, theme-color & iOS status bar style
  useEffect(() => {
    const meta = getBrandTheme(brandTheme);
    const isDark = meta.isDark || theme === "dark";
    const root = document.documentElement;
    root.setAttribute("data-theme", meta.id);
    root.style.colorScheme = isDark ? "dark" : "light";
    if (isDark) root.classList.add("dark");
    else root.classList.remove("dark");

    const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute("content", meta.themeColor);
    const statusMeta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-status-bar-style"]'
    );
    if (statusMeta) {
      statusMeta.setAttribute("content", "black-translucent");
    }
  }, [brandTheme, theme]);

  // Handle /auth/sso?ticket=... from SAMI via POST /api/v1/auth/sso-exchange
  useEffect(() => {
    if (!isSsoCallbackPath(window.location.pathname)) {
      setSsoStatus((prev) => (prev === "loading" ? "idle" : prev));
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const ticket = params.get("ticket")?.trim() ?? "";
    if (!ticket) {
      setSsoStatus("error");
      setSsoError("No se encontró el ticket de acceso compartido desde SAMI.");
      return;
    }

    let active = true;
    setSsoStatus("loading");
    setSsoError(null);
    authService
      .exchangeSsoTicket(ticket)
      .then((res) => {
        // Nunca descartar la sesión ni la limpieza de URL al desmontarse el primer montaje de StrictMode
        if (useAuthStore.getState().accessToken !== res.accessToken) {
          useAuthStore
            .getState()
            .setSession(res.accessToken, res.refreshToken, res.usuario);
        }
        if (isSsoCallbackPath(window.location.pathname)) {
          window.history.replaceState(null, "", "/");
        }
        if (!active) return;
        setSsoStatus("idle");
      })
      .catch((err) => {
        if (!active) return;
        setSsoStatus("error");
        setSsoError(
          err instanceof Error
            ? err.message
            : "El enlace de acceso expiró o ya fue utilizado."
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // Refresh /auth/me on boot to keep estadoVinculacion & campamentosAsignados fresh
  useEffect(() => {
    if (!accessToken || accessToken === OFFLINE_SESSION_TOKEN) return;
    authService
      .me()
      .then((fresh) => useAuthStore.getState().updateUser(fresh))
      .catch(() => undefined);
  }, [accessToken]);

  // Silent presence heartbeat (every 45s while visible & online)
  useEffect(() => {
    if (!accessToken || accessToken === OFFLINE_SESSION_TOKEN) return;
    let lastSent = 0;

    const send = (force = false) => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastSent < 20_000) return;
      lastSent = now;
      void authService.sendHeartbeat().catch(() => undefined);
    };

    send(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") send(true);
    }, 45_000);
    const onVis = () => {
      if (document.visibilityState === "visible") send(false);
    };
    const onOnline = () => send(false);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("online", onOnline);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("online", onOnline);
    };
  }, [accessToken]);

  // Sincronización limpia con la ruta /mapa (sin interferir con /auth/sso ni /invitacion/:token)
  useEffect(() => {
    if (inviteToken || ssoStatus !== "idle") return;
    if (window.location.pathname === "/mapa" || window.location.pathname === "/mapa/") {
      if (useAppStore.getState().activeSection !== "mapa") {
        useAppStore.getState().setActiveSection("mapa");
      }
    }
  }, [inviteToken, ssoStatus]);

  useEffect(() => {
    if (inviteToken || ssoStatus !== "idle" || isSsoCallbackPath(window.location.pathname)) {
      return;
    }
    if (activeSection === "mapa" && window.location.pathname !== "/mapa") {
      window.history.replaceState(null, "", "/mapa");
    } else if (activeSection !== "mapa" && window.location.pathname === "/mapa") {
      window.history.replaceState(null, "", "/");
    }
  }, [activeSection, inviteToken, ssoStatus]);

  // Track online/offline
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [setIsOnline]);

  const isAuthenticated = Boolean(accessToken && user);
  const { data: campamentos = [], isFetched } = useCampamentosQuery(
    isAuthenticated && !inviteToken
  );

  // Auto-select first available campamento
  useEffect(() => {
    if (!isFetched || campamentos.length === 0) return;
    const exists = campamentos.some((c) => c.id === activeCampamentoId);
    if (!exists) {
      const preferred =
        campamentos.find((c) => c.estado !== "ARCHIVADO") ?? campamentos[0]!;
      setActiveCampamentoId(preferred.id);
    }
  }, [activeCampamentoId, campamentos, isFetched, setActiveCampamentoId]);

  const activeCampamento =
    campamentos.find((c) => c.id === activeCampamentoId) ?? null;

  const [bootSplash, setBootSplash] = useState(true);
  const startRef = useRef(Date.now());
  useEffect(() => {
    if (!bootSplash || ssoStatus === "loading") return;
    const wait = Math.max(0, 420 - (Date.now() - startRef.current));
    const timer = window.setTimeout(() => setBootSplash(false), wait);
    return () => window.clearTimeout(timer);
  }, [bootSplash, ssoStatus]);

  const handleRefresh = useCallback(async () => {
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const activeBrandTheme = getBrandTheme(brandTheme);
  const edgeGlowActive =
    !inviteToken &&
    ssoStatus !== "error" &&
    (ssoStatus === "loading" || bootSplash);

  const renderContent = () => {
    // Public route: /invitacion/:token (works before login)
    if (inviteToken) {
      return (
        <>
          <ExternalInvitePage
            token={inviteToken}
            onAccepted={() => {
              window.history.replaceState(null, "", "/");
              setInviteToken(null);
              void queryClient.invalidateQueries({ queryKey: ["campamentos"] });
            }}
          />
          <SnackbarHost />
        </>
      );
    }

    if (ssoStatus === "loading") {
      return (
        <AppSplashScreen
          visible
          appCode="SAAC"
          subtitle="Ingresando desde SAMI..."
          logoSrc={activeBrandTheme.logoSrc}
          primaryColor={activeBrandTheme.swatches[1]}
          accentColor={activeBrandTheme.swatches[2]}
        />
      );
    }

    if (ssoStatus === "error") {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-center text-[var(--text)]">
          <div className="max-w-md space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7">
            <h1 className="text-[20px] font-bold">No se pudo completar el acceso SSO</h1>
            <p className="text-[14px] text-[var(--text-muted)]">{ssoError}</p>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState(null, "", "/");
                setSsoStatus("idle");
              }}
              className="min-h-[44px] w-full rounded-xl bg-[var(--primary)] px-4 text-[14px] font-semibold text-white"
            >
              Ir al inicio de sesión
            </button>
          </div>
        </div>
      );
    }

    if (!isAuthenticated) {
      return (
        <>
          <TopProgressBar />
          <LoginPage />
          <SnackbarHost />
          <AppSplashScreen
            visible={bootSplash}
            appCode="SAAC"
            subtitle="Campamentos"
            logoSrc={activeBrandTheme.logoSrc}
            primaryColor={activeBrandTheme.swatches[1]}
            accentColor={activeBrandTheme.swatches[2]}
          />
        </>
      );
    }

    const renderPage = () => {
      if (activeSection === "settings") {
        return <SettingsPage activeCampamento={activeCampamento} />;
      }
      if (!activeCampamento) {
        return <DashboardPage activeCampamento={null} />;
      }
      switch (activeSection) {
        case "campers":
          return <CampersPage activeCampamento={activeCampamento} />;
        case "finance":
          return <FinancePage activeCampamento={activeCampamento} />;
        case "health":
          return <HealthKitchenPage activeCampamento={activeCampamento} />;
        case "subgroups":
          return <GroupsRoomsPage activeCampamento={activeCampamento} />;
        case "mapa":
          return <MapaPredioPage activeCampamento={activeCampamento} />;
        case "transport":
          return (
            <TransportPage
              activeCampamento={activeCampamento}
              enqueuePaseLista={enqueuePaseLista}
              pendingSyncCount={pendingCount}
              syncingOffline={syncing}
              onSyncNow={syncNow}
            />
          );
        case "schedule":
          return <SchedulePage activeCampamento={activeCampamento} />;
        case "reports":
          return <ReportsPage activeCampamento={activeCampamento} />;
        case "team":
          return <TeamPage activeCampamento={activeCampamento} />;
        case "camp_settings":
          return <CampamentoSettingsPage activeCampamento={activeCampamento} />;
        default:
          return <DashboardPage activeCampamento={activeCampamento} />;
      }
    };

    return (
      <>
        <TopProgressBar />
        <AppShell
          campamentos={campamentos}
          activeCampamento={activeCampamento}
          onRefresh={handleRefresh}
          pendingSyncCount={pendingCount}
          syncingOffline={syncing}
          syncAuthBlocked={authBlocked}
          campOfflineMode={campOfflineMode}
          onToggleOfflineMode={toggleCampOfflineMode}
          onSyncNow={syncNow}
        >
          {renderPage()}
        </AppShell>
        <CreateCampamentoSheet />
        <SnackbarHost />
        <AppSplashScreen
          visible={bootSplash}
          appCode="SAAC"
          subtitle="Campamentos"
          logoSrc={activeBrandTheme.logoSrc}
          primaryColor={activeBrandTheme.swatches[1]}
          accentColor={activeBrandTheme.swatches[2]}
        />
      </>
    );
  };

  return (
    <>
      {renderContent()}
      <SaacMobileEdgeGlow active={edgeGlowActive} />
    </>
  );
}
export default App;
