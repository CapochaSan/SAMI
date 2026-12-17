"use client";

import {
  AlertTriangle,
  ArrowRight,
  Bell,
  BellOff,
  BookOpen,
  Cake,
  CalendarDays,
  Check,
  CheckSquare,
  GraduationCap,
  Mail,
  MessageCircle,
  PhoneCall,
  Plus,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  UsersRound
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  BandejaSeguimientoWebItemDto,
  CanalContactoOperativoDto,
  ConfiguracionDashboardDto,
  CumpleaneroDelMesDto,
  DashboardResumenWebDto,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  OcurrenciaCalendarioDto,
  RolSistema,
  WidgetDashboardIdDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";

interface KpiEstadoConfig {
  estado: EstadoPersonaDto;
  titulo: string;
}

const KPIS_RECORRIDO: KpiEstadoConfig[] = [
  { estado: "VISITANTE_NUEVO", titulo: "Visitantes" },
  { estado: "ASISTENTE_RECURRENTE", titulo: "Recurrentes" },
  { estado: "EN_DISCIPULADO", titulo: "Discipulado" },
  { estado: "MIEMBRO_BAUTIZADO", titulo: "Miembros" }
];

const DEFAULT_WIDGETS_DASHBOARD: Array<{
  id: WidgetDashboardIdDto;
  visible: boolean;
  compacto?: boolean;
}> = [
  { id: "EMBUDO", visible: true, compacto: true },
  { id: "SEGUIMIENTOS", visible: true, compacto: true },
  { id: "CUMPLEANOS", visible: true, compacto: true },
  { id: "MINISTERIOS_FIJADOS", visible: true, compacto: true },
  { id: "MIS_TAREAS", visible: true, compacto: true },
  { id: "ACCESOS_RAPIDOS", visible: true, compacto: true },
  { id: "ASISTENCIA_CELULAS", visible: true, compacto: true },
  { id: "ESCUELA_BIBLICA", visible: true, compacto: true },
  { id: "ALERTAS_RECESOS", visible: true, compacto: true },
  { id: "PROXIMA_AGENDA", visible: true, compacto: true },
  { id: "SIN_SERVICIO", visible: true, compacto: true },
  { id: "NUEVOS_VISITANTES_SEMANA", visible: false, compacto: true },
  { id: "BAUTISMOS_RECIENTES", visible: false, compacto: true },
  { id: "PROXIMOS_CUMPLEANOS_MINISTERIO", visible: false, compacto: true },
  { id: "CELULAS_SIN_ENCARGADO", visible: false, compacto: true },
  { id: "ESPACIOS_RESERVADOS_HOY", visible: false, compacto: true },
  { id: "DISCIPULADO_EN_CURSO", visible: false, compacto: true },
  { id: "MIS_CLASES_ESCUELA_BIBLICA", visible: false, compacto: true },
  { id: "RESUMEN_FAMILIAS", visible: false, compacto: true },
  { id: "EQUIPOS_CON_VACANTES", visible: false, compacto: true },
  { id: "RECORDATORIOS_ACTAS_PENDIENTES", visible: false, compacto: true }
];

const ETIQUETA_WIDGET_DASHBOARD: Record<WidgetDashboardIdDto, string> = {
  EMBUDO: "Recorrido Congregacional",
  SEGUIMIENTOS: "Mis Seguimientos",
  CUMPLEANOS: "Cumpleaños del Mes",
  MINISTERIOS_FIJADOS: "Ministerios Fijados",
  PROXIMA_AGENDA: "Próxima Agenda",
  MIS_TAREAS: "Mis Tareas Pendientes",
  ACCESOS_RAPIDOS: "Accesos Rápidos",
  ASISTENCIA_CELULAS: "Asistencia de Células",
  ESCUELA_BIBLICA: "Escuela Bíblica / Clases",
  ALERTAS_RECESOS: "Alertas de Recesos",
  SIN_SERVICIO: "Miembros Sin Servicio",
  NUEVOS_VISITANTES_SEMANA: "Nuevos Visitantes (7 días)",
  BAUTISMOS_RECIENTES: "Bautismos Recientes (90 días)",
  PROXIMOS_CUMPLEANOS_MINISTERIO: "Cumpleaños de Mis Ministerios",
  CELULAS_SIN_ENCARGADO: "Células Sin Encargado",
  ESPACIOS_RESERVADOS_HOY: "Espacios Reservados Hoy",
  DISCIPULADO_EN_CURSO: "Discipulado en Curso",
  MIS_CLASES_ESCUELA_BIBLICA: "Mis Clases (Escuela Bíblica)",
  RESUMEN_FAMILIAS: "Resumen de Familias",
  EQUIPOS_CON_VACANTES: "Equipos con Vacantes",
  RECORDATORIOS_ACTAS_PENDIENTES: "Actas Pendientes (Agenda)"
};

function normalizarConfigDashboard(
  raw?: ConfiguracionDashboardDto | null
): ConfiguracionDashboardDto {
  const base = raw?.widgets ?? [];
  const widgets = [
    ...base.filter((w) =>
      DEFAULT_WIDGETS_DASHBOARD.some((d) => d.id === w.id)
    ),
    ...DEFAULT_WIDGETS_DASHBOARD.filter(
      (d) => !base.some((w) => w.id === d.id)
    )
  ];
  return {
    widgets,
    ministeriosFijadosIds: raw?.ministeriosFijadosIds ?? []
  };
}

function fechaCordobaIsoOffset(dias = 0): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

interface ContactoEnEspera {
  item: BandejaSeguimientoWebItemDto;
  canalContacto: CanalContactoOperativoDto;
  nota: string;
  confirmarAsistenteRecurrente: boolean;
}

function calcularDiasDesdeVisita(iso: string): number {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return 0;
  const diffMs = Date.now() - fecha.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function construirEnlaceSaludoWhatsApp(
  cumpleanero: CumpleaneroDelMesDto
): string {
  const digitos = cumpleanero.telefono.replace(/\D/g, "");
  const primerNombre = cumpleanero.nombreCompleto.split(" ")[0] ?? "";
  const texto = encodeURIComponent(
    `¡Muy feliz cumpleaños ${primerNombre}! Desde Iglesia Río de Vida te enviamos un abrazo grande y bendiciones en este día tan especial.`
  );
  return `https://wa.me/${digitos}?text=${texto}`;
}

function construirEnlaceBienvenidaWhatsApp(
  item: BandejaSeguimientoWebItemDto
): string {
  const digitos = item.personaTelefono.replace(/\D/g, "");
  const primerNombre = item.personaNombreCompleto.split(" ")[0] ?? "";
  const texto = encodeURIComponent(
    `¡Hola ${primerNombre}! Qué alegría haberte recibido en Iglesia Río de Vida. ¿Cómo estás?`
  );
  return `https://wa.me/${digitos}?text=${texto}`;
}

export function DashboardView() {
  const { usuario } = useAuth();
  const [resumen, setResumen] = useState<DashboardResumenWebDto | null>(null);
  const [bandeja, setBandeja] = useState<BandejaSeguimientoWebItemDto[]>([]);
  const [totalDisponiblesSeg, setTotalDisponiblesSeg] = useState(0);
  const [modalSuscripcionAbierto, setModalSuscripcionAbierto] = useState(false);
  const [disponiblesSeg, setDisponiblesSeg] = useState<
    BandejaSeguimientoWebItemDto[]
  >([]);
  const [cargandoDisponiblesSeg, setCargandoDisponiblesSeg] = useState(false);
  const [procesandoSuscripcionId, setProcesandoSuscripcionId] = useState<
    string | null
  >(null);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [enviandoRecordatorio, setEnviandoRecordatorio] = useState(false);
  const [mensajeRecordatorio, setMensajeRecordatorio] = useState<string | null>(
    null
  );

  const [itemActivo, setItemActivo] =
    useState<BandejaSeguimientoWebItemDto | null>(null);
  const [canalContacto, setCanalContacto] =
    useState<CanalContactoOperativoDto>("MENSAJE");
  const [notaContacto, setNotaContacto] = useState("");
  const [confirmarRecurrente, setConfirmarRecurrente] = useState(false);
  const [errorContacto, setErrorContacto] = useState<string | null>(null);

  const [contactoPendiente, setContactoPendiente] =
    useState<ContactoEnEspera | null>(null);
  const contactoPendienteRef = useRef<ContactoEnEspera | null>(null);
  const [errorSyncContacto, setErrorSyncContacto] = useState<string | null>(
    null
  );

  // Personalización del Dashboard
  const [configDashboard, setConfigDashboard] =
    useState<ConfiguracionDashboardDto>(() => normalizarConfigDashboard(null));
  const [proximosEventos, setProximosEventos] = useState<
    OcurrenciaCalendarioDto[]
  >([]);
  const [modalPersonalizar, setModalPersonalizar] = useState(false);
  const [draftWidgets, setDraftWidgets] = useState<
    Array<{ id: WidgetDashboardIdDto; visible: boolean; compacto?: boolean }>
  >(DEFAULT_WIDGETS_DASHBOARD);
  const [completandoTareaId, setCompletandoTareaId] = useState<string | null>(
    null
  );
  const [draftFijadosIds, setDraftFijadosIds] = useState<string[]>([]);
  const [guardandoPersonalizar, setGuardandoPersonalizar] = useState(false);
  const [errorPersonalizar, setErrorPersonalizar] = useState<string | null>(
    null
  );

  const puedeVerBandeja = usuario?.rol === RolSistema.LIDER_MINISTERIO;
  const puedeVerMinisterios =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO ||
    ministerios.length > 0;

  const cargarTablero = useCallback(async () => {
    try {
      const [resResumen, resMinisterios, resBandeja, resAgenda] = await Promise.all([
        samiWebApi.obtenerResumenDashboard(),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        puedeVerBandeja
          ? samiWebApi
              .listarBandejaSeguimiento({ alcance: "MIS_SUSCRIPCIONES" })
              .catch(() => ({
                totalPendientes: 0,
                totalDisponiblesParaTomar: 0,
                items: []
              }))
          : Promise.resolve({
              totalPendientes: 0,
              totalDisponiblesParaTomar: 0,
              items: []
            }),
        samiWebApi
          .obtenerCalendarioAgenda({
            desde: fechaCordobaIsoOffset(0),
            hasta: fechaCordobaIsoOffset(14)
          })
          .catch(() => null)
      ]);

      setResumen(resResumen);
      setConfigDashboard(
        normalizarConfigDashboard(resResumen.configuracionDashboard)
      );
      setProximosEventos(
        (resAgenda?.ocurrencias ?? [])
          .filter((o) => !o.suspendido && o.estado !== "CANCELADA")
          .slice(0, 5)
      );
      setMinisterios(resMinisterios.items);
      setBandeja(resBandeja.items);
      setTotalDisponiblesSeg(resBandeja.totalDisponiblesParaTomar ?? 0);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la vista de inicio."
      );
    } finally {
      setCargando(false);
    }
  }, [puedeVerBandeja]);

  useEffect(() => {
    void cargarTablero();
  }, [cargarTablero]);

  const confirmarEnvioContactoPendiente = useCallback(async () => {
    const pendiente = contactoPendienteRef.current;
    if (!pendiente) return;

    contactoPendienteRef.current = null;
    setContactoPendiente(null);

    try {
      await samiWebApi.registrarContactoOperativo({
        personaId: pendiente.item.personaId,
        seguimientoPendienteId: pendiente.item.seguimientoId,
        canalContacto: pendiente.canalContacto,
        nota: pendiente.nota,
        confirmarAsistenteRecurrente: pendiente.confirmarAsistenteRecurrente
      });
      await cargarTablero();
    } catch (err) {
      setErrorSyncContacto(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el contacto operativo. Volvé a intentarlo."
      );
      setBandeja((prev) => [pendiente.item, ...prev]);
    }
  }, [cargarTablero]);

  const deshacerContactoPendiente = useCallback(() => {
    const pendiente = contactoPendienteRef.current;
    if (!pendiente) return;

    contactoPendienteRef.current = null;
    setContactoPendiente(null);
    setBandeja((prev) => [pendiente.item, ...prev]);
  }, []);

  function abrirSheetContacto(item: BandejaSeguimientoWebItemDto) {
    setItemActivo(item);
    setCanalContacto("MENSAJE");
    setNotaContacto("");
    setConfirmarRecurrente(false);
    setErrorContacto(null);
  }

  async function abrirModalSuscripcionSeguimientos() {
    setModalSuscripcionAbierto(true);
    setCargandoDisponiblesSeg(true);
    try {
      const res = await samiWebApi.listarBandejaSeguimiento({
        alcance: "DISPONIBLES"
      });
      setDisponiblesSeg(res.items);
    } catch {
      setDisponiblesSeg([]);
    } finally {
      setCargandoDisponiblesSeg(false);
    }
  }

  async function manejarSuscribirse(item: BandejaSeguimientoWebItemDto) {
    setProcesandoSuscripcionId(item.personaId);
    try {
      await samiWebApi.suscribirseSeguimiento(item.personaId);
      setDisponiblesSeg((prev) =>
        prev.filter((i) => i.personaId !== item.personaId)
      );
      await cargarTablero();
    } catch (err) {
      setErrorSyncContacto(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos suscribirte a este seguimiento."
      );
    } finally {
      setProcesandoSuscripcionId(null);
    }
  }

  async function manejarDesuscribirse(item: BandejaSeguimientoWebItemDto) {
    setProcesandoSuscripcionId(item.personaId);
    try {
      await samiWebApi.desuscribirseSeguimiento(item.personaId);
      setBandeja((prev) => prev.filter((i) => i.personaId !== item.personaId));
      await cargarTablero();
    } catch (err) {
      setErrorSyncContacto(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar este seguimiento de tu lista."
      );
    } finally {
      setProcesandoSuscripcionId(null);
    }
  }

  function manejarConfirmacionSheet(event: FormEvent) {
    event.preventDefault();
    if (!itemActivo) return;

    if (notaContacto.trim().length < 5) {
      setErrorContacto(
        "Escribí una breve nota operativa de al menos 5 caracteres."
      );
      return;
    }

    if (contactoPendienteRef.current) {
      void confirmarEnvioContactoPendiente();
    }

    const nuevoPendiente: ContactoEnEspera = {
      item: itemActivo,
      canalContacto,
      nota: notaContacto.trim(),
      confirmarAsistenteRecurrente: confirmarRecurrente
    };

    setErrorSyncContacto(null);
    setBandeja((prev) =>
      prev.filter((i) => i.seguimientoId !== itemActivo.seguimientoId)
    );
    contactoPendienteRef.current = nuevoPendiente;
    setContactoPendiente(nuevoPendiente);
    setItemActivo(null);
  }

  async function dispararRecordatorioAhora() {
    setEnviandoRecordatorio(true);
    setMensajeRecordatorio(null);
    try {
      const res = await samiWebApi.notificarCumpleanosAhora();
      setMensajeRecordatorio(res.mensaje);
    } catch (err) {
      setMensajeRecordatorio(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el recordatorio en este momento."
      );
    } finally {
      setEnviandoRecordatorio(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando inicio...
      </div>
    );
  }

  if (error || !resumen) {
    return (
      <div
        role="alert"
        className="rounded-2xl bg-[#FDECEC] p-6 text-base font-semibold text-[#B91C1C] dark:bg-red-950/50 dark:text-red-200"
      >
        {error ?? "No pudimos cargar los datos del tablero."}
      </div>
    );
  }

  const totalActivos = resumen.embudo.totalActivos;
  const { totalSiervosUnicos, totalEncargadosUnicos } = (() => {
    const siervosSet = new Set<string>();
    const encargadosSet = new Set<string>();
    for (const min of ministerios) {
      for (const integ of min.integrantesActivos) {
        if (integ.rolEnMinisterio !== "ASISTENTE_MINISTERIO") {
          siervosSet.add(integ.personaId);
        }
        if (
          integ.rolEnMinisterio === "TITULAR_LIDER" ||
          Boolean(integ.esEncargado)
        ) {
          encargadosSet.add(integ.personaId);
        }
      }
    }
    return {
      totalSiervosUnicos: siervosSet.size,
      totalEncargadosUnicos: encargadosSet.size
    };
  })();
  const totalMembresia = resumen.embudo.MIEMBRO_BAUTIZADO;
  const porcentajeMembresia =
    totalActivos > 0 ? Math.round((totalMembresia / totalActivos) * 100) : 0;
  const esVistaGlobal = resumen.alcance !== "MINISTERIOS_ASIGNADOS";
  const mostrarSeguimientos =
    resumen.mostrarSeguimientos !== undefined
      ? resumen.mostrarSeguimientos
      : puedeVerBandeja;

  const esPastoralOAdmin =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.ADMIN_SISTEMA ||
    usuario?.rol === RolSistema.PASTOR_ANCIANO;

  const widgetAutorizado = (id: WidgetDashboardIdDto): boolean => {
    if (id === "EMBUDO") return esVistaGlobal;
    if (id === "SEGUIMIENTOS") return mostrarSeguimientos;
    if (id === "SIN_SERVICIO" || id === "CELULAS_SIN_ENCARGADO") {
      return esPastoralOAdmin;
    }
    if (id === "EQUIPOS_CON_VACANTES") {
      return esPastoralOAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;
    }
    if (id === "ESCUELA_BIBLICA") {
      return (
        (resumen.widgetsExtras?.escuelaBiblica?.length ?? 0) > 0 ||
        ministerios.some((m) => m.admiteSubgrupos)
      );
    }
    return true;
  };

  async function manejarCompletarTareaDashboard(
    ministerioId: string,
    asigId: string
  ) {
    setCompletandoTareaId(asigId);
    try {
      await samiWebApi.actualizarAsignacionTareaMinisterio(
        ministerioId,
        asigId,
        { estado: "COMPLETADA" }
      );
      setResumen((prev) =>
        prev && prev.widgetsExtras
          ? {
              ...prev,
              widgetsExtras: {
                ...prev.widgetsExtras,
                misTareas: prev.widgetsExtras.misTareas.filter(
                  (t) => t.id !== asigId
                )
              }
            }
          : prev
      );
    } catch {
      // Silencioso si falla temporalmente
    } finally {
      setCompletandoTareaId(null);
    }
  }

  const abrirPersonalizarInicio = () => {
    setErrorPersonalizar(null);
    setDraftWidgets(configDashboard.widgets);
    setDraftFijadosIds(configDashboard.ministeriosFijadosIds);
    setModalPersonalizar(true);
  };

  const manejarGuardarPersonalizar = async (e: FormEvent) => {
    e.preventDefault();
    setErrorPersonalizar(null);
    setGuardandoPersonalizar(true);
    const payload: ConfiguracionDashboardDto = {
      widgets: draftWidgets,
      ministeriosFijadosIds: draftFijadosIds
    };
    try {
      const res = await samiWebApi.guardarConfiguracionDashboard(payload);
      const normalizada = normalizarConfigDashboard(res.configuracionDashboard);
      setConfigDashboard(normalizada);
      setResumen((prev) =>
        prev ? { ...prev, configuracionDashboard: normalizada } : prev
      );
      setModalPersonalizar(false);
      void cargarTablero();
    } catch (err) {
      setErrorPersonalizar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar tu configuración de Inicio."
      );
    } finally {
      setGuardandoPersonalizar(false);
    }
  };

  const ministeriosMostrados =
    configDashboard.ministeriosFijadosIds.length > 0
      ? ministerios.filter((m) =>
          configDashboard.ministeriosFijadosIds.includes(m.id)
        )
      : ministerios.slice(0, 6);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Encabezado compacto estilo SAAC */}
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            {esVistaGlobal ? "Inicio" : "Mi Panel"}
          </h1>
          <p className="mt-0.5 hidden text-[15px] text-[#6E6B63] sm:block dark:text-[#9E9B93]">
            {esVistaGlobal
              ? "Resumen general de la congregación en tiempo real"
              : "Tus ministerios, cumpleaños de integrantes y seguimiento asignado"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={abrirPersonalizarInicio}
            aria-label="Personalizar Inicio"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] sm:min-h-[42px] sm:px-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
            <span className="hidden sm:inline">Personalizar Inicio</span>
          </button>

          <Link
            href={esVistaGlobal ? "/personas" : "/ministerios"}
            className="hidden min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] lg:inline-flex"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>
              {esVistaGlobal ? "Directorio de Personas" : "Ir a Mis Ministerios"}
            </span>
          </Link>
        </div>
      </header>

      {/* Bento Grid limpio estilo SAAC */}
      <div className="grid grid-cols-1 gap-3 sm:gap-5 lg:grid-cols-12">
        {configDashboard.widgets
          .filter((w) => w.visible && widgetAutorizado(w.id))
          .map((w) => {
            const compacto = w.compacto ?? true;
            if (w.id === "EMBUDO") {
              return (
          <BentoCard
            key="EMBUDO"
            compactMobile={compacto}
            className="lg:col-span-12"
            icon={<Users className="h-4 w-4" />}
            title="Recorrido Congregacional"
            subtitle="Distribución actual de personas activas según su vínculo en la iglesia"
            action={
              <Link
                href="/personas"
                aria-label="Ver directorio"
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg px-1.5 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
              >
                <span className="hidden sm:inline">Ver directorio</span>
                <ArrowRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <div className="flex flex-wrap items-end justify-between gap-2.5">
              <div>
                <p className="text-[13.5px] text-[#78746C] dark:text-[#9E9B93]">
                  Personas activas acompañadas
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <p className="text-[32px] font-bold leading-none tracking-tight text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                    {totalActivos}
                  </p>
                  <p className="text-[15px] font-medium text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                    <span>activas</span>
                    <span className="mx-1.5 opacity-60" aria-hidden="true">
                      ·
                    </span>
                    <Link
                      href="/ministerios"
                      className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      {totalSiervosUnicos}{" "}
                      {totalSiervosUnicos === 1 ? "siervo" : "siervos"}
                      {totalEncargadosUnicos > 0
                        ? ` (${totalEncargadosUnicos} ${totalEncargadosUnicos === 1 ? "encargado" : "encargados"})`
                        : ""}
                    </Link>
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#E6F2F4] px-3 py-1 text-[12.5px] font-semibold text-[#005A70] tabular-nums dark:bg-[#005A70]/30 dark:text-[#67C6D4]">
                {porcentajeMembresia}% membresía oficial
              </span>
            </div>

            {/* Barra de progreso en acento único #005A70 sobre pista #EAE6DE */}
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EAE6DE] sm:mt-4 dark:bg-[#242725]">
              <div
                className="h-full rounded-full bg-[#005A70] transition-all"
                style={{ width: `${Math.max(porcentajeMembresia, 6)}%` }}
              />
            </div>

            {/* Sub-tarjetas arena suaves: grilla simétrica 2x2 en móvil y 4 columnas en pantallas amplias */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-5 sm:grid-cols-4 sm:gap-2.5">
              {KPIS_RECORRIDO.map((kpi) => {
                const cantidad = resumen.embudo[kpi.estado];
                return (
                  <Link
                    key={kpi.estado}
                    href={`/personas?estado=${kpi.estado}`}
                    className="rounded-xl bg-[#F5F3EE] p-2.5 transition [@media(hover:hover)]:hover:bg-[#EAE6DE] active:bg-[#EAE6DE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70]/50 sm:p-3.5 dark:bg-[#242725] [@media(hover:hover)]:dark:hover:bg-[#2E312F]"
                  >
                    <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#6E6B63] dark:text-[#9E9B93]">
                      {kpi.titulo}
                    </p>
                    <p className="mt-0.5 text-[19px] font-bold leading-tight text-[#1C1B18] tabular-nums sm:mt-1.5 sm:text-[22px] dark:text-[#F3F2EE]">
                      {cantidad}
                    </p>
                  </Link>
                );
              })}
            </div>
          </BentoCard>
              );
            }

            if (w.id === "SEGUIMIENTOS") {
              return (
          <BentoCard
            key="SEGUIMIENTOS"
            compactMobile={compacto}
            className="lg:col-span-5"
            icon={<PhoneCall className="h-4 w-4" />}
            title="Mis Seguimientos"
            subtitle="Personas a cuyo seguimiento te suscribiste"
            action={
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[12px] font-semibold tabular-nums ${
                    bandeja.length > 0
                      ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]"
                  }`}
                >
                  {bandeja.length} activo(s)
                </span>
                {puedeVerBandeja ? (
                  <button
                    type="button"
                    onClick={() => void abrirModalSuscripcionSeguimientos()}
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#005A70] px-2.5 text-[12px] font-semibold text-white transition hover:bg-[#004657]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Suscribirme
                      {totalDisponiblesSeg > 0
                        ? ` (${totalDisponiblesSeg})`
                        : ""}
                    </span>
                  </button>
                ) : null}
              </div>
            }
          >
            <div id="seguimientos">
              {errorSyncContacto ? (
                <div
                  role="alert"
                  className="mb-3 rounded-xl bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C]"
                >
                  {errorSyncContacto}
                </div>
              ) : null}

              {!puedeVerBandeja ? (
                <div className="space-y-4">
                  <p className="text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
                    No tenés seguimientos asignados en este momento.
                  </p>
                </div>
              ) : bandeja.length === 0 ? (
                <div className="space-y-3 rounded-xl bg-[#F5F3EE] p-6 text-center dark:bg-[#242725]">
                  <p className="text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Sin seguimientos suscriptos
                  </p>
                  <p className="text-[13.5px] text-[#6E6B63] dark:text-[#9E9B93]">
                    Elegí a quiénes vas a acompañar para ver solo tus
                    seguimientos aquí.
                  </p>
                  <button
                    type="button"
                    onClick={() => void abrirModalSuscripcionSeguimientos()}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Ver disponibles
                      {totalDisponiblesSeg > 0
                        ? ` (${totalDisponiblesSeg})`
                        : ""}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {bandeja.slice(0, 6).map((item) => {
                    const diasDesdeVisita = calcularDiasDesdeVisita(
                      item.fechaVisita
                    );
                    return (
                      <div key={item.seguimientoId} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              href={`/personas/${item.personaId}`}
                              className="block truncate text-[15px] font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                            >
                              {item.personaNombreCompleto}
                            </Link>
                            <p className="text-[13px] text-[#78746C] tabular-nums dark:text-[#9E9B93]">
                              {item.personaTelefono}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B45309] tabular-nums dark:bg-amber-950/60 dark:text-amber-300">
                              {diasDesdeVisita === 0
                                ? "Hoy"
                                : `Hace ${diasDesdeVisita} d`}
                            </span>
                            <button
                              type="button"
                              disabled={procesandoSuscripcionId === item.personaId}
                              onClick={() => void manejarDesuscribirse(item)}
                              title="Dejar de hacer seguimiento"
                              aria-label={`Dejar seguimiento de ${item.personaNombreCompleto}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#78746C] transition hover:bg-[#F5F3EE] hover:text-[#B91C1C] dark:hover:bg-[#242725]"
                            >
                              <BellOff className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex gap-2">
                          <a
                            href={construirEnlaceBienvenidaWhatsApp(item)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-[13.5px] font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                          >
                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => abrirSheetContacto(item)}
                            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-[13.5px] font-semibold text-white transition hover:bg-[#004657]"
                          >
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Contactado</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </BentoCard>
              );
            }

            if (w.id === "CUMPLEANOS") {
              return (
        <BentoCard
          key="CUMPLEANOS"
          compactMobile={compacto}
          className="lg:col-span-7"
          icon={<Cake className="h-4 w-4" />}
          title={`Cumpleaños de ${resumen.mesActualNombre}`}
          subtitle={
            esVistaGlobal
              ? "Personas activas ordenadas por día del mes"
              : "Cumpleaños de integrantes de tus ministerios"
          }
          action={
            <div id="cumpleanos" className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#F2EFE9] px-2.5 py-1 text-[12px] font-semibold text-[#6E6B63] tabular-nums dark:bg-[#242725] dark:text-[#9E9B93]">
                {resumen.cumpleanosDelMes.length} en este mes
              </span>
              {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
                <button
                  type="button"
                  disabled={enviandoRecordatorio}
                  onClick={() => void dispararRecordatorioAhora()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-[13px] font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] disabled:opacity-60 dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {enviandoRecordatorio ? "Enviando..." : "Notificar hoy"}
                  </span>
                </button>
              ) : null}
            </div>
          }
        >
          {mensajeRecordatorio ? (
            <div
              role="status"
              className="mb-3 rounded-xl bg-[#E6F2F4] px-4 py-3 text-sm font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
            >
              {mensajeRecordatorio}
            </div>
          ) : null}

          {resumen.cumpleanosDelMes.length === 0 ? (
            <div className="rounded-xl bg-[#F5F3EE] p-6 text-center text-[14.5px] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
              No hay cumpleaños registrados con fecha de nacimiento para{" "}
              {resumen.mesActualNombre}.
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
              {resumen.cumpleanosDelMes.map((persona) => {
                const telefonoLimpio = persona.telefono?.trim() ?? "";
                return (
                  <div
                    key={persona.personaId}
                    className="flex items-center justify-between gap-2.5 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl font-bold tabular-nums ${
                          persona.esHoy
                            ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                        }`}
                      >
                        <span className="text-[16px] leading-none">
                          {persona.diaDelMes}
                        </span>
                        <span className="text-[10px] uppercase">
                          {resumen.mesActualNombre.slice(0, 3)}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/personas/${persona.personaId}`}
                            className="break-words text-[16px] font-semibold leading-snug text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                          >
                            {persona.nombreCompleto}
                          </Link>
                          {persona.esHoy ? (
                            <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
                              Hoy
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-[13.5px] text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                          Cumple {persona.edadQueCumple} años
                          {telefonoLimpio ? ` · ${telefonoLimpio}` : ""}
                        </p>
                      </div>
                    </div>

                    {telefonoLimpio ? (
                      <a
                        href={construirEnlaceSaludoWhatsApp(persona)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Saludar por WhatsApp a ${persona.nombreCompleto}`}
                        className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#E6F2F4] px-3 text-[13.5px] font-semibold text-[#005A70] transition active:scale-[0.98] [@media(hover:hover)]:hover:bg-[#D5E9ED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70]/50 dark:bg-[#005A70]/30 dark:text-[#7DD3DF] [@media(hover:hover)]:dark:hover:bg-[#005A70]/45"
                      >
                        <MessageCircle
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Saludar</span>
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>
              );
            }

            if (w.id === "MINISTERIOS_FIJADOS") {
              return (
        <BentoCard
          key="MINISTERIOS_FIJADOS"
          compactMobile={compacto}
          className={!esVistaGlobal && mostrarSeguimientos ? "lg:col-span-12" : "lg:col-span-5"}
          icon={<UsersRound className="h-4 w-4" />}
          title={
            configDashboard.ministeriosFijadosIds.length > 0
              ? "Ministerios Fijados"
              : esVistaGlobal
                ? "Ministerios y Equipos"
                : "Tus Ministerios"
          }
          subtitle={
            configDashboard.ministeriosFijadosIds.length > 0
              ? "Acceso rápido en 1 toque a tus áreas frecuentes"
              : esVistaGlobal
                ? "Ocupación actual de áreas activas"
                : "Portales ministeriales habilitados para tu usuario"
          }
          action={
            puedeVerMinisterios ? (
              <Link
                href="/ministerios"
                className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
              >
                <span>{esVistaGlobal ? "Organizar" : "Abrir portales"}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null
          }
        >
          {ministeriosMostrados.length === 0 ? (
            <div className="rounded-xl bg-[#F5F3EE] p-6 text-center text-[14.5px] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
              {esVistaGlobal
                ? "Aún no hay ministerios registrados."
                : "Todavía no tenés ministerios asignados. Un pastor o administrador puede habilitarte acceso desde Usuarios."}
            </div>
          ) : (
            <div className="space-y-4">
              {ministeriosMostrados.map((min) => {
                const integrantes = min.integrantesActivos.length;
                const barraPct = Math.min(100, Math.max(10, integrantes * 20));
                return (
                  <Link
                    key={min.id}
                    href={`/ministerios/${min.id}`}
                    className="-mx-2 block rounded-xl px-2 py-2 transition active:bg-[#EFECE6] [@media(hover:hover)]:hover:bg-[#F7F5F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70]/50 dark:active:bg-[#2A2E2C] [@media(hover:hover)]:dark:hover:bg-[#242725]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {min.nombre}
                        </span>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            min.esSensible
                              ? "border-[#F3C6C6] bg-[#FDECEC] text-[#991B1B] dark:border-red-900/60 dark:bg-red-950/60 dark:text-red-200"
                              : "border-[#DCD8CE] bg-[#EFECE6] text-[#3F3D38] dark:border-[#3A3E3C] dark:bg-[#272B29] dark:text-[#E5E3DD]"
                          }`}
                        >
                          {min.esSensible ? "Sensible" : "Apoyo"}
                        </span>
                      </div>
                      <span className="shrink-0 text-[13.5px] font-semibold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                        {integrantes} int.
                      </span>
                    </div>

                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EAE6DE] dark:bg-[#242725]">
                      <div
                        className="h-full rounded-full bg-[#005A70]"
                        style={{
                          width: `${barraPct}%`,
                          backgroundColor: min.colorAcento || "#005A70"
                        }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </BentoCard>
              );
            }

            if (w.id === "PROXIMA_AGENDA") {
              return (
                <BentoCard
                  key="PROXIMA_AGENDA"
                  compactMobile={compacto}
                  className="lg:col-span-12"
                  icon={<CalendarDays className="h-4 w-4" />}
                  title="Próxima Agenda"
                  subtitle="Próximas actividades y reuniones en los próximos 14 días"
                  action={
                    <Link
                      href="/agenda"
                      className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Abrir agenda</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {proximosEventos.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay eventos programados para los próximos 14 días.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {proximosEventos.map((ev) => (
                        <Link
                          key={ev.clave}
                          href="/agenda"
                          className="flex flex-col justify-between rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3 transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                        >
                          <div className="space-y-0.5">
                            <p className="text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                              {ev.fecha} · {ev.horaInicio}
                            </p>
                            <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {ev.titulo}
                            </p>
                          </div>
                          {ev.ministerioNombre || ev.lugar ? (
                            <p className="mt-1 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                              {[ev.ministerioNombre, ev.lugar]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          ) : null}
                        </Link>
                      ))}
                    </div>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "MIS_TAREAS") {
              const tareas = resumen.widgetsExtras?.misTareas ?? [];
              return (
                <BentoCard
                  key="MIS_TAREAS"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<CheckSquare className="h-4 w-4" />}
                  title="Mis Tareas Pendientes"
                  subtitle="Asignaciones de ministerio pendientes para vos"
                  action={
                    <Link
                      href="/ministerios"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ministerios</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {tareas.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No tenés tareas pendientes asignadas.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {tareas.map((t) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-2.5 py-2 first:pt-0 last:pb-0"
                        >
                          <label className="flex min-w-0 cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              disabled={completandoTareaId === t.id}
                              checked={false}
                              onChange={() =>
                                void manejarCompletarTareaDashboard(
                                  t.ministerioId,
                                  t.id
                                )
                              }
                              className="h-4 w-4 shrink-0 accent-[#005A70]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                {t.tituloEvento}
                              </p>
                              <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                {t.ministerioNombre} · {t.fecha}
                              </p>
                            </div>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "ACCESOS_RAPIDOS") {
              return (
                <BentoCard
                  key="ACCESOS_RAPIDOS"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<Plus className="h-4 w-4" />}
                  title="Accesos Rápidos"
                  subtitle="Atajos frecuentes según tu rol"
                >
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Link
                      href="/personas?nuevo=1"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white transition hover:bg-[#004657]"
                    >
                      <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>+ Visitante</span>
                    </Link>
                    <Link
                      href="/agenda"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                      <span>Agenda</span>
                    </Link>
                    <Link
                      href="/celulas"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                      <span>Células</span>
                    </Link>
                    <Link
                      href="/personas"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <Search className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                      <span>Buscar</span>
                    </Link>
                  </div>
                </BentoCard>
              );
            }

            if (w.id === "ASISTENCIA_CELULAS") {
              const cel = resumen.widgetsExtras?.asistenciaCelulas ?? {
                totalCelulas: 0,
                alDiaEstaSemana: 0,
                pendientesEstaSemana: 0
              };
              return (
                <BentoCard
                  key="ASISTENCIA_CELULAS"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<BookOpen className="h-4 w-4" />}
                  title="Asistencia de Células"
                  subtitle="Estado semanal de registro de encuentros"
                  action={
                    <Link
                      href="/celulas"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver células</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-[#F5F3EE] p-2.5 text-center dark:bg-[#242725]">
                      <p className="text-[11px] font-semibold uppercase text-[#6E6B63]">
                        Total
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                        {cel.totalCelulas}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#E6F2F4] p-2.5 text-center dark:bg-[#0F2A30]">
                      <p className="text-[11px] font-semibold uppercase text-[#005A70] dark:text-[#7DD3DF]">
                        Al día
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                        {cel.alDiaEstaSemana}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FEF3E6] p-2.5 text-center dark:bg-[#2B2214]">
                      <p className="text-[11px] font-semibold uppercase text-[#B45309] dark:text-[#FCD39D]">
                        Pendientes
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#B45309] dark:text-[#FCD39D]">
                        {cel.pendientesEstaSemana}
                      </p>
                    </div>
                  </div>
                </BentoCard>
              );
            }

            if (w.id === "ESCUELA_BIBLICA") {
              const clases = resumen.widgetsExtras?.escuelaBiblica ?? [];
              return (
                <BentoCard
                  key="ESCUELA_BIBLICA"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<GraduationCap className="h-4 w-4" />}
                  title="Escuela Bíblica / Clases"
                  subtitle="Últimos temas bíblicos dictados por clase"
                >
                  {clases.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay clases registradas aún.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {clases.slice(0, 4).map((cl) => (
                        <li key={cl.id} className="py-2 first:pt-0 last:pb-0">
                          <Link
                            href={`/ministerios/${cl.ministerioId}/clases/${cl.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                {cl.nombre}
                              </p>
                              <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                {cl.ultimoTemaBiblico
                                  ? `Tema: ${cl.ultimoTemaBiblico}`
                                  : "Sin clases dictadas"}
                              </p>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#005A70]" aria-hidden="true" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "ALERTAS_RECESOS") {
              const alertas = resumen.widgetsExtras?.alertasRecesos ?? [];
              if (alertas.length === 0) return null;
              return (
                <BentoCard
                  key="ALERTAS_RECESOS"
                  compactMobile={compacto}
                  className="border-[#F3D7B3] bg-[#FFFBEB]/70 lg:col-span-6 dark:border-[#5C411D] dark:bg-[#2B2214]/60"
                  icon={<AlertTriangle className="h-4 w-4 text-[#B45309]" />}
                  title="Alertas de Recesos y Suspensiones"
                  subtitle="Períodos activos esta semana"
                  action={
                    <Link
                      href="/agenda"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#B45309] hover:underline dark:text-[#FCD39D]"
                    >
                      <span>Ver agenda</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <ul className="space-y-1.5">
                    {alertas.map((al) => (
                      <li
                        key={al.id}
                        className="flex items-center justify-between gap-2 text-xs font-medium text-[#92400E] dark:text-[#FCD34D]"
                      >
                        <span className="truncate font-semibold">{al.titulo}</span>
                        <span className="shrink-0 tabular-nums">
                          {al.fechaInicio}
                          {al.fechaFin ? ` al ${al.fechaFin}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </BentoCard>
              );
            }

            if (w.id === "SIN_SERVICIO") {
              const total = resumen.widgetsExtras?.sinServicioTotal;
              if (total === null || total === undefined) return null;
              return (
                <BentoCard
                  key="SIN_SERVICIO"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<Users className="h-4 w-4" />}
                  title="Miembros Sin Servicio"
                  subtitle="Miembros bautizados activos sin asignación ministerial o de célula"
                  action={
                    <Link
                      href="/personas?estado=MIEMBRO_BAUTIZADO"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver miembros</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                      {total}
                    </p>
                    <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      disponibles para invitar a servir
                    </span>
                  </div>
                </BentoCard>
              );
            }

            if (w.id === "NUEVOS_VISITANTES_SEMANA") {
              const lista = resumen.widgetsExtras?.nuevosVisitantesSemana ?? [];
              return (
                <BentoCard
                  key="NUEVOS_VISITANTES_SEMANA"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<UserPlus className="h-4 w-4" />}
                  title="Nuevos Visitantes (7 días)"
                  subtitle="Últimos visitantes registrados esta semana"
                  action={
                    <Link
                      href="/personas?estado=VISITANTE_NUEVO"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver todos</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hubo visitantes nuevos en los últimos 7 días.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((v) => (
                        <li key={v.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href={`/personas/${v.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {v.nombreCompleto}
                            </span>
                            <span className="shrink-0 text-xs tabular-nums text-[#6E6B63]">
                              {v.fechaVisita}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "BAUTISMOS_RECIENTES") {
              const bau = resumen.widgetsExtras?.bautismosRecientes ?? {
                total: 0,
                items: []
              };
              return (
                <BentoCard
                  key="BAUTISMOS_RECIENTES"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<Users className="h-4 w-4" />}
                  title="Bautismos Recientes (90 días)"
                  subtitle={`${bau.total} miembro(s) bautizados en los últimos 90 días`}
                  action={
                    <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                      {bau.total}
                    </span>
                  }
                >
                  {bau.items.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay bautismos registrados en los últimos 90 días.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {bau.items.map((b) => (
                        <li key={b.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href={`/personas/${b.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {b.nombreCompleto}
                            </span>
                            <span className="shrink-0 text-xs tabular-nums text-[#6E6B63]">
                              {b.fechaBautismo}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "PROXIMOS_CUMPLEANOS_MINISTERIO") {
              const lista =
                resumen.widgetsExtras?.proximosCumpleanosMinisterio ?? [];
              return (
                <BentoCard
                  key="PROXIMOS_CUMPLEANOS_MINISTERIO"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<Cake className="h-4 w-4" />}
                  title="Cumpleaños de Mis Ministerios"
                  subtitle="Próximos 14 días en tus áreas"
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay cumpleaños próximos en los próximos 14 días.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((c) => (
                        <li key={c.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href={`/personas/${c.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {c.nombreCompleto}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#F5F3EE] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#242725] dark:text-[#7DD3DF]">
                              {c.fechaDiaMes}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "CELULAS_SIN_ENCARGADO") {
              const lista = resumen.widgetsExtras?.celulasSinEncargado ?? [];
              return (
                <BentoCard
                  key="CELULAS_SIN_ENCARGADO"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<AlertTriangle className="h-4 w-4 text-[#B45309]" />}
                  title="Células Sin Encargado"
                  subtitle="Células activas que requieren líder asignado"
                  action={
                    <Link
                      href="/celulas"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver células</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Todas las células activas tienen encargado asignado.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((c) => (
                        <li key={c.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href={`/celulas/${c.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {c.nombre}
                            </span>
                            <span className="shrink-0 text-xs text-[#6E6B63]">
                              {c.ministerioNombre}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "ESPACIOS_RESERVADOS_HOY") {
              const lista = resumen.widgetsExtras?.espaciosReservadosHoy ?? [];
              return (
                <BentoCard
                  key="ESPACIOS_RESERVADOS_HOY"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<CalendarDays className="h-4 w-4" />}
                  title="Espacios Reservados Hoy"
                  subtitle="Aulas y salones ocupados en el día"
                  action={
                    <Link
                      href="/agenda"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Agenda</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay salones reservados para hoy.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((e) => (
                        <li
                          key={e.id}
                          className="flex items-center justify-between gap-2 py-1.5 text-sm first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {e.espacioNombre}
                            </p>
                            <p className="truncate text-xs text-[#6E6B63]">
                              {e.titulo}
                            </p>
                          </div>
                          <span className="shrink-0 text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                            {e.horaInicio}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "DISCIPULADO_EN_CURSO") {
              const total = resumen.widgetsExtras?.discipuladoEnCursoTotal ?? 0;
              return (
                <BentoCard
                  key="DISCIPULADO_EN_CURSO"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<BookOpen className="h-4 w-4" />}
                  title="Discipulado en Curso"
                  subtitle="Personas actualmente en etapa de discipulado"
                  action={
                    <Link
                      href="/personas?estado=EN_DISCIPULADO"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver listado</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                      {total}
                    </p>
                    <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      personas en formación
                    </span>
                  </div>
                </BentoCard>
              );
            }

            if (w.id === "MIS_CLASES_ESCUELA_BIBLICA") {
              const lista =
                resumen.widgetsExtras?.misClasesEscuelaBiblica ?? [];
              return (
                <BentoCard
                  key="MIS_CLASES_ESCUELA_BIBLICA"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<GraduationCap className="h-4 w-4" />}
                  title="Mis Clases (Escuela Bíblica)"
                  subtitle="Aulas donde participás como maestro o encargado"
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No tenés clases asignadas actualmente.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((cl) => (
                        <li
                          key={cl.id}
                          className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {cl.nombre}
                            </p>
                            <p className="text-xs text-[#6E6B63]">
                              {cl.rol === "ENCARGADO_CLASE"
                                ? "Encargado de clase"
                                : "Maestro"}
                            </p>
                          </div>
                          <Link
                            href={`/ministerios/${cl.ministerioId}/clases/${cl.id}`}
                            className="shrink-0 rounded-xl bg-[#005A70] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#004657]"
                          >
                            Pasar asistencia
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "RESUMEN_FAMILIAS") {
              const fam = resumen.widgetsExtras?.resumenFamilias ?? {
                totalFamilias: 0,
                sinFamiliaVinculada: 0
              };
              return (
                <BentoCard
                  key="RESUMEN_FAMILIAS"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<UsersRound className="h-4 w-4" />}
                  title="Resumen de Familias"
                  subtitle="Grupos familiares activos y personas sin grupo"
                  action={
                    <Link
                      href="/familias"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ver familias</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-[#F5F3EE] p-2.5 text-center dark:bg-[#242725]">
                      <p className="text-[11px] font-semibold uppercase text-[#6E6B63]">
                        Familias
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                        {fam.totalFamilias}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FEF3E6] p-2.5 text-center dark:bg-[#2B2214]">
                      <p className="text-[11px] font-semibold uppercase text-[#B45309] dark:text-[#FCD39D]">
                        Sin familia
                      </p>
                      <p className="mt-0.5 text-xl font-bold tabular-nums text-[#B45309] dark:text-[#FCD39D]">
                        {fam.sinFamiliaVinculada}
                      </p>
                    </div>
                  </div>
                </BentoCard>
              );
            }

            if (w.id === "EQUIPOS_CON_VACANTES") {
              const lista = resumen.widgetsExtras?.equiposConVacantes ?? [];
              return (
                <BentoCard
                  key="EQUIPOS_CON_VACANTES"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<Users className="h-4 w-4" />}
                  title="Equipos con Vacantes"
                  subtitle="Ministerios activos con menos de 3 siervos"
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Todos tus ministerios cuentan con al menos 3 siervos.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((m) => (
                        <li key={m.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href={`/ministerios/${m.id}`}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {m.nombre}
                            </span>
                            <span className="shrink-0 rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#B45309]">
                              {m.totalSiervos} siervo(s)
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            if (w.id === "RECORDATORIOS_ACTAS_PENDIENTES") {
              const lista =
                resumen.widgetsExtras?.recordatoriosActasPendientes ?? [];
              return (
                <BentoCard
                  key="RECORDATORIOS_ACTAS_PENDIENTES"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<CalendarDays className="h-4 w-4" />}
                  title="Actas Pendientes (14 días)"
                  subtitle="Reuniones recientes sin nota general cargada"
                  action={
                    <Link
                      href="/agenda"
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>Ir a agenda</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  }
                >
                  {lista.length === 0 ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      No hay actas pendientes en los últimos 14 días.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {lista.map((r) => (
                        <li key={r.id} className="py-1.5 first:pt-0 last:pb-0">
                          <Link
                            href="/agenda"
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {r.titulo}
                            </span>
                            <span className="shrink-0 text-xs tabular-nums text-[#6E6B63]">
                              {r.fecha}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </BentoCard>
              );
            }

            return null;
          })}
      </div>

      {/* BottomSheet para Suscribirse a Seguimientos Pendientes */}
      <BottomSheet
        open={modalSuscripcionAbierto}
        title="Suscribirme a Seguimientos"
        subtitle="Elegí a qué personas querés acompañar personalmente. Solo las que elijas aparecerán en tu panel."
        onClose={() => setModalSuscripcionAbierto(false)}
      >
        {cargandoDisponiblesSeg ? (
          <p className="py-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Buscando seguimientos pendientes...
          </p>
        ) : disponiblesSeg.length === 0 ? (
          <div className="rounded-xl bg-[#F5F3EE] p-6 text-center dark:bg-[#242725]">
            <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              No hay más seguimientos pendientes disponibles
            </p>
            <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              También podés suscribirte desde la ficha individual de cualquier
              persona.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {disponiblesSeg.map((item) => {
              const dias = calcularDiasDesdeVisita(item.fechaVisita);
              const acompanantes = item.acompanantes ?? [];
              return (
                <div
                  key={item.seguimientoId}
                  className="flex flex-col justify-between gap-2.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/personas/${item.personaId}`}
                      className="block truncate text-[15px] font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE]"
                    >
                      {item.personaNombreCompleto}
                    </Link>
                    <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                      {item.personaTelefono} ·{" "}
                      {dias === 0 ? "Visitó hoy" : `Hace ${dias} día(s)`}
                    </p>
                    <p className="mt-0.5 text-xs text-[#78746C] dark:text-[#9E9B93]">
                      {acompanantes.length > 0
                        ? `Acompañado por: ${acompanantes.map((a) => a.nombre).join(", ")}`
                        : "Sin acompañante asignado todavía"}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={procesandoSuscripcionId === item.personaId}
                    onClick={() => void manejarSuscribirse(item)}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
                  >
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {procesandoSuscripcionId === item.personaId
                        ? "Suscribiendo..."
                        : "Suscribirme"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </BottomSheet>

      {/* BottomSheet para Registrar Contacto Operativo (RN-04) */}
      <BottomSheet
        open={Boolean(itemActivo)}
        closeOnBackdropClick={false}
        title={
          itemActivo
            ? `Registrar contacto con ${itemActivo.personaNombreCompleto}`
            : "Registrar contacto"
        }
        subtitle="Esta nota queda en el seguimiento operativo del equipo de bienvenida."
        onClose={() => setItemActivo(null)}
      >
        <form onSubmit={manejarConfirmacionSheet} className="space-y-4">
          {errorContacto ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorContacto}
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Medio de contacto
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "MENSAJE", label: "WhatsApp" },
                  { id: "LLAMADA", label: "Llamada" },
                  { id: "VISITA_PRESENCIAL", label: "Visita" }
                ] as const
              ).map((opcion) => (
                <button
                  key={opcion.id}
                  type="button"
                  onClick={() => setCanalContacto(opcion.id)}
                  className={`flex min-h-[46px] items-center justify-center rounded-xl text-sm font-semibold transition ${
                    canalContacto === opcion.id
                      ? "bg-[#005A70] text-white"
                      : "bg-[#F2EFE9] text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {opcion.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="dashboard-nota-contacto"
              className="mb-1.5 block text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota operativa *
            </label>
            <textarea
              id="dashboard-nota-contacto"
              rows={3}
              required
              value={notaContacto}
              onChange={(e) => setNotaContacto(e.target.value)}
              placeholder="Ej. Conversamos por WhatsApp, agradeció la bienvenida y volverá el domingo."
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl bg-[#F5F3EE] p-3.5 dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={confirmarRecurrente}
              onChange={(e) => setConfirmarRecurrente(e.target.checked)}
              className="h-5 w-5 accent-[#005A70]"
            />
            <span className="text-[15px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              Confirmar que ya asiste regularmente (Pasar a Asistente Recurrente)
            </span>
          </label>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setItemActivo(null)}
              className="inline-flex min-h-[46px] items-center justify-center rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Guardar contacto</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      <UndoSnackbar
        open={Boolean(contactoPendiente)}
        message={
          contactoPendiente
            ? `Contacto con ${contactoPendiente.item.personaNombreCompleto} registrado.`
            : ""
        }
        durationMs={5000}
        onUndo={deshacerContactoPendiente}
        onDismiss={() => void confirmarEnvioContactoPendiente()}
      />

      {/* BottomSheet: Personalizar Inicio */}
      <BottomSheet
        open={modalPersonalizar}
        title="Personalizar Inicio"
        subtitle="Elegí qué tarjetas mostrar, su orden y tus ministerios fijados."
        onClose={() => setModalPersonalizar(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarPersonalizar(e)}
          className="space-y-5"
        >
          {errorPersonalizar ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorPersonalizar}
            </p>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
              Tarjetas visibles y orden
            </p>
            <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
              {draftWidgets
                .filter((w) => widgetAutorizado(w.id))
                .map((w, idx, arr) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <label className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={w.visible}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setDraftWidgets((prev) =>
                            prev.map((item) =>
                              item.id === w.id
                                ? { ...item, visible: nextVal }
                                : item
                            )
                          );
                        }}
                        className="h-4 w-4 accent-[#005A70]"
                      />
                      <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {ETIQUETA_WIDGET_DASHBOARD[w.id]}
                      </span>
                    </label>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const nextCompact = !(w.compacto ?? true);
                          setDraftWidgets((prev) =>
                            prev.map((item) =>
                              item.id === w.id
                                ? { ...item, compacto: nextCompact }
                                : item
                            )
                          );
                        }}
                        title="Modo compacto en móvil"
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                          w.compacto ?? true
                            ? "border-[#005A70]/40 bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4]/40 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                            : "border-[#E6E3DC] bg-white text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]"
                        }`}
                      >
                        Compacto
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => {
                          const prevItem = arr[idx - 1];
                          if (!prevItem) return;
                          setDraftWidgets((prev) => {
                            const next = [...prev];
                            const a = next.findIndex((x) => x.id === w.id);
                            const b = next.findIndex(
                              (x) => x.id === prevItem.id
                            );
                            if (a >= 0 && b >= 0) {
                              const tmp = next[a]!;
                              next[a] = next[b]!;
                              next[b] = tmp;
                            }
                            return next;
                          });
                        }}
                        aria-label={`Subir ${ETIQUETA_WIDGET_DASHBOARD[w.id]}`}
                        className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === arr.length - 1}
                        onClick={() => {
                          const nextItem = arr[idx + 1];
                          if (!nextItem) return;
                          setDraftWidgets((prev) => {
                            const next = [...prev];
                            const a = next.findIndex((x) => x.id === w.id);
                            const b = next.findIndex(
                              (x) => x.id === nextItem.id
                            );
                            if (a >= 0 && b >= 0) {
                              const tmp = next[a]!;
                              next[a] = next[b]!;
                              next[b] = tmp;
                            }
                            return next;
                          });
                        }}
                        aria-label={`Bajar ${ETIQUETA_WIDGET_DASHBOARD[w.id]}`}
                        className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                      >
                        ↓
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          </div>

          {ministerios.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Ministerios fijados ({draftFijadosIds.length})
              </p>
              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Si no fijás ninguno, se muestran los primeros ministerios visibles.
              </p>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-[#E6E3DC] p-2 dark:border-[#2B2E2C]">
                {ministerios.map((m) => {
                  const marcado = draftFijadosIds.includes(m.id);
                  return (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                    >
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setDraftFijadosIds((prev) => [...prev, m.id]);
                          } else {
                            setDraftFijadosIds((prev) =>
                              prev.filter((id) => id !== m.id)
                            );
                          }
                        }}
                        className="h-4 w-4 accent-[#005A70]"
                      />
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {m.nombre}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-[#EFECE6] bg-white pt-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <button
              type="button"
              onClick={() => setModalPersonalizar(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoPersonalizar}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoPersonalizar ? "Guardando..." : "Guardar preferencias"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
