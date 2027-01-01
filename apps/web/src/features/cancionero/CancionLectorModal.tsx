"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  Loader2,
  Minus,
  Music2,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  X
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { samiWebApi } from "../../shared/api/sami-api";
import { useTheme } from "../../shared/theme/ThemeProvider";
import { leerPreferenciasPdfCancionero } from "./ExportarCancioneroPdfModal";
import {
  calcularDeltaSemitonos,
  esLineaDeAcordes,
  esTextoChordPro,
  extraerSoloLetra,
  parsearLineaChordProSegmentos,
  transponerTexto,
  transponerTonalidad
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

const FONT_SIZE_KEY = "sami_cancionero_font_size";
const FONT_SIZE_MIN = 11;
const FONT_SIZE_MAX = 20;
const FONT_SIZE_DEFAULT = 13;

export interface CancionLectorModalProps {
  open: boolean;
  cancionId: string | null;
  tonalidadInicial?: string | null;
  notasEquipo?: string | null;
  modoInicial?: "LETRA" | "ACORDES";
  puedeEditar?: boolean;
  onClose: () => void;
  onEditar?: (cancionId: string) => void;
}

export function CancionLectorModal({
  open,
  cancionId,
  tonalidadInicial,
  notasEquipo,
  modoInicial = "LETRA",
  puedeEditar = false,
  onClose,
  onEditar
}: CancionLectorModalProps) {
  const { sidebarLogoId } = useTheme();
  const [modo, setModo] = useState<"LETRA" | "ACORDES">(modoInicial);
  const [deltaSemitonos, setDeltaSemitonos] = useState(0);
  const [fontSize, setFontSize] = useState(FONT_SIZE_DEFAULT);
  const [copiado, setCopiado] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [notasExpandidas, setNotasExpandidas] = useState(false);
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(FONT_SIZE_KEY));
      if (Number.isFinite(saved) && saved >= FONT_SIZE_MIN && saved <= FONT_SIZE_MAX) {
        setFontSize(saved);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const query = useQuery({
    queryKey: samiQueryKeys.cancioneroDetalle(cancionId ?? "none"),
    queryFn: () => samiWebApi.obtenerCancion(cancionId!),
    enabled: open && Boolean(cancionId)
  });

  const cancion = query.data;

  // Inicializar modo y delta cuando cambia la canción o se abre el lector
  useEffect(() => {
    if (!open || !cancion) return;
    const tieneAcordes = Boolean(cancion.letraConAcordes?.trim());
    if (modoInicial === "ACORDES" && tieneAcordes) {
      setModo("ACORDES");
    } else if (modoInicial === "LETRA") {
      setModo("LETRA");
    } else {
      setModo(tieneAcordes ? "ACORDES" : "LETRA");
    }

    if (tonalidadInicial && cancion.tonalidadBase) {
      const delta = calcularDeltaSemitonos(
        cancion.tonalidadBase,
        tonalidadInicial
      );
      setDeltaSemitonos(delta);
    } else {
      setDeltaSemitonos(0);
    }
  }, [open, cancion?.id, cancion?.tonalidadBase, tonalidadInicial, modoInicial]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const cambiarFontSize = (step: number) => {
    setFontSize((prev) => {
      const next = Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, prev + step));
      try {
        window.localStorage.setItem(FONT_SIZE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const tieneAcordes = Boolean(cancion?.letraConAcordes?.trim());

  const tonalidadActual = useMemo(() => {
    if (!cancion?.tonalidadBase) return null;
    return transponerTonalidad(cancion.tonalidadBase, deltaSemitonos);
  }, [cancion?.tonalidadBase, deltaSemitonos]);

  const formatoDetectado = useMemo(() => {
    if (!cancion?.letraConAcordes) return "LINEAS" as const;
    if (cancion.formatoAcordes === "CHORDPRO") return "CHORDPRO" as const;
    return esTextoChordPro(cancion.letraConAcordes)
      ? ("CHORDPRO" as const)
      : ("LINEAS" as const);
  }, [cancion?.formatoAcordes, cancion?.letraConAcordes]);

  const letraConAcordesTranspuesta = useMemo(() => {
    if (!cancion?.letraConAcordes) return "";
    return transponerTexto(cancion.letraConAcordes, deltaSemitonos, {
      formato: formatoDetectado,
      tonalidadBase: cancion.tonalidadBase,
      tonalidadDestino: tonalidadActual
    });
  }, [cancion?.letraConAcordes, deltaSemitonos, formatoDetectado, cancion?.tonalidadBase, tonalidadActual]);

  const letraSoloTexto = useMemo(() => {
    if (!cancion) return "";
    if (cancion.letraLimpia?.trim()) return cancion.letraLimpia;
    if (cancion.letraConAcordes?.trim()) {
      return extraerSoloLetra(cancion.letraConAcordes, formatoDetectado);
    }
    return "";
  }, [cancion, formatoDetectado]);

  const copiarLetra = async () => {
    const texto = modo === "ACORDES" && tieneAcordes ? letraConAcordesTranspuesta : letraSoloTexto;
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // fallback silencioso
    }
  };

  const descargarPdf = async () => {
    if (!cancion) return;
    setDescargandoPdf(true);
    try {
      const prefs = leerPreferenciasPdfCancionero(sidebarLogoId);
      const { blob, filename } = await samiWebApi.exportarCancionIndividualPdf(
        cancion.id,
        {
          modo: modo === "ACORDES" && tieneAcordes ? "ACORDES" : "LETRA",
          tonalidadDestino: tonalidadActual ?? cancion.tonalidadBase,
          incluirNotas: true,
          logoId: prefs.logoId,
          tipografia: prefs.tipografia,
          tamanoFuente: prefs.tamanoFuente,
          ajustarUnaPagina: prefs.ajustarUnaPagina
        }
      );
      descargarBlobArchivo(blob, filename);
    } catch {
      // silencioso o handled en consola
    } finally {
      setDescargandoPdf(false);
    }
  };

  if (!open || !montado) return null;

  return createPortal(
    <div
      data-no-swipe="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/60 p-0 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={cancion ? `Lector de ${cancion.titulo}` : "Lector de canción"}
      onClick={onClose}
    >
      <div
        data-no-swipe="true"
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FCFAF6] text-[#1C1B18] sm:h-[90vh] sm:max-w-4xl sm:rounded-2xl sm:border sm:border-[#DCD8CE] dark:bg-[#171918] dark:text-[#F3F2EE] dark:sm:border-[#2B2E2C]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera con Volver fijo en mobile */}
        <header className="flex shrink-0 items-start justify-between gap-2.5 border-b border-[#E6E3DC] bg-white px-3 py-3 sm:px-6 sm:py-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="flex min-w-0 flex-1 items-start gap-2">
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver al setlist"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#005A70] sm:hidden dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Volver</span>
            </button>
            <div className="min-w-0 flex-1 space-y-1">
              <h2 className="truncate text-[16px] font-bold tracking-tight sm:text-xl">
                {cancion?.titulo ?? "Cargando canción..."}
              </h2>
            {cancion ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                {cancion.artista ? <span>{cancion.artista}</span> : null}
                {cancion.tonalidadBase ? (
                  <span className="inline-flex items-center rounded-full border border-[#BFE0E5] bg-[#E6F2F4] px-2 py-0.5 font-semibold text-[#005A70] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                    Tono {tonalidadActual ?? cancion.tonalidadBase}
                    {deltaSemitonos !== 0
                      ? ` (orig. ${cancion.tonalidadBase})`
                      : ""}
                  </span>
                ) : null}
                {cancion.bpm ? <span>{cancion.bpm} BPM</span> : null}
                {cancion.compas ? <span>{cancion.compas}</span> : null}
                {cancion.etiquetas.map((et) => (
                  <span
                    key={et}
                    className="rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-2 py-0.5 font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                  >
                    {et}
                  </span>
                ))}
              </div>
            ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {puedeEditar && cancion && onEditar ? (
              <button
                type="button"
                onClick={() => onEditar(cancion.id)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Editar</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar lector"
              className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] transition hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Barra de atril */}
        {cancion ? (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#E6E3DC] bg-[#F7F5F0] px-4 py-2.5 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#202322]">
            {/* Selector de modo */}
            <div className="inline-flex rounded-xl border border-[#DCD8CE] bg-white p-0.5 dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
              <button
                type="button"
                onClick={() => setModo("LETRA")}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                  modo === "LETRA"
                    ? "bg-[#005A70] text-white"
                    : "text-[#4E4B45] hover:text-[#1C1B18] dark:text-[#C8C4BC]"
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Solo letra</span>
              </button>
              <button
                type="button"
                disabled={!tieneAcordes}
                onClick={() => setModo("ACORDES")}
                title={
                  tieneAcordes
                    ? "Ver acordes y notas para músicos"
                    : "Esta canción todavía no tiene acordes cargados"
                }
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                  modo === "ACORDES"
                    ? "bg-[#005A70] text-white"
                    : "text-[#4E4B45] hover:text-[#1C1B18] dark:text-[#C8C4BC]"
                }`}
              >
                <Music2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Músicos</span>
              </button>
            </div>

            {/* Transpositor + Tamaño + Copiar */}
            <div className="flex flex-wrap items-center gap-2">
              {modo === "ACORDES" && tieneAcordes ? (
                <div className="inline-flex items-center rounded-xl border border-[#DCD8CE] bg-white p-0.5 tabular-nums dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
                  <button
                    type="button"
                    aria-label="Bajar medio tono"
                    onClick={() => setDeltaSemitonos((d) => d - 1)}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg text-[#1C1B18] hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#2A2E2C]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-[54px] px-1.5 text-center text-xs font-bold text-[#005A70] dark:text-[#7DD3DF]">
                    {tonalidadActual ??
                      (deltaSemitonos === 0
                        ? "Orig"
                        : `${deltaSemitonos > 0 ? "+" : ""}${deltaSemitonos}`)}
                  </span>
                  <button
                    type="button"
                    aria-label="Subir medio tono"
                    onClick={() => setDeltaSemitonos((d) => d + 1)}
                    className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg text-[#1C1B18] hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#2A2E2C]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {deltaSemitonos !== 0 ? (
                    <button
                      type="button"
                      aria-label="Volver al tono original"
                      title="Volver al tono original"
                      onClick={() => setDeltaSemitonos(0)}
                      className="inline-flex h-[38px] items-center gap-1 rounded-lg border-l border-[#E6E3DC] px-2.5 text-[11px] font-semibold text-[#6E6B63] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:text-[#C8C4BC]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Orig</span>
                    </button>
                  ) : null}
                </div>
              ) : null}

              <div className="inline-flex items-center rounded-xl border border-[#DCD8CE] bg-white p-0.5 tabular-nums dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
                <button
                  type="button"
                  aria-label="Reducir tamaño de texto"
                  onClick={() => cambiarFontSize(-1)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg text-xs font-bold hover:bg-[#F7F5F0] dark:hover:bg-[#2A2E2C]"
                >
                  A-
                </button>
                <span className="px-1 text-[11px] font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                  {fontSize}
                </span>
                <button
                  type="button"
                  aria-label="Aumentar tamaño de texto"
                  onClick={() => cambiarFontSize(1)}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-lg text-xs font-bold hover:bg-[#F7F5F0] dark:hover:bg-[#2A2E2C]"
                >
                  A+
                </button>
              </div>

              <button
                type="button"
                disabled={descargandoPdf}
                onClick={() => void descargarPdf()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#D4EBF0] disabled:opacity-50 dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
              >
                {descargandoPdf ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span>PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void copiarLetra()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#E6F2F4] hover:text-[#005A70] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                {copiado ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#156A3B]" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>
                      {modo === "ACORDES" ? "Copiar" : "Copiar letra"}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : null}

        {/* Contenido principal */}
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 py-3.5 [touch-action:pan-y] sm:px-8 sm:py-6">
          {query.isLoading ? (
            <div className="flex h-48 items-center justify-center gap-2 text-sm text-[#6E6B63]">
              <Loader2 className="h-5 w-5 animate-spin text-[#005A70]" />
              <span>Cargando partitura...</span>
            </div>
          ) : query.isError || !cancion ? (
            <div className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] p-4 text-sm text-[#991B1B]">
              No se pudo cargar la canción. Verificá tu conexión e intentá nuevamente.
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-3 sm:space-y-4">
              {/* Nota puntual de la reunión (setlist) */}
              {notasEquipo ? (
                <div className="rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3 py-2 text-xs text-[#004657] sm:px-4 sm:py-3 sm:text-sm dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#9CE0EA]">
                  <span className="font-semibold">Nota para esta fecha: </span>
                  {notasEquipo}
                </div>
              ) : null}

              {/* Notas técnicas compactas colapsables en 1 línea */}
              {modo === "ACORDES" && cancion.notas ? (
                <div className="overflow-hidden rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/80 dark:border-[#2B2E2C] dark:bg-[#202322]">
                  <button
                    type="button"
                    aria-expanded={notasExpandidas}
                    onClick={() => setNotasExpandidas((v) => !v)}
                    className="flex min-h-[40px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[#4E4B45] dark:text-[#C8C4BC]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#7DD3DF]"
                        aria-hidden="true"
                      />
                      <span className="shrink-0 font-bold uppercase tracking-wide text-[#005A70] dark:text-[#7DD3DF]">
                        Sonido:
                      </span>
                      <span className={notasExpandidas ? "break-words" : "truncate"}>
                        {cancion.notas.replace(/\s+/g, " ").trim()}
                      </span>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#6E6B63] transition-transform ${
                        notasExpandidas ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {notasExpandidas ? (
                    <div className="border-t border-[#E6E3DC] bg-white px-3 py-2.5 text-xs whitespace-pre-wrap text-[#4E4B45] sm:text-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]">
                      {cancion.notas}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Cuerpo de letra / acordes */}
              <div className="w-full max-w-full overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                {modo === "ACORDES" && tieneAcordes ? (
                  formatoDetectado === "CHORDPRO" ? (
                    <div
                      data-horizontal-scroll="true"
                      data-no-swipe="true"
                      className="w-full max-w-full overflow-x-auto px-3 py-3 [touch-action:pan-x_pan-y] sm:px-5 sm:py-4"
                      style={{ fontSize: `${fontSize}px`, lineHeight: 1.45 }}
                    >
                      <div className="min-w-max space-y-2.5 font-sans">
                        {letraConAcordesTranspuesta.split("\n").map((linea, idx) => {
                          if (!linea.trim()) {
                            return <div key={idx} className="h-3" />;
                          }
                          const segmentos = parsearLineaChordProSegmentos(linea);
                          return (
                            <div key={idx} className="flex items-end gap-x-0">
                              {segmentos.map((seg, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="inline-flex flex-col leading-snug"
                                >
                                  <span className="min-h-[1.15em] pr-1 font-mono text-[0.82em] font-bold text-[#005A70] dark:text-[#67C6D4]">
                                    {seg.acorde || "\u00A0"}
                                  </span>
                                  <span className="whitespace-pre">
                                    {seg.texto || "\u00A0"}
                                  </span>
                                </span>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div
                      data-horizontal-scroll="true"
                      data-no-swipe="true"
                      className="w-full max-w-full overflow-x-auto px-3 py-3 [touch-action:pan-x_pan-y] sm:px-5 sm:py-4"
                    >
                      <pre
                        className="m-0 min-w-max font-mono leading-[1.45]"
                        style={{ fontSize: `${fontSize}px` }}
                      >
                        {letraConAcordesTranspuesta
                          .split("\n")
                          .map((linea, idx) => {
                            const esAcorde = esLineaDeAcordes(linea);
                            return (
                              <div
                                key={idx}
                                className={
                                  esAcorde
                                    ? "font-bold text-[#005A70] dark:text-[#67C6D4]"
                                    : "text-[#1C1B18] dark:text-[#F3F2EE]"
                                }
                              >
                                {linea || " "}
                              </div>
                            );
                          })}
                      </pre>
                    </div>
                  )
                ) : (
                  <div
                    className="whitespace-pre-wrap break-words px-4 py-4 font-sans text-[#1C1B18] sm:px-6 sm:py-5 dark:text-[#F3F2EE]"
                    style={{ fontSize: `${Math.max(15, fontSize)}px`, lineHeight: 1.55 }}
                  >
                    {letraSoloTexto || "Esta canción todavía no tiene letra cargada."}
                  </div>
                )}
              </div>

              {/* Enlaces externos seguros */}
              {cancion.urlYoutube || cancion.urlSpotify ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {cancion.urlYoutube ? (
                    <a
                      href={cancion.urlYoutube}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#A82020]" />
                      <span>Escuchar en YouTube</span>
                    </a>
                  ) : null}
                  {cancion.urlSpotify ? (
                    <a
                      href={cancion.urlSpotify}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#156A3B]" />
                      <span>Escuchar en Spotify</span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
