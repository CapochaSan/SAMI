"use client";

import { Check, Share2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  PersonaListaItemDto,
  ProcesoPastoralResumenDto,
  RolSistema,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";

export interface ProcesoPastoralModalProps {
  abierto: boolean;
  modo: "crear" | "concluir" | "compartir";
  proceso?: ProcesoPastoralResumenDto | null;
  personas: PersonaListaItemDto[];
  usuariosActivos: UsuarioActivoItemDto[];
  usuarioActualId?: string;
  onCerrar: () => void;
  onGuardado: (mensaje: string, procesoCreado?: ProcesoPastoralResumenDto) => void;
}

export function ProcesoPastoralModal({
  abierto,
  modo,
  proceso,
  personas,
  usuariosActivos,
  usuarioActualId,
  onCerrar,
  onGuardado
}: ProcesoPastoralModalProps) {
  const [titulo, setTitulo] = useState("");
  const [participantesIds, setParticipantesIds] = useState<string[]>([]);
  const [selectorPersona, setSelectorPersona] = useState("");
  const [conclusion, setConclusion] = useState("");
  const [destinatarioId, setDestinatarioId] = useState("");
  const [motivoCompartir, setMotivoCompartir] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) {
      setTitulo(proceso?.titulo ?? "");
      setParticipantesIds(
        proceso?.participantes.map((p) => p.personaId) ?? []
      );
      setSelectorPersona("");
      setConclusion("");
      setDestinatarioId("");
      setMotivoCompartir("");
      setError(null);
    }
  }, [abierto, proceso]);

  const disponiblesCombobox = useMemo(
    () =>
      personas
        .filter((p) => !participantesIds.includes(p.id))
        .map((p) => ({ value: p.id, label: p.nombreCompleto })),
    [personas, participantesIds]
  );

  const destinatariosElegibles = useMemo(
    () =>
      usuariosActivos.filter(
        (u) =>
          u.id !== usuarioActualId &&
          (u.rol === RolSistema.ADMIN_PASTOR ||
            u.rol === RolSistema.LIDER_MINISTERIO)
      ),
    [usuariosActivos, usuarioActualId]
  );

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      if (modo === "crear") {
        if (titulo.trim().length < 2 || participantesIds.length === 0) {
          setError(
            "Indicá un título y agregá al menos una persona participante."
          );
          setGuardando(false);
          return;
        }
        const creado = await samiWebApi.crearProcesoPastoral({
          titulo: titulo.trim(),
          participantesIds
        });
        onGuardado(`Proceso "${creado.titulo}" creado.`, creado);
        return;
      }

      if (modo === "concluir" && proceso) {
        const res = await samiWebApi.concluirProcesoPastoral(proceso.id, {
          conclusion: conclusion.trim() || null
        });
        onGuardado(res.mensaje);
        return;
      }

      if (modo === "compartir" && proceso) {
        if (!destinatarioId || motivoCompartir.trim().length < 3) {
          setError(
            "Elegí un destinatario autorizado e indicá el motivo pastoral."
          );
          setGuardando(false);
          return;
        }
        const res = await samiWebApi.compartirProcesoPastoral(proceso.id, {
          destinatarioUsuarioId: destinatarioId,
          motivo: motivoCompartir.trim()
        });
        onGuardado(res.mensaje);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la operación sobre el proceso."
      );
    } finally {
      setGuardando(false);
    }
  }

  const tituloModal =
    modo === "crear"
      ? "Nuevo Proceso Pastoral"
      : modo === "concluir"
        ? `Concluir Proceso · ${proceso?.titulo ?? ""}`
        : `Compartir Proceso · ${proceso?.titulo ?? ""}`;

  return (
    <BottomSheet
      open={abierto}
      title={tituloModal}
      subtitle="Agrupación confidencial RN-06 (individual, noviazgo, matrimonio o hermanos)."
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
          >
            {error}
          </div>
        ) : null}

        {modo === "crear" ? (
          <>
            <div>
              <label
                htmlFor="proceso-titulo"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Título del proceso *
              </label>
              <input
                id="proceso-titulo"
                type="text"
                required
                minLength={2}
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Noviazgo, Preparación Bautismo, Restauración..."
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="space-y-2">
              <SearchableCombobox
                label="Agregar participante(s) *"
                value={selectorPersona}
                onChange={(id) => {
                  if (id && !participantesIds.includes(id)) {
                    setParticipantesIds((prev) => [...prev, id]);
                  }
                  setSelectorPersona("");
                }}
                options={disponiblesCombobox}
                placeholder="Buscá por nombre o apellido..."
              />

              {participantesIds.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {participantesIds.map((id) => {
                    const p = personas.find((x) => x.id === id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F2F4] px-3 py-1.5 text-sm font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                      >
                        <span>{p?.nombreCompleto ?? id}</span>
                        <button
                          type="button"
                          aria-label={`Quitar ${p?.nombreCompleto ?? ""}`}
                          onClick={() =>
                            setParticipantesIds((prev) =>
                              prev.filter((x) => x !== id)
                            )
                          }
                          className="rounded-full p-0.5 hover:bg-white/60"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        {modo === "concluir" ? (
          <div>
            <label
              htmlFor="proceso-conclusion"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota de conclusión pastoral (opcional, cifrada AES-256-GCM)
            </label>
            <textarea
              id="proceso-conclusion"
              rows={4}
              value={conclusion}
              onChange={(e) => setConclusion(e.target.value)}
              placeholder="Resumen del cierre de etapa o acuerdos alcanzados..."
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
        ) : null}

        {modo === "compartir" ? (
          <>
            <SearchableCombobox
              label="Destinatario autorizado (Pastor, Anciano o Líder) *"
              value={destinatarioId}
              onChange={setDestinatarioId}
              placeholder="Buscá por nombre o correo..."
              options={destinatariosElegibles.map((u) => ({
                value: u.id,
                label: u.email,
                hint: u.esAncianoOPastor ? "Pastor / Anciano" : "Líder de Ministerio"
              }))}
            />
            <div>
              <label
                htmlFor="proceso-motivo-compartir"
                className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Motivo pastoral *
              </label>
              <textarea
                id="proceso-motivo-compartir"
                rows={3}
                required
                value={motivoCompartir}
                onChange={(e) => setMotivoCompartir(e.target.value)}
                placeholder="Motivo por el que compartís todas las notas del proceso..."
                className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={guardando}
            onClick={onCerrar}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
          >
            {modo === "compartir" ? (
              <Share2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Check className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {guardando
                ? "Guardando..."
                : modo === "crear"
                  ? "Crear proceso"
                  : modo === "concluir"
                    ? "Concluir proceso"
                    : "Compartir proceso"}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
