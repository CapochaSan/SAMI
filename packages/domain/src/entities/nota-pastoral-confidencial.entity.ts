import {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError
} from "../errors/confidencialidad-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { AccesoCompartido } from "./acceso-compartido.entity";

export const CategoriaNotaConfidencial = {
  CONSEJERIA_PASTORAL: "CONSEJERIA_PASTORAL",
  FAMILIAR: "FAMILIAR",
  SALUD_EMOCIONAL: "SALUD_EMOCIONAL",
  DISCIPLINA_RESTAURACION: "DISCIPLINA_RESTAURACION",
  OTRA: "OTRA"
} as const;

export type CategoriaNotaConfidencial =
  (typeof CategoriaNotaConfidencial)[keyof typeof CategoriaNotaConfidencial];

export interface NotaPastoralConfidencialProps {
  id?: string;
  personaId: string;
  autorUsuarioId: string;
  contenidoCifrado: string;
  categoria?: CategoriaNotaConfidencial;
  fechaCreacion?: Date;
  accesosCompartidos?: AccesoCompartido[];
}

/**
 * Agregado raíz para RN-06 (Confidencialidad y Secreto Pastoral mediante ACL individual revocable).
 * - Propiedad exclusiva del pastor o anciano autor (`autorUsuarioId`).
 * - Solo el autor puede otorgar o revocar accesos (sin compartición transitiva).
 * - El contenido almacenado debe ingresar ya cifrado desde la capa de aplicación (`ICipherService`).
 */
export class NotaPastoralConfidencial {
  public readonly id: string;
  public readonly personaId: string;
  public readonly autorUsuarioId: string;
  public readonly contenidoCifrado: string;
  public readonly categoria: CategoriaNotaConfidencial;
  public readonly fechaCreacion: Date;
  private readonly _accesosCompartidos: AccesoCompartido[];

  constructor(props: NotaPastoralConfidencialProps) {
    if (!props.personaId || props.personaId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "La nota pastoral confidencial debe estar asociada a una persona."
      );
    }

    if (!props.autorUsuarioId || props.autorUsuarioId.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "La nota pastoral confidencial debe tener un pastor o anciano autor."
      );
    }

    if (!props.contenidoCifrado || props.contenidoCifrado.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El contenido cifrado de la nota pastoral no puede estar vacío."
      );
    }

    const fechaCreacion = props.fechaCreacion ?? new Date();
    if (
      !(fechaCreacion instanceof Date) ||
      Number.isNaN(fechaCreacion.getTime())
    ) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "La fecha de creación de la nota pastoral no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.personaId = props.personaId.trim();
    this.autorUsuarioId = props.autorUsuarioId.trim();
    this.contenidoCifrado = props.contenidoCifrado;
    this.categoria =
      props.categoria ?? CategoriaNotaConfidencial.CONSEJERIA_PASTORAL;
    this.fechaCreacion = new Date(fechaCreacion.getTime());
    this._accesosCompartidos = props.accesosCompartidos
      ? [...props.accesosCompartidos]
      : [];
  }

  public get accesosCompartidos(): readonly AccesoCompartido[] {
    return [...this._accesosCompartidos];
  }

  public get accesosActivos(): readonly AccesoCompartido[] {
    return this._accesosCompartidos.filter((acceso) => acceso.activo);
  }

  /**
   * RN-06: Solo el autor o un usuario con AccesoCompartido activo puede leer la nota.
   * Los administradores técnicos no tienen acceso implícito.
   */
  public puedeLeer(usuarioId: string): boolean {
    const idLimpio = usuarioId.trim();
    if (idLimpio.length === 0) {
      return false;
    }

    if (idLimpio === this.autorUsuarioId) {
      return true;
    }

    return this._accesosCompartidos.some(
      (acceso) =>
        acceso.destinatarioUsuarioId === idLimpio && acceso.activo === true
    );
  }

  /**
   * RN-06: Comparte la nota con un destinatario específico.
   * - Solo el autor puede compartir (bloquea re-compartición transitiva por terceros).
   * - Bloquea auto-compartición.
   * - Exige motivo no vacío.
   * - Si existía un acceso revocado previo para ese destinatario, crea un nuevo registro activo
   *   conservando íntegro el historial anterior.
   */
  public compartirCon(
    actorId: string,
    destinatarioUsuarioId: string,
    motivo: string,
    fecha: Date = new Date()
  ): AccesoCompartido {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano que creó esta nota puede compartir o revocar su acceso."
      );
    }

    const destinatarioLimpio = destinatarioUsuarioId.trim();
    if (destinatarioLimpio.length === 0) {
      throw new ComparticionInvalidaError(
        "Por favor, seleccioná la persona con quien deseás compartir esta nota."
      );
    }

    if (destinatarioLimpio === this.autorUsuarioId) {
      throw new ComparticionInvalidaError(
        "Ya sos el autor de esta nota pastoral; no es necesario compartirla con vos mismo."
      );
    }

    if (!motivo || motivo.trim().length === 0) {
      throw new ComparticionInvalidaError(
        "Por favor, indicá el motivo pastoral por el cual compartís esta nota."
      );
    }

    const yaTieneAccesoActivo = this._accesosCompartidos.some(
      (acceso) =>
        acceso.destinatarioUsuarioId === destinatarioLimpio && acceso.activo
    );

    if (yaTieneAccesoActivo) {
      throw new ComparticionInvalidaError(
        "Esta persona ya cuenta con acceso activo a la nota pastoral."
      );
    }

    const nuevoAcceso = new AccesoCompartido({
      notaId: this.id,
      destinatarioUsuarioId: destinatarioLimpio,
      otorgadoPorUsuarioId: this.autorUsuarioId,
      motivo: motivo.trim(),
      fechaOtorgamiento: fecha,
      activo: true
    });

    this._accesosCompartidos.push(nuevoAcceso);
    return nuevoAcceso;
  }

  /**
   * RN-06: Revoca de forma inmediata el acceso activo de un destinatario.
   * Solo el autor puede revocar accesos; sella fechaRevocacion y marca activo = false.
   */
  public revocarAcceso(
    actorId: string,
    destinatarioUsuarioId: string,
    motivo?: string | null,
    fecha: Date = new Date()
  ): AccesoCompartido {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano que creó esta nota puede compartir o revocar su acceso."
      );
    }

    const destinatarioLimpio = destinatarioUsuarioId.trim();
    const accesoActivo = this._accesosCompartidos.find(
      (acceso) =>
        acceso.destinatarioUsuarioId === destinatarioLimpio && acceso.activo
    );

    if (!accesoActivo) {
      throw new ComparticionInvalidaError(
        "Esta persona no tiene un acceso activo sobre la nota pastoral para revocar."
      );
    }

    accesoActivo.revocar(fecha, motivo);
    return accesoActivo;
  }
}
