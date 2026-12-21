"use client";

import {
  BookOpen,
  CalendarDays,
  Download,
  ExternalLink,
  FileAudio,
  FileImage,
  FileText,
  FolderOpen,
  Layers,
  Link2,
  Loader2,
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
  FormatoMaterialDto,
  MaterialItemDto,
  ReunionAgendaDto,
  SerieMaterialDto,
  TipoMaterialDto,
  VisibilidadMaterialDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SkeletonCard } from "../../shared/ui/Skeleton";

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
  }
}

function formatearTamano(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fechaOffsetYmd(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dias);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

export function BibliotecaMaterialesTab() {
  const [materiales, setMateriales] = useState<MaterialItemDto[]>([]);
  const [series, setSeries] = useState<SerieMaterialDto[]>([]);
  const [etiquetasExistentes, setEtiquetasExistentes] = useState<string[]>([]);
  const [eventosAgenda, setEventosAgenda] = useState<ReunionAgendaDto[]>([]);
  const [puedeGestionar, setPuedeGestionar] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Filtros
  const [busquedaRaw, setBusquedaRaw] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<string>("");
  const [filtroSerieId, setFiltroSerieId] = useState<string>("");
  const [filtroEtiqueta, setFiltroEtiqueta] = useState<string>("");
  const [soloEscuelaBiblica, setSoloEscuelaBiblica] = useState(false);

  // Modal subir / editar material
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [modoOrigen, setModoOrigen] = useState<"archivo" | "enlace">("archivo");
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [urlExterna, setUrlExterna] = useState("");
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [tipo, setTipo] = useState<TipoMaterialDto>("GUIA_CELULA");
  const [visibilidad, setVisibilidad] =
    useState<VisibilidadMaterialDto>("SOLO_LIDERES_CELULA");
  const [serieId, setSerieId] = useState("");
  const [ordenEnSerie, setOrdenEnSerie] = useState("1");
  const [eventoId, setEventoId] = useState("");
  const [etiquetasForm, setEtiquetasForm] = useState<string[]>([]);
  const [etiquetaInput, setEtiquetaInput] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Modal crear serie rápida
  const [modalSerieAbierto, setModalSerieAbierto] = useState(false);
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
      const [resMat, resSeries, resTags] = await Promise.all([
        samiWebApi.listarMateriales({
          q: busquedaDebounced || undefined,
          tipo: filtroTipo || undefined,
          serieId: filtroSerieId || undefined,
          etiqueta: filtroEtiqueta || undefined,
          soloEscuelaBiblica
        }),
        samiWebApi.listarSeriesMaterial().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarEtiquetasMaterial().catch(() => ({ etiquetas: [] }))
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
    busquedaDebounced,
    filtroTipo,
    filtroSerieId,
    filtroEtiqueta,
    soloEscuelaBiblica
  ]);

  useEffect(() => {
    void cargarTodo();
  }, [cargarTodo]);

  // Cargar eventos de Agenda (para vincular clases de Escuela Bíblica) al abrir modal
  useEffect(() => {
    if (!modalAbierto) return;
    void samiWebApi
      .obtenerCalendarioAgenda({
        desde: fechaOffsetYmd(-30),
        hasta: fechaOffsetYmd(90)
      })
      .then((res) => setEventosAgenda(res.reuniones ?? []))
      .catch(() => setEventosAgenda([]));
  }, [modalAbierto]);

  function abrirModalNuevo() {
    setEditandoId(null);
    setModoOrigen("archivo");
    setArchivoSeleccionado(null);
    setUrlExterna("");
    setTitulo("");
    setDescripcion("");
    setTipo("GUIA_CELULA");
    setVisibilidad("SOLO_LIDERES_CELULA");
    setSerieId("");
    setOrdenEnSerie("1");
    setEventoId("");
    setEtiquetasForm([]);
    setEtiquetaInput("");
    setErrorModal(null);
    setModalAbierto(true);
  }

  function abrirModalEditar(m: MaterialItemDto) {
    setEditandoId(m.id);
    setModoOrigen(m.urlExterna ? "enlace" : "archivo");
    setArchivoSeleccionado(null);
    setUrlExterna(m.urlExterna ?? "");
    setTitulo(m.titulo);
    setDescripcion(m.descripcion ?? "");
    setTipo(m.tipo);
    setVisibilidad(m.visibilidad);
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

    setGuardando(true);
    try {
      if (editandoId) {
        const res = await samiWebApi.actualizarMaterial(editandoId, {
          titulo: titulo.trim(),
          descripcion: descripcion.trim() || null,
          tipo,
          visibilidad,
          serieId: serieId || null,
          ordenEnSerie: Number(ordenEnSerie) || 0,
          etiquetas: etiquetasFinal,
          urlExterna: modoOrigen === "enlace" ? urlExterna.trim() || null : undefined,
          eventoId: eventoId || null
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
        fd.append("visibilidad", visibilidad);
        if (serieId) fd.append("serieId", serieId);
        fd.append("ordenEnSerie", String(Number(ordenEnSerie) || 0));
        if (eventoId) fd.append("eventoId", eventoId);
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
          formato: "ENLACE_EXTERNO",
          visibilidad,
          serieId: serieId || null,
          ordenEnSerie: Number(ordenEnSerie) || 0,
          etiquetas: etiquetasFinal,
          urlExterna: urlExterna.trim(),
          eventoId: eventoId || null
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

  async function manejarEliminarMaterial(m: MaterialItemDto) {
    try {
      const res = await samiWebApi.eliminarMaterial(m.id);
      setFeedback(res.mensaje);
      await cargarTodo();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el material."
      );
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

  async function manejarCrearSerie(e: FormEvent) {
    e.preventDefault();
    if (!serieTitulo.trim()) return;
    setGuardandoSerie(true);
    try {
      const res = await samiWebApi.crearSerieMaterial({
        titulo: serieTitulo.trim(),
        descripcion: serieDescripcion.trim() || null,
        orden: series.length + 1,
        activa: true
      });
      setFeedback(res.mensaje);
      setSerieTitulo("");
      setSerieDescripcion("");
      setModalSerieAbierto(false);
      await cargarTodo();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la serie."
      );
    } finally {
      setGuardandoSerie(false);
    }
  }

  const hayFiltros = Boolean(
    busquedaRaw.trim() ||
      filtroTipo ||
      filtroSerieId ||
      filtroEtiqueta ||
      soloEscuelaBiblica
  );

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
    <div className="space-y-4">
      {/* Cabecera de acción */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Biblioteca de Materiales
          </h2>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Guías de célula, discipulado, estudios bíblicos y recursos de Escuela Bíblica.
          </p>
        </div>

        {puedeGestionar ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setModalSerieAbierto(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <Layers className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
              <span>Nueva serie</span>
            </button>
            <button
              type="button"
              onClick={abrirModalNuevo}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Subir material</span>
            </button>
          </div>
        ) : null}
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

      {/* Barra de búsqueda y filtros */}
      <div className="space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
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

          <select
            aria-label="Filtrar por serie"
            value={filtroSerieId}
            onChange={(e) => setFiltroSerieId(e.target.value)}
            className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="">Todas las series</option>
            {series.map((s) => (
              <option key={s.id} value={s.id}>
                {s.titulo}
              </option>
            ))}
          </select>

          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
            <input
              type="checkbox"
              checked={soloEscuelaBiblica}
              onChange={(e) => setSoloEscuelaBiblica(e.target.checked)}
              className="h-4 w-4 accent-[#005A70]"
            />
            <span>Solo Escuela Bíblica</span>
          </label>

          {hayFiltros ? (
            <button
              type="button"
              onClick={() => {
                setBusquedaRaw("");
                setFiltroTipo("");
                setFiltroSerieId("");
                setFiltroEtiqueta("");
                setSoloEscuelaBiblica(false);
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:text-[#67C6D4]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </div>

        {/* Chips de etiquetas */}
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

      {/* Grid de materiales */}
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
              : "Aún no hay materiales cargados en la biblioteca."}
          </p>
          <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            {puedeGestionar
              ? "Subí guías en PDF/DOCX o compartí enlaces de estudio para el equipo."
              : "Cuando los líderes carguen guías de estudio, aparecerán aquí."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {materiales.map((m) => {
            const Icono = iconoFormato(m.formato);
            const tam = formatearTamano(m.tamanoBytes);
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
                          {ETIQUETA_TIPO_MATERIAL[m.tipo] ?? m.tipo}
                        </span>
                        <span className="ml-1.5 text-[10px] font-medium text-[#78746C] dark:text-[#9E9B93]">
                          {m.formato}
                          {tam ? ` · ${tam}` : ""}
                        </span>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full border border-[#E6E3DC] px-2 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
                      {ETIQUETA_VISIBILIDAD[m.visibilidad]}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                      {m.titulo}
                    </h3>
                    {m.serieTitulo ? (
                      <p className="mt-0.5 text-xs font-medium text-[#005A70] dark:text-[#67C6D4]">
                        Serie: {m.serieTitulo}
                        {m.ordenEnSerie > 0 ? ` · Lección ${m.ordenEnSerie}` : ""}
                      </p>
                    ) : null}
                    {m.descripcion ? (
                      <p className="mt-1 line-clamp-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {m.descripcion}
                      </p>
                    ) : null}
                  </div>

                  {m.eventoId && m.eventoTitulo ? (
                    <Link
                      href="/agenda"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F7F5F0] px-2.5 py-1 text-[11px] font-semibold text-[#005A70] hover:underline dark:bg-[#242725] dark:text-[#67C6D4]"
                    >
                      <CalendarDays className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">Clase: {m.eventoTitulo}</span>
                    </Link>
                  ) : null}

                  {m.etiquetas.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {m.etiquetas.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setFiltroEtiqueta((prev) => (prev === tag ? "" : tag))
                          }
                          className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#57534E] hover:bg-[#E6E3DC] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                  <button
                    type="button"
                    onClick={() => void manejarAbrirMaterial(m)}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657]"
                  >
                    {m.urlExterna ? (
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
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
                        onClick={() => void manejarEliminarMaterial(m)}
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
      )}

      {/* Modal Subir / Editar Material */}
      <BottomSheet
        open={modalAbierto}
        title={editandoId ? "Editar material" : "Subir material a la biblioteca"}
        subtitle="Compartí guías de estudio, audios, imágenes o enlaces externos."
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

          {!editandoId ? (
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

          {!editandoId && modoOrigen === "archivo" ? (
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
                Visibilidad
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
                {series.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.titulo}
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

          {/* Selector opcional de Clase / Evento de Agenda */}
          <div>
            <label
              htmlFor="mat-evento"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Vincular a clase o evento de Agenda (opcional)
            </label>
            <select
              id="mat-evento"
              value={eventoId}
              onChange={(e) => setEventoId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Sin vincular a clase</option>
              {eventosAgenda.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.titulo} ({ev.fechaInicio.slice(0, 10)})
                </option>
              ))}
            </select>
          </div>

          {/* Etiquetas libres con Enter/coma y sugerencias */}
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

      {/* Modal Nueva Serie */}
      <BottomSheet
        open={modalSerieAbierto}
        title="Nueva serie de materiales"
        subtitle="Agrupá lecciones correlativas (ej. Fundamentos de la Fe)."
        onClose={() => !guardandoSerie && setModalSerieAbierto(false)}
      >
        <form onSubmit={(e) => void manejarCrearSerie(e)} className="space-y-4">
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
              {guardandoSerie ? "Creando..." : "Crear serie"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
