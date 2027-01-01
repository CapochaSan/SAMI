"use client";

import { useEffect, useState } from "react";
import { BRAND_LOGO_OPTIONS, useTheme } from "../theme/ThemeProvider";

export interface BrandLogoStatusBadge {
  label: string;
  tone: "active" | "demo";
  tooltip: string;
}

export interface BrandLogoProps {
  variant?: "sidebar" | "login" | "circular" | "horizontal";
  theme?: "light" | "dark" | "auto";
  collapsed?: boolean;
  statusBadge?: BrandLogoStatusBadge;
}

/**
 * Emblema institucional configurable entre los logos oficiales precargados
 * de Iglesia Río de Vida (Río II), tanto para Login como para el Sidebar.
 */
export function BrandLogo({
  variant = "sidebar",
  collapsed = false,
  statusBadge
}: BrandLogoProps) {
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
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#005A70] p-2.5 shadow-saac [@media(max-height:760px)]:h-12 [@media(max-height:760px)]:w-12 [@media(max-height:760px)]:p-2">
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
          <div className="h-16 w-16 overflow-hidden rounded-full shadow-saac sm:h-20 sm:w-20 [@media(max-height:760px)]:h-12 [@media(max-height:760px)]:w-12">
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
          <div className="flex h-16 items-center justify-center rounded-2xl border border-[#E6E3DC] bg-white px-5 py-2.5 shadow-saac sm:h-20 [@media(max-height:760px)]:h-12 [@media(max-height:760px)]:px-3 [@media(max-height:760px)]:py-1.5">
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

        <h1 className="mt-3 text-xl font-bold tracking-tight text-[#1C1B18] sm:text-[22px] dark:text-[#F3F2EE] [@media(max-height:760px)]:mt-2 [@media(max-height:760px)]:text-lg">
          SAMI · Río de Vida
        </h1>
        <p className="mt-1 text-xs text-[#6E6B63] sm:text-sm dark:text-[#9E9B93] [@media(max-height:760px)]:mt-0.5">
          Software de Administración de Miembros para Iglesias
        </p>
      </div>
    );
  }

  const statusDotClass =
    statusBadge?.tone === "demo" ? "bg-amber-500" : "bg-emerald-500";

  const logoGraphic =
    option.estilo === "isotipo_blanco" ? (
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
      <div
        className={`shrink-0 overflow-hidden rounded-full ${
          collapsed ? "h-9 w-9" : "h-9 w-9"
        }`}
      >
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
      <div
        className={`flex shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-white px-1.5 py-1 ${
          collapsed ? "h-9 w-9" : "h-9 w-12"
        }`}
      >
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
    );

  if (collapsed) {
    return (
      <div
        className="relative flex shrink-0 items-center justify-center"
        title={
          statusBadge
            ? `SAMI · ${statusBadge.label} — ${statusBadge.tooltip}`
            : "SAMI · Iglesia Río de Vida"
        }
      >
        {logoGraphic}
        {statusBadge ? (
          <span
            aria-label={statusBadge.label}
            className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#F7F5F0] dark:ring-[#141514] ${statusDotClass}`}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {logoGraphic}

      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[15px] font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            SAMI
          </p>
          {statusBadge ? (
            <span
              title={statusBadge.tooltip}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tracking-wide ${
                statusBadge.tone === "demo"
                  ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]"
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`}
              />
              {statusBadge.label}
            </span>
          ) : null}
        </div>
        <p className="truncate text-[11.5px] font-medium text-[#78746C] dark:text-[#9E9B93]">
          {statusBadge?.tone === "demo" ? "Modo Tutorial" : "Iglesia Río de Vida"}
        </p>
      </div>
    </div>
  );
}
