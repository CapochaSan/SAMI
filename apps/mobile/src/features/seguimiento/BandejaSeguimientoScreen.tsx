import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  BandejaSeguimientoItemDto,
  ListarBandejaSeguimientoOutput,
  RegistrarContactoOperativoOutput
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import {
  calcularDiasDesdeVisita,
  construirEnlaceTelefono,
  construirEnlaceWhatsApp,
  etiquetaDiasTranscurridos
} from "./helpers";
import { RegistrarContactoModal } from "./RegistrarContactoModal";

export interface BandejaSeguimientoScreenProps {
  onFetchBandeja?: () => Promise<ListarBandejaSeguimientoOutput>;
}

export function BandejaSeguimientoScreen({
  onFetchBandeja
}: BandejaSeguimientoScreenProps) {
  const [items, setItems] = useState<BandejaSeguimientoItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [toastExito, setToastExito] = useState<string | null>(null);
  const [seleccionado, setSeleccionado] =
    useState<BandejaSeguimientoItemDto | null>(null);

  const cargarBandeja = useCallback(
    async (esRefresh = false) => {
      if (esRefresh) {
        setRefrescando(true);
      } else {
        setCargando(true);
      }
      setError(null);

      try {
        const fetcher = onFetchBandeja ?? samiApi.listarBandejaSeguimiento;
        const respuesta = await fetcher();
        setItems(respuesta.items);
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError({
            message: err.message,
            detail: err.detail || undefined
          });
        } else {
          setError({
            message: "No pudimos cargar la bandeja de seguimiento.",
            detail: "Deslizá hacia abajo para intentar nuevamente."
          });
        }
      } finally {
        setCargando(false);
        setRefrescando(false);
      }
    },
    [onFetchBandeja]
  );

  useEffect(() => {
    void cargarBandeja(false);
  }, [cargarBandeja]);

  async function abrirLlamada(telefono: string) {
    try {
      await Linking.openURL(construirEnlaceTelefono(telefono));
    } catch {
      setError({
        message: "No pudimos abrir la aplicación de llamadas en este dispositivo."
      });
    }
  }

  async function abrirWhatsApp(telefono: string) {
    try {
      await Linking.openURL(construirEnlaceWhatsApp(telefono));
    } catch {
      setError({
        message: "No pudimos abrir WhatsApp en este dispositivo."
      });
    }
  }

  function manejarContactoCompletado(
    resultado: RegistrarContactoOperativoOutput
  ) {
    const cerrado = seleccionado;
    setSeleccionado(null);
    setToastExito(resultado.mensaje);
    if (cerrado) {
      setItems((prev) =>
        prev.filter((item) => item.seguimientoId !== cerrado.seguimientoId)
      );
    }
  }

  function renderTarjeta({ item }: { item: BandejaSeguimientoItemDto }) {
    const dias = calcularDiasDesdeVisita(item.fechaVisita);

    return (
      <View style={styles.card} testID={`bandeja-card-${item.personaId}`}>
        <View style={styles.cardHeader}>
          <Text style={styles.personaName}>{item.personaNombreCompleto}</Text>
          <View style={styles.daysBadge}>
            <Text style={styles.daysBadgeText}>
              {etiquetaDiasTranscurridos(dias)}
            </Text>
          </View>
        </View>

        <Text style={styles.phoneText}>Teléfono: {item.personaTelefono}</Text>
        <Text style={styles.noteText}>{item.notaPendiente}</Text>

        <View style={styles.quickActions}>
          <AccessibleButton
            label="Llamar"
            icon="☎"
            variant="outline"
            onPress={() => void abrirLlamada(item.personaTelefono)}
            style={styles.quickActionBtn}
            testID={`bandeja-llamar-${item.personaId}`}
          />
          <AccessibleButton
            label="WhatsApp"
            icon="💬"
            variant="success"
            onPress={() => void abrirWhatsApp(item.personaTelefono)}
            style={styles.quickActionBtn}
            testID={`bandeja-whatsapp-${item.personaId}`}
          />
        </View>

        <AccessibleButton
          label="Registrar Contacto"
          icon="✎"
          variant="primary"
          onPress={() => {
            setToastExito(null);
            setSeleccionado(item);
          }}
          style={styles.registerBtn}
          testID={`bandeja-registrar-${item.personaId}`}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.headerBlock}>
        <Text style={styles.heading}>Bandeja de Seguimiento</Text>
        <Text style={styles.subheading}>
          Visitantes pendientes de recibir bienvenida y acompañamiento.
        </Text>
      </View>

      {toastExito ? (
        <View style={styles.bannerWrap}>
          <AlertBanner
            tone="success"
            message={toastExito}
            testID="bandeja-success-banner"
          />
        </View>
      ) : null}

      {error ? (
        <View style={styles.bannerWrap}>
          <AlertBanner
            tone="error"
            message={error.message}
            detail={error.detail}
          />
        </View>
      ) : null}

      {cargando ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando pendientes...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.seguimientoId}
          renderItem={renderTarjeta}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refrescando}
              onRefresh={() => void cargarBandeja(true)}
              tintColor={COLORS.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard} testID="bandeja-empty-state">
              <Text style={styles.emptyIcon}>✓</Text>
              <Text style={styles.emptyTitle}>
                ¡Al día! No hay visitantes pendientes de contactar
              </Text>
              <Text style={styles.emptySubtitle}>
                Deslizá hacia abajo para actualizar la lista cuando ingresen
                nuevos visitantes.
              </Text>
            </View>
          }
        />
      )}

      <RegistrarContactoModal
        visible={seleccionado !== null}
        item={seleccionado}
        onCerrar={() => setSeleccionado(null)}
        onCompletado={manejarContactoCompletado}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  headerBlock: {
    paddingHorizontal: SIZES.screenPadding,
    paddingTop: SIZES.screenPadding,
    paddingBottom: 10
  },
  heading: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  subheading: {
    marginTop: 4,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  bannerWrap: {
    paddingHorizontal: SIZES.screenPadding
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12
  },
  loadingText: {
    fontSize: TYPOGRAPHY.label,
    color: COLORS.textSecondary
  },
  listContent: {
    padding: SIZES.screenPadding,
    gap: SIZES.gapMd,
    flexGrow: 1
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
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    marginBottom: 8
  },
  personaName: {
    flex: 1,
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  daysBadge: {
    backgroundColor: COLORS.warningSoftBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  daysBadgeText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.warningText
  },
  phoneText: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "600",
    color: COLORS.textPrimary,
    marginBottom: 6
  },
  noteText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginBottom: SIZES.gapMd
  },
  quickActions: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12
  },
  quickActionBtn: {
    flex: 1
  },
  registerBtn: {
    width: "100%"
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    padding: 28,
    borderWidth: 1.5,
    borderColor: COLORS.success,
    alignItems: "center"
  },
  emptyIcon: {
    fontSize: 32,
    fontWeight: "800",
    color: COLORS.success,
    marginBottom: 8
  },
  emptyTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary,
    textAlign: "center"
  },
  emptySubtitle: {
    marginTop: 8,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: "center"
  }
});
