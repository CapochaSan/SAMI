import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { AgendaService } from "../agenda/agenda.service";
import { AuditoriaAlertasService } from "../audit/auditoria-alertas.service";
import { NOTIFICATION_STRATEGY } from "../persistence/persistence.tokens";
import { PrismaService } from "../prisma/prisma.service";
import { SmtpEmailNotificationStrategy } from "./smtp-email-notification.strategy";

function fechaCordobaYmd(offsetDias = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(Date.now() + offsetDias * 86_400_000));
}

function escaparHtml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

@Injectable()
export class DigestSemanalService {
  private readonly logger = new Logger(DigestSemanalService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Inject(NOTIFICATION_STRATEGY)
    private readonly notifier: SmtpEmailNotificationStrategy,
    @Optional()
    @Inject(AuditoriaAlertasService)
    private readonly auditoriaAlertasService?: AuditoriaAlertasService
  ) {}

  @Cron("0 8 * * 1", { timeZone: "America/Argentina/Cordoba" })
  public async ejecutarDigestSemanal(): Promise<void> {
    try {
      const usuarios = await this.prisma.usuarioRecord.findMany({
        where: {
          activo: true,
          estadoVinculacion: "ACTIVO_EN_IGLESIA",
          rol: {
            in: [
              "ADMIN_PASTOR",
              "PASTOR_ANCIANO",
              "LIDER_MINISTERIO",
              "ADMIN_SISTEMA"
            ]
          }
        },
        select: {
          id: true,
          email: true,
          rol: true,
          personaId: true,
          iglesiaId: true
        }
      });

      let enviados = 0;
      for (const u of usuarios) {
        try {
          await this.construirYEnviarDigest(u);
          enviados += 1;
        } catch (err) {
          this.logger.warn(
            `Error enviando digest semanal a ${u.email}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
      this.logger.log(`Digest semanal procesado para ${enviados} usuario(s).`);
    } catch (err) {
      this.logger.error(
        "Error en cron de digest semanal.",
        err instanceof Error ? err.stack : String(err)
      );
    }
  }

  public async enviarDigestPruebaAdmin(usuarioId: string): Promise<{
    enviadoA: string;
    tareasPendientes: number;
    reunionesSemana: number;
    celulasPendientes: number;
    modo: "brevo" | "smtp" | "preview";
    mensaje: string;
  }> {
    const u = await this.prisma.usuarioRecord.findUniqueOrThrow({
      where: { id: usuarioId },
      select: {
        id: true,
        email: true,
        rol: true,
        personaId: true,
        iglesiaId: true
      }
    });
    return this.construirYEnviarDigest(u);
  }

  private async construirYEnviarDigest(u: {
    id: string;
    email: string;
    rol: string;
    personaId: string | null;
    iglesiaId: string | null;
  }) {
    const desde = fechaCordobaYmd(0);
    const hasta = fechaCordobaYmd(7);
    const hace7Dias = new Date(`${fechaCordobaYmd(-7)}T00:00:00-03:00`);
    const webUrl =
      process.env["WEB_APP_URL"]?.trim().replace(/\/+$/, "") ||
      "http://localhost:3000";

    // 1. Tareas pendientes de la semana (si tiene personaId vinculado)
    const tareasRaw = u.personaId
      ? await this.prisma.asignacionTareaMinisterioRecord.findMany({
          where: {
            personaId: u.personaId,
            estado: { in: ["PENDIENTE", "CONFIRMADA"] },
            fecha: {
              gte: new Date(`${desde}T00:00:00-03:00`),
              lte: new Date(`${hasta}T23:59:59-03:00`)
            }
          },
          orderBy: { fecha: "asc" },
          take: 12
        })
      : [];

    const ministerioIds = Array.from(
      new Set(tareasRaw.map((t) => t.ministerioId))
    );
    const tipoTareaIds = Array.from(
      new Set(tareasRaw.map((t) => t.tipoTareaId))
    );
    const [ministeriosMapRows, tiposTareaMapRows] =
      tareasRaw.length > 0
        ? await Promise.all([
            this.prisma.ministerioRecord.findMany({
              where: { id: { in: ministerioIds } },
              select: { id: true, nombre: true }
            }),
            this.prisma.tipoTareaMinisterioRecord.findMany({
              where: { id: { in: tipoTareaIds } },
              select: { id: true, nombre: true }
            })
          ])
        : [[], []];
    const minNombreMap = new Map(
      ministeriosMapRows.map((m) => [m.id, m.nombre])
    );
    const tipoNombreMap = new Map(
      tiposTareaMapRows.map((tt) => [tt.id, tt.nombre])
    );
    const tareas = tareasRaw.map((t) => ({
      titulo: t.tituloEvento || tipoNombreMap.get(t.tipoTareaId) || "Tarea",
      ministerioNombre: minNombreMap.get(t.ministerioId) || "Ministerio",
      fecha: t.fecha.toISOString().slice(0, 10)
    }));

    // 2. Próximas reuniones de la semana (respetando PeriodoReceso)
    const calendario =
      u.iglesiaId !== null
        ? await this.agendaService
            .obtenerCalendario({
              iglesiaId: u.iglesiaId,
              desde,
              hasta
            })
            .catch(() => null)
        : null;
    const reunionesSemana = (calendario?.ocurrencias ?? [])
      .filter((o) => !o.suspendido)
      .slice(0, 12);

    // 3. Células con asistencia pendiente donde es ENCARGADO
    const celulasPendientes =
      u.personaId && u.iglesiaId
        ? await this.prisma.$queryRaw<Array<{ id: string; nombre: string }>>`
            SELECT c.id, c.nombre
            FROM celulas c
            INNER JOIN integrantes_celula ic
              ON ic.celula_id = c.id
             AND ic.persona_id = ${u.personaId}
             AND ic.activo = true
             AND ic.rol_en_celula = 'ENCARGADO'
            LEFT JOIN encuentros_celula e ON e.celula_id = c.id
            WHERE c.iglesia_id = ${u.iglesiaId}
              AND c.activa = true
            GROUP BY c.id
            HAVING MAX(e.fecha) IS NULL OR MAX(e.fecha) < ${hace7Dias}
            ORDER BY c.nombre ASC
          `
        : [];

    // 4. Eventos críticos de auditoría configurados como DIGEST (solo admins)
    const esAdminDigest =
      u.rol === "ADMIN_PASTOR" || u.rol === "ADMIN_SISTEMA";
    const eventosAuditoriaDigest =
      esAdminDigest && this.auditoriaAlertasService
        ? await this.auditoriaAlertasService
            .obtenerEventosParaDigest(u.id, hace7Dias)
            .catch(() => [])
        : [];

    const lineasTexto: string[] = [
      `Resumen semanal SAMI (${desde} al ${hasta})`,
      "",
      `• Tareas pendientes esta semana (${tareas.length}):`
    ];
    if (tareas.length === 0) {
      lineasTexto.push("  Sin tareas pendientes asignadas para esta semana.");
    } else {
      for (const t of tareas) {
        lineasTexto.push(
          `  - ${t.titulo} (${t.ministerioNombre}) · ${t.fecha}`
        );
      }
    }

    lineasTexto.push("", `• Próximas reuniones (${reunionesSemana.length}):`);
    if (reunionesSemana.length === 0) {
      lineasTexto.push("  Sin reuniones programadas para los próximos 7 días.");
    } else {
      for (const r of reunionesSemana) {
        lineasTexto.push(
          `  - ${r.fecha} ${r.horaInicio} hs · ${r.titulo}${r.lugar ? ` (${r.lugar})` : ""}`
        );
      }
    }

    lineasTexto.push(
      "",
      `• Células sin asistencia en los últimos 7 días (${celulasPendientes.length}):`
    );
    if (celulasPendientes.length === 0) {
      lineasTexto.push("  Todas tus células están al día.");
    } else {
      for (const c of celulasPendientes) {
        lineasTexto.push(`  - ${c.nombre}`);
      }
    }

    if (eventosAuditoriaDigest.length > 0) {
      lineasTexto.push(
        "",
        `• Eventos críticos de auditoría (${eventosAuditoriaDigest.length}):`
      );
      for (const ev of eventosAuditoriaDigest) {
        lineasTexto.push(`  - [${ev.accion}] ${ev.resumen}`);
      }
    }

    lineasTexto.push(
      "",
      `Ir al panel: ${webUrl}/dashboard`,
      `Ajustar preferencias de avisos: ${webUrl}/configuracion`
    );

    const htmlTareas =
      tareas.length === 0
        ? `<p style="color:#6E6B63;margin:6px 0;">Sin tareas pendientes para esta semana.</p>`
        : `<ul style="padding-left:18px;margin:6px 0;">${tareas
            .map(
              (t) =>
                `<li style="margin-bottom:4px;"><strong>${escaparHtml(t.titulo)}</strong> (${escaparHtml(t.ministerioNombre)}) — ${t.fecha}</li>`
            )
            .join("")}</ul>`;

    const htmlReuniones =
      reunionesSemana.length === 0
        ? `<p style="color:#6E6B63;margin:6px 0;">Sin reuniones programadas en los próximos 7 días.</p>`
        : `<ul style="padding-left:18px;margin:6px 0;">${reunionesSemana
            .map(
              (r) =>
                `<li style="margin-bottom:4px;"><strong>${escaparHtml(r.fecha)} ${escaparHtml(r.horaInicio)} hs</strong> — ${escaparHtml(r.titulo)}${r.lugar ? ` (${escaparHtml(r.lugar)})` : ""}</li>`
            )
            .join("")}</ul>`;

    const htmlCelulas =
      celulasPendientes.length === 0
        ? `<p style="color:#6E6B63;margin:6px 0;">Todas tus células tienen asistencia al día.</p>`
        : `<ul style="padding-left:18px;margin:6px 0;">${celulasPendientes
            .map((c) => `<li>${escaparHtml(c.nombre)}</li>`)
            .join("")}</ul>`;

    const htmlAuditoria =
      eventosAuditoriaDigest.length > 0
        ? `<div style="background:#FFFFFF;padding:16px;border-radius:12px;border:1px solid #E6E3DC;margin-bottom:18px;">
          <h3 style="margin:0 0 6px;font-size:15px;">Eventos críticos de auditoría (${eventosAuditoriaDigest.length})</h3>
          <ul style="padding-left:18px;margin:6px 0;">${eventosAuditoriaDigest
            .map(
              (ev) =>
                `<li style="margin-bottom:4px;"><strong>${escaparHtml(ev.accion)}</strong> — ${escaparHtml(ev.resumen)}</li>`
            )
            .join("")}</ul>
        </div>`
        : "";

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#F7F5F0;padding:24px;border-radius:16px;color:#1C1B18;">
        <h2 style="margin:0 0 6px;color:#005A70;">Tu semana en SAMI</h2>
        <p style="margin:0 0 18px;color:#6E6B63;font-size:14px;">Del ${desde} al ${hasta} · Iglesia Río de Vida</p>
        <div style="background:#FFFFFF;padding:16px;border-radius:12px;border:1px solid #E6E3DC;margin-bottom:14px;">
          <h3 style="margin:0 0 6px;font-size:15px;">Tareas pendientes (${tareas.length})</h3>
          ${htmlTareas}
        </div>
        <div style="background:#FFFFFF;padding:16px;border-radius:12px;border:1px solid #E6E3DC;margin-bottom:14px;">
          <h3 style="margin:0 0 6px;font-size:15px;">Próximas reuniones (${reunionesSemana.length})</h3>
          ${htmlReuniones}
        </div>
        <div style="background:#FFFFFF;padding:16px;border-radius:12px;border:1px solid #E6E3DC;margin-bottom:18px;">
          <h3 style="margin:0 0 6px;font-size:15px;">Células con asistencia pendiente (${celulasPendientes.length})</h3>
          ${htmlCelulas}
        </div>
        ${htmlAuditoria}
        <a href="${webUrl}/dashboard" style="display:inline-block;background:#005A70;color:#FFFFFF;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold;font-size:14px;">Abrir SAMI</a>
        <p style="margin-top:16px;font-size:12px;color:#78746C;">Podés ajustar tus preferencias de notificaciones en <a href="${webUrl}/configuracion" style="color:#005A70;">Configuración</a>.</p>
      </div>
    `.trim();

    const res = await this.notifier.enviarCorreoHtml({
      to: u.email,
      subject: `SAMI · Resumen semanal (${desde})`,
      text: lineasTexto.join("\n"),
      html
    });

    return {
      enviadoA: u.email,
      tareasPendientes: tareas.length,
      reunionesSemana: reunionesSemana.length,
      celulasPendientes: celulasPendientes.length,
      modo: res.modo,
      mensaje:
        res.modo === "preview"
          ? `Digest semanal generado en modo consola para ${u.email}.`
          : `Digest semanal enviado a ${u.email}.`
    };
  }
}
