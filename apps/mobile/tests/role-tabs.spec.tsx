import { render } from "@testing-library/react-native";
import { obtenerPestanasPorRol } from "../src/features/auth/permissions";
import { AppShell } from "../src/navigation/AppShell";
import { RolSistema, UsuarioPerfilDto } from "../src/shared/contracts";

function crearUsuario(rol: RolSistema): UsuarioPerfilDto {
  return {
    id: `usr-${rol.toLowerCase()}`,
    email: `${rol.toLowerCase()}@sami.local`,
    rol,
    activo: true,
    esAncianoOPastor: rol === RolSistema.ADMIN_PASTOR,
    esSuperAdmin: false,
    personaId: null,
    iglesiaId: "iglesia-rio-de-vida-rio-ii",
    proveedorAuth: "LOCAL",
    estadoVinculacion: "ACTIVO_EN_IGLESIA",
    avatarUrl: null,
  };
}

describe("Visibilidad condicional de pestañas por RolSistema (RBAC móvil)", () => {
  it("SERVIDOR ve únicamente Recepción y Perfil (oculta Bandeja)", () => {
    const tabs = obtenerPestanasPorRol(RolSistema.SERVIDOR);
    expect(tabs.map((t) => t.key)).toEqual(["recepcion", "perfil"]);

    const { getByTestId, queryByTestId, getByText } = render(
      <AppShell
        usuario={crearUsuario(RolSistema.SERVIDOR)}
        onLogout={jest.fn()}
      />
    );

    expect(getByTestId("tab-recepcion")).toBeTruthy();
    expect(getByTestId("tab-perfil")).toBeTruthy();
    expect(queryByTestId("tab-bandeja")).toBeNull();
    expect(getByText("Recepción")).toBeTruthy();
    expect(getByText("Perfil")).toBeTruthy();
  });

  it("LIDER_MINISTERIO ve Recepción, Bandeja y Perfil", () => {
    const tabs = obtenerPestanasPorRol(RolSistema.LIDER_MINISTERIO);
    expect(tabs.map((t) => t.key)).toEqual(["recepcion", "bandeja", "perfil"]);

    const { getByTestId, getByText } = render(
      <AppShell
        usuario={crearUsuario(RolSistema.LIDER_MINISTERIO)}
        onLogout={jest.fn()}
      />
    );

    expect(getByTestId("tab-recepcion")).toBeTruthy();
    expect(getByTestId("tab-bandeja")).toBeTruthy();
    expect(getByTestId("tab-perfil")).toBeTruthy();
    expect(getByText("Bandeja")).toBeTruthy();
  });

  it("ADMIN_PASTOR con esAncianoOPastor ve Recepción, Bandeja, Consejería y Perfil", () => {
    const tabs = obtenerPestanasPorRol(RolSistema.ADMIN_PASTOR);
    expect(tabs.map((t) => t.key)).toEqual(["recepcion", "bandeja", "perfil"]);

    const tabsConConsejeria = obtenerPestanasPorRol(RolSistema.ADMIN_PASTOR, {
      esAncianoOPastor: true
    });
    expect(tabsConConsejeria.map((t) => t.key)).toEqual([
      "recepcion",
      "bandeja",
      "consejeria",
      "perfil"
    ]);

    const { getByTestId, queryByTestId } = render(
      <AppShell
        usuario={crearUsuario(RolSistema.ADMIN_PASTOR)}
        onLogout={jest.fn()}
      />
    );

    expect(getByTestId("tab-recepcion")).toBeTruthy();
    expect(getByTestId("tab-bandeja")).toBeTruthy();
    expect(getByTestId("tab-consejeria")).toBeTruthy();
    expect(getByTestId("tab-perfil")).toBeTruthy();

    const servidorRender = render(
      <AppShell
        usuario={crearUsuario(RolSistema.SERVIDOR)}
        onLogout={jest.fn()}
      />
    );
    expect(servidorRender.queryByTestId("tab-consejeria")).toBeNull();
    void queryByTestId;
  });
});
