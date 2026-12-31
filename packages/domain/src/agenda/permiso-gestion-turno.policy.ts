import type { EstadoTurnoDominio } from "./detector-conflicto-turno.strategy";

export interface ValidacionCupoTareaInput {
  cupoMaximo: number | null;
  asignacionesEnTarea: readonly { estado: EstadoTurnoDominio }[];
}

export interface ResultadoValidacionCupoTarea {
  permitido: boolean;
  ocupadosActivos: number;
  cupoMaximo: number | null;
  motivo: string | null;
}

/**
 * Regla pura de validación de cupo para una tarea repetitiva de turno.
 * Los turnos con estado `RECHAZADO` no ocupan cupo, permitiendo asignar un reemplazo de inmediato.
 */
export function validarCupoTareaTurno(
  params: ValidacionCupoTareaInput
): ResultadoValidacionCupoTarea {
  const ocupadosActivos = params.asignacionesEnTarea.filter(
    (a) => a.estado !== "RECHAZADO"
  ).length;

  if (params.cupoMaximo === null) {
    return {
      permitido: true,
      ocupadosActivos,
      cupoMaximo: null,
      motivo: null
    };
  }

  const permitido = ocupadosActivos < params.cupoMaximo;
  return {
    permitido,
    ocupadosActivos,
    cupoMaximo: params.cupoMaximo,
    motivo: permitido
      ? null
      : `Esta tarea ya alcanzó su cupo máximo (${params.cupoMaximo}).`
  };
}

export interface ContextoGestionTurnosGrupo {
  esAdminPastoral: boolean;
  actorEliminado?: boolean;
  actorEnDisciplina?: boolean;
  grupoMinisterioId: string | null;
  ministeriosGestionIds: readonly string[];
  ministeriosDelegadosTurnosIds: readonly string[];
}

export interface ContextoEdicionPlantillaTareas {
  esAdminPastoral: boolean;
  actorEliminado?: boolean;
  actorEnDisciplina?: boolean;
  grupoMinisterioId: string | null;
  ministeriosGestionIds: readonly string[];
}

export interface ContextoDelegacionTurnos {
  esAdminPastoral: boolean;
  ministerioId: string;
  ministeriosGestionIds: readonly string[];
}

/**
 * Política pura de autorización para turnos por grupo de tareas, edición de plantillas
 * y delegación puntual hacia siervos (`puedeGestionarTurnos`).
 */
export class PermisoGestionTurnoPolicy {
  public static puedeGestionarTurnosGrupo(
    ctx: ContextoGestionTurnosGrupo
  ): boolean {
    if (ctx.esAdminPastoral) return true;
    if (ctx.actorEliminado || ctx.actorEnDisciplina) return false;
    if (!ctx.grupoMinisterioId) return false;
    return (
      ctx.ministeriosGestionIds.includes(ctx.grupoMinisterioId) ||
      ctx.ministeriosDelegadosTurnosIds.includes(ctx.grupoMinisterioId)
    );
  }

  public static puedeEditarPlantillaTareas(
    ctx: ContextoEdicionPlantillaTareas
  ): boolean {
    if (ctx.esAdminPastoral) return true;
    if (ctx.actorEliminado || ctx.actorEnDisciplina) return false;
    if (!ctx.grupoMinisterioId) return false;
    return ctx.ministeriosGestionIds.includes(ctx.grupoMinisterioId);
  }

  public static puedeAdministrarGruposYSuscripciones(ctx: {
    esAdminPastor: boolean;
  }): boolean {
    return ctx.esAdminPastor;
  }

  public static puedeDelegarGestionTurnos(
    ctx: ContextoDelegacionTurnos
  ): boolean {
    return (
      ctx.esAdminPastoral ||
      ctx.ministeriosGestionIds.includes(ctx.ministerioId)
    );
  }
}
