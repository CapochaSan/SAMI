import { RolSistema } from "../../shared/contracts";

export type AppTabKey = "recepcion" | "bandeja" | "perfil";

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

const TAB_PERFIL: AppTabItem = {
  key: "perfil",
  label: "Perfil",
  icon: "●"
};

/**
 * Control de visibilidad de pestañas según RolSistema:
 * - SERVIDOR: solo Recepción y Perfil.
 * - LIDER_MINISTERIO y ADMIN_PASTOR: Recepción, Bandeja y Perfil.
 */
export function obtenerPestanasPorRol(rol: RolSistema): AppTabItem[] {
  if (rol === RolSistema.ADMIN_PASTOR || rol === RolSistema.LIDER_MINISTERIO) {
    return [TAB_RECEPCION, TAB_BANDEJA, TAB_PERFIL];
  }

  return [TAB_RECEPCION, TAB_PERFIL];
}

export function etiquetaLegibleRol(rol: RolSistema): string {
  switch (rol) {
    case RolSistema.ADMIN_PASTOR:
      return "Pastor / Administrador";
    case RolSistema.LIDER_MINISTERIO:
      return "Líder de Ministerio";
    case RolSistema.SERVIDOR:
      return "Servidor de Recepción";
    case RolSistema.MIEMBRO:
      return "Miembro";
  }
}
