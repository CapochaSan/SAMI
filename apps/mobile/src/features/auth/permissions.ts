import { RolSistema } from "../../shared/contracts";

export type AppTabKey = "recepcion" | "bandeja" | "consejeria" | "perfil";

export interface AppTabItem {
  key: AppTabKey;
  label: string;
  icon: string;
}

const TAB_RECEPCION: AppTabItem = {
  key: "recepcion",
  label: "Recepción",
  icon: "✚"
};

const TAB_BANDEJA: AppTabItem = {
  key: "bandeja",
  label: "Bandeja",
  icon: "☎"
};

const TAB_CONSEJERIA: AppTabItem = {
  key: "consejeria",
  label: "Consejería",
  icon: "🔒"
};

const TAB_PERFIL: AppTabItem = {
  key: "perfil",
  label: "Perfil",
  icon: "●"
};

export interface OpcionesPestanasRol {
  esAncianoOPastor?: boolean;
  tieneNotasCompartidas?: boolean;
}

/**
 * Control de visibilidad de pestañas según RolSistema y RN-06:
 * - SERVIDOR: solo Recepción y Perfil.
 * - LIDER_MINISTERIO y ADMIN_PASTOR: Recepción, Bandeja y Perfil (sumando Consejería
 *   solo si es anciano/pastor o posee notas/reglas compartidas activas).
 */
export function obtenerPestanasPorRol(
  rol: RolSistema,
  opciones?: OpcionesPestanasRol
): AppTabItem[] {
  if (rol === RolSistema.ADMIN_PASTOR || rol === RolSistema.LIDER_MINISTERIO) {
    const mostrarConsejeria = Boolean(
      opciones?.esAncianoOPastor || opciones?.tieneNotasCompartidas
    );
    return mostrarConsejeria
      ? [TAB_RECEPCION, TAB_BANDEJA, TAB_CONSEJERIA, TAB_PERFIL]
      : [TAB_RECEPCION, TAB_BANDEJA, TAB_PERFIL];
  }

  return [TAB_RECEPCION, TAB_PERFIL];
}

export function etiquetaLegibleRol(rol: RolSistema): string {
  switch (rol) {
    case RolSistema.ADMIN_PASTOR:
      return "Pastor / Administrador";
    case RolSistema.ADMIN_SISTEMA:
      return "Administrador del Sistema";
    case RolSistema.PASTOR_ANCIANO:
      return "Pastor / Anciano";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor de Recepción";
    case RolSistema.MIEMBRO:
      return "Miembro";
    default:
      return "Miembro";
  }
}

