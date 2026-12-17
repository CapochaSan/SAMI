import {
  BusinessRuleViolationError,
  DomainError
} from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import {
  EstadoPersona,
  esEstadoActivo
} from "../states/estado-persona.enum";
import { Persona } from "./persona.entity";

export const RolEnMinisterio = {
  TITULAR_LIDER: "TITULAR_LIDER",
  SERVIDOR_COLABORADOR: "SERVIDOR_COLABORADOR",
  ASISTENTE_MINISTERIO: "ASISTENTE_MINISTERIO"
} as const;

export type RolEnMinisterio =
  (typeof RolEnMinisterio)[keyof typeof RolEnMinisterio];

export function normalizarRolEnMinisterio(rol: string): RolEnMinisterio {
  if (rol === "SERVIDOR_EQUIPO" || rol === "SERVIDOR_COLABORADOR") {
    return RolEnMinisterio.SERVIDOR_COLABORADOR;
  }
  if (rol === "ASISTENTE_MINISTERIO") {
    return RolEnMinisterio.ASISTENTE_MINISTERIO;
  }
  return RolEnMinisterio.TITULAR_LIDER;
}

export function esAsignacionEncargado(rol: RolEnMinisterio): boolean {
  return rol === RolEnMinisterio.TITULAR_LIDER;
}

export function esAsignacionSiervo(rol: RolEnMinisterio): boolean {
  return (
    rol === RolEnMinisterio.TITULAR_LIDER ||
    rol === RolEnMinisterio.SERVIDOR_COLABORADOR
  );
}

export interface AsignacionMinisterio {
  readonly personaId: string;
  readonly ministerioId: string;
  readonly rolEnMinisterio: RolEnMinisterio;
  /** Responsabilidad de Encargado del ministerio (rinde cuenta ante los ancianos). */
  readonly esEncargado?: boolean;
  readonly fechaAsignacion: Date;
  readonly asignadoPorId: string;
  readonly esExcepcionAutorizada: boolean;
  readonly autorizadoPorAdminId: string | null;
  readonly justificacionExcepcion: string | null;
  readonly activa: boolean;
  /** Servicio suspendido temporalmente por disciplina pastoral (activa=false, sin baja definitiva). */
  readonly suspendidaPorDisciplina?: boolean;
}

export interface SolicitudIncorporarMiembro {
  rolEnMinisterio: RolEnMinisterio;
  asignadoPorId: string;
  esExcepcionAutorizada?: boolean;
  autorizadoPorAdminId?: string | null;
  justificacionExcepcion?: string | null;
  fechaAsignacion?: Date;
}

export interface ConfiguracionPestanasMinisterio {
  orden: Array<
    | "INICIO"
    | "CLASES"
    | "INTEGRANTES"
    | "CUMPLEANOS"
    | "TAREAS"
    | "CELULAS"
    | "AGENDA"
  >;
  ocultas: Array<
    "CLASES" | "INTEGRANTES" | "CUMPLEANOS" | "TAREAS" | "CELULAS" | "AGENDA"
  >;
}

export interface MinisterioProps {
  id?: string;
  nombre: string;
  descripcion?: string;
  activo?: boolean;
  esSensible?: boolean;
  soloSiervos?: boolean;
  admiteSubgrupos?: boolean;
  configuracionPestanas?: ConfiguracionPestanasMinisterio | null;
  requiereSeguimiento?: boolean;
  colorAcento?: string | null;
  logoUrl?: string | null;
  titularId?: string | null;
  titularEsExcepcionAdmin?: boolean;
  excepcionAprobadaPorAdminId?: string | null;
  excepcionMotivo?: string | null;
  integrantes?: AsignacionMinisterio[];
}

export interface OpcionesAsignarTitular {
  excepcionAprobadaPorAdmin?: boolean;
  adminId?: string;
  motivoExcepcion?: string;
}

export class Ministerio {
  public readonly id: string;
  private _nombre: string;
  private _descripcion: string;
  private _activo: boolean;
  private _esSensible: boolean;
  private _soloSiervos: boolean;
  private _admiteSubgrupos: boolean;
  private _configuracionPestanas: ConfiguracionPestanasMinisterio | null;
  private _requiereSeguimiento: boolean;
  private _colorAcento: string;
  private _logoUrl: string | null;
  private _titularId: string | null;
  private _titularEsExcepcionAdmin: boolean;
  private _excepcionAprobadaPorAdminId: string | null;
  private _excepcionMotivo: string | null;
  private readonly _integrantes: AsignacionMinisterio[];

  constructor(props: MinisterioProps) {
    if (!props.nombre || props.nombre.trim().length === 0) {
      throw new DomainError(
        "MINISTERIO_INVALIDO",
        "Por favor, ingresá el nombre del ministerio."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this._nombre = props.nombre.trim();
    this._descripcion = props.descripcion?.trim() ?? "";
    this._activo = props.activo ?? true;
    this._esSensible = props.esSensible ?? false;
    this._soloSiervos = props.soloSiervos ?? false;
    this._admiteSubgrupos = props.admiteSubgrupos ?? false;
    if (this._soloSiervos && this._admiteSubgrupos) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "MINISTERIO_INVALIDO",
        `El ministerio "${this._nombre}" no puede tener activos "Solo siervos" y "Admite subgrupos" al mismo tiempo.`
      );
    }
    this._configuracionPestanas = props.configuracionPestanas ?? null;
    this._requiereSeguimiento = props.requiereSeguimiento ?? true;
    this._colorAcento = props.colorAcento?.trim() || "#005A70";
    this._logoUrl = props.logoUrl?.trim() || null;
    this._titularId = props.titularId?.trim() || null;
    this._titularEsExcepcionAdmin = props.titularEsExcepcionAdmin ?? false;
    this._excepcionAprobadaPorAdminId =
      props.excepcionAprobadaPorAdminId?.trim() || null;
    this._excepcionMotivo = props.excepcionMotivo?.trim() || null;
    this._integrantes = props.integrantes
      ? props.integrantes.map((item) => {
          const rolNormalizado = normalizarRolEnMinisterio(
            item.rolEnMinisterio
          );
          return {
            ...item,
            rolEnMinisterio: rolNormalizado,
            esEncargado: esAsignacionEncargado(rolNormalizado)
          };
        })
      : [];
  }

  public get nombre(): string {
    return this._nombre;
  }

  public get descripcion(): string {
    return this._descripcion;
  }

  public get activo(): boolean {
    return this._activo;
  }

  public get esSensible(): boolean {
    return this._esSensible;
  }

  public get soloSiervos(): boolean {
    return this._soloSiervos;
  }

  public get admiteSubgrupos(): boolean {
    return this._admiteSubgrupos;
  }

  public get configuracionPestanas(): ConfiguracionPestanasMinisterio | null {
    return this._configuracionPestanas;
  }

  public get requiereSeguimiento(): boolean {
    return this._requiereSeguimiento;
  }

  public get colorAcento(): string {
    return this._colorAcento;
  }

  public get logoUrl(): string | null {
    return this._logoUrl;
  }

  public get titularId(): string | null {
    return this._titularId;
  }

  public get titularesIds(): string[] {
    const activos = this._integrantes
      .filter(
        (a) => a.activa && a.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
      )
      .map((a) => a.personaId);
    if (this._titularId && !activos.includes(this._titularId)) {
      activos.unshift(this._titularId);
    }
    return activos;
  }

  public get encargadosIds(): string[] {
    return this.titularesIds;
  }

  public get titularEsExcepcionAdmin(): boolean {
    return this._titularEsExcepcionAdmin;
  }

  public get excepcionAprobadaPorAdminId(): string | null {
    return this._excepcionAprobadaPorAdminId;
  }

  public get excepcionMotivo(): string | null {
    return this._excepcionMotivo;
  }

  public get integrantes(): readonly AsignacionMinisterio[] {
    return [...this._integrantes];
  }

  /** Cantidad de asignaciones de SERVICIO (Siervo/Encargado) activas de la persona. */
  public tieneServicioActivo(personaId: string): boolean {
    return this._integrantes.some(
      (a) =>
        a.personaId === personaId &&
        a.activa &&
        esAsignacionSiervo(a.rolEnMinisterio)
    );
  }

  public tieneServicioSuspendido(personaId: string): boolean {
    return this._integrantes.some(
      (a) =>
        a.personaId === personaId &&
        !a.activa &&
        a.suspendidaPorDisciplina === true
    );
  }

  /**
   * Disciplina pastoral: suspende temporalmente el servicio (Siervo/Encargado) sin eliminarlo
   * del equipo. Nunca toca asignaciones como Asistente. Devuelve true si hubo cambio.
   */
  public suspenderServicioPorDisciplina(personaId: string): boolean {
    const idx = this._integrantes.findIndex(
      (a) =>
        a.personaId === personaId &&
        a.activa &&
        esAsignacionSiervo(a.rolEnMinisterio)
    );
    if (idx === -1) return false;
    this._integrantes[idx] = {
      ...this._integrantes[idx]!,
      activa: false,
      suspendidaPorDisciplina: true
    };
    return true;
  }

  /**
   * Disciplina pastoral: finaliza definitivamente el servicio (baja lógica con historial).
   * Nunca toca asignaciones como Asistente. Devuelve true si hubo cambio.
   */
  public finalizarServicioPorDisciplina(personaId: string): boolean {
    if (!this.tieneServicioActivo(personaId)) return false;
    const idx = this._integrantes.findIndex(
      (a) =>
        a.personaId === personaId &&
        a.activa &&
        esAsignacionSiervo(a.rolEnMinisterio)
    );
    const actual = this._integrantes[idx]!;
    this._integrantes[idx] = { ...actual, activa: false };
    if (this._titularId === personaId) {
      const otro = this._integrantes.find(
        (a) => a.activa && a.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
      );
      if (otro) this._titularId = otro.personaId;
      else this.removerTitular();
    }
    return true;
  }

  /** Restaura el servicio suspendido por disciplina. Devuelve true si hubo cambio. */
  public restaurarServicioSuspendido(personaId: string): boolean {
    if (!this._activo || this.tieneIntegranteActivo(personaId)) return false;
    const idx = this._integrantes.findIndex(
      (a) =>
        a.personaId === personaId &&
        !a.activa &&
        a.suspendidaPorDisciplina === true
    );
    if (idx === -1) return false;
    this._integrantes[idx] = {
      ...this._integrantes[idx]!,
      activa: true,
      suspendidaPorDisciplina: false
    };
    return true;
  }

  public tieneIntegranteActivo(personaId: string): boolean {
    return this._integrantes.some(
      (asignacion) => asignacion.personaId === personaId && asignacion.activa
    );
  }

  public actualizarInformacion(datos: {
    nombre?: string;
    descripcion?: string;
    esSensible?: boolean;
    soloSiervos?: boolean;
    admiteSubgrupos?: boolean;
    configuracionPestanas?: ConfiguracionPestanasMinisterio | null;
    requiereSeguimiento?: boolean;
    colorAcento?: string | null;
    logoUrl?: string | null;
  }): void {
    if (datos.nombre !== undefined) {
      const nombreLimpio = datos.nombre.trim();
      if (nombreLimpio.length < 2) {
        throw new DomainError(
          "MINISTERIO_INVALIDO",
          "El nombre del ministerio debe tener al menos 2 caracteres."
        );
      }
      this._nombre = nombreLimpio;
    }

    if (datos.descripcion !== undefined) {
      this._descripcion = datos.descripcion.trim();
    }

    if (datos.esSensible !== undefined) {
      this._esSensible = datos.esSensible;
    }

    const nextSoloSiervos = datos.soloSiervos ?? this._soloSiervos;
    const nextAdmiteSubgrupos = datos.admiteSubgrupos ?? this._admiteSubgrupos;
    if (nextSoloSiervos && nextAdmiteSubgrupos) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "MINISTERIO_INVALIDO",
        `No podés activar "Solo siervos" y "Admite subgrupos" al mismo tiempo en "${this._nombre}". Desactivá uno antes de activar el otro.`
      );
    }

    if (datos.soloSiervos !== undefined) {
      if (datos.soloSiervos && !this._soloSiervos) {
        const asistentesActivos = this._integrantes.filter(
          (a) =>
            a.activa && a.rolEnMinisterio === RolEnMinisterio.ASISTENTE_MINISTERIO
        ).length;
        if (asistentesActivos > 0) {
          throw new BusinessRuleViolationError(
            "RN-03",
            "TITULAR_MINISTERIO_NO_ELEGIBLE",
            `No podés activar "Solo siervos" en "${this._nombre}" porque actualmente tiene ${asistentesActivos} asistente(s) activo(s). Quitalos o reasignalos como Siervo primero.`
          );
        }
      }
      this._soloSiervos = datos.soloSiervos;
    }

    if (datos.admiteSubgrupos !== undefined) {
      this._admiteSubgrupos = datos.admiteSubgrupos;
    }

    if (datos.configuracionPestanas !== undefined) {
      if (
        datos.configuracionPestanas !== null &&
        (datos.configuracionPestanas.ocultas as string[]).includes("INICIO")
      ) {
        throw new DomainError(
          "MINISTERIO_INVALIDO",
          'La pestaña "Inicio" no puede ocultarse.'
        );
      }
      this._configuracionPestanas = datos.configuracionPestanas;
    }

    if (datos.requiereSeguimiento !== undefined) {
      this._requiereSeguimiento = datos.requiereSeguimiento;
    }

    if (datos.colorAcento !== undefined) {
      this._colorAcento = datos.colorAcento?.trim() || "#005A70";
    }

    if (datos.logoUrl !== undefined) {
      this._logoUrl = datos.logoUrl?.trim() || null;
    }
  }

  /**
   * Política de dominio RN-03 para incorporación de integrantes con 3 niveles:
   * - Bloquea siempre ministerios inactivos, asignaciones duplicadas activas y estados de salida (INACTIVO, TRASLADADO, FALLECIDO).
   * - ASISTENTE_MINISTERIO: NO exige bautismo; admite cualquier estado activo (incluyendo Visitante Nuevo).
   * - TITULAR_LIDER (Encargado): Permite múltiples encargados activos por ministerio; exige MIEMBRO_BAUTIZADO sin excepciones.
   * - SERVIDOR_COLABORADOR (Siervo): Exige MIEMBRO_BAUTIZADO (en ministerios sensibles sin
   *   excepciones; en áreas de apoyo admite excepción aprobada por ADMIN_PASTOR para ASISTENTE_RECURRENTE
   *   o EN_DISCIPULADO con justificación). Bloquea VISITANTE_NUEVO.
   */
  public incorporarMiembro(
    persona: Persona,
    solicitud: SolicitudIncorporarMiembro
  ): AsignacionMinisterio {
    if (!this._activo) {
      throw new DomainError(
        "MINISTERIO_INVALIDO",
        `El ministerio "${this._nombre}" está inactivo y no admite nuevas asignaciones.`
      );
    }

    if (this.tieneIntegranteActivo(persona.id)) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "MIEMBRO_MINISTERIO_DUPLICADO",
        `${persona.nombreCompleto} ya tiene una asignación activa en el ministerio "${this._nombre}".`
      );
    }

    if (!esEstadoActivo(persona.estado)) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "TITULAR_MINISTERIO_NO_ELEGIBLE",
        `No se puede asignar a ${persona.nombreCompleto} al ministerio "${this._nombre}" porque su estado actual es ${persona.estadoNombreLegible}.`
      );
    }

    const rolNormalizado = normalizarRolEnMinisterio(solicitud.rolEnMinisterio);

    // Nivel 3: ASISTENTE_MINISTERIO (no exige bautismo, admite cualquier estado activo)
    if (rolNormalizado === RolEnMinisterio.ASISTENTE_MINISTERIO) {
      if (this._soloSiervos) {
        throw new BusinessRuleViolationError(
          "RN-03",
          "TITULAR_MINISTERIO_NO_ELEGIBLE",
          `El ministerio "${this._nombre}" es de servicio exclusivo (solo siervos) y no admite asignaciones con rol Asistente.`
        );
      }
      const asignacion: AsignacionMinisterio = {
        personaId: persona.id,
        ministerioId: this.id,
        rolEnMinisterio: RolEnMinisterio.ASISTENTE_MINISTERIO,
        fechaAsignacion: solicitud.fechaAsignacion
          ? new Date(solicitud.fechaAsignacion.getTime())
          : new Date(),
        asignadoPorId: solicitud.asignadoPorId.trim(),
        esExcepcionAutorizada: false,
        autorizadoPorAdminId: null,
        justificacionExcepcion: null,
        activa: true
      };

      this._integrantes.push(asignacion);
      return asignacion;
    }

    // Nivel 1 y 2 (TITULAR_LIDER y SERVIDOR_COLABORADOR) bloquean VISITANTE_NUEVO
    if (persona.estado === EstadoPersona.VISITANTE_NUEVO) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "TITULAR_MINISTERIO_NO_ELEGIBLE",
        `Una persona en estado Visitante Nuevo no puede ser asignada como ${
          rolNormalizado === RolEnMinisterio.TITULAR_LIDER
            ? "Titular / Líder"
            : "Servidor / Colaborador"
        } en "${this._nombre}". Podés sumarla como Asistente del Ministerio o actualizar primero su vínculo de membresía.`
      );
    }

    const requiereMembresiaSinExcepcion =
      rolNormalizado === RolEnMinisterio.TITULAR_LIDER || this._esSensible;

    if (requiereMembresiaSinExcepcion) {
      if (!persona.puedeSerTitularDeMinisterio()) {
        const motivo =
          rolNormalizado === RolEnMinisterio.TITULAR_LIDER
            ? `Para ser encargado del ministerio "${this._nombre}" es obligatorio tener estado Miembro Bautizado, sin excepciones.`
            : `El ministerio "${this._nombre}" requiere que los Siervos sean Miembro Bautizado, sin excepciones.`;

        throw new BusinessRuleViolationError(
          "RN-03",
          "TITULAR_MINISTERIO_NO_ELEGIBLE",
          motivo,
          {
            personaId: persona.id,
            estadoPersona: persona.estado,
            rolEnMinisterio: rolNormalizado,
            esSensible: this._esSensible
          }
        );
      }

      const asignacion: AsignacionMinisterio = {
        personaId: persona.id,
        ministerioId: this.id,
        rolEnMinisterio: rolNormalizado,
        fechaAsignacion: solicitud.fechaAsignacion
          ? new Date(solicitud.fechaAsignacion.getTime())
          : new Date(),
        asignadoPorId: solicitud.asignadoPorId.trim(),
        esExcepcionAutorizada: false,
        autorizadoPorAdminId: null,
        justificacionExcepcion: null,
        activa: true
      };

      // Múltiples titulares activos permitidos; mantenemos _titularId como referencia del primero activo
      if (rolNormalizado === RolEnMinisterio.TITULAR_LIDER && !this._titularId) {
        this._titularId = persona.id;
        this._titularEsExcepcionAdmin = false;
        this._excepcionAprobadaPorAdminId = null;
        this._excepcionMotivo = null;
      }

      this._integrantes.push(asignacion);
      return asignacion;
    }

    // SERVIDOR_COLABORADOR en ministerio NO sensible (Área de Apoyo)
    const esMiembroOLider = persona.puedeSerTitularDeMinisterio();
    const usaExcepcion = Boolean(solicitud.esExcepcionAutorizada);

    if (!esMiembroOLider && !usaExcepcion) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "TITULAR_MINISTERIO_NO_ELEGIBLE",
        `Para sumar a ${persona.nombreCompleto} como Servidor / Colaborador en "${this._nombre}" sin ser aún Miembro Bautizado se requiere una excepción autorizada por un Pastor o Administrador (o asignarlo como Asistente del Ministerio).`,
        {
          personaId: persona.id,
          estadoPersona: persona.estado
        }
      );
    }

    let adminIdNormalizado: string | null = null;
    let justificacionNormalizada: string | null = null;

    if (!esMiembroOLider && usaExcepcion) {
      adminIdNormalizado = solicitud.autorizadoPorAdminId?.trim() || null;
      justificacionNormalizada =
        solicitud.justificacionExcepcion?.trim() || null;

      if (!adminIdNormalizado || !justificacionNormalizada) {
        throw new BusinessRuleViolationError(
          "RN-03",
          "EXCEPCION_ADMIN_INCOMPLETA",
          "Para autorizar una excepción de ingreso al equipo de servicio debés indicar el Pastor/Administrador que aprueba y la justificación."
        );
      }
    }

    const asignacion: AsignacionMinisterio = {
      personaId: persona.id,
      ministerioId: this.id,
      rolEnMinisterio: RolEnMinisterio.SERVIDOR_COLABORADOR,
      fechaAsignacion: solicitud.fechaAsignacion
        ? new Date(solicitud.fechaAsignacion.getTime())
        : new Date(),
      asignadoPorId: solicitud.asignadoPorId.trim(),
      esExcepcionAutorizada: !esMiembroOLider && usaExcepcion,
      autorizadoPorAdminId: adminIdNormalizado,
      justificacionExcepcion: justificacionNormalizada,
      activa: true
    };

    this._integrantes.push(asignacion);
    return asignacion;
  }

  /**
   * RN-03: Solo personas en estado MIEMBRO_BAUTIZADO pueden ser
   * asignadas como encargadas de un Ministerio, salvo bandera explícita de excepción
   * aprobada por un Administrador (con ID de administrador y motivo).
   */
  public asignarTitular(
    persona: Persona,
    opciones?: OpcionesAsignarTitular
  ): void {
    if (!this._activo) {
      throw new DomainError(
        "MINISTERIO_INVALIDO",
        `El ministerio "${this._nombre}" está inactivo y no admite asignación de titular.`
      );
    }

    if (!esEstadoActivo(persona.estado)) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "TITULAR_MINISTERIO_NO_ELEGIBLE",
        `No se puede asignar a ${persona.nombreCompleto} como encargado del ministerio porque su estado actual es ${persona.estadoNombreLegible}.`
      );
    }

    if (persona.puedeSerTitularDeMinisterio()) {
      this._titularId = persona.id;
      this._titularEsExcepcionAdmin = false;
      this._excepcionAprobadaPorAdminId = null;
      this._excepcionMotivo = null;
      return;
    }

    if (!opciones?.excepcionAprobadaPorAdmin) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "TITULAR_MINISTERIO_NO_ELEGIBLE",
        `Solo una persona en estado Miembro Bautizado puede ser encargada del ministerio "${this._nombre}", salvo que un Administrador apruebe una excepción explícita.`,
        {
          personaId: persona.id,
          estadoPersona: persona.estado
        }
      );
    }

    const tieneAdmin =
      typeof opciones.adminId === "string" &&
      opciones.adminId.trim().length > 0;
    const tieneMotivo =
      typeof opciones.motivoExcepcion === "string" &&
      opciones.motivoExcepcion.trim().length > 0;

    if (!tieneAdmin || !tieneMotivo) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "EXCEPCION_ADMIN_INCOMPLETA",
        "Para asignar un titular mediante excepción administrativa es obligatorio indicar el Administrador que aprueba y el motivo de la excepción."
      );
    }

    this._titularId = persona.id;
    this._titularEsExcepcionAdmin = true;
    this._excepcionAprobadaPorAdminId = opciones.adminId!.trim();
    this._excepcionMotivo = opciones.motivoExcepcion!.trim();
  }

  public removerTitular(): void {
    this._titularId = null;
    this._titularEsExcepcionAdmin = false;
    this._excepcionAprobadaPorAdminId = null;
    this._excepcionMotivo = null;
  }

  /**
   * Baja lógica de un integrante activo del ministerio (conserva historial).
   * Si la persona era el titular de referencia, reasigna al siguiente titular activo si existe.
   */
  public desasignarMiembro(personaId: string): AsignacionMinisterio {
    const idx = this._integrantes.findIndex(
      (a) => a.personaId === personaId && a.activa
    );
    if (idx === -1) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        `La persona indicada no tiene una asignación activa en el ministerio "${this._nombre}".`
      );
    }

    const actual = this._integrantes[idx]!;
    const actualizada: AsignacionMinisterio = {
      ...actual,
      activa: false
    };
    this._integrantes[idx] = actualizada;

    if (this._titularId === personaId) {
      const otroTitular = this._integrantes.find(
        (a) => a.activa && a.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
      );
      if (otroTitular) {
        this._titularId = otroTitular.personaId;
      } else {
        this.removerTitular();
      }
    }

    return actualizada;
  }

  /**
   * Marca o desmarca a un Siervo activo del ministerio como Encargado (rinde cuenta ante los ancianos).
   * Los Asistentes del Ministerio no pueden ser marcados como Encargados sin primero pasar a Siervo.
   */
  public actualizarResponsabilidadEncargado(
    personaId: string,
    esEncargado: boolean
  ): AsignacionMinisterio {
    const idx = this._integrantes.findIndex(
      (a) => a.personaId === personaId && a.activa
    );
    if (idx === -1) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        `La persona indicada no tiene una asignación activa en el ministerio "${this._nombre}".`
      );
    }

    const actual = this._integrantes[idx]!;
    if (!esAsignacionSiervo(actual.rolEnMinisterio)) {
      throw new BusinessRuleViolationError(
        "RN-03",
        "ASISTENTE_NO_PUEDE_SER_ENCARGADO",
        "Solo los Siervos del ministerio pueden ser designados como Encargados."
      );
    }

    const nuevoRol = esEncargado
      ? RolEnMinisterio.TITULAR_LIDER
      : RolEnMinisterio.SERVIDOR_COLABORADOR;

    const actualizada: AsignacionMinisterio = {
      ...actual,
      rolEnMinisterio: nuevoRol,
      esEncargado
    };
    this._integrantes[idx] = actualizada;

    if (esEncargado && !this._titularId) {
      this._titularId = personaId;
    } else if (!esEncargado && this._titularId === personaId) {
      const otroEncargado = this._integrantes.find(
        (a) => a.activa && a.rolEnMinisterio === RolEnMinisterio.TITULAR_LIDER
      );
      if (otroEncargado) {
        this._titularId = otroEncargado.personaId;
      } else {
        this.removerTitular();
      }
    }

    return actualizada;
  }

  public desactivar(): void {
    this._activo = false;
  }

  public activar(): void {
    this._activo = true;
  }
}
