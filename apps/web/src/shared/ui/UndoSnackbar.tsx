"use client";

import { useEffect } from "react";

export interface UndoSnackbarProps {
  open: boolean;
  message: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

/**
 * Barra flotante accesible con botón "Deshacer" y barra de progreso temporal (default 5s).
 */
export function UndoSnackbar({
  open,
  message,
  durationMs = 5000,
  onUndo,
  onDismiss
}: UndoSnackbarProps) {
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [open, durationMs, onDismiss]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-24 left-4 right-4 z-50 mx-auto max-w-xl overflow-hidden rounded-2xl border border-[#2E3331] bg-[#18181B] text-white shadow-xl lg:bottom-6"
    >
      <div className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center">
        <p className="text-base font-medium text-white">{message}</p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand-amber px-4 text-base font-bold text-white transition hover:opacity-90"
          >
            <span aria-hidden="true">↺</span>
            <span>Deshacer</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex min-h-[44px] items-center rounded-xl border border-white/25 px-3 text-base font-semibold text-white/90 hover:bg-white/10"
          >
            Listo
          </button>
        </div>
      </div>

      {/* Barra de progreso temporal */}
      <div className="h-1.5 w-full bg-white/15">
        <div
          className="sami-animate-progress h-full w-full bg-brand-teal"
          style={{ animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
}
