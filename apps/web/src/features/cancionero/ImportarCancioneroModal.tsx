"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  FileJson,
  Loader2,
  Upload,
  X
} from "lucide-react";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ModoDuplicadoImportacionDto,
  detectarYParsearImportCanciones
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

const CHUNK_SIZE = 50;

export interface ImportarCancioneroModalProps {
  open: boolean;
  onClose: () => void;
  onImported?: () => void;
}

export function ImportarCancioneroModal({
  open,
  onClose,
  onImported
}: ImportarCancioneroModalProps) {
  const queryClient = useQueryClient();
  const [paso, setPaso] = useState<1 | 2 | 3>(1);
  const [nombreArchivo, setNombreArchivo] = useState<string | null>(null);
  const [rawJson, setRawJson] = useState<unknown>(null);
  const [etiquetarHimnos, setEtiquetarHimnos] = useState(true);
  const [modoDuplicados, setModoDuplicados] =
    useState<ModoDuplicadoImportacionDto>("COMPLETAR_VACIOS");
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);

  const [procesando, setProcesando] = useState(false);
  const [montado, setMontado] = useState(false);
  const [progreso, setProgreso] = useState({ actual: 0, total: 0 });

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !procesando) {
        reiniciar();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, procesando]);
  const [resumen, setResumen] = useState<{
    creadas: number;
    actualizadas: number;
    omitidas: number;
    errores: Array<{ indice: number; titulo: string; motivo: string }>;
  } | null>(null);

  const parsed = useMemo(() => {
    if (rawJson === null) return null;
    try {
      return detectarYParsearImportCanciones(rawJson, {
        etiquetarHimnosNumerados: etiquetarHimnos
      });
    } catch {
      return null;
    }
  }, [rawJson, etiquetarHimnos]);

  const reiniciar = () => {
    setPaso(1);
    setNombreArchivo(null);
    setRawJson(null);
    setEtiquetarHimnos(true);
    setModoDuplicados("COMPLETAR_VACIOS");
    setErrorArchivo(null);
    setProcesando(false);
    setProgreso({ actual: 0, total: 0 });
    setResumen(null);
  };

  const cerrar = () => {
    if (procesando) return;
    reiniciar();
    onClose();
  };

  const handleArchivo = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorArchivo(null);
    try {
      const text = await file.text();
      const json = JSON.parse(text) as unknown;
      // Validar formato con las estrategias puras
      detectarYParsearImportCanciones(json, {
        etiquetarHimnosNumerados: etiquetarHimnos
      });
      setRawJson(json);
      setNombreArchivo(file.name);
      setPaso(2);
    } catch (err) {
      setErrorArchivo(
        err instanceof Error
          ? err.message
          : "No se pudo leer el archivo JSON seleccionado."
      );
    } finally {
      e.target.value = "";
    }
  };

  const ejecutarImportacion = async () => {
    if (!parsed || parsed.canciones.length === 0) return;
    setPaso(3);
    setProcesando(true);
    setErrorArchivo(null);
    const total = parsed.canciones.length;
    setProgreso({ actual: 0, total });

    let creadas = 0;
    let actualizadas = 0;
    let omitidas = 0;
    const errores: Array<{ indice: number; titulo: string; motivo: string }> = [];

    try {
      for (let i = 0; i < total; i += CHUNK_SIZE) {
        const chunk = parsed.canciones.slice(i, i + CHUNK_SIZE).map((c) => ({
          origenExternoId: c.origenExternoId,
          titulo: c.titulo,
          artista: c.artista,
          autor: c.autor,
          tonalidadBase: c.tonalidadBase,
          bpm: c.bpm,
          compas: c.compas,
          letraLimpia: c.letraLimpia,
          letraConAcordes: c.letraConAcordes,
          formatoAcordes: c.formatoAcordes,
          urlYoutube: c.urlYoutube,
          urlSpotify: c.urlSpotify,
          notas: c.notas,
          etiquetas: c.etiquetas
        }));

        const res = await samiWebApi.importarCancionesLote({
          modoDuplicados,
          canciones: chunk
        });
        creadas += res.creadas;
        actualizadas += res.actualizadas;
        omitidas += res.omitidas;
        errores.push(
          ...res.errores.map((er) => ({
            ...er,
            indice: er.indice + i
          }))
        );
        setProgreso({ actual: Math.min(i + chunk.length, total), total });
      }

      setResumen({ creadas, actualizadas, omitidas, errores });
      await queryClient.invalidateQueries({
        queryKey: samiQueryKeys.cancioneroRoot()
      });
      onImported?.();
    } catch (err) {
      setErrorArchivo(
        err instanceof ApiClientError
          ? err.message
          : "Ocurrió un error durante la importación. Podés reintentar sin duplicar canciones ya guardadas."
      );
      setResumen({ creadas, actualizadas, omitidas, errores });
    } finally {
      setProcesando(false);
    }
  };

  if (!open || !montado) return null;

  const pct =
    progreso.total > 0
      ? Math.round((progreso.actual / progreso.total) * 100)
      : 0;

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Importar cancionero JSON"
      onClick={cerrar}
    >
      <div
        className="flex max-h-full w-full flex-col overflow-hidden bg-[#FCFAF6] text-[#1C1B18] sm:max-h-[90vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-[#DCD8CE] dark:bg-[#171918] dark:text-[#F3F2EE] dark:sm:border-[#2B2E2C]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex shrink-0 items-center justify-between border-b border-[#E6E3DC] bg-white px-4 py-3.5 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              Importar cancionero (.json)
            </h2>
            <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
              Paso {paso} de 3 · Compatible con Holyrics y sami-cancionero-v1
            </p>
          </div>
          <button
            type="button"
            disabled={procesando}
            onClick={cerrar}
            aria-label="Cerrar asistente"
            className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] hover:bg-[#F7F5F0] disabled:opacity-50 dark:border-[#3A3E3C] dark:bg-[#242725]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
          {errorArchivo ? (
            <div className="flex items-start gap-2 rounded-xl border border-[#F4C2C2] bg-[#FDECEC] p-3 text-sm text-[#991B1B]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorArchivo}</span>
            </div>
          ) : null}

          {paso === 1 ? (
            <div className="space-y-4">
              <label className="flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#C7C2B6] bg-white px-6 py-10 text-center transition hover:border-[#005A70] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                  <Upload className="h-6 w-6" />
                </span>
                <div className="space-y-1">
                  <p className="text-sm font-semibold">
                    Seleccioná un archivo JSON
                  </p>
                  <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    Exportación oficial de Holyrics o archivo unificado SAMI (sami-cancionero-v1).
                  </p>
                </div>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleArchivo(e)}
                  className="sr-only"
                />
              </label>

              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                El archivo se analiza en tu navegador y se envía en lotes de 50 canciones para una importación rápida y segura.
              </p>
            </div>
          ) : null}

          {paso === 2 && parsed ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <FileJson className="h-5 w-5 shrink-0 text-[#005A70] dark:text-[#7DD3DF]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {nombreArchivo}
                  </p>
                  <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    Formato detectado:{" "}
                    <strong>
                      {parsed.formato === "SAMI_UNIFICADO"
                        ? "Cancionero Unificado SAMI (sami-cancionero-v1)"
                        : "Exportación Holyrics"}
                    </strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  <p className="text-[11px] font-medium text-[#6E6B63]">
                    Listas para importar
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                    {parsed.canciones.length}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  <p className="text-[11px] font-medium text-[#6E6B63]">
                    Con acordes
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums">
                    {parsed.conAcordes}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  <p className="text-[11px] font-medium text-[#6E6B63]">
                    Himnos detectados
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums">
                    {parsed.himnosDetectados}
                  </p>
                </div>
                <div className="rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  <p className="text-[11px] font-medium text-[#6E6B63]">
                    Omitidas
                  </p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-[#9A5B06]">
                    {parsed.omitidasPorValidacion}
                  </p>
                </div>
              </div>

              <div className="space-y-3 rounded-xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={etiquetarHimnos}
                    onChange={(e) => setEtiquetarHimnos(e.target.checked)}
                    className="h-4 w-4 accent-[#005A70]"
                  />
                  <span>Etiquetar himnos numerados como &ldquo;Himno&rdquo;</span>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                    Cuando una canción ya existe
                  </span>
                  <select
                    value={modoDuplicados}
                    onChange={(e) =>
                      setModoDuplicados(
                        e.target.value as ModoDuplicadoImportacionDto
                      )
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
                  >
                    <option value="COMPLETAR_VACIOS">
                      Completar campos vacíos (recomendado)
                    </option>
                    <option value="ACTUALIZAR_LETRA">
                      Actualizar letra limpia y completar vacíos
                    </option>
                    <option value="OMITIR">Omitir canciones existentes</option>
                  </select>
                </label>

                <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Por seguridad, ningún modo sobrescribe <strong>acordes</strong> ni{" "}
                  <strong>tonalidad base</strong> que ya estén cargados en SAMI.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#4E4B45] dark:text-[#C8C4BC]">
                  Vista previa (primeras 5 canciones)
                </p>
                <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  {parsed.canciones.slice(0, 5).map((c, idx) => (
                    <li
                      key={`${c.origenExternoId ?? c.titulo}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{c.titulo}</p>
                        <p className="truncate text-xs text-[#6E6B63]">
                          {c.artista ?? "Sin artista"}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold">
                        {c.tonalidadBase ? (
                          <span className="rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[#005A70]">
                            {c.tonalidadBase}
                          </span>
                        ) : null}
                        {c.letraConAcordes ? (
                          <span className="rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[#156A3B]">
                            Acordes
                          </span>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {paso === 3 ? (
            <div className="space-y-4 py-2">
              <div className="space-y-2 rounded-xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <div className="flex items-center justify-between text-sm font-semibold tabular-nums">
                  <span className="inline-flex items-center gap-2">
                    {procesando ? (
                      <Loader2 className="h-4 w-4 animate-spin text-[#005A70]" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4 text-[#156A3B]" />
                    )}
                    <span>
                      {procesando
                        ? "Importando canciones..."
                        : "Importación finalizada"}
                    </span>
                  </span>
                  <span>
                    {progreso.actual} / {progreso.total} ({pct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#2B2E2C]">
                  <div
                    className="h-full rounded-full bg-[#005A70] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              {resumen ? (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[#BBE0C9] bg-[#E6F4EC] p-3 text-center">
                    <p className="text-[11px] font-semibold text-[#156A3B]">
                      Creadas
                    </p>
                    <p className="text-2xl font-bold tabular-nums text-[#156A3B]">
                      {resumen.creadas}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] p-3 text-center">
                    <p className="text-[11px] font-semibold text-[#005A70]">
                      Actualizadas
                    </p>
                    <p className="text-2xl font-bold tabular-nums text-[#005A70]">
                      {resumen.actualizadas}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#E6E3DC] bg-white p-3 text-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                    <p className="text-[11px] font-semibold text-[#6E6B63]">
                      Omitidas
                    </p>
                    <p className="text-2xl font-bold tabular-nums">
                      {resumen.omitidas}
                    </p>
                  </div>
                </div>
              ) : null}

              {resumen && resumen.errores.length > 0 ? (
                <div className="space-y-1.5 rounded-xl border border-[#F3D9A4] bg-[#FEF6E6] p-3 text-xs text-[#7A4704]">
                  <p className="font-semibold">
                    Advertencias ({resumen.errores.length})
                  </p>
                  <ul className="max-h-32 space-y-0.5 overflow-y-auto">
                    {resumen.errores.map((er, i) => (
                      <li key={i}>
                        • {er.titulo}: {er.motivo}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[#E6E3DC] bg-white px-4 py-3 sm:px-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {paso === 2 ? (
            <>
              <button
                type="button"
                onClick={reiniciar}
                className="min-h-[42px] rounded-xl border border-[#DCD8CE] bg-white px-4 text-xs font-semibold text-[#4E4B45]"
              >
                Elegir otro archivo
              </button>
              <button
                type="button"
                disabled={!parsed || parsed.canciones.length === 0}
                onClick={() => void ejecutarImportacion()}
                className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
              >
                Importar {parsed?.canciones.length ?? 0} canciones
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={procesando}
              onClick={cerrar}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {paso === 3 ? "Listo" : "Cerrar"}
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
}
