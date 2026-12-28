"use client";

import {
  ArrowLeft,
  BookMarked,
  Check,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Headphones,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Library,
  List,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Video,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  MaterialItemDto,
  RolSistema,
  SerieMaterialDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useAuth } from "../auth/AuthContext";
import { DocumentPreviewModal } from "./DocumentPreviewModal";
import { GestionSeriesModal } from "./GestionSeriesModal";
import {
  CAT_BIBLIOTECA_MAP,
  CATEGORIAS_BIBLIOTECA_META,
  MaterialFormModal
} from "./MaterialFormModal";

type AlcanceFiltro = "TODO" | "PUBLICO" | "MIS_MINISTERIOS";

function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatFooterLabel(item: MaterialItemDto): string {
  const size = formatBytes(item.tamanoBytes);
  switch (item.formato) {
    case "PDF":
      return size ? `PDF · ${size}` : "PDF";
    case "DOCX":
      return size ? `Doc · ${size}` : "Documento";
    case "IMAGEN":
      return size ? `Imagen · ${size}` : "Imagen";
    case "AUDIO":
      return size ? `Audio · ${size}` : "Audio";
    case "ENLACE_EXTERNO":
      return item.tipo === "VIDEO_ENLACE" ? "Video" : "Enlace";
    default:
      return item.formato;
  }
}

function FormatIcon({ formato }: { formato: MaterialItemDto["formato"] }) {
  switch (formato) {
    case "AUDIO":
      return <Headphones className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
    case "IMAGEN":
      return <ImageIcon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
    case "ENLACE_EXTERNO":
      return <Video className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
    default:
      return <FileText className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />;
  }
}

export interface BibliotecaExplorerViewProps {
  contexto?: "general" | "ministerio";
  ministerioIdFijo?: string;
  ministerioNombreFijo?: string;
}

export function BibliotecaExplorerView({
  contexto = "general",
  ministerioIdFijo,
  ministerioNombreFijo
}: BibliotecaExplorerViewProps) {
  const { usuario } = useAuth();
  const esMinisterio = contexto === "ministerio" && Boolean(ministerioIdFijo);
  const esAdmin =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.PASTOR_ANCIANO ||
    usuario?.esSuperAdmin === true;
  const puedeSubir = esAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [items, setItems] = useState<MaterialItemDto[]>([]);
  const [series, setSeries] = useState<SerieMaterialDto[]>([]);
  const [ministeriosVisibles, setMinisteriosVisibles] = useState<
    Array<{ id: string; nombre: string }>
  >([]);
  const [ministeriosGestionables, setMinisteriosGestionables] = useState<
    Array<{ id: string; nombre: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"estantes" | "lista">("estantes");
  const [alcance, setAlcance] = useState<AlcanceFiltro>("TODO");
  const [categoriaFilter, setCategoriaFilter] = useState<string>("");
  const [ministerioFilter, setMinisterioFilter] = useState<string>("");
  const [serieFilter, setSerieFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const searchDebounced = useDebounce(search, 250);

  // Detail & modals
  const [selectedItem, setSelectedItem] = useState<MaterialItemDto | null>(null);
  const [previewItem, setPreviewItem] = useState<MaterialItemDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [gestionSeriesOpen, setGestionSeriesOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialItemDto | null>(null);
  const [assignMinisterioId, setAssignMinisterioId] = useState("");
  const [mutating, setMutating] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await samiWebApi.listarBiblioteca({
        alcance: esMinisterio
          ? undefined
          : alcance === "TODO"
            ? undefined
            : alcance,
        ministerioId: esMinisterio
          ? ministerioIdFijo
          : ministerioFilter || undefined,
        categoria: categoriaFilter || undefined,
        serieId: serieFilter || undefined,
        q: searchDebounced.trim() || undefined
      });
      setItems(res.items);
      setSeries(res.series);
      setMinisteriosVisibles(res.ministeriosVisibles);
      setMinisteriosGestionables(res.ministeriosGestionables);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la biblioteca."
      );
    } finally {
      setLoading(false);
    }
  }, [
    alcance,
    categoriaFilter,
    esMinisterio,
    ministerioFilter,
    ministerioIdFijo,
    searchDebounced,
    serieFilter
  ]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const estantesPorCategoria = useMemo(() => {
    const map = new Map<string, MaterialItemDto[]>();
    for (const item of items) {
      const catId = item.categoria ?? "RECURSO_MINISTERIAL";
      const list = map.get(catId) ?? [];
      list.push(item);
      map.set(catId, list);
    }
    return CATEGORIAS_BIBLIOTECA_META.filter(
      (c) => (map.get(c.id)?.length ?? 0) > 0
    ).map((meta) => ({
      meta,
      libros: map.get(meta.id) ?? []
    }));
  }, [items]);

  const puedeGestionarItem = useCallback(
    (item: MaterialItemDto): boolean => {
      if (esAdmin) return true;
      if (usuario?.rol !== RolSistema.LIDER_MINISTERIO) return false;
      if (item.creadoPorId === usuario.id) return true;
      const gestIds = new Set(ministeriosGestionables.map((m) => m.id));
      return (item.ministerios ?? []).some((m) => gestIds.has(m.id));
    },
    [esAdmin, usuario, ministeriosGestionables]
  );

  const handleAsignarMinisterio = async () => {
    if (!selectedItem || !assignMinisterioId) return;
    setMutating(true);
    try {
      const res = await samiWebApi.asignarMaterialMinisterio(
        selectedItem.id,
        assignMinisterioId
      );
      setToast(res.mensaje);
      setAssignMinisterioId("");
      await cargar();
      setSelectedItem(null);
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo asignar el material."
      );
    } finally {
      setMutating(false);
    }
  };

  const handleQuitarMinisterio = async (ministerioId: string) => {
    if (!selectedItem) return;
    setMutating(true);
    try {
      const res = await samiWebApi.quitarMaterialMinisterio(
        selectedItem.id,
        ministerioId
      );
      setToast(res.mensaje);
      await cargar();
      setSelectedItem((prev) =>
        prev
          ? {
              ...prev,
              ministerios: (prev.ministerios ?? []).filter(
                (m) => m.id !== ministerioId
              )
            }
          : null
      );
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo quitar el ministerio."
      );
    } finally {
      setMutating(false);
    }
  };

  const handleToggleVisibilidad = async (nextPublico: boolean) => {
    if (!selectedItem) return;
    setMutating(true);
    try {
      const res = await samiWebApi.cambiarVisibilidadBiblioteca(
        selectedItem.id,
        {
          esPublicoIglesia: nextPublico
        }
      );
      setToast(res.mensaje);
      setSelectedItem((prev) =>
        prev
          ? {
              ...prev,
              esPublicoIglesia: res.esPublicoIglesia,
              soloLideres: res.soloLideres
            }
          : null
      );
      await cargar();
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo actualizar la visibilidad."
      );
    } finally {
      setMutating(false);
    }
  };

  const handleEliminar = async (item: MaterialItemDto) => {
    setMutating(true);
    try {
      const res = await samiWebApi.eliminarMaterial(item.id);
      setToast(res.mensaje);
      setSelectedItem(null);
      await cargar();
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar el material."
      );
    } finally {
      setMutating(false);
    }
  };

  const activeSerieTitle = useMemo(() => {
    if (!serieFilter) return null;
    return (
      series.find((s) => s.id === serieFilter)?.titulo ??
      items[0]?.serieTitulo ??
      "Serie seleccionada"
    );
  }, [items, serieFilter, series]);

  const renderLibroCard = (item: MaterialItemDto) => {
    const meta =
      CAT_BIBLIOTECA_MAP.get(item.categoria ?? "") ??
      CATEGORIAS_BIBLIOTECA_META[4]!;
    const minPrincipal = item.ministerios?.[0]?.nombre;
    const alcanceBadge = item.esPublicoIglesia
      ? "Público"
      : minPrincipal
        ? minPrincipal.slice(0, 12)
        : "Privado";

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setSelectedItem(item)}
        className="group relative flex h-[214px] w-[156px] shrink-0 snap-start flex-col overflow-hidden rounded-r-xl rounded-l-[4px] border border-[#DDD6C8] bg-[#FCFBF8] text-left transition hover:-translate-y-0.5 hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:bg-[#1F1D1A] sm:h-[224px] sm:w-[172px]"
      >
        {/* Lomo editorial izquierdo */}
        <span
          aria-hidden="true"
          style={{ backgroundColor: meta.spineColor }}
          className="absolute inset-y-0 left-0 w-[9px]"
        />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-[9px] w-px bg-black/10 dark:bg-white/10"
        />

        {/* Canto derecho sutil simulando hojas de papel */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-[3px] right-0 flex w-[6px] justify-evenly border-l border-[#E4DDD0] bg-[#F5F1E8] dark:border-[#322D26] dark:bg-[#191714]"
        >
          <span className="h-full w-px bg-[#DDD5C6] dark:bg-[#2C2721]" />
          <span className="h-full w-px bg-[#DDD5C6] dark:bg-[#2C2721]" />
          <span className="h-full w-px bg-[#DDD5C6] dark:bg-[#2C2721]" />
        </span>

        <div className="flex flex-1 flex-col justify-between p-3 pl-5 pr-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-1">
              <span
                className={`inline-flex max-w-[100px] items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                  item.esPublicoIglesia
                    ? "bg-[#0F4C5C]/10 text-[#0F4C5C] dark:bg-[#0F4C5C]/30 dark:text-[#7DD3DF]"
                    : "bg-[#8C6239]/12 text-[#6F4B2A] dark:bg-[#8C6239]/25 dark:text-[#E1BA92]"
                }`}
              >
                {item.esPublicoIglesia ? (
                  <Globe className="h-2.5 w-2.5 shrink-0" strokeWidth={2} />
                ) : null}
                <span className="truncate">{alcanceBadge}</span>
              </span>
              {item.soloLideres ? (
                <Lock
                  className="h-3 w-3 shrink-0 text-[#8C6239] dark:text-[#D9B08C]"
                  strokeWidth={2}
                  aria-label="Solo líderes"
                />
              ) : null}
            </div>

            <h3 className="line-clamp-3 text-[14.5px] font-semibold leading-snug text-[#1C1A17] dark:text-[#F4F1EA]">
              {item.titulo}
            </h3>

            {item.series && item.series.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {item.series.slice(0, 2).map((s) => (
                  <span
                    key={s.serieId}
                    className="inline-flex max-w-[116px] truncate rounded bg-[#EFECE4] px-1.5 py-0.5 text-[10px] font-medium text-[#5C564C] dark:bg-[#2A2621] dark:text-[#B9B1A4]"
                  >
                    {s.titulo}
                  </span>
                ))}
                {item.series.length > 2 ? (
                  <span className="text-[10px] font-semibold text-[#8A8275]">
                    +{item.series.length - 2}
                  </span>
                ) : null}
              </div>
            ) : item.serieTitulo || item.autorNombre ? (
              <p className="line-clamp-2 text-[11.5px] leading-tight text-[#6E675C] dark:text-[#A39C90]">
                {item.serieTitulo || item.autorNombre}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 border-t border-[#ECE6DA] pt-2 text-[11px] font-medium tabular-nums text-[#6E675C] dark:border-[#302B25] dark:text-[#A39C90]">
            <FormatIcon formato={item.formato} />
            <span className="truncate">{formatFooterLabel(item)}</span>
          </div>
        </div>
      </button>
    );
  };

  const hayFiltrosActivos = Boolean(
    (!esMinisterio && alcance !== "TODO") ||
      categoriaFilter ||
      (!esMinisterio && ministerioFilter) ||
      serieFilter ||
      search.trim()
  );

  const wrapperClass = esMinisterio
    ? "space-y-4 rounded-2xl bg-[#F7F6F2] p-3.5 sm:p-5 dark:bg-[#161513]"
    : "-mx-4 -my-3 min-h-[calc(100dvh-64px)] bg-[#F7F6F2] px-4 py-4 dark:bg-[#161513] md:-mx-6 md:-my-6 md:px-6 md:py-6";

  const serieBanner = serieFilter ? (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DDD6C8] bg-[#EFECE4] px-3.5 py-2.5 dark:border-[#342F29] dark:bg-[#1F1D1A]">
      <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
        <button
          type="button"
          onClick={() => setSerieFilter("")}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#FCFBF8] px-2.5 text-xs font-semibold text-[#0F4C5C] border border-[#DDD6C8] hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#7DD3DF]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Volver a todas las series</span>
        </button>
        <span className="text-xs text-[#6E675C] dark:text-[#A39C90]">
          Biblioteca / Series /
        </span>
        <span className="truncate font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
          {activeSerieTitle}
        </span>
      </div>
      <span className="text-xs font-semibold tabular-nums text-[#6E675C] dark:text-[#A39C90]">
        {items.length} {items.length === 1 ? "recurso" : "recursos"}
      </span>
    </div>
  ) : null;

  return (
    <div className={wrapperClass}>
      <div className={esMinisterio ? "space-y-4" : "mx-auto max-w-6xl space-y-5"}>
        {/* Cabecera */}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Library
                className="h-5 w-5 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
              />
              {esMinisterio ? (
                <h2 className="text-[19px] font-semibold tracking-tight text-[#1C1A17] dark:text-[#F4F1EA]">
                  Materiales de {ministerioNombreFijo ?? "este ministerio"}
                </h2>
              ) : (
                <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1A17] dark:text-[#F4F1EA]">
                  Biblioteca
                </h1>
              )}
              <span className="rounded-full border border-[#DDD6C8] bg-[#EFECE4] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#5C564C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#B9B1A4]">
                {items.length}
              </span>
            </div>
            <p className="mt-0.5 text-[13px] text-[#6E675C] dark:text-[#A39C90]">
              {esMinisterio
                ? "Recursos propios y materiales de Biblioteca General vinculados a este ministerio"
                : "Materiales públicos de la iglesia y recursos de tus ministerios"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#DDD6C8] bg-[#EFECE4] p-1 dark:border-[#342F29] dark:bg-[#1F1D1A]">
              <button
                type="button"
                onClick={() => setViewMode("estantes")}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition ${
                  viewMode === "estantes"
                    ? "bg-[#FCFBF8] text-[#1C1A17] dark:bg-[#2C2823] dark:text-[#F4F1EA]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
                Estantes
              </button>
              <button
                type="button"
                onClick={() => setViewMode("lista")}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition ${
                  viewMode === "lista"
                    ? "bg-[#FCFBF8] text-[#1C1A17] dark:bg-[#2C2823] dark:text-[#F4F1EA]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <List className="h-4 w-4" strokeWidth={1.75} />
                Lista
              </button>
            </div>

            {puedeSubir ? (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 text-[14px] font-semibold text-white transition hover:bg-[#0B3A47]"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span className="hidden sm:inline">Subir material</span>
                <span className="sm:hidden">Subir</span>
              </button>
            ) : null}
          </div>
        </header>

        {/* Buscador y filtros */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E675C]"
              strokeWidth={1.75}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, autor, etiqueta o serie..."
              className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] pl-10 pr-4 text-[16px] text-[#1C1A17] placeholder:text-[#8A8275] focus:border-[#0F4C5C] focus:outline-none md:text-[14px] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
            />
          </div>

          <div
            data-horizontal-scroll="true"
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 [touch-action:pan-x_pan-y]"
          >
            {!esMinisterio
              ? (
                  [
                    { id: "TODO", label: "Todo" },
                    { id: "PUBLICO", label: "Público" },
                    { id: "MIS_MINISTERIOS", label: "Mis ministerios" }
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setAlcance(chip.id)}
                    className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-[13px] font-semibold transition ${
                      alcance === chip.id
                        ? "border-[#0F4C5C] bg-[#0F4C5C] text-white"
                        : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))
              : null}

            <select
              aria-label="Filtrar por categoría"
              value={categoriaFilter}
              onChange={(e) => setCategoriaFilter(e.target.value)}
              className="h-[38px] shrink-0 rounded-full border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[13px] font-medium text-[#4E4940] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
            >
              <option value="">Todas las categorías</option>
              {CATEGORIAS_BIBLIOTECA_META.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            {!esMinisterio && ministeriosVisibles.length > 0 ? (
              <select
                aria-label="Filtrar por ministerio"
                value={ministerioFilter}
                onChange={(e) => setMinisterioFilter(e.target.value)}
                className="h-[38px] shrink-0 rounded-full border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[13px] font-medium text-[#4E4940] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
              >
                <option value="">Todos los ministerios</option>
                {ministeriosVisibles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            ) : null}

            {hayFiltrosActivos ? (
              <button
                type="button"
                onClick={() => {
                  setAlcance("TODO");
                  setCategoriaFilter("");
                  setMinisterioFilter("");
                  setSerieFilter("");
                  setSearch("");
                }}
                className="min-h-[38px] shrink-0 rounded-full px-2.5 text-[12.5px] font-semibold text-[#8C6239] hover:underline"
              >
                Limpiar
              </button>
            ) : null}
          </div>
        </div>

        {toast ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#0F4C5C]/30 bg-[#0F4C5C]/10 px-4 py-2.5 text-sm font-medium text-[#0F4C5C] dark:text-[#7DD3DF]">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {error}
          </div>
        ) : null}

        {/* Banner con botón Volver visible tanto en Estantes como en Lista */}
        {serieBanner}

        {loading ? (
          <div className="flex gap-3 overflow-hidden py-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-[214px] w-[156px] shrink-0 animate-pulse rounded-xl border border-[#DDD6C8] bg-[#EFECE4] dark:border-[#342F29] dark:bg-[#1F1D1A]"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D6CFC2] bg-[#FCFBF8] px-6 py-12 text-center dark:border-[#342F29] dark:bg-[#1F1D1A]">
            <BookMarked
              className="mx-auto h-9 w-9 text-[#8A8275]"
              strokeWidth={1.5}
            />
            <p className="mt-3 text-[16px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
              No hay materiales que coincidan con tu búsqueda
            </p>
            <p className="mt-1 text-[13px] text-[#6E675C] dark:text-[#A39C90]">
              {puedeSubir
                ? "Subí una nueva guía, estudio o recurso para tu ministerio o para toda la iglesia."
                : "Probá limpiando los filtros activos."}
            </p>
          </div>
        ) : viewMode === "estantes" ? (
          <div className="space-y-7">
            {/* Colecciones / Series */}
            {(series.length > 0 || puedeSubir) && !serieFilter ? (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#6E675C] dark:text-[#A39C90]">
                    <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                    COLECCIONES Y SERIES
                  </h2>
                  {puedeSubir ? (
                    <button
                      type="button"
                      onClick={() => setGestionSeriesOpen(true)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#DDD6C8] bg-[#FCFBF8] px-2.5 text-xs font-semibold text-[#0F4C5C] transition hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#7DD3DF]"
                    >
                      <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Gestionar series</span>
                    </button>
                  ) : null}
                </div>
                {series.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#D6CFC2] bg-[#FCFBF8] px-4 py-3 text-xs text-[#6E675C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#A39C90]">
                    No hay colecciones creadas todavía. Usá{" "}
                    <button
                      type="button"
                      onClick={() => setGestionSeriesOpen(true)}
                      className="font-semibold text-[#0F4C5C] underline dark:text-[#7DD3DF]"
                    >
                      Gestionar series
                    </button>{" "}
                    para agrupar materiales.
                  </div>
                ) : (
                <div
                  data-horizontal-scroll="true"
                  className="no-scrollbar flex gap-4 overflow-x-auto overscroll-x-contain border-b-[3px] border-[#D6CFC2] pb-4 shadow-[0_6px_10px_-6px_rgba(28,26,23,0.22)] [touch-action:pan-x_pan-y] snap-x dark:border-[#342F29] dark:shadow-[0_6px_12px_-6px_rgba(0,0,0,0.65)]"
                >
                  {series.map((s, idx) => {
                    const color =
                      CATEGORIAS_BIBLIOTECA_META[
                        idx % CATEGORIAS_BIBLIOTECA_META.length
                      ]!.spineColor;
                    const totalLecciones =
                      s.cantidadMateriales ?? s.totalMateriales ?? 0;
                    return (
                      <div
                        key={s.id}
                        className="relative w-[220px] shrink-0 snap-start pb-1.5 pr-2"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-y-1.5 left-2 right-0 rounded-xl border border-[#DDD6C8] bg-[#E8E2D6] dark:border-[#342F29] dark:bg-[#191714]"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute bottom-0.5 left-1 right-1 top-1 rounded-xl border border-[#DDD6C8] bg-[#EBE6DC] dark:border-[#342F29] dark:bg-[#1D1B17]"
                        />
                        <button
                          type="button"
                          onClick={() => setSerieFilter(s.id)}
                          className="relative flex min-h-[92px] w-full flex-col justify-between overflow-hidden rounded-xl border border-[#DDD6C8] bg-[#EFECE4] p-3.5 pl-5 text-left transition hover:-translate-y-0.5 hover:border-[#0F4C5C]/50 dark:border-[#342F29] dark:bg-[#23201C]"
                        >
                          <span
                            aria-hidden="true"
                            style={{ backgroundColor: color }}
                            className="absolute inset-y-0 left-0 w-[10px]"
                          />
                          <p className="line-clamp-2 text-[14.5px] font-semibold leading-snug text-[#1C1A17] dark:text-[#F4F1EA]">
                            {s.nombre ?? s.titulo}
                          </p>
                          <p className="mt-2 text-[12px] font-semibold tabular-nums text-[#6E675C] dark:text-[#A39C90]">
                            {totalLecciones}{" "}
                            {totalLecciones === 1 ? "lección" : "lecciones"}
                          </p>
                        </button>
                      </div>
                    );
                  })}
                </div>
                )}
              </section>
            ) : null}

            {/* Estantes horizontales por categoría */}
            {estantesPorCategoria.map(({ meta, libros }) => (
              <section key={meta.id} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.12em] text-[#5C564C] dark:text-[#A39C90]">
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: meta.spineColor }}
                      className="h-2.5 w-2.5 rounded-full"
                    />
                    {meta.shelfTitle}
                  </h2>
                  <span className="text-[11.5px] font-medium tabular-nums text-[#8A8275]">
                    {libros.length}
                  </span>
                </div>
                <div
                  data-horizontal-scroll="true"
                  className="no-scrollbar flex gap-3.5 overflow-x-auto overscroll-x-contain border-b-[3px] border-[#D6CFC2] pb-4 shadow-[0_6px_10px_-6px_rgba(28,26,23,0.22)] [touch-action:pan-x_pan-y] snap-x dark:border-[#342F29] dark:shadow-[0_6px_12px_-6px_rgba(0,0,0,0.65)]"
                >
                  {libros.map((item) => renderLibroCard(item))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          /* Vista Lista compacta */
          <div className="divide-y divide-[#E6E0D4] overflow-hidden rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
            {items.map((item) => {
              const meta =
                CAT_BIBLIOTECA_MAP.get(item.categoria ?? "") ??
                CATEGORIAS_BIBLIOTECA_META[4]!;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedItem(item)}
                  className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#F3EFE6] dark:hover:bg-[#26231F]"
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: meta.spineColor }}
                    className="h-10 w-1.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[15px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                        {item.titulo}
                      </p>
                      {item.soloLideres ? (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#8C6239]" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[12.5px] tabular-nums text-[#6E675C] dark:text-[#A39C90]">
                      {meta.label} · {formatFooterLabel(item)}
                      {item.esPublicoIglesia ? " · Público" : ""}
                      {item.serieTitulo ? ` · ${item.serieTitulo}` : ""}
                    </p>
                  </div>
                  <Eye className="h-4 w-4 shrink-0 text-[#8A8275]" />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sheet de Detalle y Gestión Cruzada */}
      <BottomSheet
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.titulo ?? "Detalle"}
        subtitle={
          selectedItem
            ? `${(CAT_BIBLIOTECA_MAP.get(selectedItem.categoria ?? "") ?? CATEGORIAS_BIBLIOTECA_META[4]!).label} · ${formatFooterLabel(selectedItem)}`
            : undefined
        }
      >
        {selectedItem ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  selectedItem.esPublicoIglesia
                    ? "bg-[#0F4C5C]/12 text-[#0F4C5C] dark:text-[#7DD3DF]"
                    : "bg-[#8C6239]/12 text-[#6F4B2A] dark:text-[#E1BA92]"
                }`}
              >
                <Globe className="h-3 w-3" />
                {selectedItem.esPublicoIglesia
                  ? "Biblioteca General"
                  : "Privado de ministerio"}
              </span>
              {selectedItem.soloLideres ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                  <Lock className="h-3 w-3" />
                  Solo Líderes
                </span>
              ) : null}
              {selectedItem.series && selectedItem.series.length > 0 ? (
                selectedItem.series.map((s) => (
                  <span
                    key={s.serieId}
                    className="rounded-full border border-[#DDD6C8] px-2.5 py-0.5 text-xs font-medium text-[#5C564C] dark:border-[#342F29] dark:text-[#B9B1A4]"
                  >
                    Serie: {s.titulo}
                    {s.ordenLeccion ? ` (#${s.ordenLeccion})` : ""}
                  </span>
                ))
              ) : selectedItem.serieTitulo ? (
                <span className="rounded-full border border-[#DDD6C8] px-2.5 py-0.5 text-xs font-medium text-[#5C564C] dark:border-[#342F29] dark:text-[#B9B1A4]">
                  Serie: {selectedItem.serieTitulo}
                </span>
              ) : null}
            </div>

            {selectedItem.autorNombre ? (
              <p className="text-sm text-[#6E675C] dark:text-[#A39C90]">
                Autor:{" "}
                <strong className="text-[#1C1A17] dark:text-[#F4F1EA]">
                  {selectedItem.autorNombre}
                </strong>
              </p>
            ) : null}

            {selectedItem.descripcion ? (
              <p className="text-sm leading-relaxed text-[#3A352E] dark:text-[#D5CEC2]">
                {selectedItem.descripcion}
              </p>
            ) : null}

            {selectedItem.etiquetas.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {selectedItem.etiquetas.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-[#EFECE4] px-2 py-0.5 text-xs font-medium text-[#5C564C] dark:bg-[#2A2621] dark:text-[#B9B1A4]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Acciones principales */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPreviewItem(selectedItem)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F4C5C] px-4 text-sm font-semibold text-white hover:bg-[#0B3A47]"
              >
                <Eye className="h-4 w-4" strokeWidth={1.75} />
                Vista previa
              </button>
              {selectedItem.urlDescarga || selectedItem.urlExterna ? (
                <a
                  href={selectedItem.urlDescarga ?? selectedItem.urlExterna ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-4 text-sm font-semibold text-[#1C1A17] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#F4F1EA]"
                >
                  <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                  Abrir
                </a>
              ) : null}
            </div>

            {/* Ministerios vinculados */}
            <div className="space-y-2 border-t border-[#E6E0D4] pt-3 dark:border-[#302B25]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6E675C]">
                Ministerios vinculados
              </p>
              {(selectedItem.ministerios ?? []).length === 0 ? (
                <p className="text-xs text-[#8A8275]">
                  Sin ministerios específicos asignados.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {(selectedItem.ministerios ?? []).map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DDD6C8] bg-[#EFECE4] px-2.5 py-1 text-xs font-semibold text-[#1C1A17] dark:border-[#342F29] dark:bg-[#2A2621] dark:text-[#F4F1EA]"
                    >
                      {m.nombre}
                      {esAdmin ||
                      ministeriosGestionables.some((gm) => gm.id === m.id) ? (
                        <button
                          type="button"
                          disabled={mutating}
                          onClick={() => void handleQuitarMinisterio(m.id)}
                          aria-label={`Quitar de ${m.nombre}`}
                          className="ml-0.5 text-[#8C6239] hover:text-rose-700"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      ) : null}
                    </span>
                  ))}
                </div>
              )}

              {ministeriosGestionables.length > 0 ? (
                <div className="flex items-center gap-2 pt-1">
                  <select
                    aria-label="Asignar a un ministerio"
                    value={assignMinisterioId}
                    onChange={(e) => setAssignMinisterioId(e.target.value)}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-sm text-[#1C1A17] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#F4F1EA]"
                  >
                    <option value="">Asignar a un ministerio...</option>
                    {ministeriosGestionables
                      .filter(
                        (gm) =>
                          !(selectedItem.ministerios ?? []).some(
                            (x) => x.id === gm.id
                          )
                      )
                      .map((gm) => (
                        <option key={gm.id} value={gm.id}>
                          {gm.nombre}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!assignMinisterioId || mutating}
                    onClick={() => void handleAsignarMinisterio()}
                    className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-[#0F4C5C] px-3.5 text-sm font-semibold text-[#0F4C5C] disabled:opacity-40 dark:text-[#7DD3DF]"
                  >
                    <Check className="h-4 w-4" />
                    Asignar
                  </button>
                </div>
              ) : null}
            </div>

            {/* Editar / Visibilidad / Eliminar */}
            {puedeGestionarItem(selectedItem) ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E6E0D4] pt-3 dark:border-[#302B25]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(selectedItem);
                      setFormOpen(true);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#0F4C5C]/40 bg-[#0F4C5C]/10 px-3.5 text-xs font-semibold text-[#0F4C5C] dark:border-[#7DD3DF]/40 dark:bg-[#0F4C5C]/25 dark:text-[#7DD3DF]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={mutating}
                    onClick={() =>
                      void handleToggleVisibilidad(!selectedItem.esPublicoIglesia)
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DDD6C8] px-3.5 text-xs font-semibold text-[#1C1A17] hover:bg-[#EFECE4] dark:border-[#342F29] dark:text-[#F4F1EA] dark:hover:bg-[#2A2621]"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    {selectedItem.esPublicoIglesia
                      ? "Hacer privado"
                      : "Publicar general"}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => void handleEliminar(selectedItem)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <MaterialFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        editingItem={editingItem}
        series={series}
        ministeriosGestionables={ministeriosGestionables}
        ministerioIdDefault={esMinisterio ? ministerioIdFijo : ""}
        onSerieCreated={(nueva) => {
          setSeries((prev) => [...prev, nueva]);
        }}
        onSaved={async (msg, updated) => {
          setToast(msg);
          if (updated && selectedItem?.id === updated.id) {
            setSelectedItem(updated);
          }
          await cargar();
        }}
      />

      <GestionSeriesModal
        open={gestionSeriesOpen}
        onClose={() => setGestionSeriesOpen(false)}
        series={series}
        ministeriosGestionables={ministeriosGestionables}
        ministerioIdDefault={esMinisterio ? ministerioIdFijo : ""}
        onChanged={async (msg) => {
          if (msg) setToast(msg);
          await cargar();
        }}
      />

      <DocumentPreviewModal
        material={previewItem}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
