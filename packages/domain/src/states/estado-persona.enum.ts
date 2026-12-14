export const EstadoPersona = {
  VISITANTE_NUEVO: "VISITANTE_NUEVO",
  ASISTENTE_RECURRENTE: "ASISTENTE_RECURRENTE",
  EN_DISCIPULADO: "EN_DISCIPULADO",
  MIEMBRO_BAUTIZADO: "MIEMBRO_BAUTIZADO",
  INACTIVO: "INACTIVO",
  TRASLADADO: "TRASLADADO",
  FALLECIDO: "FALLECIDO"
} as const;

export type EstadoPersona = (typeof EstadoPersona)[keyof typeof EstadoPersona];

export const ESTADOS_ACTIVOS: readonly EstadoPersona[] = [
  EstadoPersona.VISITANTE_NUEVO,
  EstadoPersona.ASISTENTE_RECURRENTE,
  EstadoPersona.EN_DISCIPULADO,
  EstadoPersona.MIEMBRO_BAUTIZADO
];

export const ESTADOS_SALIDA: readonly EstadoPersona[] = [
  EstadoPersona.INACTIVO,
  EstadoPersona.TRASLADADO,
  EstadoPersona.FALLECIDO
];

export const NOMBRES_ESTADO_PERSONA: Record<EstadoPersona, string> = {
  [EstadoPersona.VISITANTE_NUEVO]: "Visitante Nuevo",
  [EstadoPersona.ASISTENTE_RECURRENTE]: "Asistente Recurrente",
  [EstadoPersona.EN_DISCIPULADO]: "En Discipulado",
  [EstadoPersona.MIEMBRO_BAUTIZADO]: "Miembro Bautizado",
  [EstadoPersona.INACTIVO]: "Inactivo",
  [EstadoPersona.TRASLADADO]: "Trasladado",
  [EstadoPersona.FALLECIDO]: "Fallecido"
};

export function esEstadoActivo(estado: EstadoPersona): boolean {
  return ESTADOS_ACTIVOS.includes(estado);
}

export function esEstadoSalida(estado: EstadoPersona): boolean {
  return ESTADOS_SALIDA.includes(estado);
}

export function esEstadoTerminal(estado: EstadoPersona): boolean {
  return estado === EstadoPersona.FALLECIDO;
}
