"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";

const LUCES = [
  { x: 4, y: 12, color: "#F59E0B", delay: "0s" },
  { x: 11, y: 17, color: "#DC2626", delay: "0.4s" },
  { x: 18, y: 14, color: "#10B981", delay: "0.8s" },
  { x: 25, y: 10, color: "#FBBF24", delay: "0.2s" },
  { x: 32, y: 16, color: "#EF4444", delay: "1.1s" },
  { x: 39, y: 15, color: "#FDE68A", delay: "0.6s" },
  { x: 46, y: 11, color: "#10B981", delay: "0.3s" },
  { x: 53, y: 17, color: "#F59E0B", delay: "0.9s" },
  { x: 60, y: 14, color: "#DC2626", delay: "0.5s" },
  { x: 67, y: 10, color: "#FBBF24", delay: "1.2s" },
  { x: 74, y: 16, color: "#10B981", delay: "0.1s" },
  { x: 81, y: 15, color: "#FDE68A", delay: "0.7s" },
  { x: 88, y: 11, color: "#EF4444", delay: "1.0s" },
  { x: 95, y: 15, color: "#F59E0B", delay: "0.4s" }
];

/**
 * Guirnalda sutil de lucecitas navideñas cálidas en el borde superior.
 * Solo visible cuando el tema activo es "navidad". Respeta prefers-reduced-motion.
 */
export function ChristmasLightsBar() {
  const { theme } = useTheme();
  if (theme !== "navidad") return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-40 h-7 overflow-hidden print:hidden"
    >
      <svg
        viewBox="0 0 100 24"
        preserveAspectRatio="none"
        className="h-full w-full"
      >
        <path
          d="M 0 6 Q 12 19, 25 8 T 50 9 T 75 8 T 100 10"
          fill="none"
          stroke="#165B43"
          strokeWidth="0.35"
          strokeOpacity="0.45"
        />
      </svg>

      {LUCES.map((luz, i) => (
        <span
          key={i}
          className="sami-christmas-bulb absolute block h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${luz.x}%`,
            top: `${luz.y}px`,
            backgroundColor: luz.color,
            boxShadow: `0 0 8px 1px ${luz.color}`,
            animationDelay: luz.delay
          }}
        />
      ))}
    </div>
  );
}

/**
 * Easter egg navideño interactivo: Estrella de Belén y silueta minimalista del Pesebre.
 * Al hacer clic despliega un mensaje navideño de Iglesia Río de Vida.
 */
export function NativityEasterEgg({ compact = false }: { compact?: boolean }) {
  const { theme } = useTheme();
  const [mostrarMensaje, setMostrarMensaje] = useState(false);

  if (theme !== "navidad") return null;

  return (
    <div className="print:hidden">
      <button
        type="button"
        onClick={() => setMostrarMensaje((v) => !v)}
        title="Tocá la estrella de Belén"
        className={`group flex w-full flex-col items-center rounded-xl border border-[#E8DEC8] bg-[#FFFDF8] text-center transition hover:border-[#C89223] ${
          compact ? "px-3 py-2.5" : "px-4 py-3"
        }`}
      >
        {/* Silueta minimalista: Estrella de Belén + Pesebre */}
        <svg
          viewBox="0 0 120 46"
          className="h-10 w-28"
          aria-hidden="true"
        >
          {/* Estrella de Belén */}
          <g className="sami-christmas-star">
            <path
              d="M60 3 L62 11 L70 13 L62 15 L60 23 L58 15 L50 13 L58 11 Z"
              fill="#C89223"
            />
            <circle cx="60" cy="13" r="1.8" fill="#FEF3C7" />
          </g>
          {/* Establo / techo del pesebre */}
          <path
            d="M30 42 L60 24 L90 42"
            fill="none"
            stroke="#165B43"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Suelo suave */}
          <line
            x1="22"
            y1="42"
            x2="98"
            y2="42"
            stroke="#C89223"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          {/* Pesebre central (cuna minimalista) */}
          <path
            d="M52 36 Q60 41 68 36"
            fill="none"
            stroke="#9F1239"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line x1="55" y1="38" x2="53" y2="42" stroke="#9F1239" strokeWidth="1.6" />
          <line x1="65" y1="38" x2="67" y2="42" stroke="#9F1239" strokeWidth="1.6" />
          {/* Siluetas discretas de María y José */}
          <circle cx="44" cy="34" r="2.2" fill="#165B43" />
          <path d="M41 42 Q44 36 47 42" fill="#165B43" />
          <circle cx="76" cy="33" r="2.3" fill="#165B43" />
          <path d="M73 42 Q76 35 79 42" fill="#165B43" />
        </svg>

        <p className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-[#165B43]">
          <Sparkles className="h-3 w-3 text-[#C89223]" aria-hidden="true" />
          <span>¡Feliz Navidad · Belén!</span>
        </p>

        {mostrarMensaje ? (
          <p className="mt-1.5 text-[11.5px] leading-snug text-[#6E6B63]">
            &ldquo;Hoy nos ha nacido un Salvador, que es Cristo el Señor.&rdquo;
            <span className="block font-semibold text-[#9F1239]">
              Lucas 2:11 · Iglesia Río de Vida
            </span>
          </p>
        ) : (
          <p className="text-[10.5px] text-[#78746C]">
            Tocá el pesebre para ver el mensaje
          </p>
        )}
      </button>
    </div>
  );
}
