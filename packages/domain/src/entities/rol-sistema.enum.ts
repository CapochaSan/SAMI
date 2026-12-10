export const RolSistema = {
  ADMIN_PASTOR: "ADMIN_PASTOR",
  LIDER_MINISTERIO: "LIDER_MINISTERIO",
  SERVIDOR: "SERVIDOR",
  MIEMBRO: "MIEMBRO"
} as const;

export type RolSistema = (typeof RolSistema)[keyof typeof RolSistema];

export const ROLES_CON_ACCESO_MVP: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];

export const NOMBRES_ROL_SISTEMA: Record<RolSistema, string> = {
  [RolSistema.ADMIN_PASTOR]: "Pastor / Administrador",
  [RolSistema.LIDER_MINISTERIO]: "Líder de Ministerio",
  [RolSistema.SERVIDOR]: "Servidor",
  [RolSistema.MIEMBRO]: "Miembro"
};
