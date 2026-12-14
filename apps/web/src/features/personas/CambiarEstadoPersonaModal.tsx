"use client";

import { AlertTriangle, RefreshCw } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CambiarEstadoPersonaSchema,
  EstadoPersonaDto,
  PersonaDetalleDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { ETIQUETA_ESTADO_PERSONA, EstadoBadge } from "./estado-badge";

const DESCRIPCION_DESTINO: Record<EstadoPersonaDto, string> = {
  VISITANTE_NUEVO: "Persona que visita la congregación por primera vez.",
  ASISTENTE_RECURRENTE: "Asiste con regularidad a reuniones de la iglesia.",
  EN_DISCIPULADO: "Participa activamente de un proceso de discipulado.",
  MIEMBRO_BAUTIZADO: "Membresía oficial confirmada por bautismo o traslado.",
  INACTIVO: "Dejó de asistir temporalmente. Cierra asignaciones activas.",
  TRASLADADO: "Se mudó o trasladó a otra congregación. Cierra asignaciones activas.",
  FALLECIDO: "Registro histórico terminal (irreversible). Excluye de listados y cumpleaños."
};

export interface CambiarEstadoPersonaModalProps {
  abierto: boolean;
  persona: PersonaDetalleDto;
  onCerrar: () => void;
  onExito: (mensaje: string, nuevoEstado: EstadoPersonaDto) => void;
}

export function CambiarEstadoPersonaModal({
  abierto,
  persona,
  onCerrar,
  onExito
}: CambiarEstadoPersonaModalProps) {
  const transiciones = persona.transicionesDisponibles ?? [];
  const [destino, setDestino] = useState<EstadoPersonaDto | "">(
    transiciones[0] ?? ""
  );
  const [nota, setNota] = useState("");
  const [tipoIncorporacion, setTipoIncorporacion] = useState<
    "BAUTISMO_LOCAL" | "TRASLADO_CERTIFICADO"
  >("BAUTISMO_LOCAL");
  const [fechaBautismo, setFechaBautismo] = useState("");
  const [iglesiaOrigen, setIglesiaOrigen] = useState(persona.iglesiaOrigen ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (abierto) {
      setDestino(transiciones[0] ?? "");
      setNota("");
      setTipoIncorporacion(
        persona.tipoIncorporacion === "TRASLADO_CERTIFICADO"
          ? "TRASLADO_CERTIFICADO"
          : "BAUTISMO_LOCAL"
      );
      setFechaBautismo(
        persona.fechaBautismo ? persona.fechaBautismo.slice(0, 10) : ""
      );
      setIglesiaOrigen(persona.iglesiaOrigen ?? "");
      setError(null);
    }
  }, [abierto, persona.id, persona.estado]);

  const ministeriosActivos = persona.asignacionesMinisterio.filter(
    (a) => a.activa !== false
  );
  const celulasActivas = (persona.celulas ?? []).filter(
    (c) => c.activa !== false
  );
  const totalAsignacionesActivas =
    ministeriosActivos.length + celulasActivas.length;

  const esSalida =
    destino === "INACTIVO" ||
    destino === "TRASLADADO" ||
    destino === "FALLECIDO";

  const requiereDatosMembresia =
    destino === "MIEMBRO_BAUTIZADO" && persona.estado !== "INACTIVO";

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!destino) {
      setError("Seleccioná el nuevo estado al que querés pasar esta ficha.");
      return;
    }

    const payload = {
      destino,
      nota: nota.trim(),
      ...(requiereDatosMembresia
        ? {
            tipoIncorporacion,
            fechaBautismo: fechaBautismo
              ? new Date(`${fechaBautismo}T12:00:00.000Z`)
              : null,
            iglesiaOrigen: iglesiaOrigen.trim() || null
          }
        : {})
    };

    const validacion = CambiarEstadoPersonaSchema.safeParse(payload);
    if (!validacion.success) {
      setError(
        validacion.error.issues[0]?.message ??
          "Revisá los campos antes de confirmar el cambio de estado."
      );
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.cambiarEstadoPersona(
        persona.id,
        validacion.data
      );
      onExito(res.mensaje, res.estadoActual);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado en este momento."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Cambiar estado de la persona"
      subtitle={`Estado actual de ${persona.nombreCompleto}: ${ETIQUETA_ESTADO_PERSONA[persona.estado]}.`}
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      {transiciones.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-4 text-base text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]">
            Esta ficha se encuentra en estado{" "}
            <strong>{ETIQUETA_ESTADO_PERSONA[persona.estado]}</strong>, que es
            un estado terminal y no admite nuevas transiciones en el flujo
            habitual.
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onCerrar}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white hover:bg-[#004657]"
            >
              Entendido
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <span className="text-sm font-medium text-[#6E6B63] dark:text-[#9E9B93]">
              Estado actual:
            </span>
            <EstadoBadge estado={persona.estado} />
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Seleccioná el nuevo estado permitido *
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {transiciones.map((estadoOpcion) => {
                const seleccionado = destino === estadoOpcion;
                const esOpcionSalida =
                  estadoOpcion === "INACTIVO" ||
                  estadoOpcion === "TRASLADADO" ||
                  estadoOpcion === "FALLECIDO";

                return (
                  <button
                    key={estadoOpcion}
                    type="button"
                    onClick={() => setDestino(estadoOpcion)}
                    className={`flex min-h-[56px] flex-col items-start rounded-xl border p-3 text-left transition ${
                      seleccionado
                        ? esOpcionSalida
                          ? "border-[#B45309] bg-[#FEF3E6]/70 dark:border-amber-500 dark:bg-amber-950/30"
                          : "border-[#005A70] bg-[#E6F2F4]/70 dark:border-[#67C6D4] dark:bg-[#005A70]/25"
                        : "border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:bg-[#242725]"
                    }`}
                  >
                    <span className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {ETIQUETA_ESTADO_PERSONA[estadoOpcion]}
                    </span>
                    <span className="mt-0.5 text-xs leading-snug text-[#6E6B63] dark:text-[#9E9B93]">
                      {DESCRIPCION_DESTINO[estadoOpcion]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {esSalida ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
            >
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-5 w-5 shrink-0"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  {destino === "FALLECIDO"
                    ? "Atención: estado terminal irreversible"
                    : "Atención: cierre automático de asignaciones activas"}
                </p>
                {totalAsignacionesActivas > 0 ? (
                  <p>
                    Al confirmar, se cerrarán automáticamente{" "}
                    <strong>
                      {ministeriosActivos.length} ministerio(s) y{" "}
                      {celulasActivas.length} célula(s)
                    </strong>{" "}
                    con fecha de baja de hoy, preservando el historial de
                    servicio.
                  </p>
                ) : (
                  <p>
                    Esta persona no tiene asignaciones activas en ministerios ni
                    células actualmente.
                  </p>
                )}
                {destino === "FALLECIDO" ? (
                  <p>
                    Además, la ficha se excluirá automáticamente de listados
                    operativos, cumpleaños y alertas.
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {requiereDatosMembresia ? (
            <div className="space-y-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
              <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Datos de incorporación a Membresía (RN-02)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="cambio-tipo-inc"
                    className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Tipo de incorporación
                  </label>
                  <select
                    id="cambio-tipo-inc"
                    value={tipoIncorporacion}
                    onChange={(e) =>
                      setTipoIncorporacion(
                        e.target.value as
                          | "BAUTISMO_LOCAL"
                          | "TRASLADO_CERTIFICADO"
                      )
                    }
                    className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="BAUTISMO_LOCAL">Bautismo Local</option>
                    <option value="TRASLADO_CERTIFICADO">
                      Traslado Certificado
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cambio-fecha-baut"
                    className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Fecha de bautismo (opcional)
                  </label>
                  <input
                    id="cambio-fecha-baut"
                    type="date"
                    value={fechaBautismo}
                    onChange={(e) => setFechaBautismo(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="cambio-iglesia-origen"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Iglesia de origen / bautismo (opcional)
                </label>
                <input
                  id="cambio-iglesia-origen"
                  type="text"
                  value={iglesiaOrigen}
                  onChange={(e) => setIglesiaOrigen(e.target.value)}
                  placeholder="Ej. Iglesia Cristiana Evangélica Río de Vida"
                  className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="cambio-estado-nota"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota operativa explicando el motivo (obligatoria · RN-04) *
            </label>
            <textarea
              id="cambio-estado-nota"
              rows={3}
              required
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder={
                destino === "TRASLADADO"
                  ? "Ej. Se mudó a otra provincia con carta de recomendación."
                  : destino === "INACTIVO"
                    ? "Ej. Sin asistencia en los últimos meses tras contacto pastoral."
                    : destino === "FALLECIDO"
                      ? "Ej. Partió con el Señor el día..."
                      : "Ej. Confirmado tras reunión pastoral y proceso de discipulado."
              }
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={onCerrar}
              className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-6 text-base font-semibold text-white transition disabled:opacity-60 ${
                destino === "FALLECIDO"
                  ? "bg-[#B91C1C] hover:bg-[#991B1B]"
                  : "bg-[#005A70] hover:bg-[#004657]"
              }`}
            >
              <RefreshCw aria-hidden="true" className="h-4 w-4" />
              <span>
                {guardando ? "Guardando estado..." : "Confirmar cambio de estado"}
              </span>
            </button>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
