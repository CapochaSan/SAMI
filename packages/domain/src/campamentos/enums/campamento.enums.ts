export const EstadoCampamento = {
  BORRADOR: "BORRADOR",
  ACTIVO: "ACTIVO",
  FINALIZADO: "FINALIZADO",
  ARCHIVADO: "ARCHIVADO"
} as const;

export type EstadoCampamento =
  (typeof EstadoCampamento)[keyof typeof EstadoCampamento];

export const RolParticipanteCampamento = {
  ACAMPANTE: "ACAMPANTE",
  PROFE: "PROFE",
  COCINA: "COCINA",
  ORGANIZADOR: "ORGANIZADOR",
  INVITADO: "INVITADO"
} as const;

export type RolParticipanteCampamento =
  (typeof RolParticipanteCampamento)[keyof typeof RolParticipanteCampamento];

export const RolEquipoCampamento = {
  ADMIN_CAMPAMENTO: "ADMIN_CAMPAMENTO",
  TESORERO: "TESORERO",
  PROFE: "PROFE",
  COCINA: "COCINA",
  LOGISTICA: "LOGISTICA",
  MEDICO: "MEDICO",
  PIEZAS: "PIEZAS",
  SOLO_LECTURA: "SOLO_LECTURA"
} as const;

export type RolEquipoCampamento =
  (typeof RolEquipoCampamento)[keyof typeof RolEquipoCampamento];

export const TipoMovimientoCajaCampamento = {
  VENTA: "VENTA",
  OFRENDA: "OFRENDA",
  EGRESO: "EGRESO",
  AJUSTE: "AJUSTE"
} as const;

export type TipoMovimientoCajaCampamento =
  (typeof TipoMovimientoCajaCampamento)[keyof typeof TipoMovimientoCajaCampamento];

export const TipoGrupoCampamento = {
  EQUIPO: "EQUIPO",
  HABITACION: "HABITACION",
  DEVOCIONAL: "DEVOCIONAL",
  SERVICIO: "SERVICIO",
  OTRO: "OTRO"
} as const;

export type TipoGrupoCampamento =
  (typeof TipoGrupoCampamento)[keyof typeof TipoGrupoCampamento];

export const TipoVehiculoCampamento = {
  COLECTIVO: "COLECTIVO",
  TRAFIC: "TRAFIC",
  COMBI: "COMBI",
  AUTO: "AUTO",
  OTRO: "OTRO"
} as const;

export type TipoVehiculoCampamento =
  (typeof TipoVehiculoCampamento)[keyof typeof TipoVehiculoCampamento];

export const TramoVehiculoCampamento = {
  IDA: "IDA",
  VUELTA: "VUELTA",
  AMBOS: "AMBOS"
} as const;

export type TramoVehiculoCampamento =
  (typeof TramoVehiculoCampamento)[keyof typeof TramoVehiculoCampamento];
