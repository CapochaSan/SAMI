"use client";

import { FormEvent, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  PromoverAMiembroOutput,
  PromoverFormWebSchema,
  TipoIncorporacionDto
} from "../../shared/contracts";

import { BottomSheet } from "../../shared/ui/BottomSheet";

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
    <BottomSheet
      open={abierto}
      title="Promover a Miembro Bautizado"
      subtitle={`Confirmación oficial de membresía para ${personaNombre} (RN-02 y RN-04).`}
      onClose={onCerrar}
    >
      {errorApi ? (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-base text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          <p className="font-bold">{errorApi.message}</p>
          {errorApi.detail ? <p className="mt-1">{errorApi.detail}</p> : null}
        </div>
      ) : null}

      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-5">
        {/* Tipo de incorporación */}
        <div>
          <p className="mb-2 text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Tipo de incorporación *
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTipoIncorporacion("BAUTISMO_LOCAL")}
              className={`min-h-[52px] rounded-xl border-[1.5px] px-4 text-base font-bold transition ${
                tipoIncorporacion === "BAUTISMO_LOCAL"
                  ? "border-brand-petrol bg-brand-petrol text-white"
                  : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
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
                  : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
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
            className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Fecha de bautismo *
          </label>
          <input
            id="promover-fecha-bautismo"
            type="date"
            value={fechaBautismo}
            onChange={(e) => setFechaBautismo(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
          />
          {errores["fechaBautismo"] ? (
            <p className="mt-1.5 text-base font-semibold text-red-700 dark:text-red-400">
              {errores["fechaBautismo"]}
            </p>
          ) : null}
        </div>

        {/* Iglesia de origen (condicional) */}
        {tipoIncorporacion === "TRASLADO_CERTIFICADO" ? (
          <div>
            <label
              htmlFor="promover-iglesia-origen"
              className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Iglesia de origen *
            </label>
            <input
              id="promover-iglesia-origen"
              type="text"
              value={iglesiaOrigen}
              onChange={(e) => setIglesiaOrigen(e.target.value)}
              placeholder="Ej. Iglesia Bautista Central de Córdoba"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
            {errores["iglesiaOrigen"] ? (
              <p className="mt-1.5 text-base font-semibold text-red-700 dark:text-red-400">
                {errores["iglesiaOrigen"]}
              </p>
            ) : null}
          </div>
        ) : null}

        {/* Nota pastoral obligatoria (RN-04) */}
        <div>
          <label
            htmlFor="promover-nota-pastoral"
            className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Nota pastoral de aprobación *
          </label>
          <textarea
            id="promover-nota-pastoral"
            rows={3}
            value={notaPastoral}
            onChange={(e) => setNotaPastoral(e.target.value)}
            placeholder="Ej. Completó el discipulado inicial y dio testimonio público en el culto dominical."
            className="w-full rounded-xl border-[1.5px] border-stone-400 bg-white p-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
          />
          {errores["notaPastoral"] ? (
            <p className="mt-1.5 text-base font-semibold text-red-700 dark:text-red-400">
              {errores["notaPastoral"]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            className="min-h-[48px] rounded-xl border-[1.5px] border-[#E7E5E0] bg-white px-6 text-lg font-semibold text-[#57534E] transition hover:bg-stone-100 dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-300"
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
    </BottomSheet>
  );
}
