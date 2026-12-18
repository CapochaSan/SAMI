import { HttpException, HttpStatus, Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { FrecuenciaCelulaDto } from "@sami/contracts";
import { NOTIFICATION_STRATEGY } from "../persistence/persistence.tokens";
import { PrismaService } from "../prisma/prisma.service";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { PushNotificationService } from "./push-notification.service";
import { SmtpEmailNotificationStrategy } from "./smtp-email-notification.strategy";

interface CelulaRecordatorioRow {
  id: string;
  iglesia_id: string;
  nombre: string;
  dia_semana: number | null;
  frecuencia: FrecuenciaCelulaDto;
  creado_en: Date;
  ultimo_recordatorio_asistencia: Date | null;
  ultimo_encuentro: Date | null;
}

interface EncargadoCorreoRow {
  celula_id: string;
  persona_id: string;
  nombre_completo: string;
  email_usuario: string | null;
  email_persona: string | null;
}

const ETIQUETA_FRECUENCIA: Record<FrecuenciaCelulaDto, string> = {
  SEMANAL: "encuentros semanales",
  QUINCENAL: "encuentros quincenales",
  MENSUAL: "encuentros mensuales"
};

function diasPorFrecuencia(frecuencia: FrecuenciaCelulaDto): number {
  switch (frecuencia) {
    case "QUINCENAL":
      return 14;
    case "MENSUAL":
      return 28;
    default:
      return 7;
  }
}

function obtenerDiaSemanaArgentina(fecha: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short"
  }).formatToParts(fecha);
  const wd = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
  const mapa: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6
  };
  return mapa[wd] ?? fecha.getDay();
}

function formatearHoraCordoba(fecha: Date): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(fecha);
}

function fechaHoyCordobaYmd(offsetDias = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(Date.now() + offsetDias * 86_400_000));
}

export interface ResultadoRecordatorioAsistencia {
  celulasEvaluadas: number;
  celulasNotificadas: number;
  correosEnviados: number;
  encargadosSinCorreo: number;
  mensaje: string;
}

export interface CelulaPendienteAsistenciaItem {
  id: string;
  nombre: string;
  frecuencia: FrecuenciaCelulaDto;
  diaSemana: number | null;
  horario: string | null;
  ultimoEncuentroAt: string | null;
  ultimoRecordatorioAt: string | null;
  enCooldown24h: boolean;
  encargados: Array<{
    personaId: string;
    nombreCompleto: string;
    email: string | null;
  }>;
}

@Injectable()
export class CelulaAsistenciaRecordatorioService {
  private readonly logger = new Logger(
    CelulaAsistenciaRecordatorioService.name
  );

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_STRATEGY)
    private readonly notifier: SmtpEmailNotificationStrategy,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  public async obtenerUltimoRecordatorioCelula(
    celulaId: string
  ): Promise<Date | null> {
    const ultimoLog = await this.prisma.logNotificacionRecord.findFirst({
      where: {
        entidadTipo: "CELULA",
        entidadId: celulaId,
        tipo: {
          in: ["RECORDATORIO_ASISTENCIA_CELULA", "RECORDATORIO_MASIVO_CELULAS"]
        }
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    });
    if (ultimoLog?.createdAt) {
      return ultimoLog.createdAt;
    }
    const rows = await this.prisma.$queryRaw<
      Array<{ ultimo_recordatorio_asistencia: Date | null }>
    >`
      SELECT ultimo_recordatorio_asistencia
      FROM celulas
      WHERE id = ${celulaId}
      LIMIT 1
    `;
    return rows[0]?.ultimo_recordatorio_asistencia ?? null;
  }

  private estaEnCooldown24h(fecha: Date | null, ahora = new Date()): boolean {
    if (!fecha) return false;
    return ahora.getTime() - fecha.getTime() < 24 * 60 * 60 * 1000;
  }

  /**
   * Cron diario a las 09:00 hs (Argentina ~12:00 UTC / local server time).
   * Revisa células activas cuya periodicidad (semanal/quincenal/mensual)
   * indica que pasó el encuentro sin cargar asistencia y notifica a sus encargados.
   */
  @Cron("0 9 * * *")
  public async ejecutarRecordatorioPeriodico(): Promise<void> {
    try {
      const resultado = await this.procesarRecordatorios({
        soloVencidas: true,
        esManual: false
      });
      if (resultado.correosEnviados > 0) {
        this.logger.log(resultado.mensaje);
      }
    } catch (error) {
      this.logger.error(
        "Error al ejecutar cron diario de recordatorio de asistencia de células.",
        error instanceof Error ? error.stack : String(error)
      );
    }
  }

  public async procesarRecordatorios(params: {
    iglesiaId?: string;
    celulaId?: string;
    celulaIds?: string[];
    soloVencidas: boolean;
    esManual: boolean;
    enviadoPorId?: string | null;
    mensajePastor?: string | null;
  }): Promise<ResultadoRecordatorioAsistencia> {
    const ahora = new Date();
    const diaHoyAr = obtenerDiaSemanaArgentina(ahora);
    const diaAyerAr = (diaHoyAr + 6) % 7;

    if (params.celulaId && params.esManual) {
      const ultimo = await this.obtenerUltimoRecordatorioCelula(params.celulaId);
      if (ultimo && this.estaEnCooldown24h(ultimo, ahora)) {
        const hora = formatearHoraCordoba(ultimo);
        throw new HttpException(
          {
            statusCode: 429,
            message: `Ya se envió un recordatorio hoy a las ${hora} hs. Podés volver a enviar mañana.`,
            ultimoRecordatorioAt: ultimo.toISOString()
          },
          HttpStatus.TOO_MANY_REQUESTS
        );
      }
    }

    const celulas = params.celulaId
      ? await this.prisma.$queryRaw<CelulaRecordatorioRow[]>`
          SELECT
            c.id,
            c.iglesia_id,
            c.nombre,
            c.dia_semana,
            c.frecuencia,
            c.creado_en,
            c.ultimo_recordatorio_asistencia,
            MAX(e.fecha) AS ultimo_encuentro
          FROM celulas c
          LEFT JOIN encuentros_celula e ON e.celula_id = c.id
          WHERE c.activa = true
            AND c.id = ${params.celulaId}
            AND (${params.iglesiaId ?? null}::text IS NULL OR c.iglesia_id = ${params.iglesiaId ?? null})
          GROUP BY c.id
        `
      : params.celulaIds && params.celulaIds.length > 0
        ? await this.prisma.$queryRaw<CelulaRecordatorioRow[]>`
            SELECT
              c.id,
              c.iglesia_id,
              c.nombre,
              c.dia_semana,
              c.frecuencia,
              c.creado_en,
              c.ultimo_recordatorio_asistencia,
              MAX(e.fecha) AS ultimo_encuentro
            FROM celulas c
            LEFT JOIN encuentros_celula e ON e.celula_id = c.id
            WHERE c.activa = true
              AND c.id = ANY(${params.celulaIds}::text[])
              AND (${params.iglesiaId ?? null}::text IS NULL OR c.iglesia_id = ${params.iglesiaId ?? null})
            GROUP BY c.id
          `
        : await this.prisma.$queryRaw<CelulaRecordatorioRow[]>`
          SELECT
            c.id,
            c.iglesia_id,
            c.nombre,
            c.dia_semana,
            c.frecuencia,
            c.creado_en,
            c.ultimo_recordatorio_asistencia,
            MAX(e.fecha) AS ultimo_encuentro
          FROM celulas c
          LEFT JOIN encuentros_celula e ON e.celula_id = c.id
          WHERE c.activa = true
            AND (${params.iglesiaId ?? null}::text IS NULL OR c.iglesia_id = ${params.iglesiaId ?? null})
          GROUP BY c.id
        `;

    const candidatas = params.soloVencidas
      ? celulas.filter((c) => {
          const diasPeriodo = diasPorFrecuencia(c.frecuencia);
          const msDia = 24 * 60 * 60 * 1000;

          // Evitar duplicados en el mismo período
          if (c.ultimo_recordatorio_asistencia) {
            const diasDesdeRecordatorio =
              (ahora.getTime() - c.ultimo_recordatorio_asistencia.getTime()) /
              msDia;
            if (diasDesdeRecordatorio < Math.max(1, diasPeriodo - 1)) {
              return false;
            }
          }

          // Si ya registró un encuentro dentro del período actual, no molestar
          if (c.ultimo_encuentro) {
            const diasDesdeEncuentro =
              (ahora.getTime() - c.ultimo_encuentro.getTime()) / msDia;
            if (diasDesdeEncuentro < diasPeriodo) {
              return false;
            }
          }

          // Si tiene día de reunión configurado, recordar al día siguiente de la juntada
          // (o si ya superó el período + 2 días sin registrar)
          if (c.dia_semana !== null) {
            if (c.dia_semana === diaAyerAr) return true;
            const ref = c.ultimo_encuentro ?? c.creado_en;
            const diasSinRegistro = (ahora.getTime() - ref.getTime()) / msDia;
            return diasSinRegistro >= diasPeriodo + 2;
          }

          const ref = c.ultimo_encuentro ?? c.creado_en;
          return (ahora.getTime() - ref.getTime()) / msDia >= diasPeriodo;
        })
      : celulas;

    if (candidatas.length === 0) {
      return {
        celulasEvaluadas: celulas.length,
        celulasNotificadas: 0,
        correosEnviados: 0,
        encargadosSinCorreo: 0,
        mensaje: params.esManual
          ? "No se encontraron células pendientes de recordatorio con ese criterio."
          : "Sin células pendientes de recordatorio hoy."
      };
    }

    const idsCandidatas = candidatas.map((c) => c.id);
    const encargados = await this.prisma.$queryRaw<EncargadoCorreoRow[]>`
      SELECT
        ic.celula_id,
        ic.persona_id,
        p.nombre || ' ' || p.apellido AS nombre_completo,
        u.email AS email_usuario,
        p.email AS email_persona
      FROM integrantes_celula ic
      INNER JOIN personas p ON p.id = ic.persona_id
      LEFT JOIN usuarios u ON u.persona_id = p.id AND u.activo = true
      WHERE ic.celula_id = ANY(${idsCandidatas}::text[])
        AND ic.activo = true
        AND ic.rol_en_celula = 'ENCARGADO'
    `;

    const encargadosPorCelula = new Map<string, EncargadoCorreoRow[]>();
    for (const enc of encargados) {
      const lista = encargadosPorCelula.get(enc.celula_id) ?? [];
      lista.push(enc);
      encargadosPorCelula.set(enc.celula_id, lista);
    }

    let celulasNotificadas = 0;
    let correosEnviados = 0;
    let encargadosSinCorreo = 0;

    for (const cel of candidatas) {
      const listaEnc = encargadosPorCelula.get(cel.id) ?? [];
      const emailsEnviadosCelula = new Set<string>();

      for (const enc of listaEnc) {
        const email = (enc.email_usuario || enc.email_persona || "").trim();
        if (!email) {
          encargadosSinCorreo += 1;
          continue;
        }
        const key = email.toLowerCase();
        if (emailsEnviadosCelula.has(key)) continue;

        await this.notifier.enviarRecordatorioAsistenciaCelula({
          emailDestino: email,
          nombreEncargado: enc.nombre_completo.split(" ")[0] || "Encargado",
          nombreCelula: cel.nombre,
          celulaId: cel.id,
          frecuenciaTexto: ETIQUETA_FRECUENCIA[cel.frecuencia] ?? "encuentros",
          mensajePastor: params.mensajePastor,
          esManual: params.esManual
        });
        emailsEnviadosCelula.add(key);
        correosEnviados += 1;

        void this.pushService
          ?.enviarAPersona(enc.persona_id, {
            title: "Recordatorio de asistencia",
            body: `Recordá cargar la asistencia de la célula "${cel.nombre}".`,
            url: `/celulas/${cel.id}`,
            categoria: "recordatoriosAsistencia"
          })
          .catch(() => undefined);
      }

      if (emailsEnviadosCelula.size > 0) {
        celulasNotificadas += 1;
        await this.prisma.$executeRaw`
          UPDATE celulas
          SET ultimo_recordatorio_asistencia = NOW()
          WHERE id = ${cel.id}
        `;
        await this.prisma.logNotificacionRecord
          .create({
            data: {
              iglesiaId: cel.iglesia_id,
              tipo: "RECORDATORIO_ASISTENCIA_CELULA",
              entidadTipo: "CELULA",
              entidadId: cel.id,
              enviadoPorId: params.enviadoPorId ?? null,
              destinatariosCount: emailsEnviadosCelula.size
            }
          })
          .catch(() => undefined);

        void this.auditoriaService?.registrar({
          usuarioId: params.enviadoPorId ?? null,
          accion: "RECORDATORIO_ASISTENCIA_ENVIADO",
          entidad: "Celula",
          entidadId: cel.id,
          resumen: `Se envió recordatorio de asistencia para la célula "${cel.nombre}" a ${emailsEnviadosCelula.size} encargado(s).`,
          metadata: { destinatarios: emailsEnviadosCelula.size, esManual: params.esManual }
        });
      }
    }

    const mensaje =
      correosEnviados > 0
        ? `Recordatorio enviado a ${correosEnviados} encargado(s) en ${celulasNotificadas} célula(s).`
        : encargadosSinCorreo > 0
          ? "Los encargados de esta célula no tienen un correo electrónico cargado en su usuario ni en su ficha."
          : "Esta célula todavía no tiene encargados asignados para enviarles recordatorio.";

    return {
      celulasEvaluadas: celulas.length,
      celulasNotificadas,
      correosEnviados,
      encargadosSinCorreo,
      mensaje
    };
  }

  public async listarCelulasPendientesAsistencia(
    iglesiaId: string,
    dias = 7
  ): Promise<{ dias: number; desde: string; items: CelulaPendienteAsistenciaItem[] }> {
    const diasSeguro = Math.max(1, Math.min(90, Math.floor(dias)));
    const desdeYmd = fechaHoyCordobaYmd(-diasSeguro);
    const desdeDate = new Date(`${desdeYmd}T00:00:00-03:00`);
    const ahora = new Date();

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        nombre: string;
        frecuencia: FrecuenciaCelulaDto;
        dia_semana: number | null;
        horario: string | null;
        ultimo_recordatorio_asistencia: Date | null;
        ultimo_encuentro: Date | null;
      }>
    >`
      SELECT
        c.id,
        c.nombre,
        c.frecuencia,
        c.dia_semana,
        c.horario,
        c.ultimo_recordatorio_asistencia,
        MAX(e.fecha) AS ultimo_encuentro
      FROM celulas c
      LEFT JOIN encuentros_celula e ON e.celula_id = c.id
      WHERE c.iglesia_id = ${iglesiaId}
        AND c.activa = true
      GROUP BY c.id
      HAVING MAX(e.fecha) IS NULL OR MAX(e.fecha) < ${desdeDate}
      ORDER BY c.nombre ASC
    `;

    if (rows.length === 0) {
      return { dias: diasSeguro, desde: desdeYmd, items: [] };
    }

    const ids = rows.map((r) => r.id);
    const [encargados, logs] = await Promise.all([
      this.prisma.$queryRaw<EncargadoCorreoRow[]>`
        SELECT
          ic.celula_id,
          ic.persona_id,
          p.nombre || ' ' || p.apellido AS nombre_completo,
          u.email AS email_usuario,
          p.email AS email_persona
        FROM integrantes_celula ic
        INNER JOIN personas p ON p.id = ic.persona_id
        LEFT JOIN usuarios u ON u.persona_id = p.id AND u.activo = true
        WHERE ic.celula_id = ANY(${ids}::text[])
          AND ic.activo = true
          AND ic.rol_en_celula = 'ENCARGADO'
      `,
      this.prisma.logNotificacionRecord.findMany({
        where: {
          entidadTipo: "CELULA",
          entidadId: { in: ids },
          tipo: {
            in: ["RECORDATORIO_ASISTENCIA_CELULA", "RECORDATORIO_MASIVO_CELULAS"]
          }
        },
        orderBy: { createdAt: "desc" },
        select: { entidadId: true, createdAt: true }
      })
    ]);

    const encMap = new Map<
      string,
      Array<{ personaId: string; nombreCompleto: string; email: string | null }>
    >();
    for (const e of encargados) {
      const lista = encMap.get(e.celula_id) ?? [];
      lista.push({
        personaId: e.persona_id,
        nombreCompleto: e.nombre_completo,
        email: (e.email_usuario || e.email_persona || "").trim() || null
      });
      encMap.set(e.celula_id, lista);
    }

    const logMap = new Map<string, Date>();
    for (const l of logs) {
      if (!logMap.has(l.entidadId)) {
        logMap.set(l.entidadId, l.createdAt);
      }
    }

    const items: CelulaPendienteAsistenciaItem[] = rows.map((r) => {
      const ultimoLog =
        logMap.get(r.id) ?? r.ultimo_recordatorio_asistencia ?? null;
      return {
        id: r.id,
        nombre: r.nombre,
        frecuencia: r.frecuencia,
        diaSemana: r.dia_semana,
        horario: r.horario,
        ultimoEncuentroAt: r.ultimo_encuentro
          ? r.ultimo_encuentro.toISOString()
          : null,
        ultimoRecordatorioAt: ultimoLog ? ultimoLog.toISOString() : null,
        enCooldown24h: this.estaEnCooldown24h(ultimoLog, ahora),
        encargados: encMap.get(r.id) ?? []
      };
    });

    return { dias: diasSeguro, desde: desdeYmd, items };
  }

  public async recordarAsistenciaPendientes(params: {
    iglesiaId: string;
    celulaIds: string[];
    enviadoPorId: string;
  }): Promise<{
    enviadas: number;
    omitidasPorCooldown: number;
    mensaje: string;
  }> {
    const idsUnicos = Array.from(new Set(params.celulaIds.filter(Boolean)));
    if (idsUnicos.length === 0) {
      return {
        enviadas: 0,
        omitidasPorCooldown: 0,
        mensaje: "No seleccionaste ninguna célula."
      };
    }

    const ahora = new Date();
    const elegibles: string[] = [];
    let omitidasPorCooldown = 0;

    for (const id of idsUnicos) {
      const ultimo = await this.obtenerUltimoRecordatorioCelula(id);
      if (this.estaEnCooldown24h(ultimo, ahora)) {
        omitidasPorCooldown += 1;
      } else {
        elegibles.push(id);
      }
    }

    if (elegibles.length === 0) {
      return {
        enviadas: 0,
        omitidasPorCooldown,
        mensaje:
          "Todas las células seleccionadas ya recibieron un recordatorio en las últimas 24 hs."
      };
    }

    const res = await this.procesarRecordatorios({
      iglesiaId: params.iglesiaId,
      celulaIds: elegibles,
      soloVencidas: false,
      esManual: true,
      enviadoPorId: params.enviadoPorId
    });

    if (res.celulasNotificadas > 0) {
      await this.prisma.logNotificacionRecord
        .create({
          data: {
            iglesiaId: params.iglesiaId,
            tipo: "RECORDATORIO_MASIVO_CELULAS",
            entidadTipo: "IGLESIA",
            entidadId: params.iglesiaId,
            enviadoPorId: params.enviadoPorId,
            destinatariosCount: res.correosEnviados
          }
        })
        .catch(() => undefined);
    }

    return {
      enviadas: res.celulasNotificadas,
      omitidasPorCooldown,
      mensaje:
        omitidasPorCooldown > 0
          ? `Se enviaron recordatorios a ${res.celulasNotificadas} célula(s). Omitidas por cooldown de 24 hs: ${omitidasPorCooldown}.`
          : res.mensaje
    };
  }
}
