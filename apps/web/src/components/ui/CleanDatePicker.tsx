"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const WEEKDAYS_SHORT = ["Dom.", "Lun.", "Mar.", "Mié.", "Jue.", "Vie.", "Sáb."];
const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre"
];
const MONTHS_SHORT = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic"
];

function parseIso(iso?: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const parts = iso.split("-").map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (y === undefined || m === undefined || d === undefined) return null;
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDisplay(iso?: string): string {
  const d = parseIso(iso);
  if (!d) return "";
  return `${WEEKDAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

function buildCalendarCells(year: number, month: number): Array<Date | null> {
  const firstDay = new Date(year, month, 1);
  // Monday-first index (0..6)
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export interface CleanDatePickerProps {
  value: string;
  onChange: (iso: string) => void;
  endValue?: string;
  onEndChange?: (iso: string) => void;
  mode?: "single" | "range";
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function CleanDatePicker({
  value,
  onChange,
  endValue,
  onEndChange,
  mode = "single",
  minDate,
  maxDate,
  placeholder = "Seleccionar fecha",
  id,
  required,
  disabled,
  ariaLabel,
  className = ""
}: CleanDatePickerProps) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 304 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const initialDate = parseIso(value) ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [pickingEnd, setPickingEnd] = useState(false);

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
    const base = parseIso(value) ?? new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setPickingEnd(false);

    if (!isMobile && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const width = 304;
      const estHeight = 360;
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
  }, [open, value, isMobile]);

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

  const cells = useMemo(
    () => buildCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const todayIso = useMemo(() => toIso(new Date()), []);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDisabledDay = (iso: string): boolean => {
    if (minDate && iso < minDate) return true;
    if (maxDate && iso > maxDate) return true;
    return false;
  };

  const handleSelectDay = (iso: string) => {
    if (isDisabledDay(iso)) return;
    if (mode === "range" && onEndChange) {
      if (!pickingEnd) {
        onChange(iso);
        if (endValue && endValue < iso) onEndChange(iso);
        setPickingEnd(true);
      } else {
        if (iso < value) {
          onEndChange(value);
          onChange(iso);
        } else {
          onEndChange(iso);
        }
        setPickingEnd(false);
        setOpen(false);
      }
      return;
    }
    onChange(iso);
    setOpen(false);
  };

  const displayText =
    mode === "range" && value && endValue
      ? `${formatDisplay(value)} – ${formatDisplay(endValue)}`
      : formatDisplay(value);

  const calendarBody = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={prevMonth}
          aria-label="Mes anterior"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:opacity-85 md:h-9 md:w-9"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <span className="text-[14px] font-semibold text-[var(--text)]">
          {MONTHS[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={nextMonth}
          aria-label="Mes siguiente"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:opacity-85 md:h-9 md:w-9"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => (
          <span
            key={w}
            className="py-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
          >
            {w}
          </span>
        ))}
        {cells.map((dt, idx) => {
          if (!dt) {
            return <span key={`empty-${idx}`} className="h-11 md:h-9" />;
          }
          const iso = toIso(dt);
          const selectedStart = iso === value;
          const selectedEnd = mode === "range" && iso === endValue;
          const inRange =
            mode === "range" &&
            value &&
            endValue &&
            iso > value &&
            iso < endValue;
          const isToday = iso === todayIso;
          const dis = isDisabledDay(iso);

          return (
            <button
              key={iso}
              type="button"
              disabled={dis}
              onClick={() => handleSelectDay(iso)}
              className={`flex min-h-[44px] items-center justify-center rounded-xl text-[14px] tabular-nums transition md:min-h-[36px] md:text-[13px] ${
                selectedStart || selectedEnd
                  ? "bg-[#005A70] font-semibold text-white"
                  : inRange
                    ? "bg-[#005A70]/15 font-medium text-[var(--text)]"
                    : isToday
                      ? "border border-[#005A70]/50 font-semibold text-[#005A70] dark:text-[#7DD3DF]"
                      : "text-[var(--text)] hover:bg-[var(--surface-soft)]"
              } ${dis ? "cursor-not-allowed opacity-35" : ""}`}
            >
              {dt.getDate()}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5">
        <button
          type="button"
          onClick={() => handleSelectDay(todayIso)}
          className="min-h-[38px] rounded-lg px-2.5 text-[12px] font-semibold text-[#005A70] hover:bg-[var(--surface-soft)] dark:text-[#7DD3DF]"
        >
          Hoy
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="min-h-[38px] rounded-lg border border-[var(--border)] px-3 text-[12px] font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
        >
          Cerrar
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
          className={`min-w-0 truncate ${displayText ? "font-medium" : "text-[var(--text-muted)]"}`}
        >
          {displayText || placeholder}
        </span>
        <Calendar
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
                aria-label={ariaLabel ?? "Selector de fecha"}
              >
                <div
                  className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
                  onClick={() => setOpen(false)}
                />
                <div className="relative z-10 w-full rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
                  <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-stone-300 dark:bg-stone-700" />
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[var(--text)]">
                      {mode === "range"
                        ? pickingEnd
                          ? "Elegí la fecha de fin"
                          : "Elegí la fecha de inicio"
                        : "Elegir fecha"}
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
                  {calendarBody}
                </div>
              </div>
            ) : (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={ariaLabel ?? "Selector de fecha"}
                style={{
                  position: "fixed",
                  top: popoverStyle.top,
                  left: popoverStyle.left,
                  width: popoverStyle.width
                }}
                className="z-[120] rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
              >
                {calendarBody}
              </div>
            ),
            document.body
          )
        : null}
    </div>
  );
}
