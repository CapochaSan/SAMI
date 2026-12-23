"use client";

import { MoreHorizontal, Search, SlidersHorizontal, X } from "lucide-react";
import type { ReactNode } from "react";

export interface CompactFilterChip {
  id: string;
  label: string;
  active?: boolean;
  removable?: boolean;
  onClick: () => void;
}

export interface CompactFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  filterCount?: number;
  onOpenFilters?: () => void;
  onOpenActions?: () => void;
  actionsAriaLabel?: string;
  primaryAction?: ReactNode;
  chips?: CompactFilterChip[];
  className?: string;
}

export function CompactFilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Buscar...",
  searchAriaLabel,
  filterCount = 0,
  onOpenFilters,
  onOpenActions,
  actionsAriaLabel = "Más acciones",
  primaryAction,
  chips,
  className = ""
}: CompactFilterBarProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            aria-hidden="true"
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="text"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel ?? searchPlaceholder}
            className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-9 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:outline-none"
          />
          {searchValue ? (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Limpiar búsqueda"
              className="absolute right-0.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] active:bg-black/5"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {onOpenFilters ? (
          <button
            type="button"
            onClick={onOpenFilters}
            aria-label={
              filterCount > 0
                ? `Filtros (${filterCount} activos)`
                : "Abrir filtros"
            }
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-[13.5px] font-semibold tabular-nums transition active:scale-[0.98] ${
              filterCount > 0
                ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            <SlidersHorizontal
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{filterCount > 0 ? `Filtros · ${filterCount}` : "Filtros"}</span>
          </button>
        ) : null}

        {primaryAction ? <div className="shrink-0">{primaryAction}</div> : null}

        {onOpenActions ? (
          <button
            type="button"
            onClick={onOpenActions}
            aria-label={actionsAriaLabel}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] transition active:scale-[0.98]"
          >
            <MoreHorizontal
              className="h-[18px] w-[18px]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>

      {chips && chips.length > 0 ? (
        <div
          data-no-swipe="true"
          className="flex touch-pan-x items-center gap-2 overflow-x-auto overscroll-x-contain pb-0.5 no-scrollbar"
        >
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onClick}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-medium transition active:scale-[0.98] ${
                chip.active
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
              }`}
            >
              <span>{chip.label}</span>
              {chip.removable ? (
                <X className="h-3.5 w-3.5 shrink-0 opacity-85" strokeWidth={1.75} aria-hidden="true" />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
