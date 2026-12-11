"use client";

import { ClipboardEvent, KeyboardEvent, useRef } from "react";

export interface OtpCodeInputProps {
  value: string;
  onChange: (nuevoValor: string) => void;
  disabled?: boolean;
}

const POSICIONES = [0, 1, 2, 3, 4, 5];

/**
 * 6 casillas grandes (48x56px) con auto-avance y soporte de pegado directo (Ctrl+V).
 */
export function OtpCodeInput({
  value,
  onChange,
  disabled = false
}: OtpCodeInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digitos = POSICIONES.map((idx) => value[idx] ?? "");

  function actualizarPosicion(idx: number, raw: string) {
    const soloDigito = raw.replace(/\D/g, "").slice(-1);
    const copia = [...digitos];
    copia[idx] = soloDigito;
    onChange(copia.join(""));

    if (soloDigito && idx < 5) {
      refs.current[idx + 1]?.focus();
    }
  }

  function manejarKeyDown(idx: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digitos[idx] && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowLeft" && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < 5) {
      refs.current[idx + 1]?.focus();
    }
  }

  function manejarPegado(e: ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pegado = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pegado) return;
    onChange(pegado);
    const destino = Math.min(pegado.length, 5);
    refs.current[destino]?.focus();
  }

  return (
    <div
      className="flex items-center justify-between gap-2 sm:justify-center sm:gap-3"
      role="group"
      aria-label="Código de verificación de 6 dígitos"
    >
      {POSICIONES.map((idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          aria-label={`Dígito ${idx + 1} de 6`}
          value={digitos[idx]}
          onChange={(e) => actualizarPosicion(idx, e.target.value)}
          onKeyDown={(e) => manejarKeyDown(idx, e)}
          onPaste={manejarPegado}
          className="h-[56px] w-[48px] rounded-xl border-[1.5px] border-stone-400 bg-white text-center text-2xl font-extrabold text-[#18181B] focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/25 disabled:opacity-60 dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5] dark:focus:border-brand-teal"
        />
      ))}
    </div>
  );
}
