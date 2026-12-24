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
  private readonly brevoApiKey: string | null;
  private readonly transporter: nodemailer.Transporter | null;
  private readonly fromAddress: string;

  constructor() {
    const brevoKey = process.env["BREVO_API_KEY"]?.trim();
    this.brevoApiKey = brevoKey && brevoKey.length > 0 ? brevoKey : null;

    const host = process.env["SMTP_HOST"]?.trim();
    const port = Number(process.env["SMTP_PORT"] ?? 587);
    const user = process.env["SMTP_USER"]?.trim();
    const pass = process.env["SMTP_PASS"]?.trim();
    this.fromAddress =
      process.env["SMTP_FROM"]?.trim() ||
      "SAMI · Iglesia Río de Vida <no-reply@riodevida.local>";

    if (!this.brevoApiKey && host && host.length > 0) {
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

  private tieneProveedorConfigurado(): boolean {
    return Boolean(this.brevoApiKey || this.transporter);
  }

  private parsearRemitente(raw: string): { name?: string; email: string } {
    const match = raw.match(/^(.*)<([^>]+)>$/);
    const emailCapturado = match?.[2]?.trim();
    if (emailCapturado) {
      const nombreLimpio = (match?.[1] ?? "")
        .trim()
        .replace(/^["']|["']$/g, "");
      return nombreLimpio.length > 0
        ? { name: nombreLimpio, email: emailCapturado }
        : { email: emailCapturado };
    }
    return { email: raw.trim() };
  }

  private async enviarPorBrevoApi(mail: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<void> {
    if (!this.brevoApiKey) return;
    const sender = this.parsearRemitente(this.fromAddress);

    let res: Response;
    try {
      res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          accept: "application/json",
          "content-type": "application/json",
          "api-key": this.brevoApiKey
        },
        body: JSON.stringify({
          sender,
          to: [{ email: mail.to }],
          subject: mail.subject,
          textContent: mail.text,
          ...(mail.html ? { htmlContent: mail.html } : {})
        })
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error de red al enviar correo vía Brevo API a ${mail.to}: ${msg}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos enviar el correo electrónico en este momento. Intentá nuevamente en unos minutos."
      });
    }

    if (!res.ok) {
      const cuerpo = await res.text().catch(() => "");
      this.logger.error(
        `Error HTTP ${res.status} de Brevo API al enviar correo a ${mail.to}: ${cuerpo}`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos enviar el correo electrónico en este momento. Revisá BREVO_API_KEY y que el remitente SMTP_FROM esté verificado en Brevo.",
        detail:
          res.status === 401
            ? "La BREVO_API_KEY fue rechazada por Brevo (verificá que sea una API Key xkeysib-...)."
            : "Intentá nuevamente en unos minutos."
      });
    }
  }

  public async enviarCorreoHtml(mail: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<{ enviado: boolean; modo: "brevo" | "smtp" | "preview" }> {
    if (!this.tieneProveedorConfigurado()) {
      this.logger.log(
        `[Email Preview -> ${mail.to}] ${mail.subject}\n${mail.text}`
      );
      return { enviado: true, modo: "preview" };
    }
    if (this.brevoApiKey) {
      await this.enviarPorBrevoApi(mail);
      return { enviado: true, modo: "brevo" };
    }
    await this.transporter!.sendMail({
      from: this.fromAddress,
      to: mail.to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html
    });
    return { enviado: true, modo: "smtp" };
  }

  private async enviarCorreoSeguro(mail: {
    to: string;
    subject: string;
    text: string;
    html?: string;
  }): Promise<void> {
    if (this.brevoApiKey) {
      await this.enviarPorBrevoApi(mail);
      return;
    }
    if (!this.transporter) return;
    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        ...mail
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error al enviar correo SMTP a ${mail.to}: ${msg}. Verificá SMTP_USER (en Brevo termina en @smtp-brevo.com) y SMTP_PASS (Clave SMTP xsmtpsib-..., no API Key xkeysib-...). En Render Free los puertos SMTP están bloqueados: usá BREVO_API_KEY.`
      );
      throw new ServiceUnavailableException({
        statusCode: 503,
        message:
          "No pudimos enviar el correo electrónico en este momento. Revisá la configuración de correo del servidor.",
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

    if (!this.tieneProveedorConfigurado()) {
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

    if (!this.tieneProveedorConfigurado()) {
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

    if (!this.tieneProveedorConfigurado()) {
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

  public async enviarRecordatorioAsistenciaCelula(params: {
    emailDestino: string;
    nombreEncargado: string;
    nombreCelula: string;
    celulaId: string;
    frecuenciaTexto: string;
    mensajePastor?: string | null;
    esManual?: boolean;
  }): Promise<void> {
    const appUrl =
      process.env["WEB_APP_URL"]?.replace(/\/$/, "") ||
      process.env["NEXT_PUBLIC_APP_URL"]?.replace(/\/$/, "") ||
      "https://sami.iglesiariodevida.org";
    const enlace = `${appUrl}/celulas/${params.celulaId}?tab=encuentros`;

    const asunto = `Recordatorio de asistencia · ${params.nombreCelula}`;
    const lineas = [
      `Hola ${params.nombreEncargado},`,
      "",
      params.esManual
        ? `El equipo pastoral te envía un recordatorio para cargar la asistencia y notas del último encuentro de tu célula "${params.nombreCelula}".`
        : `Te recordamos cargar la asistencia y el tema visto en el último encuentro de tu célula "${params.nombreCelula}" (${params.frecuenciaTexto}).`,
      ...(params.mensajePastor?.trim()
        ? ["", `Mensaje pastoral: "${params.mensajePastor.trim()}"`]
        : []),
      "",
      "Podés cargarla en menos de un minuto desde este enlace:",
      enlace,
      "",
      "¡Muchas gracias por tu servicio y cuidado hacia cada integrante!",
      "SAMI · Iglesia Río de Vida (Río II)"
    ];

    const cuerpoTexto = lineas.join("\n");

    if (!this.tieneProveedorConfigurado()) {
      this.logger.log(
        `[MODO PREVIEW SIN SMTP/BREVO] Recordatorio Asistencia Célula -> Para: ${params.emailDestino} | Célula: ${params.nombreCelula} | Link: ${enlace}`
      );
      return;
    }

    await this.enviarCorreoSeguro({
      to: params.emailDestino,
      subject: asunto,
      text: cuerpoTexto
    });
  }

  public async enviarAlertaSuperAdmin(params: {
    emailDestino: string;
    asunto: string;
    cuerpoTexto: string;
    cuerpoHtml?: string;
  }): Promise<void> {
    if (!this.tieneProveedorConfigurado()) {
      this.logger.log(
        `[MODO PREVIEW SIN SMTP/BREVO] Alerta Super Admin -> Para: ${params.emailDestino} | Asunto: ${params.asunto}`
      );
      return;
    }

    await this.enviarCorreoSeguro({
      to: params.emailDestino,
      subject: params.asunto,
      text: params.cuerpoTexto,
      html: params.cuerpoHtml
    });
  }

  public async enviarAlertaAuditoria(params: {
    emailDestino: string;
    asunto: string;
    cuerpoTexto: string;
    cuerpoHtml?: string;
  }): Promise<void> {
    await this.enviarAlertaSuperAdmin(params);
  }
}
