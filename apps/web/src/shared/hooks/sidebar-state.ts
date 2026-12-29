export const SIDEBAR_COLLAPSED_STORAGE_KEY = "sami:sidebar:collapsed";
export const SIDEBAR_GROUPS_STORAGE_KEY = "sami:sidebar:groups";

export type SidebarGroupId = "principal" | "comunidad" | "recursos" | "sistema";

export interface SidebarGroupMeta {
  id: SidebarGroupId;
  label: string;
  hrefs: readonly string[];
}

export const SIDEBAR_GROUPS_META: readonly SidebarGroupMeta[] = [
  {
    id: "principal",
    label: "Principal",
    hrefs: ["/dashboard", "/agenda"]
  },
  {
    id: "comunidad",
    label: "Comunidad",
    hrefs: [
      "/personas",
      "/familias",
      "/ministerios",
      "/celulas",
      "/consejeria"
    ]
  },
  {
    id: "recursos",
    label: "Recursos",
    hrefs: ["/biblioteca", "/reportes"]
  },
  {
    id: "sistema",
    label: "Sistema",
    hrefs: ["/usuarios", "/admin/auditoria", "/configuracion", "/ayuda"]
  }
];

export const DEFAULT_SIDEBAR_GROUPS: Record<SidebarGroupId, boolean> = {
  principal: true,
  comunidad: true,
  recursos: true,
  sistema: true
};

export function resolveSidebarGroupForHref(
  href: string | null | undefined
): SidebarGroupId | null {
  if (!href) return null;
  for (const group of SIDEBAR_GROUPS_META) {
    if (
      group.hrefs.some(
        (candidate) => href === candidate || href.startsWith(`${candidate}/`)
      )
    ) {
      return group.id;
    }
  }
  return null;
}

export function resolveInitialCollapsed(params: {
  storedValue: string | null;
  viewportWidth: number;
}): boolean {
  const { storedValue, viewportWidth } = params;
  if (storedValue === "true") return true;
  if (storedValue === "false") return false;
  return viewportWidth >= 1024 && viewportWidth <= 1366;
}

export function parseStoredSidebarGroups(
  raw: string | null
): Record<SidebarGroupId, boolean> {
  if (!raw) return { ...DEFAULT_SIDEBAR_GROUPS };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_SIDEBAR_GROUPS };
    }
    const record = parsed as Record<string, unknown>;
    return {
      principal:
        typeof record.principal === "boolean"
          ? record.principal
          : DEFAULT_SIDEBAR_GROUPS.principal,
      comunidad:
        typeof record.comunidad === "boolean"
          ? record.comunidad
          : DEFAULT_SIDEBAR_GROUPS.comunidad,
      recursos:
        typeof record.recursos === "boolean"
          ? record.recursos
          : DEFAULT_SIDEBAR_GROUPS.recursos,
      sistema:
        typeof record.sistema === "boolean"
          ? record.sistema
          : DEFAULT_SIDEBAR_GROUPS.sistema
    };
  } catch {
    return { ...DEFAULT_SIDEBAR_GROUPS };
  }
}

export function ensureActiveGroupExpanded(
  groups: Record<SidebarGroupId, boolean>,
  activeHref: string | null | undefined
): Record<SidebarGroupId, boolean> {
  const groupId = resolveSidebarGroupForHref(activeHref);
  if (!groupId || groups[groupId]) {
    return groups;
  }
  return {
    ...groups,
    [groupId]: true
  };
}
