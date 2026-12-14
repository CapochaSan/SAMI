"use client";

import { Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CategoriaNotaConfidencialDto,
  MinisterioWebItemDto,
  NotaConfidencialVisibleDto,
  PersonaListaItemDto,
  SexoDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  CATEGORIAS_CONSEJERIA,
  normalizarTextoConsejeria
} from "./categoria-consejeria";

export interface FiltrosConsejeriaState {
  personaId: string;
  ministerioId: string;
  edadMin: string;
  edadMax: string;
  sexo: SexoDto | "";
  fechaDesde: string;
  fechaHasta: string;
  categoria: CategoriaNotaConfidencialDto | "";
}

export const FILTROS_CONSEJERIA_VACIOS: FiltrosConsejeriaState = {
  personaId: "",
  ministerioId: "",
  edadMin: "",
  edadMax: "",
  sexo: "",
  fechaDesde: "",
  fechaHasta: "",
  categoria: ""
};

export function contarFiltrosConsejeriaActivos(
  f: FiltrosConsejeriaState
): number {
  let count = 0;
  if (f.personaId) count += 1;
  if (f.ministerioId) count += 1;
  if (f.edadMin.trim() !== "" || f.edadMax.trim() !== "") count += 1;
  if (f.sexo) count += 1;
  if (f.fechaDesde || f.fechaHasta) count += 1;
  if (f.categoria) count += 1;
  return count;
}

export function notaCumpleFiltrosConsejeria(
  nota: NotaConfidencialVisibleDto,
  f: FiltrosConsejeriaState,
  busquedaTexto = ""
): boolean {
  if (f.personaId && nota.personaId !== f.personaId) return false;
  if (f.categoria && nota.categoria !== f.categoria) return false;

  if (f.ministerioId) {
    const mins = nota.personaMinisterios ?? [];
    if (!mins.some((m) => m.ministerioId === f.ministerioId)) return false;
  }

  if (f.sexo && nota.personaSexo !== f.sexo) return false;

  const minEdad = f.edadMin.trim() !== "" ? Number(f.edadMin) : null;
  const maxEdad = f.edadMax.trim() !== "" ? Number(f.edadMax) : null;
  if (minEdad !== null || maxEdad !== null) {
    const edad = nota.personaEdad ?? null;
    if (edad === null) return false;
    if (minEdad !== null && !Number.isNaN(minEdad) && edad < minEdad) {
      return false;
    }
    if (maxEdad !== null && !Number.isNaN(maxEdad) && edad > maxEdad) {
      return false;
    }
  }

  if (f.fechaDesde || f.fechaHasta) {
    const fechaNota = new Date(nota.fechaCreacion).getTime();
    if (f.fechaDesde) {
      const desdeMs = new Date(`${f.fechaDesde}T00:00:00.000Z`).getTime();
      if (fechaNota < desdeMs) return false;
    }
    if (f.fechaHasta) {
      const hastaMs = new Date(`${f.fechaHasta}T23:59:59.999Z`).getTime();
      if (fechaNota > hastaMs) return false;
    }
  }

  const q = normalizarTextoConsejeria(busquedaTexto.trim());
  if (q.length > 0) {
    const hay =
      normalizarTextoConsejeria(nota.personaNombreCompleto ?? "").includes(q) ||
      normalizarTextoConsejeria(nota.tituloResumen ?? "").includes(q) ||
      normalizarTextoConsejeria(nota.contenido ?? "").includes(q) ||
      normalizarTextoConsejeria(nota.autorNombre ?? nota.autorEmail ?? "").includes(
        q
      );
    if (!hay) return false;
  }

  return true;
}

const PRESETS_EDAD = [
  { id: "menores", label: "Menores <18", min: "0", max: "17" },
  { id: "jovenes", label: "Jóvenes 18–29", min: "18", max: "29" },
  { id: "adultos", label: "Adultos 30–59", min: "30", max: "59" },
  { id: "mayores", label: "Mayores 60+", min: "60", max: "120" }
];

function fechaHaceDias(dias: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

interface ContenidoFiltrosProps {
  filtros: FiltrosConsejeriaState;
  personas: PersonaListaItemDto[];
  ministerios: MinisterioWebItemDto[];
  onChange: (next: FiltrosConsejeriaState) => void;
}

function ContenidoFiltrosConsejeria({
  filtros,
  personas,
  ministerios,
  onChange
}: ContenidoFiltrosProps) {
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [busquedaMinisterio, setBusquedaMinisterio] = useState("");

  const personasFiltradas = useMemo(() => {
    const q = normalizarTextoConsejeria(busquedaPersona.trim());
    return personas
      .filter((p) =>
        q ? normalizarTextoConsejeria(p.nombreCompleto).includes(q) : true
      )
      .slice(0, 80);
  }, [personas, busquedaPersona]);

  const ministeriosFiltrados = useMemo(() => {
    const q = normalizarTextoConsejeria(busquedaMinisterio.trim());
    return ministerios.filter((m) =>
      q ? normalizarTextoConsejeria(m.nombre).includes(q) : true
    );
  }, [ministerios, busquedaMinisterio]);

  const hoyIso = new Date().toISOString().slice(0, 10);
  const inicioAnio = `${new Date().getUTCFullYear()}-01-01`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* 1. Persona (buscable) */}
        <div className="space-y-1.5">
          <label
            htmlFor="cons-filtro-persona"
            className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            1. Persona
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={busquedaPersona}
              onChange={(e) => setBusquedaPersona(e.target.value)}
              placeholder="Filtrar nombre o apellido..."
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <select
            id="cons-filtro-persona"
            value={filtros.personaId}
            onChange={(e) =>
              onChange({ ...filtros, personaId: e.target.value })
            }
            className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <option value="">Todas las personas</option>
            {personasFiltradas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombreCompleto}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Ministerio (buscable) */}
        <div className="space-y-1.5">
          <label
            htmlFor="cons-filtro-ministerio"
            className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            2. Ministerio vinculado
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={busquedaMinisterio}
              onChange={(e) => setBusquedaMinisterio(e.target.value)}
              placeholder="Filtrar ministerio..."
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <select
            id="cons-filtro-ministerio"
            value={filtros.ministerioId}
            onChange={(e) =>
              onChange({ ...filtros, ministerioId: e.target.value })
            }
            className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <option value="">Todos los ministerios</option>
            {ministeriosFiltrados.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* 3. Rango de edad (presets + Desde/Hasta) */}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            3. Rango de edad
          </p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS_EDAD.map((preset) => {
              const activo =
                filtros.edadMin === preset.min &&
                filtros.edadMax === preset.max;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filtros,
                      edadMin: activo ? "" : preset.min,
                      edadMax: activo ? "" : preset.max
                    })
                  }
                  className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ${
                    activo
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              max={120}
              aria-label="Edad desde"
              placeholder="Desde (años)"
              value={filtros.edadMin}
              onChange={(e) =>
                onChange({ ...filtros, edadMin: e.target.value })
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />
            <input
              type="number"
              min={0}
              max={120}
              aria-label="Edad hasta"
              placeholder="Hasta (años)"
              value={filtros.edadMax}
              onChange={(e) =>
                onChange({ ...filtros, edadMax: e.target.value })
              }
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />
          </div>
        </div>

        {/* 4. Sexo */}
        <div className="space-y-2">
          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            4. Sexo
          </p>
          <div className="flex flex-wrap gap-2">
            {[
              { value: "" as const, label: "Todos" },
              { value: "MASCULINO" as const, label: "Masculino" },
              { value: "FEMENINO" as const, label: "Femenino" }
            ].map((op) => {
              const activo = filtros.sexo === op.value;
              return (
                <button
                  key={op.label}
                  type="button"
                  onClick={() => onChange({ ...filtros, sexo: op.value })}
                  className={`min-h-[44px] flex-1 rounded-xl border px-3 text-base font-semibold transition ${
                    activo
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {op.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 5. Fecha de emisión */}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          5. Fecha de emisión
        </p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: "Últimos 7 días", desde: fechaHaceDias(7), hasta: hoyIso },
            { label: "Último mes", desde: fechaHaceDias(30), hasta: hoyIso },
            { label: "Este año", desde: inicioAnio, hasta: hoyIso }
          ].map((atajo) => {
            const activo =
              filtros.fechaDesde === atajo.desde &&
              filtros.fechaHasta === atajo.hasta;
            return (
              <button
                key={atajo.label}
                type="button"
                onClick={() =>
                  onChange({
                    ...filtros,
                    fechaDesde: activo ? "" : atajo.desde,
                    fechaHasta: activo ? "" : atajo.hasta
                  })
                }
                className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ${
                  activo
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                {atajo.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="date"
            aria-label="Fecha desde"
            value={filtros.fechaDesde}
            onChange={(e) =>
              onChange({ ...filtros, fechaDesde: e.target.value })
            }
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          />
          <input
            type="date"
            aria-label="Fecha hasta"
            value={filtros.fechaHasta}
            onChange={(e) =>
              onChange({ ...filtros, fechaHasta: e.target.value })
            }
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          />
        </div>
      </div>

      {/* 6. Categoría de nota */}
      <div className="space-y-2">
        <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          6. Categoría de nota
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...filtros, categoria: "" })}
            className={`min-h-[40px] rounded-full border px-3.5 text-sm font-semibold transition ${
              filtros.categoria === ""
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            }`}
          >
            Todas
          </button>
          {CATEGORIAS_CONSEJERIA.map((cat) => {
            const activo = filtros.categoria === cat.valor;
            return (
              <button
                key={cat.valor}
                type="button"
                onClick={() =>
                  onChange({
                    ...filtros,
                    categoria: activo ? "" : cat.valor
                  })
                }
                className={`min-h-[40px] rounded-full border px-3.5 text-sm font-semibold transition ${
                  activo
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                {cat.etiqueta}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface FiltrosConsejeriaPanelProps {
  abiertoDesktop: boolean;
  abiertoMobile: boolean;
  filtros: FiltrosConsejeriaState;
  personas: PersonaListaItemDto[];
  ministerios: MinisterioWebItemDto[];
  totalResultados: number;
  onChange: (next: FiltrosConsejeriaState) => void;
  onLimpiar: () => void;
  onCerrarMobile: () => void;
}

export function FiltrosConsejeriaPanel({
  abiertoDesktop,
  abiertoMobile,
  filtros,
  personas,
  ministerios,
  totalResultados,
  onChange,
  onLimpiar,
  onCerrarMobile
}: FiltrosConsejeriaPanelProps) {
  const activos = contarFiltrosConsejeriaActivos(filtros);

  return (
    <>
      {/* Escritorio: panel colapsable sobre el listado */}
      {abiertoDesktop ? (
        <section
          aria-label="Filtros combinables de consejería"
          className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac md:block dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#EFECE6] pb-3 dark:border-[#2B2E2C]">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                aria-hidden="true"
                className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              />
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Filtros combinables ({activos} activos · {totalResultados} nota
                {totalResultados === 1 ? "" : "s"})
              </h2>
            </div>

            {activos > 0 ? (
              <button
                type="button"
                onClick={onLimpiar}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar filtros</span>
              </button>
            ) : null}
          </div>

          <ContenidoFiltrosConsejeria
            filtros={filtros}
            personas={personas}
            ministerios={ministerios}
            onChange={onChange}
          />
        </section>
      ) : null}

      {/* Móvil (360-390px): BottomSheet con botones fijos abajo */}
      <BottomSheet
        open={abiertoMobile}
        title={`Filtros de Consejería${activos > 0 ? ` (${activos})` : ""}`}
        subtitle="Todos los filtros se combinan entre sí para acotar tus notas."
        onClose={onCerrarMobile}
      >
        <div className="space-y-5">
          <ContenidoFiltrosConsejeria
            filtros={filtros}
            personas={personas}
            ministerios={ministerios}
            onChange={onChange}
          />

          <div className="sticky bottom-0 flex items-center justify-between gap-2.5 border-t border-[#E6E3DC] bg-white pt-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <button
              type="button"
              onClick={onLimpiar}
              className="min-h-[48px] flex-1 rounded-xl bg-[#F5F3EE] px-4 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Limpiar filtros
            </button>
            <button
              type="button"
              onClick={onCerrarMobile}
              className="min-h-[48px] flex-1 rounded-xl bg-[#005A70] px-4 text-base font-semibold text-white hover:bg-[#004657]"
            >
              Aplicar filtros ({totalResultados})
            </button>
          </div>
        </div>
      </BottomSheet>
    </>
  );
}
