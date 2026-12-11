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
export async function resolverAlcanceReporte(
  repos: TransactionalRepositories,
  actorUsuarioId: string
): Promise<ContextoAlcanceReporte> {
  const actor = await repos.usuarioRepository.buscarPorId(actorUsuarioId);
  if (!actor || !actor.activo) {
    throw new PermisoDenegadoError(
      "Tu usuario no está habilitado para consultar reportes."
    );
  }

  if (
    actor.rol !== RolSistema.ADMIN_PASTOR &&
    actor.rol !== RolSistema.LIDER_MINISTERIO
  ) {
    throw new PermisoDenegadoError(
      "Tu rol no tiene permisos para acceder al módulo de reportes y exportaciones."
    );
  }

  const [todasPersonas, todosMinisterios] = await Promise.all([
    repos.personaRepository.listarTodas(),
    repos.ministerioRepository.listarActivos()
  ]);

  if (actor.rol === RolSistema.ADMIN_PASTOR) {
    return {
      actor,
      alcance: "CONGREGACION_COMPLETA",
      personas: todasPersonas,
      ministerios: todosMinisterios
    };
  }

  // LIDER_MINISTERIO: alcance limitado a sus ministerios asignados
  const ministeriosAsignados = actor.personaId
    ? todosMinisterios.filter(
        (m) =>
          m.titularId === actor.personaId ||
          m.integrantes.some(
            (i) => i.activa && i.personaId === actor.personaId
          )
      )
    : todosMinisterios.filter((m) => !m.esSensible);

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
