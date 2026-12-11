import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { Email } from "../value-objects/email.vo";
import { RolSistema } from "./rol-sistema.enum";

export const EstadoInvitacion = {
  PENDIENTE: "PENDIENTE",
  ACEPTADA: "ACEPTADA",
  REVOCADA: "REVOCADA",
  EXPIRADA: "EXPIRADA"
} as const;

export type EstadoInvitacion =
  (typeof EstadoInvitacion)[keyof typeof EstadoInvitacion];

export interface InvitacionIglesiaProps {
  id?: string;
  emailInvitado: Email;
  iglesiaId: string;
  rolAsignado: RolSistema;
  personaIdOpcional?: string | null;
  invitadoPorUsuarioId: string;
  token: string;
  estado?: EstadoInvitacion;
  fechaExpiracion: Date;
  creadoEn?: Date;
}

export class InvitacionIglesia {
  public readonly id: string;
  public readonly emailInvitado: Email;
  public readonly iglesiaId: string;
  public readonly rolAsignado: RolSistema;
  public readonly personaIdOpcional: string | null;
  public readonly invitadoPorUsuarioId: string;
  public readonly token: string;
  private _estado: EstadoInvitacion;
  public readonly fechaExpiracion: Date;
  public readonly creadoEn: Date;

  constructor(props: InvitacionIglesiaProps) {
    if (!props.iglesiaId || props.iglesiaId.trim().length === 0) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "La invitación debe pertenecer a una iglesia válida."
      );
    }
    if (!props.token || props.token.trim().length < 8) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "El token de invitación no es válido."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.emailInvitado = props.emailInvitado;
    this.iglesiaId = props.iglesiaId.trim();
    this.rolAsignado = props.rolAsignado;
    this.personaIdOpcional = props.personaIdOpcional?.trim() || null;
    this.invitadoPorUsuarioId = props.invitadoPorUsuarioId.trim();
    this.token = props.token.trim();
    this._estado = props.estado ?? EstadoInvitacion.PENDIENTE;
    this.fechaExpiracion = new Date(props.fechaExpiracion.getTime());
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get estado(): EstadoInvitacion {
    return this._estado;
  }

  public estaExpirada(ahora: Date = new Date()): boolean {
    return ahora.getTime() > this.fechaExpiracion.getTime();
  }

  public estaVigente(ahora: Date = new Date()): boolean {
    return (
      this._estado === EstadoInvitacion.PENDIENTE && !this.estaExpirada(ahora)
    );
  }

  public aceptar(ahora: Date = new Date()): void {
    if (this._estado === EstadoInvitacion.REVOCADA) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Esta invitación fue revocada por un administrador."
      );
    }
    if (this._estado === EstadoInvitacion.ACEPTADA) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Esta invitación ya fue aceptada anteriormente."
      );
    }
    if (this.estaExpirada(ahora)) {
      this._estado = EstadoInvitacion.EXPIRADA;
      throw new DomainError(
        "VALOR_INVALIDO",
        "Esta invitación venció. Pedile al Pastor o Administrador que te envíe una nueva."
      );
    }

    this._estado = EstadoInvitacion.ACEPTADA;
  }

  public revocar(): void {
    if (this._estado !== EstadoInvitacion.PENDIENTE) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Solo se pueden revocar invitaciones que estén pendientes."
      );
    }
    this._estado = EstadoInvitacion.REVOCADA;
  }
}
