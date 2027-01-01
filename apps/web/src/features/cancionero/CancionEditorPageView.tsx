"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  ListMusic,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Wand2
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  FormatoAcordesDto,
  TONALIDADES_MUSICALES,
  transponerTexto,
  transponerTonalidad
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { ChartAcordesRenderer } from "./ChartAcordesRenderer";

export interface CancionEditorPageViewProps {
  cancionId?: string | null;
}

interface SnapshotFormulario {
  titulo: string;
  artista: string;
  autor: string;
  tonalidadBase: string;
  bpm: string;
  compas: string;
  etiquetasTexto: string;
  urlYoutube: string;
  urlSpotify: string;
  notas: string;
  letraLimpia: string;
  letraConAcordes: string;
  formatoAcordes: FormatoAcordesDto;
}

const EMPTY_SNAPSHOT: SnapshotFormulario = {
  titulo: "",
  artista: "",
  autor: "",
  tonalidadBase: "",
  bpm: "",
  compas: "",
  etiquetasTexto: "",
  urlYoutube: "",
  urlSpotify: "",
  notas: "",
  letraLimpia: "",
  letraConAcordes: "",
  formatoAcordes: "LINEAS"
};

function serializeSnapshot(s: SnapshotFormulario): string {
  return JSON.stringify(s);
}

export function CancionEditorPageView({ cancionId }: CancionEditorPageViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const esEdicion = Boolean(cancionId);
  const fromRaw = searchParams.get("from");
  const rutaVolver =
    fromRaw && fromRaw.startsWith("/") && !fromRaw.startsWith("//")
      ? fromRaw
      : "/biblioteca?tab=cancionero";

  const [form, setForm] = useState<SnapshotFormulario>(EMPTY_SNAPSHOT);
  const [baseline, setBaseline] = useState<string>(
    serializeSnapshot(EMPTY_SNAPSHOT)
  );

  // Tabs desktop (>= lg) y mobile (< lg)
  const [desktopTab, setDesktopTab] = useState<"DATOS" | "EDITOR">(
    esEdicion ? "EDITOR" : "DATOS"
  );
  const [mobileTab, setMobileTab] = useState<
    "DATOS" | "LETRA" | "ACORDES" | "PREVIEW"
  >(esEdicion ? "ACORDES" : "DATOS");

  const [deltaPreview, setDeltaPreview] = useState(0);
  const [fontSizePreview, setFontSizePreview] = useState(13);

  // Selector lateral rápido de canciones
  const [sidebarAbierta, setSidebarAbierta] = useState(true);
  const [sheetSelectorAbierto, setSheetSelectorAbierto] = useState(false);
  const [busquedaLista, setBusquedaLista] = useState("");
  const qLista = useDebounce(busquedaLista, 220);

  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toastOk, setToastOk] = useState<string | null>(null);

  const permisosQuery = useQuery({
    queryKey: samiQueryKeys.cancioneroLista({ page: 1, limit: 1 }),
    queryFn: () => samiWebApi.listarCanciones({ page: 1, limit: 1 })
  });
  const puedeEditar = permisosQuery.data?.puedeEditar ?? false;

  const listaQuery = useQuery({
    queryKey: samiQueryKeys.cancioneroLista({
      q: qLista.trim() || undefined,
      page: 1,
      limit: 60
    }),
    queryFn: () =>
      samiWebApi.listarCanciones({
        q: qLista.trim() || undefined,
        page: 1,
        limit: 60
      })
  });

  const detalleQuery = useQuery({
    queryKey: samiQueryKeys.cancioneroDetalle(cancionId ?? "new"),
    queryFn: () => samiWebApi.obtenerCancion(cancionId!),
    enabled: Boolean(cancionId)
  });

  useEffect(() => {
    setError(null);
    setToastOk(null);
    setDeltaPreview(0);
    if (!cancionId) {
      setForm(EMPTY_SNAPSHOT);
      setBaseline(serializeSnapshot(EMPTY_SNAPSHOT));
      return;
    }
    const c = detalleQuery.data;
    if (!c) return;
    const loaded: SnapshotFormulario = {
      titulo: c.titulo,
      artista: c.artista ?? "",
      autor: c.autor ?? "",
      tonalidadBase: c.tonalidadBase ?? "",
      bpm: c.bpm ? String(c.bpm) : "",
      compas: c.compas ?? "",
      etiquetasTexto: c.etiquetas.join(", "),
      urlYoutube: c.urlYoutube ?? "",
      urlSpotify: c.urlSpotify ?? "",
      notas: c.notas ?? "",
      letraLimpia: c.letraLimpia ?? "",
      letraConAcordes: c.letraConAcordes ?? "",
      formatoAcordes: c.formatoAcordes
    };
    setForm(loaded);
    setBaseline(serializeSnapshot(loaded));
  }, [cancionId, detalleQuery.data]);

  const hayCambiosSinGuardar = useMemo(
    () => serializeSnapshot(form) !== baseline,
    [form, baseline]
  );

  useEffect(() => {
    if (!toastOk) return;
    const t = window.setTimeout(() => setToastOk(null), 3000);
    return () => window.clearTimeout(t);
  }, [toastOk]);

  // Aviso nativo al cerrar/recargar pestaña con cambios sin guardar
  useEffect(() => {
    if (!hayCambiosSinGuardar) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [hayCambiosSinGuardar]);

  const confirmarSalidaSiSucio = useCallback((): boolean => {
    if (!hayCambiosSinGuardar) return true;
    return window.confirm(
      "Tenés cambios sin guardar en esta canción. ¿Querés salir igual?"
    );
  }, [hayCambiosSinGuardar]);

  const guardar = useCallback(async () => {
    if (!puedeEditar) return;
    if (!form.titulo.trim()) {
      setError("Ingresá el título de la canción.");
      setDesktopTab("DATOS");
      setMobileTab("DATOS");
      return;
    }

    const bpmNum = form.bpm.trim() ? Number(form.bpm.trim()) : null;
    if (
      bpmNum !== null &&
      (!Number.isInteger(bpmNum) || bpmNum < 1 || bpmNum > 400)
    ) {
      setError("El BPM debe ser un número entero entre 1 y 400.");
      setDesktopTab("DATOS");
      setMobileTab("DATOS");
      return;
    }

    setGuardando(true);
    setError(null);
    setToastOk(null);

    const etiquetas = form.etiquetasTexto
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      titulo: form.titulo.trim(),
      artista: form.artista.trim() || null,
      autor: form.autor.trim() || null,
      tonalidadBase: form.tonalidadBase.trim() || null,
      bpm: bpmNum,
      compas: form.compas.trim() || null,
      etiquetas,
      urlYoutube: form.urlYoutube.trim() || null,
      urlSpotify: form.urlSpotify.trim() || null,
      notas: form.notas.trim() || null,
      letraLimpia: form.letraLimpia,
      letraConAcordes:
        form.letraConAcordes.trim().length > 0 ? form.letraConAcordes : null,
      formatoAcordes: form.formatoAcordes
    };

    try {
      const saved =
        esEdicion && cancionId
          ? await samiWebApi.actualizarCancion(cancionId, payload)
          : await samiWebApi.crearCancion(payload);

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.cancioneroRoot()
        }),
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.detalleTurnosRoot()
        })
      ]);

      setBaseline(serializeSnapshot(form));
      setToastOk("Canción guardada correctamente.");

      if (!esEdicion) {
        const qs = fromRaw ? `?from=${encodeURIComponent(fromRaw)}` : "";
        router.replace(
          `/biblioteca/cancionero/${encodeURIComponent(saved.id)}${qs}`
        );
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo guardar la canción. Revisá los campos e intentá nuevamente."
      );
    } finally {
      setGuardando(false);
    }
  }, [cancionId, esEdicion, form, fromRaw, puedeEditar, queryClient, router]);

  // Atajo Ctrl+S / Cmd+S en desktop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (puedeEditar && !guardando) {
          void guardar();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [guardar, guardando, puedeEditar]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void guardar();
  };

  const handleEliminar = async () => {
    if (!cancionId || !puedeEditar) return;
    if (
      !window.confirm(
        `¿Quitar "${form.titulo || "esta canción"}" del cancionero activo?`
      )
    ) {
      return;
    }
    setEliminando(true);
    setError(null);
    try {
      await samiWebApi.eliminarCancion(cancionId);
      await queryClient.invalidateQueries({
        queryKey: samiQueryKeys.cancioneroRoot()
      });
      router.push(rutaVolver);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar la canción."
      );
    } finally {
      setEliminando(false);
    }
  };

  const navegarACancion = (id: string) => {
    if (id === cancionId) {
      setSheetSelectorAbierto(false);
      return;
    }
    if (!confirmarSalidaSiSucio()) return;
    setSheetSelectorAbierto(false);
    const qs = fromRaw ? `?from=${encodeURIComponent(fromRaw)}` : "";
    router.push(`/biblioteca/cancionero/${encodeURIComponent(id)}${qs}`);
  };

  const textoChartBase = form.letraConAcordes || form.letraLimpia;
  const chartPreviewTranspuesto = useMemo(() => {
    if (!textoChartBase) return "";
    if (!form.letraConAcordes || deltaPreview === 0) return textoChartBase;
    return transponerTexto(textoChartBase, deltaPreview, {
      formato: form.formatoAcordes,
      tonalidadBase: form.tonalidadBase || undefined
    });
  }, [
    deltaPreview,
    form.formatoAcordes,
    form.letraConAcordes,
    form.tonalidadBase,
    textoChartBase
  ]);

  const tonoPreviewLabel = useMemo(() => {
    if (!form.tonalidadBase) {
      return deltaPreview === 0
        ? "Original"
        : `${deltaPreview > 0 ? `+${deltaPreview}` : deltaPreview} st`;
    }
    return (
      transponerTonalidad(form.tonalidadBase, deltaPreview) ??
      form.tonalidadBase
    );
  }, [deltaPreview, form.tonalidadBase]);

  const listaCancionesItems = listaQuery.data?.items ?? [];

  const renderListaCanciones = () => (
    <div className="space-y-2.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
          aria-hidden="true"
        />
        <input
          type="search"
          value={busquedaLista}
          onChange={(e) => setBusquedaLista(e.target.value)}
          placeholder="Buscar canción..."
          className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] pl-9 pr-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none sm:text-xs"
        />
      </div>

      {listaQuery.isLoading ? (
        <div className="flex items-center justify-center py-6 text-xs text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#005A70]" />
          Cargando canciones...
        </div>
      ) : listaCancionesItems.length === 0 ? (
        <p className="px-2 py-4 text-center text-xs text-[var(--text-muted)]">
          Sin resultados para esa búsqueda.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          {listaCancionesItems.map((item) => {
            const activa = item.id === cancionId;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => navegarACancion(item.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between gap-2 px-3 py-2 text-left transition ${
                    activa
                      ? "bg-[#E6F2F4]/70 text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                      : "hover:bg-[var(--surface-soft)]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold leading-tight">
                      {item.titulo}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.artista || item.autor || "Sin artista"}
                      {item.tonalidadBase ? ` · ${item.tonalidadBase}` : ""}
                    </p>
                    {item.coincidenciaEn === "LETRA" &&
                    item.extractoCoincidencia ? (
                      <p className="mt-0.5 line-clamp-1 text-[10.5px] italic text-[var(--text-muted)]">
                        {item.extractoCoincidencia}
                      </p>
                    ) : null}
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const renderCamposDatos = () => (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
      <label className="space-y-1 sm:col-span-2">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Título *
        </span>
        <input
          type="text"
          required
          disabled={!puedeEditar}
          value={form.titulo}
          onChange={(e) => setForm((p) => ({ ...p, titulo: e.target.value }))}
          placeholder="Ej. A Ti el Alfa y la Omega"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <label className="space-y-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Artista / Intérprete
        </span>
        <input
          type="text"
          disabled={!puedeEditar}
          value={form.artista}
          onChange={(e) => setForm((p) => ({ ...p, artista: e.target.value }))}
          placeholder="Opcional"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <label className="space-y-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Autor / Compositor
        </span>
        <input
          type="text"
          disabled={!puedeEditar}
          value={form.autor}
          onChange={(e) => setForm((p) => ({ ...p, autor: e.target.value }))}
          placeholder="Opcional"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <div className="grid grid-cols-3 gap-2.5 sm:col-span-2">
        <label className="space-y-1">
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            Tono base
          </span>
          <select
            disabled={!puedeEditar}
            value={form.tonalidadBase}
            onChange={(e) =>
              setForm((p) => ({ ...p, tonalidadBase: e.target.value }))
            }
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
          >
            <option value="">Sin definir</option>
            {TONALIDADES_MUSICALES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            BPM
          </span>
          <input
            type="number"
            min={1}
            max={400}
            disabled={!puedeEditar}
            value={form.bpm}
            onChange={(e) => setForm((p) => ({ ...p, bpm: e.target.value }))}
            placeholder="72"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums text-[var(--text)] disabled:opacity-70 sm:text-sm"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-semibold text-[var(--text-muted)]">
            Compás
          </span>
          <input
            type="text"
            disabled={!puedeEditar}
            value={form.compas}
            onChange={(e) => setForm((p) => ({ ...p, compas: e.target.value }))}
            placeholder="4/4"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] tabular-nums text-[var(--text)] disabled:opacity-70 sm:text-sm"
          />
        </label>
      </div>

      <label className="space-y-1 sm:col-span-2">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Etiquetas (separadas por coma)
        </span>
        <input
          type="text"
          disabled={!puedeEditar}
          value={form.etiquetasTexto}
          onChange={(e) =>
            setForm((p) => ({ ...p, etiquetasTexto: e.target.value }))
          }
          placeholder="Adoración, Himno, Santa Cena"
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <label className="space-y-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Enlace YouTube
        </span>
        <input
          type="url"
          disabled={!puedeEditar}
          value={form.urlYoutube}
          onChange={(e) =>
            setForm((p) => ({ ...p, urlYoutube: e.target.value }))
          }
          placeholder="https://youtube.com/..."
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <label className="space-y-1">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Enlace Spotify
        </span>
        <input
          type="url"
          disabled={!puedeEditar}
          value={form.urlSpotify}
          onChange={(e) =>
            setForm((p) => ({ ...p, urlSpotify: e.target.value }))
          }
          placeholder="https://open.spotify.com/..."
          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>

      <label className="space-y-1 sm:col-span-2">
        <span className="text-xs font-semibold text-[var(--text-muted)]">
          Notas técnicas (teclado, sonido, arreglos)
        </span>
        <textarea
          rows={3}
          disabled={!puedeEditar}
          value={form.notas}
          onChange={(e) => setForm((p) => ({ ...p, notas: e.target.value }))}
          placeholder="Ej. Pad cálido Prog A 41, entrar suave en piano"
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-[16px] text-[var(--text)] disabled:opacity-70 sm:text-sm"
        />
      </label>
    </div>
  );

  const renderHerramientasAcordes = () => (
    <div className="flex flex-wrap items-center gap-2">
      <select
        disabled={!puedeEditar}
        value={form.formatoAcordes}
        onChange={(e) =>
          setForm((p) => ({
            ...p,
            formatoAcordes: e.target.value as FormatoAcordesDto
          }))
        }
        className="min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)]"
      >
        <option value="LINEAS">Sobre línea (Word/LaCuerda)</option>
        <option value="CHORDPRO">ChordPro ([G])</option>
      </select>

      {puedeEditar ? (
        <>
          <button
            type="button"
            onClick={() => {
              if (!form.letraLimpia.trim()) return;
              setForm((p) => ({ ...p, letraConAcordes: p.letraLimpia }));
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 text-xs font-semibold text-[#005A70] hover:opacity-90 dark:text-[#7DD3DF]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copiar desde letra limpia</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setForm((p) => ({
                ...p,
                letraConAcordes: p.letraConAcordes.replace(/\t/g, "    ")
              }));
            }}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 text-xs font-semibold text-[var(--text)] hover:opacity-90"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>Normalizar tabs (→ espacios)</span>
          </button>
        </>
      ) : null}
    </div>
  );

  const renderPreviewCard = () => (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-soft)]/70 px-3 py-2">
        <span className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
          Vista previa en vivo
        </span>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 tabular-nums">
            <button
              type="button"
              aria-label="Bajar medio tono en vista previa"
              onClick={() => setDeltaPreview((d) => d - 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-[var(--surface-soft)]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[44px] px-1 text-center text-xs font-bold text-[#005A70] dark:text-[#67C6D4]">
              {tonoPreviewLabel}
            </span>
            <button
              type="button"
              aria-label="Subir medio tono en vista previa"
              onClick={() => setDeltaPreview((d) => d + 1)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-[var(--surface-soft)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            {deltaPreview !== 0 ? (
              <button
                type="button"
                aria-label="Restaurar tono original"
                onClick={() => setDeltaPreview(0)}
                className="inline-flex h-8 items-center justify-center rounded-md border-l border-[var(--border)] px-2 text-[11px] font-semibold text-[var(--text-muted)]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            ) : null}
          </div>

          <div className="inline-flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 tabular-nums">
            <button
              type="button"
              onClick={() => setFontSizePreview((s) => Math.max(11, s - 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold hover:bg-[var(--surface-soft)]"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() => setFontSizePreview((s) => Math.min(20, s + 1))}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold hover:bg-[var(--surface-soft)]"
            >
              A+
            </button>
          </div>
        </div>
      </div>

      <div className="min-h-[280px] flex-1 overflow-auto bg-[var(--surface)]">
        <ChartAcordesRenderer
          texto={chartPreviewTranspuesto}
          formato={form.formatoAcordes}
          modo={form.letraConAcordes ? "ACORDES" : "LETRA"}
          fontSize={fontSizePreview}
          emptyMessage="Cargá acordes o letra para ver la alineación 1:1 en vivo."
        />
      </div>
    </div>
  );

  if (esEdicion && detalleQuery.isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-[var(--text-muted)]">
        <Loader2 className="h-5 w-5 animate-spin text-[#005A70]" />
        <span>Cargando Acordes o Charts</span>
      </div>
    );
  }

  if (esEdicion && (detalleQuery.isError || !detalleQuery.data)) {
    return (
      <div className="mx-auto max-w-xl space-y-4 py-10">
        <div className="rounded-2xl border border-[#F4C2C2] bg-[#FDECEC] p-5 text-sm text-[#991B1B]">
          No encontramos la canción solicitada o no tenés acceso.
        </div>
        <button
          type="button"
          onClick={() => router.push(rutaVolver)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver al Cancionero</span>
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="w-full min-w-0 space-y-4 pb-10">
      {/* Cabecera sticky */}
      <header className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border)] bg-[var(--background)]/95 px-4 py-3 backdrop-blur-sm md:-mx-6 md:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (!confirmarSalidaSiSucio()) return;
              router.push(rutaVolver);
            }}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Volver</span>
          </button>

          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-bold tracking-tight text-[var(--text)] sm:text-lg">
              {form.titulo.trim() || (esEdicion ? "Editar canción" : "Nueva canción")}
            </h1>
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  !puedeEditar
                    ? "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                    : hayCambiosSinGuardar
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                      : "bg-[#E6F4EC] text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                }`}
              >
                {!puedeEditar
                  ? "Solo lectura"
                  : hayCambiosSinGuardar
                    ? "Cambios sin guardar"
                    : "Sin cambios"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (window.matchMedia("(min-width: 1280px)").matches) {
                setSidebarAbierta((v) => !v);
              } else {
                setSheetSelectorAbierto(true);
              }
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] hover:bg-[var(--surface-soft)]"
          >
            <ListMusic className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
            <span className="hidden sm:inline">Cambiar canción</span>
          </button>

          {esEdicion && puedeEditar ? (
            <button
              type="button"
              disabled={eliminando || guardando}
              onClick={() => void handleEliminar()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3 text-xs font-semibold text-[#A82020] hover:bg-[#FADADA] disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {eliminando ? "Quitando..." : "Quitar"}
              </span>
            </button>
          ) : null}

          {puedeEditar ? (
            <button
              type="submit"
              disabled={guardando || eliminando}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {guardando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{guardando ? "Guardando..." : "Guardar canción"}</span>
            </button>
          ) : null}
        </div>
      </header>

      {!puedeEditar && permisosQuery.isSuccess ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-xs text-[var(--text-muted)]">
          Tenés acceso de <strong>solo lectura</strong> al Cancionero. Pedile a un pastor o líder de ministerio si necesitás editar esta canción.
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#991B1B]"
        >
          {error}
        </div>
      ) : null}

      {toastOk ? (
        <div
          role="status"
          className="rounded-xl border border-[#BBE0C9] bg-[#E6F4EC] px-4 py-2.5 text-sm font-medium text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
        >
          {toastOk}
        </div>
      ) : null}

      <div className="flex items-start gap-5">
        {/* Selector lateral en pantallas >= xl */}
        {sidebarAbierta ? (
          <aside className="sticky top-[80px] hidden w-72 shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 xl:block">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Repertorio ({listaQuery.data?.total ?? 0})
            </p>
            <div className="max-h-[calc(100dvh-180px)] overflow-y-auto pr-1">
              {renderListaCanciones()}
            </div>
          </aside>
        ) : null}

        {/* Área principal */}
        <div className="min-w-0 flex-1 space-y-4">
          {/* Desktop (>= lg): 2 tabs amplios (Datos y Notas | Letra y Acordes side-by-side 50/50) */}
          <div className="hidden space-y-4 lg:block">
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1">
              {(
                [
                  { id: "EDITOR", label: "Letra y Acordes" },
                  { id: "DATOS", label: "Datos y Notas" }
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDesktopTab(t.id)}
                  className={`min-h-[38px] rounded-lg px-4 text-xs font-semibold transition ${
                    desktopTab === t.id
                      ? "bg-[var(--surface)] text-[#005A70] shadow-sm dark:text-[#67C6D4]"
                      : "text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {desktopTab === "DATOS" ? (
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
                {renderCamposDatos()}
              </section>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                  {renderHerramientasAcordes()}
                  <span className="text-[11.5px] text-[var(--text-muted)]">
                    Tip: usá Ctrl+S para guardar rápido
                  </span>
                </div>

                {/* Vista dividida 50% / 50% */}
                <div className="grid grid-cols-2 items-stretch gap-4">
                  <div className="flex flex-col space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                    <label className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Acordes / Chart (monoespaciado 1:1)
                    </label>
                    <textarea
                      rows={20}
                      disabled={!puedeEditar}
                      spellCheck={false}
                      autoCorrect="off"
                      autoCapitalize="off"
                      value={form.letraConAcordes}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          letraConAcordes: e.target.value
                        }))
                      }
                      placeholder="Pegá acordes sobre línea o formato ChordPro ([G]Santo [D/F#]es)..."
                      className="min-h-[420px] flex-1 overflow-x-auto whitespace-pre rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-[13px] leading-[1.48] text-[var(--text)] focus:border-[#005A70] focus:outline-none disabled:opacity-75"
                      style={{
                        fontVariantLigatures: "none",
                        fontFeatureSettings: '"liga" 0, "calt" 0',
                        tabSize: 4
                      }}
                    />
                  </div>

                  {renderPreviewCard()}
                </div>

                <section className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <label className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Letra limpia (solo proyección)
                  </label>
                  <textarea
                    rows={8}
                    disabled={!puedeEditar}
                    value={form.letraLimpia}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, letraLimpia: e.target.value }))
                    }
                    placeholder="Pegá la letra limpia lista para proyectar..."
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-sm leading-relaxed text-[var(--text)] focus:border-[#005A70] focus:outline-none disabled:opacity-75"
                  />
                </section>
              </div>
            )}
          </div>

          {/* Mobile (< lg): 4 subpestañas limpias a 100% ancho */}
          <div className="space-y-3 lg:hidden">
            <div
              data-horizontal-scroll="true"
              className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5 [touch-action:pan-x_pan-y]"
            >
              {(
                [
                  { id: "DATOS", label: "Datos" },
                  { id: "LETRA", label: "Letra limpia" },
                  { id: "ACORDES", label: "Acordes" },
                  { id: "PREVIEW", label: "Vista previa" }
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMobileTab(t.id)}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3.5 text-[13px] font-semibold transition ${
                    mobileTab === t.id
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {mobileTab === "DATOS" ? (
              <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                {renderCamposDatos()}
              </section>
            ) : mobileTab === "LETRA" ? (
              <section className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <label className="text-xs font-bold uppercase tracking-wide text-[var(--text-muted)]">
                  Letra limpia
                </label>
                <textarea
                  rows={14}
                  disabled={!puedeEditar}
                  value={form.letraLimpia}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, letraLimpia: e.target.value }))
                  }
                  placeholder="Pegá la letra limpia lista para proyectar..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[16px] leading-relaxed text-[var(--text)]"
                />
              </section>
            ) : mobileTab === "ACORDES" ? (
              <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                {renderHerramientasAcordes()}
                <textarea
                  rows={14}
                  disabled={!puedeEditar}
                  spellCheck={false}
                  autoCorrect="off"
                  autoCapitalize="off"
                  value={form.letraConAcordes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      letraConAcordes: e.target.value
                    }))
                  }
                  placeholder="Pegá acordes sobre línea o formato ChordPro ([G]Santo [D/F#]es)..."
                  className="w-full overflow-x-auto whitespace-pre rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 font-mono text-[16px] leading-[1.48] text-[var(--text)]"
                  style={{
                    fontVariantLigatures: "none",
                    fontFeatureSettings: '"liga" 0, "calt" 0',
                    tabSize: 4
                  }}
                />
              </section>
            ) : (
              renderPreviewCard()
            )}
          </div>
        </div>
      </div>

      {/* BottomSheet selector rápido de canciones para laptop/mobile */}
      <BottomSheet
        open={sheetSelectorAbierto}
        title="Cambiar canción"
        subtitle="Saltá rápido a otra canción del repertorio"
        onClose={() => setSheetSelectorAbierto(false)}
      >
        {renderListaCanciones()}
      </BottomSheet>
    </form>
  );
}
