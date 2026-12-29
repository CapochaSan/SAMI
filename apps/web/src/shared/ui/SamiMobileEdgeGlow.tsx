"use client";

import { useEffect, useState } from "react";

export interface SamiMobileEdgeGlowProps {
  active: boolean;
  fadeDurationMs?: number;
}

/**
 * Resplandor ambiental inferior minimalista (Bottom Ambient Glow) para el Splash Screen
 * mobile de SAMI. Se extiende hasta `bottom: 0` (detrás del home indicator de iOS) y deja
 * la parte superior completamente limpia y sólida coincidiendo con el `theme-color` activo.
 */
export function SamiMobileEdgeGlow({
  active,
  fadeDurationMs = 300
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
    }, fadeDurationMs + 20);
    return () => window.clearTimeout(timer);
  }, [active, fadeDurationMs]);

  if (!mounted) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-0 h-[32vh] overflow-visible transition-opacity ease-out md:hidden ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      style={{ transitionDuration: `${fadeDurationMs}ms` }}
    >
      <div className="sami-bottom-ambient-wash" />
    </div>
  );
}
