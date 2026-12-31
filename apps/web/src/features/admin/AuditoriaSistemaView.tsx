"use client";

import {
  ArrowUpRight,
  Bell,
  ChevronDown,
  ChevronUp,
  Mail,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X
} from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import type {
  AuditoriaSistemaItemDto,
  CategoriaAlertaAuditoriaDto,
  ModoEntregaAlertaAuditoriaDto,
  PreferenciasAlertasAuditoriaDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { ActionBottomSheet } from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { useAuth } from "../auth/AuthContext";
import { AuditoriaStorageTab } from "./AuditoriaStorageTab";
import { UsuariosEnLineaCard } from "./UsuariosEnLineaCard";

type AuditoriaItem = AuditoriaSistemaItemDto;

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

function obtenerEnlaceEntidad(
  entidad: string,
  entidadId: string | null
): { href: string; label: string } | null {
  switch (entidad) {
    case "Persona":
      return entidadId
        ? { href: `/personas/${entidadId}`, label: "Ver ficha" }
        : null;
    case "Ministerio":
      return entidadId
        ? { href: `/ministerios/${entidadId}`, label: "Abrir ministerio" }
        : null;
    case "Celula":
      return entidadId
        ? { href: `/celulas/${entidadId}`, label: "Ver célula" }
        : null;
    case "Usuario":
      return { href: "/usuarios?tab=usuarios", label: "Ir a usuarios" };
    case "CronogramaActividad":
    case "ReunionAgenda":
      return { href: "/agenda", label: "Ver agenda" };
    default:
      return null;
  }
}

interface CambioAuditoria {
  campo: string;
  antes: string;
  despues: string;
}

const ETIQUETAS_MODULO: Record<string, string> = {
  Usuario: "Usuarios",
  Persona: "Personas",
  Invitacion: "Invitaciones",
  CodigoUnionIglesia: "Códigos temporales",
  Ministerio: "Ministerios",
  Celula: "Células",
  CronogramaActividad: "Agenda (Horarios)",
  ReunionAgenda: "Agenda (Eventos)",
  Iglesia: "Configuración"
};

function formatearValorPlano(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function extraerCambios(
  metadata: Record<string, unknown> | null
): CambioAuditoria[] {
  if (!metadata) return [];
  const lista = Array.isArray(metadata.cambios)
    ? metadata.cambios
    : Array.isArray(metadata.diff)
      ? metadata.diff
      : [];
  return lista
    .filter(
      (c): c is Record<string, unknown> =>
        Boolean(c) && typeof c === "object"
    )
    .map((c) => ({
      campo: String(c.campo ?? "Campo"),
      antes: String(c.antes ?? "—"),
      despues: String(c.despues ?? "—")
    }));
}

function extraerCambiosParaReversion(item: AuditoriaItem): CambioAuditoria[] {
  const directos = extraerCambios(item.metadata);
  if (directos.length > 0) {
    return directos.map((c) => ({
      campo: c.campo,
      antes: c.despues,
      despues: c.antes
    }));
  }
  const snapAntes =
    item.metadata &&
    typeof item.metadata.snapshotAntes === "object" &&
    item.metadata.snapshotAntes !== null
      ? (item.metadata.snapshotAntes as Record<string, unknown>)
      : null;
  const snapDespues =
    item.metadata &&
    typeof item.metadata.snapshotDespues === "object" &&
    item.metadata.snapshotDespues !== null
      ? (item.metadata.snapshotDespues as Record<string, unknown>)
      : null;
  if (!snapAntes) return [];
  return Object.keys(snapAntes)
    .map((k) => {
      const actual = snapDespues ? formatearValorPlano(snapDespues[k]) : "—";
      const restaurar = formatearValorPlano(snapAntes[k]);
      return { campo: k, antes: actual, despues: restaurar };
    })
    .filter((c) => c.antes !== c.despues || !snapDespues);
}

function esMetaOculta(clave: string): boolean {
  return (
    clave === "cambios" ||
    clave === "diff" ||
    clave === "snapshotAntes" ||
    clave === "snapshotDespues" ||
    clave === "reversible" ||
    clave === "modulo"
  );
}

export function AuditoriaSistemaView() {
  const { usuario } = useAuth();
  const esSuperAdmin = Boolean(usuario?.esSuperAdmin);
  const [subTab, setSubTab] = useState<"eventos" | "alertas" | "almacenamiento">("eventos");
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
  const [jsonCrudoId, setJsonCrudoId] = useState<string | null>(null);

  const [enviandoDigest, setEnviandoDigest] = useState(false);
  const [digestMensaje, setDigestMensaje] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);

  const [eventoARevertir, setEventoARevertir] = useState<AuditoriaItem | null>(
    null
  );
  const [motivoReversion, setMotivoReversion] = useState("");
  const [revirtiendo, setRevirtiendo] = useState(false);
  const [errorReversion, setErrorReversion] = useState<string | null>(null);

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

  function abrirModalReversion(item: AuditoriaItem) {
    setEventoARevertir(item);
    setMotivoReversion("");
    setErrorReversion(null);
  }

  function cerrarModalReversion() {
    if (revirtiendo) return;
    setEventoARevertir(null);
    setMotivoReversion("");
    setErrorReversion(null);
  }

  async function confirmarReversion() {
    if (!eventoARevertir || revirtiendo) return;
    const motivoLimpio = motivoReversion.trim();
    if (motivoLimpio.length < 5) {
      setErrorReversion("Ingresá un motivo de al menos 5 caracteres.");
      return;
    }
    setRevirtiendo(true);
    setErrorReversion(null);
    setDigestMensaje(null);
    setError(null);
    try {
      const res = await samiWebApi.revertirAuditoriaSistema(
        eventoARevertir.id,
        motivoLimpio
      );
      setEventoARevertir(null);
      setMotivoReversion("");
      setDigestMensaje(res.mensaje);
      await cargarAuditoria();
    } catch (err) {
      setErrorReversion(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revertir este evento de auditoría."
      );
    } finally {
      setRevirtiendo(false);
    }
  }

  const filtrosExtraCount =
    (entidad ? 1 : 0) + (desde ? 1 : 0) + (hasta ? 1 : 0);

  const auditoriaHeaderSlot = (
    <header className="hidden flex-col justify-between gap-3 md:flex sm:flex-row sm:items-center">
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
  );

  const renderEventosPanel = () => (
    <div className="space-y-3 md:space-y-5">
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

      {/* Mobile CompactFilterBar */}
      <div className="md:hidden">
        <CompactFilterBar
          searchValue={q}
          onSearchChange={setQ}
          searchPlaceholder="Buscar en resumen de eventos..."
          searchAriaLabel="Buscar eventos de auditoría"
          filterCount={filtrosExtraCount}
          onOpenFilters={() => setMobileFiltersOpen(true)}
          onOpenActions={() => setMobileActionsOpen(true)}
          actionsAriaLabel="Acciones de auditoría"
          chips={[
            ...(entidad
              ? [
                  {
                    id: "aud-ent",
                    label: `Módulo: ${ETIQUETAS_MODULO[entidad] ?? entidad}`,
                    active: true,
                    removable: true,
                    onClick: () => {
                      setEntidad("");
                      setPage(1);
                    }
                  }
                ]
              : []),
            ...(desde
              ? [
                  {
                    id: "aud-desde",
                    label: `Desde: ${desde}`,
                    active: true,
                    removable: true,
                    onClick: () => {
                      setDesde("");
                      setPage(1);
                    }
                  }
                ]
              : []),
            ...(hasta
              ? [
                  {
                    id: "aud-hasta",
                    label: `Hasta: ${hasta}`,
                    active: true,
                    removable: true,
                    onClick: () => {
                      setHasta("");
                      setPage(1);
                    }
                  }
                ]
              : [])
          ]}
        />
      </div>

      {/* Barra de filtros desktop */}
      <section className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
        <div className="flex flex-wrap items-end gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar en el resumen de eventos..."
              className="h-10 w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-9 pr-3 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <select
            aria-label="Filtrar por módulo"
            value={entidad}
            onChange={(e) => {
              setEntidad(e.target.value);
              setPage(1);
            }}
            className="h-10 min-w-[165px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="">Módulo: Todos</option>
            <option value="Usuario">Usuarios</option>
            <option value="Persona">Personas</option>
            <option value="Invitacion">Invitaciones</option>
            <option value="CodigoUnionIglesia">Códigos temporales</option>
            <option value="Ministerio">Ministerios</option>
            <option value="Celula">Células</option>
            <option value="CronogramaActividad">Agenda (Horarios)</option>
            <option value="ReunionAgenda">Agenda (Eventos)</option>
            <option value="Iglesia">Configuración</option>
          </select>

          <div className="flex items-end gap-2">
            <div>
              <label
                htmlFor="auditoria-desde"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
              >
                Desde
              </label>
              <input
                id="auditoria-desde"
                type="date"
                value={desde}
                onChange={(e) => {
                  setDesde(e.target.value);
                  setPage(1);
                }}
                className="h-10 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="auditoria-hasta"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
              >
                Hasta
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="auditoria-hasta"
                  type="date"
                  value={hasta}
                  onChange={(e) => {
                    setHasta(e.target.value);
                    setPage(1);
                  }}
                  className="h-10 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                {hayFiltros ? (
                  <button
                    type="button"
                    onClick={limpiarFiltros}
                    aria-label="Limpiar filtros"
                    className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            </div>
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
            <div className="divide-y divide-[var(--border)] md:hidden">
              {items.map((item) => {
                const enlace = obtenerEnlaceEntidad(
                  item.entidad,
                  item.entidadId
                );
                const cambios = extraerCambios(item.metadata);
                const expandido = expandidoId === item.id;
                const puedeRevertir =
                  esSuperAdmin &&
                  !item.revertido &&
                  Boolean(item.puedeRevertirse ?? item.reversible);
                return (
                  <div key={item.id} className="space-y-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                          {item.accion}
                        </span>
                        {item.revertido ? (
                          <span className="inline-flex rounded-full border border-[#D8C5A0] bg-[#FDF6E7] px-2 py-0.5 text-[11px] font-semibold text-[#8A5A00] dark:border-[#6A4C18] dark:bg-[#35260C] dark:text-[#F4CA73]">
                            Revertido
                          </span>
                        ) : null}
                      </div>
                      <span className="text-xs tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                        {formatearFechaCordoba(item.createdAt)}
                      </span>
                    </div>
                    <p className="text-[15px] font-medium leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.resumen}
                    </p>
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      Ejecutor: {item.usuarioEmail}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {cambios.length > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandidoId(expandido ? null : item.id)
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-xs font-semibold text-[var(--text)]"
                        >
                          <span>
                            {expandido ? "Ocultar cambios" : "Ver cambios"}
                          </span>
                          {expandido ? (
                            <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                          )}
                        </button>
                      ) : null}
                      {enlace ? (
                        <Link
                          href={enlace.href}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border)] px-3 text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]"
                        >
                          <span>{enlace.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </Link>
                      ) : null}
                      {puedeRevertir ? (
                        <button
                          type="button"
                          onClick={() => abrirModalReversion(item)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5BABA] bg-[#FEF4F4] px-3 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FCE8E8] dark:border-[#6B3030] dark:bg-[#311A1A] dark:text-[#FCA5A5]"
                        >
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Revertir cambio</span>
                        </button>
                      ) : null}
                    </div>
                    {item.revertido ? (
                      <div className="rounded-xl border border-[#D8C5A0] bg-[#FDF6E7] px-3 py-2 text-xs text-[#7A4E00] dark:border-[#6A4C18] dark:bg-[#35260C] dark:text-[#F4CA73]">
                        <p className="font-semibold">
                          Evento revertido
                          {item.revertidoEn
                            ? ` · ${formatearFechaCordoba(item.revertidoEn)}`
                            : ""}
                        </p>
                        {item.revertidoPorEmail ? (
                          <p className="mt-0.5">
                            Ejecutor: {item.revertidoPorEmail}
                          </p>
                        ) : null}
                        {item.motivoReversion ? (
                          <p className="mt-0.5">
                            Justificación: {item.motivoReversion}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {expandido && cambios.length > 0 ? (
                      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]">
                        {cambios.map((c, idx) => (
                          <div key={`${item.id}-mob-chg-${idx}`} className="px-3 py-2 text-xs">
                            <p className="font-semibold text-[var(--text)]">
                              {c.campo}
                            </p>
                            <p className="mt-0.5 text-[var(--text-muted)]">
                              <span className="line-through">{c.antes}</span>
                              {" → "}
                              <span className="font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                                {c.despues}
                              </span>
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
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
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {items.map((item) => {
                    const expandido = expandidoId === item.id;
                    const enlace = obtenerEnlaceEntidad(
                      item.entidad,
                      item.entidadId
                    );
                    const cambios = extraerCambios(item.metadata);
                    const puedeRevertir =
                      esSuperAdmin &&
                      !item.revertido &&
                      Boolean(item.puedeRevertirse ?? item.reversible);
                    const tieneDetalle = Boolean(
                      item.metadata || enlace || item.revertido
                    );
                    const entradasPlanas = item.metadata
                      ? Object.entries(item.metadata).filter(
                          ([k]) => !esMetaOculta(k)
                        )
                      : [];
                    return (
                      <Fragment key={item.id}>
                        <tr className="hover:bg-[#F7F5F0]/60 dark:hover:bg-[#242725]/50">
                          <td className="whitespace-nowrap px-4 py-3 text-xs font-medium tabular-nums text-[#57534E] dark:text-[#C8C4BC]">
                            {formatearFechaCordoba(item.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.usuarioEmail}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                                {item.accion}
                              </span>
                              {item.revertido ? (
                                <span className="inline-flex rounded-full border border-[#D8C5A0] bg-[#FDF6E7] px-2 py-0.5 text-[11px] font-semibold text-[#8A5A00] dark:border-[#6A4C18] dark:bg-[#35260C] dark:text-[#F4CA73]">
                                  Revertido
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.resumen}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {puedeRevertir ? (
                                <button
                                  type="button"
                                  onClick={() => abrirModalReversion(item)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5BABA] bg-[#FEF4F4] px-2.5 py-1 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FCE8E8] dark:border-[#6B3030] dark:bg-[#311A1A] dark:text-[#FCA5A5]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                                  <span>Revertir</span>
                                </button>
                              ) : null}
                              {tieneDetalle ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandidoId(expandido ? null : item.id)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 py-1 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                                >
                                  <span>
                                    {expandido ? "Ocultar" : "Ver detalle"}
                                  </span>
                                  {expandido ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              ) : !puedeRevertir ? (
                                <span className="text-xs text-[#9E9B93]">—</span>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                        {expandido && tieneDetalle ? (
                          <tr className="bg-[#F7F5F0]/80 dark:bg-[#141514]/80">
                            <td colSpan={5} className="px-4 py-3.5">
                              <div className="space-y-3 rounded-xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                                    Detalle del cambio ({item.entidad})
                                  </p>
                                  <div className="flex flex-wrap items-center gap-2">
                                    {puedeRevertir ? (
                                      <button
                                        type="button"
                                        onClick={() => abrirModalReversion(item)}
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E5BABA] bg-[#FEF4F4] px-3 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FCE8E8] dark:border-[#6B3030] dark:bg-[#311A1A] dark:text-[#FCA5A5]"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                                        <span>Revertir cambio</span>
                                      </button>
                                    ) : null}
                                    {enlace ? (
                                      <Link
                                        href={enlace.href}
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#E6F2F4] px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#D5EAEE] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                                      >
                                        <span>{enlace.label}</span>
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </Link>
                                    ) : null}
                                    {item.metadata ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setJsonCrudoId(
                                            jsonCrudoId === item.id
                                              ? null
                                              : item.id
                                          )
                                        }
                                        className="inline-flex min-h-[32px] items-center rounded-lg border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-xs font-medium text-[#6E6B63] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]"
                                      >
                                        {jsonCrudoId === item.id
                                          ? "Ocultar JSON crudo"
                                          : "Ver JSON crudo"}
                                      </button>
                                    ) : null}
                                  </div>
                                </div>

                                {item.revertido ? (
                                  <div className="rounded-lg border border-[#D8C5A0] bg-[#FDF6E7] px-3.5 py-2.5 text-xs text-[#7A4E00] dark:border-[#6A4C18] dark:bg-[#35260C] dark:text-[#F4CA73]">
                                    <p className="font-semibold">
                                      Cambio revertido
                                      {item.revertidoEn
                                        ? ` el ${formatearFechaCordoba(item.revertidoEn)}`
                                        : ""}
                                      {item.revertidoPorEmail
                                        ? ` por ${item.revertidoPorEmail}`
                                        : ""}
                                    </p>
                                    {item.motivoReversion ? (
                                      <p className="mt-0.5">
                                        Justificación: {item.motivoReversion}
                                      </p>
                                    ) : null}
                                  </div>
                                ) : null}

                                {cambios.length > 0 ? (
                                  <div className="overflow-hidden rounded-lg border border-[#EFECE6] dark:border-[#2B2E2C]">
                                    <table className="w-full border-collapse text-left text-xs">
                                      <thead>
                                        <tr className="border-b border-[#EFECE6] bg-[#F7F5F0] text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                                          <th className="px-3 py-2">Campo</th>
                                          <th className="px-3 py-2">Antes</th>
                                          <th className="px-3 py-2">Después</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                                        {cambios.map((c, idx) => (
                                          <tr key={`${item.id}-chg-${idx}`}>
                                            <td className="px-3 py-2 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                              {c.campo}
                                            </td>
                                            <td className="px-3 py-2 text-[#78746C] line-through dark:text-[#9E9B93]">
                                              {c.antes}
                                            </td>
                                            <td className="px-3 py-2 font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                                              → {c.despues}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                ) : entradasPlanas.length > 0 ? (
                                  <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                    {entradasPlanas.map(([k, v]) => (
                                      <div
                                        key={`${item.id}-kv-${k}`}
                                        className="rounded-lg border border-[#EFECE6] bg-[#F7F5F0]/70 px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]"
                                      >
                                        <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                                          {k}
                                        </dt>
                                        <dd className="mt-0.5 break-words text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                          {typeof v === "object"
                                            ? JSON.stringify(v)
                                            : String(v)}
                                        </dd>
                                      </div>
                                    ))}
                                  </dl>
                                ) : null}

                                {jsonCrudoId === item.id && item.metadata ? (
                                  <pre className="overflow-x-auto rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#141514] dark:text-[#F3F2EE]">
                                    {JSON.stringify(item.metadata, null, 2)}
                                  </pre>
                                ) : null}
                              </div>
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

  const cambiosReversion = eventoARevertir
    ? eventoARevertir.cambiosInversos && eventoARevertir.cambiosInversos.length > 0
      ? eventoARevertir.cambiosInversos
      : extraerCambiosParaReversion(eventoARevertir)
    : [];

  return (
    <div className="space-y-3 md:space-y-4">
      {usuario?.esSuperAdmin ? <UsuariosEnLineaCard compact /> : null}
      <SwipeableTabPager
        ariaLabel="Secciones de Auditoría del Sistema"
        activeTabId={subTab}
        onTabChange={(id) =>
          setSubTab(id as "eventos" | "alertas" | "almacenamiento")
        }
        headerSlot={auditoriaHeaderSlot}
        tabs={[
          {
            id: "eventos",
            label: "Registro de Eventos",
            render: renderEventosPanel
          },
          {
            id: "alertas",
            label: "Alertas y Notificaciones",
            render: () => (
              <div className="space-y-4">
                <AlertasAuditoriaCard />
                {esSuperAdmin ? <SuperAdminAlertasCard /> : null}
              </div>
            )
          },
          ...(esSuperAdmin
            ? [
                {
                  id: "almacenamiento",
                  label: "Almacenamiento",
                  render: () => <AuditoriaStorageTab />
                }
              ]
            : [])
        ]}
      />

      <BottomSheet
        open={Boolean(eventoARevertir)}
        title="Revertir evento de auditoría"
        subtitle={
          eventoARevertir
            ? `${eventoARevertir.accion} · ${formatearFechaCordoba(eventoARevertir.createdAt)}`
            : undefined
        }
        stickyLayout
        maxWidthClass="sm:max-w-xl"
        maxHeightClass="max-h-[90dvh]"
        onClose={cerrarModalReversion}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={revirtiendo}
              onClick={cerrarModalReversion}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-soft)] disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={revirtiendo || motivoReversion.trim().length < 5}
              onClick={() => void confirmarReversion()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#991B1B] px-4 text-sm font-semibold text-white transition hover:bg-[#7F1D1D] disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
              <span>
                {revirtiendo ? "Revirtiendo..." : "Confirmar rollback"}
              </span>
            </button>
          </div>
        }
      >
        {eventoARevertir ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E5BABA] bg-[#FEF4F4] p-3 text-xs text-[#7F1D1D] dark:border-[#6B3030] dark:bg-[#311A1A] dark:text-[#FCA5A5]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
              <p className="leading-relaxed">
                Esta acción restaurará el estado previo dentro de una transacción
                atómica y registrará un nuevo evento{" "}
                <strong className="font-semibold">EVENTO_REVERTIDO</strong> en la
                auditoría.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Evento seleccionado
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--text)]">
                {eventoARevertir.resumen}
              </p>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Ejecutado por {eventoARevertir.usuarioEmail}
              </p>
            </div>

            {cambiosReversion.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-[var(--border)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-soft)] text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      <th className="px-3 py-2">Campo</th>
                      <th className="px-3 py-2">Valor actual</th>
                      <th className="px-3 py-2">Valor a restaurar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {cambiosReversion.map((c, idx) => (
                      <tr key={`rev-${idx}`}>
                        <td className="px-3 py-2 font-semibold text-[var(--text)]">
                          {c.campo}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-muted)] line-through">
                          {c.antes}
                        </td>
                        <td className="px-3 py-2 font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                          {c.despues}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-xl border border-[var(--border)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
                Se restaurarán los valores del snapshot previo almacenado en este
                evento.
              </p>
            )}

            <div>
              <label
                htmlFor="motivo-reversion"
                className="mb-1.5 block text-xs font-semibold text-[var(--text)]"
              >
                Justificación del rollback *
              </label>
              <textarea
                id="motivo-reversion"
                rows={3}
                value={motivoReversion}
                onChange={(e) => {
                  setMotivoReversion(e.target.value);
                  if (errorReversion) setErrorReversion(null);
                }}
                placeholder="Describí brevemente por qué se deshace este cambio (mínimo 5 caracteres)..."
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:outline-none"
              />
              <p className="mt-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                {motivoReversion.trim().length} / 500 caracteres (mínimo 5)
              </p>
            </div>

            {errorReversion ? (
              <p
                role="alert"
                className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-3 py-2 text-xs font-semibold text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
              >
                {errorReversion}
              </p>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      <FilterBottomSheet
        open={mobileFiltersOpen}
        title="Filtrar auditoría"
        resultCount={total}
        onClear={limpiarFiltros}
        onClose={() => setMobileFiltersOpen(false)}
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Módulo
          </label>
          <select
            aria-label="Filtrar por módulo"
            value={entidad}
            onChange={(e) => {
              setEntidad(e.target.value);
              setPage(1);
            }}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
          >
            <option value="">Módulo: Todos</option>
            <option value="Usuario">Usuarios</option>
            <option value="Persona">Personas</option>
            <option value="Invitacion">Invitaciones</option>
            <option value="CodigoUnionIglesia">Códigos temporales</option>
            <option value="Ministerio">Ministerios</option>
            <option value="Celula">Células</option>
            <option value="CronogramaActividad">Agenda (Horarios)</option>
            <option value="ReunionAgenda">Agenda (Eventos)</option>
            <option value="Iglesia">Configuración</option>
          </select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="mob-aud-desde"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Desde
            </label>
            <input
              id="mob-aud-desde"
              type="date"
              value={desde}
              onChange={(e) => {
                setDesde(e.target.value);
                setPage(1);
              }}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="mob-aud-hasta"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Hasta
            </label>
            <input
              id="mob-aud-hasta"
              type="date"
              value={hasta}
              onChange={(e) => {
                setHasta(e.target.value);
                setPage(1);
              }}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
        </div>
      </FilterBottomSheet>

      <ActionBottomSheet
        open={mobileActionsOpen}
        title="Acciones de auditoría"
        actions={[
          {
            id: "aud-digest",
            label: enviandoDigest
              ? "Enviando digest..."
              : "Enviar digest semanal de prueba",
            description: "Envía el resumen operativo por correo al equipo",
            icon: Mail,
            tone: "accent",
            disabled: enviandoDigest,
            onClick: () => void manejarEnviarDigestPrueba()
          }
        ]}
        onClose={() => setMobileActionsOpen(false)}
      />
    </div>
  );
}

type CampoPreferenciaAdmin =
  | "nuevoUsuarioEmail"
  | "nuevoUsuarioPush"
  | "invitacionCanjeadaEmail"
  | "invitacionCanjeadaPush";

interface PreferenciasAdminState {
  nuevoUsuarioEmail: boolean;
  nuevoUsuarioPush: boolean;
  invitacionCanjeadaEmail: boolean;
  invitacionCanjeadaPush: boolean;
}

const EVENTOS_ALERTA: Array<{
  id: string;
  titulo: string;
  descripcion: string;
  campoEmail: CampoPreferenciaAdmin;
  campoPush: CampoPreferenciaAdmin;
}> = [
  {
    id: "nuevo-usuario",
    titulo: "Nuevo usuario registrado",
    descripcion:
      "Notifica cuando alguien crea una cuenta nueva con Google, correo/OTP o alta administrativa.",
    campoEmail: "nuevoUsuarioEmail",
    campoPush: "nuevoUsuarioPush"
  },
  {
    id: "invitacion-canjeada",
    titulo: "Código de invitación canjeado",
    descripcion:
      "Notifica cuando un usuario se vincula a una iglesia usando un código de taller (RIO-XXXX) o invitación personal.",
    campoEmail: "invitacionCanjeadaEmail",
    campoPush: "invitacionCanjeadaPush"
  }
];

const CATEGORIAS_ALERTA_AUDITORIA: Array<{
  id: CategoriaAlertaAuditoriaDto;
  titulo: string;
  descripcion: string;
}> = [
  {
    id: "cambiosRolPermisos",
    titulo: "Cambios de rol y permisos",
    descripcion:
      "Actualizaciones de rol, estado de cuenta o permisos de ministerios."
  },
  {
    id: "eliminacionPersonas",
    titulo: "Eliminación lógica de personas",
    descripcion: "Bajas por error en el directorio y cambios de estado críticos."
  },
  {
    id: "reversionesAuditoria",
    titulo: "Reversiones de auditoría (Rollback)",
    descripcion: "Cuando un Super-Admin deshace un evento operativo."
  },
  {
    id: "cambiosMinisteriosAgenda",
    titulo: "Cambios en ministerios y agenda",
    descripcion: "Altas, ediciones o bajas de ministerios, horarios y reuniones."
  },
  {
    id: "cambiosCelulasConfig",
    titulo: "Cambios en células y configuración",
    descripcion: "Modificaciones en células o configuración general de iglesia."
  }
];

const MODOS_ENTREGA: Array<{
  id: ModoEntregaAlertaAuditoriaDto;
  label: string;
}> = [
  { id: "INMEDIATA", label: "Inmediata" },
  { id: "DIGEST", label: "Digest" },
  { id: "DESACTIVADA", label: "Off" }
];

const PREFERENCIAS_AUDITORIA_DEFAULT: PreferenciasAlertasAuditoriaDto = {
  canalEmail: true,
  canalPush: true,
  categorias: {
    cambiosRolPermisos: "INMEDIATA",
    eliminacionPersonas: "INMEDIATA",
    reversionesAuditoria: "INMEDIATA",
    cambiosMinisteriosAgenda: "DIGEST",
    cambiosCelulasConfig: "DIGEST"
  }
};

function AlertasAuditoriaCard() {
  const [prefs, setPrefs] = useState<PreferenciasAlertasAuditoriaDto>(
    PREFERENCIAS_AUDITORIA_DEFAULT
  );
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    void samiWebApi
      .obtenerPreferenciasAlertasAuditoria()
      .then((res) => {
        if (activo) setPrefs(res);
      })
      .catch(() => {
        if (activo) setPrefs(PREFERENCIAS_AUDITORIA_DEFAULT);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  async function guardarParcial(
    next: PreferenciasAlertasAuditoriaDto,
    parcial: Parameters<typeof samiWebApi.guardarPreferenciasAlertasAuditoria>[0]
  ) {
    const prev = prefs;
    setPrefs(next);
    setGuardando(true);
    setError(null);
    setFeedback(null);
    try {
      const saved = await samiWebApi.guardarPreferenciasAlertasAuditoria(parcial);
      setPrefs(saved);
      setFeedback("Preferencias guardadas.");
    } catch (err) {
      setPrefs(prev);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar las preferencias de alertas."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] p-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#67C6D4]">
            <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[var(--text)]">
              Notificaciones de eventos críticos
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Elegí cómo recibir cada categoría operativa (RN-06 siempre queda
              excluido).
            </p>
          </div>
        </div>
        {feedback ? (
          <span className="shrink-0 rounded-full border border-[#B7DDE3] bg-[#E6F2F4] px-2.5 py-1 text-[11px] font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
            {feedback}
          </span>
        ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="border-b border-[var(--border)] bg-[#FDECEC] px-4 py-2.5 text-xs font-semibold text-[#B91C1C]"
        >
          {error}
        </p>
      ) : null}

      {/* Canales globales */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border)] border-b border-[var(--border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {(
          [
            {
              key: "canalEmail" as const,
              label: "Correo electrónico",
              desc: "Envía alertas inmediatas por email.",
              Icon: Mail
            },
            {
              key: "canalPush" as const,
              label: "Notificación Push",
              desc: "Avisos en Web Push / app móvil.",
              Icon: Smartphone
            }
          ] as const
        ).map(({ key, label, desc, Icon }) => {
          const activo = Boolean(prefs[key]);
          return (
            <div
              key={key}
              className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Icon
                  className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text)]">
                    {label}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{desc}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={activo}
                aria-label={label}
                disabled={cargando || guardando}
                onClick={() =>
                  void guardarParcial(
                    { ...prefs, [key]: !activo },
                    { [key]: !activo }
                  )
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition disabled:opacity-50 ${
                  activo
                    ? "bg-[#005A70]"
                    : "bg-[#D6D3CB] dark:bg-[#3A3D3B]"
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${
                    activo ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          );
        })}
      </div>

      {/* Categorías en filas divide-y */}
      <div className="divide-y divide-[var(--border)]">
        {CATEGORIAS_ALERTA_AUDITORIA.map((cat) => {
          const modoActual = prefs.categorias[cat.id];
          return (
            <div
              key={cat.id}
              className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-[var(--text)]">
                  {cat.titulo}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {cat.descripcion}
                </p>
              </div>
              <div
                role="group"
                aria-label={`Modo de alerta para ${cat.titulo}`}
                className="grid shrink-0 grid-cols-3 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1"
              >
                {MODOS_ENTREGA.map((modo) => {
                  const seleccionado = modoActual === modo.id;
                  return (
                    <button
                      key={modo.id}
                      type="button"
                      disabled={cargando || guardando}
                      aria-pressed={seleccionado}
                      onClick={() => {
                        if (seleccionado) return;
                        void guardarParcial(
                          {
                            ...prefs,
                            categorias: {
                              ...prefs.categorias,
                              [cat.id]: modo.id
                            }
                          },
                          {
                            categorias: { [cat.id]: modo.id }
                          }
                        );
                      }}
                      className={`inline-flex min-h-[44px] items-center justify-center rounded-lg px-3 text-xs font-semibold transition sm:min-h-[36px] ${
                        seleccionado
                          ? "bg-[#005A70] text-white"
                          : "text-[var(--text-muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {modo.label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function SuperAdminAlertasCard() {
  const { usuario } = useAuth();
  const [prefs, setPrefs] = useState<PreferenciasAdminState | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!usuario?.esSuperAdmin) return;
    let activo = true;
    void samiWebApi
      .obtenerPreferenciasNotifAdmin()
      .then((res) => {
        if (activo) setPrefs(res);
      })
      .catch(() => {
        if (activo) {
          setPrefs({
            nuevoUsuarioEmail: true,
            nuevoUsuarioPush: true,
            invitacionCanjeadaEmail: true,
            invitacionCanjeadaPush: true
          });
        }
      });
    return () => {
      activo = false;
    };
  }, [usuario?.esSuperAdmin]);

  if (!usuario?.esSuperAdmin) return null;

  async function alternar(campo: CampoPreferenciaAdmin) {
    if (!prefs || guardando) return;
    const next: PreferenciasAdminState = { ...prefs, [campo]: !prefs[campo] };
    setPrefs(next);
    setGuardando(true);
    setError(null);
    try {
      const saved = await samiWebApi.guardarPreferenciasNotifAdmin(next);
      setPrefs(saved);
    } catch (err) {
      setPrefs(prefs);
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar tus preferencias de alertas."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <section className="space-y-4 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#67C6D4]">
          <Bell className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Alertas de Super Administrador
          </h2>
          <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Configurá de forma independiente qué eventos de plataforma querés
            recibir por correo electrónico o notificación Web Push.
          </p>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl bg-[#FDECEC] px-3.5 py-2.5 text-xs font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {EVENTOS_ALERTA.map((ev) => (
          <div
            key={ev.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/60 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
          >
            <div>
              <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {ev.titulo}
              </p>
              <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {ev.descripcion}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {(
                [
                  {
                    campo: ev.campoEmail,
                    etiqueta: "Correo electrónico",
                    sr: `Recibir correo para ${ev.titulo}`
                  },
                  {
                    campo: ev.campoPush,
                    etiqueta: "Notificación Web Push",
                    sr: `Recibir Web Push para ${ev.titulo}`
                  }
                ] as const
              ).map((canal, idx) => {
                const activo = Boolean(prefs?.[canal.campo]);
                return (
                  <div
                    key={canal.campo}
                    className={`flex items-center justify-between gap-3 ${
                      idx > 0
                        ? "border-t border-[#EFECE6] pt-2 dark:border-[#2B2E2C]"
                        : ""
                    }`}
                  >
                    <span className="text-xs font-medium text-[#57534E] dark:text-[#C8C4BC]">
                      {canal.etiqueta}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={activo}
                      disabled={!prefs || guardando}
                      onClick={() => void alternar(canal.campo)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition disabled:opacity-50 ${
                        activo
                          ? "bg-[#005A70]"
                          : "bg-[#D6D3CB] dark:bg-[#3A3D3B]"
                      }`}
                    >
                      <span className="sr-only">{canal.sr}</span>
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                          activo ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
