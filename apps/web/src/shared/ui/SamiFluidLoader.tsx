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
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#F7F5F0] p-6 transition-colors dark:bg-[#141514]"
    >
      <style>{`
        @keyframes samiHaloRotate {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes samiWaterRipple {
          0% {
            transform: scale(0.76);
            opacity: 0;
          }
          18% {
            opacity: 0.48;
          }
          100% {
            transform: scale(1.58);
            opacity: 0;
          }
        }
        @keyframes samiLogoBreath {
          0%, 100% {
            transform: scale(0.97);
          }
          50% {
            transform: scale(1.03);
          }
        }
        @keyframes samiAmbientGlow {
          0%, 100% {
            transform: scale(0.95);
            opacity: 0.35;
          }
          50% {
            transform: scale(1.08);
            opacity: 0.62;
          }
        }
        @keyframes samiTextShimmer {
          0% {
            transform: translateX(-120%);
          }
          100% {
            transform: translateX(220%);
          }
        }
        .sami-halo-ring {
          background: conic-gradient(
            from 0deg,
            transparent 0deg,
            rgba(0, 90, 112, 0.15) 65deg,
            #005A70 140deg,
            #3BA3A8 215deg,
            #E07A38 275deg,
            rgba(224, 122, 56, 0.1) 325deg,
            transparent 360deg
          );
          -webkit-mask: radial-gradient(
            farthest-side,
            transparent calc(100% - 2px),
            #000 calc(100% - 1.5px)
          );
          mask: radial-gradient(
            farthest-side,
            transparent calc(100% - 2px),
            #000 calc(100% - 1.5px)
          );
          animation: samiHaloRotate 3.4s linear infinite;
          will-change: transform;
        }
        .sami-ripple {
          border: 1px solid rgba(59, 163, 168, 0.42);
          animation: samiWaterRipple 3.2s cubic-bezier(0.22, 1, 0.36, 1) infinite;
          will-change: transform, opacity;
        }
        .sami-ripple-delay-1 {
          border-color: rgba(0, 90, 112, 0.32);
          animation-delay: 1.05s;
        }
        .sami-ripple-delay-2 {
          border-color: rgba(224, 122, 56, 0.24);
          animation-delay: 2.1s;
        }
        .sami-logo-breath {
          animation: samiLogoBreath 3.6s ease-in-out infinite;
          will-change: transform;
        }
        .sami-ambient-glow {
          background: radial-gradient(
            circle,
            rgba(59, 163, 168, 0.28) 0%,
            rgba(0, 90, 112, 0.14) 48%,
            transparent 72%
          );
          animation: samiAmbientGlow 3.6s ease-in-out infinite;
          will-change: transform, opacity;
        }
        .sami-shimmer-sweep {
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.65) 50%,
            transparent 100%
          );
          animation: samiTextShimmer 2.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
          will-change: transform;
        }
        .dark .sami-shimmer-sweep {
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.22) 50%,
            transparent 100%
          );
        }
        @media (prefers-reduced-motion: reduce) {
          .sami-halo-ring,
          .sami-ripple,
          .sami-logo-breath,
          .sami-ambient-glow,
          .sami-shimmer-sweep {
            animation: none !important;
          }
          .sami-ripple {
            opacity: 0;
          }
        }
      `}</style>

      <div className="relative flex h-36 w-36 items-center justify-center">
        {/* Resplandor ambiental suave */}
        <div
          aria-hidden="true"
          className="sami-ambient-glow pointer-events-none absolute inset-1 rounded-full"
        />

        {/* Ondas concéntricas líquidas ("Río de Vida") */}
        <span
          aria-hidden="true"
          className="sami-ripple pointer-events-none absolute inset-3 rounded-full"
        />
        <span
          aria-hidden="true"
          className="sami-ripple sami-ripple-delay-1 pointer-events-none absolute inset-3 rounded-full"
        />
        <span
          aria-hidden="true"
          className="sami-ripple sami-ripple-delay-2 pointer-events-none absolute inset-3 rounded-full"
        />

        {/* Halo fino rotativo con conic-gradient + máscara CSS */}
        <div
          aria-hidden="true"
          className="sami-halo-ring pointer-events-none absolute inset-5 rounded-full"
        />

        {/* Contenedor orgánico del logo */}
        <div className="sami-logo-breath relative z-10 flex h-[86px] w-[86px] items-center justify-center overflow-hidden rounded-full bg-white/90 shadow-[0_8px_30px_rgba(0,90,112,0.14)] ring-1 ring-black/5 backdrop-blur-sm dark:bg-[#1C1E1D]/90 dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)] dark:ring-white/10">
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
                    : "h-full w-full bg-white object-contain p-2.5"
              }
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#005A70] text-lg font-bold tracking-tight text-white">
              RV
            </div>
          )}
        </div>
      </div>

      {/* Tipografía limpia con shimmer sutil acelerado por GPU */}
      <div className="relative mt-5 overflow-hidden px-2 py-0.5">
        <p className="text-[14px] font-medium tracking-[-0.01em] text-[#5B5850] dark:text-[#A8A49B]">
          {mensaje}
        </p>
        <div
          aria-hidden="true"
          className="sami-shimmer-sweep pointer-events-none absolute inset-y-0 left-0 w-1/2"
        />
      </div>
    </div>
  );
}
