"use client";

import {
  ArrowLeft,
  CalendarDays,
  Home,
  Info,
  Library,
  LogOut,
  Moon,
  Palette,
  Sun,
  Tent
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { RolSistema } from "../../shared/contracts";
import { SAMI_THEMES, useTheme } from "../../shared/theme/ThemeProvider";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import { SamiFluidLoader } from "../../shared/ui/SamiFluidLoader";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { APP_CODENAME, APP_VERSION } from "../../shared/version";
import { useAuth } from "../auth/AuthContext";
import { TopbarNotificacionesActions } from "../notificaciones/TopbarNotificacionesActions";

const PORTAL_NAV_ITEMS = [
  { href: "/portal", label: "Inicio", Icon: Home },
  { href: "/portal/agenda", label: "Agenda", Icon: CalendarDays },
  { href: "/portal/biblioteca", label: "Biblioteca", Icon: Library },
  { href: "/portal/info", label: "Info", Icon: Info }
] as const;

export function PortalShell({ children }: { children: ReactNode }) {
  const { usuario, cargando, logout } = useAuth();
  const { theme, setTheme, isDark, toggleTheme } = useTheme();
  const pathname = usePathname() || "/portal";
  const router = useRouter();
  const [perfilAbierto, setPerfilAbierto] = useState(false);

  useEffect(() => {
    if (!cargando && !usuario) {
      router.replace("/login");
    }
  }, [cargando, usuario, router]);

  if (cargando || !usuario) {
    return <SamiFluidLoader visible={true} />;
  }

  if (usuario.estadoVinculacion === "SOLO_CAMPAMENTO") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--background)] px-4 py-10 text-[var(--foreground)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#E9F2EC] text-[#2D6A4F] dark:bg-[#1A2F24] dark:text-[#74A57F]">
            <Tent className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-[var(--text)]">
            Tu cuenta es exclusiva de Campamentos (SAAC)
          </h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            Esta cuenta no tiene acceso al Portal de Miembros de SAMI.
          </p>
          <button
            type="button"
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-sm font-semibold text-[var(--text)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>
    );
  }

  const esVistaPreviaAdmin = usuario.rol !== RolSistema.MIEMBRO;
  const temasMarca = SAMI_THEMES.slice(0, 8);

  const esActivo = (href: string) =>
    href === "/portal"
      ? pathname === "/portal"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[var(--background)] text-[var(--text)]">
      {esVistaPreviaAdmin ? (
        <div className="border-b border-[#BFE0E5] bg-[#E6F2F4] px-4 py-2 text-center text-xs font-medium text-[#005A70] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <span>Estás viendo la vista previa del Portal de Miembros · </span>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
          >
            <ArrowLeft className="h-3 w-3" aria-hidden="true" />
            <span>Volver a SAMI</span>
          </Link>
        </div>
      ) : null}

      {/* Topbar limpio (sin sidebar admin, sin + Nuevo Visitante, sin Ctrl+K personas, sin SAAC) */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--surface)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/portal"
              className="flex min-w-0 items-center gap-2.5 focus-visible:outline-none"
            >
              <span className="shrink-0">
                <BrandLogo variant="sidebar" />
              </span>
              <span className="truncate text-[15px] font-semibold tracking-tight text-[var(--text)]">
                Iglesia Río de Vida
              </span>
            </Link>
          </div>

          {/* Navegación Desktop sobria */}
          <nav
            aria-label="Navegación del Portal"
            className="hidden items-center gap-1 md:flex"
          >
            {PORTAL_NAV_ITEMS.map(({ href, label, Icon }) => {
              const active = esActivo(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
                    active
                      ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-soft)] hover:text-[var(--text)]"
                  }`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5">
            <TopbarNotificacionesActions
              ocultarPendientesSiVacio={usuario.rol === RolSistema.MIEMBRO}
            />

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Cambiar a tema claro" : "Cambiar a tema oscuro"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] transition hover:opacity-85"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPerfilAbierto(true)}
              aria-label="Abrir menú de perfil"
              className="inline-flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70]"
            >
              <UserAvatar
                usuario={{
                  nombre: usuario.nombreCompleto ?? usuario.email,
                  email: usuario.email,
                  avatarUrl: usuario.avatarUrl
                }}
                size="sm"
              />
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="mx-auto w-full max-w-5xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6 md:pb-12">
        {children}
      </main>

      {/* Bottom Tab Bar Mobile (4 tabs limpios >= 44px, fondo sólido sin glass) */}
      <nav
        aria-label="Menú inferior del Portal"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="grid h-16 grid-cols-4 items-center px-2">
          {PORTAL_NAV_ITEMS.map(({ href, label, Icon }) => {
            const active = esActivo(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition ${
                  active
                    ? "text-[#005A70] dark:text-[#7DD3DF]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <Icon
                  className="h-5 w-5"
                  strokeWidth={active ? 2.2 : 1.75}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Sheet de Perfil del Miembro */}
      <BottomSheet
        open={perfilAbierto}
        title={usuario.nombreCompleto || "Mi cuenta"}
        subtitle={usuario.email}
        onClose={() => setPerfilAbierto(false)}
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              <Palette className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Apariencia y Tema</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {temasMarca.map((t) => {
                const seleccionado = theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs font-semibold transition ${
                      seleccionado
                        ? "border-[#005A70] bg-[#E6F2F4]/70 text-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]"
                    }`}
                  >
                    <span className="truncate">{t.nombre}</span>
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: t.preview.accent }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <Link
            href="/portal/biblioteca?tab=plan-lectura"
            onClick={() => setPerfilAbierto(false)}
            className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-sm font-semibold text-[var(--text)]"
          >
            <span>Recordatorio de Lectura</span>
            <span className="text-xs text-[#005A70] dark:text-[#7DD3DF]">
              Abrir →
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              setPerfilAbierto(false);
              logout();
              router.replace("/login");
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 text-sm font-semibold text-[#A82020] dark:border-[#5C2626] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Cerrar sesión</span>
          </button>

          <p className="text-center text-[11px] text-[var(--text-muted)] tabular-nums">
            SAMI v{APP_VERSION} · &ldquo;{APP_CODENAME}&rdquo;
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
