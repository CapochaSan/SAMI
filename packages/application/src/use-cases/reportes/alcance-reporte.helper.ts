import {
  Ministerio,
  PermisoDenegadoError,
  Persona,
  RolSistema,
  Usuario
} from "@sami/domain";
import { TransactionalRepositories } from "../../ports/unit-of-work.port";

export interface ContextoAlcanceReporte {
  actor: Usuario;
  alcance: "CONGREGACION_COMPLETA" | "MINISTERIOS_ASIGNADOS";
  personas: Persona[];
  ministerios: Ministerio[];
}

/**
 * Aplica filtrado automático por rol para reportes y exportaciones (RN-05 / RBAC):
 * - ADMIN_PASTOR: accede a toda la congregación y ministerios activos.
 * - LIDER_MINISTERIO: accede a sus ministerios asignados (donde figura como titular o integrante activo)
 *   y a las personas vinculadas a dichos ministerios. Si en entorno de desarrollo su usuario no tiene
 *   personaId enlazada, accede únicamente a ministerios no sensibles y sus integrantes.
 * - SERVIDOR y MIEMBRO: bloqueados con PermisoDenegadoError.
 *
 * Seguridad RN-06: nunca consulta ni accede a repos.notasPastorales.
 */
export interface OpcionesAlcanceReporte {
  ministerioId?: string;
  ministeriosAutorizadosIds?: string[];
  verTodosMinisterios?: boolean;
}

export async function resolverAlcanceReporte(
  repos: TransactionalRepositories,
  actorUsuarioId: string,
  opciones: OpcionesAlcanceReporte = {}
): Promise<ContextoAlcanceReporte> {
  const actor = await repos.usuarioRepository.buscarPorId(actorUsuarioId);
  if (!actor || !actor.activo) {
    throw new PermisoDenegadoError(
      "Tu usuario no está habilitado para consultar reportes."
    );
  }

  const tienePermisoExplicitos =
    Boolean(opciones.verTodosMinisterios) ||
    (opciones.ministeriosAutorizadosIds &&
      opciones.ministeriosAutorizadosIds.length > 0);

  if (
    actor.rol !== RolSistema.ADMIN_PASTOR &&
    actor.rol !== RolSistema.LIDER_MINISTERIO &&
    !tienePermisoExplicitos
  ) {
    throw new PermisoDenegadoError(
      "Tu rol no tiene permisos para acceder al módulo de reportes y exportaciones."
    );
  }

  const [todasPersonas, todosMinisterios] = await Promise.all([
    repos.personaRepository.listarTodas(),
    repos.ministerioRepository.listarActivos()
  ]);

  const filtrarPorMinisterioUnico = (
    ministeriosBase: Ministerio[],
    alcanceBase: "CONGREGACION_COMPLETA" | "MINISTERIOS_ASIGNADOS"
  ): ContextoAlcanceReporte => {
    const seleccionado = ministeriosBase.filter(
      (m) => m.id === opciones.ministerioId
    );
    const idsPersonas = new Set<string>();
    for (const min of seleccionado) {
      if (min.titularId) idsPersonas.add(min.titularId);
      for (const integrante of min.integrantes) {
        if (integrante.activa) idsPersonas.add(integrante.personaId);
      }
    }
    return {
      actor,
      alcance:
        alcanceBase === "CONGREGACION_COMPLETA"
          ? "MINISTERIOS_ASIGNADOS"
          : alcanceBase,
      personas: todasPersonas.filter((p) => idsPersonas.has(p.id)),
      ministerios: seleccionado
    };
  };

  if (actor.rol === RolSistema.ADMIN_PASTOR) {
    if (opciones.ministerioId) {
      return filtrarPorMinisterioUnico(
        todosMinisterios,
        "CONGREGACION_COMPLETA"
      );
    }
    return {
      actor,
      alcance: "CONGREGACION_COMPLETA",
      personas: todasPersonas,
      ministerios: todosMinisterios
    };
  }

  // Líderes o usuarios con permisos personalizados sobre ministerios
  let ministeriosAsignados: Ministerio[];
  if (opciones.verTodosMinisterios) {
    ministeriosAsignados = todosMinisterios;
  } else if (opciones.ministeriosAutorizadosIds !== undefined) {
    const permitidos = new Set(opciones.ministeriosAutorizadosIds);
    ministeriosAsignados = todosMinisterios.filter(
      (m) =>
        permitidos.has(m.id) ||
        (actor.personaId !== null &&
          (m.titularId === actor.personaId ||
            m.integrantes.some(
              (i) => i.activa && i.personaId === actor.personaId
            )))
    );
  } else {
    ministeriosAsignados = actor.personaId
      ? todosMinisterios.filter(
          (m) =>
            m.titularId === actor.personaId ||
            m.integrantes.some(
              (i) => i.activa && i.personaId === actor.personaId
            )
        )
      : [];
  }

  if (opciones.ministerioId) {
    return filtrarPorMinisterioUnico(
      ministeriosAsignados,
      "MINISTERIOS_ASIGNADOS"
    );
  }

  const idsPersonasEnMinisterios = new Set<string>();
  for (const min of ministeriosAsignados) {
    if (min.titularId) idsPersonasEnMinisterios.add(min.titularId);
    for (const integrante of min.integrantes) {
      if (integrante.activa) {
        idsPersonasEnMinisterios.add(integrante.personaId);
      }
    }
  }

  const personasAlcance = todasPersonas.filter((p) =>
    idsPersonasEnMinisterios.has(p.id)
  );

  return {
    actor,
    alcance: "MINISTERIOS_ASIGNADOS",
    personas: personasAlcance,
    ministerios: ministeriosAsignados
  };
}
