"use client";

import { ComponentType } from "react";

export interface SubSectionTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  Icon?: ComponentType<{ className?: string }>;
}

interface SubSectionTabsProps<T extends string> {
  items: Array<SubSectionTabItem<T>>;
  activeId: T;
  onChange: (id: T) => void;
  accentColor?: string;
  ariaLabel?: string;
}

export function SubSectionTabs<T extends string>({
  items,
  activeId,
  onChange,
  accentColor,
  ariaLabel = "Subsecciones"
}: SubSectionTabsProps<T>) {
  const colorActivo = accentColor || "#005A70";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="-mx-3.5 mb-4 flex items-center gap-1 overflow-x-auto border-b border-[#E6E3DC] bg-[#F7F5F0]/90 px-3.5 backdrop-blur-sm no-scrollbar dark:border-[#2B2E2C] dark:bg-[#141514]/90 sm:mx-0 sm:mb-5 sm:bg-transparent sm:px-0 sm:backdrop-blur-none"
    >
      {items.map((item) => {
        const activo = item.id === activeId;
        const IconComp = item.Icon;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => onChange(item.id)}
            style={activo ? { borderBottomColor: colorActivo } : undefined}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-[15px] transition-colors sm:px-3.5 sm:text-base ${
              activo
                ? "font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                : "border-transparent font-medium text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
            }`}
          >
            {IconComp ? (
              <IconComp
                className={`h-4 w-4 shrink-0 ${
                  activo ? "opacity-100" : "opacity-70"
                }`}
              />
            ) : null}
            <span>{item.label}</span>
            {typeof item.count === "number" ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  activo
                    ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    : "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                }`}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
