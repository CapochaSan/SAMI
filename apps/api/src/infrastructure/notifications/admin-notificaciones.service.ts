import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service";
import { PushNotificationService } from "./push-notification.service";
import { SmtpEmailNotificationStrategy } from "./smtp-email-notification.strategy";

export interface PreferenciasNotifAdminDto {
  nuevoUsuarioEmail: boolean;
  nuevoUsuarioPush: boolean;
  invitacionCanjeadaEmail: boolean;
  invitacionCanjeadaPush: boolean;
}

interface AdminDestinatarioRow {
  id: string;
  email: string;
  nuevo_usuario_email: boolean | null;
  nuevo_usuario_push: boolean | null;
  invitacion_canjeada_email: boolean | null;
  invitacion_canjeada_push: boolean | null;
}

@Injectable()
export class AdminNotificacionesService {
  private readonly logger = new Logger(AdminNotificacionesService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService,
    @Optional()
    @Inject(SmtpEmailNotificationStrategy)
    private readonly emailStrategy?: SmtpEmailNotificationStrategy
  ) {}

  public async obtenerPreferencias(
    usuarioId: string
  ): Promise<PreferenciasNotifAdminDto> {
    const rows = await this.prisma.$queryRaw<
      Array<{
        nuevo_usuario_email: boolean;
        nuevo_usuario_push: boolean;
        invitacion_canjeada_email: boolean;
        invitacion_canjeada_push: boolean;
      }>
    >`
      SELECT
        nuevo_usuario_email,
        nuevo_usuario_push,
        invitacion_canjeada_email,
        invitacion_canjeada_push
      FROM preferencias_notificacion_admin
      WHERE usuario_id = ${usuarioId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      return {
        nuevoUsuarioEmail: true,
        nuevoUsuarioPush: true,
        invitacionCanjeadaEmail: true,
        invitacionCanjeadaPush: true
      };
    }
    return {
      nuevoUsuarioEmail: Boolean(actual.nuevo_usuario_email),
      nuevoUsuarioPush: Boolean(actual.nuevo_usuario_push),
      invitacionCanjeadaEmail: Boolean(actual.invitacion_canjeada_email),
      invitacionCanjeadaPush: Boolean(actual.invitacion_canjeada_push)
    };
  }

  public async actualizarPreferencias(
    usuarioId: string,
    parcial: Partial<PreferenciasNotifAdminDto>
  ): Promise<PreferenciasNotifAdminDto> {
    const prev = await this.obtenerPreferencias(usuarioId);
    const next: PreferenciasNotifAdminDto = {
      nuevoUsuarioEmail:
        typeof parcial.nuevoUsuarioEmail === "boolean"
          ? parcial.nuevoUsuarioEmail
          : prev.nuevoUsuarioEmail,
      nuevoUsuarioPush:
        typeof parcial.nuevoUsuarioPush === "boolean"
          ? parcial.nuevoUsuarioPush
          : prev.nuevoUsuarioPush,
      invitacionCanjeadaEmail:
        typeof parcial.invitacionCanjeadaEmail === "boolean"
          ? parcial.invitacionCanjeadaEmail
          : prev.invitacionCanjeadaEmail,
      invitacionCanjeadaPush:
        typeof parcial.invitacionCanjeadaPush === "boolean"
          ? parcial.invitacionCanjeadaPush
          : prev.invitacionCanjeadaPush
    };

    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO preferencias_notificacion_admin (
        id,
        usuario_id,
        nuevo_usuario_email,
        nuevo_usuario_push,
        invitacion_canjeada_email,
        invitacion_canjeada_push,
        updated_at
      ) VALUES (
        ${randomUUID()},
        ${usuarioId},
        ${next.nuevoUsuarioEmail},
        ${next.nuevoUsuarioPush},
        ${next.invitacionCanjeadaEmail},
        ${next.invitacionCanjeadaPush},
        ${ahora}
      )
      ON CONFLICT (usuario_id) DO UPDATE
      SET
        nuevo_usuario_email = EXCLUDED.nuevo_usuario_email,
        nuevo_usuario_push = EXCLUDED.nuevo_usuario_push,
        invitacion_canjeada_email = EXCLUDED.invitacion_canjeada_email,
        invitacion_canjeada_push = EXCLUDED.invitacion_canjeada_push,
        updated_at = EXCLUDED.updated_at
    `;

    return next;
  }

  private async obtenerSuperAdminsActivos(): Promise<AdminDestinatarioRow[]> {
    return this.prisma.$queryRaw<AdminDestinatarioRow[]>`
      SELECT
        u.id,
        u.email,
        p.nuevo_usuario_email,
        p.nuevo_usuario_push,
        p.invitacion_canjeada_email,
        p.invitacion_canjeada_push
      FROM usuarios u
      LEFT JOIN preferencias_notificacion_admin p ON p.usuario_id = u.id
      WHERE u.es_super_admin = true
        AND u.activo = true
    `;
  }

  public notificarNuevoUsuarioEnSegundoPlano(params: {
    email: string;
    nombre?: string | null;
    metodo: "Google" | "Correo y OTP" | "Alta administrativa";
    fecha?: Date;
  }): void {
    void this.ejecutarNotificacionNuevoUsuario(params).catch((err) => {
      this.logger.warn(
        `No se pudo enviar alerta de nuevo usuario a Super Admin: ${err instanceof Error ? err.message : String(err)}`
      );
    });
  }

  public notificarInvitacionCanjeadaEnSegundoPlano(params: {
    emailUsuario: string;
    codigo: string;
    iglesiaNombre: string;
    rolAsignado: string;
    fecha?: Date;
  }): void {
    void this.ejecutarNotificacionInvitacionCanjeada(params).catch((err) => {
      this.logger.warn(
        `No se pudo enviar alerta de invitación canjeada a Super Admin: ${err instanceof Error ? err.message : String(err)}`
      );
    });
  }

  private async ejecutarNotificacionNuevoUsuario(params: {
    email: string;
    nombre?: string | null;
    metodo: "Google" | "Correo y OTP" | "Alta administrativa";
    fecha?: Date;
  }): Promise<void> {
    const admins = await this.obtenerSuperAdminsActivos();
    if (admins.length === 0) return;

    const fechaStr = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Cordoba",
      dateStyle: "short",
      timeStyle: "short"
    }).format(params.fecha ?? new Date());

    const nombreMostrar =
      params.nombre?.trim() || params.email.split("@")[0] || params.email;
    const asunto = `SAMI · Nuevo usuario registrado (${nombreMostrar})`;
    const texto = [
      "Se registró un nuevo usuario en SAMI:",
      "",
      `• Nombre / Alias: ${nombreMostrar}`,
      `• Correo: ${params.email}`,
      `• Método de registro: ${params.metodo}`,
      `• Fecha y hora (AR): ${fechaStr}`,
      "",
      "Podés revisar los usuarios y vinculaciones desde la sección Usuarios en SAMI."
    ].join("\n");

    await Promise.all(
      admins.map(async (admin) => {
        const quiereEmail = admin.nuevo_usuario_email ?? true;
        const quierePush = admin.nuevo_usuario_push ?? true;

        if (quiereEmail && this.emailStrategy) {
          await this.emailStrategy
            .enviarAlertaSuperAdmin({
              emailDestino: admin.email,
              asunto,
              cuerpoTexto: texto
            })
            .catch((e) =>
              this.logger.warn(
                `Error email alerta superadmin (${admin.email}): ${String(e)}`
              )
            );
        }

        if (quierePush && this.pushService) {
          await this.pushService
            .enviarAUsuario(admin.id, {
              title: "Nuevo usuario registrado",
              body: `${nombreMostrar} (${params.email}) vía ${params.metodo} · ${fechaStr}`,
              url: "/usuarios"
            })
            .catch((e) =>
              this.logger.warn(
                `Error push alerta superadmin (${admin.id}): ${String(e)}`
              )
            );
        }
      })
    );
  }

  private async ejecutarNotificacionInvitacionCanjeada(params: {
    emailUsuario: string;
    codigo: string;
    iglesiaNombre: string;
    rolAsignado: string;
    fecha?: Date;
  }): Promise<void> {
    const admins = await this.obtenerSuperAdminsActivos();
    if (admins.length === 0) return;

    const fechaStr = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Cordoba",
      dateStyle: "short",
      timeStyle: "short"
    }).format(params.fecha ?? new Date());

    const asunto = `SAMI · Código de invitación canjeado (${params.emailUsuario})`;
    const texto = [
      "Un usuario canjeó un código de invitación / unión en SAMI:",
      "",
      `• Usuario: ${params.emailUsuario}`,
      `• Código: ${params.codigo}`,
      `• Iglesia: ${params.iglesiaNombre}`,
      `• Rol asignado: ${params.rolAsignado}`,
      `• Fecha y hora (AR): ${fechaStr}`,
      "",
      "Podés revisar el detalle completo desde Auditoría del Sistema."
    ].join("\n");

    await Promise.all(
      admins.map(async (admin) => {
        const quiereEmail = admin.invitacion_canjeada_email ?? true;
        const quierePush = admin.invitacion_canjeada_push ?? true;

        if (quiereEmail && this.emailStrategy) {
          await this.emailStrategy
            .enviarAlertaSuperAdmin({
              emailDestino: admin.email,
              asunto,
              cuerpoTexto: texto
            })
            .catch((e) =>
              this.logger.warn(
                `Error email alerta invitación superadmin (${admin.email}): ${String(e)}`
              )
            );
        }

        if (quierePush && this.pushService) {
          await this.pushService
            .enviarAUsuario(admin.id, {
              title: "Código de invitación canjeado",
              body: `${params.emailUsuario} usó ${params.codigo} en ${params.iglesiaNombre} · ${fechaStr}`,
              url: "/admin/auditoria"
            })
            .catch((e) =>
              this.logger.warn(
                `Error push alerta invitación superadmin (${admin.id}): ${String(e)}`
              )
            );
        }
      })
    );
  }
}
