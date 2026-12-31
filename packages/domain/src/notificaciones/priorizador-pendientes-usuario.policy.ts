export type TipoPendienteUsuario =
  | "TURNO_PENDIENTE"
  | "ASISTENCIA_CELULA_PENDIENTE"
  | "PROXIMO_TURNO_CONFIRMADO"
  | "REUNION_PROXIMA";

export interface PendienteUsuarioPriorizable {
  id: string;
  tipo: TipoPendienteUsuario;
  fechaIso: string | null;
}

const PRIORIDAD_TIPO: Record<TipoPendienteUsuario, number> = {
  TURNO_PENDIENTE: 0,
  ASISTENCIA_CELULA_PENDIENTE: 1,
  PROXIMO_TURNO_CONFIRMADO: 2,
  REUNION_PROXIMA: 3
};

function timestampOInfinito(fechaIso: string | null): number {
  if (!fechaIso) return Number.POSITIVE_INFINITY;
  const ms = Date.parse(fechaIso);
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

export class PriorizadorPendientesUsuarioPolicy {
  public static ordenar<T extends PendienteUsuarioPriorizable>(
    items: readonly T[]
  ): T[] {
    return [...items].sort((a, b) => {
      const pDiff = PRIORIDAD_TIPO[a.tipo] - PRIORIDAD_TIPO[b.tipo];
      if (pDiff !== 0) return pDiff;

      const tA = timestampOInfinito(a.fechaIso);
      const tB = timestampOInfinito(b.fechaIso);
      if (tA !== tB) return tA - tB;

      return a.id.localeCompare(b.id);
    });
  }
}
