import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { FrecuenciaCelulaDto } from "@sami/contracts";
import { NOTIFICATION_STRATEGY } from "../persistence/persistence.tokens";
import { PrismaService } from "../prisma/prisma.service";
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
    timeZone: "America/Argentina/Buenos_Aires",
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

export interface ResultadoRecordatorioAsistencia {
  celulasEvaluadas: number;
  celulasNotificadas: number;
  correosEnviados: number;
  encargadosSinCorreo: number;
  mensaje: string;
}

@Injectable()
export class CelulaAsistenciaRecordatorioService {
  private readonly logger = new Logger(
    CelulaAsistenciaRecordatorioService.name
  );

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NOTIFICATION_STRATEGY)
    private readonly notifier: SmtpEmailNotificationStrategy
  ) {}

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
    soloVencidas: boolean;
    esManual: boolean;
    mensajePastor?: string | null;
  }): Promise<ResultadoRecordatorioAsistencia> {
    const ahora = new Date();
    const diaHoyAr = obtenerDiaSemanaArgentina(ahora);
    const diaAyerAr = (diaHoyAr + 6) % 7;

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
      }

      if (emailsEnviadosCelula.size > 0) {
        celulasNotificadas += 1;
        await this.prisma.$executeRaw`
          UPDATE celulas
          SET ultimo_recordatorio_asistencia = NOW()
          WHERE id = ${cel.id}
        `;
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
}
