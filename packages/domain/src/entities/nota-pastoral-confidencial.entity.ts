import {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError
} from "../errors/confidencialidad-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { AccesoCompartido } from "./acceso-compartido.entity";

export const CategoriaNotaConfidencial = {
  ACOMPANAMIENTO: "ACOMPANAMIENTO",
  MATRIMONIAL_FAMILIAR: "MATRIMONIAL_FAMILIAR",
  CRISIS_SALUD: "CRISIS_SALUD",
  DISCIPLINA: "DISCIPLINA",
  SEGUIMIENTO_PASTORAL: "SEGUIMIENTO_PASTORAL"
} as const;

export type CategoriaNotaConfidencial =
  (typeof CategoriaNotaConfidencial)[keyof typeof CategoriaNotaConfidencial];

export interface NotaPastoralConfidencialProps {
  id?: string;
  personaId: string;
  autorUsuarioId: string;
  contenidoCifrado: string;
  categoria?: CategoriaNotaConfidencial;
  procesoId?: string | null;
  archivada?: boolean;
  fechaArchivado?: Date | null;
  eliminada?: boolean;
  fechaEliminacion?: Date | null;
  fechaCreacion?: Date;
  accesosCompartidos?: AccesoCompartido[];
}

/**
 * Agregado raíz para RN-06 (Confidencialidad y Secreto Pastoral mediante ACL individual revocable).
 * - Propiedad exclusiva del pastor o anciano autor (`autorUsuarioId`).
 * - Solo el autor puede otorgar accesos (sin compartición transitiva).
 * - El contenido almacenado debe ingresar ya cifrado desde la capa de aplicación (`ICipherService`).
 */
export class NotaPastoralConfidencial {
  public readonly id: string;
  public readonly personaId: string;
  public readonly autorUsuarioId: string;
  private _contenidoCifrado: string;
  private _categoria: CategoriaNotaConfidencial;
  private _procesoId: string | null;
  private _archivada: boolean;
  private _fechaArchivado: Date | null;
  private _eliminada: boolean;
  private _fechaEliminacion: Date | null;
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
    this._contenidoCifrado = props.contenidoCifrado;
    this._categoria =
      props.categoria ?? CategoriaNotaConfidencial.ACOMPANAMIENTO;
    this._procesoId = props.procesoId?.trim() || null;
    this._archivada = props.archivada ?? false;
    this._fechaArchivado =
      props.fechaArchivado instanceof Date
        ? new Date(props.fechaArchivado.getTime())
        : null;
    this._eliminada = props.eliminada ?? false;
    this._fechaEliminacion =
      props.fechaEliminacion instanceof Date
        ? new Date(props.fechaEliminacion.getTime())
        : null;
    this.fechaCreacion = new Date(fechaCreacion.getTime());
    this._accesosCompartidos = props.accesosCompartidos
      ? [...props.accesosCompartidos]
      : [];
  }

  public get archivada(): boolean {
    return this._archivada;
  }

  public get fechaArchivado(): Date | null {
    return this._fechaArchivado ? new Date(this._fechaArchivado.getTime()) : null;
  }

  public archivar(actorId: string, fecha: Date = new Date()): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano autor puede archivar esta nota confidencial."
      );
    }
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "La fecha de archivo de la nota no es válida."
      );
    }
    this._archivada = true;
    this._fechaArchivado = new Date(fecha.getTime());
  }

  public desarchivar(actorId: string): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano autor puede desarchivar esta nota confidencial."
      );
    }
    this._archivada = false;
    this._fechaArchivado = null;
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
    fecha: Date = new Date(),
    reglaComparticionId?: string | null,
    fechaAceptacionConfidencialidad?: Date | null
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
      reglaComparticionId: reglaComparticionId ?? null,
      fechaOtorgamiento: fecha,
      fechaAceptacionConfidencialidad: fechaAceptacionConfidencialidad ?? null,
      activo: true
    });

    this._accesosCompartidos.push(nuevoAcceso);
    return nuevoAcceso;
  }

  /**
   * RN-06: Revoca de forma inmediata el acceso activo de un destinatario.
   * Solo el autor (o ADMIN_PASTOR en auditoría cuando se habilita explícitamente) puede revocar accesos.
   */
  public revocarAcceso(
    actorId: string,
    destinatarioUsuarioId: string,
    motivo?: string | null,
    fecha: Date = new Date(),
    permitirRevocacionAdmin = false
  ): AccesoCompartido {
    if (actorId.trim() !== this.autorUsuarioId && !permitirRevocacionAdmin) {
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

  public get contenidoCifrado(): string {
    return this._contenidoCifrado;
  }

  public get categoria(): CategoriaNotaConfidencial {
    return this._categoria;
  }

  public get procesoId(): string | null {
    return this._procesoId;
  }

  public get eliminada(): boolean {
    return this._eliminada;
  }

  public get fechaEliminacion(): Date | null {
    return this._fechaEliminacion
      ? new Date(this._fechaEliminacion.getTime())
      : null;
  }

  /** Edita contenido cifrado, categoría o proceso (solo el autor). */
  public editarContenido(
    actorId: string,
    datos: {
      contenidoCifrado: string;
      categoria?: CategoriaNotaConfidencial;
      procesoId?: string | null;
    }
  ): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano que creó esta nota puede editarla."
      );
    }
    if (this._eliminada) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "No podés editar una nota que fue eliminada."
      );
    }
    if (!datos.contenidoCifrado || datos.contenidoCifrado.trim().length === 0) {
      throw new DomainError(
        "NOTA_CONFIDENCIAL_INVALIDA",
        "El contenido cifrado de la nota no puede estar vacío."
      );
    }
    this._contenidoCifrado = datos.contenidoCifrado;
    if (datos.categoria !== undefined) {
      this._categoria = datos.categoria;
    }
    if (datos.procesoId !== undefined) {
      this._procesoId = datos.procesoId?.trim() || null;
    }
  }

  /** Eliminación lógica de una nota propia (solo el autor). */
  public eliminarLogicamente(
    actorId: string,
    fecha: Date = new Date()
  ): void {
    if (actorId.trim() !== this.autorUsuarioId) {
      throw new AccesoConfidencialDenegadoError(
        "Solo el pastor o anciano que creó esta nota puede eliminarla."
      );
    }
    if (this._eliminada) return;
    this._eliminada = true;
    this._fechaEliminacion = new Date(fecha.getTime());
  }
}
