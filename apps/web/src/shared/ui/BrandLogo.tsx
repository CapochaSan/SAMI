"use client";

import { useState } from "react";

export interface BrandLogoProps {
  variant?: "sidebar" | "login" | "circular" | "horizontal";
  theme?: "light" | "dark" | "auto";
}

/**
 * Emblema institucional calco de SAAC:
 * Cuadrado redondeado en Teal Petróleo (#005A70) con isotipo blanco de "Río de Vida".
 */
export function BrandLogo({ variant = "sidebar" }: BrandLogoProps) {
  const [imgError, setImgError] = useState(false);

  if (variant === "login" || variant === "horizontal") {
    return (
      <div className="flex flex-col items-center text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#005A70] p-2 shadow-saac">
          {!imgError ? (
            <img
              src="/images/logo-riodevida-blanco.png"
              alt="Iglesia Río de Vida"
              onError={() => setImgError(true)}
              className="h-full w-full object-contain"
            />
          ) : (
            <span className="text-lg font-bold text-white">RV</span>
          )}
        </div>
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
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#005A70] p-1.5">
        {!imgError ? (
          <img
            src="/images/logo-riodevida-blanco.png"
            alt="SAMI · Iglesia Río de Vida"
            onError={() => setImgError(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-xs font-bold text-white">RV</span>
        )}
      </div>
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
