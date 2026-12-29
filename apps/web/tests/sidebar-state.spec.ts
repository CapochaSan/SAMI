import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIDEBAR_GROUPS,
  ensureActiveGroupExpanded,
  parseStoredSidebarGroups,
  resolveInitialCollapsed,
  resolveSidebarGroupForHref
} from "../src/shared/hooks/sidebar-state";

describe("sidebar-state (Fase 12)", () => {
  it("auto-colapsa en laptops 1024px–1366px sin preferencia manual", () => {
    expect(
      resolveInitialCollapsed({ storedValue: null, viewportWidth: 1024 })
    ).toBe(true);
    expect(
      resolveInitialCollapsed({ storedValue: null, viewportWidth: 1280 })
    ).toBe(true);
    expect(
      resolveInitialCollapsed({ storedValue: null, viewportWidth: 1366 })
    ).toBe(true);
    expect(
      resolveInitialCollapsed({ storedValue: null, viewportWidth: 1440 })
    ).toBe(false);
    expect(
      resolveInitialCollapsed({ storedValue: null, viewportWidth: 1920 })
    ).toBe(false);
  });

  it("respeta siempre la preferencia manual guardada en localStorage", () => {
    expect(
      resolveInitialCollapsed({ storedValue: "false", viewportWidth: 1280 })
    ).toBe(false);
    expect(
      resolveInitialCollapsed({ storedValue: "true", viewportWidth: 1920 })
    ).toBe(true);
  });

  it("parsea de forma segura las categorías desplegables persistidas", () => {
    expect(parseStoredSidebarGroups(null)).toEqual(DEFAULT_SIDEBAR_GROUPS);
    expect(parseStoredSidebarGroups("{invalido")).toEqual(DEFAULT_SIDEBAR_GROUPS);
    expect(parseStoredSidebarGroups("[]")).toEqual(DEFAULT_SIDEBAR_GROUPS);
    expect(
      parseStoredSidebarGroups(JSON.stringify({ comunidad: false, sistema: false }))
    ).toEqual({
      principal: true,
      comunidad: false,
      recursos: true,
      sistema: false
    });
  });

  it("resuelve la categoría correcta para rutas exactas y anidadas", () => {
    expect(resolveSidebarGroupForHref("/dashboard")).toBe("principal");
    expect(resolveSidebarGroupForHref("/agenda")).toBe("principal");
    expect(resolveSidebarGroupForHref("/personas")).toBe("comunidad");
    expect(resolveSidebarGroupForHref("/personas/abc-123")).toBe("comunidad");
    expect(resolveSidebarGroupForHref("/consejeria/procesos/1")).toBe("comunidad");
    expect(resolveSidebarGroupForHref("/biblioteca")).toBe("recursos");
    expect(resolveSidebarGroupForHref("/admin/auditoria")).toBe("sistema");
    expect(resolveSidebarGroupForHref("/ruta-inexistente")).toBeNull();
  });

  it("auto-expande la categoría de la ruta activa si estaba colapsada", () => {
    const collapsedState = {
      principal: true,
      comunidad: false,
      recursos: false,
      sistema: true
    };
    const next = ensureActiveGroupExpanded(collapsedState, "/personas/42");
    expect(next).not.toBe(collapsedState);
    expect(next.comunidad).toBe(true);
    expect(next.recursos).toBe(false);

    // Si ya estaba expandida o no coincide, conserva la referencia
    expect(ensureActiveGroupExpanded(next, "/personas/42")).toBe(next);
    expect(ensureActiveGroupExpanded(next, null)).toBe(next);
  });
});
