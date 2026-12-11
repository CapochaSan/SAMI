"use client";

import { useEffect, useState } from "react";
import { BRAND_LOGO_OPTIONS, useTheme } from "../theme/ThemeProvider";

export interface BrandLogoProps {
  variant?: "sidebar" | "login" | "circular" | "horizontal";
  theme?: "light" | "dark" | "auto";
}

/**
 * Emblema institucional configurable entre los logos oficiales precargados
 * de Iglesia Río de Vida (Río II), tanto para Login como para el Sidebar.
 */
export function BrandLogo({ variant = "sidebar" }: BrandLogoProps) {
  const { loginLogoId, sidebarLogoId } = useTheme();
  const [imgError, setImgError] = useState(false);

  const esLogin = variant === "login" || variant === "horizontal";
  const selectedId = esLogin ? loginLogoId : sidebarLogoId;
  const option =
    BRAND_LOGO_OPTIONS.find((o) => o.id === selectedId) ??
    BRAND_LOGO_OPTIONS[0]!;

  useEffect(() => {
    setImgError(false);
  }, [option.src]);

  if (esLogin) {
    return (
      <div className="flex flex-col items-center text-center">
        {option.estilo === "isotipo_blanco" ? (
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#005A70] p-2.5 shadow-saac">
            {!imgError ? (
              <img
                src={option.src}
                alt={`Emblema de Iglesia Río de Vida (${option.nombre})`}
                decoding="async"
                onError={() => setImgError(true)}
                className="h-full w-full object-contain"
              />
            ) : (
              <span className="text-lg font-bold text-white">RV</span>
            )}
          </div>
        ) : option.estilo === "circular" ? (
          <div className="h-20 w-20 overflow-hidden rounded-full shadow-saac">
            {!imgError ? (
              <img
                src={option.src}
                alt={`Logo circular de Iglesia Río de Vida (${option.nombre})`}
                decoding="async"
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#005A70] text-lg font-bold text-white">
                RV
              </div>
            )}
          </div>
        ) : (
          <div className="flex h-20 items-center justify-center rounded-2xl border border-[#E6E3DC] bg-white px-5 py-2.5 shadow-saac">
            {!imgError ? (
              <img
                src={option.src}
                alt={`Logo horizontal de Iglesia Río de Vida (${option.nombre})`}
                decoding="async"
                onError={() => setImgError(true)}
                className="h-full max-w-[200px] object-contain"
              />
            ) : (
              <span className="text-lg font-bold text-[#005A70]">
                Río de Vida
              </span>
            )}
          </div>
        )}

        <h1 className="mt-4 text-[24px] font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
          SAMI · Río de Vida
        </h1>
        <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          Software de Administración de Miembros para Iglesias
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      {option.estilo === "isotipo_blanco" ? (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#005A70] p-1.5">
          {!imgError ? (
            <img
              src={option.src}
              alt={`Emblema institucional SAMI · Iglesia Río de Vida (${option.nombre})`}
              decoding="async"
              onError={() => setImgError(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs font-bold text-white">RV</span>
          )}
        </div>
      ) : option.estilo === "circular" ? (
        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full">
          {!imgError ? (
            <img
              src={option.src}
              alt={`Logo circular SAMI · Iglesia Río de Vida (${option.nombre})`}
              decoding="async"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#005A70] text-xs font-bold text-white">
              RV
            </div>
          )}
        </div>
      ) : (
        <div className="flex h-10 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-white px-1.5 py-1">
          {!imgError ? (
            <img
              src={option.src}
              alt={`Emblema institucional SAMI · Iglesia Río de Vida (${option.nombre})`}
              decoding="async"
              onError={() => setImgError(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-xs font-bold text-[#005A70]">RV</span>
          )}
        </div>
      )}

      <div className="min-w-0 leading-tight">
        <p className="truncate text-[15px] font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
          SAMI
        </p>
        <p className="truncate text-[12px] font-medium text-[#78746C] dark:text-[#9E9B93]">
          Iglesia Río de Vida
        </p>
      </div>
    </div>
  );
}
