export type EstadoHorarioPortal =
  | "ACTIVA"
  | "EN_RECESO"
  | "REPROGRAMADA"
  | "CANCELADA";

export interface CronogramaPortalEvaluacionInput {
  id: string;
  ministerioId?: string | null;
  fechaProximaYmd: string;
}

export interface RecesoPortalEvaluacionInput {
  ministerioId?: string | null;
  celulaId?: string | null;
  titulo: string;
  fechaInicioYmd: string;
  fechaFinYmd: string;
}

export interface ExcepcionHorarioPortalInput {
  estado: "PROGRAMADA" | "REPROGRAMADA" | "CANCELADA" | "FINALIZADA";
  fechaInicioTexto?: string | null;
  horaTexto?: string | null;
  motivoCambio?: string | null;
}

export interface ResultadoEstadoHorarioPortal {
  estado: EstadoHorarioPortal;
  avisoEstado: string | null;
}

const MESES_CORTOS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic"
];

function formatearFechaCortaYmd(ymd: string): string {
  const parts = ymd.split("-");
  if (parts.length !== 3) return ymd;
  const mesIdx = Number(parts[1]) - 1;
  const dia = Number(parts[2]);
  const mesLabel = MESES_CORTOS[mesIdx] ?? parts[1];
  return `${dia} ${mesLabel}`;
}

/**
 * Determina el estado público de una rutina fija mostrada en /portal/info,
 * priorizando recesos globales/ministeriales sobre excepciones puntuales.
 */
export function evaluarEstadoHorarioPortal(
  cronograma: CronogramaPortalEvaluacionInput,
  recesosActivos: readonly RecesoPortalEvaluacionInput[],
  proximaExcepcion?: ExcepcionHorarioPortalInput | null
): ResultadoEstadoHorarioPortal {
  const fechaRef = cronograma.fechaProximaYmd.trim();
  const minId = cronograma.ministerioId ?? null;

  const recesoAplicable = recesosActivos.find((r) => {
    if (r.celulaId) return false;
    const aplicaAmbito = !r.ministerioId || (minId !== null && r.ministerioId === minId);
    if (!aplicaAmbito) return false;
    return r.fechaInicioYmd <= fechaRef && fechaRef <= r.fechaFinYmd;
  });

  if (recesoAplicable) {
    const finTexto = formatearFechaCortaYmd(recesoAplicable.fechaFinYmd);
    const motivo = recesoAplicable.titulo?.trim();
    return {
      estado: "EN_RECESO",
      avisoEstado: motivo
        ? `En receso hasta el ${finTexto} (${motivo})`
        : `En receso hasta el ${finTexto}`
    };
  }

  if (proximaExcepcion?.estado === "CANCELADA") {
    const fechaTxt = proximaExcepcion.fechaInicioTexto?.trim();
    const motivo = proximaExcepcion.motivoCambio?.trim();
    const base = fechaTxt
      ? `Próxima fecha cancelada (${fechaTxt})`
      : "Próxima fecha cancelada";
    return {
      estado: "CANCELADA",
      avisoEstado: motivo ? `${base} · ${motivo}` : base
    };
  }

  if (proximaExcepcion?.estado === "REPROGRAMADA") {
    const detalleFecha = [
      proximaExcepcion.fechaInicioTexto?.trim(),
      proximaExcepcion.horaTexto?.trim()
    ]
      .filter(Boolean)
      .join(" ");
    return {
      estado: "REPROGRAMADA",
      avisoEstado: detalleFecha
        ? `Esta semana reprogramada: ${detalleFecha}`
        : "Próxima fecha reprogramada"
    };
  }

  return {
    estado: "ACTIVA",
    avisoEstado: null
  };
}
