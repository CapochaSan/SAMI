"use client";

import { useState } from "react";

export interface BrandLogoProps {
  variant?: "circular" | "horizontal";
  theme?: "light" | "dark" | "auto";
}

export function BrandLogo({
  variant = "horizontal",
  theme = "auto"
}: BrandLogoProps) {
  const [imageError, setImageError] = useState(false);

  const src =
    variant === "circular"
      ? "/images/logo-riodevida-circular.png"
      : "/images/logo-riodevida-horizontal.png";

  const titleColor =
    theme === "dark"
      ? "text-white"
      : theme === "light"
        ? "text-[#005A70]"
        : "text-[#005A70] dark:text-[#F4F4F5]";

  const subtitleColor =
    theme === "dark"
      ? "text-white/85"
      : theme === "light"
        ? "text-[#57534E]"
        : "text-[#57534E] dark:text-stone-300";

  if (!imageError) {
    return (
      <div className="flex items-center gap-3">
        <img
          src={src}
          alt="Iglesia Río de Vida (Río II)"
          onError={() => setImageError(true)}
          className={
            variant === "circular"
              ? "h-11 w-11 rounded-full object-cover ring-2 ring-brand-teal/60"
              : "h-12 w-auto max-w-[220px] object-contain"
          }
        />
        {variant === "circular" ? (
          <div className="leading-tight">
            <p className={`text-lg font-bold tracking-tight ${titleColor}`}>
              Río de Vida
            </p>
            <p className={`text-sm font-medium ${subtitleColor}`}>
              SAMI · Río II
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <div
        aria-hidden="true"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-petrol text-base font-extrabold text-white ring-2 ring-brand-teal/70"
      >
        RV
      </div>
      <div className="leading-tight">
        <p className={`text-lg font-extrabold tracking-tight ${titleColor}`}>
          Iglesia Río de Vida
        </p>
        <p className={`text-sm font-medium ${subtitleColor}`}>
          SAMI · Río II
        </p>
      </div>
    </div>
  );
}
