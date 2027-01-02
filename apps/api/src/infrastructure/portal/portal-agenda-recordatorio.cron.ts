import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { createHash } from "node:crypto";
import { AgendaService } from "../agenda/agenda.service";
import { PushNotificationService } from "../notifications/push-notification.service";
import { PrismaService } from "../prisma/prisma.service";

const ZONA_CORDOBA = "America/Argentina/Cordoba";

function partesCordoba(dt: Date): { ymd: string; hora: number; minuto: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA_CORDOBA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === "year")?.value ?? "2027";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  const hora = rawHour === 24 ? 0 : rawHour;
  const minuto = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  return { ymd: `${y}-${m}-${d}`, hora, minuto };
}

function claveDedupeCorto(usuarioId: string, ocurrenciaClave: string): string {
  return createHash("sha256")
    .update(`${usuarioId}|${ocurrenciaClave}`)
    .digest("hex")
    .slice(0, 60);
}

@Injectable()
export class PortalAgendaRecordatorioCron {
  private readonly logger = new Logger(PortalAgendaRecordatorioCron.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService
  ) {}

  @Cron("0 * * * *", { timeZone: ZONA_CORDOBA })
  public async ejecutarCronHorario(): Promise<void> {
    try {
      const enviados = await this.procesarRecordatorios(new Date());
      if (enviados > 0) {
        this.logger.log(
          `Recordatorios de actividades suscriptas del Portal enviados: ${enviados}`
        );
      }
    } catch (err) {
      this.logger.error(
        "Error en cron horario de Portal Agenda.",
        err instanceof Error ? err.stack : String(err)
      );
    }
  }

  public async procesarRecordatorios(ahora = new Date()): Promise<number> {
    if (!this.pushService) return 0;

    const { ymd, hora } = partesCordoba(ahora);
    const suscripciones = await this.prisma.suscripcionAgendaPortalRecord.findMany({
      where: {
        recibirPush: true,
        usuario: {
          activo: true,
          estadoVinculacion: "ACTIVO_EN_IGLESIA"
        }
      },
      select: {
        iglesiaId: true,
        usuarioId: true,
        claveObjetivo: true
      }
    });

    if (suscripciones.length === 0) return 0;

    const porIglesia = new Map<
      string,
      Array<{ usuarioId: string; claveObjetivo: string }>
    >();
    for (const s of suscripciones) {
      const list = porIglesia.get(s.iglesiaId) ?? [];
      list.push({ usuarioId: s.usuarioId, claveObjetivo: s.claveObjetivo });
      porIglesia.set(s.iglesiaId, list);
    }

    let enviados = 0;

    for (const [iglesiaId, subs] of porIglesia.entries()) {
      const cal = await this.agendaService.obtenerCalendario({
        iglesiaId,
        desde: ymd,
        hasta: ymd
      });

      const actividadesHoy = (cal.ocurrencias ?? []).filter((o) => {
        if (
          o.visibilidad !== "PUBLICO_CONGREGACION" ||
          o.estado === "CANCELADA" ||
          o.estado === "SUSPENDIDA" ||
          o.suspendido
        ) {
          return false;
        }
        const horaAct = Number((o.horaInicio ?? "00:00").split(":")[0] ?? "0");
        const diffHoras = horaAct - hora;
        // Recordatorio ~2 horas antes o aviso matutino (09 hs) para eventos del día
        return (diffHoras >= 1 && diffHoras <= 2) || (hora === 9 && horaAct >= 10);
      });

      if (actividadesHoy.length === 0) continue;

      for (const act of actividadesHoy) {
        const clavesMatch = new Set<string>();
        if (!act.ministerioId) clavesMatch.add("GENERAL");
        if (act.ministerioId) clavesMatch.add(`MIN:${act.ministerioId}`);
        if (act.cronogramaId) clavesMatch.add(`CRON:${act.cronogramaId}`);

        const destinatarios = new Set<string>();
        for (const sub of subs) {
          if (clavesMatch.has(sub.claveObjetivo)) {
            destinatarios.add(sub.usuarioId);
          }
        }

        for (const usuarioId of destinatarios) {
          const entidadId = claveDedupeCorto(
            usuarioId,
            `${act.clave}|${ymd}|${hora === 9 ? "AM" : "2H"}`
          );

          const yaEnviado = await this.prisma.logNotificacionRecord.findFirst({
            where: {
              tipo: "PORTAL_AGENDA_RECORDATORIO",
              entidadTipo: "OCURRENCIA_USUARIO",
              entidadId
            },
            select: { id: true }
          });
          if (yaEnviado) continue;

          try {
            await this.pushService.enviarAUsuario(usuarioId, {
              title: act.titulo,
              body: `Hoy a las ${act.horaInicio} hs${act.lugar ? ` · ${act.lugar}` : ""}`,
              url: "/portal/agenda"
            });
            await this.prisma.logNotificacionRecord.create({
              data: {
                iglesiaId,
                tipo: "PORTAL_AGENDA_RECORDATORIO",
                entidadTipo: "OCURRENCIA_USUARIO",
                entidadId,
                destinatariosCount: 1
              }
            });
            enviados += 1;
          } catch {
            // Tolerar errores de push individuales
          }
        }
      }
    }

    return enviados;
  }
}
