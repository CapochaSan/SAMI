"use client";

import { AlertCircle, Check, Plus, Trash2, Upload } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import type {
  CategoriaBibliotecaDto,
  MaterialItemDto,
  SerieMaterialDto,
  TipoMaterialDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

export interface CategoriaMetaItem {
  id: CategoriaBibliotecaDto;
  label: string;
  shelfTitle: string;
  spineColor: string;
  tintBg: string;
  defaultTipo: TipoMaterialDto;
}

export const CATEGORIAS_BIBLIOTECA_META: CategoriaMetaItem[] = [
  {
    id: "ESTUDIO_BIBLICO",
    label: "Estudios Bíblicos",
    shelfTitle: "ESTUDIOS BÍBLICOS",
    spineColor: "#0F4C5C",
    tintBg: "bg-[#0F4C5C]/10 text-[#0F4C5C] dark:bg-[#0F4C5C]/25 dark:text-[#7DD3DF]",
    defaultTipo: "ESTUDIO_BIBLICO"
  },
  {
    id: "GUIA_CELULA",
    label: "Guías de Célula",
    shelfTitle: "GUÍAS DE CÉLULA",
    spineColor: "#3D6B59",
    tintBg: "bg-[#3D6B59]/10 text-[#2E5445] dark:bg-[#3D6B59]/25 dark:text-[#96C7B2]",
    defaultTipo: "GUIA_CELULA"
  },
  {
    id: "DEVOCIONAL",
    label: "Devocionales",
    shelfTitle: "DEVOCIONALES Y DISCIPULADO",
    spineColor: "#8C6239",
    tintBg: "bg-[#8C6239]/12 text-[#6F4B2A] dark:bg-[#8C6239]/25 dark:text-[#D9B08C]",
    defaultTipo: "DISCIPULADO"
  },
  {
    id: "CAPACITACION",
    label: "Capacitación",
    shelfTitle: "CAPACITACIÓN Y ESCUELA",
    spineColor: "#475569",
    tintBg: "bg-[#475569]/12 text-[#334155] dark:bg-[#475569]/25 dark:text-[#CBD5E1]",
    defaultTipo: "ESCUELA_BIBLICA"
  },
  {
    id: "RECURSO_MINISTERIAL",
    label: "Recursos Ministeriales",
    shelfTitle: "RECURSOS MINISTERIALES",
    spineColor: "#9A6B3E",
    tintBg: "bg-[#9A6B3E]/12 text-[#78512B] dark:bg-[#9A6B3E]/25 dark:text-[#E1BA92]",
    defaultTipo: "OTRO"
  },
  {
    id: "LIBRO_MEDIA",
    label: "Audio y Video",
    shelfTitle: "LIBROS, AUDIO Y VIDEO",
    spineColor: "#374151",
    tintBg: "bg-[#374151]/12 text-[#1F2937] dark:bg-[#374151]/30 dark:text-[#D1D5DB]",
    defaultTipo: "VIDEO_ENLACE"
  }
];

export const CAT_BIBLIOTECA_MAP = new Map<string, CategoriaMetaItem>(
  CATEGORIAS_BIBLIOTECA_META.map((c) => [c.id, c])
);

type FormTab = "basico" | "clasificacion" | "avanzado";

export interface MaterialFormModalProps {
  open: boolean;
  onClose: () => void;
  /** Cuando se pasa `editingItem`, el modal abre en modo edición completa */
  editingItem?: MaterialItemDto | null;
  series: SerieMaterialDto[];
  ministeriosGestionables: Array<{ id: string; nombre: string }>;
  /** Preselección de ministerio cuando se abre desde un ministerio específico */
  ministerioIdDefault?: string;
  onSerieCreated?: (serie: SerieMaterialDto) => void;
  onSaved: (message: string, updated?: MaterialItemDto) => Promise<void> | void;
}

export function MaterialFormModal({
  open,
  onClose,
  editingItem = null,
  series,
  ministeriosGestionables,
  ministerioIdDefault = "",
  onSerieCreated,
  onSaved
}: MaterialFormModalProps) {
  const isEditing = Boolean(editingItem);
  const [activeTab, setActiveTab] = useState<FormTab>("basico");

  // 1. Básico
  const [titulo, setTitulo] = useState("");
  const [autor, setAutor] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [urlExterna, setUrlExterna] = useState("");

  // 2. Clasificación
  const [categoria, setCategoria] =
    useState<CategoriaBibliotecaDto>("ESTUDIO_BIBLICO");
  const [etiquetas, setEtiquetas] = useState("");

  // 3. Avanzado (multi-serie N:M + visibilidad + ministerios)
  const [seriesLocales, setSeriesLocales] = useState<SerieMaterialDto[]>(series);
  const [seriesAsignadas, setSeriesAsignadas] = useState<
    Array<{ serieId: string; ordenLeccion: string }>
  >([]);
  const [serieToAdd, setSerieToAdd] = useState("");
  const [creandoSerieInline, setCreandoSerieInline] = useState(false);
  const [nuevaSerieNombre, setNuevaSerieNombre] = useState("");
  const [guardandoSerie, setGuardandoSerie] = useState(false);
  const [ministerioIds, setMinisterioIds] = useState<string[]>([]);
  const [esPublico, setEsPublico] = useState(true);
  const [soloLideres, setSoloLideres] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [basicoInvalid, setBasicoInvalid] = useState(false);

  useEffect(() => {
    setSeriesLocales(series);
  }, [series]);

  useEffect(() => {
    if (!open) return;
    setActiveTab("basico");
    setError(null);
    setBasicoInvalid(false);
    setFile(null);
    setSerieToAdd("");
    setCreandoSerieInline(false);
    setNuevaSerieNombre("");
    setSeriesLocales(series);

    if (editingItem) {
      setTitulo(editingItem.titulo);
      setAutor(editingItem.autorNombre ?? "");
      setDescripcion(editingItem.descripcion ?? "");
      setUrlExterna(editingItem.urlExterna ?? "");
      setCategoria(editingItem.categoria ?? "ESTUDIO_BIBLICO");
      const initialSeries =
        editingItem.series && editingItem.series.length > 0
          ? editingItem.series.map((s) => ({
              serieId: s.serieId,
              ordenLeccion:
                s.ordenLeccion !== null && s.ordenLeccion !== undefined
                  ? String(s.ordenLeccion)
                  : "0"
            }))
          : editingItem.serieId
            ? [
                {
                  serieId: editingItem.serieId,
                  ordenLeccion: String(editingItem.ordenEnSerie ?? 0)
                }
              ]
            : [];
      setSeriesAsignadas(initialSeries);
      setEtiquetas((editingItem.etiquetas ?? []).join(", "));
      const linkedIds = Array.from(
        new Set([
          ...(editingItem.ministerioId ? [editingItem.ministerioId] : []),
          ...(editingItem.ministerios ?? []).map((m) => m.id)
        ])
      );
      setMinisterioIds(linkedIds);
      setEsPublico(Boolean(editingItem.esPublicoIglesia));
      setSoloLideres(Boolean(editingItem.soloLideres));
    } else {
      setTitulo("");
      setAutor("");
      setDescripcion("");
      setUrlExterna("");
      setCategoria("ESTUDIO_BIBLICO");
      setSeriesAsignadas([]);
      setEtiquetas("");
      setMinisterioIds(ministerioIdDefault ? [ministerioIdDefault] : []);
      setEsPublico(!ministerioIdDefault);
      setSoloLideres(false);
    }
  }, [open, editingItem, ministerioIdDefault, series]);

  const agregarSerie = (id: string) => {
    if (!id) return;
    setSeriesAsignadas((prev) =>
      prev.some((x) => x.serieId === id)
        ? prev
        : [...prev, { serieId: id, ordenLeccion: "0" }]
    );
    setSerieToAdd("");
  };

  const quitarSerie = (id: string) => {
    setSeriesAsignadas((prev) => prev.filter((x) => x.serieId !== id));
  };

  const cambiarOrdenSerie = (id: string, val: string) => {
    setSeriesAsignadas((prev) =>
      prev.map((x) => (x.serieId === id ? { ...x, ordenLeccion: val } : x))
    );
  };

  const handleCrearSerieInline = async () => {
    const nombreLimpio = nuevaSerieNombre.trim();
    if (nombreLimpio.length < 2) {
      setError("Ingresá un nombre de al menos 2 caracteres para la serie.");
      return;
    }
    setGuardandoSerie(true);
    setError(null);
    try {
      const res = await samiWebApi.crearSerieMaterial({
        nombre: nombreLimpio,
        titulo: nombreLimpio,
        orden: 0,
        activa: true,
        ministerioId: ministerioIdDefault || null
      });
      setSeriesLocales((prev) => [...prev, res.serie]);
      setSeriesAsignadas((prev) => [
        ...prev,
        { serieId: res.serie.id, ordenLeccion: "0" }
      ]);
      onSerieCreated?.(res.serie);
      setNuevaSerieNombre("");
      setCreandoSerieInline(false);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo crear la serie."
      );
    } finally {
      setGuardandoSerie(false);
    }
  };

  const toggleMinisterio = (id: string) => {
    setMinisterioIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBasicoInvalid(false);

    if (titulo.trim().length < 2) {
      setBasicoInvalid(true);
      setActiveTab("basico");
      setError("Ingresá un título de al menos 2 caracteres.");
      return;
    }

    const tieneArchivoExistente = Boolean(editingItem?.storagePath);
    if (!file && !urlExterna.trim() && !tieneArchivoExistente) {
      setBasicoInvalid(true);
      setActiveTab("basico");
      setError("Subí un archivo o ingresá un enlace externo.");
      return;
    }

    if (file && file.size > 25 * 1024 * 1024) {
      setBasicoInvalid(true);
      setActiveTab("basico");
      setError("El archivo supera el máximo permitido de 25 MB.");
      return;
    }

    const catMeta =
      CAT_BIBLIOTECA_MAP.get(categoria) ?? CATEGORIAS_BIBLIOTECA_META[0]!;
    const etiquetasArr = etiquetas
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const vis = soloLideres ? "SOLO_LIDERES_CELULA" : "PUBLICO_IGLESIA";
    const alc = esPublico
      ? "GLOBAL_IGLESIA"
      : ministerioIds.length > 0
        ? "MINISTERIO"
        : "CELULAS";
    const seriesPayload = seriesAsignadas.map((s) => ({
      serieId: s.serieId,
      ordenLeccion: Math.max(0, Math.round(Number(s.ordenLeccion) || 0))
    }));
    const seriePrincipal = seriesPayload[0] ?? null;
    const ordenNum = seriePrincipal ? seriePrincipal.ordenLeccion : 0;
    const ministerioPrincipalId = ministerioIds[0] ?? null;

    setSaving(true);
    try {
      let savedMaterial: MaterialItemDto | undefined;
      if (file) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("titulo", titulo.trim());
        fd.append("descripcion", descripcion.trim());
        fd.append("autorNombre", autor.trim());
        fd.append("tipo", catMeta.defaultTipo);
        if (catMeta.defaultTipo === "OTRO") {
          fd.append("tipoPersonalizado", "Recurso ministerial");
        }
        fd.append("categoria", categoria);
        fd.append("visibilidad", vis);
        fd.append("alcance", alc);
        fd.append("esPublicoIglesia", String(esPublico));
        fd.append("soloLideres", String(soloLideres));
        fd.append("ordenEnSerie", String(ordenNum));
        fd.append("series", JSON.stringify(seriesPayload));
        if (seriePrincipal) fd.append("serieId", seriePrincipal.serieId);
        else if (isEditing) fd.append("serieId", "");
        if (ministerioPrincipalId) fd.append("ministerioId", ministerioPrincipalId);
        else if (isEditing) fd.append("ministerioId", "");
        fd.append("ministerioIds", JSON.stringify(ministerioIds));
        fd.append("etiquetas", JSON.stringify(etiquetasArr));
        if (urlExterna.trim()) fd.append("urlExterna", urlExterna.trim());

        if (isEditing && editingItem) {
          const res = await samiWebApi.actualizarMaterial(editingItem.id, fd);
          savedMaterial = res.material;
        } else {
          const res = await samiWebApi.crearMaterial(fd);
          savedMaterial = res.material;
        }
      } else {
        const payload = {
          titulo: titulo.trim(),
          descripcion: descripcion.trim() || null,
          autorNombre: autor.trim() || null,
          tipo: catMeta.defaultTipo,
          tipoPersonalizado:
            catMeta.defaultTipo === "OTRO" ? "Recurso ministerial" : null,
          categoria,
          visibilidad: vis as "SOLO_LIDERES_CELULA" | "PUBLICO_IGLESIA",
          alcance: alc as "GLOBAL_IGLESIA" | "MINISTERIO" | "CELULAS",
          estadoPublicacion: "PUBLICADO" as const,
          ordenEnSerie: ordenNum,
          esPublicoIglesia: esPublico,
          soloLideres,
          serieId: seriePrincipal ? seriePrincipal.serieId : null,
          series: seriesPayload,
          ministerioId: ministerioPrincipalId,
          ministerioIds,
          etiquetas: etiquetasArr,
          ...(urlExterna.trim()
            ? { urlExterna: urlExterna.trim() }
            : isEditing && !editingItem?.storagePath
              ? { urlExterna: null }
              : {})
        };
        if (isEditing && editingItem) {
          const res = await samiWebApi.actualizarMaterial(editingItem.id, payload);
          savedMaterial = res.material;
        } else {
          const res = await samiWebApi.crearMaterial({
            ...payload,
            formato: "ENLACE_EXTERNO"
          });
          savedMaterial = res.material;
        }
      }

      await onSaved(
        isEditing
          ? "Material actualizado correctamente."
          : "Material agregado a la Biblioteca.",
        savedMaterial
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : isEditing
            ? "No se pudo actualizar el material."
            : "No se pudo subir el material."
      );
    } finally {
      setSaving(false);
    }
  };

  const tabItems: Array<{ id: FormTab; label: string; hasError?: boolean }> = [
    { id: "basico", label: "1. Básico", hasError: basicoInvalid },
    { id: "clasificacion", label: "2. Clasificación" },
    { id: "avanzado", label: "3. Avanzado" }
  ];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      stickyLayout
      title={
        isEditing ? "Editar material" : "Subir material a la Biblioteca"
      }
      subtitle={
        isEditing
          ? editingItem?.titulo
          : "PDF, documento, audio, imagen o enlace externo"
      }
      headerExtra={
        <div
          role="tablist"
          aria-label="Pasos del formulario de material"
          className="mt-2 flex gap-1 overflow-x-auto border-b border-[#E6E0D4] no-scrollbar dark:border-[#302B25]"
        >
          {tabItems.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeTab === t.id}
              onClick={() => setActiveTab(t.id)}
              className={`relative inline-flex min-h-[40px] shrink-0 items-center gap-1.5 border-b-2 px-3 text-[13px] font-semibold transition-colors ${
                activeTab === t.id
                  ? "border-[#0F4C5C] text-[#0F4C5C] dark:border-[#7DD3DF] dark:text-[#7DD3DF]"
                  : "border-transparent text-[#6E675C] hover:text-[#1C1A17] dark:text-[#A39C90] dark:hover:text-[#F4F1EA]"
              }`}
            >
              <span>{t.label}</span>
              {t.hasError ? (
                <span
                  aria-label="Hay campos requeridos"
                  className="h-2 w-2 rounded-full bg-rose-600"
                />
              ) : null}
            </button>
          ))}
        </div>
      }
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl border border-[#DDD6C8] px-4 text-sm font-semibold text-[#1C1A17] dark:border-[#342F29] dark:text-[#F4F1EA]"
          >
            Cancelar
          </button>
          <div className="flex items-center gap-2">
            {activeTab !== "avanzado" ? (
              <button
                type="button"
                onClick={() =>
                  setActiveTab(
                    activeTab === "basico" ? "clasificacion" : "avanzado"
                  )
                }
                className="min-h-[44px] rounded-xl border border-[#0F4C5C]/40 px-4 text-sm font-semibold text-[#0F4C5C] dark:border-[#7DD3DF]/40 dark:text-[#7DD3DF]"
              >
                Siguiente
              </button>
            ) : null}
            <button
              type="submit"
              form="material-form-unified"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#0F4C5C] px-5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving
                ? "Guardando..."
                : isEditing
                  ? "Guardar cambios"
                  : "Guardar material"}
            </button>
          </div>
        </div>
      }
    >
      <form
        id="material-form-unified"
        onSubmit={handleSubmit}
        className="space-y-4 pb-2"
      >
        {activeTab === "basico" ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Título <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => {
                  setTitulo(e.target.value);
                  setBasicoInvalid(false);
                }}
                placeholder="Ej. Guía Romanos cap. 8"
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] md:text-[14px] dark:border-[#342F29] dark:bg-[#23201C]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Autor (opcional)
              </label>
              <input
                type="text"
                value={autor}
                onChange={(e) => setAutor(e.target.value)}
                placeholder="Ej. Pr. Martín"
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[16px] md:text-[14px] dark:border-[#342F29] dark:bg-[#23201C]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Descripción (opcional)
              </label>
              <textarea
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Resumen breve de contenido, objetivos o uso sugerido..."
                className="w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] p-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#23201C]"
              />
            </div>

            <div className="space-y-2 rounded-xl border border-[#DDD6C8] bg-[#EFECE4]/60 p-3 dark:border-[#342F29] dark:bg-[#23201C]">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <Upload className="h-4 w-4 text-[#0F4C5C] dark:text-[#7DD3DF]" />
                <span>
                  {isEditing && editingItem?.storagePath
                    ? "Reemplazar archivo (opcional)"
                    : "Subir archivo (PDF, DOCX, Imagen, Audio · máx 25 MB)"}
                </span>
              </label>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp,.mp3,.m4a,.wav,.ogg"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setBasicoInvalid(false);
                }}
                className="block w-full text-xs"
              />
              {isEditing && editingItem?.storagePath && !file ? (
                <p className="text-[11px] text-[#6E675C] dark:text-[#A39C90]">
                  Se conservará el archivo actual ({editingItem.formato}) si no
                  elegís uno nuevo.
                </p>
              ) : null}
              <p className="pt-1 text-[11px] text-[#6E675C] dark:text-[#A39C90]">
                O bien pegá un enlace externo:
              </p>
              <input
                type="url"
                value={urlExterna}
                onChange={(e) => {
                  setUrlExterna(e.target.value);
                  setBasicoInvalid(false);
                }}
                placeholder="https://..."
                className="h-10 w-full rounded-lg border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#1F1D1A]"
              />
            </div>
          </div>
        ) : null}

        {activeTab === "clasificacion" ? (
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Categoría editorial
              </label>
              <select
                value={categoria}
                onChange={(e) =>
                  setCategoria(e.target.value as CategoriaBibliotecaDto)
                }
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#23201C]"
              >
                {CATEGORIAS_BIBLIOTECA_META.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">
                Etiquetas (separadas por coma)
              </label>
              <input
                type="text"
                value={etiquetas}
                onChange={(e) => setEtiquetas(e.target.value)}
                placeholder="fe, familia, liderazgo"
                className="h-11 w-full rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#23201C]"
              />
            </div>

            <p className="text-xs text-[#6E675C] dark:text-[#A39C90]">
              Podés asignar una o varias colecciones/series en la pestaña{" "}
              <button
                type="button"
                onClick={() => setActiveTab("avanzado")}
                className="font-semibold text-[#0F4C5C] underline dark:text-[#7DD3DF]"
              >
                3. Avanzado
              </button>
              .
            </p>
          </div>
        ) : null}

        {activeTab === "avanzado" ? (
          <div className="space-y-4">
            {/* Colecciones y Series (N:M) */}
            <div className="space-y-2.5 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] p-3.5 dark:border-[#342F29] dark:bg-[#23201C]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
                  Colecciones y Series ({seriesAsignadas.length})
                </p>
                <button
                  type="button"
                  onClick={() => setCreandoSerieInline((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C5C] hover:underline dark:text-[#7DD3DF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{creandoSerieInline ? "Cancelar" : "+ Crear serie"}</span>
                </button>
              </div>

              {creandoSerieInline ? (
                <div className="flex items-center gap-2 rounded-lg border border-[#0F4C5C]/30 bg-[#0F4C5C]/5 p-2">
                  <input
                    type="text"
                    value={nuevaSerieNombre}
                    onChange={(e) => setNuevaSerieNombre(e.target.value)}
                    placeholder="Nombre de la nueva serie..."
                    className="h-10 min-w-0 flex-1 rounded-lg border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#1F1D1A]"
                  />
                  <button
                    type="button"
                    disabled={guardandoSerie}
                    onClick={() => void handleCrearSerieInline()}
                    className="inline-flex h-10 shrink-0 items-center rounded-lg bg-[#0F4C5C] px-3 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {guardandoSerie ? "Creando..." : "Crear"}
                  </button>
                </div>
              ) : null}

              <div className="flex items-center gap-2">
                <select
                  aria-label="Agregar a una serie"
                  value={serieToAdd}
                  onChange={(e) => agregarSerie(e.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] px-3 text-[15px] md:text-sm dark:border-[#342F29] dark:bg-[#1F1D1A]"
                >
                  <option value="">Agregar a una colección / serie...</option>
                  {seriesLocales
                    .filter(
                      (s) => !seriesAsignadas.some((x) => x.serieId === s.id)
                    )
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre ?? s.titulo}
                      </option>
                    ))}
                </select>
              </div>

              {seriesAsignadas.length === 0 ? (
                <p className="text-xs text-[#8A8275]">
                  Sin series asignadas. Un material puede pertenecer a varias
                  colecciones a la vez.
                </p>
              ) : (
                <div className="space-y-2">
                  {seriesAsignadas.map((asig) => {
                    const metaSerie = seriesLocales.find(
                      (s) => s.id === asig.serieId
                    );
                    return (
                      <div
                        key={asig.serieId}
                        className="flex items-center gap-2 rounded-lg border border-[#E6E0D4] bg-[#EFECE4]/60 px-3 py-2 dark:border-[#342F29] dark:bg-[#1F1D1A]"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-medium text-[#1C1A17] dark:text-[#F4F1EA]">
                          {metaSerie?.nombre ?? metaSerie?.titulo ?? "Serie"}
                        </span>
                        <label className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-[#6E675C] dark:text-[#A39C90]">
                          <span>Lección</span>
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={asig.ordenLeccion}
                            onChange={(e) =>
                              cambiarOrdenSerie(asig.serieId, e.target.value)
                            }
                            className="h-9 w-16 rounded-lg border border-[#DDD6C8] bg-[#FCFBF8] px-2 text-center text-[13px] tabular-nums dark:border-[#342F29] dark:bg-[#23201C]"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => quitarSerie(asig.serieId)}
                          aria-label="Quitar de esta serie"
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#8C6239] hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-2.5 rounded-xl border border-[#DDD6C8] bg-[#FCFBF8] p-3.5 dark:border-[#342F29] dark:bg-[#23201C]">
              <p className="text-xs font-bold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
                Visibilidad y publicación
              </p>
              <label className="flex min-h-[38px] cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={esPublico}
                  onChange={(e) => setEsPublico(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C5C]"
                />
                <span>
                  Publicar en Biblioteca General (visible para toda la iglesia)
                </span>
              </label>
              <label className="flex min-h-[38px] cursor-pointer items-center gap-2.5 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={soloLideres}
                  onChange={(e) => setSoloLideres(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0F4C5C]"
                />
                <span>
                  Solo Líderes (oculta el material para servidores/miembros)
                </span>
              </label>
            </div>

            {ministeriosGestionables.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#6E675C] dark:text-[#A39C90]">
                  Ministerios vinculados
                </p>
                <p className="text-xs text-[#6E675C] dark:text-[#A39C90]">
                  El material aparecerá en estos ministerios aunque también sea
                  público en la Biblioteca General.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ministeriosGestionables.map((m) => {
                    const checked = ministerioIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMinisterio(m.id)}
                        className={`flex min-h-[42px] items-center justify-between gap-2 rounded-xl border px-3 text-left text-sm font-medium transition-colors ${
                          checked
                            ? "border-[#0F4C5C] bg-[#0F4C5C]/10 text-[#0F4C5C] dark:border-[#7DD3DF] dark:bg-[#0F4C5C]/25 dark:text-[#7DD3DF]"
                            : "border-[#DDD6C8] bg-[#FCFBF8] text-[#1C1A17] dark:border-[#342F29] dark:bg-[#23201C] dark:text-[#F4F1EA]"
                        }`}
                      >
                        <span className="truncate">{m.nombre}</span>
                        {checked ? <Check className="h-4 w-4 shrink-0" /> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}
      </form>
    </BottomSheet>
  );
}
