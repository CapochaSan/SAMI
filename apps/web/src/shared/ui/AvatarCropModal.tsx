"use client";

import {
  Check,
  Loader2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut
} from "lucide-react";
import { PointerEvent, useCallback, useEffect, useRef, useState } from "react";

const VIEWPORT_PX = 240;
const EXPORT_PX = 256;

export interface AvatarCropModalProps {
  file: File | null;
  guardando?: boolean;
  onCancel: () => void;
  onConfirm: (webpBlob: Blob) => Promise<void> | void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function dibujarEnCanvas(
  canvas: HTMLCanvasElement,
  size: number,
  img: HTMLImageElement,
  zoom: number,
  rotacion: number,
  offset: { x: number; y: number }
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const effW = rotacion % 180 === 0 ? img.naturalWidth : img.naturalHeight;
  const effH = rotacion % 180 === 0 ? img.naturalHeight : img.naturalWidth;
  if (!effW || !effH) return;

  const baseScale = VIEWPORT_PX / Math.min(effW, effH);
  const factor = size / VIEWPORT_PX;
  const drawScale = baseScale * zoom * factor;

  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(size / 2 + offset.x * factor, size / 2 + offset.y * factor);
  ctx.rotate((rotacion * Math.PI) / 180);
  ctx.drawImage(
    img,
    (-img.naturalWidth * drawScale) / 2,
    (-img.naturalHeight * drawScale) / 2,
    img.naturalWidth * drawScale,
    img.naturalHeight * drawScale
  );
  ctx.restore();
}

export function AvatarCropModal({
  file,
  guardando = false,
  onCancel,
  onConfirm
}: AvatarCropModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);

  const [imagenLista, setImagenLista] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotacion, setRotacion] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [arrastrando, setArrastrando] = useState(false);

  const clampearOffset = useCallback(
    (
      cand: { x: number; y: number },
      nextZoom: number,
      nextRot: number
    ): { x: number; y: number } => {
      const img = imgRef.current;
      if (!img) return { x: 0, y: 0 };
      const effW = nextRot % 180 === 0 ? img.naturalWidth : img.naturalHeight;
      const effH = nextRot % 180 === 0 ? img.naturalHeight : img.naturalWidth;
      if (!effW || !effH) return { x: 0, y: 0 };
      const scale = (VIEWPORT_PX / Math.min(effW, effH)) * nextZoom;
      const maxX = Math.max(0, (effW * scale - VIEWPORT_PX) / 2);
      const maxY = Math.max(0, (effH * scale - VIEWPORT_PX) / 2);
      return {
        x: clamp(cand.x, -maxX, maxX),
        y: clamp(cand.y, -maxY, maxY)
      };
    },
    []
  );

  // Cargar imagen seleccionada
  useEffect(() => {
    if (!file) {
      imgRef.current = null;
      setImagenLista(false);
      setErrorCarga(null);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    setImagenLista(false);
    setErrorCarga(null);
    setZoom(1);
    setRotacion(0);
    setOffset({ x: 0, y: 0 });

    img.onload = () => {
      imgRef.current = img;
      setImagenLista(true);
    };
    img.onerror = () => {
      imgRef.current = null;
      setErrorCarga("No pudimos leer la imagen seleccionada.");
    };
    img.src = objectUrl;

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  // Redibujar vista previa en vivo
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !imagenLista) return;
    dibujarEnCanvas(canvas, VIEWPORT_PX, img, zoom, rotacion, offset);
  }, [imagenLista, zoom, rotacion, offset]);

  // Cerrar con Escape
  useEffect(() => {
    if (!file) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !guardando) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [file, guardando, onCancel]);

  if (!file) return null;

  function manejarPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!imagenLista || guardando) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origOffsetX: offset.x,
      origOffsetY: offset.y
    };
    setArrastrando(true);
  }

  function manejarPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    setOffset(
      clampearOffset(
        { x: d.origOffsetX + dx, y: d.origOffsetY + dy },
        zoom,
        rotacion
      )
    );
  }

  function manejarPointerUp(e: PointerEvent<HTMLDivElement>) {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setArrastrando(false);
  }

  function actualizarZoom(nextZoom: number) {
    const z = clamp(Number(nextZoom.toFixed(2)), 1, 3);
    setZoom(z);
    setOffset((prev) => clampearOffset(prev, z, rotacion));
  }

  function rotar(delta: -90 | 90) {
    const nextRot = (rotacion + delta + 360) % 360;
    setRotacion(nextRot);
    setOffset((prev) => clampearOffset(prev, zoom, nextRot));
  }

  async function manejarConfirmar() {
    const img = imgRef.current;
    if (!img || !imagenLista || guardando) return;

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = EXPORT_PX;
    exportCanvas.height = EXPORT_PX;
    dibujarEnCanvas(exportCanvas, EXPORT_PX, img, zoom, rotacion, offset);

    const blob = await new Promise<Blob | null>((resolve) => {
      exportCanvas.toBlob((res) => resolve(res), "image/webp", 0.86);
    });
    if (!blob) {
      setErrorCarga("No pudimos generar la imagen recortada en WebP.");
      return;
    }
    await onConfirm(blob);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="avatar-crop-title"
              className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Encuadrar foto de perfil
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Arrastrá la imagen y ajustá el zoom o la rotación antes de guardar.
            </p>
          </div>
          <button
            type="button"
            disabled={guardando}
            onClick={onCancel}
            aria-label="Cerrar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6E6B63] transition hover:bg-[#F2EFE9] disabled:opacity-50 dark:text-[#9E9B93] dark:hover:bg-[#242725]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Área de recorte circular */}
        <div className="mt-4 flex flex-col items-center">
          <div
            onPointerDown={manejarPointerDown}
            onPointerMove={manejarPointerMove}
            onPointerUp={manejarPointerUp}
            onPointerCancel={manejarPointerUp}
            style={{ width: VIEWPORT_PX, height: VIEWPORT_PX }}
            className={`relative select-none overflow-hidden rounded-full border-2 border-[#005A70] bg-[#F2EFE9] shadow-inner touch-none dark:border-[#67C6D4] dark:bg-[#242725] ${
              arrastrando ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <canvas
              ref={previewCanvasRef}
              width={VIEWPORT_PX}
              height={VIEWPORT_PX}
              className="block h-full w-full"
            />
            {!imagenLista && !errorCarga ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#005A70] dark:text-[#67C6D4]" />
              </div>
            ) : null}
          </div>

          {errorCarga ? (
            <p className="mt-3 rounded-lg bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#B91C1C]">
              {errorCarga}
            </p>
          ) : null}
        </div>

        {/* Controles de Zoom y Rotación */}
        <div className="mt-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={!imagenLista || guardando || zoom <= 1}
              onClick={() => actualizarZoom(zoom - 0.15)}
              aria-label="Alejar zoom"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] transition hover:bg-[#EFECE6] disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <input
              type="range"
              aria-label="Zoom de la foto"
              min={1}
              max={3}
              step={0.05}
              disabled={!imagenLista || guardando}
              value={zoom}
              onChange={(e) => actualizarZoom(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-[#005A70]"
            />
            <button
              type="button"
              disabled={!imagenLista || guardando || zoom >= 3}
              onClick={() => actualizarZoom(zoom + 0.15)}
              aria-label="Acercar zoom"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] transition hover:bg-[#EFECE6] disabled:opacity-40 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-11 text-right text-xs font-semibold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              {zoom.toFixed(1)}x
            </span>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              disabled={!imagenLista || guardando}
              onClick={() => rotar(-90)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EFECE6] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rotar izq.</span>
            </button>
            <button
              type="button"
              disabled={!imagenLista || guardando}
              onClick={() => rotar(90)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EFECE6] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rotar der.</span>
            </button>
          </div>
        </div>

        {/* Acciones del modal */}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={guardando}
            onClick={onCancel}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] disabled:opacity-50 dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!imagenLista || guardando}
            onClick={() => void manejarConfirmar()}
            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            {guardando ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{guardando ? "Guardando..." : "Guardar foto"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
