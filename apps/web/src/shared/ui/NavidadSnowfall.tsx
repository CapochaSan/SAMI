"use client";

import { useTheme } from "../theme/ThemeProvider";

interface CopoNieve {
  left: number;
  size: number;
  opacity: number;
  duration: number;
  delay: number;
  drift: number;
}

// 26 copos determinísticos para evitar mismatch de hidratación SSR
const COPOS_NIEVE: CopoNieve[] = Array.from({ length: 26 }, (_, i) => ({
  left: (i * 37 + 5) % 98,
  size: 3 + (i % 4),
  opacity: Number((0.35 + (i % 5) * 0.05).toFixed(2)),
  duration: 11 + (i % 7) * 1.8,
  delay: -((i * 1.7) % 16),
  drift: (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6)
}));

/**
 * Efecto de nieve sutil para el tema Navidad.
 * Respeta prefers-reduced-motion y el toggle opcional en Configuración.
 */
export function NavidadSnowfall() {
  const { theme, nieveNavidad } = useTheme();

  if (theme !== "navidad" || !nieveNavidad) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="sami-snowfall pointer-events-none fixed inset-0 z-10 overflow-hidden print:hidden"
    >
      {COPOS_NIEVE.map((copo, idx) => (
        <span
          key={idx}
          className="sami-snowflake absolute -top-3 rounded-full bg-[#DCE6E9] dark:bg-white"
          style={{
            left: `${copo.left}%`,
            width: `${copo.size}px`,
            height: `${copo.size}px`,
            opacity: copo.opacity,
            animationDuration: `${copo.duration}s`,
            animationDelay: `${copo.delay}s`,
            ["--snow-drift" as string]: `${copo.drift}px`
          }}
        />
      ))}
    </div>
  );
}
