"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  MapPin,
  Megaphone,
  Pin,
  X
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  EnlaceRutaInternaSeguraSchema,
  MiProximoTurnoItemDto,
  PortalInicioResponseDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { PortadaIglesiaWidget } from "../dashboard/PortadaIglesiaWidget";
import { PlanLecturaHoyWidget } from "../lectura-biblica/PlanLecturaHoyWidget";

function formatearFechaCorta(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    day: "numeric",
    month: "short"
  }).format(dt);
}

function formatearDiaSemanaFecha(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2027, (m ?? 1) - 1, d ?? 1, 15, 0));
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short",
    day: "numeric",
    month: "short"
  }).format(dt);
}

export function PortalInicioView() {
  const queryClient = useQueryClient();
  const [errorTurno, setErrorTurno] = useState<string | null>(null);

  const inicioQuery = useQuery({
    queryKey: samiQueryKeys.portalInicio(),
    queryFn: () => samiWebApi.obtenerPortalInicio()
  });

  const responderTurnoMutation = useMutation({
    mutationFn: (vars: {
      turnoId: string;
      estado: "CONFIRMADO" | "RECHAZADO";
    }) =>
      samiWebApi.responderMiTurno(vars.turnoId, {
        estado: vars.estado
      }),
    onMutate: async (vars) => {
      setErrorTurno(null);
      await queryClient.cancelQueries({ queryKey: samiQueryKeys.portalInicio() });
      const prev = queryClient.getQueryData<PortalInicioResponseDto>(
        samiQueryKeys.portalInicio()
      );
      if (prev) {
        const nextTurnos: MiProximoTurnoItemDto[] =
          vars.estado === "RECHAZADO"
            ? prev.misTurnos.filter((t) => t.id !== vars.turnoId)
            : prev.misTurnos.map((t) =>
                t.id === vars.turnoId ? { ...t, estado: vars.estado } : t
              );
        queryClient.setQueryData<PortalInicioResponseDto>(
          samiQueryKeys.portalInicio(),
          { ...prev, misTurnos: nextTurnos }
        );
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(samiQueryKeys.portalInicio(), ctx.prev);
      }
      setErrorTurno(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu turno. Intentá nuevamente."
      );
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.portalInicio()
      });
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.misProximosTurnosRoot()
      });
    }
  });

  const data = inicioQuery.data;
  const anuncios = data?.anuncios ?? [];
  const actividades = data?.proximasActividades ?? [];
  const misTurnos: MiProximoTurnoItemDto[] = data?.misTurnos ?? [];

  return (
    <div className="space-y-5">
      {/* 1. Banner panorámico rotativo */}
      <PortadaIglesiaWidget />

      {/* 2. Widget compacto Plan de Lectura de Hoy */}
      <PlanLecturaHoyWidget verPlanHref="/portal/biblioteca?tab=plan-lectura" />

      {/* 3. Anuncios / Novedades */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-[var(--text)]">
            <Megaphone
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Anuncios y Novedades</span>
          </h2>
        </div>

        {inicioQuery.isLoading ? (
          <div className="space-y-2.5">
            <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
            <div className="h-20 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          </div>
        ) : anuncios.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm text-[var(--text-muted)]">
            No hay anuncios vigentes en este momento.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {anuncios.map((anuncio) => {
              const enlaceSeguro =
                anuncio.enlaceRuta &&
                EnlaceRutaInternaSeguraSchema.safeParse(anuncio.enlaceRuta)
                  .success
                  ? anuncio.enlaceRuta
                  : null;
              return (
                <article
                  key={anuncio.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-[var(--surface)] p-4 ${
                    anuncio.fijado
                      ? "border-[#005A70]/35 dark:border-[#67C6D4]/35"
                      : "border-[var(--border)]"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {anuncio.fijado ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                            <Pin className="h-3 w-3" aria-hidden="true" />
                            <span>Destacado</span>
                          </span>
                        ) : null}
                        <h3 className="truncate text-[15px] font-semibold text-[var(--text)]">
                          {anuncio.titulo}
                        </h3>
                      </div>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
                        {formatearFechaCorta(anuncio.createdAt)}
                      </span>
                    </div>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)]">
                      {anuncio.cuerpo}
                    </p>
                  </div>

                  {enlaceSeguro ? (
                    <div className="mt-3 pt-2 border-t border-[var(--border)]">
                      <Link
                        href={enlaceSeguro}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                      >
                        <span>Ver más</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Mis Turnos (renderizado SOLO si el usuario tiene turnos asignados) */}
      {misTurnos.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text)]">
            Mis Próximos Turnos
          </h2>

          {errorTurno ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
              {errorTurno}
            </p>
          ) : null}

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            {misTurnos.map((turno) => (
              <div
                key={turno.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    {turno.rolTurno}
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    {turno.reunionTitulo}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatearFechaCorta(turno.fechaInicio)}
                    </span>
                    {turno.lugar ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {turno.lugar}
                      </span>
                    ) : null}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {turno.estado === "CONFIRMADO" ? (
                    <span className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[#E6F4EC] px-3 text-xs font-semibold text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirmado</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        responderTurnoMutation.mutate({
                          turnoId: turno.id,
                          estado: "CONFIRMADO"
                        })
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2F6B5D] px-3.5 text-xs font-semibold text-white transition hover:bg-[#245449]"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Confirmar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      responderTurnoMutation.mutate({
                        turnoId: turno.id,
                        estado: "RECHAZADO"
                      })
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:opacity-85"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span>No puedo</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 5. Próximas Actividades */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-tight text-[var(--text)]">
            <CalendarDays
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Próximas Actividades</span>
          </h2>
          <Link
            href="/portal/agenda"
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            <span>Ver agenda completa</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {inicioQuery.isLoading ? (
          <div className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        ) : actividades.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm text-[var(--text-muted)]">
            No hay actividades públicas programadas para los próximos 14 días.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            {actividades.slice(0, 6).map((act) => (
              <div
                key={act.id}
                className="flex flex-col gap-1 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[var(--text)]">
                    {act.titulo}
                  </p>
                  <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--text-muted)] tabular-nums">
                    <span className="capitalize">
                      {formatearDiaSemanaFecha(act.fecha)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      {act.horaInicio}
                      {act.horaFin ? ` – ${act.horaFin}` : ""} hs
                    </span>
                    {act.lugar ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        {act.lugar}
                      </span>
                    ) : null}
                  </p>
                </div>
                {act.esEspecial ? (
                  <span className="w-fit shrink-0 rounded-full bg-[#E9F2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]">
                    Evento especial
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
