"use client";

import {
  Archive,
  ArchiveRestore,
  BookOpen,
  CalendarDays,
  Download,
  ExternalLink,
  Eye,
  FileAudio,
  FileImage,
  FileText,
  FolderOpen,
  Layers,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AlcanceMaterialDto,
  EstadoPublicacionMaterialDto,
  FormatoMaterialDto,
  MaterialItemDto,
  MinisterioWebItemDto,
  SerieMaterialDto,
  TipoMaterialDto,
  VisibilidadMaterialDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { ActionBottomSheet } from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { MaterialPreviewModal } from "./MaterialPreviewModal";
import {
  EventoDisponibleMaterial,
  MiniCalendarioEventosPicker
} from "./MiniCalendarioEventosPicker";

const ETIQUETA_TIPO_MATERIAL: Record<TipoMaterialDto, string> = {
  GUIA_CELULA: "Guía de Célula",
  DISCIPULADO: "Discipulado",
  ESTUDIO_BIBLICO: "Estudio Bíblico",
  ESCUELA_BIBLICA: "Escuela Bíblica",
  VIDEO_ENLACE: "Video / Enlace",
  RECURSO_AUDIO: "Audio",
  OTRO: "Otro"
};

const ETIQUETA_VISIBILIDAD: Record<VisibilidadMaterialDto, string> = {
  PUBLICO_IGLESIA: "Público Iglesia",
  SOLO_LIDERES_CELULA: "Solo Líderes",
  SOLO_PASTORES: "Solo Pastores"
};

function iconoFormato(formato: FormatoMaterialDto) {
  switch (formato) {
    case "PDF":
    case "DOCX":
      return FileText;
    case "IMAGEN":
      return FileImage;
    case "AUDIO":
      return FileAudio;
    case "ENLACE_EXTERNO":
      return Link2;
    default:
      return FileText;
  }
}

function formatearEtiquetaSerie(titulo: string): string {
  const limpio = titulo.trim().replace(/^serie\s*:\s*/i, "");
  return `Serie: ${limpio}`;
}

function formatearTamano(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface BibliotecaMaterialesTabProps {
  contexto?: "celulas" | "ministerio" | "clase";
  ministerioIdFijo?: string;
  claseIdFija?: string;
  subgruposMinisterio?: Array<{ id: string; nombre: string }>;
  celulasDisponibles?: Array<{ id: string; nombre: string }>;
}

export function BibliotecaMaterialesTab({
  contexto = "celulas",
  ministerioIdFijo,
  claseIdFija,
  subgruposMinisterio = [],
  celulasDisponibles = []
}: BibliotecaMaterialesTabProps) {
  const [subTab, setSubTab] = useState<"materiales" | "series">("materiales");

  const [materiales, setMateriales] = useState<MaterialItemDto[]>([]);
  const [series, setSeries] = useState<SerieMaterialDto[]>([]);
  const [etiquetasExistentes, setEtiquetasExistentes] = useState<string[]>([]);
  const [eventosDisponibles, setEventosDisponibles] = useState<
    EventoDisponibleMaterial[]
  >([]);
  const [ministeriosCatalogo, setMinisteriosCatalogo] = useState<
    MinisterioWebItemDto[]
  >([]);
  const [puedeGestionar, setPuedeGestionar] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filtros de Materiales
  const [busquedaRaw, setBusquedaRaw] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<string>("");
  const [filtroSerieId, setFiltroSerieId] = useState<string>("");
  const [filtroEtiqueta, setFiltroEtiqueta] = useState<string>("");
  const [filtroCelulaId, setFiltroCelulaId] = useState<string>("");
  const [filtroClaseId, setFiltroClaseId] = useState<string>("");

  // Filtros de Series
  const [busquedaSerie, setBusquedaSerie] = useState("");
  const [filtroEstadoSerie, setFiltroEstadoSerie] = useState<
    "ACTIVAS" | "ARCHIVADAS" | "TODAS"
  >("ACTIVAS");

  // Vista previa y confirmación de borrado
  const [previewMaterial, setPreviewMaterial] =
    useState<MaterialItemDto | null>(null);
  const [materialAEliminar, setMaterialAEliminar] =
    useState<MaterialItemDto | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // Modal subir / editar material
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoMaterial, setEditandoMaterial] =
    useState<MaterialItemDto | null>(null);
  const [modoOrigen, setModoOrigen] = useState<"archivo" | "enlace">("archivo");
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [urlExterna, setUrlExterna] = useState("");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<TipoMaterialDto>("GUIA_CELULA");
  const [tipoPersonalizado, setTipoPersonalizado] = useState("");
  const [visibilidad, setVisibilidad] =
    useState<VisibilidadMaterialDto>("SOLO_LIDERES_CELULA");
  const [alcance, setAlcance] = useState<AlcanceMaterialDto>("CELULAS");
  const [estadoPublicacion, setEstadoPublicacion] =
    useState<EstadoPublicacionMaterialDto>("PUBLICADO");
  const [celulaIdsForm, setCelulaIdsForm] = useState<string[]>([]);
  const [ministerioIdForm, setMinisterioIdForm] = useState("");
  const [claseIdForm, setClaseIdForm] = useState("");
  const [serieId, setSerieId] = useState("");
  const [ordenEnSerie, setOrdenEnSerie] = useState("1");
  const [eventoId, setEventoId] = useState("");
  const [etiquetasForm, setEtiquetasForm] = useState<string[]>([]);
  const [etiquetaInput, setEtiquetaInput] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Modal crear / editar serie
  const [modalSerieAbierto, setModalSerieAbierto] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [materialAccionMobile, setMaterialAccionMobile] =
    useState<MaterialItemDto | null>(null);
  const [materialDetalleMobile, setMaterialDetalleMobile] =
    useState<MaterialItemDto | null>(null);
  const [editandoSerieId, setEditandoSerieId] = useState<string | null>(null);
  const [serieTitulo, setSerieTitulo] = useState("");
  const [serieDescripcion, setSerieDescripcion] = useState("");
  const [guardandoSerie, setGuardandoSerie] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setBusquedaDebounced(busquedaRaw.trim());
    }, 280);
    return () => window.clearTimeout(t);
  }, [busquedaRaw]);

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const minActivo = ministerioIdFijo || undefined;
      const [resMat, resSeries, resTags] = await Promise.all([
        samiWebApi.listarMateriales({
          contexto,
          q: busquedaDebounced || undefined,
          tipo: filtroTipo || undefined,
          serieId: filtroSerieId || undefined,
          etiqueta: filtroEtiqueta || undefined,
          celulaId: contexto === "celulas" && filtroCelulaId ? filtroCelulaId : undefined,
          ministerioId:
            contexto === "ministerio" ? ministerioIdFijo : undefined,
          claseEscuelaBiblicaId:
            contexto === "clase"
              ? claseIdFija
              : contexto === "ministerio" && filtroClaseId
                ? filtroClaseId
                : undefined
        }),
        samiWebApi
          .listarSeriesMaterial(undefined, minActivo)
          .catch(() => ({ total: 0, items: [] })),
        samiWebApi
          .listarEtiquetasMaterial(minActivo)
          .catch(() => ({ etiquetas: [] }))
      ]);
      setMateriales(resMat.items);
      setPuedeGestionar(Boolean(resMat.puedeGestionar));
      setSeries(resSeries.items);
      setEtiquetasExistentes(resTags.etiquetas);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la biblioteca de materiales."
      );
    } finally {
      setCargando(false);
    }
  }, [
    contexto,
    ministerioIdFijo,
    claseIdFija,
    busquedaDebounced,
    filtroTipo,
    filtroSerieId,
    filtroEtiqueta,
    filtroCelulaId,
    filtroClaseId
  ]);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  // Cargar eventos disponibles (filtrados por permisos en backend) y ministerios al abrir modal
  useEffect(() => {
    if (!modalAbierto) return;
    void Promise.all([
      samiWebApi
        .listarEventosDisponiblesMaterial(ministerioIdFijo)
        .then((res) => setEventosDisponibles(res.items ?? []))
        .catch(() => setEventosDisponibles([])),
      samiWebApi
        .listarMinisterios()
        .then((res) => setMinisteriosCatalogo(res.items ?? []))
        .catch(() => setMinisteriosCatalogo([]))
    ]);
  }, [modalAbierto, ministerioIdFijo]);

  function abrirModalNuevo() {
    setEditandoMaterial(null);
    setModoOrigen("archivo");
    setArchivoSeleccionado(null);
    setUrlExterna("");
    setTitulo("");
    setDescripcion("");
    setTipo(
      contexto === "clase" || contexto === "ministerio"
        ? "ESCUELA_BIBLICA"
        : "GUIA_CELULA"
    );
    setTipoPersonalizado("");
    setVisibilidad(
      contexto === "clase" ? "PUBLICO_IGLESIA" : "SOLO_LIDERES_CELULA"
    );
    setAlcance(
      contexto === "clase"
        ? "CLASE_ESCUELA_BIBLICA"
        : contexto === "ministerio"
          ? "MINISTERIO"
          : "CELULAS"
    );
    setEstadoPublicacion("PUBLICADO");
    setCelulaIdsForm(
      contexto === "celulas" && filtroCelulaId ? [filtroCelulaId] : []
    );
    setMinisterioIdForm(ministerioIdFijo ?? "");
    setClaseIdForm(claseIdFija ?? "");
    setSerieId("");
    setOrdenEnSerie("1");
    setEventoId("");
    setEtiquetasForm([]);
    setEtiquetaInput("");
    setErrorModal(null);
    setModalAbierto(true);
  }

  function abrirModalEditar(m: MaterialItemDto) {
    setEditandoMaterial(m);
    // Si tiene storagePath, NO mostrar urlExterna aunque exista algún estado previo
    setModoOrigen(m.storagePath ? "archivo" : "enlace");
    setArchivoSeleccionado(null);
    setUrlExterna(m.storagePath ? "" : (m.urlExterna ?? ""));
    setTitulo(m.titulo);
    setDescripcion(m.descripcion ?? "");
    setTipo(m.tipo);
    setTipoPersonalizado(m.tipoPersonalizado ?? "");
    setVisibilidad(m.visibilidad);
    setAlcance(m.alcance);
    setEstadoPublicacion(m.estadoPublicacion);
    setCelulaIdsForm(m.celulas.map((c) => c.id));
    setMinisterioIdForm(m.ministerioId ?? ministerioIdFijo ?? "");
    setClaseIdForm(m.claseEscuelaBiblicaId ?? claseIdFija ?? "");
    setSerieId(m.serieId ?? "");
    setOrdenEnSerie(String(m.ordenEnSerie ?? 0));
    setEventoId(m.eventoId ?? "");
    setEtiquetasForm(m.etiquetas ?? []);
    setEtiquetaInput("");
    setErrorModal(null);
    setModalAbierto(true);
  }

  function agregarEtiquetaChip(raw: string) {
    const partes = raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length > 0 && s.length <= 48);
    if (partes.length === 0) return;
    setEtiquetasForm((prev) => {
      const next = [...prev];
      for (const p of partes) {
        if (!next.includes(p) && next.length < 20) {
          next.push(p);
        }
      }
      return next;
    });
    setEtiquetaInput("");
  }

  function manejarKeyDownEtiqueta(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      agregarEtiquetaChip(etiquetaInput);
    }
  }

  async function manejarGuardarMaterial(e: FormEvent) {
    e.preventDefault();
    setErrorModal(null);
    const etiquetasFinal = [...etiquetasForm];
    const pendiente = etiquetaInput.trim().toLowerCase();
    if (pendiente && !etiquetasFinal.includes(pendiente)) {
      etiquetasFinal.push(pendiente);
    }

    if (!titulo.trim() || titulo.trim().length < 2) {
      setErrorModal("Ingresá un título de al menos 2 caracteres.");
      return;
    }

    if (tipo === "OTRO" && tipoPersonalizado.trim().length < 2) {
      setErrorModal("Indicá qué tipo de recurso es (mínimo 2 caracteres).");
      return;
    }

    setGuardando(true);
    try {
      if (editandoMaterial) {
        const res = await samiWebApi.actualizarMaterial(editandoMaterial.id, {
          titulo: titulo.trim(),
          descripcion: descripcion.trim() || null,
          tipo,
          tipoPersonalizado: tipo === "OTRO" ? tipoPersonalizado.trim() : null,
          visibilidad,
          alcance,
          estadoPublicacion,
          serieId: serieId || null,
          ordenEnSerie: Number(ordenEnSerie) || 0,
          etiquetas: etiquetasFinal,
          urlExterna:
            !editandoMaterial.storagePath && modoOrigen === "enlace"
              ? urlExterna.trim() || null
              : undefined,
          eventoId: eventoId || null,
          celulaIds: alcance === "CELULAS" ? celulaIdsForm : [],
          ministerioId:
            alcance === "MINISTERIO" ? ministerioIdForm || null : null,
          claseEscuelaBiblicaId:
            alcance === "CLASE_ESCUELA_BIBLICA" ? claseIdForm || null : null
        });
        setFeedback(res.mensaje);
      } else if (modoOrigen === "archivo") {
        if (!archivoSeleccionado) {
          setErrorModal("Seleccioná un archivo para subir.");
          setGuardando(false);
          return;
        }
        const fd = new FormData();
        fd.append("file", archivoSeleccionado);
        fd.append("titulo", titulo.trim());
        if (descripcion.trim()) fd.append("descripcion", descripcion.trim());
        fd.append("tipo", tipo);
        if (tipo === "OTRO") {
          fd.append("tipoPersonalizado", tipoPersonalizado.trim());
        }
        fd.append("visibilidad", visibilidad);
        fd.append("alcance", alcance);
        fd.append("estadoPublicacion", estadoPublicacion);
        if (serieId) fd.append("serieId", serieId);
        fd.append("ordenEnSerie", String(Number(ordenEnSerie) || 0));
        if (eventoId) fd.append("eventoId", eventoId);
        if (alcance === "CELULAS" && celulaIdsForm.length > 0) {
          fd.append("celulaIds", JSON.stringify(celulaIdsForm));
        }
        if (alcance === "MINISTERIO" && ministerioIdForm) {
          fd.append("ministerioId", ministerioIdForm);
        }
        if (alcance === "CLASE_ESCUELA_BIBLICA" && claseIdForm) {
          fd.append("claseEscuelaBiblicaId", claseIdForm);
        }
        fd.append("etiquetas", JSON.stringify(etiquetasFinal));

        const res = await samiWebApi.crearMaterial(fd);
        setFeedback(res.mensaje);
      } else {
        if (!urlExterna.trim()) {
          setErrorModal("Ingresá una URL externa válida.");
          setGuardando(false);
          return;
        }
        const res = await samiWebApi.crearMaterial({
          titulo: titulo.trim(),
          descripcion: descripcion.trim() || null,
          tipo,
          tipoPersonalizado: tipo === "OTRO" ? tipoPersonalizado.trim() : null,
          formato: "ENLACE_EXTERNO",
          visibilidad,
          alcance,
          estadoPublicacion,
          serieId: serieId || null,
          ordenEnSerie: Number(ordenEnSerie) || 0,
          etiquetas: etiquetasFinal,
          urlExterna: urlExterna.trim(),
          eventoId: eventoId || null,
          celulaIds: alcance === "CELULAS" ? celulaIdsForm : [],
          ministerioId:
            alcance === "MINISTERIO" ? ministerioIdForm || null : null,
          claseEscuelaBiblicaId:
            alcance === "CLASE_ESCUELA_BIBLICA" ? claseIdForm || null : null
        });
        setFeedback(res.mensaje);
      }

      setModalAbierto(false);
      await cargarTodo();
    } catch (err) {
      setErrorModal(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el material."
      );
    } finally {
      setGuardando(false);
    }
  }

  async function manejarConfirmarEliminar() {
    if (!materialAEliminar) return;
    setEliminando(true);
    try {
      const res = await samiWebApi.eliminarMaterial(materialAEliminar.id);
      setFeedback(res.mensaje);
      setMaterialAEliminar(null);
      await cargarTodo();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el material."
      );
    } finally {
      setEliminando(false);
    }
  }

  async function manejarAbrirMaterial(m: MaterialItemDto) {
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

  async function manejarGuardarSerie(e: FormEvent) {
    e.preventDefault();
    if (!serieTitulo.trim()) return;
    setGuardandoSerie(true);
    try {
      if (editandoSerieId) {
        const res = await samiWebApi.actualizarSerieMaterial(editandoSerieId, {
          titulo: serieTitulo.trim(),
          descripcion: serieDescripcion.trim() || null
        });
        setFeedback(res.mensaje);
      } else {
        const res = await samiWebApi.crearSerieMaterial({
          titulo: serieTitulo.trim(),
          descripcion: serieDescripcion.trim() || null,
          orden: series.length + 1,
          activa: true
        });
        setFeedback(res.mensaje);
      }
      setEditandoSerieId(null);
      setSerieTitulo("");
      setSerieDescripcion("");
      setModalSerieAbierto(false);
      await cargarTodo();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la serie."
      );
    } finally {
      setGuardandoSerie(false);
    }
  }

  async function manejarToggleActivaSerie(s: SerieMaterialDto) {
    try {
      const res = await samiWebApi.actualizarSerieMaterial(s.id, {
        activa: !s.activa
      });
      setFeedback(res.mensaje);
      await cargarTodo();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado de la serie."
      );
    }
  }

  const seriesActivasPrimero = useMemo(() => {
    const activas = series.filter((s) => s.activa);
    const archivadas = series.filter((s) => !s.activa);
    return [...activas, ...archivadas];
  }, [series]);

  const seriesFiltradas = useMemo(() => {
    const q = busquedaSerie.trim().toLowerCase();
    return series.filter((s) => {
      if (filtroEstadoSerie === "ACTIVAS" && !s.activa) return false;
      if (filtroEstadoSerie === "ARCHIVADAS" && s.activa) return false;
      if (q && !s.titulo.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [series, busquedaSerie, filtroEstadoSerie]);

  const hayFiltros = Boolean(
    busquedaRaw.trim() ||
      filtroTipo ||
      filtroSerieId ||
      filtroEtiqueta ||
      filtroCelulaId ||
      filtroClaseId
  );

  const filtrosSelectCount =
    (filtroTipo ? 1 : 0) +
    (filtroSerieId ? 1 : 0) +
    (filtroEtiqueta ? 1 : 0) +
    (filtroCelulaId ? 1 : 0) +
    (filtroClaseId ? 1 : 0);

  const limpiarFiltrosMateriales = () => {
    setFiltroTipo("");
    setFiltroSerieId("");
    setFiltroEtiqueta("");
    setFiltroCelulaId("");
    setFiltroClaseId("");
  };

  const sugerenciasEtiquetas = useMemo(
    () =>
      etiquetasExistentes.filter(
        (t) =>
          !etiquetasForm.includes(t) &&
          (!etiquetaInput.trim() ||
            t.includes(etiquetaInput.trim().toLowerCase()))
      ),
    [etiquetasExistentes, etiquetasForm, etiquetaInput]
  );

  return (
    <div className="space-y-3 pt-1 md:space-y-4 md:pt-0">
      {/* Cabecera compacta en mobile (1 fila: segmented + botón + Subir) */}
      <div className="flex flex-wrap items-center justify-between gap-2 md:gap-2.5">
        <div className="hidden md:block">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {contexto === "clase"
              ? "Material de esta clase"
              : contexto === "ministerio"
                ? "Materiales del ministerio"
                : "Biblioteca de Células y Discipulado"}
          </h2>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            {contexto === "clase"
              ? "Recursos exclusivos vinculados a esta clase de Escuela Bíblica."
              : contexto === "ministerio"
                ? "Materiales del ministerio, sus clases y series de enseñanza."
                : "Guías de célula, discipulado y estudios bíblicos para tus grupos."}
          </p>
        </div>

        <div className="flex w-full items-center justify-between gap-2 md:w-auto md:flex-wrap">
          {contexto !== "clase" ? (
            <div
              role="tablist"
              aria-label="Subsecciones de biblioteca"
              className="inline-flex min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={subTab === "materiales"}
                onClick={() => setSubTab("materiales")}
                className={`min-h-[36px] whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition md:min-h-0 md:px-3 md:py-1.5 ${
                  subTab === "materiales"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Materiales ({materiales.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={subTab === "series"}
                onClick={() => setSubTab("series")}
                className={`min-h-[36px] whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition md:min-h-0 md:px-3 md:py-1.5 ${
                  subTab === "series"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Series ({series.length})
              </button>
            </div>
          ) : null}

          {puedeGestionar ? (
            <>
              {contexto !== "clase" && subTab === "series" ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditandoSerieId(null);
                    setSerieTitulo("");
                    setSerieDescripcion("");
                    setModalSerieAbierto(true);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657] md:min-h-[40px] md:px-4"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span className="md:hidden">Nueva</span>
                  <span className="hidden md:inline">Nueva serie</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={abrirModalNuevo}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657] md:min-h-[40px] md:px-4"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span className="md:hidden">Subir</span>
                  <span className="hidden md:inline">Subir material</span>
                </button>
              )}
            </>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] px-4 py-2.5 text-sm font-medium text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="rounded p-1 hover:bg-black/5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {/* SUB-TAB SERIES */}
      {subTab === "series" && contexto !== "clase" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="relative min-w-[200px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaSerie}
                onChange={(e) => setBusquedaSerie(e.target.value)}
                placeholder="Buscar serie..."
                aria-label="Buscar serie de materiales"
                className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <select
              aria-label="Estado de series"
              value={filtroEstadoSerie}
              onChange={(e) =>
                setFiltroEstadoSerie(
                  e.target.value as "ACTIVAS" | "ARCHIVADAS" | "TODAS"
                )
              }
              className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="ACTIVAS">Series activas</option>
              <option value="ARCHIVADAS">Series archivadas</option>
              <option value="TODAS">Todas las series</option>
            </select>
          </div>

          {seriesFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D9D5CC] bg-white/70 p-8 text-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <Layers className="mx-auto h-8 w-8 text-[#78746C]" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                No hay series en esta vista.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {seriesFiltradas.map((s) => (
                <article
                  key={s.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {s.titulo}
                      </h3>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          s.activa
                            ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                            : "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                        }`}
                      >
                        {s.activa ? "Activa" : "Archivada"}
                      </span>
                    </div>
                    {s.descripcion ? (
                      <p className="mt-1 line-clamp-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {s.descripcion}
                      </p>
                    ) : null}
                    <p className="mt-2 text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                      {s.totalMateriales ?? 0} lección(es) / recurso(s)
                    </p>
                  </div>

                  {puedeGestionar ? (
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                      <button
                        type="button"
                        onClick={() => {
                          setFiltroSerieId(s.id);
                          setSubTab("materiales");
                        }}
                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        Ver materiales
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoSerieId(s.id);
                          setSerieTitulo(s.titulo);
                          setSerieDescripcion(s.descripcion ?? "");
                          setModalSerieAbierto(true);
                        }}
                        aria-label={`Editar serie ${s.titulo}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E3DC] text-[#57534E] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void manejarToggleActivaSerie(s)}
                        aria-label={
                          s.activa
                            ? `Archivar serie ${s.titulo}`
                            : `Reactivar serie ${s.titulo}`
                        }
                        title={s.activa ? "Archivar serie" : "Reactivar serie"}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#E6E3DC] px-2.5 text-xs font-semibold text-[#57534E] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                      >
                        {s.activa ? (
                          <>
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Archivar</span>
                          </>
                        ) : (
                          <>
                            <ArchiveRestore
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Reactivar</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* SUB-TAB MATERIALES */
        <>
          {/* Mobile compact filter bar + FilterBottomSheet */}
          <div className="md:hidden">
            <CompactFilterBar
              searchValue={busquedaRaw}
              onSearchChange={setBusquedaRaw}
              searchPlaceholder="Buscar material o tema..."
              searchAriaLabel="Buscar en biblioteca de materiales"
              filterCount={filtrosSelectCount}
              onOpenFilters={() => setMobileFiltersOpen(true)}
              chips={[
                ...(filtroTipo
                  ? [
                      {
                        id: "m-tipo",
                        label:
                          ETIQUETA_TIPO_MATERIAL[filtroTipo as TipoMaterialDto] ??
                          filtroTipo,
                        active: true,
                        removable: true,
                        onClick: () => setFiltroTipo("")
                      }
                    ]
                  : []),
                ...(filtroSerieId
                  ? [
                      {
                        id: "m-serie",
                        label: formatearEtiquetaSerie(
                          series.find((s) => s.id === filtroSerieId)?.titulo ??
                            "Activa"
                        ),
                        active: true,
                        removable: true,
                        onClick: () => setFiltroSerieId("")
                      }
                    ]
                  : []),
                ...(filtroEtiqueta
                  ? [
                      {
                        id: "m-tag",
                        label: `#${filtroEtiqueta}`,
                        active: true,
                        removable: true,
                        onClick: () => setFiltroEtiqueta("")
                      }
                    ]
                  : []),
                ...(filtroCelulaId
                  ? [
                      {
                        id: "m-cel",
                        label:
                          celulasDisponibles.find((c) => c.id === filtroCelulaId)
                            ?.nombre ?? "Célula",
                        active: true,
                        removable: true,
                        onClick: () => setFiltroCelulaId("")
                      }
                    ]
                  : []),
                ...(filtroClaseId
                  ? [
                      {
                        id: "m-clase",
                        label:
                          subgruposMinisterio.find((sg) => sg.id === filtroClaseId)
                            ?.nombre ?? "Clase",
                        active: true,
                        removable: true,
                        onClick: () => setFiltroClaseId("")
                      }
                    ]
                  : [])
              ]}
            />

            <FilterBottomSheet
              open={mobileFiltersOpen}
              title="Filtrar materiales"
              resultCount={materiales.length}
              onClear={limpiarFiltrosMateriales}
              onClose={() => setMobileFiltersOpen(false)}
            >
              <div>
                <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Tipo de material
                </label>
                <select
                  aria-label="Filtrar por tipo de material"
                  value={filtroTipo}
                  onChange={(e) => setFiltroTipo(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
                >
                  <option value="">Todos los tipos</option>
                  {Object.entries(ETIQUETA_TIPO_MATERIAL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {contexto !== "clase" && series.length > 0 ? (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Serie
                  </label>
                  <select
                    aria-label="Filtrar por serie"
                    value={filtroSerieId}
                    onChange={(e) => setFiltroSerieId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
                  >
                    <option value="">Todas las series</option>
                    {seriesActivasPrimero.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.activa ? s.titulo : `${s.titulo} (Archivada)`}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {contexto === "celulas" && celulasDisponibles.length > 1 ? (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Célula
                  </label>
                  <select
                    aria-label="Filtrar por célula"
                    value={filtroCelulaId}
                    onChange={(e) => setFiltroCelulaId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
                  >
                    <option value="">Todas mis células</option>
                    {celulasDisponibles.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {contexto === "ministerio" && subgruposMinisterio.length > 0 ? (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Clase o subdivisión
                  </label>
                  <select
                    aria-label="Filtrar por clase o subdivisión"
                    value={filtroClaseId}
                    onChange={(e) => setFiltroClaseId(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
                  >
                    <option value="">Todas las clases</option>
                    {subgruposMinisterio.map((sg) => (
                      <option key={sg.id} value={sg.id}>
                        {sg.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {etiquetasExistentes.length > 0 ? (
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Etiquetas
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {etiquetasExistentes.map((tag) => {
                      const activa = filtroEtiqueta === tag;
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setFiltroEtiqueta(activa ? "" : tag)}
                          className={`min-h-[38px] rounded-full border px-3 text-[13px] font-medium transition ${
                            activa
                              ? "border-[#005A70] bg-[#005A70] text-white"
                              : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                          }`}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </FilterBottomSheet>
          </div>

          <div className="hidden space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="text"
                  value={busquedaRaw}
                  onChange={(e) => setBusquedaRaw(e.target.value)}
                  placeholder="Buscar por título, tema o etiqueta..."
                  aria-label="Buscar en biblioteca de materiales"
                  className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-8 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                {busquedaRaw ? (
                  <button
                    type="button"
                    onClick={() => setBusquedaRaw("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#1C1B18]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <select
                aria-label="Filtrar por tipo de material"
                value={filtroTipo}
                onChange={(e) => setFiltroTipo(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Todos los tipos</option>
                {Object.entries(ETIQUETA_TIPO_MATERIAL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              {contexto !== "clase" ? (
                <div className="min-w-[200px]">
                  <SearchableCombobox
                    aria-label="Filtrar por serie"
                    placeholder="Filtrar por serie..."
                    value={filtroSerieId}
                    onChange={setFiltroSerieId}
                    options={seriesActivasPrimero.map((s) => ({
                      value: s.id,
                      label: s.activa ? s.titulo : `${s.titulo} (Archivada)`
                    }))}
                  />
                </div>
              ) : null}

              {contexto === "celulas" && celulasDisponibles.length > 1 ? (
                <select
                  aria-label="Filtrar por célula"
                  value={filtroCelulaId}
                  onChange={(e) => setFiltroCelulaId(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Todas mis células</option>
                  {celulasDisponibles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              ) : null}

              {contexto === "ministerio" && subgruposMinisterio.length > 0 ? (
                <select
                  aria-label="Filtrar por clase o subdivisión"
                  value={filtroClaseId}
                  onChange={(e) => setFiltroClaseId(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Todas las clases</option>
                  {subgruposMinisterio.map((sg) => (
                    <option key={sg.id} value={sg.id}>
                      {sg.nombre}
                    </option>
                  ))}
                </select>
              ) : null}

              {hayFiltros ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaRaw("");
                    setFiltroTipo("");
                    setFiltroSerieId("");
                    setFiltroEtiqueta("");
                    setFiltroCelulaId("");
                    setFiltroClaseId("");
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:text-[#67C6D4]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Limpiar</span>
                </button>
              ) : null}
            </div>

            {etiquetasExistentes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#78746C] dark:text-[#9E9B93]">
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  <span>Etiquetas:</span>
                </span>
                {etiquetasExistentes.map((tag) => {
                  const activa = filtroEtiqueta === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setFiltroEtiqueta(activa ? "" : tag)}
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                        activa
                          ? "bg-[#005A70] text-white"
                          : "bg-[#F2EFE9] text-[#57534E] hover:bg-[#E6E3DC] dark:bg-[#242725] dark:text-[#C8C4BC]"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {cargando ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
              <SkeletonCard lines={3} />
            </div>
          ) : materiales.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D9D5CC] bg-white/70 p-8 text-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <FolderOpen
                className="mx-auto h-8 w-8 text-[#78746C]"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {hayFiltros
                  ? "No hay materiales que coincidan con los filtros."
                  : "Aún no hay materiales cargados en esta sección."}
              </p>
              <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {puedeGestionar
                  ? "Subí guías en PDF/DOCX o compartí enlaces de estudio para el equipo."
                  : "Cuando los líderes carguen guías de estudio, aparecerán aquí."}
              </p>
            </div>
          ) : (
            <>
              {/* Lista compacta móvil (< md): 2 líneas + 1 botón principal + ⋯ */}
              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] md:hidden">
                {materiales.map((m) => {
                  const Icono = iconoFormato(m.formato);
                  const tam = formatearTamano(m.tamanoBytes);
                  const etiquetaTipo =
                    m.tipo === "OTRO" && m.tipoPersonalizado
                      ? m.tipoPersonalizado
                      : (ETIQUETA_TIPO_MATERIAL[m.tipo] ?? m.tipo);
                  const formatoCorto =
                    m.formato === "ENLACE_EXTERNO" ? "Enlace" : m.formato;

                  return (
                    <div
                      key={m.id}
                      className="flex min-h-[68px] items-center justify-between gap-2.5 px-3.5 py-3"
                    >
                      <button
                        type="button"
                        onClick={() => setMaterialDetalleMobile(m)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[#005A70] dark:text-[#67C6D4]">
                          <Icono className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[15px] font-medium leading-snug text-[var(--text)]">
                            {m.titulo}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[var(--text-muted)] tabular-nums">
                            <span>
                              {formatoCorto}
                              {tam ? ` · ${tam}` : ""} · {etiquetaTipo}
                            </span>
                            {m.visibilidad !== "PUBLICO_IGLESIA" ? (
                              <span className="rounded bg-[var(--surface-soft)] px-1.5 py-0.5 text-[11px] font-medium">
                                {ETIQUETA_VISIBILIDAD[m.visibilidad]}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void manejarAbrirMaterial(m)}
                          className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#005A70] px-3 text-[13px] font-semibold text-white"
                        >
                          {m.urlExterna ? (
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          ) : (
                            <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{m.urlExterna ? "Abrir" : "Descargar"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setMaterialAccionMobile(m)}
                          aria-label={`Más opciones para ${m.titulo}`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                        >
                          <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Grilla desktop (>= md): intacta */}
              <div className="hidden grid-cols-1 gap-3 sm:grid-cols-2 md:grid lg:grid-cols-3">
              {materiales.map((m) => {
                const Icono = iconoFormato(m.formato);
                const tam = formatearTamano(m.tamanoBytes);
                const etiquetaTipo =
                  m.tipo === "OTRO" && m.tipoPersonalizado
                    ? m.tipoPersonalizado
                    : (ETIQUETA_TIPO_MATERIAL[m.tipo] ?? m.tipo);
                const soportaVistaPrevia =
                  m.formato === "PDF" || m.formato === "IMAGEN";

                return (
                  <article
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]">
                            <Icono className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <span className="inline-block rounded-md bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                              {etiquetaTipo}
                            </span>
                            <span className="ml-1.5 text-[10px] font-medium text-[#78746C] dark:text-[#9E9B93]">
                              {m.formato}
                              {tam ? ` · ${tam}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {m.estadoPublicacion === "BORRADOR" ? (
                            <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                              Borrador
                            </span>
                          ) : null}
                          <span className="rounded-full border border-[#E6E3DC] px-2 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
                            {ETIQUETA_VISIBILIDAD[m.visibilidad]}
                          </span>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-[15px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                          {m.titulo}
                        </h3>
                        {m.serieTitulo ? (
                          <p className="mt-0.5 text-xs font-medium text-[#005A70] dark:text-[#67C6D4]">
                            {formatearEtiquetaSerie(m.serieTitulo)}
                            {m.ordenEnSerie > 0
                              ? ` · Lección ${m.ordenEnSerie}`
                              : ""}
                          </p>
                        ) : null}
                        {m.descripcion ? (
                          <p className="mt-1 line-clamp-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            {m.descripcion}
                          </p>
                        ) : null}
                      </div>

                      {m.celulas.length > 0 ? (
                        <p className="text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                          Células: {m.celulas.map((c) => c.nombre).join(", ")}
                        </p>
                      ) : null}

                      {m.claseEscuelaBiblicaNombre ? (
                        <p className="text-[11px] font-medium text-[#005A70] dark:text-[#67C6D4]">
                          Clase: {m.claseEscuelaBiblicaNombre}
                        </p>
                      ) : null}

                      {m.eventoId && m.eventoTitulo ? (
                        <Link
                          href="/agenda"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#005A70] hover:underline dark:bg-[#242725] dark:text-[#67C6D4]"
                        >
                          <CalendarDays
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            Agenda: {m.eventoTitulo}
                          </span>
                        </Link>
                      ) : null}

                      {m.etiquetas.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {m.etiquetas.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setFiltroEtiqueta((prev) =>
                                  prev === tag ? "" : tag
                                )
                              }
                              className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#57534E] hover:bg-[#E6E3DC] dark:bg-[#242725] dark:text-[#C8C4BC]"
                            >
                              #{tag}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-1.5 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                      {soportaVistaPrevia ? (
                        <button
                          type="button"
                          onClick={() => setPreviewMaterial(m)}
                          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#005A70]/35 bg-[#E6F2F4]/60 px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#67C6D4]/35 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Vista previa</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => void manejarAbrirMaterial(m)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657]"
                      >
                        {m.urlExterna ? (
                          <ExternalLink
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Ver / Descargar</span>
                      </button>

                      {puedeGestionar ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => abrirModalEditar(m)}
                            aria-label={`Editar ${m.titulo}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E6E3DC] text-[#57534E] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMaterialAEliminar(m)}
                            aria-label={`Eliminar ${m.titulo}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#F3C6C6] text-[#B91C1C] hover:bg-[#FDECEC] dark:border-[#5C2B2B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
              </div>
            </>
          )}
        </>
      )}

      <ActionBottomSheet
        open={Boolean(materialAccionMobile)}
        title={materialAccionMobile?.titulo ?? "Opciones de material"}
        subtitle={
          materialAccionMobile?.serieTitulo
            ? formatearEtiquetaSerie(materialAccionMobile.serieTitulo)
            : undefined
        }
        onClose={() => setMaterialAccionMobile(null)}
        actions={
          materialAccionMobile
            ? [
                ...(materialAccionMobile.formato === "PDF" ||
                materialAccionMobile.formato === "IMAGEN"
                  ? [
                      {
                        id: "preview",
                        label: "Vista previa",
                        icon: Eye,
                        tone: "accent" as const,
                        onClick: () => setPreviewMaterial(materialAccionMobile)
                      }
                    ]
                  : []),
                {
                  id: "details",
                  label: "Ver descripción y etiquetas",
                  icon: BookOpen,
                  onClick: () => setMaterialDetalleMobile(materialAccionMobile)
                },
                ...(puedeGestionar
                  ? [
                      {
                        id: "edit",
                        label: "Editar",
                        icon: Pencil,
                        onClick: () => abrirModalEditar(materialAccionMobile)
                      },
                      {
                        id: "delete",
                        label: "Eliminar",
                        icon: Trash2,
                        tone: "danger" as const,
                        onClick: () => setMaterialAEliminar(materialAccionMobile)
                      }
                    ]
                  : [])
              ]
            : []
        }
      />

      <BottomSheet
        open={Boolean(materialDetalleMobile)}
        title={materialDetalleMobile?.titulo ?? "Detalle del material"}
        subtitle={
          materialDetalleMobile?.serieTitulo
            ? `${formatearEtiquetaSerie(materialDetalleMobile.serieTitulo)}${
                materialDetalleMobile.ordenEnSerie > 0
                  ? ` · Lección ${materialDetalleMobile.ordenEnSerie}`
                  : ""
              }`
            : undefined
        }
        onClose={() => setMaterialDetalleMobile(null)}
      >
        {materialDetalleMobile ? (
          <div className="space-y-3 text-[14px]">
            {materialDetalleMobile.descripcion ? (
              <p className="leading-relaxed text-[var(--text)]">
                {materialDetalleMobile.descripcion}
              </p>
            ) : (
              <p className="text-[var(--text-muted)]">Sin descripción cargada.</p>
            )}

            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--text-muted)] tabular-nums">
              <span className="rounded-md bg-[var(--surface-soft)] px-2 py-0.5 font-medium text-[var(--text)]">
                {materialDetalleMobile.tipo === "OTRO" &&
                materialDetalleMobile.tipoPersonalizado
                  ? materialDetalleMobile.tipoPersonalizado
                  : (ETIQUETA_TIPO_MATERIAL[materialDetalleMobile.tipo] ??
                      materialDetalleMobile.tipo)}
              </span>
              <span>
                {materialDetalleMobile.formato === "ENLACE_EXTERNO"
                  ? "Enlace"
                  : materialDetalleMobile.formato}
                {formatearTamano(materialDetalleMobile.tamanoBytes)
                  ? ` · ${formatearTamano(materialDetalleMobile.tamanoBytes)}`
                  : ""}
              </span>
              <span>{ETIQUETA_VISIBILIDAD[materialDetalleMobile.visibilidad]}</span>
            </div>

            {materialDetalleMobile.celulas.length > 0 ? (
              <p className="text-[13px] text-[var(--text-muted)]">
                <strong className="text-[var(--text)]">Células:</strong>{" "}
                {materialDetalleMobile.celulas.map((c) => c.nombre).join(", ")}
              </p>
            ) : null}

            {materialDetalleMobile.eventoId && materialDetalleMobile.eventoTitulo ? (
              <Link
                href="/agenda"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-soft)] px-3 py-1.5 text-[13px] font-semibold text-[#005A70] dark:text-[#67C6D4]"
              >
                <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Agenda: {materialDetalleMobile.eventoTitulo}</span>
              </Link>
            ) : null}

            {materialDetalleMobile.etiquetas.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {materialDetalleMobile.etiquetas.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setFiltroEtiqueta((prev) => (prev === tag ? "" : tag));
                      setMaterialDetalleMobile(null);
                    }}
                    className="rounded-full bg-[#F2EFE9] px-2.5 py-1 text-[12px] font-medium text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="pt-2">
              <button
                type="button"
                onClick={() => void manejarAbrirMaterial(materialDetalleMobile)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-[14px] font-semibold text-white"
              >
                {materialDetalleMobile.urlExterna ? (
                  <ExternalLink className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>
                  {materialDetalleMobile.urlExterna ? "Abrir enlace" : "Descargar"}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* Visor rápido in-app */}
      <MaterialPreviewModal
        material={previewMaterial}
        onClose={() => setPreviewMaterial(null)}
      />

      {/* Confirmación de eliminación con advertencia de uso */}
      <BottomSheet
        open={Boolean(materialAEliminar)}
        title="Eliminar material"
        subtitle={materialAEliminar?.titulo ?? ""}
        onClose={() => !eliminando && setMaterialAEliminar(null)}
      >
        {materialAEliminar ? (
          <div className="space-y-4">
            {materialAEliminar.encuentrosCount > 0 ? (
              <div
                role="alert"
                className="rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-3.5 text-sm font-medium text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
              >
                Atención: este material fue utilizado en{" "}
                <strong>{materialAEliminar.encuentrosCount}</strong> encuentro(s)
                de célula. Si lo eliminás, los encuentros conservarán su
                registro pero perderán el enlace al archivo.
              </div>
            ) : (
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                ¿Confirmás eliminar este material de la biblioteca? Esta acción
                no se puede deshacer.
              </p>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={eliminando}
                onClick={() => setMaterialAEliminar(null)}
                className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={() => void manejarConfirmarEliminar()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>{eliminando ? "Eliminando..." : "Eliminar"}</span>
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* Modal Subir / Editar Material */}
      <BottomSheet
        open={modalAbierto}
        title={
          editandoMaterial ? "Editar material" : "Subir material a la biblioteca"
        }
        subtitle="Configurá alcance, tipo, etiquetas y programación del recurso."
        onClose={() => !guardando && setModalAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarMaterial(e)}
          className="space-y-4"
        >
          {errorModal ? (
            <p
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorModal}
            </p>
          ) : null}

          {!editandoMaterial ? (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F2EFE9] p-1 dark:bg-[#242725]">
              <button
                type="button"
                onClick={() => setModoOrigen("archivo")}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                  modoOrigen === "archivo"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Subir archivo</span>
              </button>
              <button
                type="button"
                onClick={() => setModoOrigen("enlace")}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition ${
                  modoOrigen === "enlace"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Enlace externo</span>
              </button>
            </div>
          ) : null}

          {!editandoMaterial && modoOrigen === "archivo" ? (
            <div>
              <label
                htmlFor="mat-archivo"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Archivo (PDF, DOCX, imagen o audio · máx. 25 MB) *
              </label>
              <input
                id="mat-archivo"
                type="file"
                accept=".pdf,.doc,.docx,image/jpeg,image/png,image/webp,audio/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setArchivoSeleccionado(f);
                  if (f && !titulo.trim()) {
                    setTitulo(f.name.replace(/\.[^.]+$/, ""));
                  }
                }}
                className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-2.5 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          ) : editandoMaterial?.storagePath ? (
            <div className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/80 px-3.5 py-2.5 text-xs font-medium text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]">
              Archivo adjunto almacenado en biblioteca ({editandoMaterial.formato}).
            </div>
          ) : (
            <div>
              <label
                htmlFor="mat-url"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                URL externa (YouTube, Google Drive, Spotify, etc.) *
              </label>
              <input
                id="mat-url"
                type="url"
                value={urlExterna}
                onChange={(e) => setUrlExterna(e.target.value)}
                placeholder="https://..."
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="mat-titulo"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Título *
            </label>
            <input
              id="mat-titulo"
              type="text"
              required
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ej. Guía 4: El perdón que libera"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="mat-desc"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="mat-desc"
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mat-tipo"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Tipo de recurso
              </label>
              <select
                id="mat-tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoMaterialDto)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {Object.entries(ETIQUETA_TIPO_MATERIAL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mat-vis"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Visibilidad por rol
              </label>
              <select
                id="mat-vis"
                value={visibilidad}
                onChange={(e) =>
                  setVisibilidad(e.target.value as VisibilidadMaterialDto)
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {Object.entries(ETIQUETA_VISIBILIDAD).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {tipo === "OTRO" ? (
            <div>
              <label
                htmlFor="mat-tipo-pers"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                ¿Qué tipo de recurso es? *
              </label>
              <input
                id="mat-tipo-pers"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={tipoPersonalizado}
                onChange={(e) => setTipoPersonalizado(e.target.value)}
                placeholder="Ej. Partitura, Dinámica rompehielos, Planilla..."
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          ) : null}

          {/* Alcance explícito y Estado de Publicación */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mat-alcance"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Alcance del material
              </label>
              <select
                id="mat-alcance"
                value={alcance}
                onChange={(e) =>
                  setAlcance(e.target.value as AlcanceMaterialDto)
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="CELULAS">Célula(s) específica(s)</option>
                <option value="MINISTERIO">Un ministerio</option>
                <option value="CLASE_ESCUELA_BIBLICA">
                  Una clase de Escuela Bíblica
                </option>
                <option value="GLOBAL_IGLESIA">General de la iglesia</option>
              </select>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Estado de publicación
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F2EFE9] p-1 dark:bg-[#242725]">
                <button
                  type="button"
                  onClick={() => setEstadoPublicacion("PUBLICADO")}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                    estadoPublicacion === "PUBLICADO"
                      ? "bg-white text-[#005A70] shadow-sm dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                      : "text-[#6E6B63] dark:text-[#9E9B93]"
                  }`}
                >
                  Publicado
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoPublicacion("BORRADOR")}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold transition ${
                    estadoPublicacion === "BORRADOR"
                      ? "bg-white text-[#B45309] shadow-sm dark:bg-[#1C1E1D] dark:text-[#FCD39D]"
                      : "text-[#6E6B63] dark:text-[#9E9B93]"
                  }`}
                >
                  Borrador
                </button>
              </div>
            </div>
          </div>

          {alcance === "CELULAS" && celulasDisponibles.length > 0 ? (
            <div className="space-y-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/60 p-3 dark:border-[#2B2E2C] dark:bg-[#242725]/50">
              <p className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Células asociadas (vacío = todas las células)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {celulasDisponibles.map((c) => {
                  const marcado = celulaIdsForm.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setCelulaIdsForm((prev) =>
                          marcado
                            ? prev.filter((id) => id !== c.id)
                            : [...prev, c.id]
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                        marcado
                          ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                          : "border-[#E6E3DC] bg-white text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                      }`}
                    >
                      {c.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {alcance === "MINISTERIO" ? (
            <div>
              <label
                htmlFor="mat-min"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Ministerio asociado
              </label>
              <select
                id="mat-min"
                value={ministerioIdForm}
                onChange={(e) => setMinisterioIdForm(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Seleccionar ministerio...</option>
                {ministeriosCatalogo.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {alcance === "CLASE_ESCUELA_BIBLICA" ? (
            <div>
              <label
                htmlFor="mat-clase"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Clase de Escuela Bíblica
              </label>
              <select
                id="mat-clase"
                value={claseIdForm}
                onChange={(e) => setClaseIdForm(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Seleccionar clase...</option>
                {subgruposMinisterio.map((sg) => (
                  <option key={sg.id} value={sg.id}>
                    {sg.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="mat-serie"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Serie (opcional)
              </label>
              <select
                id="mat-serie"
                value={serieId}
                onChange={(e) => setSerieId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Sin serie asignada</option>
                {seriesActivasPrimero.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.activa ? s.titulo : `${s.titulo} (Archivada)`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mat-orden"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                N° lección
              </label>
              <input
                id="mat-orden"
                type="number"
                min={0}
                value={ordenEnSerie}
                onChange={(e) => setOrdenEnSerie(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          {/* Sub-sección colapsable de Mini-Calendario Contextual */}
          <MiniCalendarioEventosPicker
            eventos={eventosDisponibles}
            eventoIdSeleccionado={eventoId}
            onSelect={setEventoId}
          />

          {/* Etiquetas libres */}
          <div>
            <label
              htmlFor="mat-etiquetas"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Etiquetas libres (Enter o coma para agregar)
            </label>
            <div className="flex gap-2">
              <input
                id="mat-etiquetas"
                type="text"
                value={etiquetaInput}
                onChange={(e) => setEtiquetaInput(e.target.value)}
                onKeyDown={manejarKeyDownEtiqueta}
                placeholder="Ej. jovenes, matrimonios, nuevo-creyente"
                className="min-h-[42px] flex-1 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
              <button
                type="button"
                onClick={() => agregarEtiquetaChip(etiquetaInput)}
                className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                Agregar
              </button>
            </div>
            {etiquetasForm.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {etiquetasForm.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                  >
                    <span>#{t}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEtiquetasForm((prev) => prev.filter((x) => x !== t))
                      }
                      aria-label={`Quitar etiqueta ${t}`}
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
            {sugerenciasEtiquetas.length > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-[#78746C]">Sugerencias:</span>
                {sugerenciasEtiquetas.slice(0, 8).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => agregarEtiquetaChip(s)}
                    className="rounded-full border border-[#E6E3DC] px-2 py-0.5 text-[11px] text-[#57534E] hover:bg-[#F2EFE9] dark:border-[#2B2E2C] dark:text-[#C8C4BC]"
                  >
                    +{s}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={guardando}
              onClick={() => setModalAbierto(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardando ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{guardando ? "Guardando..." : "Guardar material"}</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Crear / Editar Serie */}
      <BottomSheet
        open={modalSerieAbierto}
        title={editandoSerieId ? "Editar serie" : "Nueva serie de materiales"}
        subtitle="Agrupá lecciones correlativas (ej. Fundamentos de la Fe)."
        onClose={() => !guardandoSerie && setModalSerieAbierto(false)}
      >
        <form onSubmit={(e) => void manejarGuardarSerie(e)} className="space-y-4">
          <div>
            <label
              htmlFor="serie-titulo"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Título de la serie *
            </label>
            <input
              id="serie-titulo"
              type="text"
              required
              value={serieTitulo}
              onChange={(e) => setSerieTitulo(e.target.value)}
              placeholder="Ej. Vida en el Espíritu"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div>
            <label
              htmlFor="serie-desc"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="serie-desc"
              rows={2}
              value={serieDescripcion}
              onChange={(e) => setSerieDescripcion(e.target.value)}
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={guardandoSerie}
              onClick={() => setModalSerieAbierto(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoSerie}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoSerie
                ? "Guardando..."
                : editandoSerieId
                  ? "Guardar cambios"
                  : "Crear serie"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
