"use client";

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
    <div className="space-y-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
          Preferencias del portal
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
          Configuración
        </h1>
        <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
          Personalizá la apariencia, instalá SAMI en tu dispositivo y revisá tu
          perfil activo.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Selector visual de apariencia */}
        <BentoCard
          className="lg:col-span-7"
          accent="petrol"
          title="Apariencia y Descanso Visual"
          subtitle="Elegí el tema que resulte más cómodo para leer durante el día o la noche."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Opción Tema Claro Cálido */}
            <button
              type="button"
              onClick={() => setTheme("light")}
              aria-pressed={theme === "light"}
              className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                theme === "light"
                  ? "border-brand-petrol bg-[#F9F7F3] dark:border-brand-teal dark:bg-[#141615]"
                  : "border-[#E7E5E0] bg-white hover:border-brand-petrol/60 dark:border-[#2E3331] dark:bg-[#1E2120]"
              }`}
            >
              {/* Previsualización visual */}
              <div
                aria-hidden="true"
                className="mb-4 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-3"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#005A70]" />
                  <span className="h-2.5 w-20 rounded bg-[#18181B]/70" />
                </div>
                <div className="rounded-lg border border-[#E7E5E0] bg-white p-2.5">
                  <div className="h-2 w-24 rounded bg-[#005A70]" />
                  <div className="mt-1.5 h-2 w-16 rounded bg-[#57534E]/40" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  ☀ Tema Claro Cálido
                </p>
                {theme === "light" ? (
                  <span className="rounded-full bg-brand-petrol px-2.5 py-0.5 text-xs font-bold text-white">
                    Activo
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[#57534E] dark:text-stone-300">
                Fondo marfil suave (#F9F7F3) y tarjetas sólidas blancas para
                lectura descansada.
              </p>
            </button>

            {/* Opción Tema Oscuro Descansado */}
            <button
              type="button"
              onClick={() => setTheme("dark")}
              aria-pressed={theme === "dark"}
              className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                theme === "dark"
                  ? "border-brand-teal bg-[#141615]"
                  : "border-[#E7E5E0] bg-white hover:border-brand-petrol/60 dark:border-[#2E3331] dark:bg-[#1E2120]"
              }`}
            >
              {/* Previsualización visual */}
              <div
                aria-hidden="true"
                className="mb-4 rounded-xl border border-[#2E3331] bg-[#141615] p-3"
              >
                <div className="mb-2 flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-[#33A1A6]" />
                  <span className="h-2.5 w-20 rounded bg-[#F4F4F5]/75" />
                </div>
                <div className="rounded-lg border border-[#2E3331] bg-[#1E2120] p-2.5">
                  <div className="h-2 w-24 rounded bg-[#33A1A6]" />
                  <div className="mt-1.5 h-2 w-16 rounded bg-[#F4F4F5]/35" />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <p
                  className={`text-lg font-bold ${
                    theme === "dark"
                      ? "text-[#F4F4F5]"
                      : "text-[#18181B] dark:text-[#F4F4F5]"
                  }`}
                >
                  ☾ Tema Oscuro Descansado
                </p>
                {theme === "dark" ? (
                  <span className="rounded-full bg-brand-teal px-2.5 py-0.5 text-xs font-bold text-[#141615]">
                    Activo
                  </span>
                ) : null}
              </div>
              <p
                className={`mt-1 text-sm ${
                  theme === "dark"
                    ? "text-stone-300"
                    : "text-[#57534E] dark:text-stone-300"
                }`}
              >
                Fondo carbón cálido (#141615) con alto contraste AAA para uso
                nocturno.
              </p>
            </button>
          </div>
        </BentoCard>

        {/* Perfil y Rol Activo */}
        <BentoCard
          className="lg:col-span-5"
          accent="teal"
          title="Tu Perfil y Rol"
          subtitle="Credenciales activas en Iglesia Río de Vida."
        >
          {usuario ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
                <p className="text-sm font-semibold text-[#57534E] dark:text-stone-400">
                  Correo electrónico
                </p>
                <p className="mt-0.5 break-all text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  {usuario.email}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded-full bg-brand-petrol px-3 py-1 text-sm font-bold text-white">
                    {etiquetaRol(usuario.rol)}
                  </span>
                  {usuario.esAncianoOPastor ? (
                    <span className="rounded-full bg-brand-teal/20 px-3 py-1 text-sm font-bold text-brand-petrol dark:text-brand-teal">
                      🔒 Habilitado para Consejería (RN-06)
                    </span>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={() => logout()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-red-300 bg-red-50 px-5 text-base font-bold text-red-900 transition hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 dark:hover:bg-red-950/60"
              >
                <span aria-hidden="true">↩</span>
                <span>Cerrar sesión en este dispositivo</span>
              </button>
            </div>
          ) : null}
        </BentoCard>

        {/* Instalación PWA */}
        <BentoCard
          className="lg:col-span-12"
          accent="amber"
          title="Instalar SAMI en tu dispositivo (Aplicación Web)"
          subtitle="Podés usar SAMI como una aplicación independiente en tu celular o computadora."
        >
          <div className="space-y-5">
            {isInstalled ? (
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-base font-semibold text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                ✓ SAMI ya se está ejecutando como aplicación instalada en este
                dispositivo.
              </div>
            ) : (
              <InstallPwaBanner />
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  📱 En Android (Chrome)
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-base text-[#57534E] dark:text-stone-300">
                  <li>Tocá el botón <strong>Instalar aplicación</strong> si aparece arriba.</li>
                  <li>Si no aparece, tocá el menú <strong>⋮</strong> arriba a la derecha.</li>
                  <li>Elegí <strong>“Instalar aplicación”</strong> o <strong>“Agregar a pantalla principal”</strong>.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  🍎 En iPhone / iPad (Safari)
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-base text-[#57534E] dark:text-stone-300">
                  <li>Abrí SAMI desde el navegador <strong>Safari</strong>.</li>
                  <li>Tocá el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba).</li>
                  <li>Seleccioná <strong>“Agregar a inicio”</strong> y confirmá tocando <strong>Agregar</strong>.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  💻 En PC (Windows / macOS)
                </p>
                <ol className="mt-2 list-inside list-decimal space-y-1.5 text-base text-[#57534E] dark:text-stone-300">
                  <li>En Chrome o Edge, buscá el ícono de <strong>Instalar</strong> en la barra de direcciones.</li>
                  <li>Confirmá en <strong>“Instalar SAMI”</strong>.</li>
                  <li>Se creará un acceso directo en tu escritorio y menú de inicio.</li>
                </ol>
              </div>
            </div>

            <p className="text-sm text-[#57534E] dark:text-stone-400">
              🔒 Seguridad RN-06: Por privacidad pastoral, las notas confidenciales
              de Consejería nunca se almacenan en caché sin conexión ni en el
              almacenamiento local del navegador.
            </p>
          </div>
        </BentoCard>
      </div>
    </div>
  );
}
