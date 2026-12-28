"use client";

import {
  AlertTriangle,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Trash2
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import type {
  StorageHeavyFileDto,
  StorageMonitorResponseDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const kb = 1024;
  const mb = kb * 1024;
  const gb = mb * 1024;
  if (bytes >= gb) {
    return `${(bytes / gb).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} GB`;
  }
  if (bytes >= mb) {
    return `${(bytes / mb).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
  }
  if (bytes >= kb) {
    return `${Math.round(bytes / kb)} KB`;
  }
  return `${bytes} B`;
}

function formatDateShort(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

const CATEGORIA_LABEL: Record<string, string> = {
  PDF: "PDFs",
  IMAGEN: "Imágenes",
  AUDIO: "Audios",
  DOCUMENTO: "Documentos",
  OTRO: "Otros"
};

export function AuditoriaStorageTab() {
  const [data, setData] = useState<StorageMonitorResponseDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [orphanTarget, setOrphanTarget] = useState<StorageHeavyFileDto | null>(
    null
  );
  const [motivo, setMotivo] = useState("");
  const [deleting, setDeleting] = useState(false);

  const cargar = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await samiWebApi.obtenerStorageMonitor(force);
      setData(res);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos consultar el espacio de almacenamiento."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  const handleDeleteOrphan = async () => {
    if (!orphanTarget || motivo.trim().length < 5) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await samiWebApi.eliminarArchivoHuerfanoStorage({
        bucket: orphanTarget.bucket,
        path: orphanTarget.path,
        motivo: motivo.trim()
      });
      setToast(res.mensaje);
      setOrphanTarget(null);
      setMotivo("");
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No se pudo eliminar el archivo."
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-44 animate-pulse rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
          <div className="h-44 animate-pulse rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]" />
        </div>
      </div>
    );
  }

  const barColor =
    data?.estadoAlerta === "CRITICO"
      ? "bg-rose-600"
      : data?.estadoAlerta === "ADVERTENCIA"
        ? "bg-amber-500"
        : "bg-[#005A70]";

  return (
    <div className="space-y-5">
      {toast ? (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          {toast}
        </div>
      ) : null}

      {error ? (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          {error}
        </div>
      ) : null}

      {data ? (
        <>
          {/* Tarjeta Resumen */}
          <section className="space-y-4 rounded-2xl border border-[#E6E3DC] bg-white p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
                  <HardDrive className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Espacio de Archivos</span>
                  <span className="rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-2 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                    {data.fuenteDatos === "SUPABASE_STORAGE"
                      ? "Supabase Storage"
                      : "Estimado local"}
                  </span>
                </p>
                <p className="text-[22px] font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                  {formatBytes(data.usadoBytes)}{" "}
                  <span className="text-sm font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                    de {formatBytes(data.limiteBytes)} ·{" "}
                    {data.porcentajeUso.toLocaleString("es-AR", {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1
                    })}
                    %
                  </span>
                </p>
                <p className="text-xs tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                  Última medición: {formatDateShort(data.medidoEn)}
                </p>
              </div>

              <button
                type="button"
                disabled={refreshing}
                onClick={() => void cargar(true)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-sm font-semibold text-[#1C1B18] hover:border-[#005A70]/50 disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>
                  {refreshing ? "Midiendo..." : "Actualizar medición"}
                </span>
              </button>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#2B2E2C]">
              <div
                className={`h-full rounded-full transition-all ${barColor}`}
                style={{ width: `${Math.min(100, Math.max(2, data.porcentajeUso))}%` }}
              />
            </div>

            {data.estadoAlerta !== "NORMAL" ? (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
                  data.estadoAlerta === "CRITICO"
                    ? "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
                    : "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                }`}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  {data.estadoAlerta === "CRITICO"
                    ? "Nivel crítico (>= 90%): revisá los archivos más pesados y eliminá huérfanos o considerá ampliar el plan de Supabase Storage para evitar fallos de subida."
                    : "Nivel de advertencia (>= 75%): te recomendamos auditar materiales antiguos o archivos huérfanos en la lista inferior."}
                </p>
              </div>
            ) : null}
          </section>

          {/* Desgloses lado a lado */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <section className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Desglose por Bucket
              </h3>
              {data.porBucket.length === 0 ? (
                <p className="text-xs text-[#6E6B63]">Sin objetos registrados.</p>
              ) : (
                <div className="space-y-3">
                  {data.porBucket.map((b) => (
                    <div key={b.bucket} className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {b.bucket}{" "}
                          <span className="font-normal text-[#6E6B63]">
                            ({b.cantidadArchivos} arch.)
                          </span>
                        </span>
                        <span className="font-semibold text-[#005A70] dark:text-[#67C6D4]">
                          {formatBytes(b.bytes)} · {b.porcentajeDelTotal}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#2B2E2C]">
                        <div
                          className="h-full rounded-full bg-[#005A70]"
                          style={{
                            width: `${Math.min(100, Math.max(2, b.porcentajeDelTotal))}%`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Desglose por Tipo de Archivo
              </h3>
              {data.porTipo.length === 0 ? (
                <p className="text-xs text-[#6E6B63]">Sin objetos registrados.</p>
              ) : (
                <div className="space-y-3">
                  {data.porTipo.map((t) => (
                    <div key={t.categoria} className="space-y-1">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {CATEGORIA_LABEL[t.categoria] ?? t.categoria}{" "}
                          <span className="font-normal text-[#6E6B63]">
                            ({t.cantidadArchivos} arch.)
                          </span>
                        </span>
                        <span className="font-semibold text-[#3D6B59] dark:text-[#96C7B2]">
                          {formatBytes(t.bytes)} · {t.porcentajeDelTotal}%
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#EFECE6] dark:bg-[#2B2E2C]">
                        <div
                          className="h-full rounded-full bg-[#3D6B59]"
                          style={{
                            width: `${Math.min(100, Math.max(2, t.porcentajeDelTotal))}%`
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Top 20 archivos más pesados */}
          <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="border-b border-[#EFECE6] px-5 py-3.5 dark:border-[#2B2E2C]">
              <h3 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Archivos más pesados (Top {data.archivosMasPesados.length})
              </h3>
            </div>

            {data.archivosMasPesados.length === 0 ? (
              <p className="p-8 text-center text-sm text-[#6E6B63]">
                No hay archivos almacenados todavía.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EFECE6] bg-[#F7F5F0] text-[11px] font-bold uppercase tracking-wider text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                      <th className="px-4 py-2.5">Archivo / Recurso</th>
                      <th className="px-3 py-2.5">Bucket</th>
                      <th className="px-3 py-2.5">Tipo</th>
                      <th className="px-3 py-2.5 text-right">Peso</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-4 py-2.5 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                    {data.archivosMasPesados.map((f) => {
                      const vTipo = f.vinculo?.tipo ?? "HUERFANO";
                      return (
                        <tr key={`${f.bucket}/${f.path}`}>
                          <td className="max-w-[260px] px-4 py-3">
                            <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {f.vinculo?.titulo || f.nombreArchivo}
                            </p>
                            <p className="truncate text-[11px] text-[#78746C] dark:text-[#9E9B93]">
                              {f.nombreArchivo}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-[#6E6B63] dark:text-[#9E9B93]">
                            {f.bucket}
                          </td>
                          <td className="px-3 py-3 text-[#6E6B63] dark:text-[#9E9B93]">
                            {f.tipo}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                            {formatBytes(f.bytes)}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                                vTipo === "HUERFANO"
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                  : vTipo === "MATERIAL"
                                    ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                    : "bg-[#EFECE6] text-[#5C564C] dark:bg-[#2B2E2C] dark:text-[#B9B1A4]"
                              }`}
                            >
                              {vTipo === "MATERIAL"
                                ? "En Biblioteca"
                                : vTipo === "AVATAR"
                                  ? "Avatar"
                                  : vTipo === "LOGO"
                                    ? "Logo"
                                    : "Huérfano"}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {vTipo === "MATERIAL" ? (
                              <Link
                                href="/biblioteca"
                                className="inline-flex items-center gap-1 font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                              >
                                <span>Ver en Biblioteca</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            ) : vTipo === "HUERFANO" ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setOrphanTarget(f);
                                  setMotivo("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Eliminar</span>
                              </button>
                            ) : (
                              <span className="text-[#9E9B93]">En uso</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      <BottomSheet
        open={Boolean(orphanTarget)}
        onClose={() => setOrphanTarget(null)}
        title="Eliminar archivo huérfano"
        subtitle={orphanTarget ? `${orphanTarget.bucket}/${orphanTarget.path}` : undefined}
      >
        <div className="space-y-4">
          <p className="text-sm text-[#4F4D47] dark:text-[#C5C2BA]">
            Esta acción eliminará físicamente el archivo de{" "}
            <strong>{orphanTarget?.bucket}</strong> y quedará registrada en
            Auditoría.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              Motivo obligatorio (mín. 5 caracteres)
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej. Limpieza de archivo huérfano sin referencia"
              className="h-11 w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-[16px] md:text-sm dark:border-[#2B2E2C] dark:bg-[#242725]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOrphanTarget(null)}
              className="min-h-[42px] rounded-xl border border-[#E6E3DC] px-4 text-sm font-semibold dark:border-[#2B2E2C]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={deleting || motivo.trim().length < 5}
              onClick={() => void handleDeleteOrphan()}
              className="min-h-[42px] rounded-xl bg-rose-700 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              {deleting ? "Eliminando..." : "Confirmar eliminación"}
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
