import {
  BadRequestException,
  Inject,
  Injectable,
  Logger
} from "@nestjs/common";
import {
  ActualizarPreferenciaLecturaDto,
  ActualizarProgresoLecturaDto,
  ActualizarProgresoLecturaResponseDto,
  PlanLecturaMesResponseDto,
  PlanLecturaPreferenciaDto,
  PlanLecturaResumenResponseDto,
  ProgresoDiaLecturaDto
} from "@sami/contracts";
import {
  CalculadoraProgresoLecturaService,
  FechaCalendarioSimple,
  ProgresoDiaLecturaInput,
  TOTAL_DIAS_PLAN_LECTURA
} from "@sami/domain";
import { seedPlanLecturaAnual } from "./reading-plan-data";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";

export function obtenerFechaHoraCordobaParts(ahora = new Date()): {
  anio: number;
  mes: number;
  dia: number;
  hora: number;
  fechaIso: string;
  horaHH00: string;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(ahora);
  const y = Number(parts.find((p) => p.type === "year")?.value ?? "2027");
  const m = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const d = Number(parts.find((p) => p.type === "day")?.value ?? "1");
  let h = Number(parts.find((p) => p.type === "hour")?.value ?? "0");
  if (h === 24) h = 0;

  const fechaIso = `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const horaHH00 = `${String(h).padStart(2, "0")}:00`;
  return { anio: y, mes: m, dia: d, hora: h, fechaIso, horaHH00 };
}

function construirProgresoDto(
  p?: ProgresoDiaLecturaInput | null
): ProgresoDiaLecturaDto {
  const ntLeido = Boolean(p?.ntLeido);
  const atLeido = Boolean(p?.atLeido);
  const complementarioLeido = Boolean(p?.complementarioLeido);
  return {
    ntLeido,
    atLeido,
    complementarioLeido,
    estado: CalculadoraProgresoLecturaService.derivarEstadoDia({
      ntLeido,
      atLeido,
      complementarioLeido
    })
  };
}

@Injectable()
export class PlanLecturaService {
  private readonly logger = new Logger(PlanLecturaService.name);
  private seedVerificado = false;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async asegurarSeedCargado(): Promise<void> {
    if (this.seedVerificado) return;
    if (!this.prisma.planLecturaDiaRecord?.count) {
      return;
    }
    try {
      const total = await this.prisma.planLecturaDiaRecord.count();
      if (total < TOTAL_DIAS_PLAN_LECTURA) {
        this.logger.log(
          `plan_lectura_dias tiene ${total} filas; ejecutando auto-seed de 365 días...`
        );
        await seedPlanLecturaAnual(this.prisma);
      }
      this.seedVerificado = true;
    } catch (err) {
      this.logger.warn(
        `No se pudo verificar/sembrar plan_lectura_dias: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  private resolverAnioValido(anioRaw?: number): number {
    const { anio: anioHoy } = obtenerFechaHoraCordobaParts();
    if (anioRaw === undefined || Number.isNaN(anioRaw)) return anioHoy;
    if (!Number.isInteger(anioRaw) || anioRaw < 2025 || anioRaw > 2100) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El año indicado debe estar entre 2025 y 2100."
      });
    }
    return anioRaw;
  }

  public async obtenerResumen(
    usuario: AuthenticatedUser,
    anioRaw?: number
  ): Promise<PlanLecturaResumenResponseDto> {
    await this.asegurarSeedCargado();
    const ahora = obtenerFechaHoraCordobaParts();
    const anio = this.resolverAnioValido(anioRaw);
    const { diaDelAnio: diaHoy, esBisiesto29Feb } =
      CalculadoraProgresoLecturaService.obtenerDiaDelAnio(ahora.mes, ahora.dia);

    const [lecturaHoy, progresosRows, pref] = await Promise.all([
      this.prisma.planLecturaDiaRecord.findUnique({
        where: { diaDelAnio: diaHoy }
      }),
      this.prisma.planLecturaProgresoRecord.findMany({
        where: { usuarioId: usuario.userId, anio },
        select: {
          diaDelAnio: true,
          ntLeido: true,
          atLeido: true,
          complementarioLeido: true
        }
      }),
      this.prisma.planLecturaPreferenciaRecord.findUnique({
        where: { usuarioId: usuario.userId },
        select: {
          recordatorioActivo: true,
          horaRecordatorio: true
        }
      })
    ]);

    const progresoPorDia: Record<
      number,
      { ntLeido: boolean; atLeido: boolean; complementarioLeido: boolean }
    > = {};
    for (const p of progresosRows) {
      progresoPorDia[p.diaDelAnio] = {
        ntLeido: p.ntLeido,
        atLeido: p.atLeido,
        complementarioLeido: p.complementarioLeido
      };
    }

    const fechaHoyCordoba: FechaCalendarioSimple = {
      anio: ahora.anio,
      mes: ahora.mes,
      dia: ahora.dia
    };
    const stats = CalculadoraProgresoLecturaService.calcularEstadisticas({
      anio,
      fechaHoyCordoba,
      progresoPorDia
    });

    const primerosIds = stats.diasAtrasados.slice(0, 10);
    const atrasadosRows =
      primerosIds.length > 0
        ? await this.prisma.planLecturaDiaRecord.findMany({
            where: { diaDelAnio: { in: primerosIds } },
            orderBy: { diaDelAnio: "asc" }
          })
        : [];

    const lecturaHoySafe = lecturaHoy ?? {
      diaDelAnio: diaHoy,
      mes: ahora.mes,
      dia: esBisiesto29Feb ? 28 : ahora.dia,
      pasajeNt: "—",
      pasajeAt: "—",
      pasajeComplementario: "—"
    };

    return {
      anio,
      hoy: {
        fechaIso: ahora.fechaIso,
        diaDelAnio: diaHoy,
        esBisiesto29Feb,
        lectura: {
          diaDelAnio: lecturaHoySafe.diaDelAnio,
          mes: lecturaHoySafe.mes,
          dia: lecturaHoySafe.dia,
          pasajeNt: lecturaHoySafe.pasajeNt,
          pasajeAt: lecturaHoySafe.pasajeAt,
          pasajeComplementario: lecturaHoySafe.pasajeComplementario
        },
        progreso: construirProgresoDto(progresoPorDia[diaHoy])
      },
      estadisticas: {
        completados: stats.completados,
        parciales: stats.parciales,
        pasajesCompletadosTotal: stats.pasajesCompletadosTotal,
        total: stats.total,
        porcentaje: stats.porcentaje,
        rachaActual: stats.rachaActual,
        diasAtrasadosCount: stats.diasAtrasados.length,
        primerosAtrasados: atrasadosRows.map((r) => ({
          diaDelAnio: r.diaDelAnio,
          mes: r.mes,
          dia: r.dia,
          pasajeNt: r.pasajeNt,
          pasajeAt: r.pasajeAt,
          pasajeComplementario: r.pasajeComplementario,
          progreso: construirProgresoDto(progresoPorDia[r.diaDelAnio])
        }))
      },
      preferencia: {
        recordatorioActivo: pref?.recordatorioActivo ?? false,
        horaRecordatorio: pref?.horaRecordatorio ?? "08:00"
      },
      progresoPorDia
    };
  }

  public async obtenerMes(
    usuario: AuthenticatedUser,
    mes: number,
    anioRaw?: number
  ): Promise<PlanLecturaMesResponseDto> {
    await this.asegurarSeedCargado();
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El mes debe ser un número entero entre 1 y 12."
      });
    }
    const ahora = obtenerFechaHoraCordobaParts();
    const anio = this.resolverAnioValido(anioRaw);
    const { diaDelAnio: diaHoy } =
      CalculadoraProgresoLecturaService.obtenerDiaDelAnio(ahora.mes, ahora.dia);

    const diasMes = await this.prisma.planLecturaDiaRecord.findMany({
      where: { mes },
      orderBy: { dia: "asc" }
    });
    const ids = diasMes.map((d) => d.diaDelAnio);

    const progresos =
      ids.length > 0
        ? await this.prisma.planLecturaProgresoRecord.findMany({
            where: {
              usuarioId: usuario.userId,
              anio,
              diaDelAnio: { in: ids }
            },
            select: {
              diaDelAnio: true,
              ntLeido: true,
              atLeido: true,
              complementarioLeido: true
            }
          })
        : [];

    const mapProgreso = new Map(progresos.map((p) => [p.diaDelAnio, p]));

    return {
      anio,
      mes,
      dias: diasMes.map((d) => ({
        diaDelAnio: d.diaDelAnio,
        mes: d.mes,
        dia: d.dia,
        pasajeNt: d.pasajeNt,
        pasajeAt: d.pasajeAt,
        pasajeComplementario: d.pasajeComplementario,
        progreso: construirProgresoDto(mapProgreso.get(d.diaDelAnio)),
        esHoy: anio === ahora.anio && d.diaDelAnio === diaHoy
      }))
    };
  }

  public async actualizarProgreso(
    usuario: AuthenticatedUser,
    dto: ActualizarProgresoLecturaDto
  ): Promise<ActualizarProgresoLecturaResponseDto> {
    await this.asegurarSeedCargado();
    const { ntLeido, atLeido, complementarioLeido, anio, diaDelAnio } = dto;
    const todosFalsos = !ntLeido && !atLeido && !complementarioLeido;
    const todosVerdaderos = ntLeido && atLeido && complementarioLeido;

    if (todosFalsos) {
      await this.prisma.planLecturaProgresoRecord.deleteMany({
        where: {
          usuarioId: usuario.userId,
          anio,
          diaDelAnio
        }
      });
    } else {
      const previo = await this.prisma.planLecturaProgresoRecord.findUnique({
        where: {
          usuarioId_anio_diaDelAnio: {
            usuarioId: usuario.userId,
            anio,
            diaDelAnio
          }
        },
        select: { completadoEn: true }
      });

      const completadoEn = todosVerdaderos
        ? (previo?.completadoEn ?? new Date())
        : null;

      await this.prisma.planLecturaProgresoRecord.upsert({
        where: {
          usuarioId_anio_diaDelAnio: {
            usuarioId: usuario.userId,
            anio,
            diaDelAnio
          }
        },
        create: {
          usuarioId: usuario.userId,
          anio,
          diaDelAnio,
          ntLeido,
          atLeido,
          complementarioLeido,
          completadoEn
        },
        update: {
          ntLeido,
          atLeido,
          complementarioLeido,
          completadoEn
        }
      });
    }

    const ahora = obtenerFechaHoraCordobaParts();
    const progresosRows = await this.prisma.planLecturaProgresoRecord.findMany({
      where: { usuarioId: usuario.userId, anio },
      select: {
        diaDelAnio: true,
        ntLeido: true,
        atLeido: true,
        complementarioLeido: true
      }
    });

    const progresoPorDia: Record<number, ProgresoDiaLecturaInput> = {};
    for (const p of progresosRows) {
      progresoPorDia[p.diaDelAnio] = {
        ntLeido: p.ntLeido,
        atLeido: p.atLeido,
        complementarioLeido: p.complementarioLeido
      };
    }

    const stats = CalculadoraProgresoLecturaService.calcularEstadisticas({
      anio,
      fechaHoyCordoba: {
        anio: ahora.anio,
        mes: ahora.mes,
        dia: ahora.dia
      },
      progresoPorDia
    });

    return {
      anio,
      diaDelAnio,
      progreso: construirProgresoDto({
        ntLeido,
        atLeido,
        complementarioLeido
      }),
      estadisticas: {
        completados: stats.completados,
        parciales: stats.parciales,
        pasajesCompletadosTotal: stats.pasajesCompletadosTotal,
        total: stats.total,
        porcentaje: stats.porcentaje,
        rachaActual: stats.rachaActual,
        diasAtrasadosCount: stats.diasAtrasados.length
      }
    };
  }

  public async actualizarPreferencias(
    usuario: AuthenticatedUser,
    dto: ActualizarPreferenciaLecturaDto
  ): Promise<PlanLecturaPreferenciaDto> {
    const res = await this.prisma.planLecturaPreferenciaRecord.upsert({
      where: { usuarioId: usuario.userId },
      create: {
        usuarioId: usuario.userId,
        recordatorioActivo: dto.recordatorioActivo,
        horaRecordatorio: dto.horaRecordatorio
      },
      update: {
        recordatorioActivo: dto.recordatorioActivo,
        horaRecordatorio: dto.horaRecordatorio
      }
    });
    return {
      recordatorioActivo: res.recordatorioActivo,
      horaRecordatorio: res.horaRecordatorio
    };
  }
}
