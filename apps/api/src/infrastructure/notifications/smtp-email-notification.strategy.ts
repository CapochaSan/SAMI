import { Injectable, Logger } from "@nestjs/common";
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

    await this.transporter.sendMail({
      from: this.fromAddress,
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

    await this.transporter.sendMail({
      from: this.fromAddress,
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

    await this.transporter.sendMail({
      from: this.fromAddress,
      to: invitacion.emailDestino,
      subject: asunto,
      text: cuerpoTexto
    });
  }
}
