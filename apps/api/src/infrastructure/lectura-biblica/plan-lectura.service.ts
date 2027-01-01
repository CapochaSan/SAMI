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
  ProgresoDiaLecturaDto,
  ReadingPlanModeDto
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

function normalizarModoInicio(raw?: string | null): ReadingPlanModeDto {
  return raw === "from_day_1" ? "from_day_1" : "calendar";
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

  private resolverAnioValido(anioRaw: number | undefined, fallbackAnio: number): number {
    if (anioRaw === undefined || Number.isNaN(anioRaw)) return fallbackAnio;
    if (!Number.isInteger(anioRaw) || anioRaw < 2025 || anioRaw > 2100) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El año indicado debe estar entre 2025 y 2100."
      });
    }
    return anioRaw;
  }

  private async leerPreferenciaUsuario(usuarioId: string): Promise<{
    recordatorioActivo: boolean;
    horaRecordatorio: string;
    readingPlanMode: ReadingPlanModeDto;
    readingPlanStartDate: string | null;
  }> {
    if (!this.prisma.planLecturaPreferenciaRecord?.findUnique) {
      return {
        recordatorioActivo: false,
        horaRecordatorio: "08:00",
        readingPlanMode: "calendar",
        readingPlanStartDate: null
      };
    }
    const pref = await this.prisma.planLecturaPreferenciaRecord.findUnique({
      where: { usuarioId },
      select: {
        recordatorioActivo: true,
        horaRecordatorio: true,
        modoInicio: true,
        fechaInicioPersonalizada: true
      }
    });
    const readingPlanMode = normalizarModoInicio(pref?.modoInicio);
    return {
      recordatorioActivo: pref?.recordatorioActivo ?? false,
      horaRecordatorio: pref?.horaRecordatorio ?? "08:00",
      readingPlanMode,
      readingPlanStartDate:
        readingPlanMode === "from_day_1"
          ? (pref?.fechaInicioPersonalizada ?? null)
          : null
    };
  }

  public async obtenerResumen(
    usuario: AuthenticatedUser,
    anioRaw?: number,
    ahoraDate = new Date()
  ): Promise<PlanLecturaResumenResponseDto> {
    await this.asegurarSeedCargado();
    const ahora = obtenerFechaHoraCordobaParts(ahoraDate);
    const pref = await this.leerPreferenciaUsuario(usuario.userId);
    const contexto = CalculadoraProgresoLecturaService.resolverDiaObjetivoHoy({
      fechaHoyIso: ahora.fechaIso,
      readingPlanMode: pref.readingPlanMode,
      readingPlanStartDate: pref.readingPlanStartDate
    });

    const anio = this.resolverAnioValido(anioRaw, contexto.cicloAnio);
    const diaHoy = contexto.diaObjetivoHoy;

    const [lecturaHoy, progresosRows] = await Promise.all([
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
      progresoPorDia,
      ...(anio === contexto.cicloAnio
        ? {
            diaObjetivoHoy: contexto.diaObjetivoHoy,
            estadoCiclo: contexto.estadoCiclo
          }
        : {})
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
      dia: contexto.esBisiesto29Feb ? 28 : ahora.dia,
      pasajeNt: "—",
      pasajeAt: "—",
      pasajeComplementario: "—"
    };

    const fechaAsignadaParaDia = (dNum: number): string | null => {
      if (
        contexto.readingPlanMode !== "from_day_1" ||
        !contexto.readingPlanStartDate
      ) {
        return null;
      }
      return CalculadoraProgresoLecturaService.sumarDiasCalendario(
        contexto.readingPlanStartDate,
        dNum - 1
      );
    };

    return {
      anio,
      hoy: {
        fechaIso: ahora.fechaIso,
        diaDelAnio: diaHoy,
        esBisiesto29Feb: contexto.esBisiesto29Feb,
        estadoCiclo: contexto.estadoCiclo,
        diasTranscurridos: contexto.diasTranscurridos,
        fechaAsignadaIso: fechaAsignadaParaDia(diaHoy),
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
          progreso: construirProgresoDto(progresoPorDia[r.diaDelAnio]),
          fechaAsignadaIso: fechaAsignadaParaDia(r.diaDelAnio)
        }))
      },
      preferencia: {
        recordatorioActivo: pref.recordatorioActivo,
        horaRecordatorio: pref.horaRecordatorio,
        readingPlanMode: contexto.readingPlanMode,
        readingPlanStartDate: contexto.readingPlanStartDate
      },
      progresoPorDia
    };
  }

  public async obtenerMes(
    usuario: AuthenticatedUser,
    mes: number,
    anioRaw?: number,
    ahoraDate = new Date()
  ): Promise<PlanLecturaMesResponseDto> {
    await this.asegurarSeedCargado();
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El mes debe ser un número entero entre 1 y 12."
      });
    }
    const ahora = obtenerFechaHoraCordobaParts(ahoraDate);
    const pref = await this.leerPreferenciaUsuario(usuario.userId);
    const contexto = CalculadoraProgresoLecturaService.resolverDiaObjetivoHoy({
      fechaHoyIso: ahora.fechaIso,
      readingPlanMode: pref.readingPlanMode,
      readingPlanStartDate: pref.readingPlanStartDate
    });
    const anio = this.resolverAnioValido(anioRaw, contexto.cicloAnio);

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
        esHoy:
          contexto.estadoCiclo === "EN_CURSO" &&
          anio === contexto.cicloAnio &&
          d.diaDelAnio === contexto.diaObjetivoHoy,
        fechaAsignadaIso:
          contexto.readingPlanMode === "from_day_1" &&
          contexto.readingPlanStartDate
            ? CalculadoraProgresoLecturaService.sumarDiasCalendario(
                contexto.readingPlanStartDate,
                d.diaDelAnio - 1
              )
            : null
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
    const [pref, progresosRows] = await Promise.all([
      this.leerPreferenciaUsuario(usuario.userId),
      this.prisma.planLecturaProgresoRecord.findMany({
        where: { usuarioId: usuario.userId, anio },
        select: {
          diaDelAnio: true,
          ntLeido: true,
          atLeido: true,
          complementarioLeido: true
        }
      })
    ]);

    const contexto = CalculadoraProgresoLecturaService.resolverDiaObjetivoHoy({
      fechaHoyIso: ahora.fechaIso,
      readingPlanMode: pref.readingPlanMode,
      readingPlanStartDate: pref.readingPlanStartDate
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
      progresoPorDia,
      ...(anio === contexto.cicloAnio
        ? {
            diaObjetivoHoy: contexto.diaObjetivoHoy,
            estadoCiclo: contexto.estadoCiclo
          }
        : {})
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
    const ahora = obtenerFechaHoraCordobaParts();
    const modo: ReadingPlanModeDto = normalizarModoInicio(dto.readingPlanMode);
    const fechaInicioPersonalizada =
      modo === "from_day_1"
        ? (dto.readingPlanStartDate ?? ahora.fechaIso)
        : (dto.readingPlanStartDate ?? null);

    const res = await this.prisma.planLecturaPreferenciaRecord.upsert({
      where: { usuarioId: usuario.userId },
      create: {
        usuarioId: usuario.userId,
        recordatorioActivo: dto.recordatorioActivo,
        horaRecordatorio: dto.horaRecordatorio,
        modoInicio: modo,
        fechaInicioPersonalizada
      },
      update: {
        recordatorioActivo: dto.recordatorioActivo,
        horaRecordatorio: dto.horaRecordatorio,
        modoInicio: modo,
        fechaInicioPersonalizada
      }
    });
    const modoRes = normalizarModoInicio(res.modoInicio);
    return {
      recordatorioActivo: res.recordatorioActivo,
      horaRecordatorio: res.horaRecordatorio,
      readingPlanMode: modoRes,
      readingPlanStartDate:
        modoRes === "from_day_1"
          ? (res.fechaInicioPersonalizada ?? ahora.fechaIso)
          : null
    };
  }
}
