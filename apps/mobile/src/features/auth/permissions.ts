import { RolSistema } from "../../shared/contracts";

export type AppTabKey =
  | "recepcion"
  | "bandeja"
  | "agenda"
  | "tareas"
  | "celulas"
  | "clases"
  | "familias"
  | "consejeria"
  | "perfil";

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

const TAB_CELULAS: AppTabItem = {
  key: "celulas",
  label: "Células",
  icon: "⌂"
};

const TAB_AGENDA: AppTabItem = {
  key: "agenda",
  label: "Agenda",
  icon: "📅"
};

const TAB_TAREAS: AppTabItem = {
  key: "tareas",
  label: "Tareas",
  icon: "☑"
};

const TAB_CLASES: AppTabItem = {
  key: "clases",
  label: "Clases",
  icon: "📖"
};

const TAB_FAMILIAS: AppTabItem = {
  key: "familias",
  label: "Familias",
  icon: "🏠"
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
  incluirCelulasYClases?: boolean;
}

/**
 * Control de visibilidad de pestañas según RolSistema y RN-06:
 * - SERVIDOR: Recepción, Clases (si está habilitado en AppShell) y Perfil.
 * - LIDER_MINISTERIO, PASTOR_ANCIANO y ADMIN_PASTOR: Recepción, Bandeja, Células,
 *   Clases, Consejería (condicional RN-06) y Perfil.
 */
export function obtenerPestanasPorRol(
  rol: RolSistema,
  opciones?: OpcionesPestanasRol
): AppTabItem[] {
  const conCelulasYClases = Boolean(opciones?.incluirCelulasYClases);

  if (
    rol === RolSistema.ADMIN_PASTOR ||
    rol === RolSistema.PASTOR_ANCIANO ||
    rol === RolSistema.LIDER_MINISTERIO
  ) {
    const mostrarConsejeria = Boolean(
      opciones?.esAncianoOPastor || opciones?.tieneNotasCompartidas
    );
    const tabs: AppTabItem[] = [TAB_RECEPCION, TAB_BANDEJA];
    if (conCelulasYClases) {
      tabs.push(TAB_AGENDA, TAB_TAREAS, TAB_CELULAS, TAB_CLASES, TAB_FAMILIAS);
    }
    if (mostrarConsejeria) {
      tabs.push(TAB_CONSEJERIA);
    }
    tabs.push(TAB_PERFIL);
    return tabs;
  }

  return conCelulasYClases
    ? [TAB_RECEPCION, TAB_AGENDA, TAB_TAREAS, TAB_CLASES, TAB_PERFIL]
    : [TAB_RECEPCION, TAB_PERFIL];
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

