import { RolSistema } from "@sami/contracts";

/**
 * Roles internos operativos de SAMI. Excluye explícitamente a RolSistema.MIEMBRO,
 * que únicamente tiene acceso al Portal de Miembros (/api/v1/portal/*), lectura
 * pública de Biblioteca/Cancionero, Plan de Lectura personal y sus propios turnos.
 */
export const ROLES_INTERNOS_SAMI: RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.ADMIN_SISTEMA,
  RolSistema.PASTOR_ANCIANO,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];
