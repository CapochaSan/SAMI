import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { COLORS, SIZES, TYPOGRAPHY } from "../theme/tokens";
import { obtenerFechaHoyArgentinaIso } from "../utils/fecha-argentina";
import { AccessibleButton } from "./AccessibleButton";
import { AccessibleInput } from "./AccessibleInput";
import { AlertBanner } from "./AlertBanner";

export interface IntegranteAsistenciaItem {
  personaId: string;
  nombreCompleto: string;
  rolLabel?: string;
}

export interface DatosRegistroAsistencia {
  fecha: string;
  tema: string;
  temaBiblico: string;
  notas: string;
  presentesIds: string[];
}

export interface RegistroAsistenciaModalProps {
  visible: boolean;
  modo: "CELULA" | "CLASE";
  tituloContexto: string;
  integrantes: IntegranteAsistenciaItem[];
  onClose: () => void;
  onSubmit: (datos: DatosRegistroAsistencia) => Promise<void>;
}

export function RegistroAsistenciaModal({
  visible,
  modo,
  tituloContexto,
  integrantes,
  onClose,
  onSubmit
}: RegistroAsistenciaModalProps) {
  const [fecha, setFecha] = useState(() => obtenerFechaHoyArgentinaIso());
  const [tema, setTema] = useState("");
  const [temaBiblico, setTemaBiblico] = useState("");
  const [notas, setNotas] = useState("");
  const [presentes, setPresentes] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setFecha(obtenerFechaHoyArgentinaIso());
      setTema("");
      setTemaBiblico("");
      setNotas("");
      setPresentes(new Set());
      setError(null);
    }
  }, [visible]);

  const todosPresentes = useMemo(
    () =>
      integrantes.length > 0 &&
      integrantes.every((i) => presentes.has(i.personaId)),
    [integrantes, presentes]
  );

  const togglePersona = (personaId: string) => {
    setPresentes((prev) => {
      const next = new Set(prev);
      if (next.has(personaId)) next.delete(personaId);
      else next.add(personaId);
      return next;
    });
  };

  const toggleTodos = () => {
    if (todosPresentes) {
      setPresentes(new Set());
    } else {
      setPresentes(new Set(integrantes.map((i) => i.personaId)));
    }
  };

  const handleGuardar = async () => {
    setError(null);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha.trim())) {
      setError("Ingresá una fecha válida con formato AAAA-MM-DD.");
      return;
    }
    if (modo === "CELULA" && tema.trim().length < 2) {
      setError("Ingresá el tema del encuentro (al menos 2 caracteres).");
      return;
    }

    setGuardando(true);
    try {
      await onSubmit({
        fecha: fecha.trim(),
        tema: tema.trim(),
        temaBiblico: temaBiblico.trim(),
        notas: notas.trim(),
        presentesIds: [...presentes]
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No pudimos guardar la asistencia en este momento."
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <View style={styles.headerTextBox}>
            <Text style={styles.headerTitle}>
              {modo === "CLASE" ? "Registrar Clase" : "Nuevo Encuentro"}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {tituloContexto}
            </Text>
          </View>
          <Pressable
            testID="asistencia-cerrar-btn"
            accessibilityRole="button"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <Text style={styles.closeBtnText}>Cerrar</Text>
          </Pressable>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
        >
          {error ? <AlertBanner tone="error" message={error} /> : null}

          <AccessibleInput
            testID="asistencia-fecha-input"
            label="Fecha (AAAA-MM-DD)"
            value={fecha}
            onChangeText={setFecha}
            placeholder="2026-12-18"
          />

          {modo === "CLASE" ? (
            <AccessibleInput
              testID="asistencia-tema-biblico-input"
              label="Tema bíblico (opcional)"
              value={temaBiblico}
              onChangeText={setTemaBiblico}
              placeholder="Ej. Las Bienaventuranzas (Mateo 5)"
            />
          ) : (
            <AccessibleInput
              testID="asistencia-tema-input"
              label="Tema del encuentro *"
              value={tema}
              onChangeText={setTema}
              placeholder="Ej. La oración perseverante"
            />
          )}

          <AccessibleInput
            testID="asistencia-notas-input"
            label="Notas de la reunión (opcional)"
            value={notas}
            onChangeText={setNotas}
            multiline
            placeholder="Observaciones, motivos de oración o novedades..."
          />

          <View style={styles.listaHeader}>
            <Text style={styles.listaTitulo}>
              Asistencia ({presentes.size} / {integrantes.length})
            </Text>
            {integrantes.length > 0 ? (
              <Pressable
                testID="asistencia-marcar-todos-btn"
                accessibilityRole="button"
                onPress={toggleTodos}
                style={styles.marcarTodosBtn}
              >
                <Text style={styles.marcarTodosText}>
                  {todosPresentes
                    ? "Desmarcar todos"
                    : "Marcar todos presentes"}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {integrantes.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Todavía no hay integrantes cargados para tomar asistencia.
              </Text>
            </View>
          ) : (
            integrantes.map((item) => {
              const estaPresente = presentes.has(item.personaId);
              return (
                <Pressable
                  key={item.personaId}
                  testID={`asistencia-toggle-${item.personaId}`}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: estaPresente }}
                  onPress={() => togglePersona(item.personaId)}
                  style={[
                    styles.personaRow,
                    estaPresente ? styles.personaRowPresente : null
                  ]}
                >
                  <View style={styles.personaInfo}>
                    <Text style={styles.personaNombre}>
                      {item.nombreCompleto}
                    </Text>
                    {item.rolLabel ? (
                      <Text style={styles.personaRol}>{item.rolLabel}</Text>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.estadoPill,
                      estaPresente
                        ? styles.estadoPillPresente
                        : styles.estadoPillAusente
                    ]}
                  >
                    <Text
                      style={[
                        styles.estadoPillText,
                        estaPresente
                          ? styles.estadoPillTextPresente
                          : styles.estadoPillTextAusente
                      ]}
                    >
                      {estaPresente ? "Presente ✓" : "Ausente"}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          )}
        </ScrollView>

        <View style={styles.stickyFooter}>
          <AccessibleButton
            testID="asistencia-guardar-btn"
            label="Guardar asistencia"
            variant="primary"
            loading={guardando}
            onPress={() => void handleGuardar()}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SIZES.screenPadding,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card
  },
  headerTextBox: {
    flex: 1,
    paddingRight: 10
  },
  headerTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  headerSubtitle: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 2
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 64,
    alignItems: "center",
    justifyContent: "center"
  },
  closeBtnText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  body: {
    flex: 1
  },
  bodyContent: {
    padding: SIZES.screenPadding,
    paddingBottom: 32
  },
  listaHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 6,
    marginBottom: 12
  },
  listaTitulo: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  marcarTodosBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoftBg,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  marcarTodosText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  emptyBox: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding
  },
  emptyText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  personaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card,
    marginBottom: 10
  },
  personaRowPresente: {
    borderColor: COLORS.success,
    backgroundColor: COLORS.successSoftBg
  },
  personaInfo: {
    flex: 1
  },
  personaNombre: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  personaRol: {
    fontSize: 14,
    color: COLORS.textSecondary,
    marginTop: 2
  },
  estadoPill: {
    minHeight: 44,
    minWidth: 110,
    paddingHorizontal: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center"
  },
  estadoPillPresente: {
    backgroundColor: COLORS.success
  },
  estadoPillAusente: {
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.border
  },
  estadoPillText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700"
  },
  estadoPillTextPresente: {
    color: COLORS.white
  },
  estadoPillTextAusente: {
    color: COLORS.textSecondary
  },
  stickyFooter: {
    padding: SIZES.screenPadding,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card
  }
});
