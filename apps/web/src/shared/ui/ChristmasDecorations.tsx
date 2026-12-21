"use client";

import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useTheme } from "../theme/ThemeProvider";

const LUCES = [
  { x: 3, color: "#D4A359", delay: "0s" },
  { x: 10, color: "#B85C5C", delay: "0.4s" },
  { x: 17, color: "#4D8B74", delay: "0.8s" },
  { x: 24, color: "#D4A359", delay: "0.2s" },
  { x: 31, color: "#B85C5C", delay: "1.1s" },
  { x: 38, color: "#4D8B74", delay: "0.6s" },
  { x: 45, color: "#D4A359", delay: "0.3s" },
  { x: 52, color: "#B85C5C", delay: "0.9s" },
  { x: 59, color: "#4D8B74", delay: "0.5s" },
  { x: 66, color: "#D4A359", delay: "1.2s" },
  { x: 73, color: "#B85C5C", delay: "0.1s" },
  { x: 80, color: "#4D8B74", delay: "0.7s" },
  { x: 87, color: "#D4A359", delay: "1.0s" },
  { x: 94, color: "#B85C5C", delay: "0.4s" }
];

const VERSICULOS_NAVIDAD = [
  {
    texto: "Hoy nos ha nacido un Salvador, que es Cristo el Señor.",
    cita: "Lucas 2:11"
  },
  {
    texto:
      "Porque un niño nos es nacido, hijo nos es dado; y se llamará Admirable, Consejero, Dios Fuerte, Príncipe de Paz.",
    cita: "Isaías 9:6"
  },
  {
    texto:
      "Y aquel Verbo fue hecho carne, y habitó entre nosotros, lleno de gracia y de verdad.",
    cita: "Juan 1:14"
  },
  {
    texto:
      "Y llamarán su nombre Emanuel, que traducido es: Dios con nosotros.",
    cita: "Mateo 1:23"
  }
] as const;

/**
 * Tira minimalista de luces navideñas anclada al borde superior absoluto (6px).
 * Solo visible cuando el tema activo es "navidad". No intercepta clics ni tapa modales/botones.
 */
export function ChristmasLightsBar() {
  const { theme } = useTheme();
  if (theme !== "navidad") return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-[25] h-[6px] overflow-hidden opacity-75 print:hidden"
    >
      <div className="h-[1px] w-full bg-[#165B43]/30" />
      {LUCES.map((luz, i) => (
        <span
          key={i}
          className="sami-christmas-bulb absolute top-[1.5px] block h-[4px] w-[4px] -translate-x-1/2 rounded-full"
          style={{
            left: `${luz.x}%`,
            backgroundColor: luz.color,
            boxShadow: `0 0 4px 0.5px ${luz.color}`,
            animationDelay: luz.delay
          }}
        />
      ))}
    </div>
  );
}

/**
 * Easter egg navideño interactivo: Estrella de Belén y silueta minimalista del Pesebre.
 * Al hacer clic rota entre 4 versículos navideños cortos con un destello sutil.
 */
export function NativityEasterEgg({ compact = false }: { compact?: boolean }) {
  const { theme } = useTheme();
  const [indiceVersiculo, setIndiceVersiculo] = useState<number | null>(null);
  const [destello, setDestello] = useState(false);

  if (theme !== "navidad") return null;

  const rotarVersiculo = () => {
    setIndiceVersiculo((prev) =>
      prev === null ? 0 : (prev + 1) % VERSICULOS_NAVIDAD.length
    );
    setDestello(true);
    window.setTimeout(() => setDestello(false), 380);
  };

  const versiculoActual =
    indiceVersiculo !== null ? VERSICULOS_NAVIDAD[indiceVersiculo] : null;

  return (
    <div className="print:hidden">
      <button
        type="button"
        onClick={rotarVersiculo}
        title="Tocá la estrella o el pesebre para rotar versículos"
        className={`group flex w-full flex-col items-center rounded-xl border bg-[#FFFDF8] text-center transition ${
          destello
            ? "border-[#C89223] ring-2 ring-[#C89223]/30"
            : "border-[#E8DEC8] hover:border-[#C89223]"
        } ${compact ? "px-3 py-2.5" : "px-4 py-3"}`}
      >
        {/* Silueta minimalista: Estrella de Belén + Pesebre */}
        <svg viewBox="0 0 120 46" className="h-10 w-28" aria-hidden="true">
          <g className="sami-christmas-star">
            <path
              d="M60 3 L62 11 L70 13 L62 15 L60 23 L58 15 L50 13 L58 11 Z"
              fill="#C89223"
            />
            <circle cx="60" cy="13" r="1.8" fill="#FEF3C7" />
          </g>
          <path
            d="M30 42 L60 24 L90 42"
            fill="none"
            stroke="#165B43"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="22"
            y1="42"
            x2="98"
            y2="42"
            stroke="#C89223"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M52 36 Q60 41 68 36"
            fill="none"
            stroke="#9F1239"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="55"
            y1="38"
            x2="53"
            y2="42"
            stroke="#9F1239"
            strokeWidth="1.6"
          />
          <line
            x1="65"
            y1="38"
            x2="67"
            y2="42"
            stroke="#9F1239"
            strokeWidth="1.6"
          />
          <circle cx="44" cy="34" r="2.2" fill="#165B43" />
          <path d="M41 42 Q44 36 47 42" fill="#165B43" />
          <circle cx="76" cy="33" r="2.3" fill="#165B43" />
          <path d="M73 42 Q76 35 79 42" fill="#165B43" />
        </svg>

        <p className="mt-1 flex items-center gap-1 text-[11.5px] font-semibold text-[#165B43]">
          <Sparkles
            className={`h-3 w-3 text-[#C89223] transition-transform ${
              destello ? "scale-125" : ""
            }`}
            aria-hidden="true"
          />
          <span>¡Feliz Navidad!</span>
        </p>

        {versiculoActual ? (
          <p className="mt-1.5 text-[11.5px] leading-snug text-[#6E6B63]">
            &ldquo;{versiculoActual.texto}&rdquo;
            <span className="mt-0.5 block font-semibold text-[#9F1239]">
              {versiculoActual.cita} · Tocá para ver otro
            </span>
          </p>
        ) : (
          <p className="text-[10.5px] text-[#78746C]">
            Tocá el pesebre para ver un versículo
          </p>
        )}
      </button>
    </div>
  );
}
