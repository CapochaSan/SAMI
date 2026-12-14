import {
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto
} from "../../shared/contracts";

export interface ResultadoEvaluacionRN03 {
  tipo: "PERMITIDO" | "REQUIERE_EXCEPCION_ADMIN" | "BLOQUEADO";
  mensaje: string | null;
}

/**
 * Validación orientativa en UI para el modelo unificado de Ministerios:
 * Todos los Siervos (incluidos los marcados como Encargados) requieren ser
 * Miembro Bautizado o Líder Activo. Los Asistentes del Ministerio no requieren bautismo.
 */
export function evaluarElegibilidadRN03(
  persona: PersonaListaItemDto,
  ministerio: MinisterioWebItemDto,
  rol: RolEnMinisterioDto,
  _esAdmin: boolean
): ResultadoEvaluacionRN03 {
  const yaEstaEnMinisterio = ministerio.integrantesActivos.some(
    (i) => i.personaId === persona.id
  );
  if (yaEstaEnMinisterio) {
    return {
      tipo: "BLOQUEADO",
      mensaje: `${persona.nombreCompleto} ya forma parte activa del ministerio "${ministerio.nombre}".`
    };
  }

  if (
    persona.estado === "INACTIVO" ||
    persona.estado === "TRASLADADO" ||
    persona.estado === "FALLECIDO"
  ) {
    return {
      tipo: "BLOQUEADO",
      mensaje: `${persona.nombreCompleto} no se encuentra en un estado activo. Reactivalo antes de asignarlo a un ministerio.`
    };
  }

  // Asistente del Ministerio no requiere bautismo (admite cualquier persona activa)
  if (rol === "ASISTENTE_MINISTERIO") {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  if (persona.estado === "MIEMBRO_BAUTIZADO") {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  return {
    tipo: "BLOQUEADO",
    mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Todos los ministerios requieren que sus Siervos estén bautizados. Podés sumarlo como Asistente del Ministerio.`
  };
}
