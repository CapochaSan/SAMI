"use client";

import { useEffect } from "react";

export interface CelebrationFeedbackProps {
  visible: boolean;
  message: string;
  onComplete?: () => void;
}

const PARTICLES = [
  { left: "10%", delay: "0ms", color: "#005A70" },
  { left: "22%", delay: "120ms", color: "#F28C1B" },
  { left: "34%", delay: "60ms", color: "#33A1A6" },
  { left: "48%", delay: "180ms", color: "#F28C1B" },
  { left: "62%", delay: "90ms", color: "#005A70" },
  { left: "74%", delay: "150ms", color: "#33A1A6" },
  { left: "86%", delay: "40ms", color: "#F28C1B" }
];

/**
 * Celebración sutil no bloqueante (pointer-events-none) al promover a miembro o registrar visitante.
 * Respeta prefers-reduced-motion mediante globals.css.
 */
export function CelebrationFeedback({
  visible,
  message,
  onComplete
}: CelebrationFeedbackProps) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      onComplete?.();
    }, 3200);
    return () => clearTimeout(timer);
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center px-4"
    >
      <div className="relative w-full max-w-lg overflow-visible">
        {PARTICLES.map((p, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="sami-animate-confetti absolute -top-2 h-3 w-3 rounded-sm"
            style={{
              left: p.left,
              animationDelay: p.delay,
              backgroundColor: p.color
            }}
          />
        ))}

        <div className="rounded-2xl border-2 border-brand-teal bg-white px-5 py-4 text-center shadow-lg dark:bg-[#1E2120]">
          <p className="text-lg font-bold text-brand-petrol dark:text-brand-teal">
            🎉 {message}
          </p>
        </div>
      </div>
    </div>
  );
}
