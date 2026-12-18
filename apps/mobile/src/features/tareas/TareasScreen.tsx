import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  AsignacionTareaMinisterioDto,
  EstadoAsignacionTareaDto,
  MinisterioResumenMobileDto,
  UsuarioPerfilDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AlertBanner } from "../../shared/ui/AlertBanner";
import { formatearFechaLargaEs } from "../../shared/utils/fecha-argentina";

interface TareasScreenProps {
  usuario: UsuarioPerfilDto;
}

type ModoTareas = "mias" | "ministerio";

const ETIQUETAS_ESTADO: Record<EstadoAsignacionTareaDto, string> = {
  PENDIENTE: "Pendiente",
  CONFIRMADA: "Confirmada",
  COMPLETADA: "Completada",
  CANCELADA: "Cancelada"
};

export function TareasScreen({ usuario }: TareasScreenProps) {
  const [modo, setModo] = useState<ModoTareas>("mias");
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [ministerioFiltroId, setMinisterioFiltroId] = useState<string>("");

  const [ministerios, setMinisterios] = useState<MinisterioResumenMobileDto[]>(
    []
  );
  const [asignaciones, setAsignaciones] = useState<
    AsignacionTareaMinisterioDto[]
  >([]);
  const [puedeGestionarPorMinisterio, setPuedeGestionarPorMinisterio] =
    useState<Record<string, boolean>>({});
  const [cargando, setCargando] = useState(true);
  const [actualizandoId, setActualizandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tipo: "success" | "error" | "info";
    mensaje: string;
  } | null>(null);

  const cargarTareas = useCallback(async () => {
    setCargando(true);
    setFeedback(null);
    try {
      const { items: listaMinisterios } = await samiApi.listarMinisterios();
      setMinisterios(listaMinisterios);

      const resultados = await Promise.allSettled(
        listaMinisterios.map(async (m) => {
          const res = await samiApi.listarAsignacionesTareaMinisterio(m.id);
          return {
            ministerio: m,
            items: res.items,
            puedeGestionar: res.puedeGestionar
          };
        })
      );

      const todas: AsignacionTareaMinisterioDto[] = [];
      const permisosMap: Record<string, boolean> = {};

      for (const r of resultados) {
        if (r.status === "fulfilled") {
          permisosMap[r.value.ministerio.id] = r.value.puedeGestionar;
          for (const item of r.value.items) {
            todas.push({
              ...item,
              ministerioNombre: item.ministerioNombre ?? r.value.ministerio.nombre
            });
          }
        }
      }

      todas.sort((a, b) => a.fecha.localeCompare(b.fecha));
      setAsignaciones(todas);
      setPuedeGestionarPorMinisterio(permisosMap);
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos cargar las tareas de ministerio.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarTareas();
  }, [cargarTareas]);

  const ministeriosConPermiso = useMemo(() => {
    return ministerios.filter(
      (m) =>
        puedeGestionarPorMinisterio[m.id] ||
        asignaciones.some((a) => a.ministerioId === m.id)
    );
  }, [ministerios, puedeGestionarPorMinisterio, asignaciones]);

  const tareasFiltradas = useMemo(() => {
    let base = asignaciones;

    if (modo === "mias") {
      base = usuario.personaId
        ? base.filter((a) => a.personaId === usuario.personaId)
        : [];
    } else if (ministerioFiltroId) {
      base = base.filter((a) => a.ministerioId === ministerioFiltroId);
    }

    if (soloPendientes) {
      base = base.filter(
        (a) => a.estado === "PENDIENTE" || a.estado === "CONFIRMADA"
      );
    }

    return base;
  }, [asignaciones, modo, usuario.personaId, ministerioFiltroId, soloPendientes]);

  const toggleEstadoTarea = async (item: AsignacionTareaMinisterioDto) => {
    if (actualizandoId) return;
    const nuevoEstado: EstadoAsignacionTareaDto =
      item.estado === "COMPLETADA" ? "PENDIENTE" : "COMPLETADA";

    setActualizandoId(item.id);
    setFeedback(null);
    try {
      const actualizada = await samiApi.actualizarAsignacionTareaMinisterio(
        item.ministerioId,
        item.id,
        { estado: nuevoEstado }
      );

      setAsignaciones((prev) =>
        prev.map((a) =>
          a.id === item.id
            ? {
                ...a,
                ...actualizada,
                ministerioNombre: actualizada.ministerioNombre ?? a.ministerioNombre
              }
            : a
        )
      );

      setFeedback({
        tipo: "success",
        mensaje:
          nuevoEstado === "COMPLETADA"
            ? `"${item.tituloEvento || item.tipoTareaNombre}" marcada como completada.`
            : `"${item.tituloEvento || item.tipoTareaNombre}" volvió a pendiente.`
      });
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.detail || err.message
          : "No pudimos actualizar el estado de la tarea.";
      setFeedback({ tipo: "error", mensaje: msg });
    } finally {
      setActualizandoId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.headerTextos}>
          <Text style={styles.title}>Tareas de Ministerio</Text>
          <Text style={styles.subtitle}>
            Seguí tus asignaciones y marcalas en un toque
          </Text>
        </View>
        <Pressable
          onPress={() => void cargarTareas()}
          style={styles.refreshBtn}
          accessibilityLabel="Actualizar tareas"
        >
          <Text style={styles.refreshBtnText}>Actualizar</Text>
        </Pressable>
      </View>

      <View style={styles.segmented}>
        <Pressable
          onPress={() => setModo("mias")}
          style={[
            styles.segmentItem,
            modo === "mias" ? styles.segmentItemActive : null
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              modo === "mias" ? styles.segmentLabelActive : null
            ]}
          >
            Mis Tareas
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setModo("ministerio")}
          style={[
            styles.segmentItem,
            modo === "ministerio" ? styles.segmentItemActive : null
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              modo === "ministerio" ? styles.segmentLabelActive : null
            ]}
          >
            Por Ministerio
          </Text>
        </Pressable>
      </View>

      {modo === "ministerio" && ministeriosConPermiso.length > 0 ? (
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
              Todos
            </Text>
          </Pressable>
          {ministeriosConPermiso.map((m) => {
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
      ) : null}

      <View style={styles.filterRow}>
        <Pressable
          onPress={() => setSoloPendientes((prev) => !prev)}
          style={styles.filterPill}
        >
          <Text style={styles.filterPillText}>
            {soloPendientes ? "Viendo: Solo pendientes" : "Viendo: Todas"}
          </Text>
        </Pressable>
        <Text style={styles.countText}>{tareasFiltradas.length} tareas</Text>
      </View>

      {feedback ? (
        <AlertBanner tone={feedback.tipo} message={feedback.mensaje} />
      ) : null}

      {cargando ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : modo === "mias" && !usuario.personaId ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            Tu usuario todavía no está vinculado a una ficha de persona para
            mostrar tareas personales. Podés consultar las tareas en la pestaña
            &quot;Por Ministerio&quot;.
          </Text>
        </View>
      ) : tareasFiltradas.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {soloPendientes
              ? "No hay tareas pendientes en esta vista."
              : "No se encontraron tareas registradas."}
          </Text>
        </View>
      ) : (
        tareasFiltradas.map((item) => {
          const completada = item.estado === "COMPLETADA";
          const cargandoItem = actualizandoId === item.id;
          return (
            <View key={item.id} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.badgeMinistry}>
                  <Text style={styles.badgeMinistryText}>
                    {item.ministerioNombre ?? "Ministerio"}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    completada
                      ? styles.statusDone
                      : item.estado === "CANCELADA"
                        ? styles.statusCancelled
                        : styles.statusPending
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      completada
                        ? styles.statusDoneText
                        : item.estado === "CANCELADA"
                          ? styles.statusCancelledText
                          : styles.statusPendingText
                    ]}
                  >
                    {ETIQUETAS_ESTADO[item.estado]}
                  </Text>
                </View>
              </View>

              <Text style={styles.taskTitle}>
                {item.tituloEvento || item.tipoTareaNombre}
              </Text>
              {item.tituloEvento &&
              item.tipoTareaNombre &&
              item.tituloEvento !== item.tipoTareaNombre ? (
                <Text style={styles.taskType}>{item.tipoTareaNombre}</Text>
              ) : null}

              <Text style={styles.taskDate}>
                {formatearFechaLargaEs(item.fecha)}
                {item.horaInicio ? ` · ${item.horaInicio} hs` : ""}
              </Text>

              {modo === "ministerio" ? (
                <Text style={styles.taskAssignee}>
                  Responsable: {item.personaNombre}
                </Text>
              ) : null}

              {item.estado !== "CANCELADA" ? (
                <Pressable
                  onPress={() => void toggleEstadoTarea(item)}
                  disabled={cargandoItem}
                  style={[
                    styles.toggleButton,
                    completada ? styles.toggleButtonDone : null
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    completada
                      ? "Volver tarea a pendiente"
                      : "Marcar tarea como completada"
                  }
                >
                  {cargandoItem ? (
                    <ActivityIndicator
                      size="small"
                      color={completada ? COLORS.primary : "#FFFFFF"}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.toggleButtonText,
                        completada ? styles.toggleButtonTextDone : null
                      ]}
                    >
                      {completada
                        ? "☑ Completada (tocar para reabrir)"
                        : "☐ Marcar como completada"}
                    </Text>
                  )}
                </Pressable>
              ) : null}
            </View>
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
  refreshBtn: {
    minHeight: SIZES.minTouchHeight,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: "center",
    justifyContent: "center"
  },
  refreshBtnText: {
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
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  filterPill: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: COLORS.primarySoftBg,
    justifyContent: "center"
  },
  filterPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary
  },
  countText: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textMuted
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 14,
    gap: 8
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4
  },
  statusPending: {
    backgroundColor: COLORS.warningSoftBg
  },
  statusDone: {
    backgroundColor: COLORS.successSoftBg
  },
  statusCancelled: {
    backgroundColor: COLORS.dangerSoftBg
  },
  statusText: {
    fontSize: 12,
    fontWeight: "700"
  },
  statusPendingText: {
    color: COLORS.warningText
  },
  statusDoneText: {
    color: COLORS.success
  },
  statusCancelledText: {
    color: COLORS.danger
  },
  taskTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "800",
    color: COLORS.textPrimary
  },
  taskType: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.textSecondary
  },
  taskDate: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.primary
  },
  taskAssignee: {
    fontSize: 13,
    color: COLORS.textSecondary
  },
  toggleButton: {
    minHeight: SIZES.minTouchHeight,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    marginTop: 2
  },
  toggleButtonDone: {
    backgroundColor: COLORS.primarySoftBg,
    borderWidth: 1,
    borderColor: COLORS.primary
  },
  toggleButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.white
  },
  toggleButtonTextDone: {
    color: COLORS.primary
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
  }
});
