"use client";

import { Check, Search, UserCheck, UserMinus } from "lucide-react";
import { useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SearchableCombobox } from "../../shared/ui/SearchableCombobox";
import { ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
import { normalizarTextoConsejeria } from "./categoria-consejeria";

export interface GestionarSeguimientoModalProps {
  abierto: boolean;
  personas: PersonaListaItemDto[];
  ministerios: MinisterioWebItemDto[];
  celulas: CelulaResumenDto[];
  suscriptasIds: Set<string>;
  onCerrar: () => void;
  onActualizado: (mensaje: string) => void;
}

export function GestionarSeguimientoModal({
  abierto,
  personas,
  ministerios,
  celulas,
  suscriptasIds,
  onCerrar,
  onActualizado
}: GestionarSeguimientoModalProps) {
  const [busqueda, setBusqueda] = useState("");
  const [ministerioId, setMinisterioId] = useState("");
  const [celulaId, setCelulaId] = useState("");
  const [estado, setEstado] = useState<"" | EstadoPersonaDto>("");
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtradas = useMemo(() => {
    const q = normalizarTextoConsejeria(busqueda);
    return personas.filter((p) => {
      if (
        ministerioId &&
        !(p.ministerios ?? []).some((m) => m.ministerioId === ministerioId)
      ) {
        return false;
      }
      if (
        celulaId &&
        !(p.celulas ?? []).some((c) => c.celulaId === celulaId)
      ) {
        return false;
      }
      if (estado && p.estado !== estado) return false;
      if (!q) return true;
      return normalizarTextoConsejeria(p.nombreCompleto).includes(q);
    });
  }, [personas, ministerioId, celulaId, estado, busqueda]);

  const todosVisiblesMarcados =
    filtradas.length > 0 && filtradas.every((p) => seleccionados.has(p.id));

  function alternarTodos() {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (todosVisiblesMarcados) {
        for (const p of filtradas) next.delete(p.id);
      } else {
        for (const p of filtradas) next.add(p.id);
      }
      return next;
    });
  }

  async function ejecutarLote(accion: "SUSCRIBIR" | "DESUSCRIBIR") {
    const ids = [...seleccionados];
    if (ids.length === 0) return;
    setGuardando(true);
    setError(null);
    try {
      const res = await samiWebApi.actualizarSuscripcionesSeguimientoLote(
        ids,
        accion
      );
      setSeleccionados(new Set());
      onActualizado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu lista de seguimiento."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Gestionar seguimiento en Consejería"
      subtitle={`Tenés ${suscriptasIds.size} persona(s) suscripta(s). Filtrá y elegí a quiénes acompañar prioritariamente.`}
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      <div className="space-y-3.5">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
          >
            {error}
          </div>
        ) : null}

        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
          />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar persona por nombre o apellido..."
            className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SearchableCombobox
            label="Ministerio"
            value={ministerioId}
            onChange={setMinisterioId}
            placeholder="Todos los ministerios..."
            options={ministerios.map((m) => ({ value: m.id, label: m.nombre }))}
          />
          <SearchableCombobox
            label="Célula"
            value={celulaId}
            onChange={setCelulaId}
            placeholder="Todas las células..."
            options={celulas.map((c) => ({ value: c.id, label: c.nombre }))}
          />
        </div>

        <div>
          <label
            htmlFor="seg-cons-estado"
            className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Estado
          </label>
          <select
            id="seg-cons-estado"
            value={estado}
            onChange={(e) => setEstado(e.target.value as "" | EstadoPersonaDto)}
            className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <option value="">Todos los estados</option>
            {(Object.keys(ETIQUETA_ESTADO_PERSONA) as EstadoPersonaDto[]).map(
              (est) => (
                <option key={est} value={est}>
                  {ETIQUETA_ESTADO_PERSONA[est]}
                </option>
              )
            )}
          </select>
        </div>

        {filtradas.length > 0 ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <label className="flex cursor-pointer items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <input
                type="checkbox"
                checked={todosVisiblesMarcados}
                onChange={alternarTodos}
                className="h-4 w-4 rounded accent-[#005A70]"
              />
              <span>
                {todosVisiblesMarcados
                  ? "Deseleccionar todos"
                  : `Seleccionar todos (${filtradas.length})`}
              </span>
            </label>
            <span className="text-xs font-semibold text-[#57534E] dark:text-[#C8C4BC]">
              {seleccionados.size} selec.
            </span>
          </div>
        ) : null}

        <div className="max-h-64 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {filtradas.length === 0 ? (
            <p className="px-4 py-6 text-center text-base text-[#6E6B63] dark:text-[#9E9B93]">
              No hay personas que coincidan con los filtros.
            </p>
          ) : (
            filtradas.map((p) => {
              const marcada = seleccionados.has(p.id);
              const yaSuscripta = suscriptasIds.has(p.id);
              return (
                <label
                  key={p.id}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 ${
                    marcada ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20" : ""
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={marcada}
                      onChange={() =>
                        setSeleccionados((prev) => {
                          const next = new Set(prev);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          return next;
                        })
                      }
                      className="h-4 w-4 rounded accent-[#005A70]"
                    />
                    <span className="truncate text-base font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {p.nombreCompleto}
                    </span>
                  </span>
                  {yaSuscripta ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      <span>Suscripta</span>
                    </span>
                  ) : null}
                </label>
              );
            })
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={guardando || seleccionados.size === 0}
            onClick={() => void ejecutarLote("DESUSCRIBIR")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <UserMinus className="h-4 w-4" aria-hidden="true" />
            <span>Quitar seguimiento</span>
          </button>
          <button
            type="button"
            disabled={guardando || seleccionados.size === 0}
            onClick={() => void ejecutarLote("SUSCRIBIR")}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>
              {guardando
                ? "Guardando..."
                : `Suscribir (${seleccionados.size})`}
            </span>
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
