"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export interface SamiMobileEdgeGlowProps {
  active: boolean;
  fadeDurationMs?: number;
}

/**
 * Resplandor perimetral full-bleed (GPU-accelerated conic-gradient + máscara exclude/xor)
 * montado vía portal en `document.body` para envolver toda la pantalla curva en iPhone PWA
 * sin cortes rectos por `safe-area`, `overflow: hidden` ni `transform` de ancestros.
 */
export function SamiMobileEdgeGlow({
  active,
  fadeDurationMs = 300
}: SamiMobileEdgeGlowProps) {
  const [isClient, setIsClient] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isClient) return;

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
  }, [active, fadeDurationMs, isClient]);

  if (!isClient || !mounted) return null;

  return createPortal(
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9999] overflow-hidden transition-opacity ease-out md:hidden ${
        visible ? "opacity-100" : "opacity-0"
      }`}
      style={{ transitionDuration: `${fadeDurationMs}ms` }}
    >
      <div className="sami-edge-halo-wrap">
        <div className="sami-edge-layer-halo">
          <div className="sami-edge-spinner sami-edge-spinner--halo" />
        </div>
      </div>
      <div className="sami-edge-layer-ring">
        <div className="sami-edge-spinner" />
      </div>
    </div>,
    document.body
  );
}
