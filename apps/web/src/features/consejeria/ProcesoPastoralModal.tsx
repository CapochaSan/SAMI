"use client";

import { Check, Plus, Search, Share2, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  ProcesoPastoralResumenDto,
  RolSistema,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import { ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
import { normalizarTextoConsejeria } from "./categoria-consejeria";

export interface ProcesoPastoralModalProps {
  abierto: boolean;
  modo: "crear" | "editar" | "concluir" | "compartir";
  proceso?: ProcesoPastoralResumenDto | null;
  personas: PersonaListaItemDto[];
  ministerios?: MinisterioWebItemDto[];
  celulas?: CelulaResumenDto[];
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
  ministerios = [],
  celulas = [],
  usuariosActivos,
  usuarioActualId,
  onCerrar,
  onGuardado
}: ProcesoPastoralModalProps) {
  const [titulo, setTitulo] = useState("");
  const [participantesIds, setParticipantesIds] = useState<string[]>([]);
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [filtroMinisterioId, setFiltroMinisterioId] = useState("");
  const [filtroCelulaId, setFiltroCelulaId] = useState("");
  const [filtroEstado, setFiltroEstado] = useState<"" | EstadoPersonaDto>("");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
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
      setBusquedaPersona("");
      setFiltroMinisterioId("");
      setFiltroCelulaId("");
      setFiltroEstado("");
      setFechaInicio(
        proceso?.fechaInicio ? proceso.fechaInicio.slice(0, 16) : ""
      );
      setFechaFin(proceso?.fechaFin ? proceso.fechaFin.slice(0, 16) : "");
      setConclusion("");
      setDestinatarioId("");
      setMotivoCompartir("");
      setError(null);
    }
  }, [abierto, proceso]);

  const personasDisponibles = useMemo(() => {
    const q = normalizarTextoConsejeria(busquedaPersona);
    const seleccionadasSet = new Set(participantesIds);
    return personas.filter((p) => {
      if (seleccionadasSet.has(p.id)) return false;
      if (
        filtroMinisterioId &&
        !(p.ministerios ?? []).some((m) => m.ministerioId === filtroMinisterioId)
      ) {
        return false;
      }
      if (
        filtroCelulaId &&
        !(p.celulas ?? []).some((c) => c.celulaId === filtroCelulaId)
      ) {
        return false;
      }
      if (filtroEstado && p.estado !== filtroEstado) return false;
      if (!q) return true;
      return normalizarTextoConsejeria(p.nombreCompleto).includes(q);
    });
  }, [
    personas,
    participantesIds,
    filtroMinisterioId,
    filtroCelulaId,
    filtroEstado,
    busquedaPersona
  ]);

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
          participantesIds,
          fechaInicio: fechaInicio ? new Date(fechaInicio).toISOString() : null,
          fechaFin: fechaFin ? new Date(fechaFin).toISOString() : null
        });
        onGuardado(`Proceso "${creado.titulo}" creado.`, creado);
        return;
      }

      if (modo === "editar" && proceso) {
        if (titulo.trim().length < 2 || participantesIds.length === 0) {
          setError(
            "Indicá un título y mantené al menos una persona participante."
          );
          setGuardando(false);
          return;
        }
        const res = await samiWebApi.actualizarProcesoPastoral(proceso.id, {
          titulo: titulo.trim(),
          participantesIds,
          fechaInicio: fechaInicio ? new Date(fechaInicio).toISOString() : null,
          fechaFin: fechaFin ? new Date(fechaFin).toISOString() : null
        });
        onGuardado(res.mensaje);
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
      : modo === "editar"
        ? `Editar Proceso · ${proceso?.titulo ?? ""}`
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
      wide={modo === "crear" || modo === "editar"}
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

        {(modo === "crear" || modo === "editar") ? (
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

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="proceso-buscar-persona"
                  className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Participantes * ({participantesIds.length} seleccionados)
                </label>
                <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  {personasDisponibles.length} disponibles de {personas.length}
                </span>
              </div>

              {participantesIds.length > 0 ? (
                <div className="flex flex-wrap gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-2.5 dark:border-[#2B2E2C] dark:bg-[#141514]/50">
                  {participantesIds.map((id) => {
                    const p = personas.find((x) => x.id === id);
                    return (
                      <span
                        key={id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F2F4] px-3 py-1 text-sm font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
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

              {/* Buscador + filtros rápidos por Ministerio, Célula y Estado */}
              <div className="space-y-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/60 p-3 dark:border-[#2B2E2C] dark:bg-[#242725]/50">
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    id="proceso-buscar-persona"
                    type="search"
                    value={busquedaPersona}
                    onChange={(e) => setBusquedaPersona(e.target.value)}
                    placeholder="Buscar por nombre o apellido en toda la congregación..."
                    className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-3 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    aria-label="Filtrar participantes por ministerio"
                    value={filtroMinisterioId}
                    onChange={(e) => setFiltroMinisterioId(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todos los ministerios</option>
                    {ministerios.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar participantes por célula"
                    value={filtroCelulaId}
                    onChange={(e) => setFiltroCelulaId(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todas las células</option>
                    {celulas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar participantes por estado"
                    value={filtroEstado}
                    onChange={(e) =>
                      setFiltroEstado(e.target.value as "" | EstadoPersonaDto)
                    }
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todos los estados</option>
                    {(Object.keys(ETIQUETA_ESTADO_PERSONA) as EstadoPersonaDto[]).map(
                      (est) => (
                        <option key={est} value={est}>
                          {ETIQUETA_ESTADO_PERSONA[est]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Lista inline sin cortes ni doble scroll */}
                <div className="max-h-56 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  {personasDisponibles.length === 0 ? (
                    <p className="px-3.5 py-4 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay personas que coincidan con estos filtros.
                    </p>
                  ) : (
                    personasDisponibles.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          setParticipantesIds((prev) => [...prev, p.id])
                        }
                        className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-sm transition hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                            {p.nombreCompleto}
                          </span>
                          <span className="block truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            {ETIQUETA_ESTADO_PERSONA[p.estado] ?? p.estado}
                            {p.ministerios && p.ministerios.length > 0
                              ? ` · ${p.ministerios.map((m) => m.ministerioNombre).join(", ")}`
                              : ""}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#E6F2F4] px-2.5 py-1 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Agregar
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="proceso-fecha-inicio"
                  className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Fecha y hora de inicio (opcional)
                </label>
                <input
                  id="proceso-fecha-inicio"
                  type="datetime-local"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-3 text-sm tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label
                  htmlFor="proceso-fecha-fin"
                  className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Fecha y hora de fin (opcional)
                </label>
                <input
                  id="proceso-fecha-fin"
                  type="datetime-local"
                  value={fechaFin}
                  onChange={(e) => setFechaFin(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-3 text-sm tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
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
              maxVisible={50}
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
                  : modo === "editar"
                    ? "Guardar cambios"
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
