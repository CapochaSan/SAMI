"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_SIDEBAR_GROUPS,
  ensureActiveGroupExpanded,
  parseStoredSidebarGroups,
  resolveInitialCollapsed,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  SIDEBAR_GROUPS_STORAGE_KEY,
  type SidebarGroupId
} from "./sidebar-state";

function safeGetStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignorar errores de cuota o modo privado estricto
  }
}

export interface UseSidebarStateResult {
  collapsed: boolean;
  groups: Record<SidebarGroupId, boolean>;
  hydrated: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (next: boolean) => void;
  toggleGroup: (groupId: SidebarGroupId) => void;
}

export function useSidebarState(
  activeHref: string | null | undefined
): UseSidebarStateResult {
  const [collapsed, setCollapsedState] = useState(false);
  const [groups, setGroups] = useState<Record<SidebarGroupId, boolean>>(
    DEFAULT_SIDEBAR_GROUPS
  );
  const [hydrated, setHydrated] = useState(false);
  const initialActiveHrefRef = useRef(activeHref);

  // Hidratación cliente: evita hydration mismatches en Next.js 14 SSR
  useEffect(() => {
    const storedCollapsed = safeGetStorage(SIDEBAR_COLLAPSED_STORAGE_KEY);
    setCollapsedState(
      resolveInitialCollapsed({
        storedValue: storedCollapsed,
        viewportWidth: window.innerWidth
      })
    );

    const storedGroups = parseStoredSidebarGroups(
      safeGetStorage(SIDEBAR_GROUPS_STORAGE_KEY)
    );
    const syncedGroups = ensureActiveGroupExpanded(
      storedGroups,
      initialActiveHrefRef.current
    );
    setGroups(syncedGroups);
    if (syncedGroups !== storedGroups) {
      safeSetStorage(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(syncedGroups));
    }

    setHydrated(true);
  }, []);

  // Auto-colapso inteligente al redimensionar si no hay preferencia manual guardada
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const laptopQuery = window.matchMedia(
      "(min-width: 1024px) and (max-width: 1366px)"
    );

    const handleChange = () => {
      if (safeGetStorage(SIDEBAR_COLLAPSED_STORAGE_KEY) !== null) return;
      setCollapsedState(laptopQuery.matches);
    };

    laptopQuery.addEventListener("change", handleChange);
    return () => laptopQuery.removeEventListener("change", handleChange);
  }, []);

  // Si la ruta activa pertenece a una categoría colapsada, auto-expandirla
  useEffect(() => {
    if (!hydrated) return;
    setGroups((prev) => {
      const next = ensureActiveGroupExpanded(prev, activeHref);
      if (next !== prev) {
        safeSetStorage(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, [activeHref, hydrated]);

  const setCollapsed = useCallback((next: boolean) => {
    setCollapsedState(next);
    safeSetStorage(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? "true" : "false");
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsedState((prev) => {
      const next = !prev;
      safeSetStorage(SIDEBAR_COLLAPSED_STORAGE_KEY, next ? "true" : "false");
      return next;
    });
  }, []);

  const toggleGroup = useCallback((groupId: SidebarGroupId) => {
    setGroups((prev) => {
      const next = { ...prev, [groupId]: !prev[groupId] };
      safeSetStorage(SIDEBAR_GROUPS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return {
    collapsed,
    groups,
    hydrated,
    toggleCollapsed,
    setCollapsed,
    toggleGroup
  };
}
