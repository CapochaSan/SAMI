import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { UsuarioPerfilDto } from "../../shared/contracts";
import {
  activarNotificacionesExpo,
  desactivarNotificacionesExpo,
  obtenerExpoPushTokenGuardado
} from "../../shared/notifications/expo-push";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import { etiquetaLegibleRol } from "./permissions";

export interface PerfilScreenProps {
  usuario: UsuarioPerfilDto;
  onLogout: () => Promise<void>;
}

export function PerfilScreen({ usuario, onLogout }: PerfilScreenProps) {
  const [pushActivo, setPushActivo] = useState(false);
  const [cargandoPush, setCargandoPush] = useState(false);
  const [feedbackPush, setFeedbackPush] = useState<{
    tone: "success" | "warning" | "error" | "info";
    message: string;
  } | null>(null);

  useEffect(() => {
    let activo = true;
    void obtenerExpoPushTokenGuardado().then((token) => {
      if (activo) {
        setPushActivo(Boolean(token));
      }
    });
    return () => {
      activo = false;
    };
  }, []);

  const handleTogglePush = async (nuevoValor: boolean) => {
    if (cargandoPush) return;
    setCargandoPush(true);
    setFeedbackPush(null);

    try {
      if (nuevoValor) {
        const res = await activarNotificacionesExpo();
        if (res.ok) {
          setPushActivo(true);
          setFeedbackPush({ tone: "success", message: res.mensaje });
        } else {
          setPushActivo(false);
          setFeedbackPush({
            tone: res.motivo === "EMULADOR" ? "warning" : "error",
            message: res.mensaje
          });
        }
      } else {
        await desactivarNotificacionesExpo(false);
        setPushActivo(false);
        setFeedbackPush({
          tone: "info",
          message: "Notificaciones desactivadas en este celular."
        });
      }
    } catch (err) {
      setFeedbackPush({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "No pudimos actualizar la preferencia de notificaciones."
      });
    } finally {
      setCargandoPush(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Mi Perfil</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Correo de acceso</Text>
        <Text style={styles.value}>{usuario.email}</Text>

        <Text style={[styles.label, styles.spaced]}>Rol en la iglesia</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleBadgeText}>
            {etiquetaLegibleRol(usuario.rol)}
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Configuración de alertas</Text>
        <View style={styles.toggleRow}>
          <View style={styles.toggleTextos}>
            <Text style={styles.toggleLabel}>
              Recibir notificaciones en este celular
            </Text>
            <Text style={styles.toggleHint}>
              Recordatorios de tareas de ministerio y agenda
            </Text>
          </View>
          {cargandoPush ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <Switch
              value={pushActivo}
              onValueChange={(v) => void handleTogglePush(v)}
              trackColor={{ false: COLORS.borderSubtle, true: COLORS.primary }}
              thumbColor={COLORS.white}
              testID="perfil-push-switch"
            />
          )}
        </View>

        {feedbackPush ? (
          <View style={styles.feedbackWrap}>
            <AlertBanner
              tone={feedbackPush.tone}
              message={feedbackPush.message}
            />
          </View>
        ) : null}
      </View>

      <AccessibleButton
        label="Cerrar sesión"
        icon="↩"
        variant="outline"
        onPress={() => void onLogout()}
        testID="perfil-logout-button"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SIZES.screenPadding,
    backgroundColor: COLORS.background,
    flexGrow: 1
  },
  heading: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: SIZES.gapMd
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    marginBottom: SIZES.gapLg,
    shadowColor: "#0F172A",
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2
  },
  label: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textMuted,
    fontWeight: "600"
  },
  spaced: {
    marginTop: SIZES.gapMd
  },
  value: {
    marginTop: 4,
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  roleBadge: {
    marginTop: 8,
    alignSelf: "flex-start",
    backgroundColor: COLORS.primarySoftBg,
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  roleBadgeText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: SIZES.gapSm
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: SIZES.minTouchHeight
  },
  toggleTextos: {
    flex: 1,
    gap: 2
  },
  toggleLabel: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  toggleHint: {
    fontSize: 13,
    color: COLORS.textMuted
  },
  feedbackWrap: {
    marginTop: SIZES.gapSm
  }
});
