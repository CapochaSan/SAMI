"use client";

import { SlidersHorizontal, X } from "lucide-react";
import {
  CelulaResumenDto,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  SexoDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { ETIQUETA_ESTADO_PERSONA } from "./estado-badge";

export type FiltroParticipacionMinisterio =
  | "TODOS"
  | "EN_MINISTERIO"
  | "SIN_MINISTERIO";

export type FiltroRolMinisterio =
  | ""
  | RolEnMinisterioDto
  | "NO_ES_LIDER"
  | "NO_ES_ASISTENTE";

export type FiltroParticipacionCelula =
  | "TODOS"
  | "EN_CELULA"
  | "SIN_CELULA";

export type FiltroServicioDerivado = "" | "SIRVIENDO" | "SIN_SERVICIO";

export interface FiltrosAvanzadosPersonaState {
  estado: EstadoPersonaDto | "";
  sexo: SexoDto | "";
  edadMin: string;
  edadMax: string;
  participacionMinisterio: FiltroParticipacionMinisterio;
  ministerioId: string;
  rolMinisterio: FiltroRolMinisterio;
  participacionCelula?: FiltroParticipacionCelula;
  celulaId?: string;
  filtroServicio?: FiltroServicioDerivado;
  sinDiscipulador?: boolean;
}

export const FILTROS_PERSONA_VACIOS: FiltrosAvanzadosPersonaState = {
  estado: "",
  sexo: "",
  edadMin: "",
  edadMax: "",
  participacionMinisterio: "TODOS",
  ministerioId: "",
  rolMinisterio: "",
  participacionCelula: "TODOS",
  celulaId: "",
  filtroServicio: "",
  sinDiscipulador: false
};

export function contarFiltrosAvanzadosActivos(
  f: FiltrosAvanzadosPersonaState
): number {
  let n = 0;
  if (f.estado) n += 1;
  if (f.sexo) n += 1;
  if (f.edadMin.trim() !== "") n += 1;
  if (f.edadMax.trim() !== "") n += 1;
  if (f.participacionMinisterio !== "TODOS") n += 1;
  if (f.ministerioId) n += 1;
  if (f.rolMinisterio) n += 1;
  if (f.participacionCelula && f.participacionCelula !== "TODOS") n += 1;
  if (f.celulaId) n += 1;
  if (f.filtroServicio) n += 1;
  if (f.sinDiscipulador) n += 1;
  return n;
}

export function aplicarFiltrosAvanzadosPersona(
  persona: PersonaListaItemDto,
  f: FiltrosAvanzadosPersonaState
): boolean {
  if (f.estado && persona.estado !== f.estado) return false;
  if (f.sexo && persona.sexo !== f.sexo) return false;

  const minVal = f.edadMin.trim() !== "" ? Number(f.edadMin) : null;
  const maxVal = f.edadMax.trim() !== "" ? Number(f.edadMax) : null;
  if (minVal !== null || maxVal !== null) {
    if (persona.edad === null || persona.edad === undefined) return false;
    if (minVal !== null && !Number.isNaN(minVal) && persona.edad < minVal) {
      return false;
    }
    if (maxVal !== null && !Number.isNaN(maxVal) && persona.edad > maxVal) {
      return false;
    }
  }

  const mins = persona.ministerios ?? [];

  if (f.participacionMinisterio === "EN_MINISTERIO" && mins.length === 0) {
    return false;
  }
  if (f.participacionMinisterio === "SIN_MINISTERIO" && mins.length > 0) {
    return false;
  }

  if (f.ministerioId) {
    if (!mins.some((m) => m.ministerioId === f.ministerioId)) return false;
  }

  if (f.rolMinisterio) {
    const minsRelevantes = f.ministerioId
      ? mins.filter((m) => m.ministerioId === f.ministerioId)
      : mins;
    if (f.rolMinisterio === "NO_ES_LIDER") {
      if (minsRelevantes.some((m) => m.rolEnMinisterio === "TITULAR_LIDER")) {
        return false;
      }
    } else if (f.rolMinisterio === "NO_ES_ASISTENTE") {
      if (
        minsRelevantes.some((m) => m.rolEnMinisterio === "ASISTENTE_MINISTERIO")
      ) {
        return false;
      }
    } else {
      if (!minsRelevantes.some((m) => m.rolEnMinisterio === f.rolMinisterio)) {
        return false;
      }
    }
  }

  const cels = persona.celulas ?? [];
  if (f.participacionCelula === "EN_CELULA" && cels.length === 0) {
    return false;
  }
  if (f.participacionCelula === "SIN_CELULA" && cels.length > 0) {
    return false;
  }
  if (f.celulaId && !cels.some((c) => c.celulaId === f.celulaId)) {
    return false;
  }

  const estaSirviendo =
    persona.estaSirviendo ??
    (mins.length > 0 || cels.some((c) => c.rolEnCelula === "ENCARGADO"));
  if (f.filtroServicio === "SIRVIENDO" && !estaSirviendo) {
    return false;
  }
  if (f.filtroServicio === "SIN_SERVICIO" && estaSirviendo) {
    return false;
  }

  const tieneDiscipulador = Boolean(
    persona.tieneDiscipulador ?? persona.discipuladorId
  );
  if (f.sinDiscipulador && tieneDiscipulador) {
    return false;
  }

  return true;
}

export interface FiltrosAvanzadosButtonProps {
  filtros: FiltrosAvanzadosPersonaState;
  onClick: () => void;
  compacto?: boolean;
}

export function FiltrosAvanzadosButton({
  filtros,
  onClick,
  compacto = false
}: FiltrosAvanzadosButtonProps) {
  const activos = contarFiltrosAvanzadosActivos(filtros);
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border font-semibold transition ${
        compacto ? "min-h-[40px] px-3 text-xs" : "min-h-[46px] px-4 text-sm"
      } ${
        activos > 0
          ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
          : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
      }`}
    >
      <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Filtros</span>
      {activos > 0 ? (
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#005A70] px-1.5 text-[11px] font-bold text-white tabular-nums">
          {activos}
        </span>
      ) : null}
    </button>
  );
}

export interface FiltrosAvanzadosModalProps {
  abierto: boolean;
  filtros: FiltrosAvanzadosPersonaState;
  ministerios?: MinisterioWebItemDto[];
  celulas?: CelulaResumenDto[];
  incluirInactivo?: boolean;
  onChange: (next: FiltrosAvanzadosPersonaState) => void;
  onLimpiar: () => void;
  onCerrar: () => void;
}

export function FiltrosAvanzadosModal({
  abierto,
  filtros,
  ministerios = [],
  celulas = [],
  incluirInactivo = true,
  onChange,
  onLimpiar,
  onCerrar
}: FiltrosAvanzadosModalProps) {
  const estados: Array<{ value: EstadoPersonaDto | ""; label: string }> = [
    { value: "", label: "Todos los estados" },
    { value: "VISITANTE_NUEVO", label: ETIQUETA_ESTADO_PERSONA.VISITANTE_NUEVO },
    {
      value: "ASISTENTE_RECURRENTE",
      label: ETIQUETA_ESTADO_PERSONA.ASISTENTE_RECURRENTE
    },
    { value: "EN_DISCIPULADO", label: ETIQUETA_ESTADO_PERSONA.EN_DISCIPULADO },
    {
      value: "MIEMBRO_BAUTIZADO",
      label: ETIQUETA_ESTADO_PERSONA.MIEMBRO_BAUTIZADO
    },
    ...(incluirInactivo
      ? [
          {
            value: "INACTIVO" as const,
            label: ETIQUETA_ESTADO_PERSONA.INACTIVO
          },
          {
            value: "TRASLADADO" as const,
            label: ETIQUETA_ESTADO_PERSONA.TRASLADADO
          },
          {
            value: "FALLECIDO" as const,
            label: ETIQUETA_ESTADO_PERSONA.FALLECIDO
          }
        ]
      : [])
  ];

  return (
    <BottomSheet
      open={abierto}
      title="Filtros de Búsqueda"
      subtitle="Combiná criterios demográficos, vínculo en la iglesia y participación en ministerios."
      onClose={onCerrar}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="filtro-av-estado"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Vínculo en la iglesia
            </label>
            <select
              id="filtro-av-estado"
              value={filtros.estado}
              onChange={(e) =>
                onChange({
                  ...filtros,
                  estado: e.target.value as EstadoPersonaDto | ""
                })
              }
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              {estados.map((e) => (
                <option key={e.value || "TODOS"} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filtro-av-sexo"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Sexo
            </label>
            <select
              id="filtro-av-sexo"
              value={filtros.sexo}
              onChange={(e) =>
                onChange({
                  ...filtros,
                  sexo: e.target.value as SexoDto | ""
                })
              }
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Todos</option>
              <option value="MASCULINO">Masculino</option>
              <option value="FEMENINO">Femenino</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="filtro-av-edad-min"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Edad desde
            </label>
            <input
              id="filtro-av-edad-min"
              type="number"
              min={0}
              max={120}
              value={filtros.edadMin}
              onChange={(e) =>
                onChange({ ...filtros, edadMin: e.target.value })
              }
              placeholder="Ej. 13"
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div>
            <label
              htmlFor="filtro-av-edad-max"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Edad hasta
            </label>
            <input
              id="filtro-av-edad-max"
              type="number"
              min={0}
              max={120}
              value={filtros.edadMax}
              onChange={(e) =>
                onChange({ ...filtros, edadMax: e.target.value })
              }
              placeholder="Ej. 18"
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
        </div>

        {/* Sección de participación en ministerios */}
        <div className="space-y-3 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Participación en Ministerios
          </p>

          <div>
            <label
              htmlFor="filtro-av-part"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              ¿Forma parte de algún ministerio?
            </label>
            <select
              id="filtro-av-part"
              value={filtros.participacionMinisterio}
              onChange={(e) =>
                onChange({
                  ...filtros,
                  participacionMinisterio: e.target
                    .value as FiltroParticipacionMinisterio
                })
              }
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <option value="TODOS">Todos (con o sin ministerio)</option>
              <option value="EN_MINISTERIO">Sí, participa en algún ministerio</option>
              <option value="SIN_MINISTERIO">No participa en ningún ministerio</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="filtro-av-rol"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Rol en ministerios
              </label>
              <select
                id="filtro-av-rol"
                value={filtros.rolMinisterio}
                onChange={(e) =>
                  onChange({
                    ...filtros,
                    rolMinisterio: e.target.value as FiltroRolMinisterio
                  })
                }
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="">Cualquier rol</option>
                <option value="TITULAR_LIDER">Es Encargado</option>
                <option value="NO_ES_LIDER">No es Encargado</option>
                <option value="SERVIDOR_COLABORADOR">Es Siervo</option>
                <option value="ASISTENTE_MINISTERIO">Es Asistente</option>
                <option value="NO_ES_ASISTENTE">No es Asistente</option>
              </select>
            </div>

            {ministerios.length > 0 ? (
              <div>
                <label
                  htmlFor="filtro-av-min"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Ministerio específico
                </label>
                <select
                  id="filtro-av-min"
                  value={filtros.ministerioId}
                  onChange={(e) =>
                    onChange({ ...filtros, ministerioId: e.target.value })
                  }
                  className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                >
                  <option value="">Cualquier ministerio</option>
                  {ministerios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sección de participación en células */}
        <div className="space-y-3 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Células y Grupos Pequeños
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="filtro-av-cel-part"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Participación en células
              </label>
              <select
                id="filtro-av-cel-part"
                value={filtros.participacionCelula ?? "TODOS"}
                onChange={(e) =>
                  onChange({
                    ...filtros,
                    participacionCelula: e.target
                      .value as FiltroParticipacionCelula
                  })
                }
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="TODOS">Todos (con o sin célula)</option>
                <option value="EN_CELULA">Participa en alguna célula</option>
                <option value="SIN_CELULA">Sin célula asignada</option>
              </select>
            </div>

            {celulas.length > 0 ? (
              <div>
                <label
                  htmlFor="filtro-av-cel"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Célula específica
                </label>
                <select
                  id="filtro-av-cel"
                  value={filtros.celulaId ?? ""}
                  onChange={(e) =>
                    onChange({ ...filtros, celulaId: e.target.value })
                  }
                  className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                >
                  <option value="">Cualquier célula</option>
                  {celulas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </div>

        {/* Sección de servicio y acompañamiento */}
        <div className="space-y-3 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Servicio y Acompañamiento
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="filtro-av-servicio"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Estado de servicio (calculado)
              </label>
              <select
                id="filtro-av-servicio"
                value={filtros.filtroServicio ?? ""}
                onChange={(e) =>
                  onChange({
                    ...filtros,
                    filtroServicio: e.target.value as FiltroServicioDerivado
                  })
                }
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="">Todos</option>
                <option value="SIRVIENDO">Sirviendo activamente</option>
                <option value="SIN_SERVICIO">Sin servicio activo</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex min-h-[46px] w-full cursor-pointer items-center gap-2.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
                <input
                  type="checkbox"
                  checked={Boolean(filtros.sinDiscipulador)}
                  onChange={(e) =>
                    onChange({
                      ...filtros,
                      sinDiscipulador: e.target.checked
                    })
                  }
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Sin discipulador asignado</span>
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onLimpiar}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Limpiar todos</span>
          </button>

          <button
            type="button"
            onClick={onCerrar}
            className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657]"
          >
            Aplicar filtros
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
