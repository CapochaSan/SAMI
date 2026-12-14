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

/**
 * Indicador derivado "En Servicio" (no persistido): al menos una asignación activa como
 * Siervo/Encargado en un Ministerio o Encargado en una Célula. Los Asistentes quedan excluidos.
 */
export function calcularEstaSirviendo(
  asignacionesMinisterio: readonly AsignacionServicioMinisterioView[],
  celulas: readonly AsignacionServicioCelulaView[]
): boolean {
  return (
    asignacionesMinisterio.some(
      (a) => a.activa !== false && esRolMinisterioDeServicio(a.rolEnMinisterio)
    ) ||
    celulas.some(
      (c) => c.activa !== false && esRolCelulaDeServicio(c.rolEnCelula)
    )
  );
}
