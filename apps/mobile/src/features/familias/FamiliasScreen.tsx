import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  FamiliaIntegranteMobileDto,
  FamiliaItemMobileDto,
  PersonaResumenMobileDto,
  RolFamiliarDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";

const ETIQUETA_ROL_FAMILIAR: Record<RolFamiliarDto, string> = {
  PADRE: "Padre",
  MADRE: "Madre",
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  HIJO: "Hijo/a",
  INTEGRANTE: "Integrante"
};

const ROLES_FAMILIARES: RolFamiliarDto[] = [
  "PADRE",
  "MADRE",
  "ESPOSO",
  "ESPOSA",
  "HIJO",
  "INTEGRANTE"
];

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function FamiliasScreen() {
  const [familias, setFamilias] = useState<FamiliaItemMobileDto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [familiaActivaId, setFamiliaActivaId] = useState<string | null>(null);
  const [fichaIntegrante, setFichaIntegrante] =
    useState<FamiliaIntegranteMobileDto | null>(null);

  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [feedback, setFeedback] = useState<{
    tipo: "success" | "error" | "info";
    mensaje: string;
  } | null>(null);

  // Modal para sumar integrante
  const [modalSumar, setModalSumar] = useState(false);
  const [personasDisponibles, setPersonasDisponibles] = useState<
    PersonaResumenMobileDto[]
  >([]);
  const [cargandoPersonas, setCargandoPersonas] = useState(false);
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [personaSeleccionadaId, setPersonaSeleccionadaId] = useState<
    string | null
  >(null);
  const [rolSeleccionado, setRolSeleccionado] =
    useState<RolFamiliarDto>("INTEGRANTE");

  const cargarFamilias = useCallback(async () => {
    setCargando(true);
    setFeedback(null);
    try {
      const res = await samiApi.listarFamilias();
      setFamilias(res.items);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos cargar los grupos familiares.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarFamilias();
  }, [cargarFamilias]);

  const familiasFiltradas = useMemo(() => {
    const q = normalizarTexto(busqueda);
    if (!q) return familias;
    return familias.filter((f) => {
      if (normalizarTexto(f.apellidoFamilia).includes(q)) return true;
      return f.integrantes.some((i) =>
        normalizarTexto(i.nombreCompleto).includes(q)
      );
    });
  }, [familias, busqueda]);

  const familiaActiva = useMemo(
    () => familias.find((f) => f.id === familiaActivaId) ?? null,
    [familias, familiaActivaId]
  );

  const abrirModalSumar = async () => {
    setModalSumar(true);
    setBusquedaPersona("");
    setPersonaSeleccionadaId(null);
    setRolSeleccionado("INTEGRANTE");
    setCargandoPersonas(true);
    try {
      const res = await samiApi.listarPersonas();
      setPersonasDisponibles(res.items);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos cargar el directorio de personas.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setCargandoPersonas(false);
    }
  };

  const personasFiltradasModal = useMemo(() => {
    const yaEnFamilia = new Set(
      (familiaActiva?.integrantes ?? []).map((i) => i.personaId)
    );
    const q = normalizarTexto(busquedaPersona);
    return personasDisponibles
      .filter((p) => !yaEnFamilia.has(p.id))
      .filter((p) => !q || normalizarTexto(p.nombreCompleto).includes(q))
      .slice(0, 30);
  }, [personasDisponibles, familiaActiva, busquedaPersona]);

  const confirmarSumarIntegrante = async () => {
    if (!familiaActiva || !personaSeleccionadaId) return;
    setProcesando(true);
    setFeedback(null);
    try {
      const res = await samiApi.agregarIntegrantesFamilia(familiaActiva.id, {
        integrantes: [
          {
            personaId: personaSeleccionadaId,
            rolFamiliar: rolSeleccionado
          }
        ],
        moverSiEstabaEnOtraFamilia: true
      });
      if (res.familia) {
        setFamilias((prev) =>
          prev.map((f) => (f.id === res.familia!.id ? res.familia! : f))
        );
      } else {
        await cargarFamilias();
      }
      setModalSumar(false);
      setFeedback({
        tipo: "success",
        mensaje: res.mensaje || "Integrante sumado al grupo familiar."
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos sumar el integrante a la familia.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setProcesando(false);
    }
  };

  const ejecutarDesvincular = async (integrante: FamiliaIntegranteMobileDto) => {
    if (!familiaActiva) return;
    setProcesando(true);
    setFeedback(null);
    try {
      await samiApi.quitarIntegranteFamilia(
        familiaActiva.id,
        integrante.personaId
      );
      setFamilias((prev) =>
        prev.map((f) =>
          f.id === familiaActiva.id
            ? {
                ...f,
                integrantes: f.integrantes.filter(
                  (i) => i.personaId !== integrante.personaId
                )
              }
            : f
        )
      );
      setFeedback({
        tipo: "success",
        mensaje: `${integrante.nombreCompleto} fue desvinculado del grupo familiar.`
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos desvincular al integrante.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setProcesando(false);
    }
  };

  const solicitarDesvincular = (integrante: FamiliaIntegranteMobileDto) => {
    if (typeof Alert?.alert === "function") {
      Alert.alert(
        "Desvincular integrante",
        `¿Querés quitar a ${integrante.nombreCompleto} de esta familia?`,
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Desvincular",
            style: "destructive",
            onPress: () => {
              void ejecutarDesvincular(integrante);
            }
          }
        ]
      );
      return;
    }
    void ejecutarDesvincular(integrante);
  };

  if (familiaActiva) {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Pressable
          onPress={() => setFamiliaActivaId(null)}
          style={styles.backButton}
          accessibilityRole="button"
        >
          <Text style={styles.backButtonText}>‹ Volver a Familias</Text>
        </Pressable>

        <View style={styles.headerRow}>
          <View style={styles.headerTextos}>
            <Text style={styles.title}>
              Familia {familiaActiva.apellidoFamilia}
            </Text>
            <Text style={styles.subtitle}>
              {familiaActiva.integrantes.length} integrantes vinculados
            </Text>
          </View>
          <Pressable
            onPress={() => void abrirModalSumar()}
            style={styles.addBtn}
            accessibilityRole="button"
          >
            <Text style={styles.addBtnText}>+ Sumar</Text>
          </Pressable>
        </View>

        {feedback ? (
          <AlertBanner tone={feedback.tipo} message={feedback.mensaje} />
        ) : null}

        {familiaActiva.integrantes.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              Esta familia todavía no tiene integrantes vinculados.
            </Text>
          </View>
        ) : (
          familiaActiva.integrantes.map((integrante) => (
            <View key={integrante.personaId} style={styles.memberCard}>
              <Pressable
                onPress={() => setFichaIntegrante(integrante)}
                style={styles.memberInfo}
              >
                <View style={styles.memberTopRow}>
                  <Text style={styles.memberName}>
                    {integrante.nombreCompleto}
                  </Text>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleBadgeText}>
                      {ETIQUETA_ROL_FAMILIAR[integrante.rolFamiliar]}
                    </Text>
                  </View>
                </View>
                <Text style={styles.memberMeta}>
                  {integrante.edad !== null ? `${integrante.edad} años · ` : ""}
                  Tocar para ver ficha
                </Text>
              </Pressable>

              <Pressable
                onPress={() => solicitarDesvincular(integrante)}
                disabled={procesando}
                style={styles.unlinkBtn}
                accessibilityLabel={`Desvincular a ${integrante.nombreCompleto}`}
              >
                <Text style={styles.unlinkBtnText}>Desvincular</Text>
              </Pressable>
            </View>
          ))
        )}

        {/* Modal Ficha rápida de persona (sin datos RN-06) */}
        <Modal
          visible={Boolean(fichaIntegrante)}
          animationType="slide"
          transparent
          onRequestClose={() => setFichaIntegrante(null)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {fichaIntegrante?.nombreCompleto ?? ""}
                </Text>
                <Pressable
                  onPress={() => setFichaIntegrante(null)}
                  style={styles.modalCloseBtn}
                >
                  <Text style={styles.modalCloseText}>✕</Text>
                </Pressable>
              </View>

              {fichaIntegrante ? (
                <>
                  <Text style={styles.fichaLine}>
                    Vínculo:{" "}
                    {ETIQUETA_ROL_FAMILIAR[fichaIntegrante.rolFamiliar]}
                  </Text>
                  <Text style={styles.fichaLine}>
                    Estado: {fichaIntegrante.estado.replaceAll("_", " ")}
                  </Text>
                  {fichaIntegrante.edad !== null ? (
                    <Text style={styles.fichaLine}>
                      Edad: {fichaIntegrante.edad} años
                    </Text>
                  ) : null}
                  {fichaIntegrante.telefono ? (
                    <AccessibleButton
                      label={`Llamar (${fichaIntegrante.telefono})`}
                      onPress={() =>
                        void Linking.openURL(`tel:${fichaIntegrante.telefono}`)
                      }
                    />
                  ) : (
                    <Text style={styles.emptyText}>
                      Sin teléfono registrado.
                    </Text>
                  )}
                </>
              ) : null}
            </View>
          </View>
        </Modal>

        {/* Modal Sumar integrante */}
        <Modal
          visible={modalSumar}
          animationType="slide"
          transparent
          onRequestClose={() => setModalSumar(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Sumar a la familia</Text>
                <Pressable
                  onPress={() => setModalSumar(false)}
                  style={styles.modalCloseBtn}
                >
                  <Text style={styles.modalCloseText}>✕</Text>
                </Pressable>
              </View>

              <TextInput
                value={busquedaPersona}
                onChangeText={setBusquedaPersona}
                placeholder="Buscar persona por nombre o apellido..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.searchInput}
              />

              <Text style={styles.sectionLabel}>Vínculo familiar</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsRow}
              >
                {ROLES_FAMILIARES.map((rol) => {
                  const activo = rolSeleccionado === rol;
                  return (
                    <Pressable
                      key={rol}
                      onPress={() => setRolSeleccionado(rol)}
                      style={[styles.chip, activo ? styles.chipActive : null]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          activo ? styles.chipTextActive : null
                        ]}
                      >
                        {ETIQUETA_ROL_FAMILIAR[rol]}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {cargandoPersonas ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <ScrollView style={styles.personasList}>
                  {personasFiltradasModal.map((p) => {
                    const seleccionada = personaSeleccionadaId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setPersonaSeleccionadaId(p.id)}
                        style={[
                          styles.personaRow,
                          seleccionada ? styles.personaRowSelected : null
                        ]}
                      >
                        <Text
                          style={[
                            styles.personaRowText,
                            seleccionada ? styles.personaRowTextSelected : null
                          ]}
                        >
                          {p.nombreCompleto}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              <AccessibleButton
                label="Sumar a la familia"
                loading={procesando}
                disabled={!personaSeleccionadaId}
                onPress={() => void confirmarSumarIntegrante()}
              />
            </View>
          </View>
        </Modal>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextos}>
          <Text style={styles.title}>Familias</Text>
          <Text style={styles.subtitle}>
            Grupos familiares e integrantes vinculados
          </Text>
        </View>
      </View>

      <TextInput
        value={busqueda}
        onChangeText={setBusqueda}
        placeholder="Buscar por apellido o integrante..."
        placeholderTextColor={COLORS.textMuted}
        style={styles.searchInput}
      />

      {feedback ? (
        <AlertBanner tone={feedback.tipo} message={feedback.mensaje} />
      ) : null}

      {cargando ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : familiasFiltradas.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No se encontraron grupos familiares con esa búsqueda.
          </Text>
        </View>
      ) : (
        familiasFiltradas.map((f) => {
          const resumen = f.integrantes
            .slice(0, 3)
            .map((i) => i.nombreCompleto)
            .join(", ");
          const extra =
            f.integrantes.length > 3
              ? ` y ${f.integrantes.length - 3} más`
              : "";
          return (
            <Pressable
              key={f.id}
              onPress={() => setFamiliaActivaId(f.id)}
              style={styles.familyCard}
            >
              <View style={styles.familyTopRow}>
                <Text style={styles.familyTitle}>
                  Familia {f.apellidoFamilia}
                </Text>
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>
                    {f.integrantes.length}{" "}
                    {f.integrantes.length === 1 ? "integrante" : "integrantes"}
                  </Text>
                </View>
              </View>
              <Text style={styles.familySummary}>
                {resumen ? `${resumen}${extra}` : "Sin integrantes vinculados"}
              </Text>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
    paddingBottom: 28
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  headerTextos: {
    flex: 1,
    gap: 2
  },
  title: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "800",
    color: COLORS.textPrimary
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary
  },
  searchInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    paddingHorizontal: 14,
    minHeight: SIZES.minTouchHeight,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textPrimary
  },
  familyCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
    gap: 6
  },
  familyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  familyTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary,
    flex: 1
  },
  countBadge: {
    backgroundColor: COLORS.primarySoftBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary
  },
  familySummary: {
    fontSize: 14,
    color: COLORS.textSecondary
  },
  backButton: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingRight: 12
  },
  backButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.primary
  },
  addBtn: {
    minHeight: SIZES.minTouchHeight,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  addBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.white
  },
  memberCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
    gap: 10
  },
  memberInfo: {
    gap: 4
  },
  memberTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  memberName: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "800",
    color: COLORS.textPrimary,
    flex: 1
  },
  roleBadge: {
    backgroundColor: COLORS.primarySoftBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary
  },
  memberMeta: {
    fontSize: 13,
    color: COLORS.textMuted
  },
  unlinkBtn: {
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerSoftBg,
    alignItems: "center",
    justifyContent: "center"
  },
  unlinkBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.danger
  },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 16
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.textSecondary
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "flex-end"
  },
  modalCard: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    gap: 12,
    maxHeight: "85%"
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary,
    flex: 1
  },
  modalCloseBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center"
  },
  modalCloseText: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  fichaLine: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textPrimary
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card,
    alignItems: "center",
    justifyContent: "center"
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  chipTextActive: {
    color: COLORS.white
  },
  personasList: {
    maxHeight: 200
  },
  personaRow: {
    minHeight: 46,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    marginBottom: 6
  },
  personaRowSelected: {
    backgroundColor: COLORS.primarySoftBg,
    borderColor: COLORS.primary
  },
  personaRowText: {
    fontSize: 15,
    fontWeight: "600",
    color: COLORS.textPrimary
  },
  personaRowTextSelected: {
    color: COLORS.primary,
    fontWeight: "800"
  }
});
