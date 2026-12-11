"use client";

import {
  BarChart3,
  CalendarDays,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  UsersRound
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ComponentType, ReactNode, useEffect, useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { RolSistema } from "../../shared/contracts";
import { useTheme } from "../../shared/theme/ThemeProvider";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import {
  ChristmasLightsBar,
  NativityEasterEgg
} from "../../shared/ui/ChristmasDecorations";
import { InstallPwaBanner } from "../../shared/ui/InstallPwaBanner";
import { GlobalSearchModal } from "../busqueda/GlobalSearchModal";
import { DemoTutorialBanner, useDemoMode } from "../demo/DemoModeContext";
import { useAuth } from "./AuthContext";
import { QuickActionsSheet } from "./QuickActionsSheet";

interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  Icon: ComponentType<{ className?: string }>;
  roles: RolSistema[];
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Inicio",
    Icon: LayoutGrid,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/personas",
    label: "Personas",
    Icon: Users,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/familias",
    label: "Familias",
    Icon: Home,
    roles: [RolSistema.ADMIN_PASTOR]
  },
  {
    href: "/ministerios",
    label: "Ministerios",
    Icon: UsersRound,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/agenda",
    label: "Agenda",
    Icon: CalendarDays,
    roles: [
      RolSistema.ADMIN_PASTOR,
      RolSistema.LIDER_MINISTERIO,
      RolSistema.SERVIDOR
    ]
  },
  {
    href: "/reportes",
    label: "Reportes",
    Icon: BarChart3,
    roles: [RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO]
  },
  {
    href: "/consejeria",
    label: "Consejería",
    Icon: Lock,
    roles: [RolSistema.ADMIN_PASTOR]
  },
  {
    href: "/usuarios",
    label: "Usuarios",
    Icon: ShieldCheck,
    roles: [RolSistema.ADMIN_PASTOR]
  },
  {
    href: "/configuracion",
    label: "Configuración",
    shortLabel: "Ajustes",
    Icon: Settings,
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
      return "Pastor / Admin";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}

function inicialesDeEmail(email: string): string {
  const base = email.split("@")[0] ?? "US";
  const partes = base.split(/[._-]+/).filter(Boolean);
  if (partes.length >= 2) {
    return `${partes[0]![0] ?? ""}${partes[1]![0] ?? ""}`.toUpperCase();
  }
  return base.slice(0, 2).toUpperCase();
}

export interface ProtectedShellProps {
  children: ReactNode;
  rolesPermitidos?: RolSistema[];
}

const cacheNotasCompartidasPorUsuario = new Map<string, boolean>();

export function ProtectedShell({
  children,
  rolesPermitidos
}: ProtectedShellProps) {
  const { usuario, cargando, logout } = useAuth();
  const { isDemoMode } = useDemoMode();
  const { isDark, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();

  const [tieneNotasCompartidas, setTieneNotasCompartidas] = useState(() =>
    usuario ? (cacheNotasCompartidasPorUsuario.get(usuario.id) ?? false) : false
  );
  const [accionesAbiertas, setAccionesAbiertas] = useState(false);
  const [modoAcciones, setModoAcciones] = useState<"menu" | "visitante">(
    "menu"
  );
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);

  // Atajo global Ctrl+K / Cmd+K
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
    if (!usuario || usuario.esAncianoOPastor || isDemoMode) {
      return;
    }

    if (cacheNotasCompartidasPorUsuario.has(usuario.id)) {
      setTieneNotasCompartidas(
        cacheNotasCompartidasPorUsuario.get(usuario.id) ?? false
      );
      return;
    }

    let activo = true;
    async function verificarNotasCompartidas() {
      try {
        const res = await samiWebApi.listarMisNotasConfidenciales();
        const tiene = res.compartidasConmigo.length > 0;
        if (usuario) {
          cacheNotasCompartidasPorUsuario.set(usuario.id, tiene);
        }
        if (activo) {
          setTieneNotasCompartidas(tiene);
        }
      } catch {
        if (activo) setTieneNotasCompartidas(false);
      }
    }

    void verificarNotasCompartidas();
    return () => {
      activo = false;
    };
  }, [usuario, isDemoMode]);

  if (cargando || !usuario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 dark:bg-[#141514]">
        <div className="rounded-2xl border border-[#E6E3DC] bg-white px-7 py-5 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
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
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] p-6 dark:bg-[#141514]">
        <div className="max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-7 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <h1 className="text-[20px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Acceso restringido
          </h1>
          <p className="mt-2 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Tu usuario no tiene permisos para ingresar a esta sección. Si
            necesitás acceso, consultá con un Pastor o Administrador.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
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
        item.href === "/agenda" ||
        item.href === "/reportes" ||
        item.href === "/configuracion"
      );
    }
    if (item.href === "/consejeria") {
      return puedeVerConsejeria;
    }
    return item.roles.includes(usuario.rol);
  });

  const itemsBottomBar = itemsVisibles.slice(0, 4);

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-[#1C1B18] dark:bg-[#141514] dark:text-[#F3F2EE] lg:flex-row">
      <ChristmasLightsBar />
      {/* Sidebar Izquierdo SAAC con altura fija de pantalla (sticky top-0 h-screen) */}
      <aside className="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col justify-between overflow-hidden border-r border-[#E6E3DC] bg-[#F7F5F0] px-3.5 py-4 print:hidden dark:border-[#2B2E2C] dark:bg-[#141514] lg:flex">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 px-2 pb-5 pt-1">
            <BrandLogo variant="sidebar" />
          </div>

          <nav
            aria-label="Navegación principal"
            className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5"
          >
            {itemsVisibles.map((item) => {
              const activo =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const IconComp = item.Icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={true}
                  className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-[14.5px] transition ${
                    activo
                      ? "bg-[#005A70] font-semibold text-white"
                      : "font-medium text-[#57534E] hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
                  }`}
                >
                  <IconComp
                    className={`h-[18px] w-[18px] shrink-0 ${
                      activo ? "text-white" : "opacity-80"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Pie del sidebar estilo SAAC: easter egg navideño + tarjeta de estado + avatar/perfil + salir */}
        <div className="space-y-3 pt-4">
          <NativityEasterEgg compact />
          <div className="rounded-xl border border-[#E6E3DC] bg-[#F2EFE9]/80 p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {isDemoMode ? "Modo Tutorial" : "Portal Pastoral"}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  isDemoMode
                    ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
                    : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]"
                }`}
              >
                {isDemoMode ? "DEMO" : "ACTIVO"}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
              {isDemoMode
                ? "Explorás datos de ejemplo sin tocar la congregación real."
                : "Sesión cifrada con control de acceso por rol (RBAC + RN-06)."}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-[#E6E3DC] pt-3 dark:border-[#2B2E2C]">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6F2F4] text-[12px] font-bold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]"
              >
                {inicialesDeEmail(usuario.email)}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {usuario.email.split("@")[0]}
                </p>
                <p className="truncate text-[11.5px] text-[#78746C] dark:text-[#9E9B93]">
                  {etiquetaRol(usuario.rol)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => logout()}
              title="Cerrar sesión"
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[12px] font-medium text-[#6E6B63] transition hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] dark:hover:text-[#F3F2EE]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar SAAC (56px, #F7F5F0/85 backdrop-blur-md) */}
        <header className="sticky top-0 z-20 flex h-[56px] items-center justify-between gap-3 border-b border-[#E6E3DC] bg-[#F7F5F0]/85 px-4 backdrop-blur-md print:hidden dark:border-[#2B2E2C] dark:bg-[#141514]/85 lg:px-7">
          {/* Izquierda: Logo en móvil / Píldora Iglesia + Nuevo Visitante en desktop */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="lg:hidden">
              <BrandLogo variant="sidebar" />
            </div>

            <div className="hidden items-center gap-2 lg:flex">
              <span className="inline-flex h-9 items-center rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-[13.5px] font-semibold text-[#1C1B18] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
                Iglesia Río de Vida · Río II
              </span>

              <button
                type="button"
                onClick={() => {
                  setModoAcciones("visitante");
                  setAccionesAbiertas(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-[13.5px] font-semibold text-white transition hover:bg-[#004657]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nuevo Visitante</span>
              </button>

              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#E6F2F4] px-2.5 text-[12px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]">
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                <span>{isDemoMode ? "Demo" : "Online"}</span>
              </span>
            </div>
          </div>

          {/* Derecha: Pill Buscador Ctrl K + PWA + Botón Claro/Oscuro */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBuscadorAbierto(true)}
              className="inline-flex h-9 items-center justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-3 text-[13.5px] text-[#6E6B63] transition hover:border-[#005A70]/40 hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93] dark:hover:bg-[#1C1E1D] sm:w-52"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Buscar...</span>
              </span>
              <kbd className="hidden rounded-md border border-[#E6E3DC] bg-white px-1.5 py-0.5 text-[11px] font-semibold text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93] sm:inline-block">
                Ctrl K
              </kbd>
            </button>

            <InstallPwaBanner compact />

            <button
              type="button"
              onClick={toggleTheme}
              title={
                isDark
                  ? "Cambiar a tema claro"
                  : "Cambiar a tema oscuro"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-[13px] font-medium text-[#57534E] transition hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
            >
              {isDark ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isDark ? "Claro" : "Oscuro"}
              </span>
            </button>
          </div>
        </header>

        {/* Contenido principal */}
        <main className="flex-1 px-4 py-6 pb-32 print:p-0 print:pb-0 sm:px-6 lg:px-8 lg:py-7 lg:pb-12">
          <div className="mx-auto max-w-[1160px] print:max-w-none">
            <div className="print:hidden">
              <DemoTutorialBanner />
            </div>
            {children}
          </div>
        </main>
      </div>

      {/* FAB flotante esquina inferior derecha estilo SAAC (#005A70) */}
      <button
        type="button"
        onClick={() => {
          setModoAcciones("menu");
          setAccionesAbiertas(true);
        }}
        aria-label="Abrir acciones rápidas"
        className="fixed bottom-24 right-4 z-30 inline-flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-[#005A70] px-4 text-sm font-semibold text-white shadow-md transition hover:bg-[#004657] print:hidden lg:bottom-6 lg:right-6"
      >
        <Plus className="h-5 w-5" aria-hidden="true" />
        <span>Nuevo</span>
      </button>

      {/* Bottom Tab Bar flotante móvil (< 1024px) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-3 left-3 right-3 z-30 flex items-center justify-around gap-1 rounded-2xl border border-[#E6E3DC] bg-white/85 p-1.5 shadow-md backdrop-blur-md print:hidden dark:border-[#2B2E2C] dark:bg-[#1C1E1D]/85 lg:hidden"
      >
        {itemsBottomBar.map((item) => {
          const activo =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const IconComp = item.Icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-xl px-1.5 py-1 text-[12.5px] font-semibold transition ${
                activo
                  ? "bg-[#005A70] text-white"
                  : "text-[#6E6B63] hover:bg-[#F2EFE9] dark:text-[#9E9B93] dark:hover:bg-[#242725]"
              }`}
            >
              <IconComp className="h-[18px] w-[18px]" />
              <span className="mt-1 truncate">
                {item.shortLabel ?? item.label}
              </span>
            </Link>
          );
        })}
      </nav>

      <QuickActionsSheet
        open={accionesAbiertas}
        usuario={usuario}
        initialMode={modoAcciones}
        onClose={() => setAccionesAbiertas(false)}
      />

      <GlobalSearchModal
        open={buscadorAbierto}
        onClose={() => setBuscadorAbierto(false)}
      />
    </div>
  );
}
