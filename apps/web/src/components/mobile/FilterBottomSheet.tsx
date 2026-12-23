"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface FilterBottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  applyLabel?: string;
  clearLabel?: string;
  resultCount?: number;
  alwaysSheet?: boolean;
  onClose: () => void;
  onClear?: () => void;
  onApply?: () => void;
  children: ReactNode;
}

export function FilterBottomSheet({
  open,
  title,
  subtitle,
  applyLabel,
  clearLabel = "Limpiar",
  resultCount,
  alwaysSheet = false,
  onClose,
  onClear,
  onApply,
  children
}: FilterBottomSheetProps) {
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

  const computedApplyLabel =
    applyLabel ??
    (typeof resultCount === "number"
      ? `Ver resultados (${resultCount})`
      : "Aplicar");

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
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] ${
        alwaysSheet ? "" : "md:hidden"
      }`}
    >
      <div className="sami-animate-sheet flex max-h-[85dvh] w-full flex-col rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] pb-[max(env(safe-area-inset-bottom),16px)]">
        <div
          aria-hidden="true"
          className="mx-auto my-2.5 h-1 w-9 shrink-0 rounded-full bg-[var(--text-muted)]/30"
        />

        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-4 pb-3">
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
            aria-label="Cerrar filtros"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition active:bg-black/5 dark:active:bg-white/5"
          >
            <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto overscroll-y-contain px-4 py-4">
          {children}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-[var(--border)] px-4 pt-3">
          {onClear ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-[14px] font-semibold text-[var(--text)] transition active:scale-[0.98]"
            >
              {clearLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              if (onApply) onApply();
              onClose();
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-[#005A70] px-4 text-[14px] font-semibold tabular-nums text-white transition hover:bg-[#004657] active:scale-[0.98]"
          >
            {computedApplyLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
