"use client";

import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CelulaResumenDto } from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";

export interface CelulaBibliotecaSelectorProps {
  celulas: CelulaResumenDto[];
  selectedId: string;
  onSelect: (celulaId: string) => void;
  conteoMaterialesPorCelula?: Record<string, number>;
}

export function CelulaBibliotecaSelector({
  celulas,
  selectedId,
  onSelect,
  conteoMaterialesPorCelula
}: CelulaBibliotecaSelectorProps) {
  const [openMobile, setOpenMobile] = useState(false);
  const [openDesktop, setOpenDesktop] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const active = useMemo(
    () => celulas.find((c) => c.id === selectedId) ?? celulas[0] ?? null,
    [celulas, selectedId]
  );

  const filtradas = useMemo(() => {
    const q = query.trim();
    if (!q) return celulas;
    return celulas.filter(
      (c) =>
        coincideTextoNormalizado(c.nombre, q) ||
        (c.ministerioNombre && coincideTextoNormalizado(c.ministerioNombre, q))
    );
  }, [celulas, query]);

  useEffect(() => {
    if (!openDesktop) return;
    const onOutside = (ev: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(ev.target as Node)
      ) {
        setOpenDesktop(false);
      }
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpenDesktop(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => searchInputRef.current?.focus(), 30);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
    };
  }, [openDesktop]);

  if (!active || celulas.length <= 1) {
    return null;
  }

  const activeCount = conteoMaterialesPorCelula?.[active.id];

  const renderLista = (onPick: (id: string) => void) => (
    <div className="space-y-2.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E675C]"
          strokeWidth={1.75}
        />
        <input
          ref={searchInputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar célula o ministerio..."
          className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] pl-9 pr-9 text-[16px] text-[#1C1A17] placeholder:text-[#8A8275] focus:border-[#005A70] focus:outline-none md:text-[13.5px] dark:border-[#2B2E2C] dark:bg-[#161817] dark:text-[#F3F2EE]"
        />
        {query ? (
          <button
            type="button"
            aria-label="Limpiar búsqueda"
            onClick={() => setQuery("")}
            className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6E675C]"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      <div className="max-h-[55vh] divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white md:max-h-72 dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        {filtradas.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            No encontramos células para &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          filtradas.map((c) => {
            const isSelected = c.id === active.id;
            const count = conteoMaterialesPorCelula?.[c.id];
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onPick(c.id);
                  setQuery("");
                }}
                className={`flex min-h-[48px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? "bg-[#E6F2F4]/70 dark:bg-[#005A70]/25"
                    : "hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: c.colorAcento || "#005A70" }}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {c.nombre}
                  </p>
                  {c.ministerioNombre ? (
                    <p className="truncate text-[12px] text-[#6E6B63] dark:text-[#9E9B93]">
                      {c.ministerioNombre}
                    </p>
                  ) : null}
                </div>
                {typeof count === "number" ? (
                  <span className="shrink-0 rounded-full bg-[#EFECE4] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#5C564C] dark:bg-[#2A2D2B] dark:text-[#C5BEB2]">
                    {count}
                  </span>
                ) : null}
                {isSelected ? (
                  <Check
                    className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                    strokeWidth={2.25}
                  />
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative w-full min-w-0 md:max-w-md">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={openDesktop || openMobile}
        onClick={() => {
          if (typeof window !== "undefined" && window.innerWidth < 768) {
            setOpenMobile(true);
          } else {
            setOpenDesktop((prev) => !prev);
          }
        }}
        className="flex min-h-[46px] w-full items-center gap-2.5 rounded-xl border border-[#DDD6C8] bg-white px-3.5 text-left transition hover:border-[#005A70]/60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
      >
        <span
          aria-hidden="true"
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: active.colorAcento || "#005A70" }}
        />
        <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          {active.nombre}
        </span>
        {typeof activeCount === "number" ? (
          <span className="shrink-0 rounded-full bg-[#EFECE4] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#5C564C] dark:bg-[#2A2D2B] dark:text-[#C5BEB2]">
            {activeCount}
          </span>
        ) : null}
        <span className="hidden shrink-0 text-[11px] font-medium text-[#78746C] sm:inline">
          ({celulas.length} células)
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#6E6B63] transition-transform ${
            openDesktop ? "rotate-180" : ""
          }`}
          strokeWidth={1.75}
        />
      </button>

      {/* Desktop popover combobox */}
      {openDesktop ? (
        <div className="absolute left-0 top-full z-40 mt-1.5 hidden w-full min-w-[320px] rounded-2xl border border-[#DDD6C8] bg-white p-2.5 shadow-lg md:block dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {renderLista((id) => {
            onSelect(id);
            setOpenDesktop(false);
          })}
        </div>
      ) : null}

      {/* Mobile Bottom Sheet searchable */}
      <BottomSheet
        open={openMobile}
        onClose={() => {
          setOpenMobile(false);
          setQuery("");
        }}
        title="Elegir célula"
        subtitle={`${celulas.length} células disponibles`}
      >
        {renderLista((id) => {
          onSelect(id);
          setOpenMobile(false);
        })}
      </BottomSheet>
    </div>
  );
}
