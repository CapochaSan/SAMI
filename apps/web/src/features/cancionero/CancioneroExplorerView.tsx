"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  FileJson,
  Music2,
  Plus,
  Search,
  Upload,
  X
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { CancionLectorModal } from "./CancionLectorModal";
import { ExportarCancioneroPdfModal } from "./ExportarCancioneroPdfModal";
import { ImportarCancioneroModal } from "./ImportarCancioneroModal";

function formatearFechaCorta(iso: string | null): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit"
  }).format(dt);
}

export interface CancioneroExplorerViewProps {
  soloLecturaMiembro?: boolean;
}

export function CancioneroExplorerView({
  soloLecturaMiembro = false
}: CancioneroExplorerViewProps = {}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const q = useDebounce(busqueda, 250);
  const [etiqueta, setEtiqueta] = useState<string>("");
  const [tonalidad, setTonalidad] = useState<string>("");
  const [soloConAcordes, setSoloConAcordes] = useState(false);
  const [page, setPage] = useState(1);

  const [lectorId, setLectorId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const queryParams = {
    q: q.trim() || undefined,
    etiqueta: etiqueta || undefined,
    tonalidad: tonalidad || undefined,
    conAcordes: soloConAcordes || undefined,
    page,
    limit: 24
  };

  const query = useQuery({
    queryKey: samiQueryKeys.cancioneroLista(queryParams),
    queryFn: () => samiWebApi.listarCanciones(queryParams),
    placeholderData: keepPreviousData
  });

  const data = query.data;
  const puedeEditar = soloLecturaMiembro ? false : data?.puedeEditar ?? false;
  const hayFiltros = Boolean(q.trim() || etiqueta || tonalidad || soloConAcordes);

  const limpiarFiltros = () => {
    setBusqueda("");
    setEtiqueta("");
    setTonalidad("");
    setSoloConAcordes(false);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Cabecera compacta + acciones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-lg font-bold tracking-tight text-[#1C1B18] sm:text-xl dark:text-[#F3F2EE]">
            Cancionero
          </h2>
          <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
            {data
              ? `${data.total} canciones · ${data.totalConAcordes} con acordes listos para atril`
              : "Repertorio compartido para Alabanza, Ministerios y Células"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data && data.total > 0 ? (
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 text-xs font-semibold text-[#005A70] transition hover:bg-[#D4EBF0] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
            >
              <FileDown className="h-4 w-4" aria-hidden="true" />
              <span>Exportar PDF</span>
            </button>
          ) : null}

          {puedeEditar ? (
            <>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <Upload className="h-4 w-4 text-[#005A70]" aria-hidden="true" />
                <span>Importar (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => router.push("/biblioteca/cancionero/nueva")}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nueva canción</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Buscador y filtros */}
      <div className="space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3 sm:p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B63]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar por título, artista o fragmento de letra..."
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] pl-9 pr-8 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#171918]"
            />
            {busqueda ? (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => {
                  setBusqueda("");
                  setPage(1);
                }}
                className="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[#6E6B63] hover:bg-[#EFECE6]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <select
            aria-label="Filtrar por tonalidad"
            value={tonalidad}
            onChange={(e) => {
              setTonalidad(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] px-3 text-[16px] sm:w-36 sm:text-sm dark:border-[#3A3E3C] dark:bg-[#171918]"
          >
            <option value="">Tonalidad: Todas</option>
            {(data?.tonalidadesDisponibles ?? []).map((t) => (
              <option key={t} value={t}>
                Tono {t}
              </option>
            ))}
          </select>
        </div>

        {/* Chips rápidos */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSoloConAcordes(false);
              setEtiqueta("");
              setPage(1);
            }}
            className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold transition ${
              !soloConAcordes && !etiqueta
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#DCD8CE] bg-[#F7F5F0] text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
            }`}
          >
            Todas
          </button>

          <button
            type="button"
            onClick={() => {
              setSoloConAcordes((v) => !v);
              setPage(1);
            }}
            className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold transition ${
              soloConAcordes
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#DCD8CE] bg-[#F7F5F0] text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
            }`}
          >
            Con acordes
          </button>

          {(data?.etiquetasDisponibles ?? []).slice(0, 10).map((et) => (
            <button
              key={et}
              type="button"
              onClick={() => {
                setEtiqueta((prev) => (prev === et ? "" : et));
                setPage(1);
              }}
              className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold transition ${
                etiqueta === et
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[#DCD8CE] bg-[#F7F5F0] text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
              }`}
            >
              {et}
            </button>
          ))}

          {hayFiltros ? (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="min-h-[34px] rounded-full px-2.5 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#7DD3DF]"
            >
              Limpiar filtros
            </button>
          ) : null}
        </div>
      </div>

      {/* Lista / Grilla de canciones */}
      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : query.isError ? (
        <div className="rounded-2xl border border-[#F4C2C2] bg-[#FDECEC] p-5 text-sm text-[#991B1B]">
          No se pudo cargar el cancionero. Intentá recargar la página.
        </div>
      ) : !data || data.items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#DCD8CE] bg-white px-6 py-12 text-center dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7F5F0] text-[#005A70] dark:bg-[#242725] dark:text-[#7DD3DF]">
            <Music2 className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {hayFiltros
                ? "No encontramos canciones con esos filtros"
                : "El cancionero todavía está vacío"}
            </p>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              {hayFiltros
                ? "Probá otro término de búsqueda o quitá algún filtro."
                : puedeEditar
                  ? "Importá tu archivo de Holyrics o sami-cancionero-v1, o creá la primera canción."
                  : "Cuando el equipo de alabanza cargue canciones aparecerán aquí."}
            </p>
          </div>
          {!hayFiltros && puedeEditar ? (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657]"
            >
              <FileJson className="h-4 w-4" />
              <span>Importar archivo JSON</span>
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((item) => {
              const ultimoUso = formatearFechaCorta(item.ultimoUsoFecha);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLectorId(item.id)}
                  className="flex h-full flex-col justify-between gap-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left transition hover:border-[#005A70]/50 hover:bg-[#FCFAF6] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#67C6D4]/50"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.titulo}
                      </h3>
                      {item.tonalidadBase ? (
                        <span className="shrink-0 rounded-lg border border-[#BFE0E5] bg-[#E6F2F4] px-2 py-0.5 text-xs font-bold tabular-nums text-[#005A70] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                          {item.tonalidadBase}
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {item.artista || item.autor || "Artista sin especificar"}
                    </p>
                    {item.coincidenciaEn === "LETRA" &&
                    item.extractoCoincidencia ? (
                      <p className="line-clamp-1 rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[11px] italic text-[var(--text-muted)]">
                        {item.extractoCoincidencia}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          item.tieneAcordes
                            ? "border-[#BBE0C9] bg-[#E6F4EC] text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                            : "border-[#E6E3DC] bg-[#F7F5F0] text-[#6E6B63] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#9E9B93]"
                        }`}
                      >
                        {item.tieneAcordes ? "Con acordes" : "Solo letra"}
                      </span>
                      {item.etiquetas.slice(0, 2).map((et) => (
                        <span
                          key={et}
                          className="rounded-full border border-[#E6E3DC] bg-[#FCFAF6] px-2 py-0.5 text-[11px] text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        >
                          {et}
                        </span>
                      ))}
                    </div>
                    <span className="text-[11px] text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                      {item.vecesUsada > 0
                        ? `Usada ${item.vecesUsada}x${ultimoUso ? ` · ${ultimoUso}` : ""}`
                        : item.bpm
                          ? `${item.bpm} BPM`
                          : ""}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Paginación */}
          {data.totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 py-2.5 text-xs tabular-nums dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <span className="text-[#6E6B63] dark:text-[#9E9B93]">
                Página {data.page} de {data.totalPages} ({data.total} canciones)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DCD8CE] px-2.5 font-semibold disabled:opacity-40 dark:border-[#3A3E3C]"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DCD8CE] px-2.5 font-semibold disabled:opacity-40 dark:border-[#3A3E3C]"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Modales */}
      <CancionLectorModal
        open={Boolean(lectorId)}
        cancionId={lectorId}
        modoInicial="ACORDES"
        puedeEditar={puedeEditar}
        onClose={() => setLectorId(null)}
        onEditar={(id) => {
          setLectorId(null);
          router.push(`/biblioteca/cancionero/${encodeURIComponent(id)}`);
        }}
      />

      <ImportarCancioneroModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
      />

      <ExportarCancioneroPdfModal
        open={exportOpen}
        scope="CANCIONERO"
        totalCanciones={data?.total ?? 0}
        filtrosCancionero={{
          q: q.trim() || undefined,
          etiqueta: etiqueta || undefined,
          tonalidad: tonalidad || undefined,
          conAcordes: soloConAcordes || undefined
        }}
        onClose={() => setExportOpen(false)}
      />
    </div>
  );
}
