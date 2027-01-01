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
import { createPortal } from "react-dom";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CANCIONERO_PDF_LOGO_IDS,
  CancioneroPdfLogoIdDto,
  FormatoExportacionSetlistDto,
  ModoExportacionPdfDto,
  TAMANOS_FUENTE_PDF,
  TIPOGRAFIAS_PDF,
  TamanoFuentePdfDto,
  TipografiaPdfDto
} from "../../shared/contracts";
import { BRAND_LOGO_OPTIONS, useTheme } from "../../shared/theme/ThemeProvider";

const PDF_PREFS_STORAGE_KEY = "sami_cancionero_pdf_prefs_v1";

export interface PreferenciasPdfCancionero {
  tipografia: TipografiaPdfDto;
  tamanoFuente: TamanoFuentePdfDto;
  ajustarUnaPagina: boolean;
  logoId?: CancioneroPdfLogoIdDto;
}

export function leerPreferenciasPdfCancionero(
  fallbackLogoId?: string
): PreferenciasPdfCancionero & { logoId: CancioneroPdfLogoIdDto } {
  const defaultLogo = resolverLogoIdPdfValido(fallbackLogoId ?? "");
  if (typeof window === "undefined") {
    return {
      tipografia: "moderna",
      tamanoFuente: "NORMAL",
      ajustarUnaPagina: true,
      logoId: defaultLogo
    };
  }
  try {
    const raw = window.localStorage.getItem(PDF_PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        tipografia: "moderna",
        tamanoFuente: "NORMAL",
        ajustarUnaPagina: true,
        logoId: defaultLogo
      };
    }
    const parsed = JSON.parse(raw) as Partial<PreferenciasPdfCancionero>;
    const tipografia = (TIPOGRAFIAS_PDF as readonly string[]).includes(
      parsed.tipografia ?? ""
    )
      ? (parsed.tipografia as TipografiaPdfDto)
      : "moderna";
    const tamanoFuente = (TAMANOS_FUENTE_PDF as readonly string[]).includes(
      parsed.tamanoFuente ?? ""
    )
      ? (parsed.tamanoFuente as TamanoFuentePdfDto)
      : "NORMAL";
    const logoId =
      parsed.logoId &&
      (CANCIONERO_PDF_LOGO_IDS as readonly string[]).includes(parsed.logoId)
        ? parsed.logoId
        : defaultLogo;
    return {
      tipografia,
      tamanoFuente,
      ajustarUnaPagina: parsed.ajustarUnaPagina !== false,
      logoId
    };
  } catch {
    return {
      tipografia: "moderna",
      tamanoFuente: "NORMAL",
      ajustarUnaPagina: true,
      logoId: defaultLogo
    };
  }
}

export function guardarPreferenciasPdfCancionero(
  prefs: PreferenciasPdfCancionero
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PDF_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignorar errores de almacenamiento
  }
}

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

const TIPOGRAFIAS_OPCIONES: Array<{
  id: TipografiaPdfDto;
  nombre: string;
  detalle: string;
  sampleClass: string;
}> = [
  {
    id: "moderna",
    nombre: "Moderna",
    detalle: "Sans limpia + Mono nítida",
    sampleClass: "font-sans font-bold tracking-tight"
  },
  {
    id: "editorial",
    nombre: "Editorial",
    detalle: "Serif elegante + Mono",
    sampleClass: "font-serif font-bold"
  },
  {
    id: "clasica",
    nombre: "Clásica",
    detalle: "Himnario tradicional",
    sampleClass: "font-serif italic font-semibold"
  },
  {
    id: "compacta",
    nombre: "Compacta",
    detalle: "Máximo espacio en atril",
    sampleClass: "font-sans font-bold tracking-tighter"
  }
];

const TAMANOS_OPCIONES: Array<{
  id: TamanoFuentePdfDto;
  label: string;
}> = [
  { id: "COMPACTO", label: "Compacto" },
  { id: "NORMAL", label: "Normal" },
  { id: "GRANDE", label: "Grande" }
];

export function resolverLogoIdPdfValido(
  sidebarLogoId: string
): CancioneroPdfLogoIdDto {
  if ((CANCIONERO_PDF_LOGO_IDS as readonly string[]).includes(sidebarLogoId)) {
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
  const [tipografia, setTipografia] = useState<TipografiaPdfDto>("moderna");
  const [tamanoFuente, setTamanoFuente] =
    useState<TamanoFuentePdfDto>("NORMAL");
  const [ajustarUnaPagina, setAjustarUnaPagina] = useState(true);
  const [logoId, setLogoId] = useState<CancioneroPdfLogoIdDto>(() =>
    resolverLogoIdPdfValido(sidebarLogoId)
  );
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    const guardadas = leerPreferenciasPdfCancionero(sidebarLogoId);
    setTipografia(guardadas.tipografia);
    setTamanoFuente(guardadas.tamanoFuente);
    setAjustarUnaPagina(guardadas.ajustarUnaPagina);
    setLogoId(guardadas.logoId);
  }, [open, sidebarLogoId]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !descargando) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, descargando, onClose]);

  if (!open || !montado) return null;

  const hayFiltros = Boolean(
    filtrosCancionero?.q?.trim() ||
      filtrosCancionero?.etiqueta?.trim() ||
      filtrosCancionero?.tonalidad?.trim() ||
      filtrosCancionero?.conAcordes
  );

  const persistirActual = (
    patch?: Partial<PreferenciasPdfCancionero>
  ): PreferenciasPdfCancionero => {
    const next: PreferenciasPdfCancionero = {
      tipografia: patch?.tipografia ?? tipografia,
      tamanoFuente: patch?.tamanoFuente ?? tamanoFuente,
      ajustarUnaPagina: patch?.ajustarUnaPagina ?? ajustarUnaPagina,
      logoId: patch?.logoId ?? logoId
    };
    guardarPreferenciasPdfCancionero(next);
    return next;
  };

  const ejecutarDescarga = async () => {
    setDescargando(true);
    setError(null);
    persistirActual();
    try {
      const resultado =
        scope === "SETLIST"
          ? await samiWebApi.exportarSetlistPdf(reunionId!, {
              formato,
              modo,
              incluirNotas,
              logoId,
              tipografia,
              tamanoFuente,
              ajustarUnaPagina
            })
          : await samiWebApi.exportarCancioneroPdf({
              modo,
              q: filtrosCancionero?.q,
              etiqueta: filtrosCancionero?.etiqueta,
              tonalidad: filtrosCancionero?.tonalidad,
              conAcordes: filtrosCancionero?.conAcordes,
              incluirIndice,
              incluirNotas,
              logoId,
              tipografia,
              tamanoFuente,
              ajustarUnaPagina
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

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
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
        className="relative flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] shadow-2xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {scope === "SETLIST"
                ? "Exportar setlist"
                : "Exportar cancionero en PDF"}
            </h2>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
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
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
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
                  className={`flex min-h-[88px] flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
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
                    Cuadernillo editorial con orden del día y páginas reales.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormato("SEPARADOS_ZIP")}
                  aria-pressed={formato === "SEPARADOS_ZIP"}
                  className={`flex min-h-[88px] flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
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
                    Un PDF por canción, ya transpuesto al tono de esta reunión.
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
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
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
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold transition ${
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

          {/* Selector de Tipografía (4 presets curados) */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
              Tipografía
            </p>
            <div className="grid grid-cols-2 gap-2">
              {TIPOGRAFIAS_OPCIONES.map((opt) => {
                const activo = tipografia === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => {
                      setTipografia(opt.id);
                      persistirActual({ tipografia: opt.id });
                    }}
                    className={`flex min-h-[56px] items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                      activo
                        ? "border-[#005A70] bg-[#E6F2F4]/60 ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30]"
                        : "border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E6E3DC] bg-[#FCFAF6] text-base text-[#005A70] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF] ${opt.sampleClass}`}
                    >
                      Aa
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-tight">
                        {opt.nombre}
                      </span>
                      <span className="block truncate text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                        {opt.detalle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selector segmentado de Tamaño de letra */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
              Tamaño de letra
            </p>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCD8CE] bg-white p-1 dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
              {TAMANOS_OPCIONES.map((opt) => {
                const activo = tamanoFuente === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => {
                      setTamanoFuente(opt.id);
                      persistirActual({ tamanoFuente: opt.id });
                    }}
                    className={`min-h-[40px] rounded-lg text-sm font-semibold transition ${
                      activo
                        ? "bg-[#005A70] text-white"
                        : "text-[#4E4B45] hover:bg-[#F7F5F0] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={ajustarUnaPagina}
                onChange={(e) => {
                  setAjustarUnaPagina(e.target.checked);
                  persistirActual({ ajustarUnaPagina: e.target.checked });
                }}
                className="h-4 w-4 accent-[#005A70]"
              />
              <span>Intentar ajustar cada canción en 1 página</span>
            </label>
            {modo === "ACORDES" ? (
              <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 text-sm">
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
              <label className="flex min-h-[34px] cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={incluirIndice}
                  onChange={(e) => setIncluirIndice(e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Incluir portada institucional e índice alfabético</span>
              </label>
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
                    onClick={() => {
                      setLogoId(opt.id);
                      persistirActual({ logoId: opt.id });
                    }}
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

        <footer className="sticky bottom-0 flex shrink-0 items-center justify-end gap-2.5 border-t border-[var(--border)] bg-[var(--surface)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            disabled={descargando}
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-sm font-semibold text-[var(--text)] disabled:opacity-50"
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
    </div>,
    document.body
  );
}
