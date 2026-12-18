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
  EncuentroSubgrupoDto,
  MinisterioResumenMobileDto,
  SubgrupoDetalleDto,
  SubgrupoResumenDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import {
  DatosRegistroAsistencia,
  RegistroAsistenciaModal
} from "../../shared/ui/RegistroAsistenciaModal";

interface ClaseConMinisterio {
  ministerio: MinisterioResumenMobileDto;
  subgrupo: SubgrupoResumenDto;
}

function formatearFechaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export function ClasesScreen() {
  const [clases, setClases] = useState<ClaseConMinisterio[]>([]);
  const [seleccionada, setSeleccionada] = useState<{
    ministerioId: string;
    ministerioNombre: string;
    subgrupoId: string;
  } | null>(null);
  const [detalle, setDetalle] = useState<SubgrupoDetalleDto | null>(null);
  const [encuentros, setEncuentros] = useState<EncuentroSubgrupoDto[]>([]);

  const [cargandoLista, setCargandoLista] = useState(true);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [modalAsistencia, setModalAsistencia] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const cargarClases = useCallback(async () => {
    setCargandoLista(true);
    setError(null);
    try {
      const resMin = await samiApi.listarMinisterios();
      const conSubgrupos = (resMin.items ?? []).filter(
        (m) => m.admiteSubgrupos === true
      );

      const listas = await Promise.all(
        conSubgrupos.map(async (m) => {
          try {
            const resSub = await samiApi.listarSubgruposMinisterio(m.id);
            return (resSub.items ?? []).map((sg) => ({
              ministerio: m,
              subgrupo: sg
            }));
          } catch {
            return [];
          }
        })
      );

      setClases(listas.flat());
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar las clases de Escuela Bíblica."
      );
    } finally {
      setCargandoLista(false);
    }
  }, []);

  const cargarDetalle = useCallback(
    async (ministerioId: string, subgrupoId: string) => {
      setCargandoDetalle(true);
      setError(null);
      try {
        const [det, encs] = await Promise.all([
          samiApi.obtenerDetalleSubgrupo(ministerioId, subgrupoId),
          samiApi
            .listarEncuentrosSubgrupo(ministerioId, subgrupoId)
            .catch(() => ({ total: 0, items: [] }))
        ]);
        setDetalle(det);
        setEncuentros(encs.items ?? []);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el detalle de esta clase."
        );
      } finally {
        setCargandoDetalle(false);
      }
    },
    []
  );

  useEffect(() => {
    void cargarClases();
  }, [cargarClases]);

  useEffect(() => {
    if (seleccionada) {
      void cargarDetalle(seleccionada.ministerioId, seleccionada.subgrupoId);
    } else {
      setDetalle(null);
      setEncuentros([]);
    }
  }, [seleccionada, cargarDetalle]);

  const todosIntegrantes = useMemo(() => {
    if (!detalle) return [];
    return [
      ...detalle.encargados.map((i) => ({ ...i, rolLabel: "Encargado" })),
      ...detalle.maestros.map((i) => ({ ...i, rolLabel: "Maestro" })),
      ...detalle.alumnos.map((i) => ({ ...i, rolLabel: "Alumno" }))
    ];
  }, [detalle]);

  const handleGuardarClase = async (datos: DatosRegistroAsistencia) => {
    if (!seleccionada || !detalle) return;
    const presentesSet = new Set(datos.presentesIds);
    await samiApi.crearEncuentroSubgrupo(
      seleccionada.ministerioId,
      seleccionada.subgrupoId,
      {
        fecha: datos.fecha,
        temaBiblico: datos.temaBiblico,
        notaGeneral: datos.notas,
        asistencias: todosIntegrantes.map((i) => ({
          personaId: i.personaId,
          presente: presentesSet.has(i.personaId)
        }))
      }
    );
    setModalAsistencia(false);
    setFeedback("Clase y asistencia guardadas correctamente.");
    await cargarDetalle(seleccionada.ministerioId, seleccionada.subgrupoId);
  };

  if (seleccionada) {
    return (
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
      >
        <Pressable
          testID="clase-volver-btn"
          accessibilityRole="button"
          onPress={() => {
            setSeleccionada(null);
            setFeedback(null);
          }}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>← Volver a Clases</Text>
        </Pressable>

        {error ? <AlertBanner tone="error" message={error} /> : null}
        {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

        {cargandoDetalle || !detalle ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Cargando clase...</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.badgeMinistry}>
                {seleccionada.ministerioNombre}
              </Text>
              <Text style={styles.screenTitle}>{detalle.nombre}</Text>
              {detalle.espacioComunNombre || detalle.lugarLibre ? (
                <Text style={styles.metaText}>
                  Aula / Lugar:{" "}
                  {detalle.espacioComunNombre ?? detalle.lugarLibre}
                </Text>
              ) : null}
              {detalle.ultimoTemaBiblico ? (
                <Text style={styles.metaText}>
                  Último tema: {detalle.ultimoTemaBiblico}
                </Text>
              ) : null}

              {detalle.puedeRegistrarEncuentro ? (
                <View style={styles.ctaWrapper}>
                  <AccessibleButton
                    testID="clase-nuevo-encuentro-btn"
                    label="+ Registrar Clase / Pasar Lista"
                    variant="primary"
                    onPress={() => setModalAsistencia(true)}
                  />
                </View>
              ) : null}
            </View>

            <Text style={styles.sectionTitle}>
              Integrantes ({todosIntegrantes.length})
            </Text>
            {todosIntegrantes.map((persona) => (
              <View key={persona.id} style={styles.memberRow}>
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName}>
                    {persona.nombreCompleto}
                  </Text>
                  <Text style={styles.memberRole}>
                    {persona.rolLabel}
                    {persona.edad !== null ? ` · ${persona.edad} años` : ""}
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
            ))}

            <Text style={styles.sectionTitle}>
              Clases registradas ({encuentros.length})
            </Text>
            {encuentros.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.metaText}>
                  Todavía no hay clases registradas en este subgrupo.
                </Text>
              </View>
            ) : (
              encuentros.slice(0, 15).map((enc) => (
                <View key={enc.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>
                      {enc.temaBiblico || "Clase sin tema especificado"}
                    </Text>
                    <Text style={styles.badge}>
                      {enc.totalPresentes}/{enc.totalAsistencias}
                    </Text>
                  </View>
                  <Text style={styles.metaText}>
                    {formatearFechaCorta(enc.fecha)} ·{" "}
                    {enc.porcentajeAsistencia}% asistencia
                  </Text>
                  {enc.notaGeneral ? (
                    <Text style={styles.notesText}>{enc.notaGeneral}</Text>
                  ) : null}
                </View>
              ))
            )}

            <RegistroAsistenciaModal
              visible={modalAsistencia}
              modo="CLASE"
              tituloContexto={detalle.nombre}
              integrantes={todosIntegrantes.map((i) => ({
                personaId: i.personaId,
                nombreCompleto: i.nombreCompleto,
                rolLabel: i.rolLabel
              }))}
              onClose={() => setModalAsistencia(false)}
              onSubmit={handleGuardarClase}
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
      <Text style={styles.screenTitle}>Clases · Escuela Bíblica</Text>
      <Text style={styles.screenSubtitle}>
        Subgrupos donde participás como encargado o maestro.
      </Text>

      {error ? <AlertBanner tone="error" message={error} /> : null}
      {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

      {cargandoLista ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando clases...</Text>
        </View>
      ) : clases.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.metaText}>
            No tenés clases asignadas en ministerios con Escuela Bíblica.
          </Text>
        </View>
      ) : (
        clases.map(({ ministerio, subgrupo }) => (
          <Pressable
            key={subgrupo.id}
            testID={`clase-card-${subgrupo.id}`}
            accessibilityRole="button"
            onPress={() =>
              setSeleccionada({
                ministerioId: ministerio.id,
                ministerioNombre: ministerio.nombre,
                subgrupoId: subgrupo.id
              })
            }
            style={styles.card}
          >
            <Text style={styles.badgeMinistry}>{ministerio.nombre}</Text>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{subgrupo.nombre}</Text>
              <Text style={styles.badge}>{subgrupo.totalAlumnos} alumnos</Text>
            </View>
            <Text style={styles.metaText}>
              Aula / Lugar:{" "}
              {subgrupo.espacioComunNombre ??
                subgrupo.lugarLibre ??
                "A definir"}
            </Text>
            {subgrupo.ultimoTemaBiblico ? (
              <Text style={styles.metaText}>
                Último tema: {subgrupo.ultimoTemaBiblico}
              </Text>
            ) : null}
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
  badgeMinistry: {
    alignSelf: "flex-start",
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoftBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 6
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
