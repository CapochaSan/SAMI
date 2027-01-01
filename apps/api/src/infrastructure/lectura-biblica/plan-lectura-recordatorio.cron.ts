import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { CalculadoraProgresoLecturaService } from "@sami/domain";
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
    const { anio, mes, dia, fechaIso, horaHH00 } =
      obtenerFechaHoraCordobaParts(ahora);
    const { diaDelAnio } = CalculadoraProgresoLecturaService.obtenerDiaDelAnio(
      mes,
      dia
    );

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
        usuarioId: true
      }
    });

    if (prefs.length === 0) return 0;

    const [lecturaHoy, progresosHoy] = await Promise.all([
      this.prisma.planLecturaDiaRecord.findUnique({
        where: { diaDelAnio }
      }),
      this.prisma.planLecturaProgresoRecord.findMany({
        where: {
          usuarioId: { in: prefs.map((p) => p.usuarioId) },
          anio,
          diaDelAnio
        },
        select: {
          usuarioId: true,
          ntLeido: true,
          atLeido: true,
          complementarioLeido: true
        }
      })
    ]);

    if (!lecturaHoy) return 0;

    const progresoMap = new Map(progresosHoy.map((p) => [p.usuarioId, p]));
    let enviados = 0;

    for (const pref of prefs) {
      const p = progresoMap.get(pref.usuarioId);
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

      const body =
        faltantes.length === 3
          ? `Tu lectura de hoy: ${faltantes.join(" · ")}`
          : faltantes.length === 1
            ? `Te falta 1 lectura hoy: ${faltantes[0]}`
            : `Te faltan ${faltantes.length} lecturas hoy: ${faltantes.join(" · ")}`;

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
