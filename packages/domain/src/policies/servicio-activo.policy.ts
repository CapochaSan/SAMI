import {
  RolEnMinisterio,
  normalizarRolEnMinisterio
} from "../entities/ministerio.entity";

export interface AsignacionServicioMinisterioView {
  rolEnMinisterio: string;
  activa?: boolean;
}

export interface AsignacionServicioCelulaView {
  rolEnCelula: string;
  activa?: boolean;
}

export interface AsignacionServicioSubgrupoView {
  rol: string;
  activo?: boolean;
}

/** Siervo o Encargado en un Ministerio (el Asistente NO es servicio). */
export function esRolMinisterioDeServicio(rol: string): boolean {
  const normalizado = normalizarRolEnMinisterio(rol);
  return (
    normalizado === RolEnMinisterio.TITULAR_LIDER ||
    normalizado === RolEnMinisterio.SERVIDOR_COLABORADOR
  );
}

/** Solo el Encargado de una Célula presta servicio; el Asistente no. */
export function esRolCelulaDeServicio(rol: string): boolean {
  return rol === "ENCARGADO";
}

/** Encargado de Clase o Maestro en un Subgrupo/Escuela Bíblica presta servicio; Alumno no. */
export function esRolSubgrupoDeServicio(rol: string): boolean {
  return rol === "ENCARGADO_CLASE" || rol === "MAESTRO";
}

/**
 * Indicador derivado "En Servicio" (no persistido): al menos una asignación activa como
 * Siervo/Encargado en un Ministerio, Encargado en una Célula o Encargado/Maestro en Subgrupo.
 * Los Asistentes y Alumnos quedan excluidos.
 */
export function calcularEstaSirviendo(
  asignacionesMinisterio: readonly AsignacionServicioMinisterioView[],
  celulas: readonly AsignacionServicioCelulaView[],
  subgrupos: readonly AsignacionServicioSubgrupoView[] = []
): boolean {
  return (
    asignacionesMinisterio.some(
      (a) => a.activa !== false && esRolMinisterioDeServicio(a.rolEnMinisterio)
    ) ||
    celulas.some(
      (c) => c.activa !== false && esRolCelulaDeServicio(c.rolEnCelula)
    ) ||
    subgrupos.some(
      (s) => s.activo !== false && esRolSubgrupoDeServicio(s.rol)
    )
  );
}
