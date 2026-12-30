import type {
  AppSection,
  EstadoCampamentoDto,
  RolEquipoCampamentoDto,
  UsuarioPerfilDto
} from "@/types/campamentos";

export type ReportTabId =
  | "seguro"
  | "medico"
  | "cocina"
  | "financiero"
  | "habitaciones";

export function esAdminIglesia(user: UsuarioPerfilDto | null): boolean {
  if (!user) return false;
  return Boolean(user.accesoTotalCampamentos);
}

export function esSoloCampamento(user: UsuarioPerfilDto | null): boolean {
  return user?.estadoVinculacion === "SOLO_CAMPAMENTO";
}

export function shouldShowReturnToSami(
  user: Pick<UsuarioPerfilDto, "estadoVinculacion"> | null | undefined
): boolean {
  if (!user) return false;
  return user.estadoVinculacion !== "SOLO_CAMPAMENTO";
}

export function canEditCampamentoContent(
  estado: EstadoCampamentoDto | null | undefined
): boolean {
  return Boolean(estado) && estado !== "ARCHIVADO";
}

export function puedeCrearCampamento(user: UsuarioPerfilDto | null): boolean {
  return esAdminIglesia(user);
}

export function tieneRol(
  rol: RolEquipoCampamentoDto | null | undefined,
  permitidos: ReadonlyArray<RolEquipoCampamentoDto>,
  accesoTotal = false
): boolean {
  if (accesoTotal) return true;
  if (!rol) return false;
  return permitidos.includes(rol);
}

export const campPermisos = {
  gestionarCampamento: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO"], accesoTotal),

  gestionarEquipo: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO"], accesoTotal),

  editarEmergencia: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA", "MEDICO"], accesoTotal),

  inscribirPersonas: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA"], accesoTotal),

  importarLote: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO"], accesoTotal),

  editarIdentidad: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "PROFE"], accesoTotal),

  editarSalud: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "MEDICO", "COCINA", "PROFE"], accesoTotal),

  editarHabitacion: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "PIEZAS", "LOGISTICA"], accesoTotal),

  gestionarGrupos: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS"], accesoTotal),

  eliminarGrupo: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA"], accesoTotal),

  verGrupos: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      ["ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "PIEZAS", "SOLO_LECTURA"],
      accesoTotal
    ),

  verMapaPredio: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      [
        "ADMIN_CAMPAMENTO",
        "LOGISTICA",
        "PROFE",
        "PIEZAS",
        "MEDICO",
        "COCINA",
        "TESORERO",
        "SOLO_LECTURA"
      ],
      accesoTotal
    ),

  editarMapaPredio: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA"], accesoTotal),

  verTransporte: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      ["ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE", "SOLO_LECTURA"],
      accesoTotal
    ),

  gestionarTransporte: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA"], accesoTotal),

  paseListaTransporte: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA", "PROFE"], accesoTotal),

  editarCronograma: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA"], accesoTotal),

  configurarCronograma: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "PROFE"], accesoTotal),

  verFinanzas: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA"], accesoTotal),

  operarFinanzas: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(rol, ["ADMIN_CAMPAMENTO", "TESORERO"], accesoTotal),

  verSalud: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      ["ADMIN_CAMPAMENTO", "MEDICO", "COCINA", "PROFE", "SOLO_LECTURA"],
      accesoTotal
    ),

  verCampers: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      [
        "ADMIN_CAMPAMENTO",
        "TESORERO",
        "PROFE",
        "LOGISTICA",
        "MEDICO",
        "PIEZAS",
        "SOLO_LECTURA"
      ],
      accesoTotal
    ),

  verReportes: (rol?: RolEquipoCampamentoDto | null, accesoTotal = false) =>
    tieneRol(
      rol,
      [
        "ADMIN_CAMPAMENTO",
        "TESORERO",
        "MEDICO",
        "COCINA",
        "LOGISTICA",
        "PIEZAS",
        "PROFE",
        "SOLO_LECTURA"
      ],
      accesoTotal
    )
};

export function getVisibleReportTabs(params: {
  rol?: RolEquipoCampamentoDto | null;
  accesoTotal?: boolean;
}): ReportTabId[] {
  const { rol, accesoTotal = false } = params;
  const tabs: ReportTabId[] = [];
  if (tieneRol(rol, ["ADMIN_CAMPAMENTO", "LOGISTICA", "SOLO_LECTURA"], accesoTotal)) {
    tabs.push("seguro");
  }
  if (tieneRol(rol, ["ADMIN_CAMPAMENTO", "MEDICO", "SOLO_LECTURA"], accesoTotal)) {
    tabs.push("medico");
  }
  if (tieneRol(rol, ["ADMIN_CAMPAMENTO", "COCINA", "SOLO_LECTURA"], accesoTotal)) {
    tabs.push("cocina");
  }
  if (tieneRol(rol, ["ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA"], accesoTotal)) {
    tabs.push("financiero");
  }
  if (
    tieneRol(
      rol,
      ["ADMIN_CAMPAMENTO", "PIEZAS", "LOGISTICA", "PROFE", "SOLO_LECTURA"],
      accesoTotal
    )
  ) {
    tabs.push("habitaciones");
  }
  return tabs;
}

export function getVisibleNavigationSections(params: {
  rol?: RolEquipoCampamentoDto | null;
  accesoTotal?: boolean;
  hasCampamento: boolean;
}): AppSection[] {
  const { rol, accesoTotal = false, hasCampamento } = params;
  const sections: AppSection[] = ["dashboard"];

  if (hasCampamento) {
    if (campPermisos.verCampers(rol, accesoTotal)) sections.push("campers");
    if (campPermisos.verFinanzas(rol, accesoTotal)) sections.push("finance");
    if (campPermisos.verSalud(rol, accesoTotal)) sections.push("health");
    if (campPermisos.verGrupos(rol, accesoTotal)) sections.push("subgroups");
    if (campPermisos.verMapaPredio(rol, accesoTotal)) sections.push("mapa");
    if (campPermisos.verTransporte(rol, accesoTotal)) sections.push("transport");
    sections.push("schedule");
    if (getVisibleReportTabs({ rol, accesoTotal }).length > 0) {
      sections.push("reports");
    }
    if (campPermisos.gestionarEquipo(rol, accesoTotal)) sections.push("team");
    if (campPermisos.gestionarCampamento(rol, accesoTotal)) {
      sections.push("camp_settings");
    }
  }

  sections.push("settings");
  return sections;
}
