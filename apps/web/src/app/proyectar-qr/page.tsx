"use client";

import { Maximize2, Minimize2, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Suspense, useEffect, useState } from "react";

function ProyectarQrContent() {
  const searchParams = useSearchParams();
  const codigo = (searchParams.get("codigo") ?? "").trim().toUpperCase();
  const [origin, setOrigin] = useState("");
  const [enPantallaCompleta, setEnPantallaCompleta] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setEnPantallaCompleta(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function alternarPantallaCompleta() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignorar si el navegador bloquea fullscreen sin gesto o en iframe
    }
  }

  const urlUnion = codigo
    ? `${origin}/unirse?codigo=${encodeURIComponent(codigo)}`
    : "";

  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-white px-6 py-10 text-[#0F172A]">
      {/* Controles discretos en esquina superior derecha */}
      <div className="fixed right-4 top-4 z-10 flex items-center gap-2 print:hidden">
        <button
          type="button"
          onClick={() => void alternarPantallaCompleta()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white/90 px-3.5 text-xs font-semibold text-[#334155] shadow-sm transition hover:bg-[#F8FAFC]"
        >
          {enPantallaCompleta ? (
            <>
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
              <span>Salir de pantalla completa</span>
            </>
          ) : (
            <>
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              <span>Pantalla completa</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => window.close()}
          aria-label="Cerrar ventana"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E8F0] bg-white/90 text-[#334155] shadow-sm transition hover:bg-[#F8FAFC]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {!codigo ? (
        <div className="max-w-md text-center">
          <p className="text-lg font-semibold text-[#0F172A]">
            No se especificó un código de unión.
          </p>
          <p className="mt-1 text-sm text-[#64748B]">
            Abrí esta vista desde el modal «Código de Unión para Taller» en Usuarios.
          </p>
        </div>
      ) : (
        <div className="flex max-w-2xl flex-col items-center text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#005A70]">
            Escaneá para unirte en SAMI
          </p>

          <div className="mt-5 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-sm sm:p-6">
            <QRCodeSVG
              value={urlUnion}
              size={420}
              bgColor="#FFFFFF"
              fgColor="#0F172A"
              level="M"
              includeMargin
              className="h-[min(58vh,420px)] w-[min(58vh,420px)]"
            />
          </div>

          <p className="mt-6 font-mono text-4xl font-bold tracking-[0.22em] text-[#005A70] sm:text-6xl">
            {codigo}
          </p>

          <p className="mt-3 break-all rounded-xl bg-[#F8FAFC] px-4 py-2 font-mono text-sm text-[#334155] sm:text-base">
            {urlUnion}
          </p>
        </div>
      )}
    </main>
  );
}

export default function ProyectarQrPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-sm text-[#64748B]">
          Cargando proyección...
        </div>
      }
    >
      <ProyectarQrContent />
    </Suspense>
  );
}
