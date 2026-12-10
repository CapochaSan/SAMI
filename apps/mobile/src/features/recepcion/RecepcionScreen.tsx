import { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import {
  RegistrarVisitantePayload,
  samiApi
} from "../../shared/api/sami-api";
import {
  RecepcionFormSchema,
  RegistrarVisitanteOutput
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AccessibleInput } from "../../shared/ui/AccessibleInput";
import { AlertBanner } from "../../shared/ui/AlertBanner";

export interface RecepcionScreenProps {
  onSubmitVisitante?: (
    payload: RegistrarVisitantePayload
  ) => Promise<RegistrarVisitanteOutput>;
}

interface ErroresFormulario {
  nombre?: string;
  apellido?: string;
  telefono?: string;
  email?: string;
  notaVisita?: string;
}

export function RecepcionScreen({ onSubmitVisitante }: RecepcionScreenProps) {
  const nombreRef = useRef<TextInput>(null);

  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [telefono, setTelefono] = useState("");
  const [mostrarOpcionales, setMostrarOpcionales] = useState(false);
  const [email, setEmail] = useState("");
  const [quienInvito, setQuienInvito] = useState("");

  const [errores, setErrores] = useState<ErroresFormulario>({});
  const [errorApi, setErrorApi] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] =
    useState<RegistrarVisitanteOutput | null>(null);

  async function manejarGuardar() {
    setErrorApi(null);

    const notaLimpia = quienInvito.trim();
    const validacion = RecepcionFormSchema.safeParse({
      nombre,
      apellido,
      telefono,
      email: email.trim().length > 0 ? email : undefined,
      notaVisita: notaLimpia.length > 0 ? notaLimpia : undefined
    });

    if (!validacion.success) {
      const nuevosErrores: ErroresFormulario = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0] as keyof ErroresFormulario | undefined;
        if (campo && !nuevosErrores[campo]) {
          nuevosErrores[campo] = issue.message;
        }
      }
      setErrores(nuevosErrores);
      return;
    }

    setErrores({});
    setEnviando(true);

    try {
      const payload: RegistrarVisitantePayload = {
        nombre: validacion.data.nombre,
        apellido: validacion.data.apellido,
        telefono: validacion.data.telefono,
        fechaVisita: new Date().toISOString(),
        email: validacion.data.email ?? null,
        ...(validacion.data.notaVisita
          ? { notaVisita: validacion.data.notaVisita }
          : {})
      };

      const ejecutar = onSubmitVisitante ?? samiApi.registrarVisitante;
      const respuesta = await ejecutar(payload);
      setConfirmacion(respuesta);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorApi({
          message: error.message,
          detail: error.detail || undefined
        });
      } else {
        setErrorApi({
          message: "No pudimos guardar el visitante en este momento.",
          detail: "Por favor, intentá nuevamente."
        });
      }
    } finally {
      setEnviando(false);
    }
  }

  function registrarOtroVisitante() {
    setNombre("");
    setApellido("");
    setTelefono("");
    setEmail("");
    setQuienInvito("");
    setMostrarOpcionales(false);
    setErrores({});
    setErrorApi(null);
    setConfirmacion(null);

    setTimeout(() => {
      nombreRef.current?.focus();
    }, 50);
  }

  if (confirmacion) {
    const mensajePrincipal = confirmacion.esReingresoOExistente
      ? `¡Qué alegría! ${confirmacion.nombreCompleto} ya estaba registrado. Sumamos su visita de hoy.`
      : `¡Listo! Registramos a ${confirmacion.nombreCompleto} y avisamos al equipo de bienvenida.`;

    return (
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.confirmCard} testID="recepcion-confirmacion-card">
          <View style={styles.confirmBadge}>
            <Text style={styles.confirmBadgeText}>✓ Registro completado</Text>
          </View>

          <Text style={styles.confirmTitle} testID="recepcion-confirmacion-msg">
            {mensajePrincipal}
          </Text>

          <Text style={styles.confirmDetail}>
            Teléfono registrado: {confirmacion.telefonoNormalizado}
          </Text>

          <AccessibleButton
            label="Registrar otro visitante"
            icon="✚"
            variant="success"
            onPress={registrarOtroVisitante}
            style={styles.confirmButton}
            testID="recepcion-registrar-otro-btn"
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>Recepción Rápida</Text>
        <Text style={styles.subheading}>
          Completá solo estos 3 datos para dar la bienvenida al visitante.
        </Text>

        <View style={styles.card}>
          {errorApi ? (
            <AlertBanner
              tone="error"
              message={errorApi.message}
              detail={errorApi.detail}
              testID="recepcion-error-banner"
            />
          ) : null}

          <AccessibleInput
            ref={nombreRef}
            label="Nombre *"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej. María"
            autoCapitalize="words"
            error={errores.nombre}
            testID="recepcion-nombre-input"
          />

          <AccessibleInput
            label="Apellido *"
            value={apellido}
            onChangeText={setApellido}
            placeholder="Ej. González"
            autoCapitalize="words"
            error={errores.apellido}
            testID="recepcion-apellido-input"
          />

          <AccessibleInput
            label="Teléfono celular *"
            value={telefono}
            onChangeText={setTelefono}
            placeholder="Ej. 11 5555-1234"
            keyboardType="phone-pad"
            error={errores.telefono}
            testID="recepcion-telefono-input"
          />

          <Pressable
            accessibilityRole="button"
            onPress={() => setMostrarOpcionales((prev) => !prev)}
            style={styles.optionalToggle}
            testID="recepcion-toggle-opcionales"
          >
            <Text style={styles.optionalToggleText}>
              {mostrarOpcionales
                ? "− Ocultar datos opcionales"
                : "+ Agregar correo o quién lo invitó (opcional)"}
            </Text>
          </Pressable>

          {mostrarOpcionales ? (
            <View style={styles.optionalSection} testID="recepcion-opcionales-box">
              <AccessibleInput
                label="Correo electrónico (opcional)"
                value={email}
                onChangeText={setEmail}
                placeholder="Ej. maria@ejemplo.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                error={errores.email}
                testID="recepcion-email-input"
              />

              <AccessibleInput
                label="¿Quién lo invitó o nota breve? (opcional)"
                value={quienInvito}
                onChangeText={setQuienInvito}
                placeholder="Ej. Invitado por la familia Gómez"
                multiline
                error={errores.notaVisita}
                testID="recepcion-nota-input"
              />
            </View>
          ) : null}

          <AccessibleButton
            label="Guardar visitante"
            icon="✓"
            onPress={() => void manejarGuardar()}
            loading={enviando}
            style={styles.submitButton}
            testID="recepcion-submit-button"
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  container: {
    padding: SIZES.screenPadding,
    backgroundColor: COLORS.background,
    flexGrow: 1
  },
  heading: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  subheading: {
    marginTop: 6,
    marginBottom: SIZES.gapMd,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2
  },
  optionalToggle: {
    minHeight: SIZES.minTouchHeight,
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoftBg,
    marginBottom: SIZES.gapMd
  },
  optionalToggleText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary,
    textAlign: "center"
  },
  optionalSection: {
    marginTop: 4
  },
  submitButton: {
    width: "100%",
    marginTop: 6
  },
  confirmCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    padding: 24,
    borderWidth: 2,
    borderColor: COLORS.success,
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3
  },
  confirmBadge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.successSoftBg,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: SIZES.gapMd
  },
  confirmBadgeText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.success
  },
  confirmTitle: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary,
    lineHeight: 30
  },
  confirmDetail: {
    marginTop: 12,
    marginBottom: SIZES.gapLg,
    fontSize: TYPOGRAPHY.label,
    color: COLORS.textSecondary
  },
  confirmButton: {
    width: "100%"
  }
});
