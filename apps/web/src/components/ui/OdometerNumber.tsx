"use client";

import { useEffect, useState } from "react";

export interface OdometerNumberProps {
  value: number;
  suffix?: string;
  className?: string;
}

const DIGITOS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function OdometerNumber({
  value,
  suffix = "",
  className = ""
}: OdometerNumberProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const texto = `${Number.isFinite(value) ? value : 0}${suffix}`;

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className}`}
      aria-label={texto}
    >
      {texto.split("").map((char, idx) => {
        const esDigito = char >= "0" && char <= "9";
        if (!esDigito) {
          return (
            <span key={`static-${idx}`} aria-hidden="true">
              {char}
            </span>
          );
        }
        const digit = Number(char);
        const offset = mounted ? digit * 10 : 0;
        return (
          <span
            key={`digit-${idx}`}
            aria-hidden="true"
            className="relative inline-block h-[1.15em] overflow-hidden align-bottom leading-[1.15]"
          >
            <span
              className="flex flex-col transition-transform duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{ transform: `translateY(-${offset}%)` }}
            >
              {DIGITOS.map((d) => (
                <span key={d} className="block h-[1.15em] leading-[1.15]">
                  {d}
                </span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
