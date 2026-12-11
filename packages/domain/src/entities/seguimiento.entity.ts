import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { EstadoPersona } from "../states/estado-persona.enum";

export const TipoSeguimiento = {
  SEGUIMIENTO_INICIAL: "SEGUIMIENTO_INICIAL",
  REINGRESO_VISITA: "REINGRESO_VISITA",
  CAMBIO_ESTADO: "CAMBIO_ESTADO",
  ASIGNACION_MINISTERIO: "ASIGNACION_MINISTERIO",
  CONTACTO_PASTORAL: "CONTACTO_PASTORAL",
  REACTIVACION: "REACTIVACION",
  ACTUALIZACION_DATOS: "ACTUALIZACION_DATOS"
} as const;

export type TipoSeguimiento =
  (typeof TipoSeguimiento)[keyof typeof TipoSeguimiento];

export interface CrearSeguimientoProps {
  id?: string;
  personaId: string;
  tipo: TipoSeguimiento;
  fecha: Date;
  autorId: string;
  nota: string;
  estadoAnterior?: EstadoPersona | null;
  estadoNuevo?: EstadoPersona | null;
  completado?: boolean;
  fechaCompletado?: Date | null;
}

export class Seguimiento {
  public readonly id: string;
  public readonly personaId: string;
  public readonly tipo: TipoSeguimiento;
  public readonly fecha: Date;
  public readonly autorId: string;
  public readonly nota: string;
  public readonly estadoAnterior: EstadoPersona | null;
  public readonly estadoNuevo: EstadoPersona | null;
  private _completado: boolean;
  private _fechaCompletado: Date | null;

  constructor(props: CrearSeguimientoProps) {
    if (!props.personaId || props.personaId.trim().length === 0) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "El registro de seguimiento debe estar asociado a una persona."
      );
    }

    if (!props.autorId || props.autorId.trim().length === 0) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "El registro de seguimiento debe indicar el usuario responsable."
      );
    }

    if (!props.nota || props.nota.trim().length === 0) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "El registro de seguimiento requiere una nota descriptiva."
      );
    }

    if (!(props.fecha instanceof Date) || Number.isNaN(props.fecha.getTime())) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "La fecha del seguimiento no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.personaId = props.personaId.trim();
    this.tipo = props.tipo;
    this.fecha = new Date(props.fecha.getTime());
    this.autorId = props.autorId.trim();
    this.nota = props.nota.trim();
    this.estadoAnterior = props.estadoAnterior ?? null;
    this.estadoNuevo = props.estadoNuevo ?? null;
    this._completado = props.completado ?? false;
    this._fechaCompletado =
      props.fechaCompletado instanceof Date
        ? new Date(props.fechaCompletado.getTime())
        : null;
  }

  public get completado(): boolean {
    return this._completado;
  }

  public get fechaCompletado(): Date | null {
    return this._fechaCompletado ? new Date(this._fechaCompletado.getTime()) : null;
  }

  public marcarCompletado(fechaCompletado: Date = new Date()): void {
    if (
      !(fechaCompletado instanceof Date) ||
      Number.isNaN(fechaCompletado.getTime())
    ) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "La fecha de finalización del seguimiento no es válida."
      );
    }
    this._completado = true;
    this._fechaCompletado = new Date(fechaCompletado.getTime());
  }
}
