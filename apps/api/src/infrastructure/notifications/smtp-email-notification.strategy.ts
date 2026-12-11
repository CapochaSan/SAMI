import {
  Injectable,
  Logger,
  ServiceUnavailableException
} from "@nestjs/common";
import {
  CumpleaneroNotificacion,
  DestinatarioNotificacion,
  INotificationStrategy,
  InvitacionNotificacion
} from "@sami/application";
import * as nodemailer from "nodemailer";

@Injectable()
export class SmtpEmailNotificationStrategy implements INotificationStrategy {
  private readonly logger = new Logger(SmtpEmailNotificationStrategy.name);
  private readonly transporter: nodemailer.Transporter | null;
  private readonly fromAddress: string;

  constructor() {
    const host = process.env["SMTP_HOST"]?.trim();
    const port = Number(process.env["SMTP_PORT"] ?? 587);
    const user = process.env["SMTP_USER"]?.trim();
    const pass = process.env["SMTP_PASS"]?.trim();
    this.fromAddress =
      process.env["SMTP_FROM"]?.trim() ||
      "SAMI · Iglesia Río de Vida <no-reply@riodevida.local>";

    if (host && host.length > 0) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number.isFinite(port) ? port : 587,
        secure: port === 465,
        ...(user && pass ? { auth: { user, pass } } : {})
      });
    } else {
      this.transporter = null;
    }
  }

  private async enviarCorreoSeguro(mail: {
    to: string;
    subject: string;
    text: string;
  }): Promise<void> {
    if (!this.transporter) return;
    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        ...mail
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error al enviar correo SMTP a ${mail.to}: ${msg}. Verificá SMTP_USER (en Brevo termina en @smtp-brevo.com) y SMTP_PASS (Clave SMTP xsmtpsib-..., no API Key xkeysib-...).`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos enviar el correo electrónico en este momento. Revisá la configuración SMTP del servidor.",
        detail: msg.includes("535")
          ? "Las credenciales SMTP fueron rechazadas por el proveedor (verificá el Login SMTP y la Clave SMTP)."
          : "Intentá nuevamente en unos minutos."
      });
    }
  }

  public async enviarRecordatorioCumpleanos(
    destinatario: DestinatarioNotificacion,
    cumpleanerosDelDia: CumpleaneroNotificacion[]
  ): Promise<void> {
    const asunto = `🎂 Cumpleaños hoy en Iglesia Río de Vida (${cumpleanerosDelDia.length})`;
    const listaTexto = cumpleanerosDelDia
      .map(
        (c) =>
          `• ${c.nombreCompleto} (cumple ${c.edadQueCumple} años) — Tel: ${c.telefono}`
      )
      .join("\n");

    const cuerpoTexto = [
      "Hola,",
      "",
      "Te compartimos los cumpleaños de hoy en nuestra congregación para que puedas enviar un saludo cálido:",
      "",
      listaTexto,
      "",
      "Bendiciones,",
      "SAMI · Iglesia Río de Vida (Río II)"
    ].join("\n");

    if (!this.transporter) {
      this.logger.log(
        `[MODO PREVIEW SIN SMTP_HOST] Para: ${destinatario.email} | Asunto: "${asunto}" | Cumpleañeros: ${cumpleanerosDelDia
          .map((c) => c.nombreCompleto)
          .join(", ")}`
      );
      return;
    }

    await this.enviarCorreoSeguro({
      to: destinatario.email,
      subject: asunto,
      text: cuerpoTexto
    });
  }

  public async enviarCodigoVerificacionEmail(
    emailDestino: string,
    codigo: string,
    minutosValidez: number
  ): Promise<void> {
    const asunto = `Tu código de verificación de SAMI: ${codigo}`;
    const cuerpoTexto = [
      "Hola,",
      "",
      `Tu código de 6 dígitos para crear tu cuenta en SAMI es: ${codigo}`,
      "",
      `Este código tiene validez durante ${minutosValidez} minutos.`,
      "",
      "Si no solicitaste este código, podés ignorar este mensaje.",
      "SAMI · Iglesia Río de Vida (Río II)"
    ].join("\n");

    if (!this.transporter) {
      this.logger.log(
        `[MODO PREVIEW SIN SMTP_HOST] OTP Para: ${emailDestino} | Código: ${codigo} (válido ${minutosValidez} min)`
      );
      return;
    }

    await this.enviarCorreoSeguro({
      to: emailDestino,
      subject: asunto,
      text: cuerpoTexto
    });
  }

  public async enviarInvitacionIglesia(
    invitacion: InvitacionNotificacion
  ): Promise<void> {
    const asunto = `Invitación a sumarte a ${invitacion.nombreIglesia} en SAMI`;
    const cuerpoTexto = [
      "Hola,",
      "",
      `Fuiste invitado a participar en "${invitacion.nombreIglesia}" dentro de SAMI con el rol ${invitacion.rolAsignado}.`,
      "",
      `Ingresá desde este enlace para aceptar tu invitación:`,
      invitacion.enlaceAceptacion,
      "",
      `También podés ingresar tu código de invitación manualmente: ${invitacion.token}`,
      "",
      "Bendiciones,",
      "SAMI · Iglesia Río de Vida (Río II)"
    ].join("\n");

    if (!this.transporter) {
      this.logger.log(
        `[MODO PREVIEW SIN SMTP_HOST] Invitación Para: ${invitacion.emailDestino} | Iglesia: ${invitacion.nombreIglesia} | Token: ${invitacion.token} | Enlace: ${invitacion.enlaceAceptacion}`
      );
      return;
    }

    await this.enviarCorreoSeguro({
      to: invitacion.emailDestino,
      subject: asunto,
      text: cuerpoTexto
    });
  }
}
