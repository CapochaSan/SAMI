import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { samiApi } from "../shared/api/sami-api";
import { RolSistema, UsuarioPerfilDto } from "../shared/contracts";
import { suscribirListenerNotificaciones } from "../shared/notifications/expo-push";
import { COLORS, SIZES } from "../shared/theme/tokens";
import { PerfilScreen } from "../features/auth/PerfilScreen";
import {
  AppTabKey,
  obtenerPestanasPorRol
} from "../features/auth/permissions";
import { AgendaScreen } from "../features/agenda/AgendaScreen";
import { CelulasScreen } from "../features/celulas/CelulasScreen";
import { ClasesScreen } from "../features/clases/ClasesScreen";
import { ConsejeriaScreen } from "../features/consejeria/ConsejeriaScreen";
import { FamiliasScreen } from "../features/familias/FamiliasScreen";
import { RecepcionScreen } from "../features/recepcion/RecepcionScreen";
import { BandejaSeguimientoScreen } from "../features/seguimiento/BandejaSeguimientoScreen";
import { TareasScreen } from "../features/tareas/TareasScreen";

export interface AppShellProps {
  usuario: UsuarioPerfilDto;
  onLogout: () => Promise<void>;
}

export function AppShell({ usuario, onLogout }: AppShellProps) {
  const [tieneNotasCompartidas, setTieneNotasCompartidas] = useState(false);

  useEffect(() => {
    if (
      usuario.esAncianoOPastor ||
      (usuario.rol !== RolSistema.ADMIN_PASTOR &&
        usuario.rol !== RolSistema.LIDER_MINISTERIO)
    ) {
      setTieneNotasCompartidas(false);
      return;
    }

    let cancelado = false;
    void samiApi
      .listarMisNotasConfidenciales()
      .then((res) => {
        if (cancelado) return;
        const activas =
          (res.compartidasConmigo?.length ?? 0) > 0 ||
          (res.reglasRecibidas?.some((r) => r.activa) ?? false);
        setTieneNotasCompartidas(activas);
      })
      .catch(() => {
        if (!cancelado) {
          setTieneNotasCompartidas(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [usuario.id, usuario.rol, usuario.esAncianoOPastor]);

  const pestanas = useMemo(
    () =>
      obtenerPestanasPorRol(usuario.rol, {
        esAncianoOPastor: usuario.esAncianoOPastor,
        tieneNotasCompartidas,
        incluirCelulasYClases: true
      }),
    [usuario.rol, usuario.esAncianoOPastor, tieneNotasCompartidas]
  );
  const [tabActiva, setTabActiva] = useState<AppTabKey>("recepcion");

  useEffect(() => {
    const disponible = pestanas.some((p) => p.key === tabActiva);
    if (!disponible) {
      setTabActiva("recepcion");
    }
  }, [pestanas, tabActiva]);

  useEffect(() => {
    return suscribirListenerNotificaciones((tabDestino) => {
      if (pestanas.some((p) => p.key === tabDestino)) {
        setTabActiva(tabDestino);
      }
    });
  }, [pestanas]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        {tabActiva === "recepcion" ? <RecepcionScreen /> : null}
        {tabActiva === "bandeja" ? <BandejaSeguimientoScreen /> : null}
        {tabActiva === "agenda" ? <AgendaScreen /> : null}
        {tabActiva === "tareas" ? <TareasScreen usuario={usuario} /> : null}
        {tabActiva === "celulas" ? <CelulasScreen /> : null}
        {tabActiva === "clases" ? <ClasesScreen /> : null}
        {tabActiva === "familias" ? <FamiliasScreen /> : null}
        {tabActiva === "consejeria" ? (
          <ConsejeriaScreen usuario={usuario} />
        ) : null}
        {tabActiva === "perfil" ? (
          <PerfilScreen usuario={usuario} onLogout={onLogout} />
        ) : null}
      </View>

      <View style={styles.tabBar} testID="app-bottom-tabs">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabBarScroll}
        >
          {pestanas.map((tab) => {
            const activa = tab.key === tabActiva;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: activa }}
                onPress={() => setTabActiva(tab.key)}
                style={[styles.tabButton, activa ? styles.tabButtonActive : null]}
                testID={`tab-${tab.key}`}
              >
                <Text
                  style={[styles.tabIcon, activa ? styles.tabTextActive : null]}
                >
                  {tab.icon}
                </Text>
                <Text
                  style={[styles.tabLabel, activa ? styles.tabTextActive : null]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  content: {
    flex: 1
  },
  tabBar: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.borderSubtle,
    paddingVertical: 6,
    paddingHorizontal: 6
  },
  tabBarScroll: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 4
  },
  tabButton: {
    minWidth: 72,
    minHeight: SIZES.minTouchHeight + 6,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    paddingHorizontal: 10
  },
  tabButtonActive: {
    backgroundColor: COLORS.primarySoftBg
  },
  tabIcon: {
    fontSize: 18,
    color: COLORS.textMuted,
    fontWeight: "700"
  },
  tabLabel: {
    marginTop: 2,
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "700"
  },
  tabTextActive: {
    color: COLORS.primary
  }
});
