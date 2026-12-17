"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  CategoriaNotaConfidencialDto,
  CelulaResumenDto,
  MinisterioWebItemDto,
  NotaConfidencialVisibleDto,
  PersonaListaItemDto,
  ProcesoPastoralResumenDto,
  SexoDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import {
  CATEGORIAS_CONSEJERIA,
  normalizarTextoConsejeria
} from "./categoria-consejeria";

export interface FiltrosConsejeriaState {
  personaId: string;
  ministerioId: string;
  celulaId: string;
  procesoId: string;
  procesoModo: "" | "CON_PROCESO" | "SIN_PROCESO";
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
  celulaId: "",
  procesoId: "",
  procesoModo: "",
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
  if (f.celulaId) count += 1;
  if (f.procesoId) count += 1;
  if (f.procesoModo) count += 1;
  if (f.edadMin.trim() !== "" || f.edadMax.trim() !== "") count += 1;
  if (f.sexo) count += 1;
  if (f.fechaDesde || f.fechaHasta) count += 1;
  if (f.categoria) count += 1;
  return count;
}

export function notaCumpleFiltrosConsejeria(
  nota: NotaConfidencialVisibleDto,
  f: FiltrosConsejeriaState,
  busquedaTexto = "",
  personasMapa?: Map<string, PersonaListaItemDto>,
  procesos?: ProcesoPastoralResumenDto[]
): boolean {
  if (f.personaId) {
    const coincideDirecto = nota.personaId === f.personaId;
    const coincidePorProceso =
      Boolean(nota.procesoId) &&
      Boolean(
        procesos?.some(
          (p) =>
            p.id === nota.procesoId &&
            p.participantes.some((x) => x.personaId === f.personaId)
        )
      );
    if (!coincideDirecto && !coincidePorProceso) return false;
  }
  if (f.categoria && nota.categoria !== f.categoria) return false;
  if (f.procesoId && (nota.procesoId ?? "") !== f.procesoId) return false;
  if (f.procesoModo === "CON_PROCESO" && !nota.procesoId) return false;
  if (f.procesoModo === "SIN_PROCESO" && nota.procesoId) return false;

  if (f.ministerioId) {
    const mins = nota.personaMinisterios ?? [];
    if (!mins.some((m) => m.ministerioId === f.ministerioId)) return false;
  }

  if (f.celulaId && personasMapa) {
    const p = personasMapa.get(nota.personaId);
    if (!(p?.celulas ?? []).some((c) => c.celulaId === f.celulaId)) {
      return false;
    }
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
  celulas: CelulaResumenDto[];
  suscriptasIds?: Set<string>;
  onChange: (next: FiltrosConsejeriaState) => void;
}

function ContenidoFiltrosConsejeria({
  filtros,
  personas,
  ministerios,
  celulas,
  suscriptasIds,
  onChange
}: ContenidoFiltrosProps) {
  const [incluirTodaCongregacion, setIncluirTodaCongregacion] = useState(
    !suscriptasIds || suscriptasIds.size === 0
  );

  const personasOpciones = useMemo(() => {
    const base =
      !incluirTodaCongregacion && suscriptasIds && suscriptasIds.size > 0
        ? personas.filter((p) => suscriptasIds.has(p.id))
        : personas;
    return base.map((p) => ({
      value: p.id,
      label: p.nombreCompleto,
      hint: suscriptasIds?.has(p.id) ? "En tu seguimiento" : undefined
    }));
  }, [personas, suscriptasIds, incluirTodaCongregacion]);

  const hoyIso = new Date().toISOString().slice(0, 10);
  const inicioAnio = `${new Date().getUTCFullYear()}-01-01`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* 1. Persona (Combobox unificado) */}
        <div className="space-y-1.5">
          <SearchableCombobox
            id="cons-filtro-persona"
            label="1. Persona"
            value={filtros.personaId}
            onChange={(personaId) => onChange({ ...filtros, personaId })}
            placeholder="Escribí nombre o apellido..."
            options={personasOpciones}
          />
          {suscriptasIds && suscriptasIds.size > 0 ? (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#57534E] dark:text-[#C8C4BC]">
              <input
                type="checkbox"
                checked={incluirTodaCongregacion}
                onChange={(e) => setIncluirTodaCongregacion(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#005A70]"
              />
              <span>Incluir toda la congregación</span>
            </label>
          ) : null}
        </div>

        {/* 2. Ministerio (Combobox unificado) */}
        <SearchableCombobox
          id="cons-filtro-ministerio"
          label="2. Ministerio vinculado"
          value={filtros.ministerioId}
          onChange={(ministerioId) => onChange({ ...filtros, ministerioId })}
          placeholder="Buscar ministerio..."
          options={ministerios.map((m) => ({ value: m.id, label: m.nombre }))}
        />

        {/* Célula (Combobox unificado) */}
        <SearchableCombobox
          id="cons-filtro-celula"
          label="Célula vinculada"
          value={filtros.celulaId}
          onChange={(celulaId) => onChange({ ...filtros, celulaId })}
          placeholder="Buscar célula..."
          options={celulas.map((c) => ({ value: c.id, label: c.nombre }))}
        />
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

      {/* 7. Proceso Pastoral */}
      <div className="space-y-2">
        <label
          htmlFor="filtro-proceso-modo"
          className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
        >
          7. Proceso Pastoral
        </label>
        <select
          id="filtro-proceso-modo"
          value={filtros.procesoModo}
          onChange={(e) =>
            onChange({
              ...filtros,
              procesoModo: e.target.value as "" | "CON_PROCESO" | "SIN_PROCESO"
            })
          }
          className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:max-w-xs dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        >
          <option value="">Todos</option>
          <option value="CON_PROCESO">Con proceso pastoral</option>
          <option value="SIN_PROCESO">Sin proceso pastoral (notas sueltas)</option>
        </select>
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
  celulas?: CelulaResumenDto[];
  suscriptasIds?: Set<string>;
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
  celulas = [],
  suscriptasIds,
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
            celulas={celulas}
            suscriptasIds={suscriptasIds}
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
            celulas={celulas}
            suscriptasIds={suscriptasIds}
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
