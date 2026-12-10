"use client";

import { FormEvent, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  PromoverAMiembroOutput,
  PromoverFormWebSchema,
  TipoIncorporacionDto
} from "../../shared/contracts";

export interface PromoverMiembroModalProps {
  abierto: boolean;
  personaId: string;
  personaNombre: string;
  onCerrar: () => void;
  onExito: (resultado: PromoverAMiembroOutput) => void;
}

export function PromoverMiembroModal({
  abierto,
  personaId,
  personaNombre,
  onCerrar,
  onExito
}: PromoverMiembroModalProps) {
  const [tipoIncorporacion, setTipoIncorporacion] =
    useState<TipoIncorporacionDto>("BAUTISMO_LOCAL");
  const [fechaBautismo, setFechaBautismo] = useState("");
  const [iglesiaOrigen, setIglesiaOrigen] = useState("");
  const [notaPastoral, setNotaPastoral] = useState("");

  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorApi, setErrorApi] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (!abierto) return null;

  async function manejarSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorApi(null);

    const validacion = PromoverFormWebSchema.safeParse({
      tipoIncorporacion,
      fechaBautismo: fechaBautismo ? new Date(`${fechaBautismo}T12:00:00.000Z`) : undefined,
      iglesiaOrigen:
        tipoIncorporacion === "TRASLADO_CERTIFICADO" ? iglesiaOrigen : null,
      notaPastoral
    });

    if (!validacion.success) {
      const mapa: Record<string, string> = {};
      for (const issue of validacion.error.issues) {
        const key = String(issue.path[0] ?? "general");
        if (!mapa[key]) {
          mapa[key] = issue.message;
        }
      }
      setErrores(mapa);
      return;
    }

    setErrores({});
    setEnviando(true);
    try {
      const resultado = await samiWebApi.promoverAMiembro(personaId, {
        tipoIncorporacion: validacion.data.tipoIncorporacion,
        fechaBautismo: validacion.data.fechaBautismo.toISOString(),
        iglesiaOrigen:
          validacion.data.tipoIncorporacion === "TRASLADO_CERTIFICADO"
            ? validacion.data.iglesiaOrigen ?? null
            : null,
        notaPastoral: validacion.data.notaPastoral
      });

      setFechaBautismo("");
      setIglesiaOrigen("");
      setNotaPastoral("");
      onExito(resultado);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorApi({
          message: err.message,
          detail: err.detail || undefined
        });
      } else {
        setErrorApi({
          message: "No pudimos registrar la membresía en este momento.",
          detail: "Por favor, intentá nuevamente."
        });
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="promover-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6">
          <h2
            id="promover-modal-title"
            className="text-2xl font-bold text-[#0F172A]"
          >
            Promover a Miembro Bautizado
          </h2>
          <p className="mt-1 text-base text-slate-600">
            Confirmación oficial de membresía para{" "}
            <strong className="text-[#0F172A]">{personaNombre}</strong> (RN-02 y
            RN-04).
          </p>
        </div>

        {errorApi ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-base text-red-900"
          >
            <p className="font-bold">{errorApi.message}</p>
            {errorApi.detail ? <p className="mt-1">{errorApi.detail}</p> : null}
          </div>
        ) : null}

        <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-5">
          {/* Tipo de incorporación */}
          <div>
            <p className="mb-2 text-lg font-semibold text-[#0F172A]">
              Tipo de incorporación *
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setTipoIncorporacion("BAUTISMO_LOCAL")}
                className={`min-h-[52px] rounded-xl border-[1.5px] px-4 text-base font-bold transition ${
                  tipoIncorporacion === "BAUTISMO_LOCAL"
                    ? "border-brand-petrol bg-brand-petrol text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:border-brand-petrol"
                }`}
              >
                Bautismo Local
              </button>
              <button
                type="button"
                onClick={() => setTipoIncorporacion("TRASLADO_CERTIFICADO")}
                className={`min-h-[52px] rounded-xl border-[1.5px] px-4 text-base font-bold transition ${
                  tipoIncorporacion === "TRASLADO_CERTIFICADO"
                    ? "border-brand-petrol bg-brand-petrol text-white"
                    : "border-slate-300 bg-white text-slate-800 hover:border-brand-petrol"
                }`}
              >
                Traslado Certificado
              </button>
            </div>
          </div>

          {/* Fecha de bautismo */}
          <div>
            <label
              htmlFor="promover-fecha-bautismo"
              className="mb-2 block text-lg font-semibold text-[#0F172A]"
            >
              Fecha de bautismo *
            </label>
            <input
              id="promover-fecha-bautismo"
              type="date"
              value={fechaBautismo}
              onChange={(e) => setFechaBautismo(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A] focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20"
            />
            {errores["fechaBautismo"] ? (
              <p className="mt-1.5 text-base font-semibold text-red-700">
                {errores["fechaBautismo"]}
              </p>
            ) : null}
          </div>

          {/* Iglesia de origen (condicional) */}
          {tipoIncorporacion === "TRASLADO_CERTIFICADO" ? (
            <div>
              <label
                htmlFor="promover-iglesia-origen"
                className="mb-2 block text-lg font-semibold text-[#0F172A]"
              >
                Iglesia de origen *
              </label>
              <input
                id="promover-iglesia-origen"
                type="text"
                value={iglesiaOrigen}
                onChange={(e) => setIglesiaOrigen(e.target.value)}
                placeholder="Ej. Iglesia Bautista Central de Córdoba"
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A] focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20"
              />
              {errores["iglesiaOrigen"] ? (
                <p className="mt-1.5 text-base font-semibold text-red-700">
                  {errores["iglesiaOrigen"]}
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Nota pastoral obligatoria (RN-04) */}
          <div>
            <label
              htmlFor="promover-nota-pastoral"
              className="mb-2 block text-lg font-semibold text-[#0F172A]"
            >
              Nota pastoral de aprobación *
            </label>
            <textarea
              id="promover-nota-pastoral"
              rows={3}
              value={notaPastoral}
              onChange={(e) => setNotaPastoral(e.target.value)}
              placeholder="Ej. Completó el discipulado inicial y dio testimonio público en el culto dominical."
              className="w-full rounded-xl border-[1.5px] border-slate-400 bg-white p-4 text-lg text-[#0F172A] focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20"
            />
            {errores["notaPastoral"] ? (
              <p className="mt-1.5 text-base font-semibold text-red-700">
                {errores["notaPastoral"]}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onCerrar}
              disabled={enviando}
              className="min-h-[48px] rounded-xl border-[1.5px] border-slate-400 bg-white px-6 text-lg font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              {enviando
                ? "Guardando membresía..."
                : "Confirmar Miembro Bautizado"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
