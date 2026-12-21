"use client";

import { BookOpen, Download, ExternalLink, Link2, Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { MaterialItemDto } from "../../shared/contracts";

export interface MaterialesClasePanelProps {
  eventoId: string;
  puedeGestionar: boolean;
}

export function MaterialesClasePanel({
  eventoId,
  puedeGestionar
}: MaterialesClasePanelProps) {
  const [materialesClase, setMaterialesClase] = useState<MaterialItemDto[]>([]);
  const [catalogoDisponible, setCatalogoDisponible] = useState<MaterialItemDto[]>([]);
  const [seleccionId, setSeleccionId] = useState("");
  const [cargando, setCargando] = useState(true);
  const [vinculando, setVinculando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resClase, resTodos] = await Promise.all([
        samiWebApi.listarMateriales({ eventoId }),
        puedeGestionar
          ? samiWebApi.listarMateriales().catch(() => ({
              total: 0,
              items: [],
              puedeGestionar: false
            }))
          : Promise.resolve({ total: 0, items: [], puedeGestionar: false })
      ]);
      setMaterialesClase(resClase.items);
      const yaIds = new Set(resClase.items.map((m) => m.id));
      setCatalogoDisponible(resTodos.items.filter((m) => !yaIds.has(m.id)));
    } catch {
      setMaterialesClase([]);
    } finally {
      setCargando(false);
    }
  }, [eventoId, puedeGestionar]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function manejarVincular() {
    if (!seleccionId) return;
    setVinculando(true);
    setError(null);
    try {
      await samiWebApi.actualizarMaterial(seleccionId, { eventoId });
      setSeleccionId("");
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos vincular el material a esta clase."
      );
    } finally {
      setVinculando(false);
    }
  }

  async function manejarAbrir(m: MaterialItemDto) {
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

  return (
    <div className="space-y-2.5 rounded-xl border border-[#EFECE6] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <h4 className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
        <BookOpen
          className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
          aria-hidden="true"
        />
        <span>Materiales de esta clase ({materialesClase.length})</span>
      </h4>

      {error ? (
        <p className="text-xs font-semibold text-[#B91C1C]">{error}</p>
      ) : null}

      {cargando ? (
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          Buscando recursos asociados...
        </p>
      ) : materialesClase.length === 0 ? (
        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          No hay materiales vinculados a esta clase todavía.
        </p>
      ) : (
        <ul className="space-y-1.5">
          {materialesClase.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[#EFECE6] bg-[#F7F5F0]/70 px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {m.titulo}
                </p>
                <p className="text-[11px] text-[#6E6B63] dark:text-[#9E9B93]">
                  {m.formato}
                  {m.serieTitulo ? ` · ${m.serieTitulo}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void manejarAbrir(m)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#005A70] px-2.5 text-[11px] font-semibold text-white hover:bg-[#004657]"
              >
                {m.urlExterna ? (
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Download className="h-3 w-3" aria-hidden="true" />
                )}
                <span>Abrir</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {puedeGestionar && catalogoDisponible.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="relative flex-1 min-w-[180px]">
            <Link2
              aria-hidden="true"
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
            />
            <select
              aria-label="Vincular material existente a esta clase"
              value={seleccionId}
              onChange={(e) => setSeleccionId(e.target.value)}
              className="h-9 w-full rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] pl-8 pr-2 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Vincular material de la biblioteca...</option>
              {catalogoDisponible.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.titulo} ({m.formato})
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={!seleccionId || vinculando}
            onClick={() => void manejarVincular()}
            className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#005A70] px-3 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] disabled:opacity-50 dark:border-[#67C6D4] dark:text-[#67C6D4]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{vinculando ? "Vinculando..." : "Vincular"}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
