import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import {
  CalculadoraProgresoLecturaService,
  ReadingPlanMode
} from "@sami/domain";
import { PushNotificationService } from "../notifications/push-notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { obtenerFechaHoraCordobaParts } from "./plan-lectura.service";

@Injectable()
export class PlanLecturaRecordatorioCron {
  private readonly logger = new Logger(PlanLecturaRecordatorioCron.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService
  ) {}

  @Cron("0 * * * *", { timeZone: "America/Argentina/Cordoba" })
  public async ejecutarCronHorario(): Promise<void> {
    try {
      const enviados = await this.procesarRecordatoriosHora(new Date());
      if (enviados > 0) {
        this.logger.log(
          `Recordatorio diario de Plan de Lectura enviado a ${enviados} usuario(s).`
        );
      }
    } catch (err) {
      this.logger.error(
        "Error en cron horario de Plan de Lectura.",
        err instanceof Error ? err.stack : String(err)
      );
    }
  }

  public async procesarRecordatoriosHora(ahora = new Date()): Promise<number> {
    if (!this.pushService) return 0;
    const { fechaIso, horaHH00 } = obtenerFechaHoraCordobaParts(ahora);

    const prefs = await this.prisma.planLecturaPreferenciaRecord.findMany({
      where: {
        recordatorioActivo: true,
        horaRecordatorio: horaHH00,
        OR: [
          { ultimoRecordatorioFecha: null },
          { ultimoRecordatorioFecha: { not: fechaIso } }
        ],
        usuario: {
          activo: true,
          estadoVinculacion: "ACTIVO_EN_IGLESIA"
        }
      },
      select: {
        id: true,
        usuarioId: true,
        modoInicio: true,
        fechaInicioPersonalizada: true
      }
    });

    if (prefs.length === 0) return 0;

    // Resolver el día objetivo y año de ciclo individual de cada usuario
    const objetivos = prefs
      .map((pref) => {
        const modo: ReadingPlanMode =
          pref.modoInicio === "from_day_1" ? "from_day_1" : "calendar";
        const ctx = CalculadoraProgresoLecturaService.resolverDiaObjetivoHoy({
          fechaHoyIso: fechaIso,
          readingPlanMode: modo,
          readingPlanStartDate: pref.fechaInicioPersonalizada ?? null
        });
        return { pref, ctx };
      })
      .filter(({ ctx }) => ctx.estadoCiclo !== "PROGRAMADO");

    if (objetivos.length === 0) return 0;

    const diasNecesarios = Array.from(
      new Set(objetivos.map((o) => o.ctx.diaObjetivoHoy))
    );
    const aniosNecesarios = Array.from(
      new Set(objetivos.map((o) => o.ctx.cicloAnio))
    );

    const lecturasRows = this.prisma.planLecturaDiaRecord.findMany
      ? await this.prisma.planLecturaDiaRecord.findMany({
          where: { diaDelAnio: { in: diasNecesarios } }
        })
      : (
          await Promise.all(
            diasNecesarios.map((d) =>
              this.prisma.planLecturaDiaRecord.findUnique({
                where: { diaDelAnio: d }
              })
            )
          )
        ).filter((r): r is NonNullable<typeof r> => Boolean(r));

    const lecturaPorDia = new Map(lecturasRows.map((l) => [l.diaDelAnio, l]));

    const progresosRows = await this.prisma.planLecturaProgresoRecord.findMany({
      where: {
        usuarioId: { in: objetivos.map((o) => o.pref.usuarioId) },
        anio: { in: aniosNecesarios },
        diaDelAnio: { in: diasNecesarios }
      },
      select: {
        usuarioId: true,
        anio: true,
        diaDelAnio: true,
        ntLeido: true,
        atLeido: true,
        complementarioLeido: true
      }
    });

    const progresoMap = new Map<
      string,
      { ntLeido: boolean; atLeido: boolean; complementarioLeido: boolean }
    >();
    const progresoFallbackPorUsuario = new Map<
      string,
      { ntLeido: boolean; atLeido: boolean; complementarioLeido: boolean }
    >();
    for (const p of progresosRows) {
      if (typeof p.anio === "number" && typeof p.diaDelAnio === "number") {
        progresoMap.set(`${p.usuarioId}:${p.anio}:${p.diaDelAnio}`, p);
      } else {
        progresoFallbackPorUsuario.set(p.usuarioId, p);
      }
    }

    let enviados = 0;

    for (const { pref, ctx } of objetivos) {
      const lecturaHoy = lecturaPorDia.get(ctx.diaObjetivoHoy);
      if (!lecturaHoy) continue;

      const p =
        progresoMap.get(
          `${pref.usuarioId}:${ctx.cicloAnio}:${ctx.diaObjetivoHoy}`
        ) ?? progresoFallbackPorUsuario.get(pref.usuarioId);
      const nt = Boolean(p?.ntLeido);
      const at = Boolean(p?.atLeido);
      const comp = Boolean(p?.complementarioLeido);

      if (nt && at && comp) {
        continue;
      }

      const faltantes: string[] = [];
      if (!nt) faltantes.push(lecturaHoy.pasajeNt);
      if (!at) faltantes.push(lecturaHoy.pasajeAt);
      if (!comp) faltantes.push(lecturaHoy.pasajeComplementario);

      const prefijoDia =
        ctx.readingPlanMode === "from_day_1"
          ? ` (Día ${ctx.diaObjetivoHoy})`
          : "";

      const body =
        faltantes.length === 3
          ? `Tu lectura de hoy${prefijoDia}: ${faltantes.join(" · ")}`
          : faltantes.length === 1
            ? `Te falta 1 lectura hoy${prefijoDia}: ${faltantes[0]}`
            : `Te faltan ${faltantes.length} lecturas hoy${prefijoDia}: ${faltantes.join(" · ")}`;

      try {
        await this.pushService.enviarAUsuario(pref.usuarioId, {
          title: "Plan de Lectura Diario",
          body,
          url: "/biblioteca?tab=plan-lectura"
        });
        await this.prisma.planLecturaPreferenciaRecord.update({
          where: { id: pref.id },
          data: { ultimoRecordatorioFecha: fechaIso }
        });
        enviados += 1;
      } catch (err) {
        this.logger.warn(
          `No se pudo enviar recordatorio de lectura a ${pref.usuarioId}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    return enviados;
  }
}
