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
 * Validación orientativa en UI para los 3 niveles de rol en Ministerios.
 * Todos los ministerios requieren que Titulares/Líderes y Servidores/Colaboradores
 * sean Miembro Bautizado o Líder Activo. Asistentes no requieren bautismo.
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

  if (persona.estado === "INACTIVO") {
    return {
      tipo: "BLOQUEADO",
      mensaje: `${persona.nombreCompleto} figura en estado Inactivo. Reactivalo antes de asignarlo a un ministerio.`
    };
  }

  // Asistente del Ministerio no requiere bautismo (admite cualquier persona activa)
  if (rol === "ASISTENTE_MINISTERIO") {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  const esMiembroOLider =
    persona.estado === "MIEMBRO_BAUTIZADO" ||
    persona.estado === "LIDER_ACTIVO";

  if (esMiembroOLider) {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  return {
    tipo: "BLOQUEADO",
    mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Todos los ministerios requieren que Líderes y Colaboradores estén bautizados. Podés sumarlo como Asistente del Ministerio.`
  };
}
