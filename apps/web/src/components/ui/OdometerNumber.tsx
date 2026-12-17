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
      className={`inline-flex items-baseline align-bottom leading-none tabular-nums ${className}`}
      aria-label={texto}
    >
      {texto.split("").map((char, idx) => {
        const esDigito = char >= "0" && char <= "9";
        if (!esDigito) {
          return (
            <span key={`static-${idx}`} aria-hidden="true" className="leading-none">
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
            style={{ height: "1em", overflow: "hidden" }}
            className="relative inline-block h-[1em] overflow-hidden align-top leading-none"
          >
            <span
              className="flex flex-col transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{ transform: `translateY(-${offset}%)` }}
            >
              {DIGITOS.map((d) => (
                <span
                  key={d}
                  style={{ height: "1em", lineHeight: "1em" }}
                  className="flex h-[1em] shrink-0 items-center justify-center leading-[1em]"
                >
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
