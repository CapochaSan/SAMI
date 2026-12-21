"use client";

import jsQR from "jsqr";
import { Camera, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export interface QrCameraScannerProps {
  onScan: (rawText: string) => void;
  onClose: () => void;
}

export function QrCameraScanner({ onScan, onClose }: QrCameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const detectadoRef = useRef(false);

  const [iniciando, setIniciando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const detenerCamara = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let activo = true;
    detectadoRef.current = false;

    async function iniciar() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (activo) {
          setError(
            "Tu navegador o dispositivo no permite acceder a la cámara desde esta vista."
          );
          setIniciando(false);
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false
        });

        if (!activo) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        if (!activo) {
          detenerCamara();
          return;
        }

        setIniciando(false);

        const escanearFrame = () => {
          if (!activo || detectadoRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = v.videoWidth;
            const h = v.videoHeight;
            if (w > 0 && h > 0) {
              c.width = w;
              c.height = h;
              const ctx = c.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imgData.data, w, h, {
                  inversionAttempts: "dontInvert"
                });
                if (code?.data) {
                  detectadoRef.current = true;
                  detenerCamara();
                  onScan(code.data);
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(escanearFrame);
        };

        rafRef.current = requestAnimationFrame(escanearFrame);
      } catch (err) {
        if (!activo) return;
        const nombre = err instanceof Error ? err.name : "";
        if (
          nombre === "NotAllowedError" ||
          nombre === "PermissionDeniedError"
        ) {
          setError(
            "Permiso de cámara denegado. Habilitalo en tu navegador o ingresá el código manualmente."
          );
        } else if (
          nombre === "NotFoundError" ||
          nombre === "DevicesNotFoundError" ||
          nombre === "OverconstrainedError"
        ) {
          setError("No encontramos una cámara disponible en este dispositivo.");
        } else {
          setError(
            "No pudimos iniciar la cámara. Verificá que no esté siendo usada por otra aplicación."
          );
        }
        setIniciando(false);
      }
    }

    void iniciar();

    return () => {
      activo = false;
      detenerCamara();
    };
  }, [detenerCamara, onScan]);

  return (
    <div className="space-y-3 rounded-2xl border border-[#B7DDE3] bg-[#F7F5F0] p-3.5 dark:border-[#1E4B55] dark:bg-[#242725]">
      <div className="flex items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005A70] dark:text-[#67C6D4]">
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>Apuntá la cámara al código QR</span>
        </p>
        <button
          type="button"
          onClick={() => {
            detenerCamara();
            onClose();
          }}
          aria-label="Cerrar cámara"
          className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2.5 text-xs font-semibold text-[#1C1B18] shadow-sm transition hover:bg-[#EFECE6] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cerrar</span>
        </button>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-3 text-xs font-semibold text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
        >
          {error}
        </p>
      ) : (
        <div className="relative aspect-square max-h-[260px] w-full overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          <canvas ref={canvasRef} className="hidden" />
          {/* Marco guía de escaneo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]"
          />
          {iniciando ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/60 text-white">
              <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              <span className="text-xs font-medium">Iniciando cámara...</span>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
