"use client";

import {
  BookOpen,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Plus,
  Search,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { FormatoMaterialDto, MaterialItemDto } from "../../shared/contracts";
import { formatearFormatoMaterial } from "./MaterialBibliotecaCombobox";

const LIMITE_RESULTADOS = 25;

function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export interface MaterialesClasePanelProps {
  eventoId: string;
  puedeGestionar: boolean;
  onCountChange?: (count: number) => void;
}

export function MaterialesClasePanel({
  eventoId,
  puedeGestionar,
  onCountChange
}: MaterialesClasePanelProps) {
  const [materialesClase, setMaterialesClase] = useState<MaterialItemDto[]>([]);
  const [catalogoCompleto, setCatalogoCompleto] = useState<MaterialItemDto[]>(
    []
  );
  const [seleccionId, setSeleccionId] = useState("");
  const [cargando, setCargando] = useState(true);
  const [vinculando, setVinculando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Estado del combobox buscable
  const [abierto, setAbierto] = useState(false);
  const [busquedaInput, setBusquedaInput] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [filtroFormato, setFiltroFormato] = useState<"" | FormatoMaterialDto>(
    ""
  );
  const [filtroSerieId, setFiltroSerieId] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBusquedaDebounced(busquedaInput);
    }, 220);
    return () => window.clearTimeout(t);
  }, [busquedaInput]);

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

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resClase, resTodos] = await Promise.all([
        samiWebApi.listarMateriales({ eventoId }),
        puedeGestionar
          ? samiWebApi.listarMateriales().catch(() => ({
              total: 0,
              items: [],
              puedeGestionar: false
            }))
          : Promise.resolve({ total: 0, items: [], puedeGestionar: false })
      ]);
      setMaterialesClase(resClase.items);
      onCountChange?.(resClase.items.length);
      setCatalogoCompleto(resTodos.items);
    } catch {
      setMaterialesClase([]);
      onCountChange?.(0);
    } finally {
      setCargando(false);
    }
  }, [eventoId, puedeGestionar, onCountChange]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const yaVinculadosIds = useMemo(
    () => new Set(materialesClase.map((m) => m.id)),
    [materialesClase]
  );

  const formatosDisponibles = useMemo(() => {
    const set = new Set<FormatoMaterialDto>();
    for (const m of catalogoCompleto) {
      set.add(m.formato);
    }
    return Array.from(set);
  }, [catalogoCompleto]);

  const seriesDisponibles = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const m of catalogoCompleto) {
      if (m.serieId && m.serieTitulo) {
        mapa.set(m.serieId, m.serieTitulo);
      }
    }
    return Array.from(mapa.entries())
      .map(([id, titulo]) => ({ id, titulo }))
      .sort((a, b) => a.titulo.localeCompare(b.titulo));
  }, [catalogoCompleto]);

  const seleccionado = useMemo(
    () => catalogoCompleto.find((m) => m.id === seleccionId) ?? null,
    [catalogoCompleto, seleccionId]
  );

  const { resultadosVisibles, totalCoincidencias } = useMemo(() => {
    const q = normalizarTexto(busquedaDebounced);
    const filtrados = catalogoCompleto.filter((m) => {
      if (filtroFormato && m.formato !== filtroFormato) return false;
      if (filtroSerieId && m.serieId !== filtroSerieId) return false;
      if (!q) return true;
      const enTitulo = normalizarTexto(m.titulo).includes(q);
      const enDesc = m.descripcion
        ? normalizarTexto(m.descripcion).includes(q)
        : false;
      const enSerie = m.serieTitulo
        ? normalizarTexto(m.serieTitulo).includes(q)
        : false;
      const enTipoPers = m.tipoPersonalizado
        ? normalizarTexto(m.tipoPersonalizado).includes(q)
        : false;
      const enEtiquetas = m.etiquetas.some((et) =>
        normalizarTexto(et).includes(q)
      );
      return enTitulo || enDesc || enSerie || enTipoPers || enEtiquetas;
    });

    return {
      resultadosVisibles: filtrados.slice(0, LIMITE_RESULTADOS),
      totalCoincidencias: filtrados.length
    };
  }, [catalogoCompleto, busquedaDebounced, filtroFormato, filtroSerieId]);

  async function manejarVincular() {
    if (!seleccionId || yaVinculadosIds.has(seleccionId)) return;
    setVinculando(true);
    setError(null);
    try {
      await samiWebApi.actualizarMaterial(seleccionId, { eventoId });
      setSeleccionId("");
      setBusquedaInput("");
      setBusquedaDebounced("");
      setAbierto(false);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos vincular el material a esta clase."
      );
    } finally {
      setVinculando(false);
    }
  }

  async function manejarAbrir(m: MaterialItemDto) {
    try {
      if (m.urlExterna) {
        window.open(m.urlExterna, "_blank", "noopener,noreferrer");
        return;
      }
      const url =
        m.urlDescarga ?? (await samiWebApi.obtenerDescargaMaterial(m.id)).url;
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos abrir el material."
      );
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#EFECE6] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
        <BookOpen
          className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
          aria-hidden="true"
        />
        <span>Materiales de esta clase ({materialesClase.length})</span>
      </h4>

      {error ? (
        <p className="text-xs font-semibold text-[#B91C1C]">{error}</p>
      ) : null}

      {cargando ? (
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          Buscando recursos asociados...
        </p>
      ) : materialesClase.length === 0 ? (
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          No hay materiales vinculados a esta clase todavía.
        </p>
      ) : (
        <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {materialesClase.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#EFECE6] bg-[#F7F5F0]/70 px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {m.titulo}
                </p>
                <p className="text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                  {formatearFormatoMaterial(m.formato)}
                  {m.serieTitulo ? ` · ${m.serieTitulo}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void manejarAbrir(m)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#005A70] px-2.5 text-[11px] font-semibold text-white hover:bg-[#004657]"
              >
                {m.urlExterna ? (
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Download className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Abrir</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {puedeGestionar && catalogoCompleto.length > 0 ? (
        <div ref={containerRef} className="relative space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <button
                type="button"
                aria-label="Vincular material existente a esta clase"
                aria-expanded={abierto}
                onClick={() => {
                  const next = !abierto;
                  setAbierto(next);
                  if (next) {
                    window.setTimeout(() => inputRef.current?.focus(), 20);
                  }
                }}
                className="flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-left text-xs text-[#1C1B18] transition hover:bg-white focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <Search
                    className="h-3.5 w-3.5 shrink-0 text-[#78746C]"
                    aria-hidden="true"
                  />
                  {seleccionado ? (
                    <span className="truncate font-semibold">
                      {seleccionado.titulo}{" "}
                      <span className="font-normal text-[#6E6B63] dark:text-[#9E9B93]">
                        ({formatearFormatoMaterial(seleccionado.formato)})
                      </span>
                    </span>
                  ) : (
                    <span className="truncate text-[#78746C] dark:text-[#9E9B93]">
                      Vincular material de la biblioteca...
                    </span>
                  )}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-[#78746C] transition ${
                    abierto ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {seleccionId ? (
              <button
                type="button"
                onClick={() => {
                  setSeleccionId("");
                  setBusquedaInput("");
                  setBusquedaDebounced("");
                }}
                aria-label="Limpiar material seleccionado"
                title="Limpiar selección"
                className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] text-[#57534E] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}

            <button
              type="button"
              disabled={!seleccionId || vinculando}
              onClick={() => void manejarVincular()}
              className="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{vinculando ? "Vinculando..." : "Vincular"}</span>
            </button>
          </div>

          {abierto ? (
            <div className="rounded-xl border border-[#E6E3DC] bg-white shadow-lg dark:border-[#2B2E2C] dark:bg-[#242725]">
              <div className="space-y-2 border-b border-[#EFECE6] p-2.5 dark:border-[#2B2E2C]">
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    ref={inputRef}
                    type="text"
                    value={busquedaInput}
                    onChange={(e) => setBusquedaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setAbierto(false);
                    }}
                    placeholder="Buscar por título, tema o etiqueta..."
                    className="h-8 w-full rounded-lg bg-[#F5F3EE] pl-8 pr-7 text-xs text-[#1C1B18] placeholder:text-[#78746C] focus:outline-none dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                  {busquedaInput ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaInput("");
                        setBusquedaDebounced("");
                      }}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#1C1B18]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>

                {(formatosDisponibles.length > 1 ||
                  seriesDisponibles.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {formatosDisponibles.length > 1 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setFiltroFormato("")}
                          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                            filtroFormato === ""
                              ? "bg-[#005A70] text-white"
                              : "bg-[#F5F3EE] text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                          }`}
                        >
                          Todos
                        </button>
                        {formatosDisponibles.map((fmt) => (
                          <button
                            key={fmt}
                            type="button"
                            onClick={() =>
                              setFiltroFormato(filtroFormato === fmt ? "" : fmt)
                            }
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                              filtroFormato === fmt
                                ? "bg-[#005A70] text-white"
                                : "bg-[#F5F3EE] text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                            }`}
                          >
                            {formatearFormatoMaterial(fmt)}
                          </button>
                        ))}
                      </>
                    ) : null}

                    {seriesDisponibles.length > 0 ? (
                      <select
                        aria-label="Filtrar materiales por serie"
                        value={filtroSerieId}
                        onChange={(e) => setFiltroSerieId(e.target.value)}
                        className="ml-auto h-6 max-w-[170px] rounded-md border border-[#E6E3DC] bg-[#F5F3EE] px-1.5 text-[11px] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                      >
                        <option value="">Todas las series</option>
                        {seriesDisponibles.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.titulo}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                )}
              </div>

              <div className="max-h-56 divide-y divide-[#EFECE6] overflow-y-auto dark:divide-[#2B2E2C]">
                {resultadosVisibles.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-[#78746C] dark:text-[#9E9B93]">
                    No encontramos materiales con esos filtros.
                  </p>
                ) : (
                  resultadosVisibles.map((m) => {
                    const yaVinculado = yaVinculadosIds.has(m.id);
                    const activo = m.id === seleccionId;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={yaVinculado}
                        onClick={() => {
                          if (yaVinculado) return;
                          setSeleccionId(m.id);
                          setBusquedaInput("");
                          setBusquedaDebounced("");
                          setAbierto(false);
                        }}
                        className={`flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                          yaVinculado
                            ? "cursor-not-allowed bg-[#F7F5F0]/60 opacity-65 dark:bg-[#1C1E1D]/40"
                            : activo
                              ? "bg-[#E6F2F4]/70 dark:bg-[#0F2A30]/60"
                              : "hover:bg-[#F5F3EE] dark:hover:bg-[#2A2D2B]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {m.titulo}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                            <span className="rounded bg-[#EFECE6] px-1.5 py-0.5 font-medium text-[#57534E] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]">
                              {formatearFormatoMaterial(m.formato)}
                            </span>
                            {m.serieTitulo ? (
                              <span className="truncate rounded bg-[#F5F3EE] px-1.5 py-0.5 text-[#57534E] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]">
                                Serie: {m.serieTitulo}
                              </span>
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
                        {yaVinculado ? (
                          <span className="mt-0.5 shrink-0 rounded-full bg-[#EFECE6] px-2 py-0.5 text-[10px] font-semibold text-[#57534E] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]">
                            Ya vinculado
                          </span>
                        ) : activo ? (
                          <Check
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                            aria-hidden="true"
                          />
                        ) : null}
                      </button>
                    );
                  })
                )}
              </div>

              {totalCoincidencias > LIMITE_RESULTADOS ? (
                <div className="border-t border-[#EFECE6] px-3 py-1.5 text-[11px] text-[#78746C] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
                  Mostrando {LIMITE_RESULTADOS} de {totalCoincidencias}{" "}
                  resultados. Refiná tu búsqueda para ver más.
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
