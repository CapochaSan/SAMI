"use client";

import {
  CheckCircle2,
  Image as ImageIcon,
  Laptop,
  Lock,
  LogOut,
  Moon,
  Palette,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Sun
} from "lucide-react";
import { RolSistema } from "../../shared/contracts";
import { usePwa } from "../../shared/pwa/PwaProvider";
import {
  BRAND_LOGO_OPTIONS,
  CUSTOM_BASE_PRESETS,
  SAMI_THEMES,
  useTheme
} from "../../shared/theme/ThemeProvider";
import { BentoCard } from "../../shared/ui/BentoCard";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { useAuth } from "../auth/AuthContext";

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
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor de Recepción";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}

export function ConfiguracionView() {
  const { usuario, logout } = useAuth();
  const {
    theme,
    setTheme,
    customTheme,
    setCustomTheme,
    loginLogoId,
    sidebarLogoId,
    setLoginLogoId,
    setSidebarLogoId
  } = useTheme();
  const { isInstalled } = usePwa();

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
          Configuración
        </h1>
        <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
          Personalizá la apariencia, instalá SAMI en tu dispositivo y revisá tu
          perfil activo.
        </p>
      </header>

      <div className="space-y-5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* Selector visual de apariencia (aislado por perfil de usuario) */}
          <BentoCard
            className="min-w-0 flex-1"
            title="Tu Apariencia y Tema Personal"
            subtitle="Esta configuración se guarda únicamente para tu perfil de usuario y no modifica el aspecto de otros usuarios."
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {SAMI_THEMES.map((item) => {
                const activo = theme === item.id;
                const previewBg =
                  item.id === "personalizado"
                    ? (CUSTOM_BASE_PRESETS.find(
                        (p) => p.id === customTheme.basePreset
                      )?.bg ?? item.preview.bg)
                    : item.preview.bg;
                const previewAccent =
                  item.id === "personalizado"
                    ? customTheme.accent
                    : item.preview.accent;
                const previewCard =
                  item.id === "personalizado" &&
                  customTheme.basePreset === "oscuro"
                    ? "#1C1E1D"
                    : item.preview.card;
                const previewBorder =
                  item.id === "personalizado"
                    ? (CUSTOM_BASE_PRESETS.find(
                        (p) => p.id === customTheme.basePreset
                      )?.border ?? item.preview.border)
                    : item.preview.border;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    aria-pressed={activo}
                    className={`flex min-w-0 flex-col rounded-2xl border p-3.5 text-left transition ${
                      activo
                        ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#242725] dark:ring-[#67C6D4]"
                        : "border-[#E6E3DC] bg-white hover:border-[#005A70]/60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    {/* Mini vista previa inmune al tema activo usando estilos inline */}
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

            {/* Editor del Tema Personalizable */}
            {theme === "personalizado" ? (
              <div className="mt-4 space-y-4 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                    1. Color de acento principal
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {COLORES_PERSONALIZADOS_SUGERIDOS.map((c) => {
                      const sel =
                        customTheme.accent.toLowerCase() ===
                        c.hex.toLowerCase();
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() =>
                            setCustomTheme({ ...customTheme, accent: c.hex })
                          }
                          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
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
                    <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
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
                  <div className="mt-2 flex flex-wrap gap-2">
                    {CUSTOM_BASE_PRESETS.map((preset) => {
                      const sel = customTheme.basePreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setCustomTheme({
                              ...customTheme,
                              basePreset: preset.id
                            })
                          }
                          className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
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
                  </div>
                </div>
              </div>
            ) : null}
          </BentoCard>

          {/* Perfil y Rol Activo */}
          <BentoCard
            className="w-full shrink-0 lg:w-[340px]"
            title="Tu Perfil y Rol"
            subtitle="Credenciales activas en Iglesia Río de Vida."
          >
          {usuario ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Correo electrónico
                </p>
                <p className="mt-1 break-all text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {usuario.email}
                </p>

                <div className="mt-3.5 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                    {etiquetaRol(usuario.rol)}
                  </span>
                  {usuario.esAncianoOPastor ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                      <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>Consejería (RN-06)</span>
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
          ) : null}
        </BentoCard>

        </div>

        {/* Selector de Logos Oficiales de Iglesia Río de Vida (Login y Sidebar, sin carga externa) */}
        <BentoCard
          className="w-full"
          icon={<ImageIcon className="h-4 w-4" />}
          title="Logos Institucionales de Iglesia Río de Vida"
          subtitle="Elegí qué versión oficial del logo mostrar en la barra lateral y en la pantalla de inicio de sesión."
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Logo de Barra Lateral */}
            <div>
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Logo en Barra Lateral de Navegación
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {BRAND_LOGO_OPTIONS.map((opt) => {
                  const activo = sidebarLogoId === opt.id;
                  return (
                    <button
                      key={`sb-${opt.id}`}
                      type="button"
                      onClick={() => setSidebarLogoId(opt.id)}
                      aria-pressed={activo}
                      className={`flex flex-col items-center rounded-xl border p-3 text-center transition ${
                        activo
                          ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#242725] dark:ring-[#67C6D4]"
                          : "border-[#E6E3DC] bg-white hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                      }`}
                    >
                      <div
                        className={`mb-2 flex h-12 w-12 items-center justify-center overflow-hidden ${
                          opt.estilo === "isotipo_blanco"
                            ? "rounded-xl bg-[#005A70] p-2"
                            : opt.estilo === "circular"
                              ? "rounded-full"
                              : "w-20 rounded-xl border border-[#E6E3DC] bg-white p-1.5"
                        }`}
                      >
                        <img
                          src={opt.src}
                          alt={`Vista previa logo de barra lateral: ${opt.nombre}`}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <span className="text-xs font-semibold leading-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                        {opt.nombre}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logo de Pantalla de Login (solo visible para ADMIN_PASTOR porque afecta a la pantalla de acceso) */}
            {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
              <div>
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Logo en Pantalla de Inicio de Sesión (Login · Solo Admin)
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {BRAND_LOGO_OPTIONS.map((opt) => {
                    const activo = loginLogoId === opt.id;
                    return (
                      <button
                        key={`lg-${opt.id}`}
                        type="button"
                        onClick={() => setLoginLogoId(opt.id)}
                        aria-pressed={activo}
                        className={`flex flex-col items-center rounded-xl border p-3 text-center transition ${
                          activo
                            ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#242725] dark:ring-[#67C6D4]"
                            : "border-[#E6E3DC] bg-white hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                        }`}
                      >
                        <div
                          className={`mb-2 flex h-12 w-12 items-center justify-center overflow-hidden ${
                            opt.estilo === "isotipo_blanco"
                              ? "rounded-xl bg-[#005A70] p-2"
                              : opt.estilo === "circular"
                                ? "rounded-full"
                                : "w-20 rounded-xl border border-[#E6E3DC] bg-white p-1.5"
                          }`}
                        >
                          <img
                            src={opt.src}
                            alt={`Vista previa logo de login: ${opt.nombre}`}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <span className="text-xs font-semibold leading-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                          {opt.nombre}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                Tu elección de logo de barra lateral y tema se guarda únicamente
                para tu sesión. El logo de la pantalla de Login lo define el
                Pastor/Administrador.
              </div>
            )}
          </div>
        </BentoCard>

        {/* Instalación PWA */}
        <BentoCard
          className="w-full"
          title="Instalar SAMI en tu dispositivo (Aplicación Web)"
          subtitle="Podés usar SAMI como una aplicación independiente en tu celular o computadora."
        >
          <div className="space-y-4">
            {isInstalled ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>
                  SAMI ya se está ejecutando como aplicación instalada en este
                  dispositivo.
                </span>
              </div>
            ) : (
              <InstallPwaBanner />
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Smartphone aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>En Android (Chrome)</span>
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  <li>
                    Tocá el botón <strong>Instalar aplicación</strong> si
                    aparece arriba.
                  </li>
                  <li>
                    Si no aparece, tocá el menú <strong>⋮</strong> arriba a la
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
                  <Smartphone aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>En iPhone / iPad (Safari)</span>
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  <li>
                    Abrí SAMI desde el navegador <strong>Safari</strong>.
                  </li>
                  <li>
                    Tocá el botón <strong>Compartir</strong> (cuadrado con
                    flecha hacia arriba).
                  </li>
                  <li>
                    Seleccioná <strong>“Agregar a inicio”</strong> y confirmá
                    tocando <strong>Agregar</strong>.
                  </li>
                </ol>
              </div>

              <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="inline-flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Laptop aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>En PC (Windows / macOS)</span>
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  <li>
                    En Chrome o Edge, buscá el ícono de{" "}
                    <strong>Instalar</strong> en la barra de direcciones.
                  </li>
                  <li>
                    Confirmá en <strong>“Instalar SAMI”</strong>.
                  </li>
                  <li>
                    Se creará un acceso directo en tu escritorio y menú de
                    inicio.
                  </li>
                </ol>
              </div>
            </div>

            <p className="flex items-center gap-2 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" />
              <span>
                Seguridad RN-06: Por privacidad pastoral, las notas
                confidenciales de Consejería nunca se almacenan en caché sin
                conexión ni en el almacenamiento local del navegador.
              </span>
            </p>
          </div>
        </BentoCard>
      </div>
    </div>
  );
}
