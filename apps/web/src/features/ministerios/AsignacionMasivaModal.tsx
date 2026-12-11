"use client";

import { CheckSquare, Search, Square, Users, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AsignacionMasivaMinisterioOutput,
  EstadoPersonaDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  SexoDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";

function calcularEdadDinamica(persona: PersonaListaItemDto): number | null {
  if (persona.edad !== null && persona.edad !== undefined) {
    return persona.edad;
  }
  if (!persona.fechaNacimiento) return null;
  const nac = new Date(persona.fechaNacimiento);
  if (Number.isNaN(nac.getTime())) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - nac.getFullYear();
  const diffMes = hoy.getMonth() - nac.getMonth();
  if (diffMes < 0 || (diffMes === 0 && hoy.getDate() < nac.getDate())) {
    edad -= 1;
  }
  return Math.max(0, edad);
}

export interface AsignacionMasivaModalProps {
  abierto: boolean;
  ministerioId: string;
  ministerioNombre: string;
  esSensible: boolean;
  esAdmin: boolean;
  personas: PersonaListaItemDto[];
  idsYaActivos: Set<string>;
  onCerrar: () => void;
  onCompletado: (resultado: AsignacionMasivaMinisterioOutput) => void;
}

export function AsignacionMasivaModal({
  abierto,
  ministerioId,
  ministerioNombre,
  esSensible,
  esAdmin,
  personas,
  idsYaActivos,
  onCerrar,
  onCompletado
}: AsignacionMasivaModalProps) {
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [edadMin, setEdadMin] = useState("");
  const [edadMax, setEdadMax] = useState("");
  const [sexoFiltro, setSexoFiltro] = useState<SexoDto | "">("");
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoPersonaDto | "">("");

  const [rol, setRol] = useState<RolEnMinisterioDto>("ASISTENTE_MINISTERIO");
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [usarExcepcion, setUsarExcepcion] = useState(false);
  const [justificacion, setJustificacion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (abierto) {
      setSeleccionados(new Set());
      setError(null);
      setUsarExcepcion(false);
      setJustificacion("");
    }
  }, [abierto, ministerioId]);

  const filtrados = useMemo(() => {
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = norm(busquedaDebounced.trim());
    const minVal = edadMin.trim() !== "" ? Number(edadMin) : null;
    const maxVal = edadMax.trim() !== "" ? Number(edadMax) : null;

    return personas.filter((p) => {
      if (idsYaActivos.has(p.id)) return false;
      if (p.estado === "INACTIVO") return false;
      if (estadoFiltro && p.estado !== estadoFiltro) return false;
      if (sexoFiltro && p.sexo !== sexoFiltro) return false;

      if (minVal !== null || maxVal !== null) {
        const edad = calcularEdadDinamica(p);
        if (edad === null) return false;
        if (minVal !== null && !Number.isNaN(minVal) && edad < minVal) {
          return false;
        }
        if (maxVal !== null && !Number.isNaN(maxVal) && edad > maxVal) {
          return false;
        }
      }

      if (!q) return true;
      return (
        norm(p.nombreCompleto).includes(q) ||
        p.telefono.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "___")
      );
    });
  }, [
    personas,
    idsYaActivos,
    busquedaDebounced,
    edadMin,
    edadMax,
    sexoFiltro,
    estadoFiltro
  ]);

  const todosFiltradosSeleccionados =
    filtrados.length > 0 && filtrados.every((p) => seleccionados.has(p.id));

  function togglePersona(id: string) {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleTodosFiltrados() {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (todosFiltradosSeleccionados) {
        for (const p of filtrados) next.delete(p.id);
      } else {
        for (const p of filtrados) next.add(p.id);
      }
      return next;
    });
  }

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (seleccionados.size === 0) {
      setError("Seleccioná al menos una persona para asignar al ministerio.");
      return;
    }

    if (
      usarExcepcion &&
      rol === "SERVIDOR_COLABORADOR" &&
      !esSensible &&
      justificacion.trim().length < 5
    ) {
      setError(
        "Escribí una justificación de al menos 5 caracteres para autorizar la excepción RN-03."
      );
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.asignarMasivoAMinisterio(ministerioId, {
        personaIds: [...seleccionados],
        rolEnMinisterio: rol,
        esExcepcionAutorizada:
          esAdmin &&
          !esSensible &&
          rol === "SERVIDOR_COLABORADOR" &&
          usarExcepcion,
        justificacionExcepcion:
          esAdmin &&
          !esSensible &&
          rol === "SERVIDOR_COLABORADOR" &&
          usarExcepcion
            ? justificacion.trim()
            : null
      });
      onCompletado(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la asignación masiva."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title={`Agregar integrantes · ${ministerioNombre}`}
      subtitle="Filtrá por edad, sexo o etapa espiritual, seleccioná varios integrantes y asignalos en un paso."
      onClose={onCerrar}
    >
      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
          >
            {error}
          </div>
        ) : null}

        {/* Selector de Rol de 3 niveles */}
        <div>
          <label
            htmlFor="masivo-rol"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Rol a asignar *
          </label>
          <select
            id="masivo-rol"
            value={rol}
            onChange={(e) => setRol(e.target.value as RolEnMinisterioDto)}
            className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="ASISTENTE_MINISTERIO">
              Asistente del Ministerio (No requiere bautismo)
            </option>
            <option value="SERVIDOR_COLABORADOR">
              Servidor / Colaborador (Requiere bautismo salvo excepción)
            </option>
            <option value="TITULAR_LIDER">
              Titular / Líder (Múltiples permitidos · Requiere bautismo)
            </option>
          </select>
        </div>

        {/* Filtros combinables */}
        <div className="space-y-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o teléfono..."
                aria-label="Buscar por nombre o teléfono"
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>
            {busqueda ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div>
              <label
                htmlFor="filtro-edad-min"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Edad desde
              </label>
              <input
                id="filtro-edad-min"
                type="number"
                min={0}
                max={120}
                value={edadMin}
                onChange={(e) => setEdadMin(e.target.value)}
                placeholder="Ej. 12"
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="filtro-edad-max"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Edad hasta
              </label>
              <input
                id="filtro-edad-max"
                type="number"
                min={0}
                max={120}
                value={edadMax}
                onChange={(e) => setEdadMax(e.target.value)}
                placeholder="Ej. 17"
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="filtro-sexo"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Sexo
              </label>
              <select
                id="filtro-sexo"
                value={sexoFiltro}
                onChange={(e) => setSexoFiltro(e.target.value as SexoDto | "")}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="">Todos</option>
                <option value="MASCULINO">Masculino</option>
                <option value="FEMENINO">Femenino</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="filtro-estado"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Estado
              </label>
              <select
                id="filtro-estado"
                value={estadoFiltro}
                onChange={(e) =>
                  setEstadoFiltro(e.target.value as EstadoPersonaDto | "")
                }
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="">Todos</option>
                <option value="VISITANTE_NUEVO">
                  {ETIQUETA_ESTADO_PERSONA.VISITANTE_NUEVO}
                </option>
                <option value="ASISTENTE_RECURRENTE">
                  {ETIQUETA_ESTADO_PERSONA.ASISTENTE_RECURRENTE}
                </option>
                <option value="EN_DISCIPULADO">
                  {ETIQUETA_ESTADO_PERSONA.EN_DISCIPULADO}
                </option>
                <option value="MIEMBRO_BAUTIZADO">
                  {ETIQUETA_ESTADO_PERSONA.MIEMBRO_BAUTIZADO}
                </option>
                <option value="LIDER_ACTIVO">
                  {ETIQUETA_ESTADO_PERSONA.LIDER_ACTIVO}
                </option>
              </select>
            </div>
          </div>
        </div>

        {/* Barra Seleccionar todos los filtrados */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={filtrados.length === 0}
            onClick={toggleTodosFiltrados}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] disabled:opacity-50 dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            {todosFiltradosSeleccionados ? (
              <CheckSquare className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
            ) : (
              <Square className="h-4 w-4 text-[#78746C]" />
            )}
            <span>
              {todosFiltradosSeleccionados
                ? `Quitar selección (${filtrados.length})`
                : `Seleccionar todos los filtrados (${filtrados.length})`}
            </span>
          </button>

          <span className="text-sm font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
            {seleccionados.size} seleccionado(s)
          </span>
        </div>

        {/* Lista de personas con checkbox */}
        <div className="max-h-56 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {filtrados.length === 0 ? (
            <p className="p-5 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              No hay personas disponibles que coincidan con los filtros.
            </p>
          ) : (
            filtrados.map((p) => {
              const marcada = seleccionados.has(p.id);
              const edad = calcularEdadDinamica(p);
              return (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 transition hover:bg-[#FAF8F4] dark:hover:bg-[#242725]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() => togglePersona(p.id)}
                      className="h-5 w-5 shrink-0 accent-[#005A70]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {p.nombreCompleto}
                      </p>
                      <p className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {edad !== null ? `${edad} años` : "Sin edad"}
                        {p.sexo
                          ? ` · ${p.sexo === "MASCULINO" ? "Masculino" : "Femenino"}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <EstadoBadge estado={p.estado} />
                </label>
              );
            })
          )}
        </div>

        {/* Excepción RN-03 opcional para ADMIN_PASTOR en áreas de apoyo */}
        {esAdmin && !esSensible && rol === "SERVIDOR_COLABORADOR" ? (
          <div className="space-y-2.5 rounded-xl border border-[#EFECE6] bg-[#FEF3E6]/60 p-3.5 dark:border-[#4A3820] dark:bg-[#2B2214]">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={usarExcepcion}
                onChange={(e) => setUsarExcepcion(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#005A70]"
              />
              <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                Autorizar excepción RN-03 para integrantes en Asistente
                Recurrente o Discipulado
              </span>
            </label>
            {usarExcepcion ? (
              <input
                type="text"
                value={justificacion}
                onChange={(e) => setJustificacion(e.target.value)}
                placeholder="Justificación pastoral/administrativa..."
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCerrar}
            className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando || seleccionados.size === 0}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            <Users aria-hidden="true" className="h-4 w-4" />
            <span>
              {enviando
                ? "Asignando..."
                : `Asignar ${seleccionados.size} persona(s)`}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
