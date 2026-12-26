"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Clock, X } from "lucide-react";

const QUICK_SLOTS: string[] = (() => {
  const out: string[] = [];
  for (let h = 8; h <= 23; h++) {
    out.push(`${String(h).padStart(2, "0")}:00`);
    out.push(`${String(h).padStart(2, "0")}:30`);
  }
  return out;
})();

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

export interface CleanTimePickerProps {
  value: string;
  onChange: (hhmm: string) => void;
  placeholder?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function CleanTimePicker({
  value,
  onChange,
  placeholder = "Seleccionar hora",
  id,
  required,
  disabled,
  ariaLabel,
  className = ""
}: CleanTimePickerProps) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 296 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const [curHour, curMin] = useMemo((): [string, string] => {
    const match = /^(\d{2}):(\d{2})$/.exec(value || "");
    if (!match || !match[1] || !match[2]) return ["20", "00"];
    return [match[1], match[2]];
  }, [value]);

  useEffect(() => {
    setMounted(true);
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = 296;
      const estHeight = 350;
      const spaceBelow = window.innerHeight - rect.bottom;
      const top =
        spaceBelow >= estHeight || spaceBelow >= rect.top
          ? Math.min(rect.bottom + 6, window.innerHeight - estHeight - 12)
          : Math.max(12, rect.top - estHeight - 6);
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - width - 12)
      );
      setPopoverStyle({ top, left, width });
    }
  }, [open, isMobile]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (isMobile) return;
      const t = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(t) &&
        triggerRef.current &&
        !triggerRef.current.contains(t)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open, isMobile]);

  const pickerBody = (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Horarios rápidos (24h)
        </p>
        <div className="grid max-h-[196px] grid-cols-4 gap-1.5 overflow-y-auto pr-0.5">
          {QUICK_SLOTS.map((slot) => {
            const active = value === slot;
            return (
              <button
                key={slot}
                type="button"
                onClick={() => {
                  onChange(slot);
                  setOpen(false);
                }}
                className={`min-h-[40px] rounded-xl border text-[13px] font-medium tabular-nums transition md:min-h-[34px] md:text-[12px] ${
                  active
                    ? "border-[#005A70] bg-[#005A70] font-semibold text-white"
                    : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:border-[#005A70]/50"
                }`}
              >
                {slot}
              </button>
            );
          })}
        </div>
      </div>

      <div className="border-t border-[var(--border)] pt-2.5">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Ajuste fino (Hora / Minutos)
        </p>
        <div className="grid grid-cols-2 gap-2">
          <select
            aria-label="Hora"
            value={curHour}
            onChange={(e) => onChange(`${e.target.value}:${curMin}`)}
            className="h-11 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 text-[15px] font-medium tabular-nums text-[var(--text)] focus:border-[#005A70] focus:outline-none md:h-10 md:text-[14px]"
          >
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {h} hs
              </option>
            ))}
          </select>
          <select
            aria-label="Minutos"
            value={MINUTES.includes(curMin) ? curMin : curMin}
            onChange={(e) => onChange(`${curHour}:${e.target.value}`)}
            className="h-11 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 text-[15px] font-medium tabular-nums text-[var(--text)] focus:border-[#005A70] focus:outline-none md:h-10 md:text-[14px]"
          >
            {!MINUTES.includes(curMin) ? (
              <option value={curMin}>{curMin} min</option>
            ) : null}
            {MINUTES.map((m) => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-[38px] rounded-lg bg-[#005A70] px-4 text-[12px] font-semibold text-white hover:bg-[#004657]"
        >
          Listo
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-w-0">
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-required={required}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-left text-[15px] tabular-nums text-[var(--text)] transition focus:border-[#005A70] focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
      >
        <span
          className={`min-w-0 truncate ${value ? "font-medium" : "text-[var(--text-muted)]"}`}
        >
          {value ? `${value} hs` : placeholder}
        </span>
        <Clock
          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {mounted && open
        ? createPortal(
            isMobile ? (
              <div
                className="fixed inset-0 z-[120] flex items-end justify-center"
                role="dialog"
                aria-modal="true"
                aria-label={ariaLabel ?? "Selector de hora"}
              >
                <div
                  className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
                  onClick={() => setOpen(false)}
                />
                <div className="relative z-10 w-full rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
                  <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-stone-300 dark:bg-stone-700" />
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[var(--text)]">
                      Elegir horario
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      aria-label="Cerrar selector"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)]"
                    >
                      <X className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                  {pickerBody}
                </div>
              </div>
            ) : (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={ariaLabel ?? "Selector de hora"}
                style={{
                  position: "fixed",
                  top: popoverStyle.top,
                  left: popoverStyle.left,
                  width: popoverStyle.width
                }}
                className="z-[120] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
              >
                {pickerBody}
              </div>
            ),
            document.body
          )
        : null}
    </div>
  );
}
