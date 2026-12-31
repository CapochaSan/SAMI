"use client";

import { X } from "lucide-react";
import { ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  closeOnBackdropClick?: boolean;
  wide?: boolean;
  maxWidthClass?: string;
  stickyLayout?: boolean;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  maxHeightClass?: string;
  children: ReactNode;
}

export function BottomSheet({
  open,
  title,
  subtitle,
  onClose,
  closeOnBackdropClick = true,
  wide = false,
  maxWidthClass,
  stickyLayout = false,
  headerExtra,
  footer,
  maxHeightClass,
  children
}: BottomSheetProps) {
  const mouseDownEnBackdropRef = useRef(false);
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || !montado) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottom-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#1C1B18]/40 backdrop-blur-md lg:items-center lg:p-6"
      onMouseDown={(e) => {
        mouseDownEnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (
          closeOnBackdropClick &&
          e.target === e.currentTarget &&
          mouseDownEnBackdropRef.current
        ) {
          onClose();
        }
        mouseDownEnBackdropRef.current = false;
      }}
    >
      {stickyLayout ? (
        <div
          className={`sami-animate-sheet flex w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xl lg:rounded-2xl ${
            maxHeightClass ?? "max-h-[88dvh]"
          } ${maxWidthClass ?? (wide ? "lg:max-w-3xl" : "lg:max-w-xl")}`}
        >
          <div className="shrink-0 border-b border-[var(--border)] px-4 pb-3 pt-2.5">
            <div
              aria-hidden="true"
              className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-[var(--border)] lg:hidden"
            />
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2
                  id="bottom-sheet-title"
                  className="truncate text-[17px] font-semibold leading-tight tracking-tight text-[var(--text)]"
                >
                  {title}
                </h2>
                {subtitle ? (
                  <p className="mt-0.5 truncate text-[12px] text-[var(--text-muted)]">
                    {subtitle}
                  </p>
                ) : null}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[var(--surface-soft)] px-2.5 text-[13px] font-medium text-[var(--text)] transition hover:opacity-85"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Cerrar</span>
              </button>
            </div>
            {headerExtra}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-3">
            {children}
          </div>

          {footer ? (
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 pb-[max(env(safe-area-inset-bottom),12px)]">
              {footer}
            </div>
          ) : null}
        </div>
      ) : (
        <div
          className={`sami-animate-sheet max-h-[90vh] w-full overflow-x-hidden overflow-y-auto rounded-t-3xl border border-[#E6E3DC] bg-white p-6 pb-[max(env(safe-area-inset-bottom),24px)] shadow-xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D] lg:rounded-2xl lg:p-7 lg:pb-7 ${
            maxWidthClass ?? (wide ? "lg:max-w-3xl" : "lg:max-w-xl")
          }`}
        >
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-1 w-10 rounded-full bg-[#E6E3DC] dark:bg-[#2B2E2C] lg:hidden"
          />

          <div className="mb-5 flex items-start justify-between gap-4 border-b border-[#EFECE6] pb-4 dark:border-[#2B2E2C]">
            <div>
              <h2
                id="bottom-sheet-title"
                className="text-[20px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-1 text-[14px] text-[#6E6B63] dark:text-[#9E9B93]">
                  {subtitle}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E312F]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Cerrar</span>
            </button>
          </div>

          {children}
        </div>
      )}
    </div>,
    document.body
  );
}
