import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { samiApi } from "../../shared/api/sami-api";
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
  const [prefsNotif, setPrefsNotif] = useState<{
    recordatoriosAsistencia: boolean;
    tareasAsignadas: boolean;
    reunionesGenerales: boolean;
    reunionesMinisterio: boolean;
    anticipacionMinutos: 15 | 30 | 60 | 1440;
  }>({
    recordatoriosAsistencia: true,
    tareasAsignadas: true,
    reunionesGenerales: true,
    reunionesMinisterio: true,
    anticipacionMinutos: 30
  });
  const [guardandoPrefs, setGuardandoPrefs] = useState(false);

  useEffect(() => {
    let activo = true;
    void obtenerExpoPushTokenGuardado().then((token) => {
      if (activo) {
        setPushActivo(Boolean(token));
      }
    });
    void samiApi
      .obtenerPreferenciasNotificaciones()
      .then((prefs) => {
        if (activo) {
          setPrefsNotif(prefs);
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, []);

  const handleActualizarPrefNotif = async (
    parcial: Partial<typeof prefsNotif>
  ) => {
    const prev = prefsNotif;
    setPrefsNotif({ ...prev, ...parcial });
    setGuardandoPrefs(true);
    setFeedbackPush(null);
    try {
      const guardado =
        await samiApi.actualizarPreferenciasNotificaciones(parcial);
      setPrefsNotif(guardado);
      setFeedbackPush({
        tone: "success",
        message: "Preferencias de avisos guardadas."
      });
    } catch (err) {
      setPrefsNotif(prev);
      setFeedbackPush({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "No pudimos guardar las preferencias de avisos."
      });
    } finally {
      setGuardandoPrefs(false);
    }
  };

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

        <View style={styles.prefsBlock}>
          <Text style={styles.prefsHeading}>Preferencias de avisos</Text>
          {(
            [
              {
                key: "recordatoriosAsistencia",
                label: "Recordatorios de asistencia"
              },
              { key: "tareasAsignadas", label: "Tareas asignadas" },
              { key: "reunionesGenerales", label: "Reuniones generales" },
              { key: "reunionesMinisterio", label: "Reuniones de ministerio" }
            ] as const
          ).map((item) => (
            <View key={item.key} style={styles.prefRow}>
              <Text style={styles.prefLabel}>{item.label}</Text>
              <Switch
                value={prefsNotif[item.key]}
                disabled={guardandoPrefs}
                onValueChange={(v) =>
                  void handleActualizarPrefNotif({ [item.key]: v })
                }
                trackColor={{
                  false: COLORS.borderSubtle,
                  true: COLORS.primary
                }}
                thumbColor={COLORS.white}
              />
            </View>
          ))}

          <Text style={styles.prefsSubheading}>
            Anticipación antes de reuniones
          </Text>
          <View style={styles.anticipationRow}>
            {(
              [
                { valor: 15, label: "15 min" },
                { valor: 30, label: "30 min" },
                { valor: 60, label: "1 hora" },
                { valor: 1440, label: "1 día antes" }
              ] as const
            ).map((op) => {
              const activo = prefsNotif.anticipacionMinutos === op.valor;
              return (
                <Pressable
                  key={op.valor}
                  disabled={guardandoPrefs}
                  onPress={() =>
                    void handleActualizarPrefNotif({
                      anticipacionMinutos: op.valor
                    })
                  }
                  style={[
                    styles.anticipationChip,
                    activo ? styles.anticipationChipActive : null
                  ]}
                >
                  <Text
                    style={[
                      styles.anticipationChipText,
                      activo ? styles.anticipationChipTextActive : null
                    ]}
                  >
                    {op.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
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
  },
  prefsBlock: {
    marginTop: SIZES.gapMd,
    paddingTop: SIZES.gapMd,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: 8
  },
  prefsHeading: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  prefRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
    gap: 10
  },
  prefLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.textSecondary,
    flex: 1
  },
  prefsSubheading: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  anticipationRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  anticipationChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center"
  },
  anticipationChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },
  anticipationChipText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  anticipationChipTextActive: {
    color: COLORS.white
  }
});
