"use client";

import { type LucideIcon, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ActionSheetItem {
  id: string;
  label: string;
  description?: string;
  icon: LucideIcon;
  tone?: "default" | "accent" | "danger";
  disabled?: boolean;
  onClick: () => void;
}

export interface ActionBottomSheetProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  actions: ActionSheetItem[];
  onClose: () => void;
}

const iconToneClasses: Record<NonNullable<ActionSheetItem["tone"]>, string> = {
  default: "text-[var(--text-muted)]",
  accent: "text-[#005A70] dark:text-[#67C6D4]",
  danger: "text-[#B91C1C] dark:text-[#FCA5A5]"
};

const labelToneClasses: Record<NonNullable<ActionSheetItem["tone"]>, string> = {
  default: "text-[var(--text)]",
  accent: "text-[var(--text)]",
  danger: "text-[#B91C1C] dark:text-[#FCA5A5]"
};

export function ActionBottomSheet({
  open,
  title = "Acciones",
  subtitle,
  actions,
  onClose
}: ActionBottomSheetProps) {
  const [montado, setMontado] = useState(false);
  const backdropDownRef = useRef(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || !montado) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && backdropDownRef.current) {
          onClose();
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] md:hidden"
    >
      <div className="sami-animate-sheet flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] pb-[max(env(safe-area-inset-bottom),16px)]">
        <div
          aria-hidden="true"
          className="mx-auto my-2.5 h-1 w-9 shrink-0 rounded-full bg-[var(--text-muted)]/30"
        />

        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] px-4 pb-3">
          <div className="min-w-0">
            <h2 className="truncate text-[16px] font-semibold text-[var(--text)]">
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-0.5 truncate text-[13px] text-[var(--text-muted)]">
                {subtitle}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar acciones"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition active:bg-black/5 dark:active:bg-white/5"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-[var(--border)] overflow-y-auto overscroll-y-contain">
          {actions.map((action) => {
            const Icon = action.icon;
            const tone = action.tone ?? "default";
            return (
              <button
                key={action.id}
                type="button"
                disabled={action.disabled}
                onClick={() => {
                  onClose();
                  action.onClick();
                }}
                className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left transition active:bg-black/[0.03] disabled:opacity-40 dark:active:bg-white/[0.04]"
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 ${iconToneClasses[tone]}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-[15px] font-medium ${labelToneClasses[tone]}`}
                  >
                    {action.label}
                  </p>
                  {action.description ? (
                    <p className="truncate text-[12.5px] text-[var(--text-muted)]">
                      {action.description}
                    </p>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
}
