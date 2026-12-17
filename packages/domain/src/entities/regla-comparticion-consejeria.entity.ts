import {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError
} from "../errors/confidencialidad-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export const TipoAlcanceComparticion = {
  INDIVIDUAL: "INDIVIDUAL",
  PERSONA: "PERSONA",
  LOTE_FILTRO: "LOTE_FILTRO",
  PROCESO: "PROCESO"
} as const;

export type TipoAlcanceComparticion =
  (typeof TipoAlcanceComparticion)[keyof typeof TipoAlcanceComparticion];

export interface ReglaComparticionConsejeriaProps {
  id?: string;
  autorUsuarioId: string;
  destinatarioUsuarioId: string;
  tipoAlcance: TipoAlcanceComparticion;
  personaId?: string | null;
  ministerioId?: string | null;
  etiquetaResumen: string;
  incluirFuturasNotas?: boolean;
  motivo: string;
  activa?: boolean;
  fechaCreacion?: Date;
  fechaRevocacion?: Date | null;
  revocadoPorUsuarioId?: string | null;
  motivoRevocacion?: string | null;
  fechaAceptacionConfidencialidad?: Date | null;
}

/**
 * Regla de compartición granular auditada para Consejería Confidencial (RN-06).
 * Agrupa accesos compartidos individuales, por persona (con opción de incluir notas futuras)
 * o por lote filtrado (ej. traspaso de notas de un ministerio), permitiendo revocación inmediata.
 */
export class ReglaComparticionConsejeria {
  public readonly id: string;
  public readonly autorUsuarioId: string;
  public readonly destinatarioUsuarioId: string;
  public readonly tipoAlcance: TipoAlcanceComparticion;
  public readonly personaId: string | null;
  public readonly ministerioId: string | null;
  public readonly etiquetaResumen: string;
  public readonly incluirFuturasNotas: boolean;
  public readonly motivo: string;
  private _activa: boolean;
  public readonly fechaCreacion: Date;
  private _fechaRevocacion: Date | null;
  private _revocadoPorUsuarioId: string | null;
  private _motivoRevocacion: string | null;
  private _fechaAceptacionConfidencialidad: Date | null;

  constructor(props: ReglaComparticionConsejeriaProps) {
    const autorLimpio = props.autorUsuarioId?.trim() ?? "";
    const destLimpio = props.destinatarioUsuarioId?.trim() ?? "";

    if (autorLimpio.length === 0) {
      throw new ComparticionInvalidaError(
        "La regla de compartición requiere identificar al pastor o anciano autor."
      );
    }

    if (destLimpio.length === 0) {
      throw new ComparticionInvalidaError(
        "Debés seleccionar la persona destinataria para compartir."
      );
    }

    if (autorLimpio === destLimpio) {
      throw new ComparticionInvalidaError(
        "No podés compartir notas confidenciales con tu propio usuario."
      );
    }

    const motivoLimpio = props.motivo?.trim() ?? "";
    if (motivoLimpio.length === 0) {
      throw new ComparticionInvalidaError(
        "Por favor, indicá el motivo pastoral por el cual otorgás este acceso."
      );
    }

    const etiquetaLimpia = props.etiquetaResumen?.trim() ?? "";
    if (etiquetaLimpia.length === 0) {
      throw new ComparticionInvalidaError(
        "La regla de compartición requiere una descripción legible del alcance."
      );
    }

    const fechaCreacion = props.fechaCreacion ?? new Date();
    if (
      !(fechaCreacion instanceof Date) ||
      Number.isNaN(fechaCreacion.getTime())
    ) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "La fecha de creación de la regla no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.autorUsuarioId = autorLimpio;
    this.destinatarioUsuarioId = destLimpio;
    this.tipoAlcance = props.tipoAlcance;
    this.personaId = props.personaId?.trim() || null;
    this.ministerioId = props.ministerioId?.trim() || null;
    this.etiquetaResumen = etiquetaLimpia;
    this.incluirFuturasNotas = Boolean(props.incluirFuturasNotas);
    this.motivo = motivoLimpio;
    this._activa = props.activa ?? true;
    this.fechaCreacion = new Date(fechaCreacion.getTime());
    this._fechaRevocacion =
      props.fechaRevocacion instanceof Date
        ? new Date(props.fechaRevocacion.getTime())
        : null;
    this._revocadoPorUsuarioId = props.revocadoPorUsuarioId?.trim() || null;
    this._motivoRevocacion = props.motivoRevocacion?.trim() || null;
    this._fechaAceptacionConfidencialidad =
      props.fechaAceptacionConfidencialidad instanceof Date
        ? new Date(props.fechaAceptacionConfidencialidad.getTime())
        : null;
  }

  public get activa(): boolean {
    return this._activa;
  }

  public get fechaRevocacion(): Date | null {
    return this._fechaRevocacion
      ? new Date(this._fechaRevocacion.getTime())
      : null;
  }

  public get revocadoPorUsuarioId(): string | null {
    return this._revocadoPorUsuarioId;
  }

  public get motivoRevocacion(): string | null {
    return this._motivoRevocacion;
  }

  public get fechaAceptacionConfidencialidad(): Date | null {
    return this._fechaAceptacionConfidencialidad
      ? new Date(this._fechaAceptacionConfidencialidad.getTime())
      : null;
  }

  public aceptarConfidencialidad(
    actorId: string,
    fecha: Date = new Date()
  ): void {
    if (actorId.trim() !== this.destinatarioUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el destinatario autorizado puede aceptar el compromiso de confidencialidad."
      );
    }
    if (!this._activa) {
      throw new ComparticionInvalidaError(
        "Este acceso compartido fue revocado y ya no está disponible."
      );
    }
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
    actorId: string,
    esAdminAuditoria: boolean,
    motivo?: string | null,
    fecha: Date = new Date()
  ): void {
    const actorLimpio = actorId.trim();
    if (actorLimpio !== this.autorUsuarioId && !esAdminAuditoria) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el autor original o un Pastor/Administrador en auditoría puede revocar este acceso compartido."
      );
    }
    if (!this._activa) {
      throw new ComparticionInvalidaError(
        "Esta regla de compartición ya fue revocada anteriormente."
      );
    }
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new DomainError(
        "COMPARTICION_INVALIDA",
        "La fecha de revocación de la regla no es válida."
      );
    }

    this._activa = false;
    this._fechaRevocacion = new Date(fecha.getTime());
    this._revocadoPorUsuarioId = actorLimpio;
    this._motivoRevocacion = motivo?.trim() || null;
  }
}
