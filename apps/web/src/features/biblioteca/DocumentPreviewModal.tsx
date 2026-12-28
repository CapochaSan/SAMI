"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { MaterialItemDto } from "../../shared/contracts";

export interface DocumentPreviewModalProps {
  material: MaterialItemDto | null;
  onClose: () => void;
}

function isMobileOrSafariTouch(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  return isIos || window.matchMedia("(max-width: 767px)").matches;
}

function PdfCanvasViewer({ url, title }: { url: string; title: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<{
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (o: { scale: number }) => { width: number; height: number };
      render: (ctx: {
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
      }) => { promise: Promise<void>; cancel?: () => void };
    }>;
  } | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setPageNum(1);

    async function loadPdf() {
      try {
        const pdfjsLib = await import("pdfjs-dist");
        pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
        const task = pdfjsLib.getDocument({ url, withCredentials: false });
        const loaded = await task.promise;
        if (!cancelled) {
          setPdfDoc(loaded as unknown as typeof pdfDoc);
          setNumPages(loaded.numPages);
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setFailed(true);
          setLoading(false);
        }
      }
    }

    void loadPdf();
    return () => {
      cancelled = true;
    };
  }, [url]);

  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let renderTask: { cancel?: () => void } | null = null;
    let active = true;

    async function renderPage() {
      if (!pdfDoc || !canvasRef.current) return;
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (!active || !canvasRef.current) return;
        const containerW =
          canvasRef.current.parentElement?.clientWidth || window.innerWidth - 40;
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.max(0.6, (containerW - 8) / baseViewport.width);
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const viewport = page.getViewport({ scale: fitScale * zoom * dpr });

        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const task = page.render({ canvasContext: ctx, viewport });
        renderTask = task;
        await task.promise;
      } catch {
        if (active) setFailed(true);
      }
    }

    void renderPage();
    return () => {
      active = false;
      renderTask?.cancel?.();
    };
  }, [pdfDoc, pageNum, zoom]);

  if (loading) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-2 text-sm text-[#6E6B63]">
        <Loader2 className="h-5 w-5 animate-spin text-[#005A70]" />
        <span>Preparando vista previa del PDF...</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="space-y-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-6 text-center dark:border-[#2B2E2C] dark:bg-[#242725]">
        <FileText className="mx-auto h-8 w-8 text-[#005A70] dark:text-[#67C6D4]" />
        <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
          No pudimos renderizar el PDF dentro del navegador.
        </p>
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          Podés abrirlo en el visor nativo del dispositivo o descargarlo directamente.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Abrir en visor nativo</span>
          </a>
          <a
            href={url}
            download
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-4 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Descargar</span>
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={pageNum <= 1}
            onClick={() => setPageNum((p) => Math.max(1, p - 1))}
            aria-label="Página anterior"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[74px] text-center text-xs font-semibold tabular-nums">
            {pageNum} de {numPages}
          </span>
          <button
            type="button"
            disabled={pageNum >= numPages}
            onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
            aria-label="Página siguiente"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={zoom <= 0.75}
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
            aria-label="Alejar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="min-w-[44px] text-center text-xs font-semibold tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            disabled={zoom >= 2.25}
            onClick={() => setZoom((z) => Math.min(2.25, Number((z + 0.25).toFixed(2))))}
            aria-label="Acercar"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="overflow-auto rounded-xl border border-[#E6E3DC] bg-[#EAE7E0] p-2 dark:border-[#2B2E2C] dark:bg-[#121413]">
        <canvas
          ref={canvasRef}
          aria-label={`Página ${pageNum} de ${title}`}
          className="mx-auto block rounded shadow-sm"
        />
      </div>
    </div>
  );
}

export function DocumentPreviewModal({
  material,
  onClose
}: DocumentPreviewModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [useCanvasMode, setUseCanvasMode] = useState(false);

  useEffect(() => {
    setUseCanvasMode(isMobileOrSafariTouch());
  }, []);

  useEffect(() => {
    if (!material) {
      setUrl(null);
      setError(null);
      return;
    }

    let activo = true;
    async function resolver() {
      if (material!.urlExterna) {
        setUrl(material!.urlExterna);
        return;
      }
      if (material!.urlDescarga) {
        setUrl(material!.urlDescarga);
        return;
      }
      setCargando(true);
      setError(null);
      try {
        const res = await samiWebApi.obtenerDescargaMaterial(material!.id);
        if (activo) setUrl(res.url);
      } catch {
        if (activo) setError("No pudimos obtener la vista previa del archivo.");
      } finally {
        if (activo) setCargando(false);
      }
    }

    void resolver();
    return () => {
      activo = false;
    };
  }, [material]);

  useEffect(() => {
    if (!material) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [material, onClose]);

  if (!material) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-mat-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-2 backdrop-blur-[2px] sm:p-5"
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col rounded-2xl border border-[#E6E3DC] bg-white shadow-2xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-center justify-between gap-2 border-b border-[#EFECE6] px-4 py-3 dark:border-[#2B2E2C]">
          <div className="min-w-0">
            <h3
              id="preview-mat-titulo"
              className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-base"
            >
              {material.titulo}
            </h3>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Vista previa ({material.formato})
              {material.autorNombre ? ` · ${material.autorNombre}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {url ? (
              <>
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Abrir en visor nativo</span>
                </a>
                {!material.urlExterna ? (
                  <a
                    href={url}
                    download
                    aria-label="Descargar archivo"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#6E6B63] hover:bg-[#F2EFE9] dark:text-[#9E9B93] dark:hover:bg-[#242725]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-3 sm:p-4">
          {cargando ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-[#6E6B63]">
              <Loader2 className="h-5 w-5 animate-spin text-[#005A70]" />
              <span>Cargando vista previa...</span>
            </div>
          ) : error ? (
            <p className="rounded-xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]">
              {error}
            </p>
          ) : !url ? null : material.formato === "IMAGEN" ? (
            <div className="flex justify-center">
              <img
                src={url}
                alt={material.titulo}
                className="max-h-[72dvh] w-auto rounded-xl object-contain"
              />
            </div>
          ) : material.formato === "AUDIO" ? (
            <div className="mx-auto max-w-md space-y-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-6 text-center dark:border-[#2B2E2C] dark:bg-[#242725]">
              <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Reproductor de audio
              </p>
              <audio controls src={url} className="w-full" />
            </div>
          ) : material.formato === "PDF" ? (
            useCanvasMode ? (
              <PdfCanvasViewer url={url} title={material.titulo} />
            ) : (
              <div className="space-y-2">
                <iframe
                  src={url}
                  title={material.titulo}
                  className="h-[72dvh] w-full rounded-xl border border-[#E6E3DC] dark:border-[#2B2E2C]"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setUseCanvasMode(true)}
                    className="text-xs font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                  >
                    ¿No carga bien? Usar visor interactivo por páginas
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="mx-auto max-w-md space-y-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-8 text-center dark:border-[#2B2E2C] dark:bg-[#242725]">
              <FileText className="mx-auto h-9 w-9 text-[#005A70] dark:text-[#67C6D4]" />
              <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                Este recurso ({material.formato}) se abre mejor en su aplicación
                nativa o navegador.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Abrir recurso</span>
                </a>
                {!material.urlExterna ? (
                  <a
                    href={url}
                    download
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-4 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Descargar</span>
                  </a>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
