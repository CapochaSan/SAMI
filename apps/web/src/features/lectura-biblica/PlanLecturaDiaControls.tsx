"use client";

import { Check, Minus } from "lucide-react";
import type { ProgresoDiaLecturaDto } from "../../shared/contracts";
import { contarPasajesLeidos } from "./usePlanLectura";

export interface PlanLecturaDiaControlsProps {
  pasajeNt: string;
  pasajeAt: string;
  pasajeComplementario: string;
  progreso: ProgresoDiaLecturaDto;
  onToggleDia: () => void;
  onTogglePasaje: (pasaje: "NT" | "AT" | "COMPLEMENTARIO") => void;
  compact?: boolean;
  ariaPrefix?: string;
}

export function PlanLecturaDiaControls({
  pasajeNt,
  pasajeAt,
  pasajeComplementario,
  progreso,
  onToggleDia,
  onTogglePasaje,
  compact = false,
  ariaPrefix = "Lectura"
}: PlanLecturaDiaControlsProps) {
  const count = contarPasajesLeidos(progreso);
  const esCompleto = progreso.estado === "COMPLETO";
  const esParcial = progreso.estado === "PARCIAL";

  const chips: Array<{
    key: "NT" | "AT" | "COMPLEMENTARIO";
    etiqueta: string;
    pasaje: string;
    leido: boolean;
  }> = [
    { key: "NT", etiqueta: "NT", pasaje: pasajeNt, leido: progreso.ntLeido },
    { key: "AT", etiqueta: "AT", pasaje: pasajeAt, leido: progreso.atLeido },
    {
      key: "COMPLEMENTARIO",
      etiqueta: "Comp.",
      pasaje: pasajeComplementario,
      leido: progreso.complementarioLeido
    }
  ];

  return (
    <div className="flex items-start gap-2.5">
      <button
        type="button"
        onClick={onToggleDia}
        aria-pressed={esCompleto}
        aria-label={
          esCompleto
            ? `${ariaPrefix}: completado (3/3). Tocá para desmarcar el día`
            : esParcial
              ? `${ariaPrefix}: progreso parcial (${count}/3). Tocá para completar el día`
              : `${ariaPrefix}: pendiente (0/3). Tocá para marcar todo leído`
        }
        className={`mt-0.5 flex min-h-[40px] min-w-[40px] shrink-0 flex-col items-center justify-center rounded-xl border transition active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] ${
          esCompleto
            ? "border-[#2F6B5D] bg-[#2F6B5D] text-white dark:border-[#3D8B78] dark:bg-[#2F6B5D]"
            : esParcial
              ? "border-[#0F4C5C]/50 bg-[#0F4C5C]/10 text-[#0F4C5C] dark:border-[#7DD3DF]/50 dark:bg-[#0F4C5C]/30 dark:text-[#7DD3DF]"
              : "border-[#D6CFC2] bg-[#FCFBF8] text-[#6E675C] hover:border-[#0F4C5C]/60 dark:border-[#3A352E] dark:bg-[#23201C] dark:text-[#A39C90]"
        }`}
      >
        {esCompleto ? (
          <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
        ) : esParcial ? (
          <>
            <Minus className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
            <span className="text-[10px] font-bold leading-none tabular-nums">
              {count}/3
            </span>
          </>
        ) : (
          <span className="text-[10px] font-semibold leading-none tabular-nums opacity-75">
            0/3
          </span>
        )}
      </button>

      <div
        className={`flex min-w-0 flex-1 flex-wrap ${compact ? "gap-1.5" : "gap-2"}`}
      >
        {chips.map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => onTogglePasaje(chip.key)}
            aria-pressed={chip.leido}
            aria-label={`${chip.pasaje} (${chip.leido ? "leído" : "pendiente"})`}
            className={`inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-xl border px-2.5 py-1 text-left text-[13px] font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] ${
              chip.leido
                ? "border-[#2F6B5D]/35 bg-[#2F6B5D]/12 text-[#235247] dark:border-[#4CA38E]/40 dark:bg-[#2F6B5D]/25 dark:text-[#9FE0D0]"
                : "border-[#DDD6C8] bg-[#FCFBF8] text-[#1C1A17] hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
            }`}
          >
            <span
              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition ${
                chip.leido
                  ? "border-[#2F6B5D] bg-[#2F6B5D] text-white"
                  : "border-[#C7BFAE] bg-transparent dark:border-[#4A443B]"
              }`}
            >
              {chip.leido ? (
                <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
              ) : null}
            </span>
            <span
              className={`truncate tabular-nums ${
                chip.leido ? "line-through opacity-80" : ""
              }`}
            >
              {chip.pasaje}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
