"use client";

import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useMemo, useState } from "react";

export interface EventoDisponibleMaterial {
  id: string;
  titulo: string;
  fechaInicio: string;
  lugar: string;
  ministerioId: string | null;
  ministerioNombre: string | null;
}

export interface MiniCalendarioEventosPickerProps {
  eventos: EventoDisponibleMaterial[];
  eventoIdSeleccionado: string;
  onSelect: (eventoId: string) => void;
}

const MESES = [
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

const DIAS_CORTO = ["L", "M", "X", "J", "V", "S", "D"];

function ymdDeIso(iso: string): string {
  return iso.slice(0, 10);
}

export function MiniCalendarioEventosPicker({
  eventos,
  eventoIdSeleccionado,
  onSelect
}: MiniCalendarioEventosPickerProps) {
  const hoy = useMemo(() => new Date(), []);
  const [abierto, setAbierto] = useState(Boolean(eventoIdSeleccionado));
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [diaSeleccionado, setDiaSeleccionado] = useState<string>("");

  const eventoActual = useMemo(
    () => eventos.find((e) => e.id === eventoIdSeleccionado) ?? null,
    [eventos, eventoIdSeleccionado]
  );

  const eventosPorDia = useMemo(() => {
    const mapa = new Map<string, EventoDisponibleMaterial[]>();
    for (const ev of eventos) {
      const k = ymdDeIso(ev.fechaInicio);
      const lista = mapa.get(k) ?? [];
      lista.push(ev);
      mapa.set(k, lista);
    }
    return mapa;
  }, [eventos]);

  const celdasMes = useMemo(() => {
    const primerDia = new Date(anio, mes, 1);
    const offsetLunes = (primerDia.getDay() + 6) % 7;
    const diasEnMes = new Date(anio, mes + 1, 0).getDate();
    const res: Array<{ dia: number | null; ymd: string | null }> = [];
    for (let i = 0; i < offsetLunes; i++) {
      res.push({ dia: null, ymd: null });
    }
    for (let d = 1; d <= diasEnMes; d++) {
      const ymd = `${anio}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      res.push({ dia: d, ymd });
    }
    return res;
  }, [anio, mes]);

  const eventosDelDia = useMemo(() => {
    if (!diaSeleccionado) return [];
    return eventosPorDia.get(diaSeleccionado) ?? [];
  }, [diaSeleccionado, eventosPorDia]);

  function cambiarMes(delta: number) {
    const next = new Date(anio, mes + delta, 1);
    setAnio(next.getFullYear());
    setMes(next.getMonth());
  }

  return (
    <div className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-3 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
      >
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays
            className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
            aria-hidden="true"
          />
          <span>Vincular a fecha / actividad de Agenda (opcional)</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#6E6B63] transition-transform ${abierto ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {eventoActual ? (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#B7DDE3] bg-[#E6F2F4] px-2.5 py-1.5 text-xs font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <span className="truncate">
            {eventoActual.titulo} ({ymdDeIso(eventoActual.fechaInicio)})
          </span>
          <button
            type="button"
            onClick={() => onSelect("")}
            aria-label="Desvincular actividad de Agenda"
            className="rounded p-0.5 hover:bg-black/10"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {abierto ? (
        <div className="mt-3 space-y-2.5 border-t border-[#E6E3DC] pt-3 dark:border-[#2B2E2C]">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              aria-label="Mes anterior"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              {MESES[mes]} {anio}
            </span>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              aria-label="Mes siguiente"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {DIAS_CORTO.map((d) => (
              <span
                key={d}
                className="text-[10px] font-semibold text-[#78746C]"
              >
                {d}
              </span>
            ))}
            {celdasMes.map((cel, idx) => {
              if (!cel.dia || !cel.ymd) {
                return <span key={`empty-${idx}`} />;
              }
              const tieneEventos = eventosPorDia.has(cel.ymd);
              const seleccionado = diaSeleccionado === cel.ymd;
              return (
                <button
                  key={cel.ymd}
                  type="button"
                  onClick={() => setDiaSeleccionado(cel.ymd!)}
                  className={`relative flex h-7 flex-col items-center justify-center rounded-lg text-[11px] font-medium transition ${
                    seleccionado
                      ? "bg-[#005A70] font-semibold text-white"
                      : tieneEventos
                        ? "bg-white font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
                        : "text-[#6E6B63] hover:bg-white/70 dark:text-[#9E9B93]"
                  }`}
                >
                  <span>{cel.dia}</span>
                  {tieneEventos ? (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        seleccionado ? "bg-white" : "bg-[#005A70] dark:bg-[#67C6D4]"
                      }`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          {diaSeleccionado ? (
            <div className="space-y-1.5 pt-1">
              {eventosDelDia.length === 0 ? (
                <p className="text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                  No hay actividades visibles el {diaSeleccionado}.
                </p>
              ) : (
                eventosDelDia.map((ev) => {
                  const activo = ev.id === eventoIdSeleccionado;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => onSelect(activo ? "" : ev.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                        activo
                          ? "border-[#005A70] bg-[#E6F2F4] font-semibold text-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                          : "border-[#E6E3DC] bg-white text-[#1C1B18] hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                      }`}
                    >
                      <span className="truncate">{ev.titulo}</span>
                      {ev.ministerioNombre ? (
                        <span className="shrink-0 text-[10px] text-[#6E6B63] dark:text-[#9E9B93]">
                          {ev.ministerioNombre}
                        </span>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          ) : (
            <p className="text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
              Tocá un día marcado para ver las actividades disponibles.
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
