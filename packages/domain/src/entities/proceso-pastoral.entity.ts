import { AccesoConfidencialDenegadoError } from "../errors/confidencialidad-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export const EstadoProcesoPastoral = {
  EN_CURSO: "EN_CURSO",
  CONCLUIDO: "CONCLUIDO"
} as const;

export type EstadoProcesoPastoral =
  (typeof EstadoProcesoPastoral)[keyof typeof EstadoProcesoPastoral];

export interface ProcesoPastoralProps {
  id?: string;
  iglesiaId?: string;
  autorUsuarioId: string;
  titulo: string;
  estado?: EstadoProcesoPastoral;
  conclusionCifrada?: string | null;
  fechaConclusion?: Date | null;
  participantesIds: string[];
  creadoEn?: Date;
  actualizadoEn?: Date;
}

/**
 * Proceso Pastoral Confidencial (RN-06).
 * Agrupa una o más notas confidenciales de 1 o múltiples participantes
 * (ej. acompañamiento individual, noviazgo, matrimonio, restauración), con ciclo EN_CURSO / CONCLUIDO.
 */
export class ProcesoPastoral {
  public readonly id: string;
  public readonly iglesiaId: string;
  public readonly autorUsuarioId: string;
  private _titulo: string;
  private _estado: EstadoProcesoPastoral;
  private _conclusionCifrada: string | null;
  private _fechaConclusion: Date | null;
  private _participantesIds: string[];
  public readonly creadoEn: Date;
  private _actualizadoEn: Date;

  constructor(props: ProcesoPastoralProps) {
    if (!props.autorUsuarioId || props.autorUsuarioId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El proceso pastoral debe tener un pastor o anciano autor."
      );
    }

    const tituloLimpio = props.titulo?.trim() ?? "";
    if (tituloLimpio.length < 2) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El título del proceso pastoral debe tener al menos 2 caracteres."
      );
    }

    const participantesUnicos = Array.from(
      new Set(props.participantesIds.map((id) => id.trim()).filter(Boolean))
    );
    if (participantesUnicos.length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El proceso pastoral debe vincular al menos a una persona."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.iglesiaId = props.iglesiaId?.trim() || "iglesia-rio-de-vida-rio-ii";
    this.autorUsuarioId = props.autorUsuarioId.trim();
    this._titulo = tituloLimpio;
    this._estado = props.estado ?? EstadoProcesoPastoral.EN_CURSO;
    this._conclusionCifrada = props.conclusionCifrada ?? null;
    this._fechaConclusion =
      props.fechaConclusion instanceof Date
        ? new Date(props.fechaConclusion.getTime())
        : null;
    this._participantesIds = participantesUnicos;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
    this._actualizadoEn = props.actualizadoEn
      ? new Date(props.actualizadoEn.getTime())
      : new Date(this.creadoEn.getTime());
  }

  public get titulo(): string {
    return this._titulo;
  }

  public get estado(): EstadoProcesoPastoral {
    return this._estado;
  }

  public get conclusionCifrada(): string | null {
    return this._conclusionCifrada;
  }

  public get fechaConclusion(): Date | null {
    return this._fechaConclusion
      ? new Date(this._fechaConclusion.getTime())
      : null;
  }

  public get participantesIds(): readonly string[] {
    return [...this._participantesIds];
  }

  public get actualizadoEn(): Date {
    return new Date(this._actualizadoEn.getTime());
  }

  public actualizar(
    actorId: string,
    datos: { titulo?: string; participantesIds?: string[] }
  ): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano autor puede editar este proceso pastoral."
      );
    }

    if (datos.titulo !== undefined) {
      const tituloLimpio = datos.titulo.trim();
      if (tituloLimpio.length < 2) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_INVALIDA",
          "El título del proceso pastoral debe tener al menos 2 caracteres."
        );
      }
      this._titulo = tituloLimpio;
    }

    if (datos.participantesIds !== undefined) {
      const participantesUnicos = Array.from(
        new Set(datos.participantesIds.map((id) => id.trim()).filter(Boolean))
      );
      if (participantesUnicos.length === 0) {
        throw new DomainError(
          "NOTA_CONFIDENCIAL_INVALIDA",
          "El proceso pastoral debe mantener al menos a una persona."
        );
      }
      this._participantesIds = participantesUnicos;
    }

    this._actualizadoEn = new Date();
  }

  public concluir(
    actorId: string,
    conclusionCifrada?: string | null,
    fecha: Date = new Date()
  ): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano autor puede concluir este proceso pastoral."
      );
    }

    this._estado = EstadoProcesoPastoral.CONCLUIDO;
    this._conclusionCifrada = conclusionCifrada ?? null;
    this._fechaConclusion = new Date(fecha.getTime());
    this._actualizadoEn = new Date();
  }
}
