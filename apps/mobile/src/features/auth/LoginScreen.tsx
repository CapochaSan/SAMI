import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { LoginRequestSchema } from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AccessibleInput } from "../../shared/ui/AccessibleInput";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import { useAuth } from "./AuthContext";

export function LoginScreen() {
  const { login, avisoSesion, limpiarAvisoSesion } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [erroresCampo, setErroresCampo] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [errorGeneral, setErrorGeneral] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function manejarIngreso() {
    setErrorGeneral(null);
    limpiarAvisoSesion();

    const validacion = LoginRequestSchema.safeParse({ email, password });
    if (!validacion.success) {
      const nuevosErrores: { email?: string; password?: string } = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0];
        if (campo === "email" && !nuevosErrores.email) {
          nuevosErrores.email = issue.message;
        }
        if (campo === "password" && !nuevosErrores.password) {
          nuevosErrores.password = issue.message;
        }
      }
      setErroresCampo(nuevosErrores);
      return;
    }

    setErroresCampo({});
    setEnviando(true);
    try {
      await login(validacion.data.email, validacion.data.password);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorGeneral({
          message: error.message,
          detail: error.detail || undefined
        });
      } else {
        setErrorGeneral({
          message: "No pudimos iniciar tu sesión en este momento.",
          detail: "Por favor, intentá nuevamente en unos segundos."
        });
      }
    } finally {
      setEnviando(false);
    }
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
        <View style={styles.header}>
          <Text style={styles.brand}>SAMI</Text>
          <Text style={styles.subtitle}>
            Recepción y Seguimiento Pastoral de la Iglesia
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardHeading}>Iniciar sesión</Text>

          {avisoSesion ? (
            <AlertBanner
              tone="warning"
              message={avisoSesion}
              testID="login-session-warning"
            />
          ) : null}

          {errorGeneral ? (
            <AlertBanner
              tone="error"
              message={errorGeneral.message}
              detail={errorGeneral.detail}
              testID="login-error-banner"
            />
          ) : null}

          <AccessibleInput
            label="Correo electrónico"
            value={email}
            onChangeText={setEmail}
            placeholder="nombre@iglesia.org"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={erroresCampo.email}
            testID="login-email-input"
          />

          <AccessibleInput
            label="Contraseña"
            value={password}
            onChangeText={setPassword}
            placeholder="Ingresá tu contraseña"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            error={erroresCampo.password}
            testID="login-password-input"
          />

          <AccessibleButton
            label="Ingresar"
            icon="→"
            onPress={() => void manejarIngreso()}
            loading={enviando}
            style={styles.submitButton}
            testID="login-submit-button"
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
    flexGrow: 1,
    justifyContent: "center",
    padding: SIZES.screenPadding
  },
  header: {
    marginBottom: SIZES.gapLg,
    alignItems: "center"
  },
  brand: {
    fontSize: 32,
    fontWeight: "800",
    color: COLORS.primary,
    letterSpacing: 1
  },
  subtitle: {
    marginTop: 6,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: "center"
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    shadowColor: "#0F172A",
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2
  },
  cardHeading: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: SIZES.gapMd
  },
  submitButton: {
    width: "100%",
    marginTop: 8
  }
});
