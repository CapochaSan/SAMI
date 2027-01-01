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
  ChevronDown,
  ChevronUp,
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
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  formatWhatsAppUrl
} from "@sami/contracts";
import { MisProximosTurnosWidget } from "./MisProximosTurnosWidget";
import { AlertasAusenciasWidget } from "../acompanamiento/AlertasAusenciasWidget";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "../../shared/query/sami-query-client";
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
import { OdometerNumber } from "../../components/ui/OdometerNumber";
import { BentoCard } from "../../shared/ui/BentoCard";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";
import { UsuariosEnLineaCard } from "../admin/UsuariosEnLineaCard";
import { MisLecturasFavoritosWidget } from "./MisLecturasFavoritosWidget";
import { PlanLecturaHoyWidget } from "../lectura-biblica/PlanLecturaHoyWidget";
import { PortadaIglesiaWidget } from "./PortadaIglesiaWidget";
import {
  guardarPortadaAjusteLocal,
  normalizarConfigDashboard
} from "./dashboard-config";
import { useBandejaNotificaciones } from "../notificaciones/useBandejaNotificaciones";

interface KpiEstadoConfig {
  estado: EstadoPersonaDto;
  titulo: string;
}

const KPIS_RECORRIDO: Array<KpiEstadoConfig & { corto: string }> = [
  { estado: "VISITANTE_NUEVO", titulo: "Visitantes", corto: "Visit." },
  { estado: "ASISTENTE_RECURRENTE", titulo: "Recurrentes", corto: "Recurr." },
  { estado: "EN_DISCIPULADO", titulo: "Discipulado", corto: "Discip." },
  { estado: "MIEMBRO_BAUTIZADO", titulo: "Miembros", corto: "Miemb." }
];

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
  const primerNombre = cumpleanero.nombreCompleto.split(" ")[0] ?? "";
  return (
    formatWhatsAppUrl(
      cumpleanero.telefono,
      `¡Muy feliz cumpleaños ${primerNombre}! Desde Iglesia Río de Vida te enviamos un abrazo grande y bendiciones en este día tan especial.`
    ) ?? "#"
  );
}

function construirEnlaceBienvenidaWhatsApp(
  item: BandejaSeguimientoWebItemDto
): string {
  const primerNombre = item.personaNombreCompleto.split(" ")[0] ?? "";
  return (
    formatWhatsAppUrl(
      item.personaTelefono,
      `¡Hola ${primerNombre}! Qué alegría haberte recibido en Iglesia Río de Vida. ¿Cómo estás?`
    ) ?? "#"
  );
}

export function DashboardView() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const { bandeja: bandejaNotif } = useBandejaNotificaciones();
  const cachedResumen = queryClient.getQueryData<DashboardResumenWebDto>(
    samiQueryKeys.dashboard()
  );
  const cachedMinisterios = queryClient.getQueryData<{
    total: number;
    items: MinisterioWebItemDto[];
  }>(samiQueryKeys.ministeriosLista());
  const cachedBandeja = queryClient.getQueryData<{
    totalPendientes: number;
    totalDisponiblesParaTomar?: number;
    items: BandejaSeguimientoWebItemDto[];
  }>(samiQueryKeys.dashboardBandeja());
  const [resumen, setResumen] = useState<DashboardResumenWebDto | null>(
    cachedResumen ?? null
  );
  const [bandeja, setBandeja] = useState<BandejaSeguimientoWebItemDto[]>(
    cachedBandeja?.items ?? []
  );
  const [totalDisponiblesSeg, setTotalDisponiblesSeg] = useState(
    cachedBandeja?.totalDisponiblesParaTomar ?? 0
  );
  const [modalSuscripcionAbierto, setModalSuscripcionAbierto] = useState(false);
  const [disponiblesSeg, setDisponiblesSeg] = useState<
    BandejaSeguimientoWebItemDto[]
  >([]);
  const [cargandoDisponiblesSeg, setCargandoDisponiblesSeg] = useState(false);
  const [procesandoSuscripcionId, setProcesandoSuscripcionId] = useState<
    string | null
  >(null);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>(
    cachedMinisterios?.items ?? []
  );
  const [cargando, setCargando] = useState(!cachedResumen);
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
  const esSuperAdmin = usuario?.esSuperAdmin === true;
  const [configDashboard, setConfigDashboard] =
    useState<ConfiguracionDashboardDto>(() =>
      normalizarConfigDashboard(null, { esSuperAdmin })
    );
  const [proximosEventos, setProximosEventos] = useState<
    OcurrenciaCalendarioDto[]
  >([]);
  const [soloEspecialesAgenda, setSoloEspecialesAgenda] = useState(false);
  const [embudoExpandidoMobile, setEmbudoExpandidoMobile] = useState(false);
  const [mostrarTodosCumpleanosMobile, setMostrarTodosCumpleanosMobile] =
    useState(false);
  const [completandoTareaId, setCompletandoTareaId] = useState<string | null>(
    null
  );

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem(
        "sami_dashboard_proxima_agenda_solo_especiales"
      );
      if (guardado === "1") {
        setSoloEspecialesAgenda(true);
      }
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }, []);

  const toggleSoloEspecialesAgenda = useCallback(() => {
    setSoloEspecialesAgenda((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(
          "sami_dashboard_proxima_agenda_solo_especiales",
          next ? "1" : "0"
        );
      } catch {
        // Ignorar si localStorage no está disponible
      }
      return next;
    });
  }, []);

  const puedeVerBandeja = usuario?.rol === RolSistema.LIDER_MINISTERIO;
  const puedeVerMinisterios =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO ||
    ministerios.length > 0;

  const cargarTablero = useCallback(async (forceRefresh = false) => {
    try {
      const desdeAgenda = fechaCordobaIsoOffset(0);
      const hastaAgenda = fechaCordobaIsoOffset(14);
      const staleTime = forceRefresh ? 0 : SAMI_QUERY_STALE_TIME_MS;

      const [resResumen, resMinisterios, resBandeja, resAgenda] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: samiQueryKeys.dashboard(),
          queryFn: () => samiWebApi.obtenerResumenDashboard(),
          staleTime
        }),
        queryClient
          .fetchQuery({
            queryKey: samiQueryKeys.ministeriosLista(),
            queryFn: () => samiWebApi.listarMinisterios(),
            staleTime
          })
          .catch(() => ({ total: 0, items: [] })),
        puedeVerBandeja
          ? queryClient
              .fetchQuery({
                queryKey: samiQueryKeys.dashboardBandeja(),
                queryFn: () =>
                  samiWebApi.listarBandejaSeguimiento({
                    alcance: "MIS_SUSCRIPCIONES"
                  }),
                staleTime
              })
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
        queryClient
          .fetchQuery({
            queryKey: samiQueryKeys.dashboardAgenda(desdeAgenda, hastaAgenda),
            queryFn: () =>
              samiWebApi.obtenerCalendarioAgenda({
                desde: desdeAgenda,
                hasta: hastaAgenda
              }),
            staleTime
          })
          .catch(() => null)
      ]);

      const normCfg = normalizarConfigDashboard(
        resResumen.configuracionDashboard,
        {
          esSuperAdmin: usuario?.esSuperAdmin === true
        }
      );
      if (normCfg.portadaAjuste) {
        guardarPortadaAjusteLocal(normCfg.portadaAjuste);
      }
      setResumen(resResumen);
      setConfigDashboard(normCfg);
      setProximosEventos(
        (resAgenda?.ocurrencias ?? []).filter(
          (o) => !o.suspendido && o.estado !== "CANCELADA"
        )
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
  }, [puedeVerBandeja, queryClient, usuario?.esSuperAdmin]);

  useEffect(() => {
    setConfigDashboard(
      normalizarConfigDashboard(resumen?.configuracionDashboard ?? null, {
        esSuperAdmin: usuario?.esSuperAdmin === true
      })
    );
  }, [resumen?.configuracionDashboard, usuario?.esSuperAdmin]);

  useEffect(() => {
    void cargarTablero(false);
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
      await cargarTablero(true);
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
      await cargarTablero(true);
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
      await cargarTablero(true);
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
    if (id === "USUARIOS_EN_LINEA") return usuario?.esSuperAdmin === true;
    if (id === "EMBUDO") return esVistaGlobal;
    if (id === "SEGUIMIENTOS") return mostrarSeguimientos;
    if (id === "SIN_SERVICIO" || id === "CELULAS_SIN_ENCARGADO") {
      return esPastoralOAdmin;
    }
    if (id === "EQUIPOS_CON_VACANTES") {
      return esPastoralOAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;
    }
    if (id === "ALERTAS_AUSENCIAS") {
      return (
        esPastoralOAdmin ||
        usuario?.rol === RolSistema.LIDER_MINISTERIO ||
        Boolean(usuario?.personaId)
      );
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

  const ministeriosMostrados =
    configDashboard.ministeriosFijadosIds.length > 0
      ? ministerios.filter((m) =>
          configDashboard.ministeriosFijadosIds.includes(m.id)
        )
      : ministerios.slice(0, 6);

  return (
    <div className="space-y-3 pb-4 sm:space-y-6 sm:pb-6">
      {/* Encabezado compacto estilo SAAC */}
      <header className="hidden items-center justify-between gap-2 md:flex">
        <div className="min-w-0">
          <h1 className="truncate text-[19px] font-semibold tracking-tight text-[#1C1B18] sm:text-[22px] dark:text-[#F3F2EE]">
            {esVistaGlobal ? "Inicio" : "Mi Panel"}
          </h1>
          <p className="mt-0.5 hidden text-[15px] text-[#6E6B63] sm:block dark:text-[#9E9B93]">
            {esVistaGlobal
              ? "Resumen general de la congregación en tiempo real"
              : "Tus ministerios, cumpleaños de integrantes y seguimiento asignado"}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href="/configuracion?tab=inicio"
            aria-label="Personalizar Inicio"
            className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F7F5F0] sm:min-h-[42px] sm:px-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <SlidersHorizontal className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
            <span className="hidden sm:inline">Personalizar Inicio</span>
          </Link>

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

      {/* Bento Grid limpio estilo SAAC (tiras completas arriba + masonry 2 columnas sin huecos) */}
      {(() => {
        const widgetsVisibles = configDashboard.widgets.filter(
          (w) => w.visible && widgetAutorizado(w.id)
        );
        const esAnchoCompleto = (id: string) =>
          id === "USUARIOS_EN_LINEA" ||
          id === "PORTADA_IGLESIA" ||
          id === "EMBUDO" ||
          id === "ACCESOS_RAPIDOS";
        const widgetsAnchoCompleto = widgetsVisibles.filter((w) =>
          esAnchoCompleto(w.id)
        );
        const widgetsMasonry = widgetsVisibles.filter(
          (w) => !esAnchoCompleto(w.id)
        );

        const renderWidget = (w: (typeof widgetsVisibles)[number]) => {
            const compacto = w.compacto ?? true;
            if (w.id === "EMBUDO") {
              return (
                <div key="EMBUDO" className="w-full">
                  {/* Móvil (< md): widget compacto con micro-grilla 4 cols y expandible */}
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 md:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Users
                          className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-[15px] font-semibold text-[var(--text)]">
                          Recorrido Congregacional
                        </h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEmbudoExpandidoMobile((prev) => !prev)
                          }
                          aria-expanded={embudoExpandidoMobile}
                          aria-label={
                            embudoExpandidoMobile
                              ? "Contraer detalle de recorrido"
                              : "Expandir detalle de recorrido"
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] transition active:bg-black/[0.04]"
                        >
                          {embudoExpandidoMobile ? (
                            <ChevronUp
                              className="h-4 w-4"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronDown
                              className="h-4 w-4"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          )}
                        </button>
                        <Link
                          href="/personas"
                          aria-label="Ver directorio"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#005A70] transition active:bg-black/[0.04] dark:text-[#67C6D4]"
                        >
                          <ArrowRight
                            className="h-4 w-4"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </div>

                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                      <div className="flex min-w-0 items-baseline gap-1.5">
                        <span className="text-[22px] font-semibold leading-none tracking-tight text-[var(--text)] tabular-nums">
                          <OdometerNumber value={totalActivos} />
                        </span>
                        <span className="truncate text-[13px] text-[var(--text-muted)] tabular-nums">
                          activas · {totalSiervosUnicos}{" "}
                          {totalSiervosUnicos === 1 ? "siervo" : "siervos"}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[12px] font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]">
                        {porcentajeMembresia}% membresía
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#EAE6DE] dark:bg-[#242725]">
                      <div
                        className="h-full rounded-full bg-[#005A70] transition-all"
                        style={{ width: `${Math.max(porcentajeMembresia, 6)}%` }}
                      />
                    </div>

                    <div className="mt-2.5 grid grid-cols-4 divide-x divide-[var(--border)] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--background)]/50">
                      {KPIS_RECORRIDO.map((kpi) => {
                        const cantidad = resumen.embudo[kpi.estado];
                        return (
                          <Link
                            key={kpi.estado}
                            href={`/personas?estado=${kpi.estado}`}
                            className="px-1 py-2 text-center transition active:bg-black/[0.04]"
                          >
                            <p className="text-[15px] font-semibold leading-tight text-[var(--text)] tabular-nums">
                              <OdometerNumber value={cantidad} />
                            </p>
                            <p className="mt-0.5 truncate text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                              {kpi.corto}
                            </p>
                          </Link>
                        );
                      })}
                    </div>

                    {embudoExpandidoMobile ? (
                      <div className="mt-2.5 space-y-2 border-t border-[var(--border)] pt-2.5">
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <span className="text-[var(--text-muted)]">
                            Equipo en ministerios
                          </span>
                          <Link
                            href="/ministerios"
                            className="font-semibold text-[#005A70] tabular-nums hover:underline dark:text-[#67C6D4]"
                          >
                            {totalSiervosUnicos}{" "}
                            {totalSiervosUnicos === 1 ? "siervo" : "siervos"}
                            {totalEncargadosUnicos > 0
                              ? ` (${totalEncargadosUnicos} ${totalEncargadosUnicos === 1 ? "encargado" : "encargados"})`
                              : ""}
                          </Link>
                        </div>
                        <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--background)]/40">
                          {KPIS_RECORRIDO.map((kpi) => {
                            const cantidad = resumen.embudo[kpi.estado];
                            const pct =
                              totalActivos > 0
                                ? Math.round((cantidad / totalActivos) * 100)
                                : 0;
                            return (
                              <Link
                                key={kpi.estado}
                                href={`/personas?estado=${kpi.estado}`}
                                className="flex min-h-[40px] items-center justify-between gap-2 px-3 py-1.5 text-[13px]"
                              >
                                <span className="font-medium text-[var(--text)]">
                                  {kpi.titulo}
                                </span>
                                <span className="tabular-nums text-[var(--text-muted)]">
                                  <strong className="font-semibold text-[var(--text)]">
                                    {cantidad}
                                  </strong>{" "}
                                  ({pct}%)
                                </span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </section>

                  {/* Desktop (>= md): diseño original intacto */}
                  <BentoCard
                    compactMobile={compacto}
                    className="hidden w-full md:block"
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
                            <OdometerNumber value={totalActivos} />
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

                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#EAE6DE] sm:mt-4 dark:bg-[#242725]">
                      <div
                        className="h-full rounded-full bg-[#005A70] transition-all"
                        style={{ width: `${Math.max(porcentajeMembresia, 6)}%` }}
                      />
                    </div>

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
                              <OdometerNumber value={cantidad} />
                            </p>
                          </Link>
                        );
                      })}
                    </div>
                  </BentoCard>
                </div>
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
              const cumpleanosVisiblesMobile = mostrarTodosCumpleanosMobile
                ? resumen.cumpleanosDelMes
                : resumen.cumpleanosDelMes.slice(0, 2);
              return (
                <div key="CUMPLEANOS" className="w-full">
                  {/* Móvil (< md): máx 2 visibles + "Ver todos (N)" */}
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 md:hidden">
                    <div className="flex items-center justify-between gap-2 pb-2.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Cake
                          className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-[15px] font-semibold text-[var(--text)]">
                          Cumpleaños de {resumen.mesActualNombre}
                        </h2>
                        <span className="shrink-0 rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                          {resumen.cumpleanosDelMes.length}
                        </span>
                      </div>
                      {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
                        <button
                          type="button"
                          disabled={enviandoRecordatorio}
                          onClick={() => void dispararRecordatorioAhora()}
                          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] bg-[#F5F3EE] px-2.5 text-[12px] font-semibold text-[#1C1B18] disabled:opacity-60 dark:bg-[#242725] dark:text-[#F3F2EE]"
                        >
                          <Mail className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {enviandoRecordatorio ? "..." : "Notificar hoy"}
                          </span>
                        </button>
                      ) : null}
                    </div>

                    {mensajeRecordatorio ? (
                      <div
                        role="status"
                        className="mb-2 rounded-lg bg-[#E6F2F4] px-3 py-2 text-[12.5px] font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
                      >
                        {mensajeRecordatorio}
                      </div>
                    ) : null}

                    {resumen.cumpleanosDelMes.length === 0 ? (
                      <p className="border-t border-[var(--border)] pt-2.5 text-[13px] text-[var(--text-muted)]">
                        No hay cumpleaños registrados en {resumen.mesActualNombre}.
                      </p>
                    ) : (
                      <>
                        <div>
                          {cumpleanosVisiblesMobile.map((persona) => {
                            const telefonoLimpio = persona.telefono?.trim() ?? "";
                            return (
                              <div
                                key={persona.personaId}
                                className="flex items-center justify-between gap-2.5 border-t border-[var(--border)] py-2.5"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <div
                                    className={`w-10 shrink-0 rounded-lg py-1 text-center font-bold tabular-nums ${
                                      persona.esHoy
                                        ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
                                        : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                                    }`}
                                  >
                                    <p className="text-[15px] leading-none">
                                      {persona.diaDelMes}
                                    </p>
                                    <p className="mt-0.5 text-[10px] uppercase leading-none">
                                      {resumen.mesActualNombre.slice(0, 3)}
                                    </p>
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5">
                                      <Link
                                        href={`/personas/${persona.personaId}`}
                                        className="truncate text-[14.5px] font-medium text-[var(--text)]"
                                      >
                                        {persona.nombreCompleto}
                                      </Link>
                                      {persona.esHoy ? (
                                        <span className="shrink-0 rounded-full bg-[#FEF3E6] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
                                          Hoy
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="text-[12px] text-[var(--text-muted)] tabular-nums">
                                      Cumple {persona.edadQueCumple} años
                                    </p>
                                  </div>
                                </div>

                                {telefonoLimpio ? (
                                  <a
                                    href={construirEnlaceSaludoWhatsApp(persona)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Saludar por WhatsApp a ${persona.nombreCompleto}`}
                                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#E6F2F4] px-3 text-[13px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                  >
                                    <MessageCircle
                                      className="h-3.5 w-3.5 shrink-0"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                    <span>Saludar</span>
                                  </a>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>

                        {resumen.cumpleanosDelMes.length > 2 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setMostrarTodosCumpleanosMobile((prev) => !prev)
                            }
                            className="mt-0.5 flex min-h-[44px] w-full items-center justify-center gap-1 border-t border-[var(--border)] text-[13px] font-semibold text-[#005A70] dark:text-[#67C6D4]"
                          >
                            <span>
                              {mostrarTodosCumpleanosMobile
                                ? "Mostrar menos"
                                : `Ver todos (${resumen.cumpleanosDelMes.length})`}
                            </span>
                            {mostrarTodosCumpleanosMobile ? (
                              <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            )}
                          </button>
                        ) : null}
                      </>
                    )}
                  </section>

                  {/* Desktop (>= md): diseño original intacto */}
                  <BentoCard
                    compactMobile={compacto}
                    stackActionMobile
                    className="hidden w-full md:block"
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
                </div>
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
              const eventosFiltrados = soloEspecialesAgenda
                ? proximosEventos.filter(
                    (ev) =>
                      !(
                        ev.origen === "CRONOGRAMA" &&
                        !ev.reunionId &&
                        !ev.suspendido &&
                        ev.tipo !== "REPROGRAMACION" &&
                        ev.tipo !== "SUSPENSION_GLOBAL" &&
                        ev.cantidadNotas === 0
                      )
                  )
                : proximosEventos;
              const eventosMostrados = eventosFiltrados.slice(0, 5);
              const eventosMostradosMobile = eventosFiltrados.slice(0, 3);
              return (
                <div key="PROXIMA_AGENDA" className="w-full">
                  {/* Móvil (< md): cabecera 1 fila + máx 3 filas de 2 líneas */}
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 md:hidden">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <CalendarDays
                          className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <h2 className="truncate text-[15px] font-semibold text-[var(--text)]">
                          Próxima Agenda
                        </h2>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={soloEspecialesAgenda}
                          onClick={toggleSoloEspecialesAgenda}
                          className={`inline-flex h-8 items-center rounded-lg border px-2 text-[12px] font-semibold transition ${
                            soloEspecialesAgenda
                              ? "border-[#005A70] bg-[#005A70] text-white"
                              : "border-[var(--border)] bg-[#F7F5F0] text-[var(--text-muted)] dark:bg-[#242725]"
                          }`}
                        >
                          Especiales
                        </button>
                        <Link
                          href="/agenda"
                          className="inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#005A70] dark:text-[#67C6D4]"
                        >
                          <span>Ver</span>
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>

                    {eventosMostradosMobile.length === 0 ? (
                      <p className="mt-2 border-t border-[var(--border)] pt-2.5 text-[13px] text-[var(--text-muted)]">
                        {soloEspecialesAgenda
                          ? "Sin eventos especiales en los próximos 14 días."
                          : "Sin eventos programados en los próximos 14 días."}
                      </p>
                    ) : (
                      <div className="mt-2 divide-y divide-[var(--border)] border-t border-[var(--border)]">
                        {eventosMostradosMobile.map((ev) => {
                          const finalizada = ev.estadoEfectivo === "FINALIZADA";
                          const enCurso = Boolean(ev.enCurso);
                          return (
                          <Link
                            key={ev.clave}
                            href="/agenda"
                            className={`block py-2.5 transition active:bg-black/[0.02] ${
                              finalizada ? "opacity-50 hover:opacity-85" : ""
                            }`}
                          >
                            <p className="flex items-center gap-1.5 truncate text-[14.5px] font-medium text-[var(--text)]">
                              <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                                {ev.fecha.slice(5)} · {ev.horaInicio}
                                {ev.horaFin ? `–${ev.horaFin}` : ""}
                              </span>
                              <span className="truncate">{ev.titulo}</span>
                              {enCurso ? (
                                <span className="shrink-0 rounded-full bg-[#0F4C5C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F4C5C] dark:text-[#7DD3DF]">
                                  En curso
                                </span>
                              ) : finalizada ? (
                                <span className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] dark:bg-white/10">
                                  Finalizada
                                </span>
                              ) : null}
                            </p>
                            {ev.ministerioNombre || ev.lugar ? (
                              <p className="mt-0.5 truncate text-[12.5px] text-[var(--text-muted)]">
                                {[ev.ministerioNombre, ev.lugar]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                          </Link>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Desktop (>= md): diseño original intacto */}
                  <BentoCard
                    compactMobile={compacto}
                    stackActionMobile
                    className="hidden w-full md:block"
                    icon={<CalendarDays className="h-4 w-4" />}
                    title="Próxima Agenda"
                    subtitle="Próximas actividades y reuniones en los próximos 14 días"
                    action={
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={soloEspecialesAgenda}
                          onClick={toggleSoloEspecialesAgenda}
                          className={`inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-semibold transition ${
                            soloEspecialesAgenda
                              ? "border-[#005A70] bg-[#005A70] text-white dark:border-[#67C6D4] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                              : "border-[#E6E3DC] bg-[#F7F5F0] text-[#6E6B63] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
                          }`}
                        >
                          Solo especiales
                        </button>
                        <Link
                          href="/agenda"
                          className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[#005A70] hover:underline dark:text-[#67C6D4]"
                        >
                          <span>Abrir agenda</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    }
                  >
                    {eventosMostrados.length === 0 ? (
                      <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        {soloEspecialesAgenda
                          ? "No hay eventos especiales programados para los próximos 14 días."
                          : "No hay eventos programados para los próximos 14 días."}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {eventosMostrados.map((ev) => {
                          const finalizada = ev.estadoEfectivo === "FINALIZADA";
                          const enCurso = Boolean(ev.enCurso);
                          return (
                          <Link
                            key={ev.clave}
                            href="/agenda"
                            className={`flex flex-col justify-between rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3 transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#242725]/70 ${
                              finalizada ? "opacity-50 hover:opacity-85" : ""
                            }`}
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                                  {ev.fecha} · {ev.horaInicio}
                                  {ev.horaFin ? ` – ${ev.horaFin} hs` : " hs"}
                                </p>
                                {enCurso ? (
                                  <span className="shrink-0 rounded-full bg-[#0F4C5C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#0F4C5C] dark:text-[#7DD3DF]">
                                    En curso
                                  </span>
                                ) : finalizada ? (
                                  <span className="shrink-0 rounded-full bg-black/5 px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:bg-white/10 dark:text-[#9E9B93]">
                                    Finalizada
                                  </span>
                                ) : null}
                              </div>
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
                          );
                        })}
                      </div>
                    )}
                  </BentoCard>
                </div>
              );
            }

            if (w.id === "MIS_TAREAS") {
              const tareas = resumen.widgetsExtras?.misTareas ?? [];
              const turnosPendientes = bandejaNotif.pendientes.turnosPorConfirmar;
              const celulasPendientes =
                bandejaNotif.pendientes.celulasPendientesAsistencia;
              const hayPendientesReales =
                tareas.length > 0 ||
                turnosPendientes.length > 0 ||
                celulasPendientes.length > 0;
              return (
                <BentoCard
                  key="MIS_TAREAS"
                  compactMobile={compacto}
                  className="lg:col-span-6"
                  icon={<CheckSquare className="h-4 w-4" />}
                  title="Mis Tareas Pendientes"
                  subtitle="Turnos, células y asignaciones de ministerio"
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
                  {!hayPendientesReales ? (
                    <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Estás al día. No tenés pendientes ni tareas asignadas.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {turnosPendientes.slice(0, 3).map((tp) => (
                        <li
                          key={`tp-${tp.turnoId}`}
                          className="py-2 first:pt-0 last:pb-0"
                        >
                          <Link
                            href={tp.enlaceRuta}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                Confirmar: {tp.rolTurno}
                              </p>
                              <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                {tp.reunionTitulo}
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#FEF6E6] px-2 py-0.5 text-[10.5px] font-semibold text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
                              Turno
                            </span>
                          </Link>
                        </li>
                      ))}
                      {celulasPendientes.slice(0, 2).map((cp) => (
                        <li
                          key={`cp-${cp.celulaId}`}
                          className="py-2 first:pt-0 last:pb-0"
                        >
                          <Link
                            href={cp.enlaceRuta}
                            className="flex items-center justify-between gap-2 text-sm hover:text-[#005A70]"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                Asistencia: {cp.celulaNombre}
                              </p>
                              <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                Pendiente esta semana
                              </p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#FEF6E6] px-2 py-0.5 text-[10.5px] font-semibold text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
                              Célula
                            </span>
                          </Link>
                        </li>
                      ))}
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
                <div key="ACCESOS_RAPIDOS" className="w-full">
                  {/* Móvil (< md): compacto sin ícono grande decorativo */}
                  <section className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 md:hidden">
                    <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Accesos Rápidos
                    </h2>
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/personas?nuevo=1"
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-[14px] font-semibold text-white transition active:scale-[0.98]"
                      >
                        <UserPlus className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Visitante</span>
                      </Link>
                      <Link
                        href="/agenda"
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[#F7F5F0] px-3 text-[14px] font-semibold text-[var(--text)] dark:bg-[#242725]"
                      >
                        <CalendarDays className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
                        <span>Agenda</span>
                      </Link>
                      <Link
                        href="/celulas"
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[#F7F5F0] px-3 text-[14px] font-semibold text-[var(--text)] dark:bg-[#242725]"
                      >
                        <BookOpen className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
                        <span>Células</span>
                      </Link>
                      <Link
                        href="/personas"
                        className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[#F7F5F0] px-3 text-[14px] font-semibold text-[var(--text)] dark:bg-[#242725]"
                      >
                        <Search className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
                        <span>Buscar</span>
                      </Link>
                    </div>
                  </section>

                  {/* Desktop (>= md): diseño original intacto */}
                  <BentoCard
                    compactMobile={compacto}
                    className="hidden w-full md:block"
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
                </div>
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

            if (w.id === "MIS_LECTURAS_FAVORITOS") {
              return (
                <div key="MIS_LECTURAS_FAVORITOS" className="lg:col-span-6">
                  <MisLecturasFavoritosWidget />
                </div>
              );
            }

            if (w.id === "PLAN_LECTURA_HOY") {
              return (
                <div key="PLAN_LECTURA_HOY" className="lg:col-span-6">
                  <PlanLecturaHoyWidget />
                </div>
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

            if (w.id === "MIS_PROXIMOS_TURNOS") {
              return <MisProximosTurnosWidget key="MIS_PROXIMOS_TURNOS" />;
            }

            if (w.id === "USUARIOS_EN_LINEA") {
              return (
                <UsuariosEnLineaCard
                  key="USUARIOS_EN_LINEA"
                  variant="dashboard"
                />
              );
            }

            if (w.id === "PORTADA_IGLESIA") {
              return (
                <PortadaIglesiaWidget
                  key="PORTADA_IGLESIA"
                  ajuste={configDashboard.portadaAjuste}
                />
              );
            }

            if (w.id === "ALERTAS_AUSENCIAS") {
              return <AlertasAusenciasWidget key="ALERTAS_AUSENCIAS" />;
            }

            return null;
          };

        return (
          <div className="space-y-3 sm:space-y-5">
            {widgetsAnchoCompleto.length > 0 ? (
              <div className="space-y-3 sm:space-y-5">
                {widgetsAnchoCompleto.map((w) => renderWidget(w))}
              </div>
            ) : null}
            {widgetsMasonry.length > 0 ? (
              <div className="columns-1 gap-3 sm:gap-5 lg:columns-2 [&>*]:mb-3 sm:[&>*]:mb-5 [&>*]:break-inside-avoid">
                {widgetsMasonry.map((w) => renderWidget(w))}
              </div>
            ) : null}
          </div>
        );
      })()}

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
    </div>
  );
}
