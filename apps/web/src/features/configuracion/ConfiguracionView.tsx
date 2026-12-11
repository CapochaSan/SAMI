"use client";

import {
  CheckCircle2,
  Laptop,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun
} from "lucide-react";
import { RolSistema } from "../../shared/contracts";
import { usePwa } from "../../shared/pwa/PwaProvider";
import { useTheme } from "../../shared/theme/ThemeProvider";
import { BentoCard } from "../../shared/ui/BentoCard";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { useAuth } from "../auth/AuthContext";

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
  const { theme, setTheme } = useTheme();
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Selector visual de apariencia */}
        <BentoCard
          className="lg:col-span-7"
          title="Apariencia y Descanso Visual"
          subtitle="Elegí el tema que resulte más cómodo para leer durante el día o la noche."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Opción Tema Claro Cálido */}
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
              className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                theme === "light"
                  ? "border-[#005A70] bg-[#F7F5F0] ring-1 ring-[#005A70] dark:border-[#33A1A6] dark:bg-[#242725] dark:ring-[#33A1A6]"
                  : "border-[#E6E3DC] bg-white hover:border-[#005A70]/60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              }`}
            >
              <div
                aria-hidden="true"
                className="mb-3.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#005A70]" />
                  <span className="h-2.5 w-20 rounded bg-[#1C1B18]/70" />
                </div>
                <div className="rounded-lg border border-[#E6E3DC] bg-white p-2.5">
                  <div className="h-2 w-24 rounded bg-[#005A70]" />
                  <div className="mt-1.5 h-2 w-16 rounded bg-[#6E6B63]/40" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <Sun aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Tema Claro Cálido</span>
                </p>
                {theme === "light" ? (
                  <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                    Activo
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Papel marfil cálido (#F7F5F0) y tarjetas blancas con bordes
                finos.
              </p>
            </button>

            {/* Opción Tema Oscuro Descansado */}
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`flex flex-col rounded-2xl border p-4 text-left transition ${
                theme === "dark"
                  ? "border-[#33A1A6] bg-[#141514] ring-1 ring-[#33A1A6]"
                  : "border-[#E6E3DC] bg-white hover:border-[#005A70]/60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              }`}
            >
              <div
                aria-hidden="true"
                className="mb-3.5 rounded-xl border border-[#2B2E2C] bg-[#141514] p-3"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#33A1A6]" />
                  <span className="h-2.5 w-20 rounded bg-[#F3F2EE]/75" />
                </div>
                <div className="rounded-lg border border-[#2B2E2C] bg-[#1C1E1D] p-2.5">
                  <div className="h-2 w-24 rounded bg-[#0E7490]" />
                  <div className="mt-1.5 h-2 w-16 rounded bg-[#F3F2EE]/35" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p
                  className={`inline-flex items-center gap-1.5 text-base font-semibold ${
                    theme === "dark"
                      ? "text-[#F3F2EE]"
                      : "text-[#1C1B18] dark:text-[#F3F2EE]"
                  }`}
                >
                  <Moon aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Tema Oscuro</span>
                </p>
                {theme === "dark" ? (
                  <span className="rounded-full bg-[#005A70] px-2.5 py-0.5 text-xs font-semibold text-white">
                    Activo
                  </span>
                ) : null}
              </div>
              <p
                className={`mt-1 text-sm ${
                  theme === "dark"
                    ? "text-[#9E9B93]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                Fondo carbón sereno (#141514) con alto contraste para uso
                nocturno.
              </p>
            </button>
          </div>
        </BentoCard>

        {/* Perfil y Rol Activo */}
        <BentoCard
          className="lg:col-span-5"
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

        {/* Instalación PWA */}
        <BentoCard
          className="lg:col-span-12"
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
