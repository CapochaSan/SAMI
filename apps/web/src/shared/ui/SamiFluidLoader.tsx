"use client";

import { useEffect, useState } from "react";
import { BRAND_LOGO_OPTIONS, useTheme } from "../theme/ThemeProvider";

interface SamiFluidLoaderProps {
  mensaje?: string;
}

export function SamiFluidLoader({
  mensaje = "Cargando Iglesia Río de Vida..."
}: SamiFluidLoaderProps) {
  const { loginLogoId } = useTheme();
  const [imgError, setImgError] = useState(false);

  const option =
    BRAND_LOGO_OPTIONS.find((o) => o.id === loginLogoId) ??
    BRAND_LOGO_OPTIONS.find((o) => o.estilo === "circular") ??
    BRAND_LOGO_OPTIONS[0]!;

  useEffect(() => {
    setImgError(false);
  }, [option.src]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={mensaje}
      className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F0] p-6 transition-colors dark:bg-[#141514]"
    >
      <style>{`
        @keyframes samiSpinClockwise {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes samiSpinCounter {
          0% { transform: rotate(360deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes samiLogoMorph {
          0%, 100% {
            transform: scale(1);
            opacity: 1;
            filter: blur(0px);
          }
          35%, 65% {
            transform: scale(0.84);
            opacity: 0.42;
            filter: blur(0.6px);
          }
        }
        @keyframes samiOuterPulse {
          0%, 100% {
            stroke-dashoffset: 195;
            opacity: 0.25;
          }
          35%, 65% {
            stroke-dashoffset: 48;
            opacity: 1;
          }
        }
        @keyframes samiAccentOrbit {
          0%, 100% {
            stroke-dashoffset: 160;
            opacity: 0.2;
          }
          35%, 65% {
            stroke-dashoffset: 38;
            opacity: 0.95;
          }
        }
        .sami-ring-cw {
          transform-origin: 60px 60px;
          animation: samiSpinClockwise 1.35s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .sami-ring-ccw {
          transform-origin: 60px 60px;
          animation: samiSpinCounter 1.9s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
        }
        .sami-logo-core {
          animation: samiLogoMorph 2.8s ease-in-out infinite;
        }
        .sami-arc-teal {
          stroke-dasharray: 220;
          animation: samiOuterPulse 2.8s ease-in-out infinite;
        }
        .sami-arc-orange {
          stroke-dasharray: 180;
          animation: samiAccentOrbit 2.8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .sami-ring-cw,
          .sami-ring-ccw,
          .sami-logo-core,
          .sami-arc-teal,
          .sami-arc-orange {
            animation: none !important;
          }
        }
      `}</style>

      <div className="relative flex h-32 w-32 items-center justify-center">
        {/* Anillos fluidos exteriores en SVG (Petróleo, Turquesa y Naranja) */}
        <svg
          viewBox="0 0 120 120"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Arco fluido principal */}
          <g className="sami-ring-cw">
            <circle
              cx="60"
              cy="60"
              r="50"
              fill="none"
              stroke="#005A70"
              strokeWidth="4.2"
              strokeLinecap="round"
              className="sami-arc-teal"
            />
            <circle
              cx="60"
              cy="60"
              r="45"
              fill="none"
              stroke="#3BA3A8"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeDasharray="65 215"
            />
            <circle cx="108" cy="46" r="2.2" fill="#3BA3A8" />
          </g>

          {/* Arco fluido secundario en contra-rotación */}
          <g className="sami-ring-ccw">
            <circle
              cx="60"
              cy="60"
              r="54"
              fill="none"
              stroke="#E07A38"
              strokeWidth="2.3"
              strokeLinecap="round"
              className="sami-arc-orange"
            />
            <circle cx="23" cy="96" r="1.8" fill="#E07A38" />
          </g>
        </svg>

        {/* Logo real de Iglesia Río de Vida en el centro */}
        <div className="sami-logo-core relative z-10 flex h-[84px] w-[84px] items-center justify-center overflow-hidden rounded-full shadow-saac">
          {!imgError ? (
            <img
              src={option.src}
              alt={`Logo de Iglesia Río de Vida (${option.nombre})`}
              decoding="async"
              onError={() => setImgError(true)}
              className={
                option.estilo === "circular"
                  ? "h-full w-full object-cover"
                  : option.estilo === "isotipo_blanco"
                    ? "h-full w-full bg-[#005A70] object-contain p-3.5"
                    : "h-full w-full border border-[#E6E3DC] bg-white object-contain p-2.5"
              }
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#005A70] text-lg font-bold text-white">
              RV
            </div>
          )}
        </div>
      </div>

      <p className="mt-5 text-[15px] font-medium tracking-tight text-[#6E6B63] dark:text-[#9E9B93]">
        {mensaje}
      </p>
    </div>
  );
}
