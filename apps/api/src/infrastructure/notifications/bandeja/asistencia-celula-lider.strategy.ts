import { Inject, Injectable } from "@nestjs/common";
import { CelulaPendienteAsistenciaBandejaDto } from "@sami/contracts";
import { PrismaService } from "../../prisma/prisma.service";
import {
  ContextoRecordatorioUsuario,
  IRecordatorioUsuarioStrategy
} from "./recordatorio-usuario.strategy";

const MS_DIA = 86_400_000;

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

function inicioSemanaCordobaDate(ahora: Date): Date {
  const hoyYmd = fechaCordobaYmd(ahora);
  const [y, m, d] = hoyYmd.split("-").map(Number);
  const dtUtc = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const day = dtUtc.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dtUtc.setUTCDate(dtUtc.getUTCDate() + diffToMonday);
  const lunesYmd = dtUtc.toISOString().slice(0, 10);
  return new Date(`${lunesYmd}T00:00:00-03:00`);
}

/**
 * Índice relativo en semana Lunes=0 .. Domingo=6 para saber si el día habitual
 * ya pasó en la semana actual de Argentina/Córdoba.
 */
function indiceDiaSemanaLunes(diaSemanaDomingo0: number): number {
  return diaSemanaDomingo0 === 0 ? 6 : diaSemanaDomingo0 - 1;
}

@Injectable()
export class AsistenciaCelulaLiderStrategy
  implements IRecordatorioUsuarioStrategy<CelulaPendienteAsistenciaBandejaDto[]>
{
  public readonly clave = "asistencia-celula-lider";

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async proyectar(
    ctx: ContextoRecordatorioUsuario
  ): Promise<CelulaPendienteAsistenciaBandejaDto[]> {
    if (!ctx.personaId || !ctx.esPersonaElegible) {
      return [];
    }

    const membresias = await this.prisma.integranteCelulaRecord.findMany({
      where: {
        personaId: ctx.personaId,
        activo: true,
        rolEnCelula: "ENCARGADO",
        suspendidaPorDisciplina: false,
        celula: {
          iglesiaId: ctx.iglesiaId,
          activa: true
        }
      },
      select: {
        celula: {
          select: {
            id: true,
            nombre: true,
            ministerioId: true,
            diaSemana: true,
            creadoEn: true,
            encuentros: {
              orderBy: { fecha: "desc" },
              take: 1,
              select: {
                id: true,
                fecha: true,
                _count: {
                  select: { asistencias: true }
                }
              }
            }
          }
        }
      }
    });

    if (membresias.length === 0) {
      return [];
    }

    const hoyYmd = fechaCordobaYmd(ctx.ahora);
    const hoyUtcDate = new Date(`${hoyYmd}T00:00:00.000Z`);
    const lunesSemana = inicioSemanaCordobaDate(ctx.ahora);
    const hoyIndiceSemana = indiceDiaSemanaLunes(
      obtenerDiaSemanaCordoba(ctx.ahora)
    );

    const recesosActivos = await this.prisma.periodoRecesoRecord.findMany({
      where: {
        iglesiaId: ctx.iglesiaId,
        fechaInicio: { lte: hoyUtcDate },
        fechaFin: { gte: hoyUtcDate }
      },
      select: {
        ministerioId: true,
        celulaId: true
      }
    });

    const pendientes: CelulaPendienteAsistenciaBandejaDto[] = [];

    for (const m of membresias) {
      const cel = m.celula;
      const enReceso = recesosActivos.some((r) => {
        const esGlobal = !r.ministerioId && !r.celulaId;
        const esDeCelula = r.celulaId === cel.id;
        const esDeMinisterio =
          Boolean(cel.ministerioId) &&
          !r.celulaId &&
          r.ministerioId === cel.ministerioId;
        return esGlobal || esDeCelula || esDeMinisterio;
      });
      if (enReceso) {
        continue;
      }

      const ultimo = cel.encuentros[0] ?? null;
      const tieneEncuentroEstaSemana =
        ultimo !== null &&
        ultimo.fecha.getTime() >= lunesSemana.getTime() &&
        (ultimo._count.asistencias > 0 || ultimo.fecha.getTime() <= ctx.ahora.getTime());

      if (tieneEncuentroEstaSemana) {
        continue;
      }

      const referencia = ultimo?.fecha ?? cel.creadoEn;
      const diasSinRegistro = Math.max(
        0,
        Math.floor((ctx.ahora.getTime() - referencia.getTime()) / MS_DIA)
      );

      const diaYaPasoEstaSemana =
        cel.diaSemana !== null &&
        indiceDiaSemanaLunes(cel.diaSemana) < hoyIndiceSemana;

      if (diaYaPasoEstaSemana || diasSinRegistro >= 7) {
        pendientes.push({
          celulaId: cel.id,
          celulaNombre: cel.nombre,
          diasSinRegistro,
          enlaceRuta: `/celulas/${cel.id}`
        });
      }
    }

    return pendientes.sort((a, b) => b.diasSinRegistro - a.diasSinRegistro);
  }
}
