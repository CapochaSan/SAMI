import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, SafeAreaView, StyleSheet, Text } from "react-native";
import { AuthProvider, useAuth } from "./src/features/auth/AuthContext";
import { LoginScreen } from "./src/features/auth/LoginScreen";
import { AppShell } from "./src/navigation/AppShell";
import { COLORS, TYPOGRAPHY } from "./src/shared/theme/tokens";

function RootNavigator() {
  const { usuario, cargandoSesion, logout } = useAuth();

  if (cargandoSesion) {
    return (
      <SafeAreaView style={styles.splash}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.splashText}>Iniciando SAMI...</Text>
      </SafeAreaView>
    );
  }

  if (!usuario) {
    return <LoginScreen />;
  }

  return <AppShell usuario={usuario} onLogout={() => logout()} />;
}

export default function App() {
  return (
    <AuthProvider>
      <RootNavigator />
      <StatusBar style="dark" />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 12
  },
  splashText: {
    fontSize: TYPOGRAPHY.label,
    color: COLORS.textSecondary,
    fontWeight: "600"
  }
});
