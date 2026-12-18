"use client";

import {
  ChevronDown,
  ChevronRight,
  Mail,
  Search,
  ShieldCheck,
  X
} from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { PaginationBar } from "../../shared/ui/PaginationBar";

interface AuditoriaItem {
  id: string;
  usuarioId: string | null;
  usuarioEmail: string;
  usuarioRol: string | null;
  accion: string;
  entidad: string;
  entidadId: string | null;
  resumen: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

function formatearFechaCordoba(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(d);
}

export function AuditoriaSistemaView() {
  const [items, setItems] = useState<AuditoriaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);

  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [entidad, setEntidad] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);

  const [enviandoDigest, setEnviandoDigest] = useState(false);
  const [digestMensaje, setDigestMensaje] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setQDebounced(q);
      setPage(1);
    }, 240);
    return () => window.clearTimeout(t);
  }, [q]);

  const cargarAuditoria = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await samiWebApi.listarAuditoriaSistema({
        q: qDebounced.trim() || undefined,
        entidad: entidad || undefined,
        desde: desde || undefined,
        hasta: hasta || undefined,
        page,
        limit
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el registro de auditoría."
      );
    } finally {
      setCargando(false);
    }
  }, [qDebounced, entidad, desde, hasta, page, limit]);

  useEffect(() => {
    void cargarAuditoria();
  }, [cargarAuditoria]);

  const hayFiltros = Boolean(q.trim() || entidad || desde || hasta);

  function limpiarFiltros() {
    setQ("");
    setQDebounced("");
    setEntidad("");
    setDesde("");
    setHasta("");
    setPage(1);
  }

  async function manejarEnviarDigestPrueba() {
    setEnviandoDigest(true);
    setDigestMensaje(null);
    setError(null);
    try {
      const res = await samiWebApi.enviarDigestSemanalPrueba();
      setDigestMensaje(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el digest semanal de prueba."
      );
    } finally {
      setEnviandoDigest(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            <ShieldCheck
              className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <span>Auditoría del Sistema</span>
          </h1>
          <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
            Trazabilidad operativa de cambios en cuentas, personas,
            invitaciones, ministerios y recordatorios (sin datos RN-06).
          </p>
        </div>

        <button
          type="button"
          disabled={enviandoDigest}
          onClick={() => void manejarEnviarDigestPrueba()}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        >
          <Mail
            className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
            aria-hidden="true"
          />
          <span>
            {enviandoDigest
              ? "Enviando digest..."
              : "Enviar digest semanal de prueba"}
          </span>
        </button>
      </header>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {digestMensaje ? (
        <div
          role="status"
          className="rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          {digestMensaje}
        </div>
      ) : null}

      {/* Barra de filtros compacta */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar en el resumen de eventos..."
              className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <select
            aria-label="Filtrar por módulo"
            value={entidad}
            onChange={(e) => {
              setEntidad(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="">Módulo: Todos</option>
            <option value="Usuario">Usuarios</option>
            <option value="Persona">Personas</option>
            <option value="Invitacion">Invitaciones</option>
            <option value="Ministerio">Ministerios</option>
            <option value="Celula">Notificaciones</option>
          </select>

          <input
            type="date"
            aria-label="Desde"
            value={desde}
            onChange={(e) => {
              setDesde(e.target.value);
              setPage(1);
            }}
            className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          />

          <div className="flex gap-2">
            <input
              type="date"
              aria-label="Hasta"
              value={hasta}
              onChange={(e) => {
                setHasta(e.target.value);
                setPage(1);
              }}
              className="min-h-[44px] flex-1 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            {hayFiltros ? (
              <button
                type="button"
                onClick={limpiarFiltros}
                aria-label="Limpiar filtros"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* Tabla / Listado */}
      <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        {cargando ? (
          <p className="p-6 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Cargando eventos de auditoría...
          </p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              No hay registros de auditoría que coincidan con los filtros
              actuales.
            </p>
            {hayFiltros ? (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <X className="h-4 w-4" />
                <span>Limpiar filtros</span>
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Vista móvil */}
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
              {items.map((item) => (
                <div key={item.id} className="space-y-1.5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                      {item.accion}
                    </span>
                    <span className="text-xs tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                      {formatearFechaCordoba(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {item.resumen}
                  </p>
                  <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    Ejecutor: {item.usuarioEmail}
                  </p>
                </div>
              ))}
            </div>

            {/* Vista escritorio */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#141514]/70 dark:text-[#9E9B93]">
                    <th className="px-4 py-3">Fecha y Hora</th>
                    <th className="px-4 py-3">Usuario</th>
                    <th className="px-4 py-3">Acción</th>
                    <th className="px-4 py-3">Resumen</th>
                    <th className="px-4 py-3 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {items.map((item) => {
                    const expandido = expandidoId === item.id;
                    return (
                      <Fragment key={item.id}>
                        <tr
                          className="hover:bg-[#F7F5F0]/60 dark:hover:bg-[#242725]/50"
                        >
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-medium tabular-nums text-[#57534E] dark:text-[#C8C4BC]">
                            {formatearFechaCordoba(item.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.usuarioEmail}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                              {item.accion}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.resumen}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {item.metadata ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandidoId(expandido ? null : item.id)
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                              >
                                {expandido ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                <span>JSON</span>
                              </button>
                            ) : (
                              <span className="text-xs text-[#9E9B93]">—</span>
                            )}
                          </td>
                        </tr>
                        {expandido && item.metadata ? (
                          <tr
                            className="bg-[#F7F5F0]/80 dark:bg-[#141514]/80"
                          >
                            <td colSpan={5} className="px-4 py-3">
                              <pre className="overflow-x-auto rounded-xl border border-[#E6E3DC] bg-white p-3 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
                                {JSON.stringify(item.metadata, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <PaginationBar
              totalItems={total}
              page={page}
              pageSize={limit}
              pageSizeOptions={[10, 20, 50]}
              itemLabel="eventos"
              onPageChange={setPage}
              onPageSizeChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
            />
          </>
        )}
      </section>
    </div>
  );
}
