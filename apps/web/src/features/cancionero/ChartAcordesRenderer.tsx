"use client";

import {
  type FormatoAcordesDto,
  esLineaDeAcordes,
  parsearLineaChordProSegmentos
} from "../../shared/contracts";

export interface ChartAcordesRendererProps {
  texto: string;
  formato?: FormatoAcordesDto;
  modo?: "ACORDES" | "LETRA";
  fontSize?: number;
  emptyMessage?: string;
}

const MONO_METRIC_STYLE = {
  fontVariantLigatures: "none" as const,
  fontFeatureSettings: '"liga" 0, "calt" 0',
  letterSpacing: "0px",
  tabSize: 4
};

function normalizarTabs(linea: string): string {
  return linea.replace(/\t/g, "    ");
}

/**
 * Renderizador único de letras y charts/acordes (Lector + Vista Previa del Editor).
 * Garantiza alineación columna-a-columna 1:1:
 * - Prohibido trim(), trimStart() o colapso de espacios en líneas.
 * - Misma familia monoespaciada, mismo tamaño, mismo line-height y sin font-bold
 *   en líneas de acordes (para evitar deriva horizontal por ancho de glifo).
 */
export function ChartAcordesRenderer({
  texto,
  formato = "LINEAS",
  modo = "ACORDES",
  fontSize = 13,
  emptyMessage = "Sin contenido aún."
}: ChartAcordesRendererProps) {
  if (!texto || texto.length === 0) {
    return (
      <div className="px-4 py-4 text-sm text-[var(--text-muted)]">
        {emptyMessage}
      </div>
    );
  }

  if (modo === "LETRA") {
    return (
      <div
        className="whitespace-pre-wrap break-words px-4 py-4 font-sans text-[var(--text)] sm:px-6 sm:py-5"
        style={{ fontSize: `${Math.max(15, fontSize)}px`, lineHeight: 1.55 }}
      >
        {texto}
      </div>
    );
  }

  const textoNormalizado = texto.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lineas = textoNormalizado.split("\n");

  if (formato === "CHORDPRO") {
    return (
      <div
        data-horizontal-scroll="true"
        data-no-swipe="true"
        className="w-full max-w-full overflow-x-auto overscroll-x-contain px-3 py-3 [touch-action:pan-x_pan-y] sm:px-5 sm:py-4"
        style={{ fontSize: `${fontSize}px`, lineHeight: 1.48, ...MONO_METRIC_STYLE }}
      >
        <div className="min-w-max space-y-2 font-mono">
          {lineas.map((lineaRaw, idx) => {
            const linea = normalizarTabs(lineaRaw);
            if (!linea.trim()) {
              return <div key={idx} className="h-3" />;
            }
            const segmentos = parsearLineaChordProSegmentos(linea);
            return (
              <div key={idx} className="flex items-end gap-x-0">
                {segmentos.map((seg, sIdx) => (
                  <span
                    key={sIdx}
                    className="inline-flex flex-col leading-[1.35]"
                  >
                    <span className="min-h-[1.2em] whitespace-pre font-medium text-[#005A70] dark:text-[#67C6D4]">
                      {seg.acorde || "\u00A0"}
                    </span>
                    <span className="whitespace-pre font-normal text-[var(--text)]">
                      {seg.texto || "\u00A0"}
                    </span>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      data-horizontal-scroll="true"
      data-no-swipe="true"
      className="w-full max-w-full overflow-x-auto overscroll-x-contain px-3 py-3 [touch-action:pan-x_pan-y] sm:px-5 sm:py-4"
    >
      <pre
        className="m-0 min-w-max whitespace-pre font-mono leading-[1.48]"
        style={{ fontSize: `${fontSize}px`, ...MONO_METRIC_STYLE }}
      >
        {lineas.map((lineaRaw, idx) => {
          const linea = normalizarTabs(lineaRaw);
          const esAcorde = esLineaDeAcordes(linea);
          return (
            <div
              key={idx}
              className={
                esAcorde
                  ? "whitespace-pre font-medium text-[#005A70] dark:text-[#67C6D4]"
                  : "whitespace-pre font-normal text-[var(--text)]"
              }
            >
              {linea.length > 0 ? linea : " "}
            </div>
          );
        })}
      </pre>
    </div>
  );
}
