import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ECOSISTEMA_BASE_VERSION } from "@sami/contracts";
import {
  Check,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
  Wifi,
  WifiOff
} from "lucide-react";
import {
  IosGroupedList,
  IosSettingsRow,
  IosSettingsSubView
} from "@/components/mobile/IosSettingsPrimitives";
import { Card } from "@/components/ui/Card";
import { formatDateAR } from "@/lib/format";
import {
  campamentoOfflineStore,
  offlineDb
} from "@/lib/offline/campamento-offline-store";
import { shouldShowReturnToSami } from "@/lib/permissions";
import { BRAND_THEMES, getBrandTheme } from "@/lib/themes";
import { APP_CODENAME, APP_DISPLAY_VERSION, APP_VERSION } from "@/lib/version";
import { accountService } from "@/services/account.service";
import { useAppStore, type SettingsSubViewId } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_EQUIPO_LABELS,
  type CampamentoListItem
} from "@/types/campamentos";

const SAMI_WEB_URL =
  import.meta.env.VITE_SAMI_WEB_URL || "https://sami-rdv.vercel.app";

interface CacheStats {
  campamentos: number;
  inscripciones: number;
  grupos: number;
  vehiculos: number;
  actividades: number;
  colaPendiente: number;
}

const SUBVIEW_META: Record<
  SettingsSubViewId,
  { title: string; subtitle: string }
> = {
  cuenta: {
    title: "Mi Cuenta",
    subtitle: "Perfil, contraseña y sesión"
  },
  apariencia: {
    title: "Apariencia y Tema",
    subtitle: "Identidad visual y paleta"
  },
  offline: {
    title: "Modo Campamento (Offline)",
    subtitle: "Caché local y sincronización"
  },
  sistema: {
    title: "Información del Sistema",
    subtitle: "Versión y estado del ecosistema"
  }
};

function getInitials(label?: string | null): string {
  const clean = (label ?? "").trim();
  if (!clean) return "US";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function SettingsPage({
  activeCampamento = null
}: {
  activeCampamento?: CampamentoListItem | null;
}) {
  const user = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const logout = useAuthStore((s) => s.logout);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();
  const {
    brandTheme,
    setBrandTheme,
    settingsSubView,
    openSettingsSubView,
    isOnline,
    campOfflineMode,
    lastSyncedAt
  } = useAppStore();

  const currentTheme = getBrandTheme(brandTheme);
  const listScrollRef = useRef<number>(0);

  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Profile form state
  const [nombre, setNombre] = useState(user?.nombre ?? "");
  const [apellido, setApellido] = useState(user?.apellido ?? "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  // Password form state
  const [passwordActual, setPasswordActual] = useState("");
  const [nuevaPassword, setNuevaPassword] = useState("");
  const [confirmarPassword, setConfirmarPassword] = useState("");
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setNombre(user?.nombre ?? "");
    setApellido(user?.apellido ?? "");
    setAvatarUrl(user?.avatarUrl ?? "");
  }, [user?.apellido, user?.avatarUrl, user?.nombre]);

  const activeDesktopView: SettingsSubViewId = settingsSubView ?? "cuenta";

  const loadCacheStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [
        campamentos,
        inscripciones,
        grupos,
        vehiculos,
        actividades,
        colaPendiente
      ] = await Promise.all([
        offlineDb.campamentos.count(),
        offlineDb.inscripciones.count(),
        offlineDb.grupos.count(),
        offlineDb.vehiculos.count(),
        offlineDb.cronogramaActividades.count(),
        offlineDb.paseListaQueue.count()
      ]);
      setCacheStats({
        campamentos,
        inscripciones,
        grupos,
        vehiculos,
        actividades,
        colaPendiente
      });
    } catch {
      setCacheStats(null);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (activeDesktopView === "offline" || activeDesktopView === "sistema") {
      void loadCacheStats();
    }
  }, [activeDesktopView, loadCacheStats]);

  const handleOpenSubView = (id: SettingsSubViewId) => {
    if (typeof window !== "undefined") {
      listScrollRef.current = window.scrollY;
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    openSettingsSubView(id);
  };

  const handleBackToList = () => {
    openSettingsSubView(null);
    if (typeof window !== "undefined") {
      requestAnimationFrame(() => {
        window.scrollTo({ top: listScrollRef.current, behavior: "auto" });
      });
    }
  };

  const handleClearCache = async () => {
    if (
      !window.confirm(
        "¿Limpiar la caché offline local? Si tenés cambios de pase de lista sin sincronizar, se perderán."
      )
    ) {
      return;
    }
    setClearing(true);
    try {
      await campamentoOfflineStore.purgeAll();
      await queryClient.invalidateQueries();
      await loadCacheStats();
      showSnackbar({
        message: "Caché offline local limpiada correctamente.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo limpiar la caché.",
        tone: "error"
      });
    } finally {
      setClearing(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const payload: {
        nombre?: string;
        apellido?: string;
        avatarUrl?: string | null;
      } = {};
      if (nombre.trim()) payload.nombre = nombre.trim();
      if (apellido.trim()) payload.apellido = apellido.trim();
      payload.avatarUrl = avatarUrl.trim() || null;

      const updated = await accountService.actualizarMiPerfil(payload);
      updateUser(updated);
      showSnackbar({
        message: "Tu perfil se actualizó correctamente.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo actualizar tu perfil.",
        tone: "error"
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (nuevaPassword.length < 8) {
      showSnackbar({
        message: "La nueva contraseña debe tener al menos 8 caracteres.",
        tone: "warning"
      });
      return;
    }
    if (nuevaPassword !== confirmarPassword) {
      showSnackbar({
        message: "Las contraseñas nuevas no coinciden.",
        tone: "warning"
      });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await accountService.cambiarPassword({
        passwordActual,
        nuevaPassword,
        confirmarPassword
      });
      setPasswordActual("");
      setNuevaPassword("");
      setConfirmarPassword("");
      showSnackbar({
        message: res.mensaje || "Tu contraseña se actualizó correctamente.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la contraseña.",
        tone: "error"
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    try {
      await campamentoOfflineStore.purgeAll();
    } catch {
      // Continuar cierre de sesión incluso si IndexedDB no está disponible.
    }
    queryClient.clear();
    logout();
  };

  const showReturnToSami = shouldShowReturnToSami(user);
  const displayName =
    user?.nombreCompleto?.trim() ||
    [user?.nombre, user?.apellido].filter(Boolean).join(" ").trim() ||
    user?.email ||
    "Usuario";
  const isGoogleAuth = user?.proveedorAuth === "GOOGLE";
  const activeCampRoleLabel = activeCampamento?.rolCampamento
    ? ROL_EQUIPO_LABELS[activeCampamento.rolCampamento] ??
      activeCampamento.rolCampamento
    : null;

  const totalCached = cacheStats
    ? cacheStats.campamentos +
      cacheStats.inscripciones +
      cacheStats.grupos +
      cacheStats.vehiculos +
      cacheStats.actividades
    : 0;

  const renderSubViewContent = (view: SettingsSubViewId) => {
    if (view === "apariencia") {
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {BRAND_THEMES.map((t) => {
              const active = brandTheme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBrandTheme(t.id)}
                  className={`rounded-2xl border p-3.5 text-left transition sm:p-4 ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <img
                      src={t.logoSrc}
                      alt={t.name}
                      className="h-10 w-10 rounded-full border border-[var(--border)] object-cover sm:h-11 sm:w-11"
                    />
                    {active && <Check className="h-5 w-5 text-[var(--primary)]" />}
                  </div>
                  <p className="mt-2.5 text-[14px] font-bold text-[var(--text)] sm:text-[15px]">
                    {t.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[12px] text-[var(--text-muted)]">
                    {t.description}
                  </p>
                  <div className="mt-3 flex gap-1.5">
                    {t.swatches.map((hex) => (
                      <span
                        key={hex}
                        className="h-4 w-4 rounded-full border border-black/10 sm:h-5 sm:w-5"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    if (view === "cuenta") {
      return (
        <div className="space-y-4">
          {/* Tarjeta principal de perfil */}
          <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="flex flex-wrap items-center gap-4">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={displayName}
                  className="h-16 w-16 shrink-0 rounded-full border border-[var(--border)] object-cover"
                />
              ) : (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[18px] font-extrabold text-white">
                  {getInitials(displayName)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[18px] font-extrabold text-[var(--text)]">
                  {displayName}
                </h2>
                <p className="truncate text-[13px] text-[var(--text-muted)]">
                  {user?.email}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeCampRoleLabel && (
                    <span className="inline-flex items-center rounded-full border border-[var(--primary)]/30 bg-[var(--primary-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--primary)]">
                      {activeCampamento?.nombre}: {activeCampRoleLabel}
                    </span>
                  )}
                  {user?.rol && (
                    <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                      {user.rol}
                    </span>
                  )}
                  {user?.esSuperAdmin && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                      <ShieldCheck className="h-3 w-3" />
                      Super Admin
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-[var(--border)] pt-4 text-[13px] sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <p className="text-[12px] font-semibold text-[var(--text-muted)]">
                  Tema activo
                </p>
                <p className="mt-1 font-bold text-[var(--text)]">
                  {currentTheme.name}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3.5">
                <p className="text-[12px] font-semibold text-[var(--text-muted)]">
                  Modo Campamento Offline
                </p>
                <p className="mt-1 font-bold text-[var(--text)]">
                  {campOfflineMode ? "Activado" : "Desactivado"}
                </p>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {/* Datos de perfil */}
            <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-[var(--primary)]" />
                <div>
                  <h3 className="text-[15px] font-bold text-[var(--text)]">
                    Datos de perfil
                  </h3>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Actualizá tu nombre visible y foto de perfil.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                      Nombre
                    </label>
                    <input
                      type="text"
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      placeholder="Tu nombre"
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)] md:text-[14px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                      Apellido
                    </label>
                    <input
                      type="text"
                      value={apellido}
                      onChange={(e) => setApellido(e.target.value)}
                      placeholder="Tu apellido"
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)] md:text-[14px]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                    URL de foto de perfil (opcional)
                  </label>
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)] md:text-[14px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[14px] font-semibold text-white disabled:opacity-60 sm:w-auto"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingProfile ? "Guardando..." : "Guardar perfil"}</span>
                </button>
              </form>
            </Card>

            {/* Seguridad y contraseña */}
            <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                <div>
                  <h3 className="text-[15px] font-bold text-[var(--text)]">
                    Contraseña y seguridad
                  </h3>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Mantené tu cuenta protegida con una clave segura.
                  </p>
                </div>
              </div>

              {isGoogleAuth ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 text-[13px] text-[var(--text-muted)]">
                  <p className="font-semibold text-[var(--text)]">
                    Cuenta vinculada con Google
                  </p>
                  <p className="mt-1">
                    Iniciás sesión con tu cuenta de Google. Para cambiar tu
                    contraseña o seguridad de acceso, hacelo directamente desde
                    tu configuración de Google.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                      Contraseña actual
                    </label>
                    <div className="relative">
                      <input
                        type={showCurrentPwd ? "text" : "password"}
                        required
                        value={passwordActual}
                        onChange={(e) => setPasswordActual(e.target.value)}
                        autoComplete="current-password"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3 pr-11 text-[16px] text-[var(--text)] md:text-[14px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPwd((v) => !v)}
                        aria-label="Mostrar u ocultar contraseña actual"
                        className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
                      >
                        {showCurrentPwd ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                        Nueva contraseña
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPwd ? "text" : "password"}
                          required
                          minLength={8}
                          value={nuevaPassword}
                          onChange={(e) => setNuevaPassword(e.target.value)}
                          autoComplete="new-password"
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3 pr-11 text-[16px] text-[var(--text)] md:text-[14px]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPwd((v) => !v)}
                          aria-label="Mostrar u ocultar nueva contraseña"
                          className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
                        >
                          {showNewPwd ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                        Confirmar nueva
                      </label>
                      <input
                        type={showNewPwd ? "text" : "password"}
                        required
                        minLength={8}
                        value={confirmarPassword}
                        onChange={(e) => setConfirmarPassword(e.target.value)}
                        autoComplete="new-password"
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)] md:text-[14px]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-4 text-[14px] font-semibold text-[var(--primary)] disabled:opacity-60 sm:w-auto"
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>
                      {savingPassword
                        ? "Actualizando..."
                        : "Actualizar contraseña"}
                    </span>
                  </button>
                </form>
              )}
            </Card>
          </div>

          <Card className="flex flex-wrap items-center justify-between gap-3 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
            <div className="text-[13px] text-[var(--text-muted)]">
              {showReturnToSami ? (
                <span>
                  Tu cuenta está activa en el ecosistema de la iglesia.
                </span>
              ) : (
                <span>Cuenta habilitada para Campamentos (SAAC).</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {showReturnToSami && (
                <a
                  href={SAMI_WEB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-[14px] font-semibold text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Abrir SAMI</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-[var(--bg)] px-4 text-[14px] font-semibold text-red-600 dark:border-red-900/60 dark:text-red-400"
              >
                <LogOut className="h-4 w-4" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </Card>
        </div>
      );
    }

    if (view === "offline") {
      return (
        <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[var(--primary)]" />
              <h2 className="text-[15px] font-bold text-[var(--text)]">
                Almacenamiento Offline (IndexedDB)
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${
                isOnline
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              }`}
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>{isOnline ? "En línea" : "Sin conexión"}</span>
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {[
              { label: "Campamentos", val: cacheStats?.campamentos ?? 0 },
              { label: "Inscripciones", val: cacheStats?.inscripciones ?? 0 },
              { label: "Grupos", val: cacheStats?.grupos ?? 0 },
              { label: "Vehículos", val: cacheStats?.vehiculos ?? 0 },
              { label: "Cronograma", val: cacheStats?.actividades ?? 0 },
              { label: "Cola pase lista", val: cacheStats?.colaPendiente ?? 0 }
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
              >
                <p className="text-[11px] text-[var(--text-muted)]">
                  {item.label}
                </p>
                <p className="mt-0.5 text-[18px] font-extrabold tabular-nums">
                  {loadingStats ? "…" : item.val}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
            <span className="tabular-nums">
              Total en caché local: <strong>{totalCached}</strong>{" "}
              {lastSyncedAt
                ? `· Última sincronización: ${formatDateAR(lastSyncedAt)}`
                : ""}
            </span>
            <button
              type="button"
              onClick={() => void loadCacheStats()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-semibold text-[var(--text)]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingStats ? "animate-spin" : ""}`}
              />
              <span>Actualizar</span>
            </button>
          </div>

          <div className="border-t border-[var(--border)] pt-3">
            <button
              type="button"
              disabled={clearing}
              onClick={() => void handleClearCache()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-red-200 bg-[var(--bg)] px-4 text-[13px] font-semibold text-red-600 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
              <span>
                {clearing
                  ? "Limpiando caché..."
                  : "Limpiar caché offline local"}
              </span>
            </button>
          </div>
        </Card>
      );
    }

    // view === "sistema"
    return (
      <div className="space-y-4">
        <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 text-[var(--primary)]" />
            <div>
              <h2 className="text-[15px] font-bold text-[var(--text)]">
                Información del Sistema
              </h2>
              <p className="text-[12px] text-[var(--text-muted)]">
                Versión unificada del ecosistema Iglesia Río de Vida · Río II
              </p>
            </div>
          </div>

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13.5px]">
              <span className="text-[var(--text-muted)]">Aplicación</span>
              <span className="font-semibold text-[var(--text)]">
                {APP_DISPLAY_VERSION}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13.5px]">
              <span className="text-[var(--text-muted)]">Versión actual</span>
              <span className="font-semibold tabular-nums text-[var(--text)]">
                v{APP_VERSION} · {APP_CODENAME}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13.5px]">
              <span className="text-[var(--text-muted)]">Base del ecosistema</span>
              <span className="font-semibold tabular-nums text-[var(--text)]">
                v{ECOSISTEMA_BASE_VERSION}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13.5px]">
              <span className="text-[var(--text-muted)]">Estado de red</span>
              <span className="font-semibold text-[var(--text)]">
                {isOnline ? "En línea" : "Sin conexión"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13.5px]">
              <span className="text-[var(--text-muted)]">Modo Campamento</span>
              <span className="font-semibold text-[var(--text)]">
                {campOfflineMode ? "Activado" : "Desactivado"}
              </span>
            </div>
          </div>
        </Card>

        <footer className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-center text-[13px] text-[var(--text-muted)]">
          <p className="font-semibold text-[var(--text)]">
            {APP_DISPLAY_VERSION} · Iglesia Cristiana Evangélica Río de Vida · Río II
          </p>
        </footer>
      </div>
    );
  };

  const renderGroupedNavigation = (selectedView?: SettingsSubViewId) => (
    <div className="space-y-5">
      {/* Cabecera de perfil compacta en mobile */}
      <button
        type="button"
        onClick={() => handleOpenSubView("cuenta")}
        className="flex min-h-[68px] w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left transition active:bg-black/[0.03] md:hidden"
      >
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={displayName}
            className="h-12 w-12 shrink-0 rounded-full border border-[var(--border)] object-cover"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[var(--primary)] text-[15px] font-bold text-white">
            {getInitials(displayName)}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold text-[var(--text)]">
            {displayName}
          </p>
          <p className="truncate text-[13px] text-[var(--text-muted)]">
            {user?.email}
          </p>
        </div>
      </button>

      <IosGroupedList header="Cuenta y Preferencias">
        <IosSettingsRow
          icon={<UserRound className="h-4 w-4" strokeWidth={1.75} />}
          iconBgClassName="bg-[var(--primary-soft)] text-[var(--primary)]"
          title="Mi Cuenta"
          value={displayName}
          selected={selectedView === "cuenta"}
          onClick={() => handleOpenSubView("cuenta")}
        />
        <IosSettingsRow
          icon={<Palette className="h-4 w-4" strokeWidth={1.75} />}
          iconBgClassName="bg-amber-500/15 text-amber-700 dark:text-amber-300"
          title="Apariencia y Tema"
          value={currentTheme.name}
          selected={selectedView === "apariencia"}
          isLast
          onClick={() => handleOpenSubView("apariencia")}
        />
      </IosGroupedList>

      <IosGroupedList
        header="Operación y Sistema"
        footer={`${APP_DISPLAY_VERSION} · Base v${ECOSISTEMA_BASE_VERSION}`}
      >
        <IosSettingsRow
          icon={<Database className="h-4 w-4" strokeWidth={1.75} />}
          iconBgClassName="bg-sky-500/15 text-sky-700 dark:text-sky-300"
          title="Modo Campamento (Offline)"
          badge={campOfflineMode ? "Activo" : undefined}
          value={isOnline ? "En línea" : "Sin red"}
          selected={selectedView === "offline"}
          onClick={() => handleOpenSubView("offline")}
        />
        <IosSettingsRow
          icon={<Info className="h-4 w-4" strokeWidth={1.75} />}
          iconBgClassName="bg-stone-500/15 text-stone-700 dark:text-stone-300"
          title="Información del Sistema"
          value={`v${APP_VERSION}`}
          selected={selectedView === "sistema"}
          isLast
          onClick={() => handleOpenSubView("sistema")}
        />
      </IosGroupedList>

      {showReturnToSami && (
        <IosGroupedList header="Ecosistema" className="md:hidden">
          <a
            href={SAMI_WEB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[52px] items-center gap-3 px-3.5 py-2.5 text-[15px] font-medium text-[var(--text)] active:bg-black/[0.03]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="flex-1 truncate">Volver a SAMI</span>
          </a>
        </IosGroupedList>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="hidden md:block">
        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
          Configuración
        </h1>
        <p className="text-[13px] text-[var(--text-muted)]">
          Gestioná tu cuenta, apariencia y operación offline de SAAC.
        </p>
      </div>

      {/* MOBILE (< md): iOS Settings grouped list -> SubView */}
      <div className="md:hidden">
        {settingsSubView ? (
          <IosSettingsSubView
            title={SUBVIEW_META[settingsSubView].title}
            subtitle={SUBVIEW_META[settingsSubView].subtitle}
            onBack={handleBackToList}
          >
            {renderSubViewContent(settingsSubView)}
          </IosSettingsSubView>
        ) : (
          <div className="space-y-4">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
              Configuración
            </h1>
            {renderGroupedNavigation(undefined)}
          </div>
        )}
      </div>

      {/* DESKTOP (>= md): Master-Detail 2 columnas */}
      <div className="hidden md:grid md:grid-cols-[290px_minmax(0,1fr)] md:items-start md:gap-6">
        <div className="sticky top-[76px]">
          {renderGroupedNavigation(activeDesktopView)}
        </div>
        <div className="min-w-0 space-y-4">
          <div className="border-b border-[var(--border)] pb-3">
            <h2 className="text-[18px] font-bold text-[var(--text)]">
              {SUBVIEW_META[activeDesktopView].title}
            </h2>
            <p className="text-[13px] text-[var(--text-muted)]">
              {SUBVIEW_META[activeDesktopView].subtitle}
            </p>
          </div>
          {renderSubViewContent(activeDesktopView)}
        </div>
      </div>
    </div>
  );
}
