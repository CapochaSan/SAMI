"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, MapPin } from "lucide-react";
import { useMemo } from "react";
import { samiWebApi } from "../../shared/api/sami-api";
import { PortalActividadPublicaDto } from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";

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

export function PortalAgendaView() {
  const agendaQuery = useQuery({
    queryKey: samiQueryKeys.portalAgenda(),
    queryFn: () => samiWebApi.obtenerPortalAgenda()
  });

  const gruposPorFecha = useMemo(() => {
    const map = new Map<string, PortalActividadPublicaDto[]>();
    for (const act of agendaQuery.data?.actividades ?? []) {
      const list = map.get(act.fecha) ?? [];
      list.push(act);
      map.set(act.fecha, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [agendaQuery.data]);

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
          <CalendarDays
            className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Agenda de la Iglesia</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Próximas reuniones generales y actividades abiertas a toda la congregación.
        </p>
      </header>

      {agendaQuery.isLoading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-24 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      ) : agendaQuery.isError ? (
        <div className="rounded-2xl border border-[#F4C2C2] bg-[#FDECEC] p-4 text-sm text-[#991B1B]">
          No pudimos cargar la agenda en este momento. Intentá nuevamente.
        </div>
      ) : gruposPorFecha.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--text-muted)]">
          No hay actividades públicas programadas en los próximos días.
        </div>
      ) : (
        <div className="space-y-4">
          {gruposPorFecha.map(([fecha, items]) => (
            <section key={fecha} className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {formatearEncabezadoDia(fecha)}
              </h2>
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
                {items.map((act) => (
                  <article key={act.id} className="space-y-1 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[15.5px] font-semibold text-[var(--text)]">
                        {act.titulo}
                      </h3>
                      {act.esEspecial ? (
                        <span className="rounded-full bg-[#E9F2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]">
                          Especial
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
                    {act.descripcion ? (
                      <p className="pt-0.5 text-sm leading-relaxed text-[var(--text-muted)]">
                        {act.descripcion}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
