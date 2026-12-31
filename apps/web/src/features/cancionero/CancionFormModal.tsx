"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Save, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  FormatoAcordesDto,
  TONALIDADES_MUSICALES,
  esLineaDeAcordes
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

export interface CancionFormModalProps {
  open: boolean;
  cancionId?: string | null;
  onClose: () => void;
  onSaved: (cancionId: string) => void;
  onDeleted?: () => void;
}

export function CancionFormModal({
  open,
  cancionId,
  onClose,
  onSaved,
  onDeleted
}: CancionFormModalProps) {
  const queryClient = useQueryClient();
  const esEdicion = Boolean(cancionId);

  const [tabEditor, setTabEditor] = useState<"LETRA" | "ACORDES" | "PREVIEW">(
    "LETRA"
  );
  const [titulo, setTitulo] = useState("");
  const [artista, setArtista] = useState("");
  const [autor, setAutor] = useState("");
  const [tonalidadBase, setTonalidadBase] = useState("");
  const [bpm, setBpm] = useState("");
  const [compas, setCompas] = useState("");
  const [etiquetasTexto, setEtiquetasTexto] = useState("");
  const [urlYoutube, setUrlYoutube] = useState("");
  const [urlSpotify, setUrlSpotify] = useState("");
  const [notas, setNotas] = useState("");
  const [letraLimpia, setLetraLimpia] = useState("");
  const [letraConAcordes, setLetraConAcordes] = useState("");
  const [formatoAcordes, setFormatoAcordes] =
    useState<FormatoAcordesDto>("LINEAS");
  const [guardando, setGuardando] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detalleQuery = useQuery({
    queryKey: samiQueryKeys.cancioneroDetalle(cancionId ?? "new"),
    queryFn: () => samiWebApi.obtenerCancion(cancionId!),
    enabled: open && Boolean(cancionId)
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    setTabEditor("LETRA");
    if (!cancionId) {
      setTitulo("");
      setArtista("");
      setAutor("");
      setTonalidadBase("");
      setBpm("");
      setCompas("");
      setEtiquetasTexto("");
      setUrlYoutube("");
      setUrlSpotify("");
      setNotas("");
      setLetraLimpia("");
      setLetraConAcordes("");
      setFormatoAcordes("LINEAS");
      return;
    }
    const c = detalleQuery.data;
    if (!c) return;
    setTitulo(c.titulo);
    setArtista(c.artista ?? "");
    setAutor(c.autor ?? "");
    setTonalidadBase(c.tonalidadBase ?? "");
    setBpm(c.bpm ? String(c.bpm) : "");
    setCompas(c.compas ?? "");
    setEtiquetasTexto(c.etiquetas.join(", "));
    setUrlYoutube(c.urlYoutube ?? "");
    setUrlSpotify(c.urlSpotify ?? "");
    setNotas(c.notas ?? "");
    setLetraLimpia(c.letraLimpia ?? "");
    setLetraConAcordes(c.letraConAcordes ?? "");
    setFormatoAcordes(c.formatoAcordes);
  }, [open, cancionId, detalleQuery.data]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) {
      setError("Ingresá el título de la canción.");
      return;
    }
    setGuardando(true);
    setError(null);

    const etiquetas = etiquetasTexto
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const bpmNum = bpm.trim() ? Number(bpm.trim()) : null;
    if (bpmNum !== null && (!Number.isInteger(bpmNum) || bpmNum < 1 || bpmNum > 400)) {
      setError("El BPM debe ser un número entero entre 1 y 400.");
      setGuardando(false);
      return;
    }

    const payload = {
      titulo: titulo.trim(),
      artista: artista.trim() || null,
      autor: autor.trim() || null,
      tonalidadBase: tonalidadBase.trim() || null,
      bpm: bpmNum,
      compas: compas.trim() || null,
      etiquetas,
      urlYoutube: urlYoutube.trim() || null,
      urlSpotify: urlSpotify.trim() || null,
      notas: notas.trim() || null,
      letraLimpia,
      letraConAcordes: letraConAcordes.trim() ? letraConAcordes : null,
      formatoAcordes
    };

    try {
      const saved = esEdicion && cancionId
        ? await samiWebApi.actualizarCancion(cancionId, payload)
        : await samiWebApi.crearCancion(payload);

      await queryClient.invalidateQueries({
        queryKey: samiQueryKeys.cancioneroRoot()
      });
      await queryClient.invalidateQueries({
        queryKey: samiQueryKeys.detalleTurnosRoot()
      });
      onSaved(saved.id);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo guardar la canción. Revisá los campos e intentá nuevamente."
      );
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async () => {
    if (!cancionId) return;
    const confirmar = window.confirm(
      `¿Quitar "${titulo}" del cancionero activo?`
    );
    if (!confirmar) return;
    setEliminando(true);
    setError(null);
    try {
      await samiWebApi.eliminarCancion(cancionId);
      await queryClient.invalidateQueries({
        queryKey: samiQueryKeys.cancioneroRoot()
      });
      onDeleted?.();
      onClose();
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1B18]/60 p-0 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={esEdicion ? "Editar canción" : "Nueva canción"}
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full flex-col overflow-hidden bg-[#FCFAF6] text-[#1C1B18] sm:h-[90vh] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-[#DCD8CE] dark:bg-[#171918] dark:text-[#F3F2EE] dark:sm:border-[#2B2E2C]"
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[#E6E3DC] bg-white px-4 py-3.5 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <h2 className="text-lg font-bold tracking-tight">
            {esEdicion ? "Editar canción" : "Nueva canción"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6">
          {esEdicion && detalleQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center gap-2 text-sm text-[#6E6B63]">
              <Loader2 className="h-5 w-5 animate-spin text-[#005A70]" />
              <span>Cargando datos...</span>
            </div>
          ) : (
            <>
              {error ? (
                <div className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3.5 py-2.5 text-sm text-[#991B1B]">
                  {error}
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Título *
                  </span>
                  <input
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej. A Ti el Alfa y la Omega"
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Artista / Intérprete
                  </span>
                  <input
                    type="text"
                    value={artista}
                    onChange={(e) => setArtista(e.target.value)}
                    placeholder="Opcional"
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Autor / Compositor
                  </span>
                  <input
                    type="text"
                    value={autor}
                    onChange={(e) => setAutor(e.target.value)}
                    placeholder="Opcional"
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                      Tono base
                    </span>
                    <select
                      value={tonalidadBase}
                      onChange={(e) => setTonalidadBase(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-2 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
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
                    <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                      BPM
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={400}
                      value={bpm}
                      onChange={(e) => setBpm(e.target.value)}
                      placeholder="72"
                      className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] tabular-nums sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                      Compás
                    </span>
                    <input
                      type="text"
                      value={compas}
                      onChange={(e) => setCompas(e.target.value)}
                      placeholder="4/4"
                      className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] tabular-nums sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                    />
                  </label>
                </div>

                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Etiquetas (separadas por coma)
                  </span>
                  <input
                    type="text"
                    value={etiquetasTexto}
                    onChange={(e) => setEtiquetasTexto(e.target.value)}
                    placeholder="Adoración, Himno, Santa Cena"
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>
              </div>

              {/* Pestañas de letra y acordes */}
              <div className="space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-0.5 dark:border-[#3A3E3C] dark:bg-[#242725]">
                    {(
                      [
                        { id: "LETRA", label: "Letra limpia" },
                        { id: "ACORDES", label: "Acordes" },
                        { id: "PREVIEW", label: "Vista previa" }
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTabEditor(t.id)}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                          tabEditor === t.id
                            ? "bg-white text-[#005A70] shadow-sm dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                            : "text-[#6E6B63] dark:text-[#9E9B93]"
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {tabEditor === "ACORDES" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={formatoAcordes}
                        onChange={(e) =>
                          setFormatoAcordes(e.target.value as FormatoAcordesDto)
                        }
                        className="min-h-[36px] rounded-lg border border-[#DCD8CE] bg-white px-2 text-xs font-medium dark:border-[#3A3E3C] dark:bg-[#242725]"
                      >
                        <option value="LINEAS">Sobre línea (Word/LaCuerda)</option>
                        <option value="CHORDPRO">ChordPro ([G])</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!letraLimpia.trim()) return;
                          setLetraConAcordes(letraLimpia);
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copiar desde letra limpia</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                {tabEditor === "LETRA" ? (
                  <textarea
                    rows={10}
                    value={letraLimpia}
                    onChange={(e) => setLetraLimpia(e.target.value)}
                    placeholder="Pegá la letra limpia lista para proyectar..."
                    className="w-full rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] p-3 text-[16px] leading-relaxed sm:text-sm dark:border-[#3A3E3C] dark:bg-[#171918]"
                  />
                ) : tabEditor === "ACORDES" ? (
                  <textarea
                    rows={10}
                    value={letraConAcordes}
                    onChange={(e) => setLetraConAcordes(e.target.value)}
                    placeholder="Pegá acordes sobre línea o formato ChordPro ([G]Santo [D/F#]es)..."
                    className="w-full rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] p-3 font-mono text-[14px] leading-relaxed dark:border-[#3A3E3C] dark:bg-[#171918]"
                  />
                ) : (
                  <div className="max-h-72 overflow-auto rounded-xl border border-[#EFECE6] bg-[#FCFAF6] p-3 font-mono text-xs leading-relaxed dark:border-[#2B2E2C] dark:bg-[#171918]">
                    {(letraConAcordes || letraLimpia || "Sin contenido aún.")
                      .split("\n")
                      .map((l, i) => (
                        <div
                          key={i}
                          className={
                            formatoAcordes === "LINEAS" && esLineaDeAcordes(l)
                              ? "font-bold text-[#005A70] dark:text-[#67C6D4]"
                              : ""
                          }
                        >
                          {l || " "}
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Enlace YouTube
                  </span>
                  <input
                    type="url"
                    value={urlYoutube}
                    onChange={(e) => setUrlYoutube(e.target.value)}
                    placeholder="https://youtube.com/..."
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Enlace Spotify
                  </span>
                  <input
                    type="url"
                    value={urlSpotify}
                    onChange={(e) => setUrlSpotify(e.target.value)}
                    placeholder="https://open.spotify.com/..."
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>

                <label className="space-y-1 sm:col-span-2">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Notas técnicas (teclado, sonido, arreglos)
                  </span>
                  <textarea
                    rows={3}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    placeholder="Ej. Pad cálido Prog A 41, entrar suave en piano"
                    className="w-full rounded-xl border border-[#DCD8CE] bg-white p-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D]"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#E6E3DC] bg-white px-4 py-3 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div>
            {esEdicion ? (
              <button
                type="button"
                disabled={eliminando || guardando}
                onClick={() => void handleEliminar()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3.5 text-xs font-semibold text-[#A82020] hover:bg-[#FADADA] disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{eliminando ? "Quitando..." : "Quitar"}</span>
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-[#DCD8CE] bg-white px-4 text-xs font-semibold text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || eliminando}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {guardando ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>{guardando ? "Guardando..." : "Guardar canción"}</span>
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
