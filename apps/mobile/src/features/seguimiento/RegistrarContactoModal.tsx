import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import {
  RegistrarContactoPayload,
  samiApi
} from "../../shared/api/sami-api";
import {
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  ContactoFormSchema,
  RegistrarContactoOperativoOutput
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AccessibleInput } from "../../shared/ui/AccessibleInput";
import { AlertBanner } from "../../shared/ui/AlertBanner";

interface OpcionMedio {
  id: string;
  label: string;
  icon: string;
  canalApi: CanalContactoOperativoDto;
}

const MEDIOS_CONTACTO: readonly OpcionMedio[] = [
  { id: "llamada", label: "Llamada", icon: "☎", canalApi: "LLAMADA" },
  { id: "whatsapp", label: "WhatsApp", icon: "💬", canalApi: "MENSAJE" },
  {
    id: "visita",
    label: "Visita personal",
    icon: "🏠",
    canalApi: "VISITA_PRESENCIAL"
  }
];

export interface RegistrarContactoModalProps {
  visible: boolean;
  item: BandejaSeguimientoItemDto | null;
  onCerrar: () => void;
  onCompletado: (resultado: RegistrarContactoOperativoOutput) => void;
  onSubmitContacto?: (
    payload: RegistrarContactoPayload
  ) => Promise<RegistrarContactoOperativoOutput>;
}

export function RegistrarContactoModal({
  visible,
  item,
  onCerrar,
  onCompletado,
  onSubmitContacto
}: RegistrarContactoModalProps) {
  const [medioId, setMedioId] = useState<string>("llamada");
  const [nota, setNota] = useState("");
  const [confirmarRecurrente, setConfirmarRecurrente] = useState(false);
  const [errorNota, setErrorNota] = useState<string | null>(null);
  const [errorApi, setErrorApi] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (!item) {
    return null;
  }

  const medioSeleccionado =
    MEDIOS_CONTACTO.find((m) => m.id === medioId) ?? MEDIOS_CONTACTO[0]!;

  function reiniciarYCerrar() {
    setMedioId("llamada");
    setNota("");
    setConfirmarRecurrente(false);
    setErrorNota(null);
    setErrorApi(null);
    onCerrar();
  }

  async function manejarConfirmar() {
    if (!item) return;
    setErrorApi(null);

    const validacion = ContactoFormSchema.safeParse({
      canalContacto: medioSeleccionado.canalApi,
      nota,
      confirmarAsistenteRecurrente: confirmarRecurrente
    });

    if (!validacion.success) {
      setErrorNota(
        validacion.error.issues[0]?.message ??
          "Por favor, escribí una nota breve sobre el contacto."
      );
      return;
    }

    setErrorNota(null);
    setGuardando(true);

    try {
      const ejecutar = onSubmitContacto ?? samiApi.registrarContactoOperativo;
      const resultado = await ejecutar({
        personaId: item.personaId,
        seguimientoPendienteId: item.seguimientoId,
        canalContacto: validacion.data.canalContacto,
        nota: validacion.data.nota,
        confirmarAsistenteRecurrente:
          validacion.data.confirmarAsistenteRecurrente
      });

      setMedioId("llamada");
      setNota("");
      setConfirmarRecurrente(false);
      onCompletado(resultado);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorApi({
          message: error.message,
          detail: error.detail || undefined
        });
      } else {
        setErrorApi({
          message: "No pudimos registrar el contacto en este momento.",
          detail: "Por favor, intentá nuevamente."
        });
      }
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={reiniciarYCerrar}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>Registrar Contacto</Text>
        <Text style={styles.personaTitle}>{item.personaNombreCompleto}</Text>
        <Text style={styles.personaSubtitle}>{item.personaTelefono}</Text>

        {errorApi ? (
          <AlertBanner
            tone="error"
            message={errorApi.message}
            detail={errorApi.detail}
          />
        ) : null}

        <Text style={styles.sectionLabel}>¿Cómo te comunicaste?</Text>
        <View style={styles.medioGrid}>
          {MEDIOS_CONTACTO.map((opcion) => {
            const seleccionado = opcion.id === medioId;
            return (
              <Pressable
                key={opcion.id}
                accessibilityRole="button"
                accessibilityState={{ selected: seleccionado }}
                onPress={() => setMedioId(opcion.id)}
                style={[
                  styles.medioButton,
                  seleccionado ? styles.medioButtonSelected : null
                ]}
                testID={`contacto-medio-${opcion.id}`}
              >
                <Text
                  style={[
                    styles.medioButtonText,
                    seleccionado ? styles.medioButtonTextSelected : null
                  ]}
                >
                  {opcion.icon} {opcion.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <AccessibleInput
          label="Nota operativa breve *"
          value={nota}
          onChangeText={setNota}
          placeholder="Ej. Conversamos por teléfono, agradeció la llamada y volverá el domingo."
          multiline
          error={errorNota}
          testID="contacto-nota-input"
        />

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: confirmarRecurrente }}
          onPress={() => setConfirmarRecurrente((prev) => !prev)}
          style={styles.switchCard}
          testID="contacto-recurrente-switch"
        >
          <Text style={styles.switchText}>
            Confirmar que ya asiste regularmente (Pasar a Asistente Recurrente)
          </Text>
          <Switch
            value={confirmarRecurrente}
            onValueChange={setConfirmarRecurrente}
            trackColor={{ false: COLORS.border, true: COLORS.success }}
            thumbColor={COLORS.white}
          />
        </Pressable>

        <View style={styles.actions}>
          <AccessibleButton
            label="Confirmar contacto"
            icon="✓"
            variant="success"
            onPress={() => void manejarConfirmar()}
            loading={guardando}
            testID="contacto-confirmar-button"
          />
          <AccessibleButton
            label="Cancelar"
            icon="✕"
            variant="outline"
            onPress={reiniciarYCerrar}
            disabled={guardando}
            testID="contacto-cancelar-button"
          />
        </View>
      </ScrollView>
    </Modal>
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
    color: COLORS.textPrimary
  },
  personaTitle: {
    marginTop: 8,
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.primary
  },
  personaSubtitle: {
    marginTop: 2,
    marginBottom: SIZES.gapMd,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  sectionLabel: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "600",
    color: COLORS.textPrimary,
    marginBottom: 10
  },
  medioGrid: {
    gap: 10,
    marginBottom: SIZES.gapMd
  },
  medioButton: {
    minHeight: SIZES.minTouchHeight,
    borderRadius: SIZES.borderRadius,
    borderWidth: SIZES.inputBorderWidth,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    justifyContent: "center",
    paddingHorizontal: 16
  },
  medioButtonSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoftBg
  },
  medioButtonText: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "600",
    color: COLORS.textPrimary
  },
  medioButtonTextSelected: {
    color: COLORS.primary,
    fontWeight: "700"
  },
  switchCard: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: COLORS.white,
    borderWidth: SIZES.inputBorderWidth,
    borderColor: COLORS.border,
    borderRadius: SIZES.borderRadius,
    padding: 14,
    marginBottom: SIZES.gapLg
  },
  switchText: {
    flex: 1,
    fontSize: TYPOGRAPHY.body,
    fontWeight: "600",
    color: COLORS.textPrimary
  },
  actions: {
    gap: 12
  }
});
