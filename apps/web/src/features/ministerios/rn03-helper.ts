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
 * Validación orientativa en UI de RN-03 para los 3 niveles de rol en Ministerios.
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

  if (persona.estado === "INACTIVO") {
    return {
      tipo: "BLOQUEADO",
      mensaje: `${persona.nombreCompleto} figura en estado Inactivo. Reactivalo pastoralmente antes de asignarlo a un ministerio.`
    };
  }

  // Nivel 3: ASISTENTE_MINISTERIO no requiere bautismo (admite cualquier estado activo)
  if (rol === "ASISTENTE_MINISTERIO") {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  // Nivel 1 y 2 bloquean VISITANTE_NUEVO
  if (persona.estado === "VISITANTE_NUEVO") {
    return {
      tipo: "BLOQUEADO",
      mensaje:
        "Para ser Titular/Líder o Servidor/Colaborador la persona debe avanzar al menos a Asistente Recurrente o Miembro Bautizado. Podés sumarla como Asistente del Ministerio."
    };
  }

  const esMiembroOLider =
    persona.estado === "MIEMBRO_BAUTIZADO" ||
    persona.estado === "LIDER_ACTIVO";

  if (esMiembroOLider) {
    return { tipo: "PERMITIDO", mensaje: null };
  }

  // ASISTENTE_RECURRENTE o EN_DISCIPULADO
  if (rol === "TITULAR_LIDER") {
    return {
      tipo: "BLOQUEADO",
      mensaje:
        "Para la zona Titular / Líder es obligatorio que la persona sea Miembro Bautizado o Líder Activo, sin excepciones (RN-03)."
    };
  }

  if (ministerio.esSensible) {
    return {
      tipo: "BLOQUEADO",
      mensaje: `"${ministerio.nombre}" es un Ministerio Sensible y exige que los Servidores / Colaboradores sean Miembro Bautizado o Líder Activo, sin excepciones (RN-03).`
    };
  }

  if (esAdmin) {
    return {
      tipo: "REQUIERE_EXCEPCION_ADMIN",
      mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Como Pastor/Administrador podés autorizar su ingreso como Servidor / Colaborador en "${ministerio.nombre}" escribiendo una justificación.`
    };
  }

  return {
    tipo: "BLOQUEADO",
    mensaje: `${persona.nombreCompleto} aún no es Miembro Bautizado. Sumar Servidores / Colaboradores sin membresía requiere aprobación de excepción por un Pastor o Administrador (RN-03), o bien asignarlo como Asistente del Ministerio.`
  };
}
