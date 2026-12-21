"use client";

import { CheckCircle2, X } from "lucide-react";
import { useEffect } from "react";

export interface CelebrationFeedbackProps {
  visible: boolean;
  title?: string;
  message: string;
  onComplete?: () => void;
}

/**
 * Toast / Snackbar moderno no invasivo para confirmaciones y bienvenida.
 * Auto-cierre a los 5 segundos y botón manual de cierre.
 */
export function CelebrationFeedback({
  visible,
  title = "Confirmado",
  message,
  onComplete
}: CelebrationFeedbackProps) {
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(() => {
      onComplete?.();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 sm:bottom-6"
    >
      <div className="flex items-start gap-3 rounded-2xl border border-[#E6E3DC] bg-white px-4 py-3.5 shadow-lg dark:border-[#2B2E2C] dark:bg-[#1C1F1D]">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#0F5C6E] dark:bg-[#0F2A30] dark:text-[#67C6D4]"
        >
          <CheckCircle2 className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {title}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6E6B63] dark:text-[#9E9B93]">
            {message}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onComplete?.()}
          aria-label="Cerrar aviso"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#6E6B63] transition hover:bg-[#F2EFE9] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#242725] dark:hover:text-[#F3F2EE]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
