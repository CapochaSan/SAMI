import { RolSistema } from "@sami/domain";

export interface DestinatarioNotificacion {
  usuarioId: string;
  email: string;
  rol: RolSistema;
}

export interface CumpleaneroNotificacion {
  personaId: string;
  nombreCompleto: string;
  telefono: string;
  edadQueCumple: number;
}

export interface InvitacionNotificacion {
  emailDestino: string;
  nombreIglesia: string;
  rolAsignado: string;
  token: string;
  enlaceAceptacion: string;
}

/**
 * Patrón Strategy: abstrae el canal de envío de notificaciones pastorales
 * (SMTP email, modo preview en consola, WhatsApp futuro, etc.) sin acoplar
 * los casos de uso a Nodemailer ni infraestructura.
 */
export interface INotificationStrategy {
  enviarRecordatorioCumpleanos(
    destinatario: DestinatarioNotificacion,
    cumpleanerosDelDia: CumpleaneroNotificacion[]
  ): Promise<void>;

  enviarCodigoVerificacionEmail?(
    emailDestino: string,
    codigo: string,
    minutosValidez: number
  ): Promise<void>;

  enviarInvitacionIglesia?(invitacion: InvitacionNotificacion): Promise<void>;

  enviarAlertaAuditoria?(params: {
    emailDestino: string;
    asunto: string;
    cuerpoTexto: string;
    cuerpoHtml?: string;
  }): Promise<void>;
}
