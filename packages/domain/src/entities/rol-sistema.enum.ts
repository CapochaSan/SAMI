export const RolSistema = {
  ADMIN_PASTOR: "ADMIN_PASTOR",
  ADMIN_SISTEMA: "ADMIN_SISTEMA",
  PASTOR_ANCIANO: "PASTOR_ANCIANO",
  LIDER_MINISTERIO: "LIDER_MINISTERIO",
  SERVIDOR: "SERVIDOR",
  MIEMBRO: "MIEMBRO"
} as const;

export type RolSistema = (typeof RolSistema)[keyof typeof RolSistema];

export const ROLES_CON_ACCESO_MVP: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.ADMIN_SISTEMA,
  RolSistema.PASTOR_ANCIANO,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];

export const NOMBRES_ROL_SISTEMA: Record<RolSistema, string> = {
  [RolSistema.ADMIN_PASTOR]: "Pastor / Administrador",
  [RolSistema.ADMIN_SISTEMA]: "Administrador de Sistema",
  [RolSistema.PASTOR_ANCIANO]: "Pastor / Anciano",
  [RolSistema.LIDER_MINISTERIO]: "Líder de Ministerio",
  [RolSistema.SERVIDOR]: "Servidor",
  [RolSistema.MIEMBRO]: "Miembro"
};

export function esRolAdminTecnico(rol: RolSistema): boolean {
  return rol === RolSistema.ADMIN_PASTOR || rol === RolSistema.ADMIN_SISTEMA;
}

export function esRolPastoralAutorizado(
  rol: RolSistema,
  esAncianoOPastor?: boolean
): boolean {
  if (rol === RolSistema.ADMIN_SISTEMA) {
    return Boolean(esAncianoOPastor);
  }
  return (
    rol === RolSistema.ADMIN_PASTOR ||
    rol === RolSistema.PASTOR_ANCIANO ||
    Boolean(esAncianoOPastor)
  );
}
