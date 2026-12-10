"use client";

import { ReactNode, useEffect } from "react";

export interface BottomSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Patrón adaptativo:
 * - Móvil (< 1024px): hoja deslizable inferior con manija táctil.
 * - Desktop (>= 1024px): modal centrado.
 * Backdrop con glassmorphism controlado (backdrop-blur-md); superficie interna 100% sólida.
 */
export function BottomSheet({
  open,
  title,
  subtitle,
  onClose,
  children
}: BottomSheetProps) {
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

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bottom-sheet-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 backdrop-blur-md lg:items-center lg:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="sami-animate-sheet max-h-[90vh] w-full overflow-y-auto rounded-t-3xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120] lg:max-w-xl lg:rounded-2xl lg:p-8">
        {/* Manija visual móvil */}
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-stone-300 dark:bg-stone-600 lg:hidden"
        />

        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2
              id="bottom-sheet-title"
              className="text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5]"
            >
              {title}
            </h2>
            {subtitle ? (
              <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                {subtitle}
              </p>
            ) : null}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] px-3.5 text-base font-semibold text-[#57534E] transition hover:bg-stone-100 dark:border-[#2E3331] dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <span aria-hidden="true">✕</span>
            <span>Cerrar</span>
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
