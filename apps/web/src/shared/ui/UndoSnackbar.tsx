"use client";

import { RotateCcw } from "lucide-react";
import { useEffect } from "react";

export interface UndoSnackbarProps {
  open: boolean;
  message: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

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
      className="fixed bottom-24 left-4 right-4 z-50 mx-auto max-w-xl overflow-hidden rounded-2xl border border-[#2B2E2C] bg-[#1C1B18] text-[#F3F2EE] shadow-lg lg:bottom-6"
    >
      <div className="flex flex-col justify-between gap-3 px-5 py-3.5 sm:flex-row sm:items-center">
        <p className="text-[15px] font-medium text-white">{message}</p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onUndo}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Deshacer</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex min-h-[42px] items-center rounded-xl border border-white/20 px-3 text-sm font-medium text-white/90 hover:bg-white/10"
          >
            Listo
          </button>
        </div>
      </div>

      <div className="h-1 w-full bg-white/15">
        <div
          className="sami-animate-progress h-full w-full bg-[#33A1A6]"
          style={{ animationDuration: `${durationMs}ms` }}
        />
      </div>
    </div>
  );
}
