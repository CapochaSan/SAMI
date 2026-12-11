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
      fechaBautismo: fechaBautismo
        ? new Date(`${fechaBautismo}T12:00:00.000Z`)
        : null,
      iglesiaOrigen: iglesiaOrigen.trim().length > 0 ? iglesiaOrigen.trim() : null,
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
        fechaBautismo: validacion.data.fechaBautismo
          ? validacion.data.fechaBautismo.toISOString()
          : null,
        iglesiaOrigen: validacion.data.iglesiaOrigen ?? null,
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
      closeOnBackdropClick={false}
    >
      {errorApi ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          <p className="font-semibold">{errorApi.message}</p>
          {errorApi.detail ? <p className="mt-1">{errorApi.detail}</p> : null}
        </div>
      ) : null}

      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        {/* Tipo de incorporación */}
        <div>
          <p className="mb-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Tipo de incorporación *
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTipoIncorporacion("BAUTISMO_LOCAL")}
              className={`min-h-[48px] rounded-xl border px-4 text-base font-semibold transition ${
                tipoIncorporacion === "BAUTISMO_LOCAL"
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              }`}
            >
              Bautismo Local
            </button>
            <button
              type="button"
              onClick={() => setTipoIncorporacion("TRASLADO_CERTIFICADO")}
              className={`min-h-[48px] rounded-xl border px-4 text-base font-semibold transition ${
                tipoIncorporacion === "TRASLADO_CERTIFICADO"
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              }`}
            >
              Traslado Certificado
            </button>
          </div>
        </div>

        {/* Fecha de bautismo (opcional) */}
        <div>
          <label
            htmlFor="promover-fecha-bautismo"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Fecha de bautismo (opcional)
          </label>
          <input
            id="promover-fecha-bautismo"
            type="date"
            value={fechaBautismo}
            onChange={(e) => setFechaBautismo(e.target.value)}
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
          <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Podés dejar este campo vacío si se bautizó hace tiempo y no recuerda
            la fecha exacta.
          </p>
          {errores["fechaBautismo"] ? (
            <p className="mt-1 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
              {errores["fechaBautismo"]}
            </p>
          ) : null}
        </div>

        {/* Iglesia de bautismo / origen (opcional) */}
        <div>
          <label
            htmlFor="promover-iglesia-origen"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Iglesia donde fue bautizado / origen (opcional)
          </label>
          <input
            id="promover-iglesia-origen"
            type="text"
            value={iglesiaOrigen}
            onChange={(e) => setIglesiaOrigen(e.target.value)}
            placeholder="Ej. Iglesia Bautista Central de Córdoba"
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
          <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Podés obviarla por agilidad y agregarla más adelante desde la ficha.
          </p>
          {errores["iglesiaOrigen"] ? (
            <p className="mt-1 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
              {errores["iglesiaOrigen"]}
            </p>
          ) : null}
        </div>

        {/* Nota pastoral obligatoria (RN-04) */}
        <div>
          <label
            htmlFor="promover-nota-pastoral"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Nota pastoral de aprobación *
          </label>
          <textarea
            id="promover-nota-pastoral"
            rows={3}
            value={notaPastoral}
            onChange={(e) => setNotaPastoral(e.target.value)}
            placeholder="Ej. Completó el discipulado inicial y dio testimonio público en el culto dominical."
            className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
          />
          {errores["notaPastoral"] ? (
            <p className="mt-1 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
              {errores["notaPastoral"]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            disabled={enviando}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando}
            className="min-h-[48px] rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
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
