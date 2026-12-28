"use client";

import { ArrowLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

export interface IosGroupedListProps {
  header?: string;
  footer?: string;
  children: ReactNode;
  className?: string;
}

export function IosGroupedList({
  header,
  footer,
  children,
  className = ""
}: IosGroupedListProps) {
  return (
    <section className={className}>
      {header ? (
        <h2 className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6E6B63] dark:text-[#9E9B93]">
          {header}
        </h2>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        {children}
      </div>
      {footer ? (
        <p className="mt-1.5 px-3 text-[12px] leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
          {footer}
        </p>
      ) : null}
    </section>
  );
}

export interface IosSettingsRowProps {
  icon: ReactNode;
  iconBgClassName?: string;
  title: string;
  value?: string;
  badge?: string;
  selected?: boolean;
  isLast?: boolean;
  onClick?: () => void;
  trailing?: ReactNode;
}

export function IosSettingsRow({
  icon,
  iconBgClassName = "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]",
  title,
  value,
  badge,
  selected = false,
  isLast = false,
  onClick,
  trailing
}: IosSettingsRowProps) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onClick}
        className={`flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition active:bg-[#F5F3EE] dark:active:bg-[#242725] ${
          selected
            ? "bg-[#E6F2F4]/70 dark:bg-[#005A70]/20"
            : "hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
        }`}
      >
        <span
          aria-hidden="true"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBgClassName}`}
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
          {title}
        </span>
        {badge ? (
          <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
            {badge}
          </span>
        ) : null}
        {value ? (
          <span className="max-w-[120px] shrink-0 truncate text-[13.5px] text-[#6E6B63] dark:text-[#9E9B93]">
            {value}
          </span>
        ) : null}
        {trailing ?? (
          <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[#A09B92] dark:text-[#6E6B63]"
          />
        )}
      </button>
      {!isLast ? (
        <span
          aria-hidden="true"
          className="ml-14 block h-px bg-[#EFECE6] dark:bg-[#2B2E2C]"
        />
      ) : null}
    </div>
  );
}

export interface IosSettingsSubViewProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: ReactNode;
}

export function IosSettingsSubView({
  title,
  subtitle,
  onBack,
  children
}: IosSettingsSubViewProps) {
  return (
    <div className="space-y-4 motion-safe:animate-[fadeInRight_180ms_ease-out]">
      <div className="sticky top-[calc(var(--header-h,56px)+env(safe-area-inset-top))] z-20 -mx-4 flex items-center gap-2 border-b border-[#E6E3DC] bg-[var(--background)]/95 px-3 py-2 backdrop-blur dark:border-[#2B2E2C] md:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-[#005A70] active:bg-black/[0.04] dark:text-[#7DD3DF] dark:active:bg-white/[0.06]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          <span>Volver</span>
        </button>
        <div className="min-w-0 flex-1 pr-2 text-right">
          <p className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {title}
          </p>
          {subtitle ? (
            <p className="truncate text-[11.5px] text-[#6E6B63] dark:text-[#9E9B93]">
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-4">{children}</div>
    </div>
  );
}
