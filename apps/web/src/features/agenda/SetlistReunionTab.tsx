"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  Loader2,
  Music2,
  Plus,
  Search,
  Share2,
  Trash2
} from "lucide-react";
import { useMemo, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { useTheme } from "../../shared/theme/ThemeProvider";
import {
  CancionResumenDto,
  DetalleTurnosReunionDto,
  ReunionCancionItemDto,
  TONALIDADES_MUSICALES
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { samiOptimisticQueue } from "../../shared/query/optimistic-serial-queue";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CancionLectorModal } from "../cancionero/CancionLectorModal";
import {
  ExportarCancioneroPdfModal,
  leerPreferenciasPdfCancionero
} from "../cancionero/ExportarCancioneroPdfModal";

export interface SetlistReunionTabProps {
  detalle: DetalleTurnosReunionDto;
  queryKey: readonly unknown[];
  queueScope: string;
  onToast: (tipo: "ok" | "error", texto: string) => void;
}

function formatearFechaLarga(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(dt);
}

export function SetlistReunionTab({
  detalle,
  queryKey,
  queueScope,
  onToast
}: SetlistReunionTabProps) {
  const queryClient = useQueryClient();
  const { sidebarLogoId } = useTheme();
  const canciones = detalle.canciones ?? [];
  const puedeEditar = detalle.puedeEditarCancionero ?? false;

  const [sheetAgregar, setSheetAgregar] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const q = useDebounce(busqueda, 220);

  const [lectorItem, setLectorItem] = useState<ReunionCancionItemDto | null>(
    null
  );
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [descargandoItemId, setDescargandoItemId] = useState<string | null>(
    null
  );
  const [copiadoWa, setCopiadoWa] = useState(false);
  const [editandoNotasId, setEditandoNotasId] = useState<string | null>(null);
  const [notasDraft, setNotasDraft] = useState("");

  const buscadorQuery = useQuery({
    queryKey: samiQueryKeys.cancioneroLista({
      q: q.trim() || undefined,
      page: 1,
      limit: 20
    }),
    queryFn: () =>
      samiWebApi.listarCanciones({
        q: q.trim() || undefined,
        page: 1,
        limit: 20
      }),
    enabled: sheetAgregar
  });

  const textoWhatsApp = useMemo(() => {
    const fechaTxt = formatearFechaLarga(detalle.fecha);
    const cabecera = `*${detalle.titulo}* — ${fechaTxt}`;
    if (canciones.length === 0) return cabecera;
    const lineas = canciones.map((item, idx) => {
      const tono = item.tonalidadFecha ?? item.cancion.tonalidadBase;
      const parts = [
        `${idx + 1}. *${item.cancion.titulo}*${tono ? ` (Tono: ${tono})` : ""}`
      ];
      if (item.notasEquipo) parts.push(`   _${item.notasEquipo}_`);
      if (item.cancion.urlYoutube) parts.push(`   ${item.cancion.urlYoutube}`);
      return parts.join("\n");
    });
    return `${cabecera}\n\n${lineas.join("\n")}`;
  }, [canciones, detalle.fecha, detalle.titulo]);

  const urlWhatsApp = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(textoWhatsApp)}`,
    [textoWhatsApp]
  );

  const copiarSetlist = async () => {
    try {
      await navigator.clipboard.writeText(textoWhatsApp);
      setCopiadoWa(true);
      onToast("ok", "Setlist copiado para compartir.");
      setTimeout(() => setCopiadoWa(false), 2000);
    } catch {
      onToast("error", "No se pudo copiar al portapapeles.");
    }
  };

  const descargarPdfFila = async (item: ReunionCancionItemDto) => {
    const rid = detalle.reunionAgendaId;
    if (!rid || item.id.startsWith("temp-")) {
      onToast("error", "Esperá un segundo a que se guarde la canción.");
      return;
    }
    setDescargandoItemId(item.id);
    try {
      const prefs = leerPreferenciasPdfCancionero(sidebarLogoId);
      const { blob, filename } = await samiWebApi.exportarCancionSetlistPdf(
        rid,
        item.id,
        {
          modo: item.cancion.tieneAcordes ? "ACORDES" : "LETRA",
          incluirNotas: true,
          logoId: prefs.logoId,
          tipografia: prefs.tipografia,
          tamanoFuente: prefs.tamanoFuente,
          ajustarUnaPagina: prefs.ajustarUnaPagina
        }
      );
      descargarBlobArchivo(blob, filename);
      onToast("ok", `PDF descargado: ${filename}`);
    } catch (err) {
      onToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No se pudo generar el PDF de la canción."
      );
    } finally {
      setDescargandoItemId(null);
    }
  };

  const encolarAgregar = (cancion: CancionResumenDto) => {
    const tempId = `temp-rc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const prev = queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey);
    const reunionIdActual = prev?.reunionAgendaId ?? detalle.reunionAgendaId;

    const tempItem: ReunionCancionItemDto = {
      id: tempId,
      reunionAgendaId: reunionIdActual ?? "pending",
      cancionId: cancion.id,
      orden: (prev?.canciones ?? canciones).length,
      tonalidadFecha: cancion.tonalidadBase,
      notasEquipo: null,
      cancion: {
        id: cancion.id,
        titulo: cancion.titulo,
        artista: cancion.artista,
        tonalidadBase: cancion.tonalidadBase,
        bpm: cancion.bpm,
        compas: cancion.compas,
        formatoAcordes: cancion.formatoAcordes,
        tieneAcordes: cancion.tieneAcordes,
        urlYoutube: cancion.urlYoutube,
        urlSpotify: cancion.urlSpotify,
        etiquetas: cancion.etiquetas
      }
    };

    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
      old
        ? { ...old, canciones: [...(old.canciones ?? []), tempItem] }
        : old
    );

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const latest =
          queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey);
        const rid =
          ctx.getValue<string>("reunionAgendaId") ??
          latest?.reunionAgendaId ??
          detalle.reunionAgendaId;

        const res = rid
          ? await samiWebApi.agregarCancionAReunion(rid, {
              cancionId: cancion.id,
              tonalidadFecha: cancion.tonalidadBase
            })
          : await samiWebApi.agregarCancionAOcurrencia({
              cancionId: cancion.id,
              tonalidadFecha: cancion.tonalidadBase,
              cronogramaId: detalle.cronogramaId!,
              fecha: detalle.fecha
            });

        ctx.setValue("reunionAgendaId", res.reunionAgendaId);
        ctx.registerId(tempId, res.item.id);
        return res;
      },
      onSuccess: (res) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            reunionAgendaId: res.reunionAgendaId,
            canciones: (old.canciones ?? []).map((c) =>
              c.id === tempId ? res.item : c
            )
          };
        });
      },
      onError: (err) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
          old
            ? {
                ...old,
                canciones: (old.canciones ?? []).filter((c) => c.id !== tempId)
              }
            : old
        );
        onToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No se pudo agregar la canción al setlist."
        );
      }
    });
  };

  const encolarActualizar = (
    itemId: string,
    patch: { tonalidadFecha?: string | null; notasEquipo?: string | null }
  ) => {
    const snapshot =
      queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey)?.canciones ??
      canciones;

    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
      old
        ? {
            ...old,
            canciones: (old.canciones ?? []).map((c) =>
              c.id === itemId ? { ...c, ...patch } : c
            )
          }
        : old
    );

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const rid =
          ctx.getValue<string>("reunionAgendaId") ??
          queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey)
            ?.reunionAgendaId ??
          detalle.reunionAgendaId;
        const realId = ctx.resolveId(itemId);
        if (!rid || realId.startsWith("temp-")) return null;
        return samiWebApi.actualizarCancionReunion(rid, realId, patch);
      },
      onSuccess: (updated, ctx) => {
        if (!updated) return;
        const realId = ctx.resolveId(itemId);
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
          old
            ? {
                ...old,
                canciones: (old.canciones ?? []).map((c) =>
                  c.id === itemId || c.id === realId ? updated : c
                )
              }
            : old
        );
      },
      onError: (err) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
          old ? { ...old, canciones: snapshot } : old
        );
        onToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No se pudieron guardar los cambios."
        );
      }
    });
  };

  const encolarMover = (idx: number, dir: -1 | 1) => {
    const destino = idx + dir;
    if (destino < 0 || destino >= canciones.length) return;
    const prev = [...canciones];
    const next = [...canciones];
    const [movido] = next.splice(idx, 1);
    if (!movido) return;
    next.splice(destino, 0, movido);
    const reordenadas = next.map((item, i) => ({ ...item, orden: i }));

    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
      old ? { ...old, canciones: reordenadas } : old
    );

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const rid =
          ctx.getValue<string>("reunionAgendaId") ??
          queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey)
            ?.reunionAgendaId ??
          detalle.reunionAgendaId;
        const ids = reordenadas.map((c) => ctx.resolveId(c.id));
        if (!rid || ids.some((id) => id.startsWith("temp-"))) return;
        await samiWebApi.reordenarSetlistReunion(rid, ids);
      },
      onError: (err) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
          old ? { ...old, canciones: prev } : old
        );
        onToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No se pudo reordenar el setlist."
        );
      }
    });
  };

  const encolarQuitar = (itemId: string) => {
    const prev = [...canciones];
    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
      old
        ? {
            ...old,
            canciones: (old.canciones ?? [])
              .filter((c) => c.id !== itemId)
              .map((c, i) => ({ ...c, orden: i }))
          }
        : old
    );

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const rid =
          ctx.getValue<string>("reunionAgendaId") ??
          queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey)
            ?.reunionAgendaId ??
          detalle.reunionAgendaId;
        const realId = ctx.resolveId(itemId);
        if (!rid || realId.startsWith("temp-")) return;
        await samiWebApi.quitarCancionReunion(rid, realId);
      },
      onError: (err) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) =>
          old ? { ...old, canciones: prev } : old
        );
        onToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No se pudo quitar la canción."
        );
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Cabecera de acciones */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
            Setlist de esta reunión
          </h2>
          <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
            {canciones.length}{" "}
            {canciones.length === 1 ? "canción" : "canciones"} · Tocá una
            canción para abrirla transpuesta al tono de la fecha.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canciones.length > 0 ? (
            <>
              <button
                type="button"
                disabled={!detalle.reunionAgendaId}
                onClick={() => setExportModalOpen(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 text-xs font-semibold text-[#005A70] hover:bg-[#D4EBF0] disabled:opacity-50 dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
              >
                <FileDown className="h-4 w-4" />
                <span>Exportar PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void copiarSetlist()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                {copiadoWa ? (
                  <Check className="h-4 w-4 text-[#156A3B]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiadoWa ? "Copiado" : "Copiar texto"}</span>
              </button>
              <a
                href={urlWhatsApp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#BBE0C9] bg-[#E6F4EC] px-3 text-xs font-semibold text-[#156A3B] hover:bg-[#D4ECDE] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
              >
                <Share2 className="h-4 w-4" />
                <span>WhatsApp</span>
              </a>
            </>
          ) : null}

          {puedeEditar ? (
            <button
              type="button"
              onClick={() => {
                setBusqueda("");
                setSheetAgregar(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657]"
            >
              <Plus className="h-4 w-4" />
              <span>Agregar canción</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Lista de canciones */}
      {canciones.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#DCD8CE] bg-white px-6 py-10 text-center dark:border-[#3A3E3C] dark:bg-[#1C1E1D]">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F7F5F0] text-[#005A70] dark:bg-[#242725] dark:text-[#7DD3DF]">
            <Music2 className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold">
            Todavía no hay canciones cargadas para esta fecha
          </p>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            {puedeEditar
              ? "Agregá canciones del repertorio para armar el orden y compartirlo con el equipo."
              : "Cuando el equipo defina el repertorio aparecerá listado aquí."}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EFECE6] overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {canciones.map((item, idx) => {
            const tonoActivo =
              item.tonalidadFecha ?? item.cancion.tonalidadBase ?? "";
            const editandoNotas = editandoNotasId === item.id;

            return (
              <li key={item.id} className="p-3.5 sm:p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  {/* Orden + info + abrir lector */}
                  <button
                    type="button"
                    onClick={() => setLectorItem(item)}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-xs font-bold tabular-nums text-[#005A70] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-[#1C1B18] hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#7DD3DF]">
                          {item.cancion.titulo}
                        </span>
                        {tonoActivo ? (
                          <span className="rounded-full border border-[#BFE0E5] bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-bold text-[#005A70] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                            {tonoActivo}
                          </span>
                        ) : null}
                        {item.cancion.tieneAcordes ? (
                          <span className="rounded-full border border-[#BBE0C9] bg-[#E6F4EC] px-2 py-0.5 text-[11px] font-semibold text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
                            Acordes
                          </span>
                        ) : null}
                      </div>
                      <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {item.cancion.artista || "Repertorio congregacional"}
                        {item.notasEquipo ? ` · ${item.notasEquipo}` : ""}
                      </p>
                    </div>
                  </button>

                  {/* Controles */}
                  <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                    <button
                      type="button"
                      disabled={
                        !detalle.reunionAgendaId ||
                        item.id.startsWith("temp-") ||
                        descargandoItemId === item.id
                      }
                      onClick={() => void descargarPdfFila(item)}
                      title={
                        tonoActivo
                          ? `Descargar PDF en tono ${tonoActivo}`
                          : "Descargar PDF de esta canción"
                      }
                      aria-label={`Descargar PDF de ${item.cancion.titulo}${tonoActivo ? ` en tono ${tonoActivo}` : ""}`}
                      className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#005A70] hover:bg-[#E6F2F4] disabled:opacity-45 dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
                    >
                      {descargandoItemId === item.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileDown className="h-4 w-4" />
                      )}
                    </button>
                    {item.cancion.urlYoutube ? (
                      <a
                        href={item.cancion.urlYoutube}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Abrir en YouTube"
                        aria-label={`Escuchar ${item.cancion.titulo} en YouTube`}
                        className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#A82020] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725]"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    ) : null}

                    {puedeEditar ? (
                      <>
                        <select
                          aria-label={`Tonalidad de ${item.cancion.titulo}`}
                          value={tonoActivo}
                          onChange={(e) =>
                            encolarActualizar(item.id, {
                              tonalidadFecha: e.target.value || null
                            })
                          }
                          className="min-h-[38px] rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] px-2 text-xs font-semibold tabular-nums dark:border-[#3A3E3C] dark:bg-[#242725]"
                        >
                          <option value="">Tono</option>
                          {TONALIDADES_MUSICALES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            if (editandoNotas) {
                              setEditandoNotasId(null);
                            } else {
                              setEditandoNotasId(item.id);
                              setNotasDraft(item.notasEquipo ?? "");
                            }
                          }}
                          className="min-h-[38px] rounded-xl border border-[#DCD8CE] bg-white px-2.5 text-xs font-semibold text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        >
                          Nota
                        </button>

                        <button
                          type="button"
                          aria-label="Subir posición"
                          disabled={idx === 0}
                          onClick={() => encolarMover(idx, -1)}
                          className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] disabled:opacity-35 dark:border-[#3A3E3C] dark:bg-[#242725]"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Bajar posición"
                          disabled={idx === canciones.length - 1}
                          onClick={() => encolarMover(idx, 1)}
                          className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#DCD8CE] bg-white text-[#4E4B45] disabled:opacity-35 dark:border-[#3A3E3C] dark:bg-[#242725]"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Quitar canción del setlist"
                          onClick={() => encolarQuitar(item.id)}
                          className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#F4C2C2] bg-[#FDECEC] text-[#A82020] hover:bg-[#FADADA]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>

                {editandoNotas && puedeEditar ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={notasDraft}
                      onChange={(e) => setNotasDraft(e.target.value)}
                      placeholder="Nota para el equipo (ej. enganchar con la siguiente, solo piano en verso 1)"
                      className="min-h-[42px] flex-1 rounded-xl border border-[#DCD8CE] bg-[#FCFAF6] px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#171918]"
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditandoNotasId(null)}
                        className="min-h-[42px] rounded-xl border border-[#DCD8CE] px-3 text-xs font-semibold text-[#4E4B45]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          encolarActualizar(item.id, {
                            notasEquipo: notasDraft.trim() || null
                          });
                          setEditandoNotasId(null);
                        }}
                        className="min-h-[42px] rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {/* Bottom Sheet buscador rápido */}
      <BottomSheet
        open={sheetAgregar}
        title="Agregar canción al setlist"
        subtitle="Tocá una canción para sumarla al orden"
        onClose={() => setSheetAgregar(false)}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B63]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por título, artista o letra..."
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white pl-9 pr-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
            />
          </div>

          <ul className="max-h-72 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
            {buscadorQuery.isLoading ? (
              <li className="px-3 py-5 text-center text-xs text-[#6E6B63]">
                Buscando en el cancionero...
              </li>
            ) : !buscadorQuery.data || buscadorQuery.data.items.length === 0 ? (
              <li className="px-3 py-5 text-center text-xs text-[#6E6B63]">
                No encontramos canciones para esa búsqueda.
              </li>
            ) : (
              buscadorQuery.data.items.map((c) => {
                const yaEsta = canciones.some((sc) => sc.cancionId === c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => encolarAgregar(c)}
                      className="flex min-h-[50px] w-full items-center justify-between gap-2 px-3.5 text-left transition hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {c.titulo}
                        </p>
                        <p className="truncate text-xs text-[#6E6B63]">
                          {c.artista ?? "Sin artista"}
                          {c.tonalidadBase ? ` · ${c.tonalidadBase}` : ""}
                          {c.tieneAcordes ? " · Acordes" : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-semibold ${
                          yaEsta ? "text-[#156A3B]" : "text-[#005A70] dark:text-[#7DD3DF]"
                        }`}
                      >
                        {yaEsta ? "Sumar otra vez" : "Agregar"}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </BottomSheet>

      {/* Lector pre-transpuesto */}
      <CancionLectorModal
        open={Boolean(lectorItem)}
        cancionId={lectorItem?.cancionId ?? null}
        tonalidadInicial={
          lectorItem?.tonalidadFecha ?? lectorItem?.cancion.tonalidadBase
        }
        notasEquipo={lectorItem?.notasEquipo}
        modoInicial={lectorItem?.cancion.tieneAcordes ? "ACORDES" : "LETRA"}
        puedeEditar={puedeEditar}
        onClose={() => setLectorItem(null)}
      />

      <ExportarCancioneroPdfModal
        open={exportModalOpen}
        scope="SETLIST"
        reunionId={detalle.reunionAgendaId}
        totalCanciones={canciones.length}
        onClose={() => setExportModalOpen(false)}
        onExported={(msg) => onToast("ok", msg)}
      />
    </div>
  );
}
