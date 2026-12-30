import { describe, expect, it } from "vitest";
import {
  canEditCampamentoContent,
  getVisibleNavigationSections,
  getVisibleReportTabs,
  shouldShowReturnToSami
} from "@/lib/permissions";

describe("Gating de UI por RolEquipoCampamento y EstadoVinculacion", () => {
  it("COCINA solo ve Inicio, Salud y Cocina, Cronograma, Reportes (cocina) y Configuración", () => {
    const nav = getVisibleNavigationSections({
      rol: "COCINA",
      accesoTotal: false,
      hasCampamento: true
    });
    expect(nav).toEqual([
      "dashboard",
      "health",
      "mapa",
      "schedule",
      "reports",
      "settings"
    ]);
    expect(nav).not.toContain("finance");
    expect(nav).not.toContain("transport");
    expect(nav).not.toContain("team");

    const tabs = getVisibleReportTabs({ rol: "COCINA", accesoTotal: false });
    expect(tabs).toEqual(["cocina"]);
  });

  it("PIEZAS ve Habitaciones/Grupos, Acampantes, Cronograma y Reportes (habitaciones) sin Finanzas", () => {
    const nav = getVisibleNavigationSections({
      rol: "PIEZAS",
      accesoTotal: false,
      hasCampamento: true
    });
    expect(nav).toContain("campers");
    expect(nav).toContain("subgroups");
    expect(nav).toContain("schedule");
    expect(nav).toContain("reports");
    expect(nav).not.toContain("finance");
    expect(nav).not.toContain("team");
    expect(nav).not.toContain("camp_settings");

    const tabs = getVisibleReportTabs({ rol: "PIEZAS", accesoTotal: false });
    expect(tabs).toEqual(["habitaciones"]);
  });

  it("ADMIN_CAMPAMENTO ve todas las secciones y los 5 reportes operativos", () => {
    const nav = getVisibleNavigationSections({
      rol: "ADMIN_CAMPAMENTO",
      accesoTotal: false,
      hasCampamento: true
    });
    expect(nav).toContain("finance");
    expect(nav).toContain("team");
    expect(nav).toContain("camp_settings");

    const tabs = getVisibleReportTabs({
      rol: "ADMIN_CAMPAMENTO",
      accesoTotal: false
    });
    expect(tabs).toEqual([
      "seguro",
      "medico",
      "cocina",
      "financiero",
      "habitaciones"
    ]);
  });

  it("oculta 'Volver a SAMI' para usuarios SOLO_CAMPAMENTO y lo muestra para ACTIVO_EN_IGLESIA", () => {
    expect(shouldShowReturnToSami({ estadoVinculacion: "SOLO_CAMPAMENTO" })).toBe(
      false
    );
    expect(shouldShowReturnToSami({ estadoVinculacion: "ACTIVO_EN_IGLESIA" })).toBe(
      true
    );
    expect(shouldShowReturnToSami(null)).toBe(false);
  });

  it("deshabilita edición cuando el campamento está ARCHIVADO", () => {
    expect(canEditCampamentoContent("BORRADOR")).toBe(true);
    expect(canEditCampamentoContent("ACTIVO")).toBe(true);
    expect(canEditCampamentoContent("FINALIZADO")).toBe(true);
    expect(canEditCampamentoContent("ARCHIVADO")).toBe(false);
  });
});
