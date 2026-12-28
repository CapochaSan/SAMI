import { Pencil } from "lucide-react";
import { formatScheduleTime } from "@/adapters/campamentos-view.adapter";
import {
  CRONOGRAMA_HITOS_CATALOG,
  CRONOGRAMA_HITOS_MAP,
  type NormalizedHitoItem
} from "@/lib/cronograma-hitos-catalog";
import type {
  ActividadCronogramaCampamentoDto,
  CategoriaActividadCampamentoDto
} from "@/types/campamentos";

export const CRONOGRAMA_HITOS = CRONOGRAMA_HITOS_CATALOG;

const WEEKDAYS_SHORT = ["DOM", "LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB"];
const MONTHS_SHORT = [
  "ENE",
  "FEB",
  "MAR",
  "ABR",
  "MAY",
  "JUN",
  "JUL",
  "AGO",
  "SEP",
  "OCT",
  "NOV",
  "DIC"
];

function formatPosterDayBadge(iso: string, dayIndex: number): string {
  const clean = (iso || "").split("T")[0] ?? "";
  const [y, m, d] = clean.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  if (Number.isNaN(dt.getTime())) return `DÍA ${dayIndex + 1}`;
  return `DÍA ${dayIndex + 1} · ${WEEKDAYS_SHORT[dt.getUTCDay()]} ${dt.getUTCDate()} ${MONTHS_SHORT[dt.getUTCMonth()]}`;
}

interface PosterRow {
  horaInicio: string;
  horaFin: string;
  items: ActividadCronogramaCampamentoDto[];
}

function groupRows(activities: ActividadCronogramaCampamentoDto[]): PosterRow[] {
  const sorted = [...activities].sort((a, b) =>
    `${a.horaInicio}-${a.horaFin}`.localeCompare(`${b.horaInicio}-${b.horaFin}`)
  );
  const rows: PosterRow[] = [];
  for (const act of sorted) {
    const prev = rows[rows.length - 1];
    if (
      prev &&
      prev.horaInicio === act.horaInicio &&
      prev.horaFin === act.horaFin
    ) {
      prev.items.push(act);
    } else {
      rows.push({
        horaInicio: act.horaInicio,
        horaFin: act.horaFin,
        items: [act]
      });
    }
  }
  return rows;
}

export interface SchedulePosterViewProps {
  campName: string;
  dayIso: string;
  dayIndex: number;
  activities: ActividadCronogramaCampamentoDto[];
  categories?: CategoriaActividadCampamentoDto[];
  hitos: Array<string | NormalizedHitoItem>;
  ocultarEtiquetasHitos?: boolean;
  timeFormat?: "24h" | "12h";
  canEdit?: boolean;
  exportMode?: boolean;
  onEditActivity?: (activity: ActividadCronogramaCampamentoDto) => void;
  onOpenHitosEditor?: () => void;
}

export function SchedulePosterView({
  campName,
  dayIso,
  dayIndex,
  activities,
  hitos,
  ocultarEtiquetasHitos = false,
  timeFormat = "24h",
  canEdit = false,
  exportMode = false,
  onEditActivity,
  onOpenHitosEditor
}: SchedulePosterViewProps) {
  const rows = groupRows(activities);
  const resolvedHitos = hitos
    .map((entry, idx) => {
      if (typeof entry === "string") {
        const def = CRONOGRAMA_HITOS_MAP.get(entry);
        return def
          ? { key: `${entry}-${idx}`, label: def.label, Icon: def.Icon }
          : null;
      }
      const def = CRONOGRAMA_HITOS_MAP.get(entry.icono);
      return def
        ? {
            key: entry.id || `${entry.icono}-${idx}`,
            label: entry.etiqueta || def.label,
            Icon: def.Icon
          }
        : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .slice(0, 4);

  return (
    <div
      className={`border-2 border-[#111827] bg-[#FDFBF7] text-[#111827] ${
        exportMode
          ? "w-[794px] p-10"
          : "mx-auto w-full max-w-[794px] rounded-xl p-4 sm:p-8"
      }`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b-2 border-[#111827] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#4B5563]">
            {campName}
          </p>
          <h2
            className={`font-black uppercase leading-none tracking-tight text-[#111827] ${
              exportMode ? "mt-1.5 text-[40px]" : "mt-1 text-[28px] sm:text-[36px]"
            }`}
          >
            CRONOGRAMA DIARIO
          </h2>
        </div>

        <div className="shrink-0 self-start border-[1.5px] border-[#111827] bg-white px-3.5 py-2 sm:self-auto">
          <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#4B5563]">
            DÍA
          </span>
          <span className="block whitespace-nowrap text-[14px] font-black uppercase tabular-nums tracking-tight text-[#111827] sm:text-[15px]">
            {formatPosterDayBadge(dayIso, dayIndex)}
          </span>
        </div>
      </div>

      {/* Rows */}
      <div className="border-b-2 border-[#111827]">
        {rows.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-[14px] font-bold uppercase tracking-wider text-[#6B7280]">
              Sin actividades cargadas para este día
            </p>
          </div>
        ) : (
          rows.map((row, rIdx) => {
            const isParallel = row.items.length > 1;
            const timeLabel = formatScheduleTime(row.horaInicio, timeFormat);
            const endLabel = formatScheduleTime(row.horaFin, timeFormat);

            return (
              <div
                key={`${row.horaInicio}-${row.horaFin}-${rIdx}`}
                className={`flex items-stretch ${
                  rIdx < rows.length - 1 ? "border-b border-[#111827]" : ""
                }`}
              >
                {/* Left Time Column */}
                <div
                  className={`flex shrink-0 flex-col justify-center border-r-2 border-[#111827] py-3 pr-2.5 text-right tabular-nums ${
                    exportMode
                      ? "w-[124px] py-4 pr-4"
                      : "w-[96px] sm:w-[118px] sm:pr-3.5"
                  }`}
                >
                  <span
                    className={`font-black leading-tight text-[#111827] ${
                      exportMode ? "text-[18px]" : "text-[15px] sm:text-[17px]"
                    }`}
                  >
                    {timeLabel}
                  </span>
                  <span
                    className={`font-semibold leading-tight text-[#4B5563] ${
                      exportMode ? "text-[13px]" : "text-[11px] sm:text-[12px]"
                    }`}
                  >
                    {endLabel}
                  </span>
                </div>

                {/* Right Activity Column */}
                <div className="flex min-w-0 flex-1 flex-col justify-center divide-y divide-dashed divide-[#9CA3AF]">
                  {row.items.map((act) => {
                    const interactive =
                      !exportMode && canEdit && Boolean(onEditActivity);
                    const metaParts: string[] = [];
                    if (isParallel) metaParts.push("EN PARALELO");
                    if (act.lugar) metaParts.push(act.lugar);
                    const content = (
                      <>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-extrabold uppercase leading-snug tracking-tight text-[#111827] ${
                              exportMode
                                ? "text-[19px]"
                                : "text-[15px] sm:text-[17px]"
                            }`}
                          >
                            {act.titulo}
                          </p>
                          {metaParts.length > 0 ? (
                            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#4B5563]">
                              {metaParts.join(" · ")}
                            </p>
                          ) : null}
                        </div>
                        {interactive ? (
                          <Pencil
                            className="h-4 w-4 shrink-0 text-[#6B7280]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : null}
                      </>
                    );

                    if (interactive) {
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => onEditActivity?.(act)}
                          className="flex min-h-[52px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-[#111827]/5 sm:px-4"
                        >
                          {content}
                        </button>
                      );
                    }

                    return (
                      <div
                        key={act.id}
                        className={`flex items-center justify-between gap-3 ${
                          exportMode ? "px-5 py-4" : "px-3.5 py-2.5 sm:px-4"
                        }`}
                      >
                        {content}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Daily Hitos (0-4 monochrome circular icons) */}
      {(resolvedHitos.length > 0 || (!exportMode && canEdit)) ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 ${
            exportMode ? "mt-6" : "mt-5"
          }`}
        >
          <div className="flex flex-wrap items-center gap-4">
            {resolvedHitos.map(({ key, label, Icon }) => (
              <div
                key={key}
                className="flex flex-col items-center gap-1.5"
                title={ocultarEtiquetasHitos ? label : undefined}
              >
                <div
                  className={`flex items-center justify-center rounded-full border-2 border-[#111827] bg-white text-[#111827] ${
                    exportMode ? "h-14 w-14" : "h-12 w-12"
                  }`}
                >
                  <Icon
                    className={exportMode ? "h-6 w-6" : "h-5 w-5"}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                {!ocultarEtiquetasHitos && (
                  <span className="max-w-[96px] truncate text-center text-[10px] font-bold uppercase tracking-wider text-[#111827]">
                    {label}
                  </span>
                )}
              </div>
            ))}
            {resolvedHitos.length === 0 && !exportMode && canEdit ? (
              <p className="text-[12px] font-medium text-[#6B7280]">
                Sin hitos destacados en este día (opcional, hasta 4 íconos).
              </p>
            ) : null}
          </div>

          {!exportMode && canEdit && onOpenHitosEditor ? (
            <button
              type="button"
              onClick={onOpenHitosEditor}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#111827]/30 bg-white px-3 text-[12px] font-semibold text-[#111827] hover:bg-[#111827]/5"
            >
              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              Editar hitos del día
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
