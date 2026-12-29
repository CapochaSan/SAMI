"use client";

import { useEffect, useState } from "react";

export interface SamiMobileEdgeGlowProps {
  active: boolean;
  fadeDurationMs?: number;
}

/**
 * Resplandor perimetral editorial (CSS puro, sin librerías externas) para
 * acompañar la carga inicial en dispositivos móviles (`< md`).
 * Se desmonta limpiamente tras el fade-out para no consumir batería.
 */
export function SamiMobileEdgeGlow({
  active,
  fadeDurationMs = 500
}: SamiMobileEdgeGlowProps) {
  const [mounted, setMounted] = useState(active);
  const [visible, setVisible] = useState(active);

  useEffect(() => {
    if (active) {
      setMounted(true);
      const frame = window.requestAnimationFrame(() => {
        setVisible(true);
      });
      return () => window.cancelAnimationFrame(frame);
    }

    setVisible(false);
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, fadeDurationMs);
    return () => window.clearTimeout(timer);
  }, [active, fadeDurationMs]);

  if (!mounted) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[110] overflow-hidden transition-opacity ease-out md:hidden ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      style={{ transitionDuration: `${fadeDurationMs}ms` }}
    >
      <div className="sami-edge-glow-halo" />
      <div className="sami-edge-glow-ring" />
    </div>
  );
}
