import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from "react-native";
import { ApiClientError } from "../../shared/api/http-client";
import { samiApi } from "../../shared/api/sami-api";
import {
  CategoriaNotaConfidencialDto,
  MinisterioResumenMobileDto,
  NotaConfidencialVisibleDto,
  PersonaResumenMobileDto,
  ReglaComparticionResumenDto,
  RolSistema,
  TipoAlcanceComparticionDto,
  UsuarioActivoMobileDto,
  UsuarioPerfilDto
} from "../../shared/contracts";
import { COLORS, SIZES, TYPOGRAPHY } from "../../shared/theme/tokens";
import { AccessibleButton } from "../../shared/ui/AccessibleButton";
import { AccessibleInput } from "../../shared/ui/AccessibleInput";
import { AlertBanner } from "../../shared/ui/AlertBanner";

type TabConsejeriaMobile = "activas" | "compartidas" | "archivo";
type FiltroOrigenMobile = "TODAS" | "MIS_NOTAS" | "COMPARTIDAS_CONMIGO";

export interface FiltrosConsejeriaMobileState {
  personaId: string;
  ministerioId: string;
  edadMin: string;
  edadMax: string;
  sexo: "" | "MASCULINO" | "FEMENINO";
  fechaDesde: string;
  fechaHasta: string;
  categoria: "" | CategoriaNotaConfidencialDto;
}

const FILTROS_VACIOS: FiltrosConsejeriaMobileState = {
  personaId: "",
  ministerioId: "",
  edadMin: "",
  edadMax: "",
  sexo: "",
  fechaDesde: "",
  fechaHasta: "",
  categoria: ""
};

const CATEGORIAS_CONSEJERIA: Array<{
  valor: CategoriaNotaConfidencialDto;
  etiqueta: string;
}> = [
  { valor: "ACOMPANAMIENTO", etiqueta: "Acompañamiento" },
  { valor: "MATRIMONIAL_FAMILIAR", etiqueta: "Matrimonial / Familiar" },
  { valor: "CRISIS_SALUD", etiqueta: "Crisis / Salud" },
  { valor: "DISCIPLINA", etiqueta: "Disciplina" },
  { valor: "SEGUIMIENTO_PASTORAL", etiqueta: "Seguimiento pastoral" }
];

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function etiquetaCategoria(cat: CategoriaNotaConfidencialDto): string {
  return (
    CATEGORIAS_CONSEJERIA.find((c) => c.valor === cat)?.etiqueta ??
    "Acompañamiento"
  );
}

function formatearFechaCorta(iso: string | null | undefined): string {
  if (!iso) return "-";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

function obtenerIsoDiasAtras(dias: number): string {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toISOString().slice(0, 10);
}

export function contarFiltrosActivos(
  f: FiltrosConsejeriaMobileState
): number {
  let count = 0;
  if (f.personaId) count += 1;
  if (f.ministerioId) count += 1;
  if (f.edadMin || f.edadMax) count += 1;
  if (f.sexo) count += 1;
  if (f.fechaDesde || f.fechaHasta) count += 1;
  if (f.categoria) count += 1;
  return count;
}

export function notaCumpleFiltros(
  nota: NotaConfidencialVisibleDto,
  f: FiltrosConsejeriaMobileState,
  busqueda: string
): boolean {
  if (f.personaId && nota.personaId !== f.personaId) return false;
  if (f.ministerioId) {
    const mins = (nota.personaMinisterios ?? []).map((m) => m.ministerioId);
    if (!mins.includes(f.ministerioId)) return false;
  }
  const edadMin = f.edadMin ? Number(f.edadMin) : null;
  const edadMax = f.edadMax ? Number(f.edadMax) : null;
  if (edadMin !== null && !Number.isNaN(edadMin)) {
    if (nota.personaEdad === null || nota.personaEdad === undefined) {
      return false;
    }
    if (nota.personaEdad < edadMin) return false;
  }
  if (edadMax !== null && !Number.isNaN(edadMax)) {
    if (nota.personaEdad === null || nota.personaEdad === undefined) {
      return false;
    }
    if (nota.personaEdad > edadMax) return false;
  }
  if (f.sexo && nota.personaSexo !== f.sexo) return false;
  if (f.categoria && nota.categoria !== f.categoria) return false;
  const fechaNota = nota.fechaCreacion.slice(0, 10);
  if (f.fechaDesde && fechaNota < f.fechaDesde) return false;
  if (f.fechaHasta && fechaNota > f.fechaHasta) return false;

  const q = normalizarTexto(busqueda);
  if (q) {
    const corpus = normalizarTexto(
      `${nota.personaNombreCompleto ?? ""} ${nota.tituloResumen ?? ""} ${nota.contenido ?? ""} ${nota.autorNombre ?? ""} ${nota.autorEmail ?? ""}`
    );
    if (!corpus.includes(q)) return false;
  }
  return true;
}

export interface ConsejeriaScreenProps {
  usuario: UsuarioPerfilDto;
}

export function ConsejeriaScreen({ usuario }: ConsejeriaScreenProps) {
  const puedeCrear = Boolean(usuario.esAncianoOPastor);

  // Todo vive exclusivamente en memoria de React; jamás en SecureStore o disco (RN-06).
  const [misNotas, setMisNotas] = useState<NotaConfidencialVisibleDto[]>([]);
  const [compartidasConmigo, setCompartidasConmigo] = useState<
    NotaConfidencialVisibleDto[]
  >([]);
  const [archivadas, setArchivadas] = useState<NotaConfidencialVisibleDto[]>(
    []
  );
  const [reglasOtorgadas, setReglasOtorgadas] = useState<
    ReglaComparticionResumenDto[]
  >([]);
  const [reglasRecibidas, setReglasRecibidas] = useState<
    ReglaComparticionResumenDto[]
  >([]);

  const [personas, setPersonas] = useState<PersonaResumenMobileDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioResumenMobileDto[]>(
    []
  );
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoMobileDto[]
  >([]);

  const [tabActiva, setTabActiva] = useState<TabConsejeriaMobile>("activas");
  const [origen, setOrigen] = useState<FiltroOrigenMobile>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] =
    useState<FiltrosConsejeriaMobileState>(FILTROS_VACIOS);
  const [borradorFiltros, setBorradorFiltros] =
    useState<FiltrosConsejeriaMobileState>(FILTROS_VACIOS);
  const [modalFiltrosAbierto, setModalFiltrosAbierto] = useState(false);
  const [busquedaPersonaFiltro, setBusquedaPersonaFiltro] = useState("");
  const [busquedaMinisterioFiltro, setBusquedaMinisterioFiltro] = useState("");

  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal compromiso de secreto pastoral
  const [compromisoPendiente, setCompromisoPendiente] = useState<{
    reglaComparticionId?: string | null;
    accesoId?: string | null;
    etiqueta: string;
  } | null>(null);

  // Modal nueva nota
  const [modalNuevaAbierto, setModalNuevaAbierto] = useState(false);
  const [nuevaBusquedaPersona, setNuevaBusquedaPersona] = useState("");
  const [nuevaPersonaId, setNuevaPersonaId] = useState("");
  const [nuevaCategoria, setNuevaCategoria] =
    useState<CategoriaNotaConfidencialDto>("ACOMPANAMIENTO");
  const [nuevaTitulo, setNuevaTitulo] = useState("");
  const [nuevaContenido, setNuevaContenido] = useState("");

  // Modal compartir (individual / persona / lote)
  const [notasParaCompartir, setNotasParaCompartir] = useState<
    NotaConfidencialVisibleDto[] | null
  >(null);
  const [compartirModoLote, setCompartirModoLote] = useState(false);
  const [compartirBusquedaDest, setCompartirBusquedaDest] = useState("");
  const [compartirDestinatarioId, setCompartirDestinatarioId] = useState("");
  const [compartirIncluirFuturas, setCompartirIncluirFuturas] = useState(false);
  const [compartirMotivo, setCompartirMotivo] = useState("");

  const cargarBoveda = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resNotas, resPersonas, resMin, resUsuarios] = await Promise.all([
        samiApi.listarMisNotasConfidenciales(),
        samiApi.listarPersonas().catch(() => ({ total: 0, items: [] })),
        samiApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        samiApi.listarUsuariosActivos().catch(() => [])
      ]);
      setMisNotas(resNotas.misNotas ?? []);
      setCompartidasConmigo(resNotas.compartidasConmigo ?? []);
      setArchivadas(resNotas.archivadas ?? []);
      setReglasOtorgadas(resNotas.reglasOtorgadas ?? []);
      setReglasRecibidas(resNotas.reglasRecibidas ?? []);
      setPersonas(resPersonas.items ?? []);
      setMinisterios(resMin.items ?? []);
      setUsuariosActivos(resUsuarios ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el módulo de Consejería en este momento."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarBoveda();
    return () => {
      // Limpieza explícita en memoria al desmontar (RN-06)
      setMisNotas([]);
      setCompartidasConmigo([]);
      setArchivadas([]);
      setReglasOtorgadas([]);
      setReglasRecibidas([]);
    };
  }, [cargarBoveda]);

  const totalFiltros = useMemo(() => contarFiltrosActivos(filtros), [filtros]);
  const totalBorrador = useMemo(
    () => contarFiltrosActivos(borradorFiltros),
    [borradorFiltros]
  );

  const notasActivasFiltradas = useMemo(() => {
    const base =
      origen === "MIS_NOTAS"
        ? misNotas
        : origen === "COMPARTIDAS_CONMIGO"
          ? compartidasConmigo
          : [...misNotas, ...compartidasConmigo].sort((a, b) =>
              b.fechaCreacion.localeCompare(a.fechaCreacion)
            );
    return base.filter((n) => notaCumpleFiltros(n, filtros, busqueda));
  }, [origen, misNotas, compartidasConmigo, filtros, busqueda]);

  const notasPropiasFiltradas = useMemo(
    () => notasActivasFiltradas.filter((n) => n.esAutor),
    [notasActivasFiltradas]
  );

  const notasArchivadasFiltradas = useMemo(
    () => archivadas.filter((n) => notaCumpleFiltros(n, filtros, busqueda)),
    [archivadas, filtros, busqueda]
  );

  const personasFiltroFiltradas = useMemo(() => {
    const q = normalizarTexto(busquedaPersonaFiltro);
    if (!q) return personas.slice(0, 25);
    return personas
      .filter((p) => normalizarTexto(p.nombreCompleto).includes(q))
      .slice(0, 25);
  }, [personas, busquedaPersonaFiltro]);

  const ministeriosFiltroFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaMinisterioFiltro);
    if (!q) return ministerios.slice(0, 25);
    return ministerios
      .filter((m) => normalizarTexto(m.nombre).includes(q))
      .slice(0, 25);
  }, [ministerios, busquedaMinisterioFiltro]);

  const personasNuevaNota = useMemo(() => {
    const q = normalizarTexto(nuevaBusquedaPersona);
    if (!q) return personas.slice(0, 20);
    return personas
      .filter((p) => normalizarTexto(p.nombreCompleto).includes(q))
      .slice(0, 20);
  }, [personas, nuevaBusquedaPersona]);

  const destinatariosElegibles = useMemo(() => {
    const q = normalizarTexto(compartirBusquedaDest);
    return usuariosActivos.filter((u) => {
      if (u.id === usuario.id) return false;
      if (
        u.rol !== RolSistema.ADMIN_PASTOR &&
        u.rol !== RolSistema.LIDER_MINISTERIO
      ) {
        return false;
      }
      if (!q) return true;
      return normalizarTexto(`${u.nombreCompleto} ${u.email}`).includes(q);
    });
  }, [usuariosActivos, usuario.id, compartirBusquedaDest]);

  const abrirFiltrosModal = () => {
    setBorradorFiltros(filtros);
    setModalFiltrosAbierto(true);
  };

  const handleCrearNota = async () => {
    if (!nuevaPersonaId || nuevaContenido.trim().length < 5) {
      setError(
        "Seleccioná una persona y escribí un contenido de al menos 5 caracteres."
      );
      return;
    }
    setProcesando(true);
    setError(null);
    try {
      await samiApi.crearNotaConfidencial({
        personaId: nuevaPersonaId,
        categoria: nuevaCategoria,
        tituloResumen: nuevaTitulo.trim() || undefined,
        contenido: nuevaContenido.trim()
      });
      setModalNuevaAbierto(false);
      setNuevaPersonaId("");
      setNuevaTitulo("");
      setNuevaContenido("");
      setFeedback("Nota confidencial cifrada y guardada.");
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la nota confidencial."
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleAceptarCompromiso = async () => {
    if (!compromisoPendiente) return;
    setProcesando(true);
    setError(null);
    try {
      await samiApi.aceptarConfidencialidadCompartida({
        reglaComparticionId: compromisoPendiente.reglaComparticionId ?? undefined,
        accesoId: compromisoPendiente.accesoId ?? undefined
      });
      setCompromisoPendiente(null);
      setFeedback("Compromiso de secreto pastoral registrado.");
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar el compromiso de confidencialidad."
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleArchivarToggle = async (
    nota: NotaConfidencialVisibleDto,
    archivar: boolean
  ) => {
    setProcesando(true);
    setError(null);
    try {
      await samiApi.archivarNotasConfidencialesLote({
        notaIds: [nota.notaId],
        archivar
      });
      setFeedback(
        archivar
          ? "Nota archivada correctamente."
          : "Nota restaurada a Notas Activas."
      );
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado de archivo."
      );
    } finally {
      setProcesando(false);
    }
  };

  const handleRevocarRegla = async (reglaId: string) => {
    setProcesando(true);
    setError(null);
    try {
      await samiApi.revocarReglaComparticion(reglaId, {
        motivo: "Revocado desde aplicación móvil"
      });
      setFeedback("Acceso revocado de inmediato.");
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar el acceso."
      );
    } finally {
      setProcesando(false);
    }
  };

  const abrirModalCompartir = (
    notas: NotaConfidencialVisibleDto[],
    enLote: boolean
  ) => {
    setNotasParaCompartir(notas);
    setCompartirModoLote(enLote);
    setCompartirDestinatarioId("");
    setCompartirIncluirFuturas(false);
    setCompartirMotivo("");
  };

  const handleConfirmarCompartir = async () => {
    if (!notasParaCompartir || notasParaCompartir.length === 0) return;
    const primeraNota = notasParaCompartir[0];
    if (!primeraNota) return;
    if (!compartirDestinatarioId || compartirMotivo.trim().length < 3) {
      setError(
        "Elegí un destinatario autorizado e ingresá un motivo pastoral."
      );
      return;
    }

    const unicaPersonaId = primeraNota.personaId;
    const mismaPersona = notasParaCompartir.every(
      (n) => n.personaId === unicaPersonaId
    );
    const tipoAlcance: TipoAlcanceComparticionDto = compartirModoLote
      ? "LOTE_FILTRO"
      : compartirIncluirFuturas && mismaPersona
        ? "PERSONA"
        : "INDIVIDUAL";

    const etiquetaMinisterio = filtros.ministerioId
      ? ministerios.find((m) => m.id === filtros.ministerioId)?.nombre
      : null;
    const etiquetaResumen = compartirModoLote
      ? etiquetaMinisterio
        ? `Notas del ministerio ${etiquetaMinisterio} (${notasParaCompartir.length})`
        : `Lote filtrado (${notasParaCompartir.length} notas)`
      : `Nota de ${primeraNota.personaNombreCompleto ?? "persona"}`;

    setProcesando(true);
    setError(null);
    try {
      await samiApi.compartirLoteNotasConfidenciales({
        notaIds: notasParaCompartir.map((n) => n.notaId),
        destinatarioUsuarioId: compartirDestinatarioId,
        tipoAlcance,
        personaId:
          tipoAlcance === "PERSONA"
            ? unicaPersonaId
            : filtros.personaId || undefined,
        ministerioId: filtros.ministerioId || undefined,
        etiquetaResumen,
        incluirFuturasNotas: tipoAlcance === "PERSONA" && compartirIncluirFuturas,
        motivo: compartirMotivo.trim()
      });
      setNotasParaCompartir(null);
      setFeedback("Compartición registrada en solo lectura y auditada.");
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos compartir las notas seleccionadas."
      );
    } finally {
      setProcesando(false);
    }
  };

  const renderTarjetaNota = (
    nota: NotaConfidencialVisibleDto,
    enArchivo: boolean
  ) => {
    const remitente = nota.autorNombre ?? nota.autorEmail ?? "Pastor / Anciano";
    return (
      <View
        key={nota.notaId}
        testID={`nota-card-${nota.notaId}`}
        style={styles.card}
      >
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>
            {nota.personaNombreCompleto ?? "Persona acompañada"}
          </Text>
          <Text style={styles.badgeCategory}>
            {etiquetaCategoria(nota.categoria)}
          </Text>
        </View>

        <Text style={styles.cardMeta}>
          {nota.tituloResumen ?? "Nota pastoral"} ·{" "}
          {formatearFechaCorta(nota.fechaCreacion)}
        </Text>

        {!nota.esAutor ? (
          <View style={styles.sharedBadgeBox}>
            <Text style={styles.sharedBadgeText}>
              Compartida por {remitente} · Solo lectura
            </Text>
          </View>
        ) : null}

        {nota.requiereAceptacionConfidencialidad ? (
          <View style={styles.lockBox}>
            <Text style={styles.lockText}>
              Requiere aceptar el compromiso de confidencialidad y secreto
              pastoral antes de ver el contenido.
            </Text>
            <AccessibleButton
              testID={`aceptar-nota-${nota.notaId}`}
              label="Leer y aceptar confidencialidad"
              variant="primary"
              onPress={() =>
                setCompromisoPendiente({
                  reglaComparticionId: nota.reglaComparticionId,
                  accesoId: nota.accesoIdDestinatario,
                  etiqueta:
                    nota.personaNombreCompleto ??
                    nota.tituloResumen ??
                    "Nota confidencial"
                })
              }
            />
          </View>
        ) : (
          <Text style={styles.cardBody}>
            {nota.contenido || "Contenido protegido en servidor."}
          </Text>
        )}

        {nota.esAutor ? (
          <View style={styles.cardActionsRow}>
            {!enArchivo ? (
              <AccessibleButton
                testID={`compartir-nota-${nota.notaId}`}
                label="Compartir"
                variant="outline"
                style={styles.actionHalfBtn}
                onPress={() => abrirModalCompartir([nota], false)}
              />
            ) : null}
            <AccessibleButton
              testID={`archivar-nota-${nota.notaId}`}
              label={enArchivo ? "Desarchivar" : "Archivar"}
              variant="outline"
              style={styles.actionHalfBtn}
              onPress={() => void handleArchivarToggle(nota, !enArchivo)}
              disabled={procesando}
            />
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <Text style={styles.screenTitle}>Consejería Confidencial</Text>
      <Text style={styles.screenSubtitle}>
        Bóveda cifrada RN-06 · Sin caché ni almacenamiento local en el equipo.
      </Text>

      {error ? <AlertBanner tone="error" message={error} /> : null}
      {feedback ? <AlertBanner tone="success" message={feedback} /> : null}

      {/* Sub-secciones */}
      <View style={styles.subTabsRow}>
        {(
          [
            {
              key: "activas",
              label: `Notas Activas (${misNotas.length + compartidasConmigo.length})`
            },
            {
              key: "compartidas",
              label: `Compartidas (${reglasOtorgadas.length + reglasRecibidas.length})`
            },
            { key: "archivo", label: `Archivo (${archivadas.length})` }
          ] as const
        ).map((tab) => {
          const activa = tabActiva === tab.key;
          return (
            <Pressable
              key={tab.key}
              testID={`consejeria-tab-${tab.key}`}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              onPress={() => setTabActiva(tab.key)}
              style={[styles.subTabBtn, activa ? styles.subTabBtnActive : null]}
            >
              <Text
                style={[
                  styles.subTabText,
                  activa ? styles.subTabTextActive : null
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Buscador + Botón Filtros + Nueva Nota */}
      {tabActiva !== "compartidas" ? (
        <View style={styles.controlsBox}>
          <AccessibleInput
            testID="consejeria-busqueda"
            label="Buscar nota o persona"
            value={busqueda}
            onChangeText={setBusqueda}
            placeholder="Escribí un nombre o palabra..."
          />

          <View style={styles.toolbarButtons}>
            <AccessibleButton
              testID="consejeria-btn-filtros"
              label={
                totalFiltros > 0 ? `Filtros (${totalFiltros})` : "Filtros"
              }
              variant="outline"
              style={styles.toolbarHalfBtn}
              onPress={abrirFiltrosModal}
            />
            {puedeCrear && tabActiva === "activas" ? (
              <AccessibleButton
                testID="consejeria-btn-nueva"
                label="+ Nueva nota"
                variant="primary"
                style={styles.toolbarHalfBtn}
                onPress={() => setModalNuevaAbierto(true)}
              />
            ) : null}
          </View>

          {tabActiva === "activas" ? (
            <View style={styles.originPillsRow}>
              {(
                [
                  { id: "TODAS", label: "Todas" },
                  { id: "MIS_NOTAS", label: "Mis notas" },
                  { id: "COMPARTIDAS_CONMIGO", label: "Compartidas" }
                ] as const
              ).map((item) => {
                const activo = origen === item.id;
                return (
                  <Pressable
                    key={item.id}
                    testID={`origen-pill-${item.id}`}
                    accessibilityRole="button"
                    onPress={() => setOrigen(item.id)}
                    style={[
                      styles.chipBtn,
                      activo ? styles.chipBtnActive : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        activo ? styles.chipTextActive : null
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {tabActiva === "activas" &&
          notasPropiasFiltradas.length > 0 &&
          puedeCrear ? (
            <AccessibleButton
              testID="consejeria-btn-compartir-lote"
              label={`Compartir filtradas (${notasPropiasFiltradas.length})`}
              variant="outline"
              onPress={() => abrirModalCompartir(notasPropiasFiltradas, true)}
            />
          ) : null}
        </View>
      ) : null}

      {cargando ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>
            Cargando bóveda confidencial...
          </Text>
        </View>
      ) : null}

      {!cargando && tabActiva === "activas" ? (
        notasActivasFiltradas.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No hay notas activas que coincidan con la búsqueda actual.
            </Text>
          </View>
        ) : (
          notasActivasFiltradas.map((n) => renderTarjetaNota(n, false))
        )
      ) : null}

      {!cargando && tabActiva === "archivo" ? (
        notasArchivadasFiltradas.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              No hay notas archivadas para mostrar.
            </Text>
          </View>
        ) : (
          notasArchivadasFiltradas.map((n) => renderTarjetaNota(n, true))
        )
      ) : null}

      {!cargando && tabActiva === "compartidas" ? (
        <View style={styles.compartidasSection}>
          <Text style={styles.sectionHeading}>Accesos otorgados por mí</Text>
          {reglasOtorgadas.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Todavía no otorgaste accesos de lectura a otros líderes o
                ancianos.
              </Text>
            </View>
          ) : (
            reglasOtorgadas.map((regla) => (
              <View
                key={regla.id}
                testID={`regla-otorgada-${regla.id}`}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>
                  {regla.destinatarioEmail} ({regla.destinatarioRol})
                </Text>
                <Text style={styles.cardMeta}>
                  {regla.etiquetaResumen} · {regla.cantidadNotas} nota(s)
                </Text>
                <Text style={styles.cardMeta}>Motivo: {regla.motivo}</Text>
                <Text style={styles.cardMeta}>
                  Estado:{" "}
                  {regla.activa
                    ? regla.fechaAceptacionConfidencialidad
                      ? "Activo (compromiso aceptado)"
                      : "Activo (pendiente de aceptación)"
                    : `Revocado (${formatearFechaCorta(regla.fechaRevocacion)})`}
                </Text>
                {regla.activa ? (
                  <AccessibleButton
                    testID={`revocar-regla-${regla.id}`}
                    label="Revocar acceso"
                    variant="danger"
                    disabled={procesando}
                    onPress={() => void handleRevocarRegla(regla.id)}
                  />
                ) : null}
              </View>
            ))
          )}

          <Text style={styles.sectionHeading}>Compartidas conmigo</Text>
          {reglasRecibidas.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                No tenés notas compartidas activas en tu cuenta.
              </Text>
            </View>
          ) : (
            reglasRecibidas.map((regla) => (
              <View
                key={regla.id}
                testID={`regla-recibida-${regla.id}`}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>{regla.etiquetaResumen}</Text>
                <Text style={styles.cardMeta}>
                  Compartida por {regla.autorEmail} · Solo lectura
                </Text>
                <Text style={styles.cardMeta}>Motivo: {regla.motivo}</Text>
                {!regla.fechaAceptacionConfidencialidad ? (
                  <AccessibleButton
                    testID={`aceptar-regla-${regla.id}`}
                    label="Aceptar compromiso pastoral"
                    variant="primary"
                    onPress={() =>
                      setCompromisoPendiente({
                        reglaComparticionId: regla.id,
                        etiqueta: regla.etiquetaResumen
                      })
                    }
                  />
                ) : (
                  <Text style={styles.acceptedText}>
                    Compromiso aceptado · Podés leer en Notas Activas
                  </Text>
                )}
              </View>
            ))
          )}
        </View>
      ) : null}

      {/* Modal de 6 filtros combinables */}
      <Modal
        visible={modalFiltrosAbierto}
        animationType="slide"
        onRequestClose={() => setModalFiltrosAbierto(false)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Filtros combinables (AND)</Text>
            <Pressable
              testID="cerrar-filtros-btn"
              accessibilityRole="button"
              onPress={() => setModalFiltrosAbierto(false)}
              style={styles.closeModalBtn}
            >
              <Text style={styles.closeModalText}>Cerrar</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
          >
            {/* 1. Persona */}
            <AccessibleInput
              label="1. Persona (buscar)"
              value={busquedaPersonaFiltro}
              onChangeText={setBusquedaPersonaFiltro}
              placeholder="Filtrar listado de personas..."
            />
            <View style={styles.chipsWrap}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setBorradorFiltros((p) => ({ ...p, personaId: "" }))
                }
                style={[
                  styles.chipBtn,
                  !borradorFiltros.personaId ? styles.chipBtnActive : null
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    !borradorFiltros.personaId ? styles.chipTextActive : null
                  ]}
                >
                  Todas
                </Text>
              </Pressable>
              {personasFiltroFiltradas.map((p) => {
                const sel = borradorFiltros.personaId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    testID={`filtro-persona-${p.id}`}
                    accessibilityRole="button"
                    onPress={() =>
                      setBorradorFiltros((prev) => ({
                        ...prev,
                        personaId: sel ? "" : p.id
                      }))
                    }
                    style={[styles.chipBtn, sel ? styles.chipBtnActive : null]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sel ? styles.chipTextActive : null
                      ]}
                    >
                      {p.nombreCompleto}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 2. Ministerio */}
            <AccessibleInput
              label="2. Ministerio (buscar)"
              value={busquedaMinisterioFiltro}
              onChangeText={setBusquedaMinisterioFiltro}
              placeholder="Filtrar ministerios..."
            />
            <View style={styles.chipsWrap}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setBorradorFiltros((p) => ({ ...p, ministerioId: "" }))
                }
                style={[
                  styles.chipBtn,
                  !borradorFiltros.ministerioId ? styles.chipBtnActive : null
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    !borradorFiltros.ministerioId ? styles.chipTextActive : null
                  ]}
                >
                  Todos
                </Text>
              </Pressable>
              {ministeriosFiltroFiltrados.map((m) => {
                const sel = borradorFiltros.ministerioId === m.id;
                return (
                  <Pressable
                    key={m.id}
                    testID={`filtro-ministerio-${m.id}`}
                    accessibilityRole="button"
                    onPress={() =>
                      setBorradorFiltros((prev) => ({
                        ...prev,
                        ministerioId: sel ? "" : m.id
                      }))
                    }
                    style={[styles.chipBtn, sel ? styles.chipBtnActive : null]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sel ? styles.chipTextActive : null
                      ]}
                    >
                      {m.nombre}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 3. Rango de edad */}
            <Text style={styles.fieldLabel}>3. Rango de edad</Text>
            <View style={styles.chipsWrap}>
              {[
                { label: "Menores <18", min: "", max: "17" },
                { label: "Jóvenes 18–29", min: "18", max: "29" },
                { label: "Adultos 30–59", min: "30", max: "59" },
                { label: "Mayores 60+", min: "60", max: "" }
              ].map((preset) => {
                const activo =
                  borradorFiltros.edadMin === preset.min &&
                  borradorFiltros.edadMax === preset.max;
                return (
                  <Pressable
                    key={preset.label}
                    accessibilityRole="button"
                    onPress={() =>
                      setBorradorFiltros((p) => ({
                        ...p,
                        edadMin: activo ? "" : preset.min,
                        edadMax: activo ? "" : preset.max
                      }))
                    }
                    style={[
                      styles.chipBtn,
                      activo ? styles.chipBtnActive : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        activo ? styles.chipTextActive : null
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.rowTwoCols}>
              <View style={styles.colHalf}>
                <AccessibleInput
                  label="Edad desde"
                  value={borradorFiltros.edadMin}
                  onChangeText={(v) =>
                    setBorradorFiltros((p) => ({
                      ...p,
                      edadMin: v.replace(/\D/g, "")
                    }))
                  }
                  keyboardType="numeric"
                  placeholder="Ej. 18"
                />
              </View>
              <View style={styles.colHalf}>
                <AccessibleInput
                  label="Edad hasta"
                  value={borradorFiltros.edadMax}
                  onChangeText={(v) =>
                    setBorradorFiltros((p) => ({
                      ...p,
                      edadMax: v.replace(/\D/g, "")
                    }))
                  }
                  keyboardType="numeric"
                  placeholder="Ej. 59"
                />
              </View>
            </View>

            {/* 4. Sexo */}
            <Text style={styles.fieldLabel}>4. Sexo</Text>
            <View style={styles.chipsWrap}>
              {(
                [
                  { id: "", label: "Todos" },
                  { id: "MASCULINO", label: "Masculino" },
                  { id: "FEMENINO", label: "Femenino" }
                ] as const
              ).map((sx) => {
                const activo = borradorFiltros.sexo === sx.id;
                return (
                  <Pressable
                    key={sx.id || "TODOS"}
                    accessibilityRole="button"
                    onPress={() =>
                      setBorradorFiltros((p) => ({ ...p, sexo: sx.id }))
                    }
                    style={[
                      styles.chipBtn,
                      activo ? styles.chipBtnActive : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        activo ? styles.chipTextActive : null
                      ]}
                    >
                      {sx.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 5. Fecha de emisión */}
            <Text style={styles.fieldLabel}>5. Fecha de emisión</Text>
            <View style={styles.chipsWrap}>
              {[
                { label: "Últimos 7 días", dias: 7 },
                { label: "Último mes", dias: 30 }
              ].map((preset) => (
                <Pressable
                  key={preset.label}
                  accessibilityRole="button"
                  onPress={() =>
                    setBorradorFiltros((p) => ({
                      ...p,
                      fechaDesde: obtenerIsoDiasAtras(preset.dias),
                      fechaHasta: new Date().toISOString().slice(0, 10)
                    }))
                  }
                  style={styles.chipBtn}
                >
                  <Text style={styles.chipText}>{preset.label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setBorradorFiltros((p) => ({
                    ...p,
                    fechaDesde: `${new Date().getFullYear()}-01-01`,
                    fechaHasta: new Date().toISOString().slice(0, 10)
                  }))
                }
                style={styles.chipBtn}
              >
                <Text style={styles.chipText}>Este año</Text>
              </Pressable>
            </View>
            <View style={styles.rowTwoCols}>
              <View style={styles.colHalf}>
                <AccessibleInput
                  label="Desde (AAAA-MM-DD)"
                  value={borradorFiltros.fechaDesde}
                  onChangeText={(v) =>
                    setBorradorFiltros((p) => ({ ...p, fechaDesde: v }))
                  }
                  placeholder="2026-01-01"
                />
              </View>
              <View style={styles.colHalf}>
                <AccessibleInput
                  label="Hasta (AAAA-MM-DD)"
                  value={borradorFiltros.fechaHasta}
                  onChangeText={(v) =>
                    setBorradorFiltros((p) => ({ ...p, fechaHasta: v }))
                  }
                  placeholder="2026-12-31"
                />
              </View>
            </View>

            {/* 6. Categoría */}
            <Text style={styles.fieldLabel}>6. Categoría</Text>
            <View style={styles.chipsWrap}>
              {CATEGORIAS_CONSEJERIA.map((cat) => {
                const activa = borradorFiltros.categoria === cat.valor;
                return (
                  <Pressable
                    key={cat.valor}
                    testID={`filtro-cat-${cat.valor}`}
                    accessibilityRole="button"
                    onPress={() =>
                      setBorradorFiltros((p) => ({
                        ...p,
                        categoria: activa ? "" : cat.valor
                      }))
                    }
                    style={[
                      styles.chipBtn,
                      activa ? styles.chipBtnActive : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        activa ? styles.chipTextActive : null
                      ]}
                    >
                      {cat.etiqueta}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.stickyModalFooter}>
            <AccessibleButton
              testID="limpiar-filtros-btn"
              label="Limpiar filtros"
              variant="outline"
              style={styles.footerHalfBtn}
              onPress={() => setBorradorFiltros(FILTROS_VACIOS)}
            />
            <AccessibleButton
              testID="aplicar-filtros-btn"
              label={`Aplicar filtros (${totalBorrador})`}
              variant="primary"
              style={styles.footerHalfBtn}
              onPress={() => {
                setFiltros(borradorFiltros);
                setModalFiltrosAbierto(false);
              }}
            />
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal compromiso de secreto pastoral */}
      <Modal
        visible={Boolean(compromisoPendiente)}
        animationType="slide"
        onRequestClose={() => setCompromisoPendiente(null)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Compromiso de Secreto Pastoral
            </Text>
          </View>
          <View style={styles.modalBodyContent}>
            <AlertBanner
              tone="warning"
              message="Información confidencial en solo lectura (RN-06)"
              detail={`Al continuar vas a visualizar: ${compromisoPendiente?.etiqueta ?? "Nota confidencial"}. Tu aceptación y lectura quedarán registradas en la auditoría.`}
            />
            <Text style={styles.cardBody}>
              Me comprometo delante de Dios y del liderazgo de la iglesia a
              guardar estricta reserva, no fotografiar ni reenviar esta
              información y usarla únicamente para el acompañamiento pastoral.
            </Text>
            <View style={styles.spacerLg} />
            <AccessibleButton
              testID="confirmar-compromiso-btn"
              label="Acepto mantener secreto pastoral"
              variant="primary"
              loading={procesando}
              onPress={() => void handleAceptarCompromiso()}
            />
            <View style={styles.spacerSm} />
            <AccessibleButton
              label="Cancelar"
              variant="outline"
              onPress={() => setCompromisoPendiente(null)}
            />
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal nueva nota */}
      <Modal
        visible={modalNuevaAbierto}
        animationType="slide"
        onRequestClose={() => setModalNuevaAbierto(false)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Nueva Nota Confidencial</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setModalNuevaAbierto(false)}
              style={styles.closeModalBtn}
            >
              <Text style={styles.closeModalText}>Cerrar</Text>
            </Pressable>
          </View>
          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
          >
            <AccessibleInput
              label="Buscar persona acompañada"
              value={nuevaBusquedaPersona}
              onChangeText={setNuevaBusquedaPersona}
              placeholder="Escribí nombre o apellido..."
            />
            <View style={styles.chipsWrap}>
              {personasNuevaNota.map((p) => {
                const sel = nuevaPersonaId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    onPress={() => setNuevaPersonaId(p.id)}
                    style={[styles.chipBtn, sel ? styles.chipBtnActive : null]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sel ? styles.chipTextActive : null
                      ]}
                    >
                      {p.nombreCompleto}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Categoría</Text>
            <View style={styles.chipsWrap}>
              {CATEGORIAS_CONSEJERIA.map((cat) => {
                const activa = nuevaCategoria === cat.valor;
                return (
                  <Pressable
                    key={cat.valor}
                    accessibilityRole="button"
                    onPress={() => setNuevaCategoria(cat.valor)}
                    style={[
                      styles.chipBtn,
                      activa ? styles.chipBtnActive : null
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        activa ? styles.chipTextActive : null
                      ]}
                    >
                      {cat.etiqueta}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <AccessibleInput
              label="Título neutro (opcional)"
              value={nuevaTitulo}
              onChangeText={setNuevaTitulo}
              placeholder="Ej. Entrevista pastoral"
            />
            <AccessibleInput
              label="Contenido confidencial (se cifra con AES-256-GCM)"
              value={nuevaContenido}
              onChangeText={setNuevaContenido}
              multiline
              placeholder="Registrá los detalles con cuidado pastoral..."
            />
          </ScrollView>
          <View style={styles.stickyModalFooter}>
            <AccessibleButton
              label="Guardar nota cifrada"
              variant="primary"
              loading={procesando}
              onPress={() => void handleCrearNota()}
            />
          </View>
        </SafeAreaView>
      </Modal>

      {/* Modal compartir */}
      <Modal
        visible={Boolean(notasParaCompartir)}
        animationType="slide"
        onRequestClose={() => setNotasParaCompartir(null)}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              Compartir en Solo Lectura (
              {notasParaCompartir?.length ?? 0} nota/s)
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setNotasParaCompartir(null)}
              style={styles.closeModalBtn}
            >
              <Text style={styles.closeModalText}>Cerrar</Text>
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={styles.modalBodyContent}
          >
            <AccessibleInput
              label="Buscar pastor, anciano o líder"
              value={compartirBusquedaDest}
              onChangeText={setCompartirBusquedaDest}
              placeholder="Nombre o correo..."
            />
            <View style={styles.chipsWrap}>
              {destinatariosElegibles.map((dest) => {
                const sel = compartirDestinatarioId === dest.id;
                return (
                  <Pressable
                    key={dest.id}
                    accessibilityRole="button"
                    onPress={() => setCompartirDestinatarioId(dest.id)}
                    style={[styles.chipBtn, sel ? styles.chipBtnActive : null]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sel ? styles.chipTextActive : null
                      ]}
                    >
                      {dest.nombreCompleto}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!compartirModoLote && notasParaCompartir?.length === 1 ? (
              <View style={styles.switchRow}>
                <Text style={styles.switchLabel}>
                  Incluir futuras notas mías sobre esta persona
                </Text>
                <Switch
                  value={compartirIncluirFuturas}
                  onValueChange={setCompartirIncluirFuturas}
                />
              </View>
            ) : null}

            <AccessibleInput
              label="Motivo pastoral (obligatorio)"
              value={compartirMotivo}
              onChangeText={setCompartirMotivo}
              multiline
              placeholder="Explicá por qué compartís este acceso..."
            />
          </ScrollView>

          <View style={styles.stickyModalFooter}>
            <AccessibleButton
              label="Confirmar acceso de solo lectura"
              variant="primary"
              loading={procesando}
              onPress={() => void handleConfirmarCompartir()}
            />
          </View>
        </SafeAreaView>
      </Modal>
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
    paddingBottom: 40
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
  subTabsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: SIZES.gapMd
  },
  subTabBtn: {
    minHeight: SIZES.minTouchHeight,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: SIZES.borderRadius,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    justifyContent: "center"
  },
  subTabBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary
  },
  subTabText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  subTabTextActive: {
    color: COLORS.white
  },
  controlsBox: {
    marginBottom: SIZES.gapMd
  },
  toolbarButtons: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12
  },
  toolbarHalfBtn: {
    flex: 1
  },
  originPillsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12
  },
  chipBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    justifyContent: "center"
  },
  chipBtnActive: {
    backgroundColor: COLORS.primarySoftBg,
    borderColor: COLORS.primary
  },
  chipText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "600",
    color: COLORS.textPrimary
  },
  chipTextActive: {
    color: COLORS.primary
  },
  card: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    marginBottom: SIZES.gapMd
  },
  cardHeaderRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    marginBottom: 6
  },
  cardTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary
  },
  badgeCategory: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoftBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8
  },
  cardMeta: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginBottom: 6
  },
  cardBody: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    lineHeight: 24,
    marginTop: 4,
    marginBottom: 10
  },
  sharedBadgeBox: {
    backgroundColor: COLORS.primarySoftBg,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8
  },
  sharedBadgeText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  lockBox: {
    backgroundColor: COLORS.warningSoftBg,
    borderRadius: 10,
    padding: 12,
    marginTop: 6,
    marginBottom: 8
  },
  lockText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.warningText,
    fontWeight: "600",
    marginBottom: 10
  },
  cardActionsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8
  },
  actionHalfBtn: {
    flex: 1
  },
  loadingBox: {
    padding: 28,
    alignItems: "center"
  },
  loadingText: {
    marginTop: 10,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  emptyBox: {
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    padding: SIZES.cardPadding,
    marginBottom: SIZES.gapMd
  },
  emptyText: {
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textSecondary
  },
  compartidasSection: {
    gap: 8
  },
  sectionHeading: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginTop: 8,
    marginBottom: 6
  },
  acceptedText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.success,
    marginTop: 4
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: COLORS.background
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SIZES.screenPadding,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.cardTitle,
    fontWeight: "700",
    color: COLORS.textPrimary,
    flex: 1
  },
  closeModalBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: "center"
  },
  closeModalText: {
    fontSize: TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.primary
  },
  modalBody: {
    flex: 1
  },
  modalBodyContent: {
    padding: SIZES.screenPadding,
    paddingBottom: 32
  },
  fieldLabel: {
    fontSize: TYPOGRAPHY.label,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginBottom: 8,
    marginTop: 6
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: SIZES.gapMd
  },
  rowTwoCols: {
    flexDirection: "row",
    gap: 10
  },
  colHalf: {
    flex: 1
  },
  stickyModalFooter: {
    flexDirection: "row",
    gap: 10,
    padding: SIZES.screenPadding,
    borderTopWidth: 1.5,
    borderTopColor: COLORS.borderSubtle,
    backgroundColor: COLORS.card
  },
  footerHalfBtn: {
    flex: 1
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: COLORS.card,
    borderWidth: 1.5,
    borderColor: COLORS.borderSubtle,
    borderRadius: SIZES.borderRadius,
    padding: 14,
    marginBottom: SIZES.gapMd
  },
  switchLabel: {
    flex: 1,
    fontSize: TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: "600"
  },
  spacerSm: {
    height: 10
  },
  spacerLg: {
    height: 18
  }
});
