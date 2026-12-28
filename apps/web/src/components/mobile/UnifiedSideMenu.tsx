"use client";

import { type ComponentType, type MouseEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  LogOut,
  Moon,
  Palette,
  Sun,
  Tent,
  X
} from "lucide-react";
import { usePwa } from "../../shared/pwa/PwaProvider";
import { SAMI_THEMES, useTheme } from "../../shared/theme/ThemeProvider";
import { UserAvatar } from "../../shared/ui/UserAvatar";
import { APP_VERSION_LABEL } from "../../shared/version";

export interface UnifiedSideMenuItem {
  href: string;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}

export interface UnifiedSideMenuProps {
  open: boolean;
  isDragging?: boolean;
  dragProgress?: number;
  onClose: () => void;
  usuario: {
    id: string;
    email: string;
    nombre?: string | null;
    apellido?: string | null;
    avatarUrl?: string | null;
  };
  rolLabel: string;
  items: UnifiedSideMenuItem[];
  activeHref: string | null;
  onNavigate: (e: MouseEvent<HTMLAnchorElement>, item: UnifiedSideMenuItem) => void;
  onAbrirSaac: () => void;
  abriendoSaac?: boolean;
  onLogout: () => void;
}

const COMUNIDAD_HREFS = new Set([
  "/personas",
  "/familias",
  "/biblioteca",
  "/consejeria",
  "/reportes"
]);

const GESTION_HREFS = new Set([
  "/usuarios",
  "/admin/auditoria",
  "/configuracion",
  "/ayuda"
]);

export function UnifiedSideMenu({
  open,
  isDragging = false,
  dragProgress = 0,
  onClose,
  usuario,
  rolLabel,
  items,
  activeHref,
  onNavigate,
  onAbrirSaac,
  abriendoSaac = false,
  onLogout
}: UnifiedSideMenuProps) {
  const { theme, setTheme, isDark, toggleTheme } = useTheme();
  const { canInstall, isInstalled, promptInstall } = usePwa();
  const [themeAccordionOpen, setThemeAccordionOpen] = useState(false);

  const visible = open || isDragging;
  const effectiveProgress = isDragging ? dragProgress : open ? 1 : 0;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const comunidadItems = items.filter((i) => COMUNIDAD_HREFS.has(i.href));
  const gestionItems = items.filter((i) => GESTION_HREFS.has(i.href));
  const otrosItems = items.filter(
    (i) => !COMUNIDAD_HREFS.has(i.href) && !GESTION_HREFS.has(i.href)
  );

  const nombreMostrar =
    [usuario.nombre, usuario.apellido].filter(Boolean).join(" ").trim() ||
    usuario.email.split("@")[0] ||
    "Usuario";

  const currentThemeMeta =
    SAMI_THEMES.find((t) => t.id === theme) ?? SAMI_THEMES[0]!;

  const renderLinkItem = (item: UnifiedSideMenuItem) => {
    const IconComp = item.Icon;
    const activo = activeHref === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={true}
        onClick={(e) => onNavigate(e, item)}
        className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-left text-[14px] font-medium transition ${
          activo
            ? "bg-[var(--surface-soft)] text-[var(--accent)]"
            : "text-[var(--foreground)] active:bg-black/[0.04] dark:active:bg-white/[0.05]"
        }`}
      >
        <IconComp
          className={`h-[18px] w-[18px] shrink-0 ${
            activo ? "text-[var(--accent)]" : "text-[var(--muted-foreground)]"
          }`}
        />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end md:hidden"
      role="dialog"
      aria-modal={open ? "true" : undefined}
      aria-label="Menú lateral"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        style={{
          opacity: effectiveProgress,
          transition: isDragging
            ? "none"
            : "opacity 240ms cubic-bezier(0.22, 1, 0.36, 1)"
        }}
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
      />

      {/* Panel lateral derecho */}
      <aside
        style={{
          transform: `translate3d(${(1 - effectiveProgress) * 100}%, 0, 0)`,
          transition: isDragging
            ? "none"
            : "transform 260ms cubic-bezier(0.22, 1, 0.36, 1)"
        }}
        className="relative z-10 flex h-full w-[85vw] max-w-[320px] flex-col border-l border-[var(--border)] bg-[var(--surface)] pt-[env(safe-area-inset-top)] shadow-none"
      >
        {/* 1. Cabecera fija (acceso directo a Mi Cuenta) */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 pb-3 pt-2.5">
          <Link
            href="/configuracion?section=cuenta"
            onClick={onClose}
            className="flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 py-1 transition active:bg-black/[0.04] hover:bg-black/[0.03] dark:active:bg-white/[0.06] dark:hover:bg-white/[0.04]"
          >
            <UserAvatar usuario={usuario as never} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold leading-tight text-[var(--foreground)]">
                {nombreMostrar}
              </p>
              <p className="truncate text-[12px] text-[var(--muted-foreground)]">
                {usuario.email}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--accent)]">
                {rolLabel}
              </p>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]"
              strokeWidth={1.75}
            />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition active:bg-black/[0.04] dark:active:bg-white/[0.06]"
          >
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* 2. Cuerpo scrolleable */}
        <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {comunidadItems.length > 0 && (
            <div className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
                Comunidad y cuidado
              </p>
              {comunidadItems.map(renderLinkItem)}
            </div>
          )}

          {(gestionItems.length > 0 || otrosItems.length > 0) && (
            <div className="space-y-0.5">
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
                Gestión y sistema
              </p>
              {gestionItems.map(renderLinkItem)}
              {otrosItems.map(renderLinkItem)}
            </div>
          )}

          <div className="space-y-0.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
              Ecosistema
            </p>
            <button
              type="button"
              disabled={abriendoSaac}
              onClick={() => {
                onClose();
                onAbrirSaac();
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[14px] font-medium text-[var(--foreground)] transition active:bg-black/[0.04] disabled:opacity-60 dark:active:bg-white/[0.05]"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Tent
                  className="h-[18px] w-[18px] shrink-0 text-[var(--accent)]"
                  strokeWidth={1.75}
                />
                <span className="truncate">Abrir SAAC (Campamentos)</span>
                <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                  SSO
                </span>
              </span>
              <ExternalLink
                className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]"
                strokeWidth={1.75}
              />
            </button>
          </div>

          <div className="space-y-1.5">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
              Preferencias
            </p>

            {/* Acordeón Apariencia / Tema */}
            <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50">
              <button
                type="button"
                onClick={() => setThemeAccordionOpen((prev) => !prev)}
                aria-expanded={themeAccordionOpen}
                className="flex min-h-[48px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition active:bg-black/[0.03]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Palette
                    className="h-[18px] w-[18px] shrink-0 text-[var(--muted-foreground)]"
                    strokeWidth={1.75}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[var(--foreground)]">
                      Apariencia / Tema
                    </p>
                    <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                      {currentThemeMeta.nombre}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[var(--muted-foreground)] transition-transform ${
                    themeAccordionOpen ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.75}
                />
              </button>

              {themeAccordionOpen && (
                <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] bg-[var(--surface)]">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--foreground)] transition active:bg-black/[0.03]"
                  >
                    <span className="flex items-center gap-2.5">
                      {isDark ? (
                        <Sun className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                      ) : (
                        <Moon className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.75} />
                      )}
                      <span>{isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}</span>
                    </span>
                  </button>
                  {SAMI_THEMES.map((opt) => {
                    const active = opt.id === theme;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTheme(opt.id);
                          setThemeAccordionOpen(false);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between gap-2.5 px-3 py-2 text-left transition active:bg-black/[0.03]"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            style={{
                              backgroundColor: opt.preview.bg,
                              borderColor: opt.preview.accent
                            }}
                            className="h-5 w-5 shrink-0 rounded-full border-2"
                          />
                          <span className="truncate text-[13px] font-medium text-[var(--foreground)]">
                            {opt.nombre}
                          </span>
                        </span>
                        {active && (
                          <Check
                            className="h-4 w-4 shrink-0 text-[var(--accent)]"
                            strokeWidth={2}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Estado PWA / Notificaciones */}
            <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/50">
              {canInstall && !isInstalled ? (
                <button
                  type="button"
                  onClick={() => {
                    void promptInstall();
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--foreground)] transition active:bg-black/[0.03]"
                >
                  <Download
                    className="h-[18px] w-[18px] shrink-0 text-[var(--accent)]"
                    strokeWidth={1.75}
                  />
                  <span>Instalar aplicación (PWA)</span>
                </button>
              ) : (
                <div className="flex min-h-[44px] items-center justify-between gap-2 px-3 py-2 text-[13px]">
                  <span className="flex items-center gap-2.5 text-[var(--foreground)]">
                    <Download
                      className="h-[18px] w-[18px] shrink-0 text-[var(--muted-foreground)]"
                      strokeWidth={1.75}
                    />
                    <span>{isInstalled ? "App instalada" : "Navegador web"}</span>
                  </span>
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted-foreground)]">
                    {isInstalled ? "PWA" : "Web"}
                  </span>
                </div>
              )}
              <Link
                href="/configuracion"
                onClick={onClose}
                className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] font-medium text-[var(--foreground)] transition active:bg-black/[0.03]"
              >
                <Bell
                  className="h-[18px] w-[18px] shrink-0 text-[var(--muted-foreground)]"
                  strokeWidth={1.75}
                />
                <span>Notificaciones y alertas</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 3. Footer fijo */}
        <div className="border-t border-[var(--border)] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onLogout();
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-transparent text-[13px] font-medium text-red-700 transition active:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:active:bg-red-950/30"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
            Cerrar sesión
          </button>
          <p className="mt-2.5 text-center text-[11px] tabular-nums text-[var(--muted-foreground)]">
            {APP_VERSION_LABEL}
          </p>
        </div>
      </aside>
    </div>
  );
}
