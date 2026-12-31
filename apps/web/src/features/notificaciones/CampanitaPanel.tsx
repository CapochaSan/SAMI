"use client";

import {
  AlertCircle,
  Bell,
  CalendarCheck,
  CalendarClock,
  CheckCheck,
  Megaphone,
  Plus,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BandejaNotificacionesDto,
  NotificacionPersistidaItemDto,
  TipoNotificacionUsuarioDto
} from "../../shared/contracts";

function formatearTiempoRelativo(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60_000);
  if (diffMin < 1) return "Ahora";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHoras = Math.floor(diffMin / 60);
  if (diffHoras < 24) return `Hace ${diffHoras} h`;
  const diffDias = Math.floor(diffHoras / 24);
  if (diffDias === 1) return "Ayer";
  if (diffDias < 7) return `Hace ${diffDias} d`;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    day: "numeric",
    month: "short"
  }).format(dt);
}

function formatearReunionProxima(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  })
    .format(dt)
    .replace(".", "");
}

function iconoPorTipo(tipo: TipoNotificacionUsuarioDto) {
  switch (tipo) {
    case "MENSAJE_PASTORAL":
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <Megaphone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case "TURNO_ASIGNADO":
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E6F4EC] text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
          <CalendarCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    case "TURNO_RECHAZADO":
    case "REUNION_ACTUALIZADA":
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF6E6] text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
          <AlertCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
    default:
      return (
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#4E4B45] dark:bg-[#242725] dark:text-[#D1CEC7]">
          <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </span>
      );
  }
}

export interface CampanitaPanelContentProps {
  bandeja: BandejaNotificacionesDto;
  isLoading: boolean;
  puedeEnviarPastoral: boolean;
  onMarcarLeida: (id: string) => Promise<void>;
  onMarcarTodasLeidas: () => Promise<void>;
  onArchivar: (id: string) => Promise<void>;
  onAbrirEnviarAviso: () => void;
  onNavigate?: () => void;
}

export function CampanitaPanelContent({
  bandeja,
  isLoading,
  puedeEnviarPastoral,
  onMarcarLeida,
  onMarcarTodasLeidas,
  onArchivar,
  onAbrirEnviarAviso,
  onNavigate
}: CampanitaPanelContentProps) {
  const router = useRouter();
  const { persistidos, recordatoriosEnVivo } = bandeja.avisos;
  const hayNoLeidas = bandeja.contadores.avisosNoLeidos > 0;

  function manejarClickAviso(item: NotificacionPersistidaItemDto) {
    if (!item.leidaEn) {
      void onMarcarLeida(item.id);
    }
    if (item.enlaceRuta) {
      onNavigate?.();
      router.push(item.enlaceRuta);
    }
  }

  return (
    <div className="space-y-3.5">
      {/* Barra de acciones */}
      {hayNoLeidas || puedeEnviarPastoral ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {hayNoLeidas ? (
              <button
                type="button"
                onClick={() => void onMarcarTodasLeidas()}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4]/70 dark:text-[#7DD3DF] dark:hover:bg-[#0F2A30]"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Marcar todo leído</span>
              </button>
            ) : null}
          </div>

          {puedeEnviarPastoral ? (
            <button
              type="button"
              onClick={onAbrirEnviarAviso}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Enviar aviso</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Próximas reuniones (24–48 hs) */}
      {recordatoriosEnVivo.length > 0 ? (
        <section className="space-y-1.5 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4]/55 p-2.5 dark:border-[#1E4F59] dark:bg-[#0F2A30]/60">
          <p className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-[#005A70] dark:text-[#7DD3DF]">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Próximas reuniones (48 hs)</span>
          </p>
          <ul className="space-y-1">
            {recordatoriosEnVivo.slice(0, 3).map((rec) => (
              <li key={rec.id}>
                <Link
                  href={rec.enlaceRuta}
                  onClick={onNavigate}
                  className="flex min-h-[40px] items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition hover:bg-white/70 dark:hover:bg-[#1C1E1D]/60"
                >
                  <span className="truncate text-[13px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {rec.titulo}
                  </span>
                  <span className="shrink-0 text-[11.5px] font-medium tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                    {formatearReunionProxima(rec.fechaHora)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Avisos persistidos */}
      {isLoading ? (
        <div className="space-y-2">
          <div className="h-16 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
          <div className="h-16 animate-pulse rounded-xl bg-[#F2EFE9] dark:bg-[#242725]" />
        </div>
      ) : persistidos.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 rounded-xl border border-dashed border-[#DCD8CE] bg-[#FAF9F6] px-4 py-6 text-center dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <Bell
            className="h-5 w-5 text-[#6E6B63] dark:text-[#9E9B93]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <p className="text-[13.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No tenés notificaciones por ahora
          </p>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Aquí vas a ver avisos pastorales, cambios de agenda y turnos.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-[#EFECE6] overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {persistidos.map((item) => {
            const noLeida = !item.leidaEn;
            return (
              <li
                key={item.id}
                className={`relative flex items-start gap-2.5 p-3 transition ${
                  noLeida
                    ? "bg-[#005A70]/[0.04] dark:bg-[#67C6D4]/[0.06]"
                    : ""
                }`}
              >
                {iconoPorTipo(item.tipo)}

                <button
                  type="button"
                  onClick={() => manejarClickAviso(item)}
                  className="min-w-0 flex-1 pr-6 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    {noLeida ? (
                      <span
                        aria-label="No leída"
                        className="h-2 w-2 shrink-0 rounded-full bg-[#005A70] dark:bg-[#67C6D4]"
                      />
                    ) : null}
                    <p className="truncate text-[13.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {item.titulo}
                    </p>
                  </div>
                  <p className="mt-0.5 line-clamp-3 text-[12.5px] leading-snug text-[#4E4B45] dark:text-[#D1CEC7]">
                    {item.cuerpo}
                  </p>
                  <p className="mt-1 text-[11px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                    {item.tipo === "MENSAJE_PASTORAL" && item.emisorNombre
                      ? `Enviado por ${item.emisorNombre} · `
                      : ""}
                    {formatearTiempoRelativo(item.createdAt)}
                  </p>
                </button>

                <button
                  type="button"
                  aria-label="Archivar notificación"
                  onClick={() => void onArchivar(item.id)}
                  className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#6E6B63] transition hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#242725] dark:hover:text-[#F3F2EE]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
