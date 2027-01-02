"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  MapPin,
  SlidersHorizontal
} from "lucide-react";
import { useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ObjetivoSuscripcionAgendaPortalDto,
  PortalActividadPublicaDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";

const DIAS_SEMANA_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function formatearMesKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, "0")}`;
}

function formatearYmd(year: number, monthIndex0: number, day: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function formatearEncabezadoDia(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1, 15, 0));
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "long",
    day: "numeric",
    month: "long"
  }).format(dt);
}

function hoyCordobaParts(): { year: number; month0: number; day: number; ymd: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2027");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "01");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "01");
  return { year: y, month0: m - 1, day: d, ymd: formatearYmd(y, m - 1, d) };
}

export function PortalAgendaView() {
  const queryClient = useQueryClient();
  const hoy = useMemo(() => hoyCordobaParts(), []);

  const [vista, setVista] = useState<"calendario" | "lista">("calendario");
  const [anio, setAnio] = useState(hoy.year);
  const [mes0, setMes0] = useState(hoy.month0);
  const [diaSeleccionado, setDiaSeleccionado] = useState<string>(hoy.ymd);
  const [soloSuscripciones, setSoloSuscripciones] = useState(false);
  const [sheetSubsOpen, setSheetSubsOpen] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const mesKey = formatearMesKey(anio, mes0);
  const tituloMes = useMemo(() => {
    const dt = new Date(Date.UTC(anio, mes0, 15, 12, 0));
    return new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Cordoba",
      month: "long",
      year: "numeric"
    }).format(dt);
  }, [anio, mes0]);

  const agendaQuery = useQuery({
    queryKey: samiQueryKeys.portalAgendaMes(mesKey, soloSuscripciones),
    queryFn: () =>
      samiWebApi.obtenerPortalAgenda({
        mes: mesKey,
        soloSuscripciones
      })
  });

  const subsQuery = useQuery({
    queryKey: samiQueryKeys.portalSuscripciones(),
    queryFn: () => samiWebApi.listarSuscripcionesAgendaPortal(),
    enabled: sheetSubsOpen
  });

  const actividadesPorFecha = useMemo(() => {
    const map = new Map<string, PortalActividadPublicaDto[]>();
    for (const act of agendaQuery.data?.actividades ?? []) {
      const list = map.get(act.fecha) ?? [];
      list.push(act);
      map.set(act.fecha, list);
    }
    return map;
  }, [agendaQuery.data]);

  const gruposPorFecha = useMemo(
    () =>
      Array.from(actividadesPorFecha.entries()).sort(([a], [b]) =>
        a.localeCompare(b)
      ),
    [actividadesPorFecha]
  );

  // Grilla mensual comenzando en Lunes
  const celdasMes = useMemo(() => {
    const primerDia = new Date(Date.UTC(anio, mes0, 1));
    const offsetLunes = (primerDia.getUTCDay() + 6) % 7;
    const totalDias = new Date(Date.UTC(anio, mes0 + 1, 0)).getUTCDate();
    const celdas: Array<{ ymd: string | null; dia: number | null }> = [];
    for (let i = 0; i < offsetLunes; i++) {
      celdas.push({ ymd: null, dia: null });
    }
    for (let d = 1; d <= totalDias; d++) {
      celdas.push({ ymd: formatearYmd(anio, mes0, d), dia: d });
    }
    return celdas;
  }, [anio, mes0]);

  const moverMes = (delta: number) => {
    const next = new Date(Date.UTC(anio, mes0 + delta, 1));
    setAnio(next.getUTCFullYear());
    setMes0(next.getUTCMonth());
    setDiaSeleccionado(formatearYmd(next.getUTCFullYear(), next.getUTCMonth(), 1));
  };

  const irHoy = () => {
    setAnio(hoy.year);
    setMes0(hoy.month0);
    setDiaSeleccionado(hoy.ymd);
  };

  const toggleSuscripcion = async (
    params: {
      tipoObjetivo: "REUNIONES_GENERALES" | "MINISTERIO" | "CRONOGRAMA";
      objetivoId?: string | null;
      suscripto: boolean;
      recibirPush?: boolean;
    },
    claveObjetivo?: string
  ) => {
    setErrorToast(null);
    const prevSubs = queryClient.getQueryData<{
      objetivos: ObjetivoSuscripcionAgendaPortalDto[];
    }>(samiQueryKeys.portalSuscripciones());
    if (prevSubs && claveObjetivo) {
      queryClient.setQueryData(samiQueryKeys.portalSuscripciones(), {
        objetivos: prevSubs.objetivos.map((o) =>
          o.claveObjetivo === claveObjetivo
            ? {
                ...o,
                suscripto: params.suscripto,
                recibirPush: params.recibirPush ?? o.recibirPush
              }
            : o
        )
      });
    }
    try {
      await samiWebApi.actualizarSuscripcionAgendaPortal({
        tipoObjetivo: params.tipoObjetivo,
        objetivoId: params.objetivoId ?? null,
        suscripto: params.suscripto,
        recibirPush: params.recibirPush ?? true
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalSuscripciones()
        }),
        queryClient.invalidateQueries({
          queryKey: samiQueryKeys.portalAgendaMes(mesKey, soloSuscripciones)
        })
      ]);
    } catch (err) {
      if (prevSubs) {
        queryClient.setQueryData(samiQueryKeys.portalSuscripciones(), prevSubs);
      }
      setErrorToast(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu suscripción."
      );
    }
  };

  const actividadesDiaSeleccionado =
    actividadesPorFecha.get(diaSeleccionado) ?? [];

  const renderActividadCard = (act: PortalActividadPublicaDto) => {
    const tipoObjetivo = act.cronogramaId
      ? "CRONOGRAMA"
      : act.ministerioId
        ? "MINISTERIO"
        : "REUNIONES_GENERALES";
    const objetivoId = act.cronogramaId ?? act.ministerioId ?? null;

    return (
      <article
        key={act.id}
        className="flex flex-col justify-between gap-2.5 p-4 sm:flex-row sm:items-start"
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: act.colorAcento || "#005A70" }}
            />
            <h3 className="text-[15.5px] font-semibold text-[var(--text)]">
              {act.titulo}
            </h3>
            {act.estadoReceso ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                En receso
              </span>
            ) : act.estadoExcepcion === "CANCELADA" ? (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
                Cancelada
              </span>
            ) : act.estadoExcepcion === "REPROGRAMADA" ? (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                Reprogramada
              </span>
            ) : null}
          </div>

          <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs font-medium text-[#005A70] tabular-nums dark:text-[#7DD3DF]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {act.horaInicio}
              {act.horaFin ? ` – ${act.horaFin}` : ""} hs
            </span>
            {act.lugar ? (
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {act.lugar}
              </span>
            ) : null}
          </p>

          {act.avisoEstado ? (
            <p className="text-xs font-medium text-amber-800 dark:text-amber-200">
              {act.avisoEstado}
            </p>
          ) : null}
          {act.descripcion ? (
            <p className="text-sm leading-relaxed text-[var(--text-muted)]">
              {act.descripcion}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() =>
            void toggleSuscripcion(
              {
                tipoObjetivo,
                objetivoId,
                suscripto: !act.suscripto,
                recibirPush: true
              },
              act.claveObjetivo
            )
          }
          className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
            act.suscripto
              ? "border-[#2F6B5D]/40 bg-[#E9F2EC] text-[#2F6B5D] dark:border-[#7EC7B4]/30 dark:bg-[#1A2F24] dark:text-[#7EC7B4]"
              : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)] hover:opacity-85"
          }`}
        >
          <Bell className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{act.suscripto ? "Siguiendo" : "Seguir"}</span>
        </button>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
            <CalendarDays
              className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Agenda de la Iglesia</span>
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Actividades públicas y reuniones generales en solo lectura.
          </p>
        </div>

        {/* Toggle Calendario | Lista */}
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-1">
          <button
            type="button"
            onClick={() => setVista("calendario")}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              vista === "calendario"
                ? "bg-[var(--surface)] text-[#005A70] shadow-sm dark:text-[#7DD3DF]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Calendario</span>
          </button>
          <button
            type="button"
            onClick={() => setVista("lista")}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
              vista === "lista"
                ? "bg-[var(--surface)] text-[#005A70] shadow-sm dark:text-[#7DD3DF]"
                : "text-[var(--text-muted)]"
            }`}
          >
            <List className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Lista</span>
          </button>
        </div>
      </header>

      {/* Barra de suscripciones y filtro */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-0.5">
          <button
            type="button"
            onClick={() => setSoloSuscripciones(false)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
              !soloSuscripciones
                ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                : "text-[var(--text-muted)]"
            }`}
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => setSoloSuscripciones(true)}
            className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
              soloSuscripciones
                ? "bg-[var(--surface)] text-[#2F6B5D] shadow-sm dark:text-[#7EC7B4]"
                : "text-[var(--text-muted)]"
            }`}
          >
            Mis suscripciones
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSheetSubsOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:opacity-85"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#005A70] dark:text-[#7DD3DF]" aria-hidden="true" />
          <span>Gestionar suscripciones</span>
        </button>
      </div>

      {errorToast ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {errorToast}
        </div>
      ) : null}

      {/* Navegación mensual */}
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5">
        <button
          type="button"
          onClick={() => moverMes(-1)}
          aria-label="Mes anterior"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2.5">
          <h2 className="text-[15.5px] font-bold capitalize text-[var(--text)]">
            {tituloMes}
          </h2>
          <button
            type="button"
            onClick={irHoy}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1 text-[11px] font-semibold text-[#005A70] dark:text-[#7DD3DF]"
          >
            Hoy
          </button>
        </div>
        <button
          type="button"
          onClick={() => moverMes(1)}
          aria-label="Mes siguiente"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {agendaQuery.isLoading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      ) : vista === "calendario" ? (
        <div className="space-y-4">
          {/* Grilla mensual 7 columnas */}
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 sm:p-4">
            <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {DIAS_SEMANA_CORTOS.map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {celdasMes.map((celda, idx) => {
                if (!celda.ymd || !celda.dia) {
                  return <div key={`empty-${idx}`} className="min-h-[48px] sm:min-h-[68px]" />;
                }
                const items = actividadesPorFecha.get(celda.ymd) ?? [];
                const seleccionado = celda.ymd === diaSeleccionado;
                const esHoy = celda.ymd === hoy.ymd;
                return (
                  <button
                    key={celda.ymd}
                    type="button"
                    onClick={() => setDiaSeleccionado(celda.ymd!)}
                    className={`flex min-h-[50px] flex-col items-center justify-start rounded-xl border p-1 transition sm:min-h-[72px] sm:items-stretch sm:p-1.5 ${
                      seleccionado
                        ? "border-[#005A70] bg-[#E6F2F4]/70 dark:border-[#67C6D4] dark:bg-[#0F2A30]"
                        : "border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-soft)]"
                    }`}
                  >
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                        esHoy
                          ? "bg-[#005A70] text-white"
                          : "text-[var(--text)]"
                      }`}
                    >
                      {celda.dia}
                    </span>

                    {/* Mobile: puntos de color */}
                    {items.length > 0 ? (
                      <div className="mt-1 flex flex-wrap justify-center gap-1 sm:hidden">
                        {items.slice(0, 3).map((act) => (
                          <span
                            key={act.id}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: act.colorAcento || "#005A70" }}
                          />
                        ))}
                      </div>
                    ) : null}

                    {/* Desktop: mini chips */}
                    <div className="mt-1 hidden space-y-0.5 sm:block">
                      {items.slice(0, 2).map((act) => (
                        <div
                          key={act.id}
                          className="truncate rounded px-1 py-0.5 text-left text-[10px] font-semibold text-white"
                          style={{ backgroundColor: act.colorAcento || "#005A70" }}
                        >
                          {act.horaInicio} {act.titulo}
                        </div>
                      ))}
                      {items.length > 2 ? (
                        <p className="text-left text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
                          +{items.length - 2} más
                        </p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detalle del día seleccionado */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {formatearEncabezadoDia(diaSeleccionado)}
            </h3>
            {actividadesDiaSeleccionado.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--text-muted)]">
                {soloSuscripciones
                  ? "No tenés actividades suscriptas para este día."
                  : "Sin actividades públicas programadas para este día."}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                {actividadesDiaSeleccionado.map(renderActividadCard)}
              </div>
            )}
          </section>
        </div>
      ) : gruposPorFecha.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--text-muted)]">
          {soloSuscripciones
            ? "No hay actividades suscriptas en este mes."
            : "No hay actividades públicas programadas en este mes."}
        </div>
      ) : (
        <div className="space-y-4">
          {gruposPorFecha.map(([fecha, items]) => (
            <section key={fecha} className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {formatearEncabezadoDia(fecha)}
              </h2>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                {items.map(renderActividadCard)}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Sheet de gestión de suscripciones */}
      <BottomSheet
        open={sheetSubsOpen}
        title="Gestionar suscripciones"
        subtitle="Elegí qué actividades públicas querés seguir y recibir recordatorios"
        onClose={() => setSheetSubsOpen(false)}
      >
        <div className="space-y-3">
          {subsQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              Cargando actividades disponibles...
            </p>
          ) : (subsQuery.data?.objetivos ?? []).length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              No hay actividades públicas disponibles para seguir.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {(subsQuery.data?.objetivos ?? []).map((obj) => (
                <li
                  key={obj.claveObjetivo}
                  className="flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: obj.colorAcento }}
                        aria-hidden="true"
                      />
                      <p className="truncate text-sm font-semibold text-[var(--text)]">
                        {obj.titulo}
                      </p>
                    </div>
                    {obj.subtitulo ? (
                      <p className="pl-4 text-xs text-[var(--text-muted)]">
                        {obj.subtitulo}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleSuscripcion(
                          {
                            tipoObjetivo: obj.tipoObjetivo,
                            objetivoId: obj.objetivoId,
                            suscripto: !obj.suscripto,
                            recibirPush: obj.recibirPush
                          },
                          obj.claveObjetivo
                        )
                      }
                      className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold transition ${
                        obj.suscripto
                          ? "border-[#2F6B5D]/40 bg-[#E9F2EC] text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]"
                          : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                      }`}
                    >
                      {obj.suscripto ? "Siguiendo" : "Seguir"}
                    </button>
                    {obj.suscripto ? (
                      <button
                        type="button"
                        onClick={() =>
                          void toggleSuscripcion(
                            {
                              tipoObjetivo: obj.tipoObjetivo,
                              objetivoId: obj.objetivoId,
                              suscripto: true,
                              recibirPush: !obj.recibirPush
                            },
                            obj.claveObjetivo
                          )
                        }
                        aria-label={
                          obj.recibirPush
                            ? `Desactivar recordatorios Push para ${obj.titulo}`
                            : `Activar recordatorios Push para ${obj.titulo}`
                        }
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border ${
                          obj.recibirPush
                            ? "border-[#005A70]/40 bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                            : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text-muted)]"
                        }`}
                      >
                        <Bell className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11.5px] text-[var(--text-muted)]">
            Los recordatorios Push llegan antes de cada actividad si habilitaste las notificaciones en tu navegador.
          </p>
        </div>
      </BottomSheet>
    </div>
  );
}
