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

export interface TareaPlantillaBaseInput {
  id: string;
  nombre: string;
  cupoMaximo: number | null;
  orden: number;
  activa: boolean;
}

export interface ConfigTareaRutinaInput {
  tareaPlantillaId: string;
  habilitada: boolean;
  cupoMaximoOverride: number | null;
}

export interface TareaEfectivaRutina {
  id: string;
  nombre: string;
  cupoMaximo: number | null;
  cupoMaximoBase: number | null;
  cupoModificado: boolean;
  orden: number;
}

/**
 * Resuelve de forma pura qué tareas de un grupo aplican a una rutina fija concreta
 * y cuál es su cupo efectivo (`cupoMaximoOverride ?? tarea.cupoMaximo`).
 * Almacenamiento esparcido: toda tarea activa sin entrada de configuración se hereda
 * como habilitada con su cupo base.
 */
export function resolverTareasEfectivasParaRutina(
  tareasPlantilla: readonly TareaPlantillaBaseInput[],
  configsRutina: readonly ConfigTareaRutinaInput[]
): TareaEfectivaRutina[] {
  const configMap = new Map<string, ConfigTareaRutinaInput>();
  for (const cfg of configsRutina) {
    configMap.set(cfg.tareaPlantillaId, cfg);
  }

  return [...tareasPlantilla]
    .filter((t) => t.activa)
    .sort((a, b) => a.orden - b.orden)
    .flatMap((t) => {
      const cfg = configMap.get(t.id);
      if (cfg && cfg.habilitada === false) {
        return [];
      }
      const hasOverride =
        cfg !== undefined && cfg.cupoMaximoOverride !== null;
      const cupoEfectivo = hasOverride ? cfg.cupoMaximoOverride : t.cupoMaximo;
      return [
        {
          id: t.id,
          nombre: t.nombre,
          cupoMaximo: cupoEfectivo,
          cupoMaximoBase: t.cupoMaximo,
          cupoModificado: hasOverride && cupoEfectivo !== t.cupoMaximo,
          orden: t.orden
        }
      ];
    });
}
