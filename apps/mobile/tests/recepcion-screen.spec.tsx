import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { RecepcionScreen } from "../src/features/recepcion/RecepcionScreen";
import { RegistrarVisitanteOutput } from "../src/shared/contracts";

describe("RecepcionScreen (RN-01 + UX +30)", () => {
  it("muestra solo 3 campos visibles por defecto y despliega correo/nota al tocar el botón opcional", () => {
    const { getByTestId, queryByTestId } = render(<RecepcionScreen />);

    expect(getByTestId("recepcion-nombre-input")).toBeTruthy();
    expect(getByTestId("recepcion-apellido-input")).toBeTruthy();
    expect(getByTestId("recepcion-telefono-input")).toBeTruthy();
    expect(queryByTestId("recepcion-email-input")).toBeNull();
    expect(queryByTestId("recepcion-nota-input")).toBeNull();

    fireEvent.press(getByTestId("recepcion-toggle-opcionales"));

    expect(getByTestId("recepcion-email-input")).toBeTruthy();
    expect(getByTestId("recepcion-nota-input")).toBeTruthy();
  });

  it("valida en frontera con Zod y muestra mensajes claros en español sin llamar a la API si faltan datos obligatorios", async () => {
    const onSubmitMock = jest.fn();
    const { getByTestId, getByText } = render(
      <RecepcionScreen onSubmitVisitante={onSubmitMock} />
    );

    fireEvent.press(getByTestId("recepcion-submit-button"));

    expect(getByText("Por favor, ingresá el nombre del visitante.")).toBeTruthy();
    expect(
      getByText("Por favor, ingresá el apellido del visitante.")
    ).toBeTruthy();
    expect(
      getByText(
        "El número de teléfono es demasiado corto. Verificá que esté completo."
      )
    ).toBeTruthy();
    expect(onSubmitMock).not.toHaveBeenCalled();
  });

  it("muestra confirmación de visitante nuevo y permite registrar otro limpiando el formulario", async () => {
    const respuestaNueva: RegistrarVisitanteOutput = {
      personaId: "p-1",
      nombreCompleto: "Elena Morales",
      telefonoNormalizado: "+5491155551234",
      estado: "VISITANTE_NUEVO",
      esReingresoOExistente: false,
      seguimientoId: "seg-1",
      mensaje: "Visitante registrado correctamente."
    };
    const onSubmitMock = jest.fn().mockResolvedValue(respuestaNueva);

    const { getByTestId } = render(
      <RecepcionScreen onSubmitVisitante={onSubmitMock} />
    );

    fireEvent.changeText(getByTestId("recepcion-nombre-input"), "Elena");
    fireEvent.changeText(getByTestId("recepcion-apellido-input"), "Morales");
    fireEvent.changeText(
      getByTestId("recepcion-telefono-input"),
      "+54 9 11 5555-1234"
    );
    fireEvent.press(getByTestId("recepcion-submit-button"));

    await waitFor(() => {
      expect(getByTestId("recepcion-confirmacion-msg").props.children).toBe(
        "¡Listo! Registramos a Elena Morales y avisamos al equipo de bienvenida."
      );
    });

    fireEvent.press(getByTestId("recepcion-registrar-otro-btn"));

    await waitFor(() => {
      expect(getByTestId("recepcion-nombre-input").props.value).toBe("");
      expect(getByTestId("recepcion-apellido-input").props.value).toBe("");
      expect(getByTestId("recepcion-telefono-input").props.value).toBe("");
    });
  });

  it("muestra mensaje de alegría cuando la API indica reingreso (esReingresoOExistente = true)", async () => {
    const respuestaReingreso: RegistrarVisitanteOutput = {
      personaId: "p-2",
      nombreCompleto: "Carlos Gómez",
      telefonoNormalizado: "+5491144449999",
      estado: "ASISTENTE_RECURRENTE",
      esReingresoOExistente: true,
      seguimientoId: "seg-2",
      mensaje: "Visita agregada."
    };
    const onSubmitMock = jest.fn().mockResolvedValue(respuestaReingreso);

    const { getByTestId } = render(
      <RecepcionScreen onSubmitVisitante={onSubmitMock} />
    );

    fireEvent.changeText(getByTestId("recepcion-nombre-input"), "Carlos");
    fireEvent.changeText(getByTestId("recepcion-apellido-input"), "Gómez");
    fireEvent.changeText(
      getByTestId("recepcion-telefono-input"),
      "+54 9 11 4444-9999"
    );
    fireEvent.press(getByTestId("recepcion-submit-button"));

    await waitFor(() => {
      expect(getByTestId("recepcion-confirmacion-msg").props.children).toBe(
        "¡Qué alegría! Carlos Gómez ya estaba registrado. Sumamos su visita de hoy."
      );
    });
  });
});
