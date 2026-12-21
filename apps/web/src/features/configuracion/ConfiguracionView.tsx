"use client";

import {
  Bell,
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronDown,
  Image as ImageIcon,
  Laptop,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Palette,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2
} from "lucide-react";
import { ChangeEvent, ReactNode, useEffect, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { RolSistema } from "../../shared/contracts";
import { SincronizarIcsModal } from "../agenda/SincronizarIcsModal";
import { usePwa } from "../../shared/pwa/PwaProvider";
import {
  BRAND_LOGO_OPTIONS,
  CUSTOM_BASE_PRESETS,
  SAMI_THEMES,
  useTheme
} from "../../shared/theme/ThemeProvider";
import { AvatarCropModal } from "../../shared/ui/AvatarCropModal";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { useAuth } from "../auth/AuthContext";
import { useDemoMode } from "../demo/DemoModeContext";
import { WidgetsInicioGallery } from "./WidgetsInicioGallery";

const COLORES_PERSONALIZADOS_SUGERIDOS = [
  { hex: "#005A70", label: "Petróleo" },
  { hex: "#147A7D", label: "Turquesa" },
  { hex: "#1F624E", label: "Bosque" },
  { hex: "#B45309", label: "Ámbar" },
  { hex: "#6D28D9", label: "Violeta" },
  { hex: "#9F1239", label: "Borgoña" },
  { hex: "#1D4ED8", label: "Azul Real" },
  { hex: "#334155", label: "Pizarra" }
];

function etiquetaRol(rol: RolSistema): string {
  switch (rol) {
    case RolSistema.ADMIN_PASTOR:
      return "Pastor / Administrador";
    case RolSistema.ADMIN_SISTEMA:
      return "Administrador de Sistema";
    case RolSistema.PASTOR_ANCIANO:
      return "Pastor / Anciano";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor de Recepción";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}

interface AccordionSectionProps {
  id: string;
  icon: ReactNode;
  title: string;
  summary: string;
  badge?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

function ConfigAccordionSection({
  id,
  icon,
  title,
  summary,
  badge,
  open,
  onToggle,
  children
}: AccordionSectionProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`cfg-panel-${id}`}
        onClick={onToggle}
        className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition active:bg-[#F5F3EE] [@media(hover:hover)]:hover:bg-[#FAF8F4] dark:active:bg-[#242725] [@media(hover:hover)]:dark:hover:bg-[#222524] sm:px-5 sm:py-4"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#005A70] dark:bg-[#242725] dark:text-[#67C6D4]"
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                {title}
              </h2>
              {badge ? (
                <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                  {badge}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 truncate text-[13.5px] text-[#6E6B63] dark:text-[#9E9B93]">
              {summary}
            </p>
          </div>
        </div>

        <ChevronDown
          aria-hidden="true"
          className={`h-5 w-5 shrink-0 text-[#78746C] transition-transform duration-200 dark:text-[#9E9B93] ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          id={`cfg-panel-${id}`}
          className="border-t border-[#EFECE6] px-4 py-4 dark:border-[#2B2E2C] sm:px-5 sm:py-5"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

type SeccionConfigId =
  | "apariencia"
  | "inicio"
  | "logos"
  | "pwa"
  | "notificaciones"
  | "cuenta";

export function ConfiguracionView() {
  const { usuario, logout } = useAuth();
  const { isDemoMode, abrirModalInvitacion, abrirModalNuevaIglesia } =
    useDemoMode();
  const {
    theme,
    setTheme,
    customTheme,
    setCustomTheme,
    loginLogoId,
    sidebarLogoId,
    setLoginLogoId,
    setSidebarLogoId,
    nieveNavidad,
    setNieveNavidad
  } = useTheme();
  const { isInstalled } = usePwa();

  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;

  // Patrón iOS Settings: todas las secciones arrancan cerradas en móvil o con vista resumida clara
  const [abiertas, setAbiertas] = useState<Record<SeccionConfigId, boolean>>({
    apariencia: false,
    inicio: false,
    logos: false,
    pwa: false,
    notificaciones: false,
    cuenta: false
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "inicio") {
      setAbiertas((prev) => ({ ...prev, inicio: true }));
    }
  }, []);
  const [pushActivo, setPushActivo] = useState(false);
  const [pushCargando, setPushCargando] = useState(false);
  const [pushMensaje, setPushMensaje] = useState<string | null>(null);
  const [pushError, setPushError] = useState<string | null>(null);
  const [prefsNotif, setPrefsNotif] = useState<{
    recordatoriosAsistencia: boolean;
    tareasAsignadas: boolean;
    reunionesGenerales: boolean;
    reunionesMinisterio: boolean;
    anticipacionMinutos: 15 | 30 | 60 | 1440;
  }>({
    recordatoriosAsistencia: true,
    tareasAsignadas: true,
    reunionesGenerales: true,
    reunionesMinisterio: true,
    anticipacionMinutos: 30
  });
  const [guardandoPrefsNotif, setGuardandoPrefsNotif] = useState(false);
  const [prefsNotifMensaje, setPrefsNotifMensaje] = useState<string | null>(
    null
  );
  const [modalIcsAbierto, setModalIcsAbierto] = useState(false);

  useEffect(() => {
    void samiWebApi
      .obtenerPreferenciasNotificaciones()
      .then((p) => setPrefsNotif(p))
      .catch(() => undefined);
  }, []);

  async function manejarActualizarPrefNotif(
    parcial: Partial<typeof prefsNotif>
  ) {
    const siguiente = { ...prefsNotif, ...parcial };
    setPrefsNotif(siguiente);
    setGuardandoPrefsNotif(true);
    setPrefsNotifMensaje(null);
    setPushError(null);
    try {
      const guardado =
        await samiWebApi.actualizarPreferenciasNotificaciones(parcial);
      setPrefsNotif(guardado);
      setPrefsNotifMensaje("Preferencias de avisos guardadas.");
    } catch {
      setPushError("No pudimos guardar tus preferencias de notificaciones.");
    } finally {
      setGuardandoPrefsNotif(false);
    }
  }

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return;
    }
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (sub) setPushActivo(true);
      })
      .catch(() => undefined);
  }, []);

  async function manejarTogglePush(activar: boolean) {
    setPushError(null);
    setPushMensaje(null);
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      setPushError("Este navegador no soporta notificaciones Web Push.");
      return;
    }

    setPushCargando(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (!activar) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await samiWebApi.desuscribirPush(sub.endpoint).catch(() => undefined);
          await sub.unsubscribe();
        }
        setPushActivo(false);
        setPushMensaje("Notificaciones desactivadas en este dispositivo.");
        return;
      }

      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") {
        setPushError(
          "No se otorgó permiso de notificaciones en el navegador."
        );
        return;
      }

      const keyRes = await samiWebApi.obtenerPushPublicKey();
      if (!keyRes.habilitado || !keyRes.publicKey) {
        setPushError(
          "El servidor aún no tiene configuradas las llaves VAPID de notificaciones."
        );
        return;
      }

      const applicationServerKey = urlBase64ToUint8Array(keyRes.publicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey.buffer as ArrayBuffer
      });
      const json = sub.toJSON();
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("No se pudieron leer las claves de suscripción.");
      }

      await samiWebApi.suscribirPush({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth
        },
        userAgent: navigator.userAgent
      });
      setPushActivo(true);
      setPushMensaje("Notificaciones activadas en este dispositivo.");
    } catch (err) {
      setPushError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "No pudimos actualizar la suscripción de notificaciones."
      );
    } finally {
      setPushCargando(false);
    }
  }
  const [mismoLogoGlobal, setMismoLogoGlobal] = useState(
    () => sidebarLogoId === loginLogoId
  );
  const [destinoLogoAdmin, setDestinoLogoAdmin] = useState<"sidebar" | "login">(
    "sidebar"
  );
  const [verGuiasPwa, setVerGuiasPwa] = useState(false);

  function toggleSeccion(id: SeccionConfigId) {
    setAbiertas((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const temaActivoObj =
    SAMI_THEMES.find((t) => t.id === theme) ?? SAMI_THEMES[0]!;
  const logoSidebarNombre =
    BRAND_LOGO_OPTIONS.find((l) => l.id === sidebarLogoId)?.nombre ??
    "Predeterminado";
  const logoLoginNombre =
    BRAND_LOGO_OPTIONS.find((l) => l.id === loginLogoId)?.nombre ??
    "Predeterminado";

  const logoSeleccionadoActual =
    esAdmin && !mismoLogoGlobal && destinoLogoAdmin === "login"
      ? loginLogoId
      : sidebarLogoId;

  function manejarElegirLogo(id: typeof sidebarLogoId) {
    if (!esAdmin) {
      setSidebarLogoId(id);
      return;
    }
    if (mismoLogoGlobal) {
      setSidebarLogoId(id);
      setLoginLogoId(id);
      return;
    }
    if (destinoLogoAdmin === "login") {
      setLoginLogoId(id);
    } else {
      setSidebarLogoId(id);
    }
  }
  const appVersion = process.env.NEXT_PUBLIC_APP_VERSION ?? "1.6.0";
  const appCodename = process.env.NEXT_PUBLIC_APP_CODENAME ?? "Atalaya";

  return (
    <div className="space-y-5">
      <header>
        <h1 className="hidden text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:block">
          Configuración
        </h1>
        <p className="text-[14.5px] text-[#6E6B63] dark:text-[#9E9B93]">
          Tocá cada sección para personalizar apariencia, logos, instalación y
          tu cuenta.
        </p>
      </header>

      <div className="space-y-3">
        {/* 1. Apariencia y Tema */}
        <ConfigAccordionSection
          id="apariencia"
          icon={<Palette className="h-5 w-5" />}
          title="Apariencia y Tema"
          badge={temaActivoObj.nombre}
          summary={`Tema activo: ${temaActivoObj.nombre} · Guardado solo en tu perfil`}
          open={abiertas.apariencia}
          onToggle={() => toggleSeccion("apariencia")}
        >
          <p className="mb-3.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Esta configuración se aplica únicamente a tu sesión y no altera el
            aspecto de otros usuarios.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {SAMI_THEMES.map((item) => {
              const activo = theme === item.id;
              const presetCustom = CUSTOM_BASE_PRESETS.find(
                (p) => p.id === customTheme.basePreset
              );
              const customBgActivo =
                customTheme.customBg &&
                /^#[0-9A-Fa-f]{6}$/.test(customTheme.customBg)
                  ? customTheme.customBg
                  : null;
              const previewBg =
                item.id === "personalizado"
                  ? (customBgActivo ?? presetCustom?.bg ?? item.preview.bg)
                  : item.preview.bg;
              const previewAccent =
                item.id === "personalizado"
                  ? customTheme.accent
                  : item.preview.accent;
              const previewCard =
                item.id === "personalizado" &&
                (customBgActivo
                  ? false
                  : customTheme.basePreset === "oscuro")
                  ? "#1C1E1D"
                  : item.preview.card;
              const previewBorder =
                item.id === "personalizado"
                  ? (presetCustom?.border ?? item.preview.border)
                  : item.preview.border;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={(e) => setTheme(item.id, e)}
                  aria-pressed={activo}
                  className={`flex min-w-0 flex-col rounded-2xl border p-3.5 text-left transition ${
                    activo
                      ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#242725] dark:ring-[#67C6D4]"
                      : "border-[#E6E3DC] bg-white [@media(hover:hover)]:hover:border-[#005A70]/60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="mb-3 rounded-xl border p-2.5"
                    style={{
                      backgroundColor: previewBg,
                      borderColor: previewBorder
                    }}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: previewAccent }}
                        />
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: item.preview.secondary }}
                        />
                        {item.id === "navidad" ? (
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: "#DC2626" }}
                          />
                        ) : null}
                      </div>
                      <span
                        className="h-2 w-10 rounded-full opacity-40"
                        style={{ backgroundColor: item.preview.text }}
                      />
                    </div>
                    <div
                      className="rounded-lg border p-2"
                      style={{
                        backgroundColor: previewCard,
                        borderColor: previewBorder
                      }}
                    >
                      <div
                        className="h-2 w-20 rounded"
                        style={{ backgroundColor: previewAccent }}
                      />
                      <div
                        className="mt-1.5 h-1.5 w-14 rounded opacity-35"
                        style={{ backgroundColor: item.preview.text }}
                      />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.id === "navidad" ? (
                        <Sparkles
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#C89223]"
                        />
                      ) : item.id === "personalizado" ? (
                        <Sliders
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        />
                      ) : item.esOscuro ? (
                        <Moon
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        />
                      ) : item.id === "clasico" ? (
                        <Sun
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        />
                      ) : (
                        <Palette
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        />
                      )}
                      <span>{item.nombre}</span>
                    </p>
                    {activo ? (
                      <span className="shrink-0 rounded-full bg-[#005A70] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                        Activo
                      </span>
                    ) : null}
                  </div>

                  <p className="mt-1 text-[11.5px] font-semibold text-[#78746C] dark:text-[#9E9B93]">
                    {item.inspiracion}
                  </p>
                  <p className="mt-1 text-[12.5px] leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
                    {item.descripcion}
                  </p>
                </button>
              );
            })}
          </div>

          {theme === "navidad" ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E0D5] bg-[#FAF7F2] px-4 py-3 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Nieve sutil
                </p>
                <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Copos livianos en segundo plano (desactivado automáticamente si preferís movimiento reducido).
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={nieveNavidad}
                onClick={() => setNieveNavidad(!nieveNavidad)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition ${
                  nieveNavidad
                    ? "bg-[#165B43]"
                    : "bg-[#D6D3CB] dark:bg-[#3A3D3B]"
                }`}
              >
                <span className="sr-only">Activar o desactivar nieve sutil</span>
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                    nieveNavidad ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          ) : null}

          {theme === "personalizado" ? (
            <div className="mt-4 space-y-4 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  1. Color de acento principal
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {COLORES_PERSONALIZADOS_SUGERIDOS.map((c) => {
                    const sel =
                      customTheme.accent.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={(e) =>
                          setCustomTheme({ ...customTheme, accent: c.hex }, e)
                        }
                        className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                          sel
                            ? "border-[#1C1B18] bg-white text-[#1C1B18] dark:border-white dark:bg-[#1C1E1D] dark:text-white"
                            : "border-[#E6E3DC] bg-white/80 text-[#57534E] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
                    <input
                      type="color"
                      value={customTheme.accent}
                      onChange={(e) =>
                        setCustomTheme({
                          ...customTheme,
                          accent: e.target.value
                        })
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="tabular-nums">
                      {customTheme.accent.toUpperCase()}
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  2. Superficie base de fondo
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {CUSTOM_BASE_PRESETS.map((preset) => {
                    const sel =
                      !customTheme.customBg &&
                      customTheme.basePreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={(e) =>
                          setCustomTheme(
                            {
                              ...customTheme,
                              basePreset: preset.id,
                              customBg: null
                            },
                            e
                          )
                        }
                        className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                          sel
                            ? "border-[#005A70] bg-white text-[#1C1B18] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#1C1E1D] dark:text-white"
                            : "border-[#E6E3DC] bg-white/80 text-[#57534E] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.bg }}
                        />
                        <span>{preset.nombre}</span>
                      </button>
                    );
                  })}
                  <label
                    className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                      customTheme.customBg
                        ? "border-[#005A70] bg-white text-[#1C1B18] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#1C1E1D] dark:text-white"
                        : "border-[#E6E3DC] bg-white text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    }`}
                  >
                    <input
                      type="color"
                      aria-label="Color de fondo libre"
                      value={
                        customTheme.customBg ??
                        CUSTOM_BASE_PRESETS.find(
                          (p) => p.id === customTheme.basePreset
                        )?.bg ??
                        "#F7F5F0"
                      }
                      onChange={(e) =>
                        setCustomTheme({
                          ...customTheme,
                          customBg: e.target.value
                        })
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="tabular-nums">
                      {(
                        customTheme.customBg ??
                        CUSTOM_BASE_PRESETS.find(
                          (p) => p.id === customTheme.basePreset
                        )?.bg ??
                        "#F7F5F0"
                      ).toUpperCase()}
                    </span>
                  </label>
                </div>
              </div>
            </div>
          ) : null}
        </ConfigAccordionSection>

        {/* 1B. Personalizar Inicio (Galería de Widgets) */}
        {usuario ? (
          <ConfigAccordionSection
            id="inicio"
            icon={<LayoutGrid className="h-5 w-5" />}
            title="Personalizar Inicio"
            summary="Galería visual de tarjetas, orden, modo compacto y ministerios fijados"
            open={abiertas.inicio}
            onToggle={() => toggleSeccion("inicio")}
          >
            <WidgetsInicioGallery />
          </ConfigAccordionSection>
        ) : null}

        {/* 2. Identidad Visual y Logos (Unificado en 1 sola grilla compacta de 3 columnas) */}
        <ConfigAccordionSection
          id="logos"
          icon={<ImageIcon className="h-5 w-5" />}
          title="Identidad Visual y Logos"
          badge={esAdmin ? "Admin" : undefined}
          summary={
            esAdmin
              ? sidebarLogoId === loginLogoId
                ? `Logo activo: ${logoSidebarNombre} (barra y login)`
                : `Barra: ${logoSidebarNombre} · Login: ${logoLoginNombre}`
              : `Logo en barra lateral: ${logoSidebarNombre}`
          }
          open={abiertas.logos}
          onToggle={() => toggleSeccion("logos")}
        >
          <div className="space-y-4">
            {esAdmin ? (
              <div className="space-y-3">
                <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
                  <span className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Aplicar mismo logo en barra lateral y login
                  </span>
                  <input
                    type="checkbox"
                    checked={mismoLogoGlobal}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setMismoLogoGlobal(checked);
                      if (checked) {
                        setLoginLogoId(sidebarLogoId);
                      }
                    }}
                    className="h-5 w-5 shrink-0 accent-[#005A70]"
                  />
                </label>

                {!mismoLogoGlobal ? (
                  <div
                    role="tablist"
                    aria-label="Ubicación del logo a configurar"
                    className="grid grid-cols-2 gap-1 rounded-xl border border-[#E6E3DC] bg-[#EFECE6] p-1 dark:border-[#2B2E2C] dark:bg-[#242725]"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={destinoLogoAdmin === "sidebar"}
                      onClick={() => setDestinoLogoAdmin("sidebar")}
                      className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition ${
                        destinoLogoAdmin === "sidebar"
                          ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                          : "text-[#6E6B63] dark:text-[#9E9B93]"
                      }`}
                    >
                      Barra lateral
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={destinoLogoAdmin === "login"}
                      onClick={() => setDestinoLogoAdmin("login")}
                      className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition ${
                        destinoLogoAdmin === "login"
                          ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                          : "text-[#6E6B63] dark:text-[#9E9B93]"
                      }`}
                    >
                      Pantalla de Login
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Elegí la versión oficial del logo de Iglesia Río de Vida para tu
                barra de navegación.
              </p>
            )}

            {/* Única grilla compacta de 3 columnas */}
            <div className="grid grid-cols-3 gap-2.5">
              {BRAND_LOGO_OPTIONS.map((opt) => {
                const activo = logoSeleccionadoActual === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => manejarElegirLogo(opt.id)}
                    aria-pressed={activo}
                    className={`flex min-h-[104px] flex-col items-center justify-center rounded-xl border p-2.5 text-center transition ${
                      activo
                        ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#242725] dark:ring-[#67C6D4]"
                        : "border-[#E6E3DC] bg-white [@media(hover:hover)]:hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    <div
                      className={`mb-2 flex h-11 w-11 items-center justify-center overflow-hidden ${
                        opt.estilo === "isotipo_blanco"
                          ? "rounded-xl bg-[#005A70] p-1.5"
                          : opt.estilo === "circular"
                            ? "rounded-full"
                            : "w-16 rounded-xl border border-[#E6E3DC] bg-white p-1"
                      }`}
                    >
                      <img
                        src={opt.src}
                        alt={`Logo oficial: ${opt.nombre}`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <span className="line-clamp-2 text-[11.5px] font-semibold leading-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                      {opt.nombre}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </ConfigAccordionSection>

        {/* 3. Instalar aplicación (PWA) */}
        <ConfigAccordionSection
          id="pwa"
          icon={<Smartphone className="h-5 w-5" />}
          title="Instalar aplicación (PWA)"
          badge={isInstalled ? "Instalada" : undefined}
          summary={
            isInstalled
              ? "SAMI ya está instalada en este dispositivo"
              : "Usá SAMI como app independiente en celular o PC"
          }
          open={abiertas.pwa}
          onToggle={() => toggleSeccion("pwa")}
        >
          <div className="space-y-4">
            {isInstalled ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-[15px] font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                <CheckCircle2
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0"
                />
                <span>
                  SAMI ya se está ejecutando como aplicación instalada en este
                  dispositivo.
                </span>
              </div>
            ) : (
              <InstallPwaBanner />
            )}

            <div>
              <button
                type="button"
                aria-expanded={verGuiasPwa}
                onClick={() => setVerGuiasPwa((v) => !v)}
                className="inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <span>
                  {isInstalled
                    ? "Ver instrucciones para otros dispositivos"
                    : "Ver guía paso a paso (Android, iPhone y PC)"}
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-[#6E6B63] transition-transform ${
                    verGuiasPwa ? "rotate-180" : ""
                  }`}
                />
              </button>

              {verGuiasPwa ? (
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                    <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      <Smartphone
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                      />
                      <span>Android (Chrome)</span>
                    </p>
                    <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      <li>
                        Tocá <strong>Instalar aplicación</strong> si aparece
                        arriba.
                      </li>
                      <li>
                        Si no, abrí el menú <strong>⋮</strong> arriba a la
                        derecha.
                      </li>
                      <li>
                        Elegí <strong>“Instalar aplicación”</strong> o{" "}
                        <strong>“Agregar a pantalla principal”</strong>.
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                    <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      <Smartphone
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                      />
                      <span>iPhone / iPad (Safari)</span>
                    </p>
                    <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      <li>
                        Abrí SAMI desde <strong>Safari</strong>.
                      </li>
                      <li>
                        Tocá el botón <strong>Compartir</strong>.
                      </li>
                      <li>
                        Seleccioná <strong>“Agregar a inicio”</strong> y
                        confirmá.
                      </li>
                    </ol>
                  </div>

                  <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                    <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      <Laptop
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                      />
                      <span>PC (Windows / macOS)</span>
                    </p>
                    <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      <li>
                        En Chrome o Edge, tocá el ícono{" "}
                        <strong>Instalar</strong> en la barra de direcciones.
                      </li>
                      <li>
                        Confirmá en <strong>“Instalar SAMI”</strong>.
                      </li>
                    </ol>
                  </div>
                </div>
              ) : null}
            </div>

            <p className="flex items-start gap-2 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              <Lock
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
              />
              <span>
                Por privacidad, las notas confidenciales nunca se almacenan en
                caché sin conexión ni en el almacenamiento local del navegador.
              </span>
            </p>
          </div>
        </ConfigAccordionSection>

        {/* 3B. Notificaciones y Calendario */}
        <ConfigAccordionSection
          id="notificaciones"
          icon={<Bell className="h-5 w-5" />}
          title="Notificaciones y Calendario"
          badge={pushActivo ? "Push activo" : undefined}
          summary="Avisos en este dispositivo y sincronización .ics con tu calendario"
          open={abiertas.notificaciones}
          onToggle={() => toggleSeccion("notificaciones")}
        >
          <div className="space-y-4">
            {pushError ? (
              <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
                {pushError}
              </p>
            ) : null}
            {pushMensaje ? (
              <p className="rounded-xl bg-[#E6F2F4] p-3 text-sm font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                {pushMensaje}
              </p>
            ) : null}

            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div>
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Activar notificaciones en este dispositivo
                </p>
                <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Recibí avisos operativos de tareas y agenda (nunca contenido confidencial RN-06).
                </p>
              </div>
              <input
                type="checkbox"
                disabled={pushCargando}
                checked={pushActivo}
                onChange={(e) => void manejarTogglePush(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-[#005A70]"
              />
            </label>

            {/* Preferencias de avisos */}
            <div className="space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Preferencias de avisos
                </p>
                {guardandoPrefsNotif ? (
                  <span className="text-xs font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                    Guardando...
                  </span>
                ) : prefsNotifMensaje ? (
                  <span className="text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                    {prefsNotifMensaje}
                  </span>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      key: "recordatoriosAsistencia",
                      label: "Recordatorios de asistencia"
                    },
                    { key: "tareasAsignadas", label: "Tareas asignadas" },
                    { key: "reunionesGenerales", label: "Reuniones generales" },
                    {
                      key: "reunionesMinisterio",
                      label: "Reuniones de ministerio"
                    }
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex min-h-[44px] cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E6E3DC] bg-white px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  >
                    <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={prefsNotif[item.key]}
                      disabled={guardandoPrefsNotif}
                      onChange={(e) =>
                        void manejarActualizarPrefNotif({
                          [item.key]: e.target.checked
                        })
                      }
                      className="h-4 w-4 shrink-0 accent-[#005A70]"
                    />
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]">
                  Anticipación antes de reuniones
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { valor: 15, label: "15 min" },
                      { valor: 30, label: "30 min" },
                      { valor: 60, label: "1 hora" },
                      { valor: 1440, label: "1 día antes" }
                    ] as const
                  ).map((op) => {
                    const activo = prefsNotif.anticipacionMinutos === op.valor;
                    return (
                      <button
                        key={op.valor}
                        type="button"
                        disabled={guardandoPrefsNotif}
                        onClick={() =>
                          void manejarActualizarPrefNotif({
                            anticipacionMinutos: op.valor
                          })
                        }
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                          activo
                            ? "bg-[#005A70] text-white"
                            : "border border-[#E6E3DC] bg-white text-[#1C1B18] hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                        }`}
                      >
                        {op.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div>
                <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Calendario externo (Google / Apple / Outlook)
                </p>
                <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Suscribite con un enlace personal revocable a tus reuniones y horarios.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalIcsAbierto(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <CalendarDays className="h-4 w-4" aria-hidden="true" />
                <span>Sincronizar con mi calendario (.ics)</span>
              </button>
            </div>
          </div>
        </ConfigAccordionSection>

        {/* 4. Cuenta y Seguridad */}
        {usuario ? (
          <ConfigAccordionSection
            id="cuenta"
            icon={<ShieldCheck className="h-5 w-5" />}
            title="Cuenta y Seguridad"
            summary={`${usuario.email} · ${etiquetaRol(usuario.rol)}`}
            open={abiertas.cuenta}
            onToggle={() => toggleSeccion("cuenta")}
          >
            <div className="space-y-4">
              <AvatarPerfilCard />

              {isDemoMode ? (
                <div className="rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/70 p-4 dark:border-[#1E4B55] dark:bg-[#0F2A30]">
                  <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Modo Demostración activo
                  </p>
                  <p className="mt-0.5 text-xs text-[#57534E] dark:text-[#B8B4AC]">
                    Vinculá tu cuenta con una invitación, un código de taller o escaneando un QR para acceder a tu congregación real.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={abrirModalInvitacion}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
                    >
                      Tengo una invitación o código QR
                    </button>
                    <button
                      type="button"
                      onClick={abrirModalNuevaIglesia}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#005A70]/40 bg-white px-4 text-xs font-semibold text-[#005A70] transition hover:bg-[#F7F5F0] dark:border-[#67C6D4]/40 dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                    >
                      Registrar mi iglesia
                    </button>
                  </div>
                </div>
              ) : null}

              <SuperAdminAlertasCard />
              <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Correo electrónico activo
                </p>
                <p className="mt-1 break-all text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {usuario.email}
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                    {etiquetaRol(usuario.rol)}
                  </span>
                  {usuario.esAncianoOPastor ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                      <ShieldCheck
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                      />
                      <span>Consejería</span>
                    </span>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => logout()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-5 text-base font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#FCA5A5] dark:hover:bg-[#4A2525]"
              >
                <LogOut aria-hidden="true" className="h-4 w-4" />
                <span>Cerrar sesión en este dispositivo</span>
              </button>
            </div>
          </ConfigAccordionSection>
          
        ) : null}
      </div>
      <footer className="mt-8 border-t border-[#E6E3DC] pt-4 text-center text-[13px] text-[#78746C] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
        <p className="font-medium">
          SAMI v{appVersion} · &ldquo;{appCodename}&rdquo;
        </p>
        <p className="mt-0.5 text-[12px] opacity-85">
          Iglesia Cristiana Evangélica Río de Vida · Río II
        </p>
      </footer>

      <SincronizarIcsModal
        open={modalIcsAbierto}
        onClose={() => setModalIcsAbierto(false)}
      />
    </div>
    
  );
}

function AvatarPerfilCard() {
  const { usuario, actualizarAvatarLocal } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [archivoParaRecortar, setArchivoParaRecortar] = useState<File | null>(
    null
  );
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  if (!usuario) return null;

  function manejarSeleccionArchivo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Formato no permitido. Usá imágenes JPG, PNG o WebP.");
      setMensajeOk(null);
      return;
    }

    setError(null);
    setMensajeOk(null);
    setArchivoParaRecortar(file);
  }

  async function manejarConfirmarRecorte(webpBlob: Blob) {
    setProcesando(true);
    setError(null);
    setMensajeOk(null);
    try {
      if (webpBlob.size > 2 * 1024 * 1024) {
        setError("La imagen procesada supera el límite de 2 MB.");
        setArchivoParaRecortar(null);
        return;
      }
      const res = await samiWebApi.subirAvatarUsuario(webpBlob, "avatar.webp");
      actualizarAvatarLocal(res.avatarUrl);
      setArchivoParaRecortar(null);
      setMensajeOk("Tu foto de perfil se actualizó correctamente.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : "No pudimos subir tu foto de perfil."
      );
      setArchivoParaRecortar(null);
    } finally {
      setProcesando(false);
    }
  }

  async function manejarQuitarFoto() {
    setProcesando(true);
    setError(null);
    setMensajeOk(null);
    try {
      await samiWebApi.eliminarAvatarUsuario();
      actualizarAvatarLocal(null);
      setMensajeOk("Quitamos tu foto de perfil.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar tu foto de perfil."
      );
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          <UserAvatar usuario={usuario} size="xl" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Foto de perfil
            </p>
            <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Se optimiza automáticamente a 256×256 px en formato WebP.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={manejarSeleccionArchivo}
            className="hidden"
          />
          <button
            type="button"
            disabled={procesando}
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            {procesando ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{procesando ? "Procesando..." : "Cambiar foto"}</span>
          </button>

          {usuario.avatarUrl ? (
            <button
              type="button"
              disabled={procesando}
              onClick={() => void manejarQuitarFoto()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F3C6C6] bg-white px-3.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-60 dark:border-[#5C2B2B] dark:bg-[#1C1E1D] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quitar foto</span>
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-lg bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]">
          {error}
        </p>
      ) : null}
      {mensajeOk ? (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-[#E6F2F4] px-3 py-2 text-xs font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{mensajeOk}</span>
        </p>
      ) : null}

      <AvatarCropModal
        file={archivoParaRecortar}
        guardando={procesando}
        onCancel={() => {
          if (!procesando) setArchivoParaRecortar(null);
        }}
        onConfirm={manejarConfirmarRecorte}
      />
    </div>
  );
}

function SuperAdminAlertasCard() {
  const { usuario } = useAuth();
  const [prefs, setPrefs] = useState<{
    nuevoUsuarioEmail: boolean;
    nuevoUsuarioPush: boolean;
  } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (usuario?.rol !== RolSistema.ADMIN_SISTEMA) return;
    let activo = true;
    void samiWebApi
      .obtenerPreferenciasNotifAdmin()
      .then((res) => {
        if (activo) setPrefs(res);
      })
      .catch(() => {
        if (activo) {
          setPrefs({ nuevoUsuarioEmail: true, nuevoUsuarioPush: true });
        }
      });
    return () => {
      activo = false;
    };
  }, [usuario?.rol]);

  if (usuario?.rol !== RolSistema.ADMIN_SISTEMA) return null;

  async function alternar(campo: "nuevoUsuarioEmail" | "nuevoUsuarioPush") {
    if (!prefs || guardando) return;
    const next = { ...prefs, [campo]: !prefs[campo] };
    setPrefs(next);
    setGuardando(true);
    setError(null);
    try {
      const saved = await samiWebApi.guardarPreferenciasNotifAdmin(next);
      setPrefs(saved);
    } catch (err) {
      setPrefs(prefs);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar tus preferencias de alertas."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#B7DDE3] bg-[#F7F5F0]/80 p-4 dark:border-[#1E4B55] dark:bg-[#0F2A30]/50">
      <div className="flex items-start gap-2.5">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Alertas de Super Administrador
          </p>
          <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Configurá cómo querés recibir alertas exclusivas de plataforma.
          </p>
        </div>
      </div>

      {error ? (
        <p className="mt-2.5 rounded-lg bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}

      <div className="mt-3 space-y-2 rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Evento: Nuevo usuario registrado
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="text-xs text-[#57534E] dark:text-[#C8C4BC]">
            Recibir correo electrónico
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(prefs?.nuevoUsuarioEmail)}
            disabled={!prefs || guardando}
            onClick={() => void alternar("nuevoUsuarioEmail")}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition disabled:opacity-50 ${
              prefs?.nuevoUsuarioEmail
                ? "bg-[#005A70]"
                : "bg-[#D6D3CB] dark:bg-[#3A3D3B]"
            }`}
          >
            <span className="sr-only">Recibir correo cuando se registra un usuario</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                prefs?.nuevoUsuarioEmail ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-2 dark:border-[#2B2E2C]">
          <span className="text-xs text-[#57534E] dark:text-[#C8C4BC]">
            Recibir notificación push
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(prefs?.nuevoUsuarioPush)}
            disabled={!prefs || guardando}
            onClick={() => void alternar("nuevoUsuarioPush")}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition disabled:opacity-50 ${
              prefs?.nuevoUsuarioPush
                ? "bg-[#005A70]"
                : "bg-[#D6D3CB] dark:bg-[#3A3D3B]"
            }`}
          >
            <span className="sr-only">Recibir notificación push cuando se registra un usuario</span>
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                prefs?.nuevoUsuarioPush ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
