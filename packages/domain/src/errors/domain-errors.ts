export type CodigoErrorDominio =
  | "VALOR_INVALIDO"
  | "TELEFONO_INVALIDO"
  | "EMAIL_INVALIDO"
  | "RANGO_ETARIO_INVALIDO"
  | "TRANSICION_ESTADO_INVALIDA"
  | "BAUTISMO_REQUERIDO"
  | "AUDITORIA_TRANSICION_REQUERIDA"
  | "DISCIPLINA_SOLO_MIEMBROS"
  | "DISCIPLINA_NO_ACTIVA"
  | "NOTA_NO_ENCONTRADA"
  | "TITULAR_MINISTERIO_NO_ELEGIBLE"
  | "EXCEPCION_ADMIN_INCOMPLETA"
  | "PERSONA_INVALIDA"
  | "PERSONA_NO_ENCONTRADA"
  | "MINISTERIO_INVALIDO"
  | "MINISTERIO_NO_ENCONTRADO"
  | "MIEMBRO_MINISTERIO_DUPLICADO"
  | "BAUTISMO_TRASLADO_INVALIDO"
  | "MEMBRESIA_YA_ACTIVA"
  | "SEGUIMIENTO_INVALIDO"
  | "REACTIVACION_INVALIDA"
  | "USUARIO_INVALIDO"
  | "EMAIL_DUPLICADO"
  | "CREDENCIALES_INVALIDAS"
  | "USUARIO_INACTIVO"
  | "PERMISO_DENEGADO"
  | "ACCESO_CONFIDENCIAL_DENEGADO"
  | "COMPARTICION_INVALIDA"
  | "NOTA_CONFIDENCIAL_INVALIDA"
  | "NOTA_CONFIDENCIAL_NO_ENCONTRADA"
  | "GRUPO_FAMILIAR_INVALIDO"
  | "GRUPO_FAMILIAR_NO_ENCONTRADO"
  | "INTEGRANTE_FAMILIA_DUPLICADO"
  | "ASISTENTE_NO_PUEDE_SER_ENCARGADO"
  | "MONTO_INVALIDO"
  | "RANGO_HORARIO_INVALIDO"
  | "CAMPAMENTO_INVALIDO"
  | "CAMPAMENTO_ARCHIVADO"
  | "INSCRIPCION_CAMPAMENTO_INVALIDA"
  | "PAGO_CAMPAMENTO_INVALIDO"
  | "MOVIMIENTO_CAJA_INVALIDO"
  | "ACTIVIDAD_FUERA_DE_RANGO"
  | "SOLAPAMIENTO_CRONOGRAMA"
  | "INVITACION_EXTERNA_INVALIDA"
  | "CAMPAMENTO_NO_ENCONTRADO"
  | "INSCRIPCION_NO_ENCONTRADA"
  | "INSCRIPCION_DUPLICADA"
  | "RECURSO_CAMPAMENTO_NO_ENCONTRADO"
  | "CUPO_VEHICULO_EXCEDIDO"
  | "POZO_OFRENDAS_INSUFICIENTE"
  | "MOTIVO_TARIFA_OBLIGATORIO"
  | "CONFLICTO_TRAMO_VEHICULO"
  | "COORDENADAS_PIN_INVALIDAS"
  | "PIN_MAPA_INVALIDO"
  | "PIN_HABITACION_SIN_GRUPO"
  | "PIN_HABITACION_TIPO_INVALIDO"
  | "HABITACION_YA_UBICADA_EN_MAPA"
  | "PIN_MAPA_NO_ENCONTRADO";

export type ReglaNegocio = "RN-01" | "RN-02" | "RN-03" | "RN-04";

export class DomainError extends Error {
  public readonly codigo: CodigoErrorDominio;
  public readonly detalles?: Record<string, unknown>;

  constructor(
    codigo: CodigoErrorDominio,
    mensaje: string,
    detalles?: Record<string, unknown>
  ) {
    super(mensaje);
    this.name = new.target.name;
    this.codigo = codigo;
    this.detalles = detalles;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidValueObjectError extends DomainError {
  constructor(
    codigo: CodigoErrorDominio,
    mensaje: string,
    detalles?: Record<string, unknown>
  ) {
    super(codigo, mensaje, detalles);
  }
}

export class InvalidStateTransitionError extends DomainError {
  public readonly estadoActual: string;
  public readonly estadoDestino: string;

  constructor(
    estadoActual: string,
    estadoDestino: string,
    mensaje: string,
    detalles?: Record<string, unknown>
  ) {
    super("TRANSICION_ESTADO_INVALIDA", mensaje, {
      estadoActual,
      estadoDestino,
      ...detalles
    });
    this.estadoActual = estadoActual;
    this.estadoDestino = estadoDestino;
  }
}

export class BusinessRuleViolationError extends DomainError {
  public readonly regla: ReglaNegocio;

  constructor(
    regla: ReglaNegocio,
    codigo: CodigoErrorDominio,
    mensaje: string,
    detalles?: Record<string, unknown>
  ) {
    super(codigo, mensaje, { regla, ...detalles });
    this.regla = regla;
  }
}
