"use client";

import { Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface CompromisoConfidencialidadModalProps {
  abierto: boolean;
  reglaComparticionId?: string | null;
  accesoId?: string | null;
  etiquetaContexto?: string;
  onCerrar: () => void;
  onAceptado: (mensaje: string) => void;
}

export function CompromisoConfidencialidadModal({
  abierto,
  reglaComparticionId,
  accesoId,
  etiquetaContexto,
  onCerrar,
  onAceptado
}: CompromisoConfidencialidadModalProps) {
  const [confirmadoCheck, setConfirmadoCheck] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function manejarAceptar() {
    if (!confirmadoCheck) {
      setError(
        "Marcá la casilla de compromiso pastoral antes de visualizar el contenido."
      );
      return;
    }
    setError(null);
    setEnviando(true);
    try {
      const res = await samiWebApi.aceptarConfidencialidadCompartida({
        ...(reglaComparticionId ? { reglaComparticionId } : {}),
        ...(accesoId && !reglaComparticionId ? { accesoId } : {})
      });
      setConfirmadoCheck(false);
      onAceptado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar tu aceptación de confidencialidad."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Compromiso de Secreto Pastoral"
      subtitle={
        etiquetaContexto
          ? `Acceso compartido: ${etiquetaContexto}`
          : "Requerido antes de visualizar notas compartidas (RN-06)"
      }
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
          >
            {error}
          </div>
        ) : null}

        <div className="rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base leading-relaxed text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <div className="mb-2 flex items-center gap-2 font-semibold">
            <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>Cuidado y Confidencialidad Pastoral (RN-06)</span>
          </div>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>
              Estas notas pertenecen a la bóveda privada de otro consejero y se
              te habilitan en modo <strong>solo lectura</strong> exclusivamente
              para el acompañamiento pastoral acordado.
            </li>
            <li>
              No está permitido reenviar, capturar pantalla, copiar fuera del
              sistema ni comentar su contenido con terceros ajenos.
            </li>
            <li>
              La fecha y hora de tu aceptación y cada consulta quedan registradas
              en la auditoría ciega del autor.
            </li>
          </ul>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-4 text-base font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
          <input
            type="checkbox"
            checked={confirmadoCheck}
            onChange={(e) => setConfirmadoCheck(e.target.checked)}
            className="mt-1 h-5 w-5 shrink-0 accent-[#005A70]"
          />
          <span>
            Comprendo y me comprometo a resguardar el secreto pastoral y la
            confidencialidad de la información compartida.
          </span>
        </label>

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={enviando}
            onClick={onCerrar}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={enviando}
            onClick={() => void manejarAceptar()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            <span>
              {enviando
                ? "Registrando aceptación..."
                : "Aceptar confidencialidad y leer"}
            </span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
