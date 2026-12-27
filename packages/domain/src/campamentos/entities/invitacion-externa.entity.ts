import { DomainError } from "../../errors/domain-errors";
import { generarIdDominio } from "../../shared/id-generator";
import { RolEquipoCampamento } from "../enums/campamento.enums";

export interface InvitacionExternaCampamentoProps {
  id?: string;
  campamentoId: string;
  email: string;
  rolCampamento: RolEquipoCampamento;
  token: string;
  expiraEn: Date;
  creadaPorUsuarioId: string;
  usadaEn?: Date | null;
  revocada?: boolean;
  creadoEn?: Date;
}

export class InvitacionExternaCampamento {
  public readonly id: string;
  public readonly campamentoId: string;
  public readonly email: string;
  public readonly rolCampamento: RolEquipoCampamento;
  public readonly token: string;
  public readonly expiraEn: Date;
  public readonly creadaPorUsuarioId: string;
  private _usadaEn: Date | null;
  private _revocada: boolean;
  public readonly creadoEn: Date;

  constructor(props: InvitacionExternaCampamentoProps) {
    if (!props.campamentoId?.trim()) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "La invitación debe estar vinculada a un campamento válido."
      );
    }
    const email = (props.email ?? "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "Ingresá un correo electrónico válido para la invitación."
      );
    }
    const token = (props.token ?? "").trim();
    if (!token) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "La invitación requiere un token de seguridad válido."
      );
    }
    if (
      !(props.expiraEn instanceof Date) ||
      Number.isNaN(props.expiraEn.getTime())
    ) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "La fecha de vencimiento de la invitación no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.campamentoId = props.campamentoId.trim();
    this.email = email;
    this.rolCampamento = props.rolCampamento;
    this.token = token;
    this.expiraEn = new Date(props.expiraEn.getTime());
    this.creadaPorUsuarioId = props.creadaPorUsuarioId.trim();
    this._usadaEn = props.usadaEn ? new Date(props.usadaEn.getTime()) : null;
    this._revocada = props.revocada ?? false;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get usadaEn(): Date | null {
    return this._usadaEn ? new Date(this._usadaEn.getTime()) : null;
  }

  public get revocada(): boolean {
    return this._revocada;
  }

  public estaVigente(ahora: Date = new Date()): boolean {
    return (
      !this._revocada &&
      this._usadaEn === null &&
      this.expiraEn.getTime() > ahora.getTime()
    );
  }

  public validarParaAceptar(ahora: Date = new Date()): void {
    if (this._revocada) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "Esta invitación fue revocada y ya no puede utilizarse."
      );
    }
    if (this._usadaEn !== null) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "Esta invitación ya fue utilizada anteriormente."
      );
    }
    if (this.expiraEn.getTime() <= ahora.getTime()) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "Esta invitación ya venció. Pedile una nueva al administrador del campamento."
      );
    }
  }

  public marcarComoUsada(ahora: Date = new Date()): void {
    this.validarParaAceptar(ahora);
    this._usadaEn = new Date(ahora.getTime());
  }

  public revocar(): void {
    if (this._usadaEn !== null) {
      throw new DomainError(
        "INVITACION_EXTERNA_INVALIDA",
        "No se puede revocar una invitación que ya fue aceptada."
      );
    }
    this._revocada = true;
  }
}
