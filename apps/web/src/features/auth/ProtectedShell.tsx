"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect } from "react";
import { RolSistema } from "../../shared/contracts";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import { useAuth } from "./AuthContext";

interface NavItem {
  href: string;
  label: string;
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
    href: "/consejeria",
    label: "Consejería",
    icon: "🔒",
    roles: [RolSistema.ADMIN_PASTOR]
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
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!cargando && !usuario) {
      router.replace("/login");
    }
  }, [cargando, usuario, router]);

  if (cargando || !usuario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="rounded-xl border border-slate-200 bg-white px-8 py-6 text-lg font-semibold text-slate-700 shadow-sm">
          Cargando Portal Pastoral de Iglesia Río de Vida...
        </div>
      </div>
    );
  }

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">
            Acceso restringido
          </h1>
          <p className="mt-3 text-base text-slate-700">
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

  const itemsVisibles = NAV_ITEMS.filter((item) =>
    item.roles.includes(usuario.rol)
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] md:flex-row">
      {/* Sidebar Desktop / Tablet */}
      <aside className="hidden w-72 shrink-0 flex-col justify-between bg-brand-petrol p-6 text-white md:flex">
        <div>
          <div className="border-b border-white/15 pb-6">
            <BrandLogo variant="circular" theme="dark" />
          </div>

          <nav aria-label="Navegación principal" className="mt-6 space-y-2">
            {itemsVisibles.map((item) => {
              const activo =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl px-4 py-3 text-lg font-semibold transition ${
                    activo
                      ? "bg-white text-brand-petrol shadow-sm"
                      : "text-white/95 hover:bg-white/10"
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
        </div>

        <div className="mt-8 border-t border-white/15 pt-5">
          <p className="truncate text-base font-semibold text-white">
            {usuario.email}
          </p>
          <p className="mt-0.5 text-sm font-medium text-brand-teal">
            {etiquetaRol(usuario.rol)}
          </p>
          <button
            type="button"
            onClick={() => logout()}
            className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 text-base font-semibold text-white transition hover:bg-white/20"
          >
            <span aria-hidden="true">↩</span>
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Cabecera móvil */}
      <header className="flex items-center justify-between bg-brand-petrol px-4 py-3 text-white md:hidden">
        <BrandLogo variant="circular" theme="dark" />
        <button
          type="button"
          onClick={() => logout()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/30 px-3 text-base font-semibold text-white"
        >
          <span aria-hidden="true">↩</span>
          <span>Salir</span>
        </button>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 px-4 py-6 pb-24 sm:px-8 md:py-8 md:pb-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      {/* Navegación inferior móvil (ícono + etiqueta visible obligatoria) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-20 flex border-t border-slate-200 bg-white px-2 py-2 shadow-lg md:hidden"
      >
        {itemsVisibles.map((item) => {
          const activo =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-lg px-2 py-1 text-sm font-bold ${
                activo
                  ? "bg-brand-petrol/10 text-brand-petrol"
                  : "text-slate-600"
              }`}
            >
              <span aria-hidden="true" className="text-lg">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
