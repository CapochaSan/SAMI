import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  CelulaDetalleDto,
  CelulaResumenDto,
  EncuentroCelulaResumenDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import {
  DatosRegistroAsistencia,
  RegistroAsistenciaModal
} from "../../shared/ui/RegistroAsistenciaModal";
import { formatearHorarioCelulaMobile } from "../../shared/utils/fecha-argentina";

function formatearFechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export function CelulasScreen() {
  const [celulas, setCelulas] = useState<CelulaResumenDto[]>([]);
  const [celulaIdActiva, setCelulaIdActiva] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<CelulaDetalleDto | null>(null);
  const [encuentros, setEncuentros] = useState<EncuentroCelulaResumenDto[]>([]);

  const [cargandoLista, setCargandoLista] = useState(true);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [modalAsistencia, setModalAsistencia] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const cargarLista = useCallback(async () => {
    setCargandoLista(true);
    setError(null);
    try {
      const res = await samiApi.listarCelulas();
      setCelulas(res.items ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar tus células en este momento."
      );
    } finally {
      setCargandoLista(false);
    }
  }, []);

  const cargarDetalle = useCallback(async (id: string) => {
    setCargandoDetalle(true);
    setError(null);
    try {
      const [det, encs] = await Promise.all([
        samiApi.obtenerDetalleCelula(id),
        samiApi.listarEncuentrosCelula(id).catch(() => ({ total: 0, items: [] }))
      ]);
      setDetalle(det);
      setEncuentros(encs.items ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el detalle de la célula."
      );
    } finally {
      setCargandoDetalle(false);
    }
  }, []);

  useEffect(() => {
    void cargarLista();
  }, [cargarLista]);

  useEffect(() => {
    if (celulaIdActiva) {
      void cargarDetalle(celulaIdActiva);
    } else {
      setDetalle(null);
      setEncuentros([]);
    }
  }, [celulaIdActiva, cargarDetalle]);

  const todosIntegrantes = useMemo(() => {
    if (!detalle) return [];
    return [
      ...detalle.encargadosDetalle.map((i) => ({
        ...i,
        rolLabel: "Encargado"
      })),
      ...detalle.asistentesDetalle.map((i) => ({
        ...i,
        rolLabel: "Asistente"
      }))
    ];
  }, [detalle]);

  const handleGuardarEncuentro = async (datos: DatosRegistroAsistencia) => {
    if (!detalle) return;
    await samiApi.crearEncuentroCelula(detalle.id, {
      fecha: datos.fecha,
      tema: datos.tema,
      lugar: detalle.lugar || "",
      notasGenerales: datos.notas,
      presentesIds: datos.presentesIds
    });
    setModalAsistencia(false);
    setFeedback("Encuentro y asistencia guardados correctamente.");
    await cargarDetalle(detalle.id);
  };

  if (celulaIdActiva) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
      >
        <Pressable
          testID="celula-volver-btn"
          accessibilityRole="button"
          onPress={() => {
            setCelulaIdActiva(null);
            setFeedback(null);
          }}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>← Volver a Células</Text>
        </Pressable>

        {error ? <AlertBanner tone="error" message={error} /> : null}
        {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

        {cargandoDetalle || !detalle ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Cargando célula...</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.screenTitle}>{detalle.nombre}</Text>
              <Text style={styles.metaText}>
                {formatearHorarioCelulaMobile(
                  detalle.diaSemana,
                  detalle.horario,
                  detalle.frecuencia
                )}
              </Text>
              <Text style={styles.metaText}>
                Lugar: {detalle.lugar || "A confirmar"}
              </Text>
              <Text style={styles.metaText}>
                Encargados:{" "}
                {detalle.encargados.length > 0
                  ? detalle.encargados.map((e) => e.nombreCompleto).join(", ")
                  : "Sin asignar"}
              </Text>

              {(() => {
                const ultimoRec =
                  (
                    detalle as CelulaDetalleDto & {
                      ultimoRecordatorioAt?: string | null;
                    }
                  ).ultimoRecordatorioAt ?? null;
                const enCooldown = Boolean(
                  ultimoRec &&
                    Date.now() - new Date(ultimoRec).getTime() <
                      24 * 60 * 60 * 1000
                );
                const horaHoy =
                  ultimoRec && enCooldown
                    ? new Intl.DateTimeFormat("es-AR", {
                        timeZone: "America/Argentina/Cordoba",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false
                      }).format(new Date(ultimoRec))
                    : null;
                return enCooldown && horaHoy ? (
                  <View style={styles.ctaWrapper}>
                    <AccessibleButton
                      label={`Recordado hoy ${horaHoy}`}
                      variant="outline"
                      disabled
                      onPress={() => undefined}
                    />
                  </View>
                ) : null;
              })()}

              {detalle.puedeGestionar !== false ? (
                <View style={styles.ctaWrapper}>
                  <AccessibleButton
                    testID="celula-nuevo-encuentro-btn"
                    label="+ Nuevo Encuentro / Pasar Lista"
                    variant="primary"
                    onPress={() => setModalAsistencia(true)}
                  />
                </View>
              ) : null}
            </View>

            <Text style={styles.sectionTitle}>
              Integrantes ({todosIntegrantes.length})
            </Text>
            {todosIntegrantes.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.metaText}>
                  Todavía no hay integrantes cargados en esta célula.
                </Text>
              </View>
            ) : (
              todosIntegrantes.map((persona) => (
                <View key={persona.personaId} style={styles.memberRow}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {persona.nombreCompleto}
                    </Text>
                    <Text style={styles.memberRole}>
                      {persona.rolLabel}
                      {persona.telefono ? ` · ${persona.telefono}` : ""}
                    </Text>
                  </View>
                  {persona.telefono ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        void Linking.openURL(`tel:${persona.telefono}`)
                      }
                      style={styles.callBtn}
                    >
                      <Text style={styles.callBtnText}>Llamar</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))
            )}

            <Text style={styles.sectionTitle}>
              Encuentros recientes ({encuentros.length})
            </Text>
            {encuentros.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.metaText}>
                  Todavía no se registraron encuentros en esta célula.
                </Text>
              </View>
            ) : (
              encuentros.slice(0, 15).map((enc) => (
                <View key={enc.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{enc.tema}</Text>
                    <Text style={styles.badge}>
                      {enc.totalPresentes}/{enc.totalIntegrantes}
                    </Text>
                  </View>
                  <Text style={styles.metaText}>
                    {formatearFechaCorta(enc.fecha)}
                    {enc.lugar ? ` · ${enc.lugar}` : ""}
                  </Text>
                  {enc.notasGenerales ? (
                    <Text style={styles.notesText}>{enc.notasGenerales}</Text>
                  ) : null}
                </View>
              ))
            )}

            <RegistroAsistenciaModal
              visible={modalAsistencia}
              modo="CELULA"
              tituloContexto={detalle.nombre}
              integrantes={todosIntegrantes.map((i) => ({
                personaId: i.personaId,
                nombreCompleto: i.nombreCompleto,
                rolLabel: i.rolLabel
              }))}
              onClose={() => setModalAsistencia(false)}
              onSubmit={handleGuardarEncuentro}
            />
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <Text style={styles.screenTitle}>Células</Text>
      <Text style={styles.screenSubtitle}>
        Tocá una célula para ver integrantes, encuentros y pasar lista.
      </Text>

      {error ? <AlertBanner tone="error" message={error} /> : null}
      {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

      {cargandoLista ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando células...</Text>
        </View>
      ) : celulas.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.metaText}>
            No tenés células activas asignadas en este momento.
          </Text>
        </View>
      ) : (
        celulas.map((celula) => (
          <Pressable
            key={celula.id}
            testID={`celula-card-${celula.id}`}
            accessibilityRole="button"
            onPress={() => setCelulaIdActiva(celula.id)}
            style={styles.card}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{celula.nombre}</Text>
              <Text style={styles.badge}>
                {celula.totalAsistentes + celula.totalEncargados} pers.
              </Text>
            </View>
            <Text style={styles.metaText}>
              {formatearHorarioCelulaMobile(
                celula.diaSemana,
                celula.horario,
                celula.frecuencia
              )}
            </Text>
            <Text style={styles.metaText}>
              Lugar: {celula.lugar || "A confirmar"}
            </Text>
            <Text style={styles.metaText}>
              Encargados:{" "}
              {celula.encargados.length > 0
                ? celula.encargados.map((e) => e.nombreCompleto).join(", ")
                : "Sin asignar"}
            </Text>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  contentContainer: {
    padding: SIZES.screenPadding,
    paddingBottom: 36
  },
  screenTitle: {
    fontSize: TYPOGRAPHY.heading,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  screenSubtitle: {
    marginTop: 4,
    marginBottom: SIZES.gapMd,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  backButton: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
    marginBottom: 10
  },
  backButtonText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  loadingBox: {
    padding: 32,
    alignItems: "center"
  },
  loadingText: {
    marginTop: 10,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    marginBottom: SIZES.gapMd
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 6
  },
  cardTitle: {
    flex: 1,
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  badge: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoftBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  metaText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 4
  },
  notesText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    marginTop: 8
  },
  ctaWrapper: {
    marginTop: SIZES.gapMd
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginTop: 4,
    marginBottom: 10
  },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    minHeight: 58,
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 10
  },
  memberInfo: {
    flex: 1
  },
  memberName: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  memberRole: {
    fontSize: 15,
    color: COLORS.textSecondary,
    marginTop: 2
  },
  callBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoftBg,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    justifyContent: "center",
    alignItems: "center"
  },
  callBtnText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  }
});
