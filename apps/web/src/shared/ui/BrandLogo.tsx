"use client";

import { useState } from "react";

export interface BrandLogoProps {
  variant?: "circular" | "horizontal";
  theme?: "light" | "dark";
}

export function BrandLogo({
  variant = "horizontal",
  theme = "dark"
}: BrandLogoProps) {
  const [imageError, setImageError] = useState(false);

  const src =
    variant === "circular"
      ? "/images/logo-riodevida-circular.png"
      : "/images/logo-riodevida-horizontal.png";

  const titleColor = theme === "dark" ? "text-white" : "text-[#005A70]";
  const subtitleColor =
    theme === "dark" ? "text-white/85" : "text-slate-600";

  if (!imageError) {
    return (
      <div className="flex items-center gap-3">
        <img
          src={src}
          alt="Iglesia Río de Vida (Río II)"
          onError={() => setImageError(true)}
          className={
            variant === "circular"
              ? "h-12 w-12 rounded-full object-cover ring-2 ring-brand-teal"
              : "h-12 w-auto max-w-[220px] object-contain"
          }
        />
        {variant === "circular" ? (
          <div className="leading-tight">
            <p className={`text-lg font-bold ${titleColor}`}>Río de Vida</p>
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
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-teal text-lg font-extrabold text-white shadow-sm ring-2 ring-brand-amber/70"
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
