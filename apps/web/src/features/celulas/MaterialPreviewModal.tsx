"use client";

import { Download, ExternalLink, Loader2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { MaterialItemDto } from "../../shared/contracts";

export interface MaterialPreviewModalProps {
  material: MaterialItemDto | null;
  onClose: () => void;
}

export function MaterialPreviewModal({
  material,
  onClose
}: MaterialPreviewModalProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-[2px] sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-[#E6E3DC] bg-white shadow-2xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-center justify-between gap-3 border-b border-[#EFECE6] px-4 py-3 dark:border-[#2B2E2C]">
          <div className="min-w-0">
            <h3
              id="preview-mat-titulo"
              className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE] sm:text-base"
            >
              {material.titulo}
            </h3>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Vista previa rápida ({material.formato})
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {url ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
              >
                {material.urlExterna ? (
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span className="hidden sm:inline">Abrir / Descargar</span>
              </a>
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
                className="max-h-[72vh] w-auto rounded-xl object-contain"
              />
            </div>
          ) : material.formato === "PDF" ? (
            <iframe
              src={url}
              title={material.titulo}
              className="h-[72vh] w-full rounded-xl border border-[#E6E3DC] dark:border-[#2B2E2C]"
            />
          ) : (
            <div className="py-10 text-center">
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Este formato se visualiza abriendo el recurso en una nueva pestaña.
              </p>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir recurso</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
