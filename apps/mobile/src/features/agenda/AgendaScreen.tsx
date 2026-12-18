import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  CalendarioAgendaResponseDto,
  CronogramaActividadDto,
  MinisterioResumenMobileDto,
  OcurrenciaCalendarioDto,
  PeriodoRecesoDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import {
  formatearFechaLargaEs,
  formatearMesAnioEs,
  obtenerAnioMesArgentina,
  obtenerFechaHoyArgentinaIso,
  obtenerNombreDiaSemana,
  obtenerRangoMesArgentina
} from "../../shared/utils/fecha-argentina";

type VistaAgenda = "calendario" | "horarios";

const CABECERA_DIAS = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"];

function formatearHora(horaInicio: string): string {
  return `${horaInicio} hs`;
}

function describirFrecuenciaCronograma(c: CronogramaActividadDto): string {
  const dia = obtenerNombreDiaSemana(c.diaSemana);
  if (c.frecuencia === "MENSUAL_ORDINAL" && c.semanaDelMes) {
    return `${c.semanaDelMes}° ${dia.toLowerCase()} del mes · ${c.horaInicio} hs`;
  }
  return `Todos los ${dia.toLowerCase()} · ${c.horaInicio} hs`;
}

async function copiarOCompartirEnlaceIcs(url: string): Promise<"copiado" | "compartido"> {
  try {
    const nav = typeof navigator !== "undefined" ? navigator : undefined;
    if (nav?.clipboard && typeof nav.clipboard.writeText === "function") {
      await nav.clipboard.writeText(url);
      return "copiado";
    }
  } catch {
    // Si clipboard web falla o no está disponible, continuamos con Share nativo.
  }

  await Share.share({
    message: url,
    title: "Enlace de calendario SAMI (.ics)"
  });
  return "compartido";
}

export function AgendaScreen() {
  const hoyIso = useMemo(() => obtenerFechaHoyArgentinaIso(), []);
  const inicialMes = useMemo(() => obtenerAnioMesArgentina(), []);

  const [vista, setVista] = useState<VistaAgenda>("calendario");
  const [anio, setAnio] = useState(inicialMes.anio);
  const [mesIndice, setMesIndice] = useState(inicialMes.mesIndice);
  const [diaSeleccionado, setDiaSeleccionado] = useState<string | null>(hoyIso);
  const [ministerioFiltroId, setMinisterioFiltroId] = useState<string>("");

  const [ministerios, setMinisterios] = useState<MinisterioResumenMobileDto[]>([]);
  const [agenda, setAgenda] = useState<CalendarioAgendaResponseDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal .ics
  const [modalIcsAbierto, setModalIcsAbierto] = useState(false);
  const [urlIcs, setUrlIcs] = useState<string>("");
  const [cargandoIcs, setCargandoIcs] = useState(false);
  const [regenerandoIcs, setRegenerandoIcs] = useState(false);
  const [confirmarRegenerarInline, setConfirmarRegenerarInline] = useState(false);
  const [feedbackIcs, setFeedbackIcs] = useState<{
    tipo: "success" | "error" | "info";
    mensaje: string;
  } | null>(null);

  const rangoMes = useMemo(
    () => obtenerRangoMesArgentina(anio, mesIndice),
    [anio, mesIndice]
  );

  const cargarMinisterios = useCallback(async () => {
    try {
      const res = await samiApi.listarMinisterios();
      setMinisterios(res.items);
    } catch {
      // Si el usuario no tiene lista de ministerios, mantenemos "Toda la iglesia".
    }
  }, []);

  const cargarAgenda = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await samiApi.obtenerCalendarioAgenda({
        desde: rangoMes.desde,
        hasta: rangoMes.hasta,
        ministerioId: ministerioFiltroId || undefined
      });
      setAgenda(data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.detail || err.message);
      } else {
        setError("No pudimos cargar la agenda en este momento.");
      }
    } finally {
      setCargando(false);
    }
  }, [rangoMes.desde, rangoMes.hasta, ministerioFiltroId]);

  useEffect(() => {
    void cargarMinisterios();
  }, [cargarMinisterios]);

  useEffect(() => {
    void cargarAgenda();
  }, [cargarAgenda]);

  const cambiarMes = (delta: number) => {
    let nuevoMes = mesIndice + delta;
    let nuevoAnio = anio;
    if (nuevoMes < 0) {
      nuevoMes = 11;
      nuevoAnio -= 1;
    } else if (nuevoMes > 11) {
      nuevoMes = 0;
      nuevoAnio += 1;
    }
    setAnio(nuevoAnio);
    setMesIndice(nuevoMes);
    setDiaSeleccionado(null);
  };

  const ocurrencias = useMemo(
    () => agenda?.ocurrencias ?? [],
    [agenda?.ocurrencias]
  );

  const diasConActividad = useMemo(() => {
    const set = new Set<string>();
    for (const o of ocurrencias) {
      set.add(o.fecha.slice(0, 10));
    }
    return set;
  }, [ocurrencias]);

  const eventosMostrados: OcurrenciaCalendarioDto[] = useMemo(() => {
    if (diaSeleccionado) {
      return ocurrencias.filter((o) => o.fecha.slice(0, 10) === diaSeleccionado);
    }
    return ocurrencias.filter((o) => o.fecha.slice(0, 10) >= hoyIso);
  }, [ocurrencias, diaSeleccionado, hoyIso]);

  const celdasCalendario = useMemo(() => {
    const celdas: Array<{ dia: number | null; iso: string | null }> = [];
    for (let i = 0; i < rangoMes.primerDiaSemana; i += 1) {
      celdas.push({ dia: null, iso: null });
    }
    const mesPad = String(mesIndice + 1).padStart(2, "0");
    for (let d = 1; d <= rangoMes.diasEnMes; d += 1) {
      const diaPad = String(d).padStart(2, "0");
      celdas.push({ dia: d, iso: `${anio}-${mesPad}-${diaPad}` });
    }
    return celdas;
  }, [anio, mesIndice, rangoMes.diasEnMes, rangoMes.primerDiaSemana]);

  const periodosRecesoActivos: PeriodoRecesoDto[] = useMemo(() => {
    return (agenda?.periodosReceso ?? []).filter(
      (p) => p.fechaFin.slice(0, 10) >= hoyIso
    );
  }, [agenda?.periodosReceso, hoyIso]);

  const abrirModalIcs = async () => {
    setModalIcsAbierto(true);
    setFeedbackIcs(null);
    setConfirmarRegenerarInline(false);
    setCargandoIcs(true);
    try {
      const res = await samiApi.obtenerTokenIcs();
      setUrlIcs(res.url);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos obtener tu enlace .ics.";
      setFeedbackIcs({ tipo: "error", mensaje: msg });
    } finally {
      setCargandoIcs(false);
    }
  };

  const handleCopiarIcs = async () => {
    if (!urlIcs) return;
    try {
      const modo = await copiarOCompartirEnlaceIcs(urlIcs);
      setFeedbackIcs({
        tipo: "success",
        mensaje:
          modo === "copiado"
            ? "Enlace .ics copiado al portapapeles."
            : "Enlace .ics listo para copiar o pegar en tu calendario."
      });
    } catch {
      setFeedbackIcs({
        tipo: "info",
        mensaje: "Mantené presionado el campo de enlace para copiarlo manualmente."
      });
    }
  };

  const ejecutarRegeneracionIcs = async () => {
    setConfirmarRegenerarInline(false);
    setRegenerandoIcs(true);
    setFeedbackIcs(null);
    try {
      const res = await samiApi.regenerarTokenIcs();
      setUrlIcs(res.url);
      setFeedbackIcs({
        tipo: "success",
        mensaje:
          "Enlace regenerado. El enlace anterior dejó de funcionar automáticamente."
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos regenerar el enlace .ics.";
      setFeedbackIcs({ tipo: "error", mensaje: msg });
    } finally {
      setRegenerandoIcs(false);
    }
  };

  const solicitarRegenerarIcs = () => {
    if (typeof Alert?.alert === "function") {
      Alert.alert(
        "Regenerar enlace .ics",
        "El enlace anterior dejará de funcionar en tus calendarios vinculados. ¿Querés generar uno nuevo?",
        [
          { text: "Cancelar", style: "cancel" },
          {
            text: "Regenerar",
            style: "destructive",
            onPress: () => {
              void ejecutarRegeneracionIcs();
            }
          }
        ]
      );
      return;
    }
    setConfirmarRegenerarInline(true);
  };

  const cronogramasGenerales = agenda?.cronogramasGenerales ?? [];
  const cronogramasMinisterios = agenda?.cronogramas ?? [];

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextos}>
          <Text style={styles.title}>Agenda</Text>
          <Text style={styles.subtitle}>
            Actividades de la iglesia y horarios fijos
          </Text>
        </View>
        <Pressable
          onPress={() => void abrirModalIcs()}
          style={styles.icsButton}
          accessibilityRole="button"
          accessibilityLabel="Sincronizar calendario .ics"
        >
          <Text style={styles.icsButtonText}>Sincronizar .ics</Text>
        </Pressable>
      </View>

      {/* Selector superior limpio */}
      <View style={styles.segmented}>
        <Pressable
          onPress={() => setVista("calendario")}
          style={[
            styles.segmentItem,
            vista === "calendario" ? styles.segmentItemActive : null
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              vista === "calendario" ? styles.segmentLabelActive : null
            ]}
          >
            Calendario
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setVista("horarios")}
          style={[
            styles.segmentItem,
            vista === "horarios" ? styles.segmentItemActive : null
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              vista === "horarios" ? styles.segmentLabelActive : null
            ]}
          >
            Horarios fijos
          </Text>
        </Pressable>
      </View>

      {error ? <AlertBanner tone="error" message={error} /> : null}

      {vista === "calendario" ? (
        <>
          {/* Filtro rápido por ministerio */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <Pressable
              onPress={() => setMinisterioFiltroId("")}
              style={[
                styles.chip,
                ministerioFiltroId === "" ? styles.chipActive : null
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  ministerioFiltroId === "" ? styles.chipTextActive : null
                ]}
              >
                Toda la iglesia
              </Text>
            </Pressable>
            {ministerios.map((m) => {
              const activo = ministerioFiltroId === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setMinisterioFiltroId(m.id)}
                  style={[styles.chip, activo ? styles.chipActive : null]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      activo ? styles.chipTextActive : null
                    ]}
                  >
                    {m.nombre}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Calendario mensual compacto */}
          <View style={styles.calendarCard}>
            <View style={styles.monthHeader}>
              <Pressable
                onPress={() => cambiarMes(-1)}
                style={styles.monthNavBtn}
                accessibilityLabel="Mes anterior"
              >
                <Text style={styles.monthNavText}>‹</Text>
              </Pressable>
              <Text style={styles.monthTitle}>
                {formatearMesAnioEs(anio, mesIndice)}
              </Text>
              <Pressable
                onPress={() => cambiarMes(1)}
                style={styles.monthNavBtn}
                accessibilityLabel="Mes siguiente"
              >
                <Text style={styles.monthNavText}>›</Text>
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {CABECERA_DIAS.map((d) => (
                <Text key={d} style={styles.weekDayText}>
                  {d}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {celdasCalendario.map((celda, idx) => {
                if (!celda.dia || !celda.iso) {
                  return <View key={`empty-${idx}`} style={styles.dayCell} />;
                }
                const esHoy = celda.iso === hoyIso;
                const estaSeleccionado = celda.iso === diaSeleccionado;
                const tieneEvento = diasConActividad.has(celda.iso);
                return (
                  <Pressable
                    key={celda.iso}
                    onPress={() =>
                      setDiaSeleccionado((prev) =>
                        prev === celda.iso ? null : celda.iso
                      )
                    }
                    style={[
                      styles.dayCell,
                      esHoy && !estaSeleccionado ? styles.dayCellToday : null,
                      estaSeleccionado ? styles.dayCellSelected : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayNumber,
                        esHoy && !estaSeleccionado
                          ? styles.dayNumberToday
                          : null,
                        estaSeleccionado ? styles.dayNumberSelected : null
                      ]}
                    >
                      {celda.dia}
                    </Text>
                    {tieneEvento ? (
                      <View
                        style={[
                          styles.dot,
                          estaSeleccionado ? styles.dotSelected : null
                        ]}
                      />
                    ) : (
                      <View style={styles.dotPlaceholder} />
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Lista de eventos */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              {diaSeleccionado
                ? formatearFechaLargaEs(diaSeleccionado)
                : "Próximos eventos del mes"}
            </Text>
            {diaSeleccionado ? (
              <Pressable
                onPress={() => setDiaSeleccionado(null)}
                style={styles.clearDayBtn}
              >
                <Text style={styles.clearDayText}>Ver próximos</Text>
              </Pressable>
            ) : null}
          </View>

          {cargando ? (
            <ActivityIndicator size="large" color={COLORS.primary} />
          ) : eventosMostrados.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {diaSeleccionado
                  ? "No hay actividades programadas para este día."
                  : "No quedan actividades registradas en lo que resta del mes."}
              </Text>
            </View>
          ) : (
            eventosMostrados.map((ev) => (
              <View key={ev.clave} style={styles.eventCard}>
                <View style={styles.eventTopRow}>
                  <Text style={styles.eventDate}>
                    {formatearFechaLargaEs(ev.fecha)} ·{" "}
                    {formatearHora(ev.horaInicio)}
                  </Text>
                  {ev.suspendido ? (
                    <View style={styles.badgeSuspended}>
                      <Text style={styles.badgeSuspendedText}>Suspendida</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.eventTitle}>{ev.titulo}</Text>
                <View style={styles.eventMetaRow}>
                  <View style={styles.badgeMinistry}>
                    <Text style={styles.badgeMinistryText}>
                      {ev.ministerioNombre ?? "Reunión general"}
                    </Text>
                  </View>
                  {ev.lugar ? (
                    <Text style={styles.eventPlace}>📍 {ev.lugar}</Text>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </>
      ) : (
        <>
          {cargando ? (
            <ActivityIndicator size="large" color={COLORS.primary} />
          ) : (
            <>
              {periodosRecesoActivos.length > 0 ? (
                <View style={styles.recesoCard}>
                  <Text style={styles.recesoTitle}>
                    Receso o suspensión activa
                  </Text>
                  {periodosRecesoActivos.map((p) => (
                    <Text key={p.id} style={styles.recesoText}>
                      • {p.titulo}: {formatearFechaLargaEs(p.fechaInicio)} al{" "}
                      {formatearFechaLargaEs(p.fechaFin)}
                      {p.ministerioNombre
                        ? ` (${p.ministerioNombre})`
                        : " (Toda la iglesia)"}
                    </Text>
                  ))}
                </View>
              ) : null}

              <Text style={styles.sectionTitle}>Reuniones generales</Text>
              {cronogramasGenerales.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    No hay reuniones generales fijas configuradas.
                  </Text>
                </View>
              ) : (
                cronogramasGenerales.map((c) => (
                  <View key={c.id} style={styles.eventCard}>
                    <Text style={styles.eventTitle}>{c.titulo}</Text>
                    <Text style={styles.eventDate}>
                      {describirFrecuenciaCronograma(c)}
                    </Text>
                    {c.lugar ? (
                      <Text style={styles.eventPlace}>📍 {c.lugar}</Text>
                    ) : null}
                  </View>
                ))
              )}

              <Text style={styles.sectionTitle}>Horarios por ministerio</Text>
              {cronogramasMinisterios.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    No hay horarios fijos de ministerios cargados.
                  </Text>
                </View>
              ) : (
                cronogramasMinisterios.map((c) => (
                  <View key={c.id} style={styles.eventCard}>
                    <View style={styles.eventTopRow}>
                      <Text style={styles.eventTitle}>{c.titulo}</Text>
                      {c.ministerioNombre ? (
                        <View style={styles.badgeMinistry}>
                          <Text style={styles.badgeMinistryText}>
                            {c.ministerioNombre}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.eventDate}>
                      {describirFrecuenciaCronograma(c)}
                    </Text>
                    {c.lugar ? (
                      <Text style={styles.eventPlace}>📍 {c.lugar}</Text>
                    ) : null}
                  </View>
                ))
              )}
            </>
          )}
        </>
      )}

      {/* Modal de Sincronización .ics */}
      <Modal
        visible={modalIcsAbierto}
        animationType="slide"
        transparent
        onRequestClose={() => setModalIcsAbierto(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Sincronizar calendario .ics</Text>
              <Pressable
                onPress={() => setModalIcsAbierto(false)}
                style={styles.modalCloseBtn}
                accessibilityLabel="Cerrar modal .ics"
              >
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.modalDesc}>
              Pegá este enlace en Google Calendar, Apple Calendar o Outlook para
              ver las actividades actualizadas automáticamente.
            </Text>

            {feedbackIcs ? (
              <AlertBanner
                tone={feedbackIcs.tipo}
                message={feedbackIcs.mensaje}
              />
            ) : null}

            {cargandoIcs ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <>
                <TextInput
                  value={urlIcs}
                  editable={false}
                  selectTextOnFocus
                  multiline
                  style={styles.icsUrlInput}
                />

                <View style={styles.modalActions}>
                  <AccessibleButton
                    label="Copiar enlace .ics"
                    onPress={() => void handleCopiarIcs()}
                    disabled={!urlIcs}
                  />
                  <AccessibleButton
                    label="Regenerar enlace"
                    variant="outline"
                    loading={regenerandoIcs}
                    onPress={solicitarRegenerarIcs}
                    disabled={!urlIcs}
                  />
                </View>

                {confirmarRegenerarInline ? (
                  <View style={styles.confirmBox}>
                    <Text style={styles.confirmText}>
                      El enlace anterior dejará de funcionar. ¿Confirmás
                      regenerarlo?
                    </Text>
                    <View style={styles.confirmRow}>
                      <AccessibleButton
                        label="Cancelar"
                        variant="outline"
                        onPress={() => setConfirmarRegenerarInline(false)}
                      />
                      <AccessibleButton
                        label="Sí, regenerar"
                        variant="danger"
                        loading={regenerandoIcs}
                        onPress={() => void ejecutarRegeneracionIcs()}
                      />
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>
        </View>
      </Modal>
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
  icsButton: {
    minHeight: SIZES.minTouchHeight,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoftBg,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  icsButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary
  },
  segmented: {
    flexDirection: "row",
    backgroundColor: COLORS.background,
    borderRadius: SIZES.borderRadius,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle
  },
  segmentItem: {
    flex: 1,
    minHeight: SIZES.minTouchHeight,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  segmentItemActive: {
    backgroundColor: COLORS.primary
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  segmentLabelActive: {
    color: COLORS.white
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
  calendarCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 10
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  monthNavBtn: {
    minWidth: SIZES.minTouchHeight,
    minHeight: SIZES.minTouchHeight,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: COLORS.background
  },
  monthNavText: {
    fontSize: 22,
    fontWeight: "700",
    color: COLORS.primary
  },
  monthTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary
  },
  weekRow: {
    flexDirection: "row"
  },
  weekDayText: {
    width: "14.28%",
    textAlign: "center",
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.textMuted
  },
  daysGrid: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  dayCell: {
    width: "14.28%",
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    gap: 2
  },
  dayCellToday: {
    backgroundColor: COLORS.primarySoftBg,
    borderWidth: 1,
    borderColor: COLORS.primary
  },
  dayCellSelected: {
    backgroundColor: COLORS.primary
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  dayNumberToday: {
    color: COLORS.primary
  },
  dayNumberSelected: {
    color: COLORS.white
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.primary
  },
  dotSelected: {
    backgroundColor: COLORS.white
  },
  dotPlaceholder: {
    width: 6,
    height: 6
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 4
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary,
    flex: 1
  },
  clearDayBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: COLORS.primarySoftBg,
    justifyContent: "center"
  },
  clearDayText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary
  },
  eventCard: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
    gap: 6
  },
  eventTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  eventDate: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary
  },
  eventTitle: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "800",
    color: COLORS.textPrimary
  },
  eventMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8
  },
  badgeMinistry: {
    backgroundColor: COLORS.primarySoftBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  badgeMinistryText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary
  },
  badgeSuspended: {
    backgroundColor: COLORS.dangerSoftBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  badgeSuspendedText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.danger
  },
  eventPlace: {
    fontSize: 13,
    color: COLORS.textSecondary
  },
  recesoCard: {
    backgroundColor: COLORS.warningSoftBg,
    borderColor: COLORS.warningText,
    borderWidth: 1,
    borderRadius: SIZES.borderRadius,
    padding: 12,
    gap: 4
  },
  recesoTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.warningText
  },
  recesoText: {
    fontSize: 13,
    color: COLORS.warningText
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
    gap: 12
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary
  },
  modalCloseBtn: {
    minWidth: SIZES.minTouchHeight,
    minHeight: SIZES.minTouchHeight,
    alignItems: "center",
    justifyContent: "center"
  },
  modalCloseText: {
    fontSize: 20,
    fontWeight: "700",
    color: COLORS.textSecondary
  },
  modalDesc: {
    fontSize: 14,
    color: COLORS.textSecondary
  },
  icsUrlInput: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
    color: COLORS.textPrimary
  },
  modalActions: {
    gap: 10
  },
  confirmBox: {
    backgroundColor: COLORS.dangerSoftBg,
    borderColor: COLORS.danger,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    gap: 8
  },
  confirmText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.danger
  },
  confirmRow: {
    gap: 8
  }
});
