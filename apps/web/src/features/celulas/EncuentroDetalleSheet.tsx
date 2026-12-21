"use client";

import {
  CalendarDays,
  Check,
  CheckSquare,
  ClipboardList,
  MapPin,
  Save,
  Search,
  Square,
  Trash2,
  Users,
  X
} from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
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
  const [materialId, setMaterialId] = useState("");
  const [materialesBib, setMaterialesBib] = useState<
    Array<{ id: string; titulo: string; formato: string }>
  >([]);
  const [asistencias, setAsistencias] = useState<AsistenciaEditable[]>([]);
  const [tabModal, setTabModal] = useState<"datos" | "asistencia">("datos");
  const [busquedaAsistencia, setBusquedaAsistencia] = useState("");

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
      setTabModal("datos");
      setBusquedaAsistencia("");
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
        setMaterialId(res.materialId ?? "");
        void samiWebApi
          .listarMateriales()
          .then((matRes) =>
            setMaterialesBib(
              matRes.items.map((m) => ({
                id: m.id,
                titulo: m.titulo,
                formato: m.formato
              }))
            )
          )
          .catch(() => setMaterialesBib([]));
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

  const asistenciasFiltradas = useMemo(() => {
    const q = busquedaAsistencia
      .trim()
      .toLocaleLowerCase("es")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return asistencias;
    return asistencias.filter((a) =>
      a.nombreCompleto
        .toLocaleLowerCase("es")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(q)
    );
  }, [asistencias, busquedaAsistencia]);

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
        notasGenerales: notasGenerales.trim(),
        materialId: materialId || null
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

          {/* Pestañas internas del modal: Datos del encuentro · Asistencia (X/Y) */}
          <div
            role="tablist"
            aria-label="Secciones del encuentro"
            className="grid grid-cols-2 gap-1 rounded-2xl border border-[#E6E3DC] bg-[#EFECE6] p-1 dark:border-[#2B2E2C] dark:bg-[#242725]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tabModal === "datos"}
              onClick={() => setTabModal("datos")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[13.5px] font-semibold transition ${
                tabModal === "datos"
                  ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  : "text-[#6E6B63] dark:text-[#9E9B93]"
              }`}
            >
              <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Datos</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tabModal === "asistencia"}
              onClick={() => setTabModal("asistencia")}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-[13.5px] font-semibold transition ${
                tabModal === "asistencia"
                  ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  : "text-[#6E6B63] dark:text-[#9E9B93]"
              }`}
            >
              <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate tabular-nums">
                Asistencia ({presentesCount}/{asistencias.length})
              </span>
            </button>
          </div>

          {tabModal === "datos" ? (
            <div className="space-y-4">
              {/* Datos del encuentro */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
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
                    className="box-border block min-h-[46px] w-full max-w-full min-w-0 appearance-none rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>

                <div className="min-w-0">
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
                    className="box-border min-h-[46px] w-full max-w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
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
                  className="box-border min-h-[46px] w-full max-w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div>
                <label
                  htmlFor="enc-det-material"
                  className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
                >
                  Material utilizado (Biblioteca)
                </label>
                <select
                  id="enc-det-material"
                  disabled={!puedeGestionar}
                  value={materialId}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="box-border min-h-[44px] w-full max-w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Ninguno</option>
                  {materialesBib.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.titulo} ({m.formato})
                    </option>
                  ))}
                </select>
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
                  rows={4}
                  disabled={!puedeGestionar}
                  value={notasGenerales}
                  onChange={(e) => setNotasGenerales(e.target.value)}
                  placeholder="Resumen del encuentro, pedidos de oración compartidos, próximos pasos..."
                  className="box-border w-full max-w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          ) : (
            /* Pestaña 2: Lista de asistencia con buscador rápido y marcar todos */
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    type="text"
                    value={busquedaAsistencia}
                    onChange={(e) => setBusquedaAsistencia(e.target.value)}
                    placeholder="Buscar integrante por nombre..."
                    aria-label="Buscar integrante en lista de asistencia"
                    className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-9 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  {busquedaAsistencia ? (
                    <button
                      type="button"
                      onClick={() => setBusquedaAsistencia("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#78746C] hover:text-[#1C1B18]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {puedeGestionar && asistencias.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => marcarTodos(!todosPresentes)}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#E6F2F4] px-3.5 text-sm font-semibold text-[#005A70] transition hover:bg-[#D5E9ED] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                  >
                    {todosPresentes ? (
                      <>
                        <Square className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Desmarcar todos</span>
                      </>
                    ) : (
                      <>
                        <CheckSquare
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Marcar todos presentes</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>

              {asistencias.length === 0 ? (
                <p className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-5 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725]">
                  Esta célula todavía no tiene integrantes cargados.
                </p>
              ) : asistenciasFiltradas.length === 0 ? (
                <p className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-5 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725]">
                  No encontramos integrantes con &ldquo;{busquedaAsistencia}
                  &rdquo;.
                </p>
              ) : (
                <div className="divide-y divide-[#EFECE6] overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  {asistenciasFiltradas.map((a) => (
                    <div
                      key={a.personaId}
                      className={`flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                        a.presente ? "bg-[#E6F2F4]/40 dark:bg-[#005A70]/15" : ""
                      }`}
                    >
                      <label className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={a.presente}
                          disabled={!puedeGestionar}
                          onChange={() => togglePresente(a.personaId)}
                          className="h-5 w-5 shrink-0 rounded accent-[#005A70]"
                        />
                        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                          <span className="break-words text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {a.nombreCompleto}
                          </span>
                          <span
                            className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              a.rolEnCelula === "ENCARGADO"
                                ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                            }`}
                          >
                            {a.rolEnCelula === "ENCARGADO"
                              ? "Encargado"
                              : "Asistente"}
                          </span>
                        </div>
                      </label>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {confirmandoEliminar && puedeGestionar ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-xs">
              <span className="font-semibold text-[#991B1B]">
                ¿Eliminar este encuentro y su lista de asistencia?
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmandoEliminar(false)}
                  className="min-h-[38px] rounded-lg bg-white px-3 py-1 font-semibold text-[#1C1B18]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={eliminando}
                  onClick={() => void manejarEliminar()}
                  className="min-h-[38px] rounded-lg bg-[#B91C1C] px-3 py-1 font-semibold text-white"
                >
                  {eliminando ? "Eliminando..." : "Sí, eliminar"}
                </button>
              </div>
            </div>
          ) : null}

          {/* Barra inferior fija (sticky) en una sola fila: tacho a la izquierda + Guardar cambios a la derecha */}
          <div className="sticky -bottom-6 z-10 -mx-6 -mb-6 flex flex-nowrap items-center justify-between gap-2.5 border-t border-[#EFECE6] bg-white/95 px-6 py-3.5 backdrop-blur-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D]/95 lg:-bottom-7 lg:-mx-7 lg:-mb-7 lg:px-7">
            {puedeGestionar ? (
              <>
                <button
                  type="button"
                  aria-label="Eliminar encuentro"
                  onClick={() => setConfirmandoEliminar((v) => !v)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
                >
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                >
                  {guardando ? (
                    <Save className="h-4 w-4 animate-pulse" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>{guardando ? "Guardando..." : "Guardar cambios"}</span>
                </button>
              </>
            ) : (
              <span className="text-xs font-medium text-[#6E6B63]">
                Modo solo lectura
              </span>
            )}
          </div>
        </form>
      ) : null}
    </BottomSheet>
  );
}
