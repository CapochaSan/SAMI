"use client";

import { BookOpen, Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { FormatoMaterialDto, MaterialItemDto } from "../../shared/contracts";

const ETIQUETA_FORMATO_LEGIBLE: Record<FormatoMaterialDto, string> = {
  PDF: "PDF",
  DOCX: "Documento",
  IMAGEN: "Imagen",
  AUDIO: "Audio",
  ENLACE_EXTERNO: "Video / Enlace"
};

export function formatearFormatoMaterial(formato: FormatoMaterialDto): string {
  return ETIQUETA_FORMATO_LEGIBLE[formato] ?? formato;
}

function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface MaterialBibliotecaComboboxProps {
  id?: string;
  value: string;
  onChange: (materialId: string) => void;
  materiales: MaterialItemDto[];
  celulaId?: string | null;
  disabled?: boolean;
  placeholder?: string;
}

export function MaterialBibliotecaCombobox({
  id,
  value,
  onChange,
  materiales,
  celulaId,
  disabled = false,
  placeholder = "Buscar material por título, serie o etiqueta..."
}: MaterialBibliotecaComboboxProps) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const seleccionado = useMemo(
    () => materiales.find((m) => m.id === value) ?? null,
    [materiales, value]
  );

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const { asignados, otros } = useMemo(() => {
    const q = normalizarTexto(busqueda);
    const filtrados = q
      ? materiales.filter((m) => {
          const enTitulo = normalizarTexto(m.titulo).includes(q);
          const enSerie = m.serieTitulo
            ? normalizarTexto(m.serieTitulo).includes(q)
            : false;
          const enEtiquetas = m.etiquetas.some((et) =>
            normalizarTexto(et).includes(q)
          );
          return enTitulo || enSerie || enEtiquetas;
        })
      : materiales;

    const grupoAsignados: MaterialItemDto[] = [];
    const grupoOtros: MaterialItemDto[] = [];

    for (const m of filtrados) {
      const esDeCelula =
        Boolean(celulaId) && m.celulas.some((c) => c.id === celulaId);
      if (esDeCelula) {
        grupoAsignados.push(m);
      } else {
        grupoOtros.push(m);
      }
    }

    return { asignados: grupoAsignados, otros: grupoOtros };
  }, [materiales, busqueda, celulaId]);

  function abrirDropdown() {
    if (disabled) return;
    setAbierto(true);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }

  function renderGrupo(titulo: string, lista: MaterialItemDto[]) {
    if (lista.length === 0) return null;
    return (
      <div>
        <div className="sticky top-0 bg-[#F7F5F0] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          {titulo}
        </div>
        {lista.map((m) => {
          const activo = m.id === value;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                onChange(m.id);
                setAbierto(false);
                setBusqueda("");
              }}
              className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-sm transition hover:bg-[#F5F3EE] dark:hover:bg-[#2A2D2B] ${
                activo ? "bg-[#E6F2F4]/70 dark:bg-[#0F2A30]/60" : ""
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                  {m.titulo}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                  <span className="rounded bg-[#EFECE6] px-1.5 py-0.5 font-medium text-[#57534E] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]">
                    {formatearFormatoMaterial(m.formato)}
                  </span>
                  {m.serieTitulo ? (
                    <span className="truncate">· {m.serieTitulo}</span>
                  ) : null}
                  {m.etiquetas.slice(0, 2).map((et) => (
                    <span
                      key={et}
                      className="rounded-full bg-[#E6F2F4] px-1.5 py-0.5 text-[10px] font-medium text-[#005A70] dark:bg-[#0F2A30] dark:text-[#67C6D4]"
                    >
                      #{et}
                    </span>
                  ))}
                </div>
              </div>
              {activo ? (
                <Check
                  className="mt-1 h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1.5">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => (abierto ? setAbierto(false) : abrirDropdown())}
          aria-expanded={abierto}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-left text-sm text-[#1C1B18] transition hover:bg-white focus:border-[#005A70] focus:bg-white focus:outline-none disabled:opacity-70 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
        >
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <BookOpen
              className="h-4 w-4 shrink-0 text-[#78746C]"
              aria-hidden="true"
            />
            {seleccionado ? (
              <span className="truncate font-medium">
                {seleccionado.titulo}{" "}
                <span className="font-normal text-[#6E6B63] dark:text-[#9E9B93]">
                  ({formatearFormatoMaterial(seleccionado.formato)})
                </span>
              </span>
            ) : (
              <span className="truncate text-[#78746C] dark:text-[#9E9B93]">
                Ninguno (opcional)
              </span>
            )}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[#78746C] transition ${
              abierto ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {value && !disabled ? (
          <button
            type="button"
            onClick={() => {
              onChange("");
              setBusqueda("");
            }}
            aria-label="Quitar material seleccionado"
            title="Quitar material"
            className="inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-[#57534E] transition hover:bg-[#EAE6DE] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {abierto ? (
        <div className="absolute left-0 right-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-[#E6E3DC] bg-white shadow-lg dark:border-[#2B2E2C] dark:bg-[#242725]">
          <div className="relative border-b border-[#EFECE6] p-2 dark:border-[#2B2E2C]">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              ref={inputRef}
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setAbierto(false);
              }}
              placeholder={placeholder}
              className="h-9 w-full rounded-lg bg-[#F5F3EE] pl-8 pr-3 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:outline-none dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {asignados.length === 0 && otros.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[#78746C] dark:text-[#9E9B93]">
                No encontramos materiales que coincidan con &ldquo;{busqueda}&rdquo;.
              </p>
            ) : (
              <>
                {renderGrupo("Asignados a esta célula", asignados)}
                {renderGrupo(
                  asignados.length > 0
                    ? "Otros materiales de la biblioteca"
                    : "Materiales de la biblioteca",
                  otros
                )}
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
