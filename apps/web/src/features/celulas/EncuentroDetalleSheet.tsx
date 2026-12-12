"use client";

import {
  CalendarDays,
  Check,
  CheckSquare,
  MapPin,
  Save,
  Square,
  Trash2
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { EncuentroCelulaDetalleDto } from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

interface AsistenciaEditable {
  personaId: string;
  nombreCompleto: string;
  rolEnCelula: "ENCARGADO" | "ASISTENTE";
  presente: boolean;
  nota: string;
}

export interface EncuentroDetalleSheetProps {
  encuentroId: string | null;
  onClose: () => void;
  onUpdated: (mensaje?: string) => void;
  onDeleted: (mensaje?: string) => void;
}

export function EncuentroDetalleSheet({
  encuentroId,
  onClose,
  onUpdated,
  onDeleted
}: EncuentroDetalleSheetProps) {
  const [detalle, setDetalle] = useState<EncuentroCelulaDetalleDto | null>(
    null
  );
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);

  const [fecha, setFecha] = useState("");
  const [tema, setTema] = useState("");
  const [lugar, setLugar] = useState("");
  const [notasGenerales, setNotasGenerales] = useState("");
  const [asistencias, setAsistencias] = useState<AsistenciaEditable[]>([]);

  const [guardando, setGuardando] = useState(false);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  useEffect(() => {
    if (!encuentroId) {
      setDetalle(null);
      return;
    }
    let activo = true;
    async function cargar() {
      setCargando(true);
      setError(null);
      setExito(null);
      setConfirmandoEliminar(false);
      try {
        const res = await samiWebApi.obtenerDetalleEncuentroCelula(
          encuentroId!
        );
        if (!activo) return;
        setDetalle(res);
        setFecha(res.fecha.slice(0, 10));
        setTema(res.tema ?? "");
        setLugar(res.lugar ?? "");
        setNotasGenerales(res.notasGenerales ?? "");
        setAsistencias(
          res.asistencias.map((a) => ({
            personaId: a.personaId,
            nombreCompleto: a.nombreCompleto,
            rolEnCelula: a.rolEnCelula,
            presente: a.presente,
            nota: a.nota ?? ""
          }))
        );
      } catch (err) {
        if (!activo) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el encuentro."
        );
      } finally {
        if (activo) setCargando(false);
      }
    }
    void cargar();
    return () => {
      activo = false;
    };
  }, [encuentroId]);

  const puedeGestionar = Boolean(detalle?.puedeGestionar);
  const presentesCount = asistencias.filter((a) => a.presente).length;
  const todosPresentes =
    asistencias.length > 0 && presentesCount === asistencias.length;

  function togglePresente(personaId: string) {
    if (!puedeGestionar) return;
    setAsistencias((prev) =>
      prev.map((a) =>
        a.personaId === personaId ? { ...a, presente: !a.presente } : a
      )
    );
  }

  function marcarTodos(valor: boolean) {
    if (!puedeGestionar) return;
    setAsistencias((prev) => prev.map((a) => ({ ...a, presente: valor })));
  }

  function actualizarNotaPersona(personaId: string, nota: string) {
    if (!puedeGestionar) return;
    setAsistencias((prev) =>
      prev.map((a) => (a.personaId === personaId ? { ...a, nota } : a))
    );
  }

  async function manejarGuardarTodo(e: FormEvent) {
    e.preventDefault();
    if (!detalle || !puedeGestionar) return;
    setGuardando(true);
    setError(null);
    setExito(null);
    try {
      await samiWebApi.actualizarEncuentroCelula(detalle.id, {
        fecha,
        tema: tema.trim(),
        lugar: lugar.trim(),
        notasGenerales: notasGenerales.trim()
      });
      const resAsis = await samiWebApi.guardarAsistenciaEncuentroCelula(
        detalle.id,
        asistencias.map((a) => ({
          personaId: a.personaId,
          presente: a.presente,
          nota: a.nota.trim()
        }))
      );
      setDetalle(resAsis.encuentro);
      setExito("Encuentro y asistencia guardados correctamente.");
      onUpdated("Encuentro y asistencia actualizados.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar los cambios del encuentro."
      );
    } finally {
      setGuardando(false);
    }
  }

  async function manejarEliminar() {
    if (!detalle || !puedeGestionar) return;
    setEliminando(true);
    setError(null);
    try {
      const res = await samiWebApi.eliminarEncuentroCelula(detalle.id);
      onDeleted(res.mensaje);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el encuentro."
      );
      setEliminando(false);
    }
  }

  return (
    <BottomSheet
      open={Boolean(encuentroId)}
      title={
        detalle
          ? `Encuentro · ${detalle.celulaNombre}`
          : "Detalle del encuentro"
      }
      subtitle={
        detalle
          ? `${presentesCount} de ${asistencias.length} presentes`
          : undefined
      }
      closeOnBackdropClick={false}
      onClose={onClose}
    >
      {cargando ? (
        <p className="py-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          Cargando encuentro y lista de asistencia...
        </p>
      ) : error && !detalle ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : detalle ? (
        <form
          onSubmit={(e) => void manejarGuardarTodo(e)}
          className="space-y-4"
        >
          {error ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {error}
            </div>
          ) : null}

          {exito ? (
            <div
              role="status"
              className="rounded-xl bg-[#E6F2F4] p-3 text-sm font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
            >
              {exito}
            </div>
          ) : null}

          {/* Datos del encuentro */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="enc-det-fecha"
                className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Fecha</span>
              </label>
              <input
                id="enc-det-fecha"
                type="date"
                required
                disabled={!puedeGestionar}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="enc-det-lugar"
                className="mb-1 flex items-center gap-1 text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lugar</span>
              </label>
              <input
                id="enc-det-lugar"
                type="text"
                disabled={!puedeGestionar}
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                placeholder="Casa anfitriona, salón..."
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="enc-det-tema"
              className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Tema visto / Devocional
            </label>
            <input
              id="enc-det-tema"
              type="text"
              disabled={!puedeGestionar}
              value={tema}
              onChange={(e) => setTema(e.target.value)}
              placeholder="Ej. Estudio de Filipenses 4 · La paz en medio de la prueba"
              className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="enc-det-notas"
              className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Notas generales del encuentro
            </label>
            <textarea
              id="enc-det-notas"
              rows={3}
              disabled={!puedeGestionar}
              value={notasGenerales}
              onChange={(e) => setNotasGenerales(e.target.value)}
              placeholder="Resumen del encuentro, pedidos de oración compartidos, próximos pasos..."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {/* Lista de asistencia por miembro */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Asistencia ({presentesCount}/{asistencias.length})
              </p>
              {puedeGestionar && asistencias.length > 0 ? (
                <button
                  type="button"
                  onClick={() => marcarTodos(!todosPresentes)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 py-1 text-xs font-semibold text-[#005A70] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#7DD3DF]"
                >
                  {todosPresentes ? (
                    <>
                      <Square className="h-3.5 w-3.5" />
                      <span>Desmarcar todos</span>
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-3.5 w-3.5" />
                      <span>Marcar todos presentes</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {asistencias.length === 0 ? (
              <p className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-4 text-center text-xs text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725]">
                Esta célula todavía no tiene integrantes cargados.
              </p>
            ) : (
              <div className="max-h-64 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                {asistencias.map((a) => (
                  <div
                    key={a.personaId}
                    className={`flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                      a.presente ? "bg-[#E6F2F4]/40 dark:bg-[#005A70]/15" : ""
                    }`}
                  >
                    <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={a.presente}
                        disabled={!puedeGestionar}
                        onChange={() => togglePresente(a.personaId)}
                        className="h-5 w-5 shrink-0 rounded accent-[#005A70]"
                      />
                      <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {a.nombreCompleto}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                          a.rolEnCelula === "ENCARGADO"
                            ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                            : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        }`}
                      >
                        {a.rolEnCelula === "ENCARGADO"
                          ? "Encargado"
                          : "Asistente"}
                      </span>
                    </label>

                    <input
                      type="text"
                      disabled={!puedeGestionar}
                      value={a.nota}
                      onChange={(e) =>
                        actualizarNotaPersona(a.personaId, e.target.value)
                      }
                      placeholder={
                        puedeGestionar
                          ? "Observación breve (opc.)"
                          : a.nota || ""
                      }
                      className="h-8 w-full rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-xs text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:border-transparent disabled:bg-transparent dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] sm:w-44"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {confirmandoEliminar && puedeGestionar ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-xs">
              <span className="font-semibold text-[#991B1B]">
                ¿Eliminar este encuentro y su lista de asistencia?
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmandoEliminar(false)}
                  className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#1C1B18]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={eliminando}
                  onClick={() => void manejarEliminar()}
                  className="rounded-lg bg-[#B91C1C] px-2.5 py-1 font-semibold text-white"
                >
                  {eliminando ? "Eliminando..." : "Sí, eliminar"}
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
            {puedeGestionar ? (
              <button
                type="button"
                onClick={() => setConfirmandoEliminar((v) => !v)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar</span>
              </button>
            ) : (
              <span className="text-xs font-medium text-[#6E6B63]">
                Modo solo lectura
              </span>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cerrar
              </button>
              {puedeGestionar ? (
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                >
                  {guardando ? (
                    <Save className="h-4 w-4 animate-pulse" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>{guardando ? "Guardando..." : "Guardar cambios"}</span>
                </button>
              ) : null}
            </div>
          </div>
        </form>
      ) : null}
    </BottomSheet>
  );
}
