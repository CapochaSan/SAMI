import { Injectable, Logger } from "@nestjs/common";
import {
  CumpleaneroNotificacion,
  DestinatarioNotificacion,
  INotificationStrategy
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
}
