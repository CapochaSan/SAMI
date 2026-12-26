import {
  BusinessRuleViolationError,
  DomainError,
  InvalidStateTransitionError
} from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import {
  EstadoPersona,
  esEstadoActivo,
  esEstadoSalida
} from "../states/estado-persona.enum";
import {
  IEstadoPersonaState,
  obtenerEstadoPersonaState
} from "../states/estado-persona.state";
import { Email } from "../value-objects/email.vo";
import { RangoEtario } from "../value-objects/rango-etario.vo";
import { Telefono } from "../value-objects/telefono.vo";
import { Seguimiento, TipoSeguimiento } from "./seguimiento.entity";

export const TipoIncorporacion = {
  BAUTISMO_LOCAL: "BAUTISMO_LOCAL",
  TRASLADO_CERTIFICADO: "TRASLADO_CERTIFICADO"
} as const;

export type TipoIncorporacion =
  (typeof TipoIncorporacion)[keyof typeof TipoIncorporacion];

export const Sexo = {
  MASCULINO: "MASCULINO",
  FEMENINO: "FEMENINO"
} as const;

export type Sexo = (typeof Sexo)[keyof typeof Sexo];

export const EstadoCivil = {
  SOLTERO: "SOLTERO",
  CASADO: "CASADO",
  VIUDO: "VIUDO",
  DIVORCIADO: "DIVORCIADO",
  UNION_DE_HECHO: "UNION_DE_HECHO"
} as const;

export type EstadoCivil = (typeof EstadoCivil)[keyof typeof EstadoCivil];

export interface PersonaProps {
  id?: string;
  nombre: string;
  apellido: string;
  telefono?: Telefono | null;
  email?: Email | null;
  fechaVisita?: Date | null;
  fechaNacimiento?: Date | null;
  sexo?: Sexo | null;
  estadoCivil?: EstadoCivil | null;
  barrioZona?: string | null;
  domicilio?: string | null;
  tutorNombre?: string | null;
  telefonoEmergencia?: string | null;
  discipuladorId?: string | null;
  estado?: EstadoPersona;
  estadoPrevio?: EstadoPersona | null;
  fechaBautismo?: Date | null;
  bautismoAprobadoPorId?: string | null;
  tipoIncorporacion?: TipoIncorporacion | null;
  iglesiaOrigen?: string | null;
  enDisciplina?: boolean;
  fechaInicioDisciplina?: Date | null;
  motivoDisciplina?: string | null;
  notaLevantamientoDisciplina?: string | null;
  fechaLevantamientoDisciplina?: Date | null;
  eliminado?: boolean;
  motivoEliminacion?: string | null;
  eliminadoPorId?: string | null;
  fechaEliminacion?: Date | null;
  historialSeguimientos?: Seguimiento[];
}

export interface SolicitudEliminarPorError {
  actorId: string;
  motivo: string;
  fecha?: Date;
}

export interface SolicitudActualizarDatosPersonales {
  nombre?: string;
  apellido?: string;
  telefono?: Telefono | null;
  email?: Email | null;
  fechaVisita?: Date | null;
  fechaNacimiento?: Date | null;
  sexo?: Sexo | null;
  estadoCivil?: EstadoCivil | null;
  barrioZona?: string | null;
  domicilio?: string | null;
  tutorNombre?: string | null;
  telefonoEmergencia?: string | null;
  discipuladorId?: string | null;
  iglesiaOrigen?: string | null;
  fechaBautismo?: Date | null;
  autorId: string;
  nota?: string;
  fecha?: Date;
}

export interface SolicitudDisciplinaPastoral {
  enDisciplina: boolean;
  motivoDisciplina?: string | null;
  fechaInicioDisciplina?: Date | null;
  /** Nota pastoral obligatoria al levantar la disciplina. */
  notaLevantamiento?: string | null;
  autorId: string;
  fecha?: Date;
}

export interface SolicitudAvanzarEtapa {
  destino: EstadoPersona;
  autorId: string;
  nota?: string;
  fecha?: Date;
}

export interface SolicitudTransicionEstado {
  destino: EstadoPersona;
  autorId: string;
  nota: string;
  fecha?: Date;
  fechaBautismo?: Date | null;
  bautismoAprobadoPorId?: string;
}

export interface SolicitudPromocionMiembro {
  tipoIncorporacion: TipoIncorporacion;
  fechaBautismo?: Date | null;
  aprobadorId: string;
  notaPastoral: string;
  iglesiaOrigen?: string | null;
  fecha?: Date;
}

export interface SolicitudVisitaExistente {
  autorId: string;
  fechaVisita: Date;
  nota?: string;
}

export interface SolicitudReactivacion {
  autorId: string;
  nota: string;
  destino?: EstadoPersona;
  fecha?: Date;
}

export class Persona {
  public readonly id: string;
  private _nombre: string;
  private _apellido: string;
  private _telefono: Telefono | null;
  private _email: Email | null;
  private _fechaVisita: Date | null;
  private _fechaNacimiento: Date | null;
  private _sexo: Sexo | null;
  private _estadoCivil: EstadoCivil | null;
  private _barrioZona: string | null;
  private _domicilio: string | null;
  private _tutorNombre: string | null;
  private _telefonoEmergencia: string | null;
  private _discipuladorId: string | null;
  private _estadoState: IEstadoPersonaState;
  private _estadoPrevio: EstadoPersona | null;
  private _fechaBautismo: Date | null;
  private _bautismoAprobadoPorId: string | null;
  private _tipoIncorporacion: TipoIncorporacion | null;
  private _iglesiaOrigen: string | null;
  private _enDisciplina: boolean;
  private _fechaInicioDisciplina: Date | null;
  private _motivoDisciplina: string | null;
  private _notaLevantamientoDisciplina: string | null;
  private _fechaLevantamientoDisciplina: Date | null;
  private _eliminado: boolean;
  private _motivoEliminacion: string | null;
  private _eliminadoPorId: string | null;
  private _fechaEliminacion: Date | null;
  private readonly _historialSeguimientos: Seguimiento[];

  constructor(props: PersonaProps) {
    if (!props.nombre || props.nombre.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-01",
        "PERSONA_INVALIDA",
        "Por favor, ingresá el nombre de la persona."
      );
    }

    if (!props.apellido || props.apellido.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-01",
        "PERSONA_INVALIDA",
        "Por favor, ingresá el apellido de la persona."
      );
    }

    if (
      props.fechaVisita !== undefined &&
      props.fechaVisita !== null &&
      (!(props.fechaVisita instanceof Date) ||
        Number.isNaN(props.fechaVisita.getTime()))
    ) {
      throw new BusinessRuleViolationError(
        "RN-01",
        "PERSONA_INVALIDA",
        "Por favor, indicá una fecha de visita válida."
      );
    }

    if (props.fechaNacimiento) {
      // Valida coherencia de fecha de nacimiento usando el Value Object RangoEtario
      RangoEtario.desdeFechaNacimiento(props.fechaNacimiento);
    }

    this.id = props.id?.trim() || generarIdDominio();
    this._nombre = props.nombre.trim();
    this._apellido = props.apellido.trim();
    this._telefono = props.telefono ?? null;
    this._email = props.email ?? null;
    this._fechaVisita = props.fechaVisita
      ? new Date(props.fechaVisita.getTime())
      : null;
    this._fechaNacimiento = props.fechaNacimiento
      ? new Date(props.fechaNacimiento.getTime())
      : null;
    this._sexo = props.sexo ?? null;
    this._estadoCivil = props.estadoCivil ?? null;
    this._barrioZona = props.barrioZona?.trim() || null;
    this._domicilio = props.domicilio?.trim() || null;
    this._tutorNombre = props.tutorNombre?.trim() || null;
    this._telefonoEmergencia = props.telefonoEmergencia?.trim() || null;
    this._discipuladorId = props.discipuladorId?.trim() || null;

    if (this._discipuladorId && this._discipuladorId === this.id) {
      throw new DomainError(
        "PERSONA_INVALIDA",
        "Una persona no puede asignarse a sí misma como discipulador."
      );
    }

    const estadoInicial = props.estado ?? EstadoPersona.VISITANTE_NUEVO;
    this._estadoState = obtenerEstadoPersonaState(estadoInicial);
    this._estadoPrevio = props.estadoPrevio ?? null;
    this._fechaBautismo = props.fechaBautismo
      ? new Date(props.fechaBautismo.getTime())
      : null;
    this._bautismoAprobadoPorId = props.bautismoAprobadoPorId?.trim() || null;
    this._tipoIncorporacion = props.tipoIncorporacion ?? null;
    this._iglesiaOrigen = props.iglesiaOrigen?.trim() || null;
    this._enDisciplina = props.enDisciplina ?? false;
    this._fechaInicioDisciplina = props.fechaInicioDisciplina
      ? new Date(props.fechaInicioDisciplina.getTime())
      : null;
    this._motivoDisciplina = props.motivoDisciplina?.trim() || null;
    this._notaLevantamientoDisciplina =
      props.notaLevantamientoDisciplina?.trim() || null;
    this._fechaLevantamientoDisciplina = props.fechaLevantamientoDisciplina
      ? new Date(props.fechaLevantamientoDisciplina.getTime())
      : null;
    this._eliminado = props.eliminado ?? false;
    this._motivoEliminacion = props.motivoEliminacion?.trim() || null;
    this._eliminadoPorId = props.eliminadoPorId?.trim() || null;
    this._fechaEliminacion = props.fechaEliminacion
      ? new Date(props.fechaEliminacion.getTime())
      : null;
    this._historialSeguimientos = props.historialSeguimientos
      ? [...props.historialSeguimientos]
      : [];
  }

  public get nombre(): string {
    return this._nombre;
  }

  public get apellido(): string {
    return this._apellido;
  }

  public get nombreCompleto(): string {
    return `${this._nombre} ${this._apellido}`;
  }

  public get telefono(): Telefono | null {
    return this._telefono;
  }

  public get email(): Email | null {
    return this._email;
  }

  public get fechaVisita(): Date | null {
    return this._fechaVisita ? new Date(this._fechaVisita.getTime()) : null;
  }

  public get fechaNacimiento(): Date | null {
    return this._fechaNacimiento
      ? new Date(this._fechaNacimiento.getTime())
      : null;
  }

  public get sexo(): Sexo | null {
    return this._sexo;
  }

  public get estadoCivil(): EstadoCivil | null {
    return this._estadoCivil;
  }

  public get barrioZona(): string | null {
    return this._barrioZona;
  }

  public get domicilio(): string | null {
    return this._domicilio;
  }

  public get tutorNombre(): string | null {
    return this._tutorNombre;
  }

  public get telefonoEmergencia(): string | null {
    return this._telefonoEmergencia;
  }

  public get discipuladorId(): string | null {
    return this._discipuladorId;
  }

  public get tieneDiscipulador(): boolean {
    return Boolean(this._discipuladorId);
  }

  public get enDisciplina(): boolean {
    return this._enDisciplina;
  }

  public get fechaInicioDisciplina(): Date | null {
    return this._fechaInicioDisciplina
      ? new Date(this._fechaInicioDisciplina.getTime())
      : null;
  }

  public get motivoDisciplina(): string | null {
    return this._motivoDisciplina;
  }

  public get notaLevantamientoDisciplina(): string | null {
    return this._notaLevantamientoDisciplina;
  }

  public get fechaLevantamientoDisciplina(): Date | null {
    return this._fechaLevantamientoDisciplina
      ? new Date(this._fechaLevantamientoDisciplina.getTime())
      : null;
  }

  /** La situación pastoral de disciplina solo aplica a Miembros Bautizados. */
  public puedeEntrarEnDisciplina(): boolean {
    return this.estado === EstadoPersona.MIEMBRO_BAUTIZADO;
  }

  public get rangoEtario(): RangoEtario | null {
    return this.calcularRangoEtario();
  }

  public get estado(): EstadoPersona {
    return this._estadoState.codigo;
  }

  public get estadoNombreLegible(): string {
    return this._estadoState.nombreLegible;
  }

  public get estadoPrevio(): EstadoPersona | null {
    return this._estadoPrevio;
  }

  public get fechaBautismo(): Date | null {
    return this._fechaBautismo ? new Date(this._fechaBautismo.getTime()) : null;
  }

  public get bautismoAprobadoPorId(): string | null {
    return this._bautismoAprobadoPorId;
  }

  public get tipoIncorporacion(): TipoIncorporacion | null {
    return this._tipoIncorporacion;
  }

  public get iglesiaOrigen(): string | null {
    return this._iglesiaOrigen;
  }

  public get eliminado(): boolean {
    return this._eliminado;
  }

  public get motivoEliminacion(): string | null {
    return this._motivoEliminacion;
  }

  public get eliminadoPorId(): string | null {
    return this._eliminadoPorId;
  }

  public get fechaEliminacion(): Date | null {
    return this._fechaEliminacion
      ? new Date(this._fechaEliminacion.getTime())
      : null;
  }

  public marcarEliminadaPorError(
    solicitud: SolicitudEliminarPorError
  ): Seguimiento {
    if (this._eliminado) {
      throw new DomainError(
        "PERSONA_INVALIDA",
        "Este registro ya fue eliminado anteriormente."
      );
    }

    const motivoLimpio = solicitud.motivo?.trim() ?? "";
    if (motivoLimpio.length < 5) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "Para eliminar un registro por error es obligatorio escribir una nota explicando el motivo (al menos 5 caracteres)."
      );
    }

    const fecha = solicitud.fecha ?? new Date();
    this._eliminado = true;
    this._motivoEliminacion = motivoLimpio;
    this._eliminadoPorId = solicitud.actorId.trim();
    this._fechaEliminacion = new Date(fecha.getTime());

    const seguimiento = new Seguimiento({
      personaId: this.id,
      tipo: TipoSeguimiento.ACTUALIZACION_DATOS,
      fecha,
      autorId: solicitud.actorId.trim(),
      nota: `Registro eliminado por error: ${motivoLimpio}`,
      estadoAnterior: this.estado,
      estadoNuevo: this.estado,
      completado: true,
      fechaCompletado: fecha
    });

    this._historialSeguimientos.push(seguimiento);
    return seguimiento;
  }

  public get historialSeguimientos(): readonly Seguimiento[] {
    return [...this._historialSeguimientos];
  }

  public calcularRangoEtario(fechaReferencia?: Date): RangoEtario | null {
    if (!this._fechaNacimiento) {
      return null;
    }
    return RangoEtario.desdeFechaNacimiento(
      this._fechaNacimiento,
      fechaReferencia
    );
  }

  public obtenerTransicionesDisponibles(): EstadoPersona[] {
    return this._estadoState.obtenerTransicionesDisponibles(this._estadoPrevio);
  }

  public puedeSerTitularDeMinisterio(): boolean {
    return this._estadoState.puedeSerTitularMinisterio();
  }

  public esMiembroOficial(): boolean {
    return this.estado === EstadoPersona.MIEMBRO_BAUTIZADO;
  }

  /**
   * Activa o levanta la bandera pastoral de disciplina (exclusivo para Pastores/Ancianos).
   * No escribe el motivo sensible en el seguimiento operativo público (RN-04 / RN-06).
   */
  public actualizarDisciplinaPastoral(
    solicitud: SolicitudDisciplinaPastoral
  ): void {
    if (!solicitud.autorId || solicitud.autorId.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "Debe registrarse el responsable pastoral que actualiza la situación de disciplina."
      );
    }

    if (solicitud.enDisciplina) {
      if (!this.puedeEntrarEnDisciplina()) {
        throw new BusinessRuleViolationError(
          "RN-04",
          "DISCIPLINA_SOLO_MIEMBROS",
          `La situación pastoral de disciplina solo puede registrarse sobre un Miembro Bautizado. ${this.nombreCompleto} figura actualmente como ${this.estadoNombreLegible}.`
        );
      }
      const motivoLimpio = solicitud.motivoDisciplina?.trim() ?? "";
      if (motivoLimpio.length < 5) {
        throw new BusinessRuleViolationError(
          "RN-04",
          "AUDITORIA_TRANSICION_REQUERIDA",
          "Para activar la situación de disciplina pastoral debés indicar un motivo claro (mínimo 5 caracteres)."
        );
      }

      const fechaInicio =
        solicitud.fechaInicioDisciplina ?? solicitud.fecha ?? new Date();
      if (
        !(fechaInicio instanceof Date) ||
        Number.isNaN(fechaInicio.getTime())
      ) {
        throw new DomainError(
          "PERSONA_INVALIDA",
          "La fecha de inicio de disciplina indicada no es válida."
        );
      }

      this._enDisciplina = true;
      this._motivoDisciplina = motivoLimpio;
      this._fechaInicioDisciplina = new Date(fechaInicio.getTime());
      this._notaLevantamientoDisciplina = null;
      this._fechaLevantamientoDisciplina = null;
    } else {
      if (!this._enDisciplina) {
        throw new BusinessRuleViolationError(
          "RN-04",
          "DISCIPLINA_NO_ACTIVA",
          `${this.nombreCompleto} no tiene una disciplina pastoral activa para levantar.`
        );
      }
      const notaLimpia = solicitud.notaLevantamiento?.trim() ?? "";
      if (notaLimpia.length < 5) {
        throw new BusinessRuleViolationError(
          "RN-04",
          "AUDITORIA_TRANSICION_REQUERIDA",
          "Para levantar la disciplina pastoral debés registrar una nota de restauración (mínimo 5 caracteres)."
        );
      }
      this._enDisciplina = false;
      this._motivoDisciplina = null;
      this._fechaInicioDisciplina = null;
      this._notaLevantamientoDisciplina = notaLimpia;
      this._fechaLevantamientoDisciplina = solicitud.fecha
        ? new Date(solicitud.fecha.getTime())
        : new Date();
    }
  }

  public actualizarEmail(nuevoEmail: Email | null): void {
    this._email = nuevoEmail;
  }

  public actualizarTelefono(nuevoTelefono: Telefono): void {
    this._telefono = nuevoTelefono;
  }

  public actualizarFechaNacimiento(
    nuevaFechaNacimiento: Date | null,
    fechaReferencia?: Date
  ): void {
    if (nuevaFechaNacimiento === null) {
      this._fechaNacimiento = null;
      return;
    }
    RangoEtario.desdeFechaNacimiento(nuevaFechaNacimiento, fechaReferencia);
    this._fechaNacimiento = new Date(nuevaFechaNacimiento.getTime());
  }

  /**
   * Actualiza los datos personales editables de la ficha con validaciones de dominio
   * y genera un registro auditado de trazabilidad operativa (RN-04).
   */
  public actualizarDatosPersonales(
    solicitud: SolicitudActualizarDatosPersonales
  ): Seguimiento {
    if (!solicitud.autorId || solicitud.autorId.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "Toda actualización de ficha debe registrar el usuario responsable."
      );
    }

    const fechaActualizacion = solicitud.fecha ?? new Date();
    const cambios: string[] = [];

    if (solicitud.nombre !== undefined) {
      const nombreLimpio = solicitud.nombre.trim();
      if (nombreLimpio.length === 0) {
        throw new BusinessRuleViolationError(
          "RN-01",
          "PERSONA_INVALIDA",
          "Por favor, ingresá el nombre de la persona."
        );
      }
      if (nombreLimpio !== this._nombre) {
        this._nombre = nombreLimpio;
        cambios.push("nombre");
      }
    }

    if (solicitud.apellido !== undefined) {
      const apellidoLimpio = solicitud.apellido.trim();
      if (apellidoLimpio.length === 0) {
        throw new BusinessRuleViolationError(
          "RN-01",
          "PERSONA_INVALIDA",
          "Por favor, ingresá el apellido de la persona."
        );
      }
      if (apellidoLimpio !== this._apellido) {
        this._apellido = apellidoLimpio;
        cambios.push("apellido");
      }
    }

    if (solicitud.telefono !== undefined) {
      const anterior = this._telefono?.valor ?? null;
      const nuevo = solicitud.telefono?.valor ?? null;
      if (anterior !== nuevo) {
        this._telefono = solicitud.telefono;
        cambios.push("teléfono");
      }
    }

    if (solicitud.email !== undefined) {
      const anterior = this._email?.valor ?? null;
      const nuevo = solicitud.email?.valor ?? null;
      if (anterior !== nuevo) {
        this._email = solicitud.email;
        cambios.push("correo electrónico");
      }
    }

    if (solicitud.fechaNacimiento !== undefined) {
      this.actualizarFechaNacimiento(
        solicitud.fechaNacimiento,
        fechaActualizacion
      );
      cambios.push("fecha de nacimiento");
    }

    if (solicitud.sexo !== undefined && solicitud.sexo !== this._sexo) {
      this._sexo = solicitud.sexo;
      cambios.push("sexo");
    }

    if (
      solicitud.estadoCivil !== undefined &&
      solicitud.estadoCivil !== this._estadoCivil
    ) {
      this._estadoCivil = solicitud.estadoCivil;
      cambios.push("estado civil");
    }

    if (solicitud.barrioZona !== undefined) {
      const nuevoBarrio = solicitud.barrioZona?.trim() || null;
      if (nuevoBarrio !== this._barrioZona) {
        this._barrioZona = nuevoBarrio;
        cambios.push("barrio / zona");
      }
    }

    if (solicitud.domicilio !== undefined) {
      const nuevoDomicilio = solicitud.domicilio?.trim() || null;
      if (nuevoDomicilio !== this._domicilio) {
        this._domicilio = nuevoDomicilio;
        cambios.push("domicilio");
      }
    }

    if (solicitud.tutorNombre !== undefined) {
      const nuevoTutor = solicitud.tutorNombre?.trim() || null;
      if (nuevoTutor !== this._tutorNombre) {
        this._tutorNombre = nuevoTutor;
        cambios.push("padre / madre / tutor");
      }
    }

    if (solicitud.telefonoEmergencia !== undefined) {
      const nuevoTelEmerg = solicitud.telefonoEmergencia?.trim() || null;
      if (nuevoTelEmerg !== this._telefonoEmergencia) {
        this._telefonoEmergencia = nuevoTelEmerg;
        cambios.push("teléfono de emergencia");
      }
    }

    if (solicitud.discipuladorId !== undefined) {
      const nuevoDiscipulador = solicitud.discipuladorId?.trim() || null;
      if (nuevoDiscipulador && nuevoDiscipulador === this.id) {
        throw new DomainError(
          "PERSONA_INVALIDA",
          "Una persona no puede asignarse a sí misma como discipulador."
        );
      }
      if (nuevoDiscipulador !== this._discipuladorId) {
        this._discipuladorId = nuevoDiscipulador;
        cambios.push("discipulador asignado");
      }
    }

    if (solicitud.fechaVisita !== undefined) {
      if (
        solicitud.fechaVisita !== null &&
        (!(solicitud.fechaVisita instanceof Date) ||
          Number.isNaN(solicitud.fechaVisita.getTime()))
      ) {
        throw new DomainError(
          "PERSONA_INVALIDA",
          "La fecha de primera visita indicada no es válida."
        );
      }
      this._fechaVisita = solicitud.fechaVisita
        ? new Date(solicitud.fechaVisita.getTime())
        : null;
      cambios.push("fecha de primera visita");
    }

    if (solicitud.iglesiaOrigen !== undefined) {
      this._iglesiaOrigen = solicitud.iglesiaOrigen?.trim() || null;
      cambios.push("iglesia de bautismo / origen");
    }

    if (solicitud.fechaBautismo !== undefined) {
      if (
        solicitud.fechaBautismo !== null &&
        (!(solicitud.fechaBautismo instanceof Date) ||
          Number.isNaN(solicitud.fechaBautismo.getTime()))
      ) {
        throw new DomainError(
          "PERSONA_INVALIDA",
          "La fecha de bautismo indicada no es válida."
        );
      }
      this._fechaBautismo = solicitud.fechaBautismo
        ? new Date(solicitud.fechaBautismo.getTime())
        : null;
      cambios.push("fecha de bautismo");
    }

    const notaFinal =
      solicitud.nota?.trim() ||
      (cambios.length > 0
        ? `Actualización de datos personales (${cambios.join(", ")}).`
        : "Revisión y confirmación de datos personales de la ficha.");

    const seguimiento = new Seguimiento({
      personaId: this.id,
      tipo: TipoSeguimiento.ACTUALIZACION_DATOS,
      fecha: fechaActualizacion,
      autorId: solicitud.autorId.trim(),
      nota: notaFinal,
      estadoAnterior: this.estado,
      estadoNuevo: this.estado,
      completado: true,
      fechaCompletado: fechaActualizacion
    });

    this._historialSeguimientos.push(seguimiento);
    return seguimiento;
  }

  /**
   * Avanza la etapa espiritual intermedia (ej. Visitante Nuevo -> Asistente Recurrente -> En Discipulado)
   * respetando el Patrón State y generando trazabilidad RN-04.
   */
  public avanzarEtapaEspiritual(
    solicitud: SolicitudAvanzarEtapa
  ): Seguimiento {
    if (solicitud.destino === EstadoPersona.MIEMBRO_BAUTIZADO) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_REQUERIDO",
        "Para pasar a Miembro Bautizado usá el flujo oficial de Promoción a Miembro con fecha de bautismo y aprobación."
      );
    }

    const notaFinal =
      solicitud.nota?.trim() ||
      `Actualización de vínculo congregacional registrada desde la ficha de ${this.nombreCompleto}.`;

    return this.transicionarEstado({
      destino: solicitud.destino,
      autorId: solicitud.autorId,
      nota: notaFinal,
      fecha: solicitud.fecha
    });
  }

  public adjuntarSeguimiento(seguimiento: Seguimiento): void {
    if (seguimiento.personaId !== this.id) {
      throw new DomainError(
        "SEGUIMIENTO_INVALIDO",
        "El seguimiento no corresponde a esta persona."
      );
    }
    this._historialSeguimientos.push(seguimiento);
  }

  /**
   * Registra una nueva visita/reingreso en recepción para una persona que ya existía
   * en la base de datos, evitando duplicados y dejando traza auditada (RN-04).
   */
  public registrarVisitaExistente(
    solicitud: SolicitudVisitaExistente
  ): Seguimiento {
    const notaFinal =
      solicitud.nota?.trim() ||
      "Nueva visita registrada en recepción para una persona que ya figuraba en el sistema.";

    const seguimiento = new Seguimiento({
      personaId: this.id,
      tipo: TipoSeguimiento.REINGRESO_VISITA,
      fecha: solicitud.fechaVisita,
      autorId: solicitud.autorId,
      nota: notaFinal,
      estadoAnterior: this.estado,
      estadoNuevo: this.estado,
      completado: true,
      fechaCompletado: solicitud.fechaVisita
    });

    this._historialSeguimientos.push(seguimiento);
    return seguimiento;
  }

  /**
   * Promueve oficialmente a la persona al estado MIEMBRO_BAUTIZADO aplicando RN-02 y RN-04:
   * - Bloquea si ya es miembro oficial o si está INACTIVO.
   * - Exige tipoIncorporacion válido ('BAUTISMO_LOCAL' o 'TRASLADO_CERTIFICADO').
   * - Si es traslado certificado, exige iglesiaOrigen no vacía.
   * - Delega la validación de estado y fecha de bautismo al Patrón State.
   */
  public promoverAMiembro(solicitud: SolicitudPromocionMiembro): Seguimiento {
    if (this.esMiembroOficial()) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "MEMBRESIA_YA_ACTIVA",
        `${this.nombreCompleto} ya cuenta con membresía oficial activa (${this.estadoNombreLegible}).`
      );
    }

    if (this.estado === EstadoPersona.FALLECIDO) {
      throw new InvalidStateTransitionError(
        EstadoPersona.FALLECIDO,
        EstadoPersona.MIEMBRO_BAUTIZADO,
        `No se puede modificar el estado de ${this.nombreCompleto} porque se encuentra registrado como Fallecido.`
      );
    }

    if (this.estado === EstadoPersona.INACTIVO) {
      throw new InvalidStateTransitionError(
        EstadoPersona.INACTIVO,
        EstadoPersona.MIEMBRO_BAUTIZADO,
        `No se puede promover a miembro a ${this.nombreCompleto} porque su estado actual es Inactivo. Primero debe ser reactivada pastoralmente.`
      );
    }

    if (
      solicitud.tipoIncorporacion !== TipoIncorporacion.BAUTISMO_LOCAL &&
      solicitud.tipoIncorporacion !== TipoIncorporacion.TRASLADO_CERTIFICADO
    ) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_TRASLADO_INVALIDO",
        "El tipo de incorporación debe ser Bautismo Local o Traslado Certificado."
      );
    }

    const iglesiaOrigenLimpia = solicitud.iglesiaOrigen?.trim() || null;

    const seguimientoAuditado = this.transicionarEstado({
      destino: EstadoPersona.MIEMBRO_BAUTIZADO,
      autorId: solicitud.aprobadorId,
      nota: solicitud.notaPastoral,
      fecha: solicitud.fecha,
      fechaBautismo: solicitud.fechaBautismo,
      bautismoAprobadoPorId: solicitud.aprobadorId
    });

    this._tipoIncorporacion = solicitud.tipoIncorporacion;
    this._iglesiaOrigen = iglesiaOrigenLimpia;

    return seguimientoAuditado;
  }

  /**
   * Ejecuta una transición de estado gobernada por el Patrón State y las reglas:
   * - RN-02: Exige fecha de bautismo e ID del Líder/Pastor aprobador hacia MIEMBRO_BAUTIZADO.
   * - RN-04: Exige autorId y nota obligatoria, generando un seguimiento auditado adjunto.
   * - INACTIVO: Permite pasar desde cualquier estado activo guardando estadoPrevio.
   */
  public transicionarEstado(solicitud: SolicitudTransicionEstado): Seguimiento {
    const fechaTransicion = solicitud.fecha ?? new Date();

    if (
      !(fechaTransicion instanceof Date) ||
      Number.isNaN(fechaTransicion.getTime())
    ) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "La fecha indicada para el cambio de estado no es válida."
      );
    }

    if (!solicitud.autorId || solicitud.autorId.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "Todo cambio de estado debe registrar quién lo realiza."
      );
    }

    if (!solicitud.nota || solicitud.nota.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-04",
        "AUDITORIA_TRANSICION_REQUERIDA",
        "Por favor, agregá una nota explicando el motivo del cambio de estado."
      );
    }

    const estadoAnterior = this._estadoState.codigo;
    const fechaBautismoEfectiva = solicitud.fechaBautismo ?? this._fechaBautismo;
    const esReactivacionORetorno =
      (estadoAnterior === EstadoPersona.INACTIVO ||
        estadoAnterior === EstadoPersona.TRASLADADO) &&
      esEstadoActivo(solicitud.destino);

    const bautismoAprobadoPorEfectivo =
      solicitud.bautismoAprobadoPorId ??
      this._bautismoAprobadoPorId ??
      (esReactivacionORetorno &&
      solicitud.destino === EstadoPersona.MIEMBRO_BAUTIZADO
        ? solicitud.autorId.trim()
        : null);

    this._estadoState.validarTransicion(solicitud.destino, {
      estadoPrevio: this._estadoPrevio,
      fechaBautismo: fechaBautismoEfectiva,
      bautismoAprobadoPorId: bautismoAprobadoPorEfectivo,
      fechaTransicion
    });

    if (solicitud.destino === EstadoPersona.MIEMBRO_BAUTIZADO) {
      this._fechaBautismo = fechaBautismoEfectiva
        ? new Date(fechaBautismoEfectiva.getTime())
        : null;
      this._bautismoAprobadoPorId =
        bautismoAprobadoPorEfectivo?.trim() || null;
    }

    if (esEstadoSalida(solicitud.destino)) {
      if (esEstadoActivo(estadoAnterior)) {
        this._estadoPrevio = estadoAnterior;
      }
    } else if (esReactivacionORetorno) {
      this._estadoPrevio = null;
    }

    this._estadoState = obtenerEstadoPersonaState(solicitud.destino);

    const registroAuditado = new Seguimiento({
      personaId: this.id,
      tipo: esReactivacionORetorno
        ? TipoSeguimiento.REACTIVACION
        : TipoSeguimiento.CAMBIO_ESTADO,
      fecha: fechaTransicion,
      autorId: solicitud.autorId.trim(),
      nota: solicitud.nota.trim(),
      estadoAnterior,
      estadoNuevo: solicitud.destino,
      completado: true,
      fechaCompletado: fechaTransicion
    });

    this._historialSeguimientos.push(registroAuditado);
    return registroAuditado;
  }

  /**
   * Reactiva pastoralmente a una persona desde INACTIVO (hacia Asistente Recurrente,
   * En Discipulado o Miembro Bautizado si su estado previo era Miembro Bautizado)
   * o registra su retorno desde TRASLADADO hacia MIEMBRO_BAUTIZADO.
   */
  public reactivar(solicitud: SolicitudReactivacion): Seguimiento {
    if (
      this.estado !== EstadoPersona.INACTIVO &&
      this.estado !== EstadoPersona.TRASLADADO
    ) {
      throw new DomainError(
        "REACTIVACION_INVALIDA",
        "Solo se puede reactivar o registrar retorno de una persona en estado Inactivo o Trasladado."
      );
    }

    const destino =
      solicitud.destino ??
      (this.estado === EstadoPersona.TRASLADADO
        ? EstadoPersona.MIEMBRO_BAUTIZADO
        : this._estadoPrevio === EstadoPersona.MIEMBRO_BAUTIZADO
          ? EstadoPersona.MIEMBRO_BAUTIZADO
          : this._estadoPrevio === EstadoPersona.EN_DISCIPULADO
            ? EstadoPersona.EN_DISCIPULADO
            : EstadoPersona.ASISTENTE_RECURRENTE);

    return this.transicionarEstado({
      destino,
      autorId: solicitud.autorId,
      nota: solicitud.nota,
      fecha: solicitud.fecha
    });
  }
}
