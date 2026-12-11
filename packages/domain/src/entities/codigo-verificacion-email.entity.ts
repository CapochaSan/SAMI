import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { Email } from "../value-objects/email.vo";

export const MAX_INTENTOS_CODIGO_VERIFICACION = 5;

export interface CodigoVerificacionEmailProps {
  id?: string;
  email: Email;
  codigoHash: string;
  expiracion: Date;
  intentos?: number;
  usado?: boolean;
  creadoEn?: Date;
}

export class CodigoVerificacionEmail {
  public readonly id: string;
  public readonly email: Email;
  public readonly codigoHash: string;
  public readonly expiracion: Date;
  private _intentos: number;
  private _usado: boolean;
  public readonly creadoEn: Date;

  constructor(props: CodigoVerificacionEmailProps) {
    if (!props.codigoHash || props.codigoHash.trim().length === 0) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "El hash del código de verificación es obligatorio."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.email = props.email;
    this.codigoHash = props.codigoHash;
    this.expiracion = new Date(props.expiracion.getTime());
    this._intentos = props.intentos ?? 0;
    this._usado = props.usado ?? false;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get intentos(): number {
    return this._intentos;
  }

  public get usado(): boolean {
    return this._usado;
  }

  public estaExpirado(ahora: Date = new Date()): boolean {
    return ahora.getTime() > this.expiracion.getTime();
  }

  public excedioIntentos(): boolean {
    return this._intentos >= MAX_INTENTOS_CODIGO_VERIFICACION;
  }

  public validarDisponibilidad(ahora: Date = new Date()): void {
    if (this._usado) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Este código de verificación ya fue utilizado. Solicitá uno nuevo."
      );
    }
    if (this.estaExpirado(ahora)) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "El código de verificación venció (dura 15 minutos). Por favor, solicitá uno nuevo."
      );
    }
    if (this.excedioIntentos()) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Superaste el máximo de 5 intentos permitidos. Solicitá un nuevo código."
      );
    }
  }

  public registrarIntentoFallido(): void {
    this._intentos += 1;
  }

  public marcarUsado(): void {
    this._usado = true;
  }
}
