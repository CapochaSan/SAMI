"use client";

import Link from "next/link";
import type { GrupoFamiliarDetalleDto } from "../contracts";

const MESES_CORTOS = [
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

/**
 * Taco minimalista de calendario de escritorio (mes abreviado + día en negrita).
 * Se adapta al color de acento del ministerio/evento y a modo claro/oscuro.
 */
export function DeskCalendarTaco({
  fechaIso,
  accentColor,
  compact = false,
  dimmed = false
}: {
  fechaIso: string;
  accentColor?: string | null;
  compact?: boolean;
  dimmed?: boolean;
}) {
  const clean = (fechaIso || "").slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  let mesLabel = "MES";
  let diaLabel = "--";

  if (match) {
    const mIdx = Number(match[2]) - 1;
    mesLabel = MESES_CORTOS[mIdx] ?? "MES";
    diaLabel = String(Number(match[3]));
  } else {
    const dt = new Date(fechaIso);
    if (!Number.isNaN(dt.getTime())) {
      mesLabel = MESES_CORTOS[dt.getMonth()] ?? "MES";
      diaLabel = String(dt.getDate());
    }
  }

  const barColor = accentColor?.trim() || "var(--accent)";

  return (
    <div
      aria-hidden="true"
      className={`shrink-0 overflow-hidden rounded-lg border border-[#D9D4C8] bg-[var(--surface)] text-center dark:border-[#343735] ${
        compact ? "w-10" : "w-12"
      } ${dimmed ? "opacity-65" : ""}`}
    >
      <div
        style={{ backgroundColor: barColor }}
        className={`font-bold uppercase tracking-[0.06em] text-white ${
          compact ? "py-0.5 text-[8.5px] leading-none" : "py-1 text-[9.5px] leading-none"
        }`}
      >
        {mesLabel}
      </div>
      <div
        className={`font-extrabold leading-none tabular-nums text-[var(--text)] ${
          compact ? "py-1.5 text-[15px]" : "py-1.5 text-[18px]"
        }`}
      >
        {diaLabel}
      </div>
    </div>
  );
}

/**
 * Encabezado sobrio tipo carpeta/sobre sellado para la Bóveda Pastoral (RN-06).
 * Refuerza visualmente el resguardo frente a las fichas operativas comunes.
 */
export function PastoralVaultHeaderIllustration({
  title = "Bóveda Pastoral · RN-06",
  subtitle = "Resguardo confidencial cifrado en reposo (AES-256-GCM)"
}: {
  title?: string;
  subtitle?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#D5C9B6] bg-[#F8F3EA] dark:border-[#3C352B] dark:bg-[#211E1A]">
      {/* Pestaña superior de carpeta */}
      <div className="flex items-center justify-between border-b border-[#E3D8C6] bg-[#EFE6D6]/90 px-4 py-1.5 dark:border-[#352E25] dark:bg-[#29241E]">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-flex h-2 w-2 rounded-full bg-[#8C6239] dark:bg-[#D9B08C]"
          />
          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#6F4B2A] dark:text-[#DFC0A0]">
            {title}
          </span>
        </div>
        {/* Micro-sello de sobre lacrado minimalista en SVG */}
        <svg
          width="36"
          height="16"
          viewBox="0 0 36 16"
          fill="none"
          aria-hidden="true"
          className="text-[#8C6239] opacity-75 dark:text-[#D9B08C]"
        >
          <path
            d="M1 3.5C1 2.4 1.9 1.5 3 1.5H33C34.1 1.5 35 2.4 35 3.5V12.5C35 13.6 34.1 14.5 33 14.5H3C1.9 14.5 1 13.6 1 12.5V3.5Z"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <path
            d="M1.5 2.5L18 9.2L34.5 2.5"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="9.2" r="2.1" fill="currentColor" />
        </svg>
      </div>
      {/* Líneas cálidas discretas tipo folio interior */}
      <div className="relative flex items-center justify-between gap-3 px-4 py-2.5">
        <p className="text-[12.5px] font-medium text-[#5C4936] dark:text-[#CBBBA7]">
          {subtitle}
        </p>
        <div
          aria-hidden="true"
          className="hidden shrink-0 items-center gap-1 sm:flex"
        >
          <span className="h-px w-8 bg-[#CBB9A0] dark:bg-[#4F4336]" />
          <span className="h-px w-4 bg-[#CBB9A0] dark:bg-[#4F4336]" />
        </div>
      </div>
    </div>
  );
}

const ETIQUETA_ROL_CORTA: Record<string, string> = {
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  PADRE: "Padre",
  MADRE: "Madre",
  HIJO: "Hijo/a",
  INTEGRANTE: "Integrante"
};

/**
 * Diagrama minimalista con conectores redondeados entre cónyuges/padres e hijos.
 */
export function FamilyTreeConnectors({
  integrantes,
  personaActualId
}: {
  integrantes: GrupoFamiliarDetalleDto["integrantes"];
  personaActualId: string;
}) {
  if (integrantes.length < 2) return null;

  const adultos = integrantes.filter((m) =>
    ["ESPOSO", "ESPOSA", "PADRE", "MADRE"].includes(m.rolFamiliar)
  );
  const hijos = integrantes.filter((m) => m.rolFamiliar === "HIJO");
  const otros = integrantes.filter((m) => m.rolFamiliar === "INTEGRANTE");

  const topRow = adultos.length > 0 ? adultos : integrantes.slice(0, 2);
  const bottomRow =
    adultos.length > 0 ? [...hijos, ...otros] : integrantes.slice(2);

  return (
    <div
      aria-label="Mapa de vínculos familiares"
      className="mb-4 rounded-xl border border-[#ECE8E0] bg-[#FAF8F4] px-3 py-4 dark:border-[#2B2E2C] dark:bg-[#171918]"
    >
      <div className="flex flex-col items-center">
        {/* Fila superior (cónyuges / padres / cabecera) */}
        <div className="flex max-w-full flex-wrap items-center justify-center gap-2 sm:gap-3">
          {topRow.map((m, idx) => {
            const isCurrent = m.personaId === personaActualId;
            return (
              <div key={m.personaId} className="flex items-center gap-2 sm:gap-3">
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#CFC8BB] bg-white text-[10px] font-bold text-[#78746C] dark:border-[#3A3E3B] dark:bg-[#1C1E1D] dark:text-[#9E9B93]"
                  >
                    +
                  </span>
                )}
                <Link
                  href={`/personas/${m.personaId}`}
                  className={`max-w-[140px] rounded-xl border px-3 py-1.5 text-center transition hover:border-[#005A70]/60 sm:max-w-[170px] ${
                    isCurrent
                      ? "border-[#005A70] bg-[#E6F2F4]/80 dark:border-[#67C6D4] dark:bg-[#005A70]/25"
                      : "border-[#DDD7CB] bg-white dark:border-[#323634] dark:bg-[#1C1E1D]"
                  }`}
                >
                  <p className="truncate text-[12.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {m.nombreCompleto}
                  </p>
                  <p className="text-[10.5px] font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                    {ETIQUETA_ROL_CORTA[m.rolFamiliar] ?? m.rolFamiliar}
                  </p>
                </Link>
              </div>
            );
          })}
        </div>

        {/* Conectores redondeados hacia hijos / otros */}
        {bottomRow.length > 0 && (
          <>
            <div aria-hidden="true" className="relative h-5 w-px bg-[#CFC8BB] dark:bg-[#3A3E3B]" />
            <div className="relative flex w-full max-w-[520px] flex-wrap items-start justify-center gap-2 pt-3 sm:gap-3">
              {bottomRow.length > 1 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[18%] right-[18%] top-0 h-px rounded-full bg-[#CFC8BB] dark:bg-[#3A3E3B]"
                />
              )}
              {bottomRow.map((m) => {
                const isCurrent = m.personaId === personaActualId;
                return (
                  <div
                    key={m.personaId}
                    className="relative flex flex-col items-center"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute -top-3 h-3 w-px bg-[#CFC8BB] dark:bg-[#3A3E3B]"
                    />
                    <Link
                      href={`/personas/${m.personaId}`}
                      className={`max-w-[132px] rounded-xl border px-2.5 py-1.5 text-center transition hover:border-[#005A70]/60 sm:max-w-[160px] ${
                        isCurrent
                          ? "border-[#005A70] bg-[#E6F2F4]/80 dark:border-[#67C6D4] dark:bg-[#005A70]/25"
                          : "border-[#DDD7CB] bg-white dark:border-[#323634] dark:bg-[#1C1E1D]"
                      }`}
                    >
                      <p className="truncate text-[12px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {m.nombreCompleto}
                      </p>
                      <p className="text-[10px] font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                        {ETIQUETA_ROL_CORTA[m.rolFamiliar] ?? m.rolFamiliar}
                      </p>
                    </Link>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
