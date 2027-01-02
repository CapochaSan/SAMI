"use client";

import {
  ArrowLeft,
  BookMarked,
  BookOpen,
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
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  Video,
  X
} from "lucide-react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  MaterialItemDto,
  RolSistema,
  SerieMaterialDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { useToggleEstadoLecturaMutation } from "../../shared/query/biblioteca-optimistic";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useAuth } from "../auth/AuthContext";
import { DocumentPreviewModal } from "./DocumentPreviewModal";
import { EstanteLomosMobile } from "./EstanteLomosMobile";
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
  contexto?: "general" | "ministerio" | "celula";
  ministerioIdFijo?: string;
  ministerioNombreFijo?: string;
  celulaIdFija?: string;
  celulaNombreFija?: string;
  celulaMinisterioId?: string | null;
  puedeGestionarCelula?: boolean;
  soloLecturaMiembro?: boolean;
}

export function BibliotecaExplorerView({
  contexto = "general",
  ministerioIdFijo,
  ministerioNombreFijo,
  celulaIdFija,
  celulaNombreFija,
  celulaMinisterioId,
  puedeGestionarCelula = false,
  soloLecturaMiembro = false
}: BibliotecaExplorerViewProps) {
  const { usuario } = useAuth();
  const esMinisterio = contexto === "ministerio" && Boolean(ministerioIdFijo);
  const esCelula = contexto === "celula" && Boolean(celulaIdFija);
  const esSoloLecturaMiembro =
    soloLecturaMiembro || usuario?.rol === RolSistema.MIEMBRO;
  const esAdmin = esSoloLecturaMiembro
    ? false
    : usuario?.rol === RolSistema.ADMIN_PASTOR ||
      usuario?.rol === RolSistema.PASTOR_ANCIANO ||
      usuario?.esSuperAdmin === true;
  const puedeSubir = esSoloLecturaMiembro
    ? false
    : esCelula
      ? esAdmin || puedeGestionarCelula || usuario?.rol === RolSistema.LIDER_MINISTERIO
      : esAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"estantes" | "lista">("estantes");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("sami_biblioteca_view_mode");
      if (saved === "lista" || saved === "estantes") {
        setViewMode(saved);
      }
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, []);

  const cambiarViewMode = useCallback((mode: "estantes" | "lista") => {
    setViewMode(mode);
    try {
      window.localStorage.setItem("sami_biblioteca_view_mode", mode);
    } catch {
      // Ignorar errores de almacenamiento
    }
  }, []);
  const [alcance, setAlcance] = useState<AlcanceFiltro>("TODO");
  const [soloGuardados, setSoloGuardados] = useState(false);
  const [categoriaFilter, setCategoriaFilter] = useState<string>("");
  const [ministerioFilter, setMinisterioFilter] = useState<string>("");
  const [serieFilter, setSerieFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const searchDebounced = useDebounce(search, 250);
  const [mobileAddSheetOpen, setMobileAddSheetOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Curación desde catálogo (solo en contexto="celula")
  const [catalogoOpen, setCatalogoOpen] = useState(false);
  const [catalogoItems, setCatalogoItems] = useState<MaterialItemDto[]>([]);
  const [catalogoLoading, setCatalogoLoading] = useState(false);
  const [catalogoSearch, setCatalogoSearch] = useState("");
  const [catalogoSelected, setCatalogoSelected] = useState<Set<string>>(() => new Set());
  const [vinculandoCatalogo, setVinculandoCatalogo] = useState(false);

  // Detail & modals
  const [selectedItem, setSelectedItem] = useState<MaterialItemDto | null>(null);
  const [previewItem, setPreviewItem] = useState<MaterialItemDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [gestionSeriesOpen, setGestionSeriesOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MaterialItemDto | null>(null);
  const [assignMinisterioId, setAssignMinisterioId] = useState("");
  const [mutating, setMutating] = useState(false);

  const bibliotecaParams = useMemo(
    () => ({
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
    }),
    [alcance, categoriaFilter, esMinisterio, ministerioFilter, ministerioIdFijo, searchDebounced, serieFilter]
  );

  const celulaParams = useMemo(
    () => ({
      categoria: categoriaFilter || undefined,
      serieId: serieFilter || undefined,
      q: searchDebounced.trim() || undefined
    }),
    [categoriaFilter, searchDebounced, serieFilter]
  );

  const bibliotecaQuery = useQuery({
    queryKey:
      esCelula && celulaIdFija
        ? samiQueryKeys.celulaMateriales(celulaIdFija, celulaParams)
        : samiQueryKeys.biblioteca(bibliotecaParams),
    queryFn: async () => {
      if (esCelula && celulaIdFija) {
        const res = await samiWebApi.listarMaterialesCelula(
          celulaIdFija,
          celulaParams
        );
        return {
          items: res.items,
          series: res.series,
          ministeriosVisibles: [] as Array<{ id: string; nombre: string }>,
          ministeriosGestionables: [] as Array<{ id: string; nombre: string }>
        };
      }
      const res = await samiWebApi.listarBiblioteca(bibliotecaParams);
      return {
        items: res.items,
        series: res.series,
        ministeriosVisibles: res.ministeriosVisibles,
        ministeriosGestionables: res.ministeriosGestionables
      };
    },
    placeholderData: keepPreviousData
  });

  const items: MaterialItemDto[] = useMemo(
    () => bibliotecaQuery.data?.items ?? [],
    [bibliotecaQuery.data]
  );
  const series: SerieMaterialDto[] = useMemo(
    () => bibliotecaQuery.data?.series ?? [],
    [bibliotecaQuery.data]
  );
  const ministeriosVisibles = useMemo(
    () =>
      esSoloLecturaMiembro
        ? []
        : bibliotecaQuery.data?.ministeriosVisibles ?? [],
    [bibliotecaQuery.data, esSoloLecturaMiembro]
  );
  const ministeriosGestionables = useMemo(
    () =>
      esSoloLecturaMiembro
        ? []
        : bibliotecaQuery.data?.ministeriosGestionables ?? [],
    [bibliotecaQuery.data, esSoloLecturaMiembro]
  );
  const loading = bibliotecaQuery.isLoading;
  const error = bibliotecaQuery.error
    ? bibliotecaQuery.error instanceof ApiClientError
      ? bibliotecaQuery.error.message
      : "No pudimos cargar la biblioteca."
    : null;

  const cargar = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: samiQueryKeys.materialesRoot()
    });
  }, [queryClient]);

  const toggleEstadoMutation = useToggleEstadoLecturaMutation({
    onError: (mensaje) => {
      setToast(mensaje);
    },
    onSuccess: (res) => {
      setSelectedItem((curr) =>
        curr && curr.id === res.materialId
          ? { ...curr, estadoUsuario: res.estadoUsuario }
          : curr
      );
    }
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const itemsVisibles = useMemo(() => {
    if (!soloGuardados) return items;
    return items.filter(
      (i) => i.estadoUsuario?.esFavorito || i.estadoUsuario?.enLectura
    );
  }, [items, soloGuardados]);

  const estantesPorCategoria = useMemo(() => {
    const map = new Map<string, MaterialItemDto[]>();
    for (const item of itemsVisibles) {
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
  }, [itemsVisibles]);

  const handleToggleEstadoLectura = (
    item: MaterialItemDto,
    field: "esFavorito" | "enLectura"
  ) => {
    const prev = item.estadoUsuario ?? { esFavorito: false, enLectura: false };
    const next = {
      ...prev,
      [field]: !prev[field]
    };
    setSelectedItem((curr) =>
      curr && curr.id === item.id ? { ...curr, estadoUsuario: next } : curr
    );
    toggleEstadoMutation.mutate(
      {
        material: item,
        field,
        ministerioId: esMinisterio
          ? ministerioIdFijo
          : esCelula
            ? celulaMinisterioId ?? null
            : item.ministerioId ?? null
      },
      {
        onError: () => {
          setSelectedItem((curr) =>
            curr && curr.id === item.id ? { ...curr, estadoUsuario: prev } : curr
          );
        }
      }
    );
  };

  const abrirCatalogoCelula = async () => {
    setCatalogoOpen(true);
    setCatalogoSearch("");
    setCatalogoSelected(new Set());
    setCatalogoLoading(true);
    try {
      const res = await samiWebApi.listarBiblioteca();
      setCatalogoItems(res.items);
    } catch {
      setToast("No pudimos cargar el catálogo de la Biblioteca.");
    } finally {
      setCatalogoLoading(false);
    }
  };

  const confirmarVincularCatalogo = async () => {
    if (!celulaIdFija || catalogoSelected.size === 0) return;
    setVinculandoCatalogo(true);
    try {
      const res = await samiWebApi.vincularMaterialesCelula(celulaIdFija, {
        materialIds: Array.from(catalogoSelected)
      });
      setToast(res.mensaje);
      setCatalogoOpen(false);
      await cargar();
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudieron vincular los materiales."
      );
    } finally {
      setVinculandoCatalogo(false);
    }
  };

  const handleQuitarDeCelula = async (item: MaterialItemDto) => {
    if (!celulaIdFija) return;
    setMutating(true);
    try {
      const res = await samiWebApi.desvincularMaterialCelula(
        celulaIdFija,
        item.id
      );
      setToast(res.mensaje);
      setSelectedItem(null);
      await cargar();
    } catch (err) {
      setToast(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo quitar el material de la célula."
      );
    } finally {
      setMutating(false);
    }
  };

  const puedeGestionarItem = useCallback(
    (item: MaterialItemDto): boolean => {
      if (esSoloLecturaMiembro) return false;
      if (esAdmin) return true;
      if (usuario?.rol !== RolSistema.LIDER_MINISTERIO) return false;
      if (item.creadoPorId === usuario.id) return true;
      const gestIds = new Set(ministeriosGestionables.map((m) => m.id));
      return (item.ministerios ?? []).some((m) => gestIds.has(m.id));
    },
    [esAdmin, esSoloLecturaMiembro, usuario, ministeriosGestionables]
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

          <div className="flex items-center justify-between gap-1 border-t border-[#ECE6DA] pt-2 text-[11px] font-medium tabular-nums text-[#6E675C] dark:border-[#302B25] dark:text-[#A39C90]">
            <div className="flex min-w-0 items-center gap-1.5">
              <FormatIcon formato={item.formato} />
              <span className="truncate">{formatFooterLabel(item)}</span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <span
                role="button"
                tabIndex={0}
                aria-label={
                  item.estadoUsuario?.enLectura
                    ? "Quitar de En lectura"
                    : "Marcar En lectura"
                }
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleEstadoLectura(item, "enLectura");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleToggleEstadoLectura(item, "enLectura");
                  }
                }}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition ${
                  item.estadoUsuario?.enLectura
                    ? "bg-[#0F4C5C]/15 text-[#0F4C5C] dark:bg-[#0F4C5C]/35 dark:text-[#7DD3DF]"
                    : "text-[#A09789] hover:text-[#0F4C5C]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" strokeWidth={1.75} />
              </span>
              <span
                role="button"
                tabIndex={0}
                aria-label={
                  item.estadoUsuario?.esFavorito
                    ? "Quitar de favoritos"
                    : "Marcar como favorito"
                }
                onClick={(e) => {
                  e.stopPropagation();
                  void handleToggleEstadoLectura(item, "esFavorito");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    void handleToggleEstadoLectura(item, "esFavorito");
                  }
                }}
                className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition ${
                  item.estadoUsuario?.esFavorito
                    ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                    : "text-[#A09789] hover:text-amber-600"
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${item.estadoUsuario?.esFavorito ? "fill-current" : ""}`}
                  strokeWidth={1.75}
                />
              </span>
            </div>
          </div>
        </div>
      </button>
    );
  };

  const hayFiltrosActivos = Boolean(
    (!esMinisterio && !esCelula && alcance !== "TODO") ||
      soloGuardados ||
      categoriaFilter ||
      (!esMinisterio && !esCelula && ministerioFilter) ||
      serieFilter ||
      search.trim()
  );

  const cantidadFiltrosSheet =
    (!esMinisterio && !esCelula && alcance !== "TODO" ? 1 : 0) +
    (soloGuardados ? 1 : 0) +
    (categoriaFilter ? 1 : 0) +
    (!esMinisterio && !esCelula && ministerioFilter ? 1 : 0);

  const wrapperClass = esMinisterio || esCelula
    ? "space-y-4 rounded-2xl bg-[#F7F6F2] p-3.5 sm:p-5 dark:bg-[#161513] [touch-action:pan-y]"
    : "-mx-3.5 -mt-3 min-h-[calc(100dvh-64px)] bg-[#F7F6F2] px-3.5 py-4 dark:bg-[#161513] md:-mx-6 md:-my-6 md:px-6 md:py-6 [touch-action:pan-y]";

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
        {/* Cabecera: 1 fila limpia en mobile (sin desbordes en 390px) */}
        <header className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Library
                className="h-5 w-5 shrink-0 text-[#0F4C5C] dark:text-[#7DD3DF]"
                strokeWidth={1.75}
              />
              {esCelula ? (
                <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-[#1C1A17] md:text-[19px] dark:text-[#F4F1EA]">
                  Biblioteca · {celulaNombreFija ?? "célula"}
                </h2>
              ) : esMinisterio ? (
                <h2 className="min-w-0 truncate text-[17px] font-semibold tracking-tight text-[#1C1A17] md:text-[19px] dark:text-[#F4F1EA]">
                  Materiales · {ministerioNombreFijo ?? "ministerio"}
                </h2>
              ) : (
                <h1 className="min-w-0 truncate text-[20px] font-semibold tracking-tight text-[#1C1A17] md:text-[22px] dark:text-[#F4F1EA]">
                  Biblioteca
                </h1>
              )}
              <span className="shrink-0 rounded-full border border-[#DDD6C8] bg-[#EFECE4] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#5C564C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#B9B1A4]">
                {itemsVisibles.length}
              </span>
            </div>

            {/* Acciones Mobile (< md) */}
            {puedeSubir ? (
              <div className="shrink-0 md:hidden">
                {esCelula ? (
                  <button
                    type="button"
                    onClick={() => setMobileAddSheetOpen(true)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 text-[13.5px] font-semibold text-white transition hover:bg-[#0B3A47]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} />
                    <span>Agregar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setFormOpen(true);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 text-[13.5px] font-semibold text-white transition hover:bg-[#0B3A47]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} />
                    <span>Subir</span>
                  </button>
                )}
              </div>
            ) : null}

            {/* Acciones Desktop (>= md) */}
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <div className="inline-flex rounded-xl border border-[#DDD6C8] bg-[#EFECE4] p-1 dark:border-[#342F29] dark:bg-[#1F1D1A]">
                <button
                  type="button"
                  onClick={() => cambiarViewMode("estantes")}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition ${
                    viewMode === "estantes"
                      ? "bg-[#FCFBF8] text-[#1C1A17] dark:bg-[#2C2823] dark:text-[#F4F1EA]"
                      : "text-[#6E675C] dark:text-[#A39C90]"
                  }`}
                >
                  <Library className="h-4 w-4" strokeWidth={1.75} />
                  Estantes
                </button>
                <button
                  type="button"
                  onClick={() => cambiarViewMode("lista")}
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

              {esCelula && puedeSubir ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void abrirCatalogoCelula()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0F4C5C]/40 bg-[#FCFBF8] px-3.5 text-[13px] font-semibold text-[#0F4C5C] transition hover:bg-[#0F4C5C]/5 dark:border-[#7DD3DF]/40 dark:bg-[#1F1D1A] dark:text-[#7DD3DF]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>Desde catálogo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setFormOpen(true);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-3.5 text-[13px] font-semibold text-white transition hover:bg-[#0B3A47]"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>Subir propio</span>
                  </button>
                </div>
              ) : puedeSubir ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 text-[14px] font-semibold text-white transition hover:bg-[#0B3A47]"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  <span>Subir material</span>
                </button>
              ) : null}
            </div>
          </div>

          <p className="text-[12.5px] text-[#6E675C] md:text-[13px] dark:text-[#A39C90]">
            {esCelula
              ? "Estante curado exclusivamente para esta célula"
              : esMinisterio
                ? "Recursos propios y materiales de Biblioteca General vinculados a este ministerio"
                : "Materiales públicos de la iglesia y recursos de tus ministerios"}
          </p>
        </header>

        {/* Fila 2: Buscador + botón Filtros (mobile) / filtros inline (desktop) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E675C]"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por título, autor o serie..."
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] pl-10 pr-4 text-[16px] text-[#1C1A17] placeholder:text-[#8A8275] focus:border-[#0F4C5C] focus:outline-none md:text-[14px] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
              />
            </div>

            <div className="inline-flex h-11 shrink-0 items-center rounded-xl border border-[#DDD6C8] bg-[#EFECE4] p-0.5 md:hidden dark:border-[#342F29] dark:bg-[#1F1D1A]">
              <button
                type="button"
                aria-label="Vista Estantes"
                aria-pressed={viewMode === "estantes"}
                onClick={() => cambiarViewMode("estantes")}
                className={`inline-flex h-full items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold transition ${
                  viewMode === "estantes"
                    ? "bg-[#FCFBF8] text-[#0F4C5C] shadow-sm dark:bg-[#2C2823] dark:text-[#7DD3DF]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <Library className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="hidden min-[380px]:inline">Estantes</span>
              </button>
              <button
                type="button"
                aria-label="Vista Lista"
                aria-pressed={viewMode === "lista"}
                onClick={() => cambiarViewMode("lista")}
                className={`inline-flex h-full items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold transition ${
                  viewMode === "lista"
                    ? "bg-[#FCFBF8] text-[#0F4C5C] shadow-sm dark:bg-[#2C2823] dark:text-[#7DD3DF]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <List className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="hidden min-[380px]:inline">Lista</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[13.5px] font-semibold text-[#1C1A17] md:hidden dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#0F4C5C] dark:text-[#7DD3DF]" strokeWidth={1.75} />
              <span>Filtros</span>
              {cantidadFiltrosSheet > 0 ? (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0F4C5C] px-1 text-[11px] font-bold tabular-nums text-white">
                  {cantidadFiltrosSheet}
                </span>
              ) : null}
            </button>
          </div>

          <div
            data-horizontal-scroll="true"
            className="no-scrollbar hidden items-center gap-2 overflow-x-auto pb-0.5 [touch-action:pan-x_pan-y] md:flex"
          >
            {!esMinisterio && !esCelula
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

            <button
              type="button"
              onClick={() => setSoloGuardados((v) => !v)}
              className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold transition ${
                soloGuardados
                  ? "border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-200"
                  : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${soloGuardados ? "fill-current" : ""}`} />
              <span>Favoritos / En lectura</span>
            </button>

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

            {!esMinisterio && !esCelula && ministeriosVisibles.length > 0 ? (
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
                  setSoloGuardados(false);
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
        ) : itemsVisibles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D6CFC2] bg-[#FCFBF8] px-6 py-12 text-center dark:border-[#342F29] dark:bg-[#1F1D1A]">
            <BookMarked
              className="mx-auto h-9 w-9 text-[#8A8275]"
              strokeWidth={1.5}
            />
            <p className="mt-3 text-[16px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
              {esCelula && !hayFiltrosActivos
                ? "Esta célula todavía no curó materiales en su biblioteca"
                : "No hay materiales que coincidan con tu búsqueda"}
            </p>
            <p className="mt-1 text-[13px] text-[#6E675C] dark:text-[#A39C90]">
              {esCelula && !hayFiltrosActivos
                ? "Elegí guías o estudios del catálogo general o subí un recurso propio para el grupo."
                : puedeSubir
                  ? "Subí una nueva guía, estudio o recurso para tu ministerio o para toda la iglesia."
                  : "Probá limpiando los filtros activos."}
            </p>
            {esCelula && puedeSubir && !hayFiltrosActivos ? (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void abrirCatalogoCelula()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#0F4C5C]/40 bg-white px-4 text-sm font-semibold text-[#0F4C5C] dark:bg-[#23201C] dark:text-[#7DD3DF]"
                >
                  <Plus className="h-4 w-4" />
                  Elegir del catálogo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setFormOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F4C5C] px-4 text-sm font-semibold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Subir material propio
                </button>
              </div>
            ) : null}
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
                <EstanteLomosMobile
                  libros={libros}
                  onSelect={(item) => setSelectedItem(item)}
                  ariaLabel={meta.shelfTitle}
                />
                <div
                  data-horizontal-scroll="true"
                  className="no-scrollbar hidden gap-3.5 overflow-x-auto overscroll-x-contain border-b-[3px] border-[#D6CFC2] pb-4 shadow-[0_6px_10px_-6px_rgba(28,26,23,0.22)] [touch-action:pan-x_pan-y] snap-x md:flex dark:border-[#342F29] dark:shadow-[0_6px_12px_-6px_rgba(0,0,0,0.65)]"
                >
                  {libros.map((item) => renderLibroCard(item))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          /* Vista Lista compacta (1-2 líneas, título completo + Favorito / En lectura) */
          <div className="divide-y divide-[#E6E0D4] overflow-hidden rounded-2xl border border-[#DDD6C8] bg-[#FCFBF8] dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
            {itemsVisibles.map((item) => {
              const meta =
                CAT_BIBLIOTECA_MAP.get(item.categoria ?? "") ??
                CATEGORIAS_BIBLIOTECA_META[4]!;
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedItem(item);
                    }
                  }}
                  className="flex min-h-[56px] w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition hover:bg-[#F3EFE6] sm:px-4 dark:hover:bg-[#26231F]"
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: meta.spineColor }}
                    className="h-9 w-1.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-1.5">
                      <p className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#1C1A17] sm:text-[15px] dark:text-[#F4F1EA]">
                        {item.titulo}
                      </p>
                      {item.soloLideres ? (
                        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8C6239]" />
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] tabular-nums text-[#6E675C] dark:text-[#A39C90]">
                      {meta.label} · {formatFooterLabel(item)}
                      {item.esPublicoIglesia ? " · Público" : ""}
                      {item.serieTitulo ? ` · ${item.serieTitulo}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={
                        item.estadoUsuario?.enLectura
                          ? "Quitar de En lectura"
                          : "Marcar En lectura"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleEstadoLectura(item, "enLectura");
                      }}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                        item.estadoUsuario?.enLectura
                          ? "bg-[#0F4C5C]/15 text-[#0F4C5C] dark:bg-[#0F4C5C]/35 dark:text-[#7DD3DF]"
                          : "text-[#8A8275] hover:text-[#0F4C5C]"
                      }`}
                    >
                      <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      aria-label={
                        item.estadoUsuario?.esFavorito
                          ? "Quitar de favoritos"
                          : "Marcar como favorito"
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleToggleEstadoLectura(item, "esFavorito");
                      }}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition ${
                        item.estadoUsuario?.esFavorito
                          ? "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                          : "text-[#8A8275] hover:text-amber-600"
                      }`}
                    >
                      <Star
                        className={`h-4 w-4 ${item.estadoUsuario?.esFavorito ? "fill-current" : ""}`}
                        strokeWidth={1.75}
                      />
                    </button>
                  </div>
                </div>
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

            {/* Acciones de lectura personal */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  void handleToggleEstadoLectura(selectedItem, "enLectura")
                }
                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                  selectedItem.estadoUsuario?.enLectura
                    ? "border-[#0F4C5C] bg-[#0F4C5C]/10 text-[#0F4C5C] dark:text-[#7DD3DF]"
                    : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#C5BEB2]"
                }`}
              >
                <BookOpen className="h-4 w-4" />
                {selectedItem.estadoUsuario?.enLectura
                  ? "En lectura"
                  : "Marcar en lectura"}
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleToggleEstadoLectura(selectedItem, "esFavorito")
                }
                className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                  selectedItem.estadoUsuario?.esFavorito
                    ? "border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/40 dark:text-amber-300"
                    : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#C5BEB2]"
                }`}
              >
                <Star
                  className={`h-4 w-4 ${selectedItem.estadoUsuario?.esFavorito ? "fill-current" : ""}`}
                />
                {selectedItem.estadoUsuario?.esFavorito
                  ? "Favorito"
                  : "Agregar a favoritos"}
              </button>
            </div>

            {esCelula && puedeSubir ? (
              <div className="border-t border-[#E6E0D4] pt-3 dark:border-[#302B25]">
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => void handleQuitarDeCelula(selectedItem)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50/70 px-3 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <X className="h-3.5 w-3.5" />
                  Quitar de esta célula (se conserva en Biblioteca General)
                </button>
              </div>
            ) : null}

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
        ministerioIdDefault={
          esMinisterio
            ? ministerioIdFijo
            : esCelula
              ? celulaMinisterioId ?? ""
              : ""
        }
        onSerieCreated={(nueva) => {
          const activeKey =
            esCelula && celulaIdFija
              ? samiQueryKeys.celulaMateriales(celulaIdFija, celulaParams)
              : samiQueryKeys.biblioteca(bibliotecaParams);
          queryClient.setQueryData(
            activeKey,
            (
              prev:
                | {
                    items: MaterialItemDto[];
                    series: SerieMaterialDto[];
                    ministeriosVisibles: Array<{ id: string; nombre: string }>;
                    ministeriosGestionables: Array<{ id: string; nombre: string }>;
                  }
                | undefined
            ) =>
              prev
                ? { ...prev, series: [...prev.series, nueva] }
                : prev
          );
          void queryClient.invalidateQueries({
            queryKey: samiQueryKeys.materialesRoot()
          });
        }}
        onSaved={async (msg, updated) => {
          setToast(msg);
          if (esCelula && celulaIdFija && updated && !editingItem) {
            try {
              await samiWebApi.vincularMaterialesCelula(celulaIdFija, {
                materialId: updated.id
              });
            } catch {
              // Ignorar si ya estaba vinculado
            }
          }
          if (updated && selectedItem?.id === updated.id) {
            setSelectedItem(updated);
          }
          await cargar();
        }}
      />

      {/* Modal curación desde catálogo para Célula */}
      <BottomSheet
        open={catalogoOpen}
        onClose={() => setCatalogoOpen(false)}
        title="Elegir del catálogo"
        subtitle={
          celulaNombreFija
            ? `Agregá materiales existentes a ${celulaNombreFija} sin duplicar archivos`
            : "Seleccioná materiales para el estante de esta célula"
        }
        stickyLayout
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-xs font-semibold tabular-nums text-[#6E675C]">
              {catalogoSelected.size} seleccionados
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCatalogoOpen(false)}
                className="min-h-[42px] rounded-xl border border-[#DDD6C8] px-4 text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={vinculandoCatalogo || catalogoSelected.size === 0}
                onClick={() => void confirmarVincularCatalogo()}
                className="min-h-[42px] rounded-xl bg-[#0F4C5C] px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {vinculandoCatalogo
                  ? "Agregando..."
                  : `Agregar (${catalogoSelected.size})`}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E675C]" />
            <input
              type="search"
              value={catalogoSearch}
              onChange={(e) => setCatalogoSearch(e.target.value)}
              placeholder="Buscar guía, estudio o serie..."
              className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] pl-9 pr-3 text-[16px] md:text-sm dark:border-[#342F29] dark:bg-[#1F1D1A]"
            />
          </div>
          {catalogoLoading ? (
            <p className="py-6 text-center text-sm text-[#6E675C]">
              Cargando catálogo...
            </p>
          ) : (
            <div className="max-h-80 divide-y divide-[#E6E0D4] overflow-y-auto rounded-xl border border-[#DDD6C8] bg-white dark:divide-[#302B25] dark:border-[#342F29] dark:bg-[#1F1D1A]">
              {catalogoItems
                .filter((it) => {
                  const q = catalogoSearch
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .toLowerCase()
                    .trim();
                  if (!q) return true;
                  return `${it.titulo} ${it.autorNombre ?? ""} ${it.serieTitulo ?? ""}`
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .toLowerCase()
                    .includes(q);
                })
                .map((it) => {
                  const yaEnCelula = items.some((x) => x.id === it.id);
                  const checked = catalogoSelected.has(it.id);
                  return (
                    <label
                      key={it.id}
                      className={`flex min-h-[52px] items-center gap-3 px-3 py-2 ${
                        yaEnCelula
                          ? "opacity-60"
                          : "cursor-pointer hover:bg-[#F5F1E8] dark:hover:bg-[#2A2621]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={yaEnCelula}
                        checked={yaEnCelula || checked}
                        onChange={() =>
                          setCatalogoSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(it.id)) next.delete(it.id);
                            else next.add(it.id);
                            return next;
                          })
                        }
                        className="h-4 w-4 rounded accent-[#0F4C5C]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                          {it.titulo}
                        </p>
                        <p className="truncate text-xs text-[#6E675C]">
                          {it.serieTitulo || it.autorNombre || formatFooterLabel(it)}
                        </p>
                      </div>
                      {yaEnCelula ? (
                        <span className="shrink-0 rounded-full bg-[#EFECE4] px-2 py-0.5 text-[10px] font-semibold text-[#5C564C]">
                          En célula
                        </span>
                      ) : null}
                    </label>
                  );
                })}
            </div>
          )}
        </div>
      </BottomSheet>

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

      {/* Mobile: BottomSheet de acciones "+ Agregar" en Célula */}
      <BottomSheet
        open={mobileAddSheetOpen}
        onClose={() => setMobileAddSheetOpen(false)}
        title="Agregar material"
        subtitle={
          celulaNombreFija ? `Estante de ${celulaNombreFija}` : undefined
        }
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              setMobileAddSheetOpen(false);
              void abrirCatalogoCelula();
            }}
            className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-4 py-3 text-left transition active:bg-[#F2EFE9] dark:border-[#342F29] dark:bg-[#1F1D1A]"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F4C5C]/10 text-[#0F4C5C] dark:text-[#7DD3DF]">
              <Library className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                Elegir del catálogo
              </p>
              <p className="text-xs text-[#6E675C] dark:text-[#A39C90]">
                Vinculá estudios existentes de la Biblioteca General
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileAddSheetOpen(false);
              setEditingItem(null);
              setFormOpen(true);
            }}
            className="flex min-h-[56px] w-full items-center gap-3 rounded-xl border border-[#0F4C5C]/30 bg-[#0F4C5C]/5 px-4 py-3 text-left transition active:bg-[#0F4C5C]/10 dark:border-[#7DD3DF]/30 dark:bg-[#0F4C5C]/20"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F4C5C] text-white">
              <Upload className="h-5 w-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
                Subir material propio
              </p>
              <p className="text-xs text-[#6E675C] dark:text-[#A39C90]">
                Cargá un PDF, documento, audio o enlace nuevo
              </p>
            </div>
          </button>
        </div>
      </BottomSheet>

      {/* Mobile: BottomSheet de Filtros */}
      <BottomSheet
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        title="Filtros y vista"
        subtitle={`${itemsVisibles.length} ${itemsVisibles.length === 1 ? "material" : "materiales"}`}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
              Modo de vista
            </p>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#DDD6C8] bg-[#EFECE4] p-1 dark:border-[#342F29] dark:bg-[#1F1D1A]">
              <button
                type="button"
                onClick={() => setViewMode("estantes")}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-[14px] font-semibold transition ${
                  viewMode === "estantes"
                    ? "bg-[#FCFBF8] text-[#1C1A17] dark:bg-[#2C2823] dark:text-[#F4F1EA]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />
                <span>Estantes</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("lista")}
                className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg text-[14px] font-semibold transition ${
                  viewMode === "lista"
                    ? "bg-[#FCFBF8] text-[#1C1A17] dark:bg-[#2C2823] dark:text-[#F4F1EA]"
                    : "text-[#6E675C] dark:text-[#A39C90]"
                }`}
              >
                <List className="h-4 w-4" strokeWidth={1.75} />
                <span>Lista</span>
              </button>
            </div>
          </div>

          {!esMinisterio && !esCelula ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
                Alcance
              </p>
              <div className="flex flex-wrap gap-2">
                {(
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
                    className={`min-h-[40px] rounded-full border px-3.5 text-[13.5px] font-semibold transition ${
                      alcance === chip.id
                        ? "border-[#0F4C5C] bg-[#0F4C5C] text-white"
                        : "border-[#DDD6C8] bg-[#FCFBF8] text-[#4E4940] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3.5 py-2.5 dark:border-[#342F29] dark:bg-[#1F1D1A]">
            <span className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-[#1C1A17] dark:text-[#F4F1EA]">
              <Star
                className={`h-4 w-4 ${soloGuardados ? "fill-amber-500 text-amber-500" : "text-[#6E675C]"}`}
                strokeWidth={1.75}
              />
              Solo Favoritos / En lectura
            </span>
            <input
              type="checkbox"
              checked={soloGuardados}
              onChange={(e) => setSoloGuardados(e.target.checked)}
              className="h-5 w-5 rounded accent-[#0F4C5C]"
            />
          </label>

          <div className="space-y-1.5">
            <label
              htmlFor="bib-mobile-categoria"
              className="block text-xs font-semibold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]"
            >
              Categoría
            </label>
            <select
              id="bib-mobile-categoria"
              value={categoriaFilter}
              onChange={(e) => setCategoriaFilter(e.target.value)}
              className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] font-medium text-[#1C1A17] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
            >
              <option value="">Todas las categorías</option>
              {CATEGORIAS_BIBLIOTECA_META.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          {!esMinisterio && !esCelula && ministeriosVisibles.length > 0 ? (
            <div className="space-y-1.5">
              <label
                htmlFor="bib-mobile-ministerio"
                className="block text-xs font-semibold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]"
              >
                Ministerio
              </label>
              <select
                id="bib-mobile-ministerio"
                value={ministerioFilter}
                onChange={(e) => setMinisterioFilter(e.target.value)}
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] font-medium text-[#1C1A17] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#F4F1EA]"
              >
                <option value="">Todos los ministerios</option>
                {ministeriosVisibles.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 border-t border-[#E6E0D4] pt-3 dark:border-[#302B25]">
            <button
              type="button"
              onClick={() => {
                setAlcance("TODO");
                setSoloGuardados(false);
                setCategoriaFilter("");
                setMinisterioFilter("");
                setSerieFilter("");
              }}
              className="min-h-[44px] rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] text-[14px] font-semibold text-[#5C564C] dark:border-[#342F29] dark:bg-[#1F1D1A] dark:text-[#C5BEB2]"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="min-h-[44px] rounded-xl bg-[#0F4C5C] text-[14px] font-semibold text-white"
            >
              Aplicar
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
