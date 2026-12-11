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
 * Validación orientativa en UI de RN-03 para feedback inmediato en español natural.
 * La validación autoritativa siempre se ejecuta en @sami/domain / apps/api.
 */
export function evaluarElegibilidadRN03(
  persona: PersonaListaItemDto,
  ministerio: MinisterioWebItemDto,
  rol: RolEnMinisterioDto,
  esAdmin: boolean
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

  if (persona.estado === "VISITANTE_NUEVO" || persona.estado === "INACTIVO") {
    return {
      tipo: "BLOQUEADO",
      mensaje:
        "No se puede asignar: la persona debe avanzar al menos a Asistente Recurrente o Miembro Bautizado según su rol."
    };
  }

  const esMiembroOLider =
    persona.estado === "MIEMBRO_BAUTIZADO" ||
    persona.estado === "LIDER_ACTIVO";

  if (esMiembroOLider) {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  // ASISTENTE_RECURRENTE o EN_DISCIPULADO
  if (ministerio.esSensible) {
    return {
      tipo: "BLOQUEADO",
      mensaje: `"${ministerio.nombre}" es un Ministerio Sensible y exige que cada integrante sea Miembro Bautizado o Líder Activo, sin excepciones (RN-03).`
    };
  }

  if (rol === "TITULAR_LIDER") {
    return {
      tipo: "BLOQUEADO",
      mensaje:
        "Para la zona Titular / Líder es obligatorio que la persona sea Miembro Bautizado o Líder Activo, sin excepciones (RN-03)."
    };
  }

  if (esAdmin) {
    return {
      tipo: "REQUIERE_EXCEPCION_ADMIN",
      mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Como Pastor/Administrador podés autorizar su ingreso a "${ministerio.nombre}" escribiendo una justificación.`
    };
  }

  return {
    tipo: "BLOQUEADO",
    mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Sumar personas a un Área de Apoyo sin membresía requiere aprobación de excepción por un Pastor o Administrador (RN-03).`
  };
}
