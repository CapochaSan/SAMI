import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export interface AccesoCompartidoProps {
  id?: string;
  notaId: string;
  destinatarioUsuarioId: string;
  otorgadoPorUsuarioId: string;
  motivo: string;
  reglaComparticionId?: string | null;
  fechaOtorgamiento?: Date;
  fechaAceptacionConfidencialidad?: Date | null;
  activo?: boolean;
  fechaRevocacion?: Date | null;
  motivoRevocacion?: string | null;
}

export class AccesoCompartido {
  public readonly id: string;
  public readonly notaId: string;
  public readonly destinatarioUsuarioId: string;
  public readonly otorgadoPorUsuarioId: string;
  public readonly motivo: string;
  public readonly reglaComparticionId: string | null;
  public readonly fechaOtorgamiento: Date;
  private _fechaAceptacionConfidencialidad: Date | null;
  private _activo: boolean;
  private _fechaRevocacion: Date | null;
  private _motivoRevocacion: string | null;

  constructor(props: AccesoCompartidoProps) {
    if (!props.notaId || props.notaId.trim().length === 0) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "El acceso compartido debe estar asociado a una nota pastoral."
      );
    }

    if (
      !props.destinatarioUsuarioId ||
      props.destinatarioUsuarioId.trim().length === 0
    ) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "Debés indicar el usuario con quien se comparte la nota pastoral."
      );
    }

    if (
      !props.otorgadoPorUsuarioId ||
      props.otorgadoPorUsuarioId.trim().length === 0
    ) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "Debés indicar el autor que otorga el acceso."
      );
    }

    if (!props.motivo || props.motivo.trim().length === 0) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "Por favor, indicá el motivo pastoral por el cual se comparte esta nota."
      );
    }

    const fechaOtorgamiento = props.fechaOtorgamiento ?? new Date();
    if (
      !(fechaOtorgamiento instanceof Date) ||
      Number.isNaN(fechaOtorgamiento.getTime())
    ) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "La fecha de otorgamiento del acceso no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.notaId = props.notaId.trim();
    this.destinatarioUsuarioId = props.destinatarioUsuarioId.trim();
    this.otorgadoPorUsuarioId = props.otorgadoPorUsuarioId.trim();
    this.motivo = props.motivo.trim();
    this.reglaComparticionId = props.reglaComparticionId?.trim() || null;
    this.fechaOtorgamiento = new Date(fechaOtorgamiento.getTime());
    this._fechaAceptacionConfidencialidad =
      props.fechaAceptacionConfidencialidad instanceof Date
        ? new Date(props.fechaAceptacionConfidencialidad.getTime())
        : null;
    this._activo = props.activo ?? true;
    this._fechaRevocacion =
      props.fechaRevocacion instanceof Date
        ? new Date(props.fechaRevocacion.getTime())
        : null;
    this._motivoRevocacion = props.motivoRevocacion?.trim() || null;
  }

  public get activo(): boolean {
    return this._activo;
  }

  public get fechaRevocacion(): Date | null {
    return this._fechaRevocacion
      ? new Date(this._fechaRevocacion.getTime())
      : null;
  }

  public get motivoRevocacion(): string | null {
    return this._motivoRevocacion;
  }

  public get fechaAceptacionConfidencialidad(): Date | null {
    return this._fechaAceptacionConfidencialidad
      ? new Date(this._fechaAceptacionConfidencialidad.getTime())
      : null;
  }

  public aceptarConfidencialidad(fecha: Date = new Date()): void {
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "La fecha de aceptación de confidencialidad no es válida."
      );
    }
    if (!this._fechaAceptacionConfidencialidad) {
      this._fechaAceptacionConfidencialidad = new Date(fecha.getTime());
    }
  }

  public revocar(
    fechaRevocacion: Date = new Date(),
    motivoRevocacion?: string | null
  ): void {
    if (
      !(fechaRevocacion instanceof Date) ||
      Number.isNaN(fechaRevocacion.getTime())
    ) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "La fecha de revocación del acceso no es válida."
      );
    }

    this._activo = false;
    this._fechaRevocacion = new Date(fechaRevocacion.getTime());
    this._motivoRevocacion = motivoRevocacion?.trim() || null;
  }
}
