import { ArrowLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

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
  className
}: IosGroupedListProps) {
  return (
    <section className={className}>
      {header && (
        <h2 className="mb-1.5 px-3 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
          {header}
        </h2>
      )}
      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        {children}
      </div>
      {footer && (
        <p className="mt-1.5 px-3 text-[12px] leading-snug text-[var(--text-muted)]">
          {footer}
        </p>
      )}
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
  iconBgClassName = "bg-[var(--primary-soft)] text-[var(--primary)]",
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
        className={cn(
          "flex min-h-[52px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.04] dark:active:bg-white/[0.06]",
          selected
            ? "bg-[var(--primary-soft)]/75"
            : "hover:bg-[var(--bg)]/60"
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
            iconBgClassName
          )}
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[var(--text)]">
          {title}
        </span>
        {badge && (
          <span className="shrink-0 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
            {badge}
          </span>
        )}
        {value && (
          <span className="max-w-[125px] shrink-0 truncate text-[13.5px] text-[var(--text-muted)]">
            {value}
          </span>
        )}
        {trailing ?? (
          <ChevronRight
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[var(--text-muted)]/70"
          />
        )}
      </button>
      {!isLast && (
        <span
          aria-hidden="true"
          className="ml-14 block h-px bg-[var(--border)]"
        />
      )}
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
    <div className="space-y-4">
      <div className="sticky top-[calc(var(--header-h,56px)+env(safe-area-inset-top))] z-20 -mx-4 flex items-center gap-2 border-b border-[var(--border)] bg-[var(--bg)]/95 px-3 py-2 backdrop-blur md:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-[15px] font-semibold text-[var(--primary)] active:bg-black/[0.04]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2} />
          <span>Volver</span>
        </button>
        <div className="min-w-0 flex-1 pr-2 text-right">
          <p className="truncate text-[15px] font-semibold text-[var(--text)]">
            {title}
          </p>
          {subtitle && (
            <p className="truncate text-[11.5px] text-[var(--text-muted)]">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-4">{children}</div>
    </div>
  );
}
