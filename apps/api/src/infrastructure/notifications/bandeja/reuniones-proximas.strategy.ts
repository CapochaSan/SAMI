import { Inject, Injectable } from "@nestjs/common";
import { EstadoAsignacionTurnoDb } from "@prisma/client";
import { RecordatorioEnVivoItemDto } from "@sami/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ContextoRecordatorioUsuario,
  IRecordatorioUsuarioStrategy
} from "./recordatorio-usuario.strategy";

const MS_HORA = 3_600_000;

function fechaCordobaYmd(dt: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function obtenerDiaSemanaCordoba(dt: Date): number {
  const wd =
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Argentina/Cordoba",
      weekday: "short"
    })
      .formatToParts(dt)
      .find((p) => p.type === "weekday")?.value ?? "Sun";
  const mapa: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };
  return mapa[wd] ?? dt.getUTCDay();
}

function coincideCronogramaConYmd(
  ymd: string,
  cron: {
    diaSemana: number;
    frecuencia: string;
    semanaDelMes: number | null;
    semanasExcluidas: string;
  }
): boolean {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0));
  if (dt.getUTCDay() !== cron.diaSemana) return false;

  const diaMes = dt.getUTCDate();
  const ordinal = Math.floor((diaMes - 1) / 7) + 1;
  const diasEnMes = new Date(Date.UTC(y || 2026, m || 1, 0)).getUTCDate();
  const esUltima = diaMes + 7 > diasEnMes;
  const excluidas = (cron.semanasExcluidas || "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  if (excluidas.includes(ordinal) || (esUltima && excluidas.includes(5))) {
    return false;
  }
  if (cron.frecuencia === "SEMANAL") return true;
  if (cron.semanaDelMes === 5) return esUltima;
  return cron.semanaDelMes === ordinal;
}

@Injectable()
export class ReunionesProximasStrategy
  implements IRecordatorioUsuarioStrategy<RecordatorioEnVivoItemDto[]>
{
  public readonly clave = "reuniones-proximas-48h";

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async proyectar(
    ctx: ContextoRecordatorioUsuario
  ): Promise<RecordatorioEnVivoItemDto[]> {
    const hasta = new Date(ctx.ahora.getTime() + 48 * MS_HORA);

    const ministeriosIds =
      ctx.personaId && ctx.esPersonaElegible
        ? (
            await this.prisma.asignacionMinisterioRecord.findMany({
              where: {
                personaId: ctx.personaId,
                activa: true,
                suspendidaPorDisciplina: false
              },
              select: { ministerioId: true }
            })
          ).map((m) => m.ministerioId)
        : [];

    const ymdsVentana: string[] = [];
    for (let offset = 0; offset <= 2; offset++) {
      const ymd = fechaCordobaYmd(new Date(ctx.ahora.getTime() + offset * 24 * MS_HORA));
      if (!ymdsVentana.includes(ymd)) ymdsVentana.push(ymd);
    }

    const hoyUtc = new Date(`${ymdsVentana[0]!}T00:00:00.000Z`);
    const finUtc = new Date(`${ymdsVentana[ymdsVentana.length - 1]!}T00:00:00.000Z`);

    const [reuniones, cronogramas, recesos] = await Promise.all([
      this.prisma.reunionAgendaRecord.findMany({
        where: {
          iglesiaId: ctx.iglesiaId,
          fechaInicio: {
            gte: ctx.ahora,
            lte: hasta
          },
          OR: [
            { ministerioId: null, visibilidad: "PUBLICO_CONGREGACION" },
            ...(ministeriosIds.length > 0
              ? [{ ministerioId: { in: ministeriosIds } }]
              : []),
            ...(ctx.personaId && ctx.esPersonaElegible
              ? [
                  {
                    asignacionesTurno: {
                      some: {
                        personaId: ctx.personaId,
                        estado: { not: EstadoAsignacionTurnoDb.RECHAZADO }
                      }
                    }
                  }
                ]
              : [])
          ]
        },
        orderBy: { fechaInicio: "asc" },
        select: {
          id: true,
          titulo: true,
          lugar: true,
          estado: true,
          cronogramaOrigenId: true,
          fechaOcurrenciaOriginal: true,
          fechaInicio: true,
          ministerio: { select: { nombre: true } }
        }
      }),
      this.prisma.cronogramaActividadRecord.findMany({
        where: {
          iglesiaId: ctx.iglesiaId,
          activo: true,
          OR: [
            { ministerioId: null, visibilidad: "PUBLICO_CONGREGACION" },
            ...(ministeriosIds.length > 0
              ? [{ ministerioId: { in: ministeriosIds } }]
              : [])
          ]
        },
        select: {
          id: true,
          titulo: true,
          lugar: true,
          ministerioId: true,
          diaSemana: true,
          frecuencia: true,
          semanaDelMes: true,
          semanasExcluidas: true,
          horaInicio: true,
          ministerio: { select: { nombre: true } }
        }
      }),
      this.prisma.periodoRecesoRecord.findMany({
        where: {
          iglesiaId: ctx.iglesiaId,
          celulaId: null,
          fechaInicio: { lte: finUtc },
          fechaFin: { gte: hoyUtc }
        },
        select: {
          ministerioId: true,
          fechaInicio: true,
          fechaFin: true
        }
      })
    ]);

    const items: Array<{ item: RecordatorioEnVivoItemDto; ms: number }> = [];
    const materializadas = new Set<string>();

    for (const r of reuniones) {
      if (r.cronogramaOrigenId && r.fechaOcurrenciaOriginal) {
        materializadas.add(
          `${r.cronogramaOrigenId}::${r.fechaOcurrenciaOriginal.toISOString().slice(0, 10)}`
        );
      }
      if (r.estado === "CANCELADA") continue;

      const subParts: string[] = [];
      if (r.ministerio?.nombre) subParts.push(r.ministerio.nombre);
      if (r.lugar) subParts.push(r.lugar);
      items.push({
        ms: r.fechaInicio.getTime(),
        item: {
          id: `reu-${r.id}`,
          titulo: r.titulo,
          subtitulo: subParts.join(" · ") || "Agenda congregacional",
          fechaHora: r.fechaInicio.toISOString(),
          enlaceRuta: `/agenda/reuniones/${r.id}`
        }
      });
    }

    const ahoraMs = ctx.ahora.getTime();
    const hastaMs = hasta.getTime();

    for (const ymd of ymdsVentana) {
      const diaUtc = new Date(`${ymd}T00:00:00.000Z`);
      for (const c of cronogramas) {
        if (!coincideCronogramaConYmd(ymd, c)) continue;
        if (materializadas.has(`${c.id}::${ymd}`)) continue;

        const enReceso = recesos.some((rec) => {
          const aplicaAmbito =
            !rec.ministerioId || rec.ministerioId === c.ministerioId;
          return (
            aplicaAmbito &&
            rec.fechaInicio.getTime() <= diaUtc.getTime() &&
            rec.fechaFin.getTime() >= diaUtc.getTime()
          );
        });
        if (enReceso) continue;

        const fechaOcurrencia = new Date(`${ymd}T${c.horaInicio}:00-03:00`);
        const ms = fechaOcurrencia.getTime();
        if (Number.isNaN(ms) || ms < ahoraMs || ms > hastaMs) continue;

        const subParts: string[] = [];
        if (c.ministerio?.nombre) subParts.push(c.ministerio.nombre);
        if (c.lugar) subParts.push(c.lugar);
        items.push({
          ms,
          item: {
            id: `cron-${c.id}-${ymd}`,
            titulo: c.titulo,
            subtitulo: subParts.join(" · ") || "Rutina fija",
            fechaHora: fechaOcurrencia.toISOString(),
            enlaceRuta: `/agenda/ocurrencia/${c.id}/${ymd}`
          }
        });
      }
    }

    void obtenerDiaSemanaCordoba;

    return items
      .sort((a, b) => a.ms - b.ms)
      .slice(0, 8)
      .map((x) => x.item);
  }
}
