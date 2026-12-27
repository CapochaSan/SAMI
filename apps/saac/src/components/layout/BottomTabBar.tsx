import { useRef, type TouchEvent } from "react";
import {
  HeartPulse,
  Home,
  Menu,
  Plus,
  Users,
  Wallet
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AppSection } from "@/types/campamentos";

interface BottomTabBarProps {
  visibleSections: AppSection[];
  activeSection: AppSection;
  onSelect: (section: AppSection) => void;
  onOpenQuickActions: () => void;
  onOpenDrawer: () => void;
  campOfflineMode?: boolean;
}

/**
 * Barra inferior móvil de 5 columnas fiel a SAAC original (Inicio, Acampantes, +, Finanzas/Salud, Menú).
 */
export function BottomTabBar({
  visibleSections,
  activeSection,
  onSelect,
  onOpenQuickActions,
  onOpenDrawer,
  campOfflineMode = false
}: BottomTabBarProps) {
  const showCampers = visibleSections.includes("campers");
  const showFinance = visibleSections.includes("finance");
  const showHealth = visibleSections.includes("health");

  const slot2Id: AppSection = showCampers ? "campers" : "schedule";
  const slot2Label = showCampers ? "Acampantes" : "Agenda";

  const slot4Id: AppSection = showFinance
    ? "finance"
    : showHealth
      ? "health"
      : "schedule";
  const slot4Label = showFinance
    ? "Finanzas"
    : showHealth
      ? "Salud"
      : "Agenda";
  const Slot4Icon = showFinance ? Wallet : HeartPulse;

  const isDrawerSectionActive =
    activeSection === "subgroups" ||
    activeSection === "transport" ||
    activeSection === "reports" ||
    activeSection === "team" ||
    activeSection === "camp_settings" ||
    activeSection === "settings" ||
    (showFinance && activeSection === "health");

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: TouchEvent) => {
    const start = touchStartRef.current;
    const end = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !end) return;
    if (start.x - end.clientX > 48 || start.y - end.clientY > 36) {
      onOpenDrawer();
    }
  };

  return (
    <nav
      aria-label="Navegación principal móvil"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="ios-bottom-safe fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] md:hidden"
    >
      <div className="mx-auto grid h-[60px] max-w-lg grid-cols-5 items-center px-1">
        <button
          type="button"
          onClick={() => onSelect("dashboard")}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition",
            activeSection === "dashboard"
              ? "text-pine-700 dark:text-pine-200"
              : "text-[var(--text-muted)]"
          )}
        >
          <Home className="h-5 w-5" strokeWidth={1.75} />
          <span className="truncate">Inicio</span>
        </button>

        <button
          type="button"
          onClick={() => onSelect(slot2Id)}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition",
            activeSection === slot2Id
              ? "text-pine-700 dark:text-pine-200"
              : "text-[var(--text-muted)]"
          )}
        >
          <Users className="h-5 w-5" strokeWidth={1.75} />
          <span className="truncate">{slot2Label}</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickActions}
          aria-label="Acciones rápidas"
          className="flex min-h-[44px] items-center justify-center"
        >
          <span className="flex h-10 w-12 items-center justify-center rounded-xl bg-pine-600 text-white transition active:scale-95">
            <Plus className="h-5 w-5" strokeWidth={2} />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelect(slot4Id)}
          className={cn(
            "flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition",
            activeSection === slot4Id
              ? "text-pine-700 dark:text-pine-200"
              : "text-[var(--text-muted)]"
          )}
        >
          <Slot4Icon className="h-5 w-5" strokeWidth={1.75} />
          <span className="truncate">{slot4Label}</span>
        </button>

        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Abrir menú"
          className={cn(
            "relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition",
            isDrawerSectionActive
              ? "text-pine-700 dark:text-pine-200"
              : "text-[var(--text-muted)]"
          )}
        >
          <Menu className="h-5 w-5" strokeWidth={1.75} />
          <span className="truncate">Menú</span>
          {campOfflineMode && (
            <span
              aria-hidden="true"
              className="absolute right-4 top-2 h-1.5 w-1.5 rounded-full bg-pine-600"
            />
          )}
        </button>
      </div>
    </nav>
  );
}
