import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export const TipoEventoAuditoriaConfidencial = {
  CREACION: "CREACION",
  ACCESO_OTORGADO: "ACCESO_OTORGADO",
  ACCESO_REVOCADO: "ACCESO_REVOCADO",
  LECTURA_CONSULTADA: "LECTURA_CONSULTADA",
  NOTA_ARCHIVADA: "NOTA_ARCHIVADA",
  NOTA_DESARCHIVADA: "NOTA_DESARCHIVADA",
  CONFIDENCIALIDAD_ACEPTADA: "CONFIDENCIALIDAD_ACEPTADA",
  NOTA_EDITADA: "NOTA_EDITADA",
  NOTA_ELIMINADA: "NOTA_ELIMINADA"
} as const;

export type TipoEventoAuditoriaConfidencial =
  (typeof TipoEventoAuditoriaConfidencial)[keyof typeof TipoEventoAuditoriaConfidencial];

export interface AuditoriaAccesoConfidencialProps {
  id?: string;
  notaId: string;
  personaId: string;
  actorUsuarioId: string;
  destinatarioUsuarioId?: string | null;
  tipoEvento: TipoEventoAuditoriaConfidencial;
  fecha?: Date;
  motivoOperacion?: string | null;
}

/**
 * Entidad de Auditoría Ciega para RN-06.
 * Registra únicamente metadatos de trazabilidad (quién, qué evento, cuándo y sobre qué nota),
 * prohibiendo por diseño almacenar cualquier fragmento del contenido de la nota.
 */
export class AuditoriaAccesoConfidencial {
  public readonly id: string;
  public readonly notaId: string;
  public readonly personaId: string;
  public readonly actorUsuarioId: string;
  public readonly destinatarioUsuarioId: string | null;
  public readonly tipoEvento: TipoEventoAuditoriaConfidencial;
  public readonly fecha: Date;
  public readonly motivoOperacion: string | null;

  constructor(props: AuditoriaAccesoConfidencialProps) {
    if (!props.notaId || props.notaId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El evento de auditoría confidencial requiere el identificador de la nota."
      );
    }

    if (!props.personaId || props.personaId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El evento de auditoría confidencial requiere el identificador de la persona."
      );
    }

    if (!props.actorUsuarioId || props.actorUsuarioId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El evento de auditoría confidencial requiere el usuario responsable."
      );
    }

    const fechaEvento = props.fecha ?? new Date();
    if (
      !(fechaEvento instanceof Date) ||
      Number.isNaN(fechaEvento.getTime())
    ) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "La fecha del evento de auditoría confidencial no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.notaId = props.notaId.trim();
    this.personaId = props.personaId.trim();
    this.actorUsuarioId = props.actorUsuarioId.trim();
    this.destinatarioUsuarioId = props.destinatarioUsuarioId?.trim() || null;
    this.tipoEvento = props.tipoEvento;
    this.fecha = new Date(fechaEvento.getTime());
    this.motivoOperacion = props.motivoOperacion?.trim() || null;
  }
}
