import { ScrollView, StyleSheet, Text, View } from "react-native";
import { UsuarioPerfilDto } from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { etiquetaLegibleRol } from "./permissions";

export interface PerfilScreenProps {
  usuario: UsuarioPerfilDto;
  onLogout: () => Promise<void>;
}

export function PerfilScreen({ usuario, onLogout }: PerfilScreenProps) {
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
  }
});
