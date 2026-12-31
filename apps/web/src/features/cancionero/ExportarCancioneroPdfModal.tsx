"use client";

import {
  FileArchive,
  FileDown,
  FileText,
  Loader2,
  Music2,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CANCIONERO_PDF_LOGO_IDS,
  CancioneroPdfLogoIdDto,
  FormatoExportacionSetlistDto,
  ModoExportacionPdfDto
} from "../../shared/contracts";
import { BRAND_LOGO_OPTIONS, useTheme } from "../../shared/theme/ThemeProvider";

export const LOGOS_EXPORTACION_PDF: Array<{
  id: CancioneroPdfLogoIdDto;
  nombre: string;
  src: string;
}> = [
  {
    id: "circular_petroleo",
    nombre: "Escudo Clásico",
    src: "/images/logo-riodevida-circular.png"
  },
  {
    id: "rio_cumbre_alba",
    nombre: "Cumbre Alba",
    src: "/images/logos/rio-cumbre-alba.jpg"
  },
  {
    id: "rio_gloria_nocturna",
    nombre: "Gloria & Ador.",
    src: "/images/logos/rio-gloria-nocturna.jpeg"
  },
  {
    id: "rio_aurora",
    nombre: "Aurora Río",
    src: "/images/logos/rio-aurora.jpg"
  },
  {
    id: "rio_atardecer",
    nombre: "Atardecer Río",
    src: "/images/logos/rio-atardecer.jpg"
  }
];

export function resolverLogoIdPdfValido(
  sidebarLogoId: string
): CancioneroPdfLogoIdDto {
  if (
    (CANCIONERO_PDF_LOGO_IDS as readonly string[]).includes(sidebarLogoId)
  ) {
    return sidebarLogoId as CancioneroPdfLogoIdDto;
  }
  return "circular_petroleo";
}

export interface ExportarCancioneroPdfModalProps {
  open: boolean;
  scope: "SETLIST" | "CANCIONERO";
  reunionId?: string | null;
  totalCanciones?: number;
  filtrosCancionero?: {
    q?: string;
    etiqueta?: string;
    tonalidad?: string;
    conAcordes?: boolean;
  };
  onClose: () => void;
  onExported?: (mensaje: string) => void;
}

export function ExportarCancioneroPdfModal({
  open,
  scope,
  reunionId,
  totalCanciones = 0,
  filtrosCancionero,
  onClose,
  onExported
}: ExportarCancioneroPdfModalProps) {
  const { sidebarLogoId } = useTheme();
  const [formato, setFormato] = useState<FormatoExportacionSetlistDto>("UNIDO");
  const [modo, setModo] = useState<ModoExportacionPdfDto>("ACORDES");
  const [incluirNotas, setIncluirNotas] = useState(true);
  const [incluirIndice, setIncluirIndice] = useState(true);
  const [logoId, setLogoId] = useState<CancioneroPdfLogoIdDto>(() =>
    resolverLogoIdPdfValido(sidebarLogoId)
  );
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setLogoId(resolverLogoIdPdfValido(sidebarLogoId));
  }, [open, sidebarLogoId]);

  if (!open) return null;

  const hayFiltros = Boolean(
    filtrosCancionero?.q?.trim() ||
      filtrosCancionero?.etiqueta?.trim() ||
      filtrosCancionero?.tonalidad?.trim() ||
      filtrosCancionero?.conAcordes
  );

  const ejecutarDescarga = async () => {
    setDescargando(true);
    setError(null);
    try {
      const resultado =
        scope === "SETLIST"
          ? await samiWebApi.exportarSetlistPdf(reunionId!, {
              formato,
              modo,
              incluirNotas,
              logoId
            })
          : await samiWebApi.exportarCancioneroPdf({
              modo,
              q: filtrosCancionero?.q,
              etiqueta: filtrosCancionero?.etiqueta,
              tonalidad: filtrosCancionero?.tonalidad,
              conAcordes: filtrosCancionero?.conAcordes,
              incluirIndice,
              incluirNotas,
              logoId
            });

      descargarBlobArchivo(resultado.blob, resultado.filename);
      onExported?.(
        scope === "SETLIST" && formato === "SEPARADOS_ZIP"
          ? "ZIP con los PDFs individuales descargado."
          : "Archivo PDF descargado correctamente."
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo generar el archivo. Intentá nuevamente."
      );
    } finally {
      setDescargando(false);
    }
  };

  const logoSeleccionadoMeta = BRAND_LOGO_OPTIONS.find((l) => l.id === logoId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/60 p-0 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        scope === "SETLIST"
          ? "Exportar setlist en PDF o ZIP"
          : "Exportar cancionero en PDF"
      }
      onClick={descargando ? undefined : onClose}
    >
      <div
        className="flex max-h-full w-full flex-col overflow-hidden bg-[#FCFAF6] text-[#1C1B18] sm:max-h-[90vh] sm:max-w-xl sm:rounded-2xl sm:border sm:border-[#DCD8CE] dark:bg-[#171918] dark:text-[#F3F2EE] dark:sm:border-[#2B2E2C]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[#E6E3DC] bg-white px-4 py-3.5 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {scope === "SETLIST"
                ? "Exportar setlist"
                : "Exportar cancionero en PDF"}
            </h2>
            <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
              {scope === "SETLIST"
                ? `${totalCanciones} ${totalCanciones === 1 ? "canción" : "canciones"} en el tono de esta reunión`
                : hayFiltros
                  ? `Solo resultados filtrados (${totalCanciones} canciones)`
                  : `Repertorio completo (${totalCanciones} canciones)`}
            </p>
          </div>
          <button
            type="button"
            disabled={descargando}
            onClick={onClose}
            aria-label="Cerrar exportación"
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] disabled:opacity-50 dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6">
          {error ? (
            <div className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] p-3 text-sm text-[#991B1B]">
              {error}
            </div>
          ) : null}

          {scope === "SETLIST" ? (
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
                ¿Cómo querés descargar los archivos?
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setFormato("UNIDO")}
                  aria-pressed={formato === "UNIDO"}
                  className={`flex min-h-[96px] flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition ${
                    formato === "UNIDO"
                      ? "border-[#005A70] bg-[#E6F2F4]/70 ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30]"
                      : "border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                    <FileDown className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                    Todo junto (1 PDF)
                  </span>
                  <span className="text-xs leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
                    Cuadernillo único con orden del día y todas las canciones
                    transpuestas.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormato("SEPARADOS_ZIP")}
                  aria-pressed={formato === "SEPARADOS_ZIP"}
                  className={`flex min-h-[96px] flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition ${
                    formato === "SEPARADOS_ZIP"
                      ? "border-[#005A70] bg-[#E6F2F4]/70 ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30]"
                      : "border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  }`}
                >
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                    <FileArchive className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                    Por separado (Varios PDF en .zip)
                  </span>
                  <span className="text-xs leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
                    Un archivo PDF independiente por canción, ya transpuesto al
                    tono de esta reunión.
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
              Contenido
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setModo("ACORDES")}
                aria-pressed={modo === "ACORDES"}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
                  modo === "ACORDES"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#DCD8CE] bg-white text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                }`}
              >
                <Music2 className="h-4 w-4" />
                <span>Músicos (acordes)</span>
              </button>
              <button
                type="button"
                onClick={() => setModo("LETRA")}
                aria-pressed={modo === "LETRA"}
                className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
                  modo === "LETRA"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#DCD8CE] bg-white text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                }`}
              >
                <FileText className="h-4 w-4" />
                <span>Solo letra</span>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-[#E6E3DC] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {modo === "ACORDES" ? (
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={incluirNotas}
                  onChange={(e) => setIncluirNotas(e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Incluir notas técnicas (teclado / sonido)</span>
              </label>
            ) : null}
            {scope === "CANCIONERO" ? (
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={incluirIndice}
                  onChange={(e) => setIncluirIndice(e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Incluir portada institucional e índice alfabético</span>
              </label>
            ) : null}
            {modo === "LETRA" && scope === "SETLIST" ? (
              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Las notas técnicas solo se muestran en modo Músicos (con
                acordes).
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
                Logo institucional
              </p>
              {logoSeleccionadoMeta ? (
                <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  {logoSeleccionadoMeta.nombre}
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {LOGOS_EXPORTACION_PDF.map((opt) => {
                const activo = logoId === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLogoId(opt.id)}
                    aria-pressed={activo}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2 text-center transition ${
                      activo
                        ? "border-[#005A70] bg-[#E6F2F4]/60 ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30]"
                        : "border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    <div className="h-10 w-10 overflow-hidden rounded-full border border-[#E6E3DC] bg-white">
                      <img
                        src={opt.src}
                        alt={opt.nombre}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span className="line-clamp-1 text-[10px] font-semibold leading-tight">
                      {opt.nombre}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E6E3DC] bg-white px-4 py-3 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <button
            type="button"
            disabled={descargando}
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#DCD8CE] bg-white px-4 text-sm font-semibold text-[#4E4B45] disabled:opacity-50 dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={descargando || totalCanciones === 0}
            onClick={() => void ejecutarDescarga()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
          >
            {descargando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : scope === "SETLIST" && formato === "SEPARADOS_ZIP" ? (
              <FileArchive className="h-4 w-4" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            <span>
              {descargando
                ? "Generando..."
                : scope === "SETLIST" && formato === "SEPARADOS_ZIP"
                  ? "Descargar ZIP"
                  : "Descargar PDF"}
            </span>
          </button>
        </footer>
      </div>
    </div>
  );
}
