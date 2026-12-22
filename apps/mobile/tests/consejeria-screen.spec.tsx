import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { ConsejeriaScreen } from "../src/features/consejeria/ConsejeriaScreen";
import { samiApi } from "../src/shared/api/sami-api";
import {
  ListarNotasConfidencialesUsuarioOutput,
  RolSistema,
  UsuarioPerfilDto
} from "../src/shared/contracts";

function crearUsuarioPastor(): UsuarioPerfilDto {
  return {
    id: "usr-pastor-1",
    email: "pastor@sami.local",
    rol: RolSistema.ADMIN_PASTOR,
    activo: true,
    esAncianoOPastor: true,
    esSuperAdmin: false,
    personaId: null,
    iglesiaId: "iglesia-rio-de-vida-rio-ii",
    proveedorAuth: "LOCAL",
    estadoVinculacion: "ACTIVO_EN_IGLESIA",
    avatarUrl: null,
  };
}

function crearRespuestaBovedaMock(): ListarNotasConfidencialesUsuarioOutput {
  return {
    misNotas: [
      {
        notaId: "nota-propia-1",
        personaId: "per-1",
        personaNombreCompleto: "María Gómez",
        personaEdad: 34,
        personaSexo: "FEMENINO",
        personaMinisterios: [
          { ministerioId: "min-1", ministerioNombre: "Matrimonios" }
        ],
        autorUsuarioId: "usr-pastor-1",
        autorEmail: "pastor@sami.local",
        autorNombre: "Pastor Carlos",
        esAutor: true,
        categoria: "MATRIMONIAL_FAMILIAR",
        tituloResumen: "Acompañamiento familiar",
        contenido: "Oración y seguimiento semanal acordado.",
        archivada: false,
        fechaArchivado: null,
        accesosActivosCount: 0,
        requiereAceptacionConfidencialidad: false,
        fechaCreacion: "2026-12-10T12:00:00.000Z"
      }
    ],
    compartidasConmigo: [
      {
        notaId: "nota-comp-1",
        personaId: "per-2",
        personaNombreCompleto: "Juan Pérez",
        personaEdad: 22,
        personaSexo: "MASCULINO",
        personaMinisterios: [
          { ministerioId: "min-2", ministerioNombre: "Jóvenes" }
        ],
        autorUsuarioId: "usr-pastor-2",
        autorEmail: "anciano@sami.local",
        autorNombre: "Anciano Pedro",
        esAutor: false,
        categoria: "CRISIS_SALUD",
        tituloResumen: "Situación de salud",
        contenido: "",
        archivada: false,
        fechaArchivado: null,
        accesosActivosCount: 1,
        reglaComparticionId: "regla-rec-1",
        accesoIdDestinatario: "acc-1",
        requiereAceptacionConfidencialidad: true,
        fechaCreacion: "2026-12-12T12:00:00.000Z"
      }
    ],
    archivadas: [
      {
        notaId: "nota-arch-1",
        personaId: "per-1",
        personaNombreCompleto: "María Gómez",
        personaEdad: 34,
        personaSexo: "FEMENINO",
        personaMinisterios: [
          { ministerioId: "min-1", ministerioNombre: "Matrimonios" }
        ],
        autorUsuarioId: "usr-pastor-1",
        autorEmail: "pastor@sami.local",
        autorNombre: "Pastor Carlos",
        esAutor: true,
        categoria: "ACOMPANAMIENTO",
        tituloResumen: "Proceso cerrado 2025",
        contenido: "Cierre pastoral documentado.",
        archivada: true,
        fechaArchivado: "2026-12-01T10:00:00.000Z",
        accesosActivosCount: 0,
        requiereAceptacionConfidencialidad: false,
        fechaCreacion: "2025-11-15T10:00:00.000Z"
      }
    ],
    reglasOtorgadas: [
      {
        id: "regla-ot-1",
        autorUsuarioId: "usr-pastor-1",
        autorEmail: "pastor@sami.local",
        destinatarioUsuarioId: "usr-lider-1",
        destinatarioEmail: "lider@sami.local",
        destinatarioRol: "LIDER_MINISTERIO",
        tipoAlcance: "LOTE_FILTRO",
        personaId: null,
        ministerioId: "min-2",
        etiquetaResumen: "Notas del ministerio Jóvenes (1)",
        incluirFuturasNotas: false,
        motivo: "Acompañamiento coordinado",
        activa: true,
        cantidadNotas: 1,
        fechaCreacion: "2026-12-11T10:00:00.000Z",
        fechaRevocacion: null,
        fechaAceptacionConfidencialidad: "2026-12-11T11:00:00.000Z"
      }
    ],
    reglasRecibidas: [
      {
        id: "regla-rec-1",
        autorUsuarioId: "usr-pastor-2",
        autorEmail: "anciano@sami.local",
        destinatarioUsuarioId: "usr-pastor-1",
        destinatarioEmail: "pastor@sami.local",
        destinatarioRol: "ADMIN_PASTOR",
        tipoAlcance: "INDIVIDUAL",
        personaId: "per-2",
        ministerioId: null,
        etiquetaResumen: "Nota de Juan Pérez",
        incluirFuturasNotas: false,
        motivo: "Derivación de cuidado",
        activa: true,
        cantidadNotas: 1,
        fechaCreacion: "2026-12-12T10:00:00.000Z",
        fechaRevocacion: null,
        fechaAceptacionConfidencialidad: null
      }
    ]
  };
}

describe("ConsejeriaScreen móvil (RN-06)", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest
      .spyOn(samiApi, "listarMisNotasConfidenciales")
      .mockResolvedValue(crearRespuestaBovedaMock());
    jest.spyOn(samiApi, "listarPersonas").mockResolvedValue({
      total: 1,
      items: [{ id: "per-1", nombreCompleto: "María Gómez", telefono: null }]
    });
    jest.spyOn(samiApi, "listarMinisterios").mockResolvedValue({
      total: 1,
      items: [{ id: "min-1", nombre: "Matrimonios" }]
    });
    jest.spyOn(samiApi, "listarUsuariosActivos").mockResolvedValue([]);
  });

  it("muestra las 3 sub-secciones, aplica filtros y permite aceptar compromiso pastoral", async () => {
    const aceptarSpy = jest
      .spyOn(samiApi, "aceptarConfidencialidadCompartida")
      .mockResolvedValue({
        aceptado: true,
        accesosActualizados: 1,
        mensaje: "Compromiso registrado."
      });

    const { getByTestId, queryByTestId, getByText } = render(
      <ConsejeriaScreen usuario={crearUsuarioPastor()} />
    );

    await waitFor(() => {
      expect(getByTestId("nota-card-nota-propia-1")).toBeTruthy();
      expect(getByTestId("nota-card-nota-comp-1")).toBeTruthy();
    });

    expect(getByText("Compartida por Anciano Pedro · Solo lectura")).toBeTruthy();

    // Abrir filtros y filtrar por categoría Matrimonial / Familiar
    fireEvent.press(getByTestId("consejeria-btn-filtros"));
    fireEvent.press(getByTestId("filtro-cat-MATRIMONIAL_FAMILIAR"));
    fireEvent.press(getByTestId("aplicar-filtros-btn"));

    await waitFor(() => {
      expect(getByTestId("nota-card-nota-propia-1")).toBeTruthy();
      expect(queryByTestId("nota-card-nota-comp-1")).toBeNull();
    });

    // Limpiar filtro
    fireEvent.press(getByTestId("consejeria-btn-filtros"));
    fireEvent.press(getByTestId("limpiar-filtros-btn"));
    fireEvent.press(getByTestId("aplicar-filtros-btn"));

    await waitFor(() => {
      expect(getByTestId("nota-card-nota-comp-1")).toBeTruthy();
    });

    // Aceptar compromiso de confidencialidad
    fireEvent.press(getByTestId("aceptar-nota-nota-comp-1"));
    fireEvent.press(getByTestId("confirmar-compromiso-btn"));

    await waitFor(() => {
      expect(aceptarSpy).toHaveBeenCalledWith({
        reglaComparticionId: "regla-rec-1",
        accesoId: "acc-1"
      });
    });

    // Cambiar a pestaña Archivo
    fireEvent.press(getByTestId("consejeria-tab-archivo"));
    expect(getByTestId("nota-card-nota-arch-1")).toBeTruthy();
  });

  it("permite revocar una regla otorgada en un clic desde Compartidas", async () => {
    const revocarSpy = jest
      .spyOn(samiApi, "revocarReglaComparticion")
      .mockResolvedValue({
        reglaId: "regla-ot-1",
        notasAfectadas: 1,
        mensaje: "Revocada"
      });

    const { getByTestId } = render(
      <ConsejeriaScreen usuario={crearUsuarioPastor()} />
    );

    await waitFor(() => {
      expect(getByTestId("nota-card-nota-propia-1")).toBeTruthy();
    });

    fireEvent.press(getByTestId("consejeria-tab-compartidas"));
    expect(getByTestId("regla-otorgada-regla-ot-1")).toBeTruthy();

    fireEvent.press(getByTestId("revocar-regla-regla-ot-1"));

    await waitFor(() => {
      expect(revocarSpy).toHaveBeenCalledWith("regla-ot-1", {
        motivo: "Revocado desde aplicación móvil"
      });
    });
  });
});
