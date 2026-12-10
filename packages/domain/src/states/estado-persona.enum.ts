export const EstadoPersona = {
  VISITANTE_NUEVO: "VISITANTE_NUEVO",
  ASISTENTE_RECURRENTE: "ASISTENTE_RECURRENTE",
  EN_DISCIPULADO: "EN_DISCIPULADO",
  MIEMBRO_BAUTIZADO: "MIEMBRO_BAUTIZADO",
  LIDER_ACTIVO: "LIDER_ACTIVO",
  INACTIVO: "INACTIVO"
} as const;

export type EstadoPersona = (typeof EstadoPersona)[keyof typeof EstadoPersona];

export const ESTADOS_ACTIVOS: readonly EstadoPersona[] = [
  EstadoPersona.VISITANTE_NUEVO,
  EstadoPersona.ASISTENTE_RECURRENTE,
  EstadoPersona.EN_DISCIPULADO,
  EstadoPersona.MIEMBRO_BAUTIZADO,
  EstadoPersona.LIDER_ACTIVO
];

export const NOMBRES_ESTADO_PERSONA: Record<EstadoPersona, string> = {
  [EstadoPersona.VISITANTE_NUEVO]: "Visitante Nuevo",
  [EstadoPersona.ASISTENTE_RECURRENTE]: "Asistente Recurrente",
  [EstadoPersona.EN_DISCIPULADO]: "En Discipulado",
  [EstadoPersona.MIEMBRO_BAUTIZADO]: "Miembro Bautizado",
  [EstadoPersona.LIDER_ACTIVO]: "Líder Activo",
  [EstadoPersona.INACTIVO]: "Inactivo"
};

export function esEstadoActivo(estado: EstadoPersona): boolean {
  return estado !== EstadoPersona.INACTIVO;
}
