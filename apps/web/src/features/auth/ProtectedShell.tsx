"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { RolSistema } from "../../shared/contracts";
import { useTheme } from "../../shared/theme/ThemeProvider";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { GlobalSearchModal } from "../busqueda/GlobalSearchModal";
import { DemoTutorialBanner, useDemoMode } from "../demo/DemoModeContext";
import { useAuth } from "./AuthContext";
import { QuickActionsSheet } from "./QuickActionsSheet";

interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: string;
  roles: RolSistema[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Inicio",
    icon: "⌂",
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/personas",
    label: "Personas",
    icon: "👥",
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/ministerios",
    label: "Ministerios",
    icon: "✦",
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO]
  },
  {
    href: "/reportes",
    label: "Reportes",
    icon: "📊",
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO]
  },
  {
    href: "/consejeria",
    label: "Consejería",
    icon: "🔒",
    roles: [RolSistema.ADMIN_PASTOR]
  },
  {
    href: "/usuarios",
    label: "Usuarios",
    icon: "🔑",
    roles: [RolSistema.ADMIN_PASTOR]
  },
  {
    href: "/configuracion",
    label: "Configuración",
    shortLabel: "Ajustes",
    icon: "⚙",
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  }
];

function etiquetaRol(rol: RolSistema): string {
  switch (rol) {
    case RolSistema.ADMIN_PASTOR:
      return "Pastor / Administrador";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}

export interface ProtectedShellProps {
  children: ReactNode;
  rolesPermitidos?: RolSistema[];
}

export function ProtectedShell({
  children,
  rolesPermitidos
}: ProtectedShellProps) {
  const { usuario, cargando, logout } = useAuth();
  const { isDemoMode } = useDemoMode();
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [tieneNotasCompartidas, setTieneNotasCompartidas] = useState(false);
  const [accionesAbiertas, setAccionesAbiertas] = useState(false);
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);

  // Atajo global Ctrl+K / Cmd+K para abrir el buscador instantáneo
  useEffect(() => {
    function manejarAtajoGlobal(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setBuscadorAbierto((prev) => !prev);
      }
    }

    document.addEventListener("keydown", manejarAtajoGlobal);
    return () => document.removeEventListener("keydown", manejarAtajoGlobal);
  }, []);

  useEffect(() => {
    if (!cargando && !usuario) {
      router.replace("/login");
    }
  }, [cargando, usuario, router]);

  useEffect(() => {
    if (!usuario || usuario.esAncianoOPastor) {
      return;
    }

    let activo = true;
    async function verificarNotasCompartidas() {
      try {
        const res = await samiWebApi.listarMisNotasConfidenciales();
        if (activo) {
          setTieneNotasCompartidas(res.compartidasConmigo.length > 0);
        }
      } catch {
        if (activo) setTieneNotasCompartidas(false);
      }
    }

    void verificarNotasCompartidas();
    return () => {
      activo = false;
    };
  }, [usuario]);

  if (cargando || !usuario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9F7F3] p-6 dark:bg-[#141615]">
        <div className="rounded-2xl border border-[#E7E5E0] bg-white px-8 py-6 text-lg font-semibold text-[#18181B] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5]">
          Cargando Portal Pastoral de Iglesia Río de Vida...
        </div>
      </div>
    );
  }

  if (
    rolesPermitidos &&
    !rolesPermitidos.includes(usuario.rol) &&
    !(isDemoMode && pathname !== "/usuarios")
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F9F7F3] p-6 dark:bg-[#141615]">
        <div className="max-w-lg rounded-2xl border border-red-200 bg-white p-8 dark:border-red-900 dark:bg-[#1E2120]">
          <h1 className="text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
            Acceso restringido
          </h1>
          <p className="mt-3 text-base text-[#57534E] dark:text-stone-300">
            Tu usuario no tiene permisos para ingresar a esta sección. Si
            necesitás acceso, consultá con un Pastor o Administrador.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-petrol px-6 text-lg font-semibold text-white transition hover:bg-brand-petrol-dark"
          >
            Volver al Inicio
          </Link>
        </div>
      </div>
    );
  }

  const puedeVerConsejeria =
    Boolean(usuario.esAncianoOPastor) || tieneNotasCompartidas;

  const itemsVisibles = NAV_ITEMS.filter((item) => {
    if (isDemoMode) {
      return (
        item.href === "/dashboard" ||
        item.href === "/personas" ||
        item.href === "/ministerios" ||
        item.href === "/reportes" ||
        item.href === "/configuracion"
      );
    }
    if (item.href === "/consejeria") {
      return puedeVerConsejeria;
    }
    return item.roles.includes(usuario.rol);
  });

  // BottomTabBar móvil: estrictamente hasta 4 ítems principales adaptados al rol
  // (Configuración siempre queda accesible también en la barra superior fija)
  const itemsBottomBar = itemsVisibles.slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col bg-[#F9F7F3] text-[#18181B] dark:bg-[#141615] dark:text-[#F4F4F5] lg:flex-row">
      {/* Sidebar Editorial Desktop (>= 1024px) */}
      <aside className="hidden w-72 shrink-0 flex-col justify-between border-r border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120] lg:flex">
        <div>
          <div className="border-b border-[#E7E5E0] pb-6 dark:border-[#2E3331]">
            <BrandLogo variant="circular" theme="auto" />
          </div>

          <nav aria-label="Navegación principal" className="mt-6 space-y-1.5">
            {itemsVisibles.map((item) => {
              const activo =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl px-4 py-3 text-lg font-semibold transition ${
                    activo
                      ? "bg-brand-petrol text-white"
                      : "text-[#18181B] hover:bg-[#F9F7F3] dark:text-[#F4F4F5] dark:hover:bg-[#141615]"
                  }`}
                >
                  <span aria-hidden="true" className="text-xl">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Botón de acción rápida en desktop */}
          <div className="mt-6 border-t border-[#E7E5E0] pt-5 dark:border-[#2E3331]">
            <button
              type="button"
              onClick={() => setAccionesAbiertas(true)}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-petrol bg-brand-petrol/5 px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol hover:text-white dark:border-brand-teal dark:bg-brand-teal/10 dark:text-brand-teal dark:hover:bg-brand-teal dark:hover:text-[#141615]"
            >
              <span aria-hidden="true" className="text-xl">
                +
              </span>
              <span>Acción rápida</span>
            </button>
          </div>
        </div>

        <div className="mt-8 space-y-3 border-t border-[#E7E5E0] pt-5 dark:border-[#2E3331]">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] px-4 text-base font-semibold text-[#18181B] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
          >
            <span aria-hidden="true">{theme === "dark" ? "☀" : "☾"}</span>
            <span>{theme === "dark" ? "Tema claro" : "Tema oscuro"}</span>
          </button>

          <div className="rounded-xl bg-[#F9F7F3] p-3.5 dark:bg-[#141615]">
            <p className="truncate text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              {usuario.email}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-brand-petrol dark:text-brand-teal">
              {etiquetaRol(usuario.rol)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#E7E5E0] bg-white px-4 text-base font-semibold text-[#57534E] transition hover:border-red-300 hover:bg-red-50 hover:text-red-800 dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300 dark:hover:border-red-800 dark:hover:bg-red-950/30 dark:hover:text-red-300"
          >
            <span aria-hidden="true">↩</span>
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior fija con Glassmorphism controlado (capa flotante) */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[#E7E5E0]/90 bg-[#F9F7F3]/80 px-4 py-3 backdrop-blur-md dark:border-[#2E3331]/90 dark:bg-[#141615]/80 lg:px-8">
          <div className="flex items-center gap-3 lg:hidden">
            <BrandLogo variant="circular" theme="auto" />
          </div>

          <button
            type="button"
            onClick={() => setBuscadorAbierto(true)}
            className="hidden min-h-[46px] w-full max-w-md items-center justify-between gap-3 rounded-xl border border-[#E7E5E0] bg-white px-4 text-left text-base text-[#57534E] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300 dark:hover:border-brand-teal lg:flex"
          >
            <span className="flex items-center gap-2 truncate">
              <span aria-hidden="true">🔍</span>
              <span className="truncate">
                Buscar miembro o ministerio...
              </span>
            </span>
            <kbd className="shrink-0 rounded-lg border border-[#E7E5E0] bg-[#F9F7F3] px-2 py-0.5 text-xs font-bold text-[#18181B] dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-200">
              Ctrl+K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBuscadorAbierto(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-white px-3.5 text-sm font-bold text-[#18181B] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5] lg:hidden"
            >
              <span aria-hidden="true">🔍</span>
              <span>Buscar</span>
            </button>

            <InstallPwaBanner compact />

            <Link
              href="/configuracion"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-white px-3.5 text-sm font-bold text-[#18181B] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5] lg:hidden"
            >
              <span aria-hidden="true">⚙</span>
              <span>Ajustes</span>
            </Link>
          </div>
        </header>

        {/* Contenido principal */}
        <main className="flex-1 px-4 py-6 pb-32 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          <div className="mx-auto max-w-6xl">
            <DemoTutorialBanner />
            {children}
          </div>
        </main>
      </div>

      {/* FAB móvil (56px+, ícono + etiqueta visible) */}
      <button
        type="button"
        onClick={() => setAccionesAbiertas(true)}
        aria-label="Abrir acciones rápidas"
        className="fixed bottom-24 right-4 z-30 flex h-14 min-w-[56px] items-center justify-center gap-1.5 rounded-2xl bg-brand-petrol px-4 text-base font-bold text-white shadow-lg ring-2 ring-white/80 transition hover:bg-brand-petrol-dark dark:ring-[#141615] lg:hidden"
      >
        <span aria-hidden="true" className="text-xl leading-none">
          +
        </span>
        <span>Nuevo</span>
      </button>

      {/* Bottom Tab Bar flotante móvil con Glassmorphism controlado (máx 4 ítems) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-3 left-3 right-3 z-30 flex items-center justify-around gap-1 rounded-2xl border border-[#E7E5E0]/90 bg-white/80 p-1.5 shadow-lg backdrop-blur-md dark:border-[#2E3331]/90 dark:bg-[#1E2120]/80 lg:hidden"
      >
        {itemsBottomBar.map((item) => {
          const activo =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[54px] flex-1 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-[13px] font-bold transition ${
                activo
                  ? "bg-brand-petrol text-white"
                  : "text-[#57534E] hover:bg-stone-100/80 dark:text-stone-300 dark:hover:bg-stone-800/70"
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-none">
                {item.icon}
              </span>
              <span className="mt-1 truncate">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* BottomSheet de Acciones Rápidas (compartido móvil/desktop) */}
      <QuickActionsSheet
        open={accionesAbiertas}
        usuario={usuario}
        onClose={() => setAccionesAbiertas(false)}
      />

      {/* Buscador Global Instantáneo (Ctrl+K / Cmd+K) */}
      <GlobalSearchModal
        open={buscadorAbierto}
        onClose={() => setBuscadorAbierto(false)}
      />
    </div>
  );
}
