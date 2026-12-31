"use client";

import {
  Ban,
  BellPlus,
  BookOpen,
  CalendarClock,
  CalendarCheck2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Filter,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  Repeat,
  Search,
  Settings,
  Tent,
  Trash2,
  Users,
  XCircle
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "../../shared/query/sami-query-client";
import { MaterialesClasePanel } from "../celulas/MaterialesClasePanel";
import { MinisterioTurnosTab } from "../ministerios/MinisterioTurnosTab";
import { TurnosReunionPanel } from "./TurnosReunionPanel";
import { DeskCalendarTaco } from "../../shared/ui/EditorialIllustrations";
import { CleanDatePicker } from "../../components/ui/CleanDatePicker";
import { CleanTimePicker } from "../../components/ui/CleanTimePicker";
import {
  CalendarioAgendaResponseDto,
  CrearCronogramaSchema,
  CrearNotaReunionSchema,
  CrearReunionAgendaSchema,
  CronogramaActividadDto,
  FrecuenciaCronogramaDto,
  MinisterioWebItemDto,
  NotaReunionDto,
  OcurrenciaCalendarioDto,
  ReunionAgendaDto,
  RolSistema,
  TipoEventoAgendaDto,
  VisibilidadAgendaDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SkeletonCalendar } from "../../shared/ui/Skeleton";
import { SubSectionTabs } from "../../shared/ui/SubSectionTabs";
import { useAuth } from "../auth/AuthContext";
import { ActionBottomSheet } from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { SincronizarIcsModal } from "./SincronizarIcsModal";
import {
  construirGrillaMes,
  DIAS_SEMANA_CORTOS,
  DIAS_SEMANA_LABELS,
  formatearDatetimeLocalInput,
  formatearEtiquetaSuscripcion,
  formatearFechaHoraLegible,
  formatearReglaCronograma,
  formatearYyyyMmDd,
  nombreMesAnio,
  SEMANAS_MES_LABELS
} from "./agenda-helpers";

export interface AgendaWorkspaceProps {
  /** Si se pasa, opera acotado al portal de ese Ministerio; si se omite, muestra la Agenda General de la Iglesia. */
  ministerioId?: string;
  ministerioNombre?: string;
  colorAcento?: string;
  /** Cuando es true, oculta todos los controles de creación, edición, cancelación y escritura de notas. */
  soloLectura?: boolean;
  /** Subpestaña inicial opcional (ej. al redirigir desde ?tab=tareas hacia Turnos y Tareas). */
  initialSubTab?: "calendario" | "horarios" | "turnos";
}

export function AgendaWorkspace({
  ministerioId,
  ministerioNombre,
  colorAcento = "#005A70",
  soloLectura = false,
  initialSubTab
}: AgendaWorkspaceProps) {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const esVistaGlobal = !ministerioId;
  const [tieneGestionGlobal, setTieneGestionGlobal] = useState(esAdmin);
  const [ministeriosGestionablesIds, setMinisteriosGestionablesIds] = useState<
    Set<string>
  >(new Set());

  useEffect(() => {
    if (esAdmin || soloLectura) {
      setTieneGestionGlobal(esAdmin);
      setMinisteriosGestionablesIds(new Set());
      return;
    }
    if (usuario?.rol !== RolSistema.LIDER_MINISTERIO) {
      setTieneGestionGlobal(false);
      setMinisteriosGestionablesIds(new Set());
      return;
    }
    let activo = true;
    samiWebApi
      .obtenerMiAlcance()
      .then((alc) => {
        if (!activo) return;
        const gestionables = alc.permisosMinisterios
          .filter((p) => p.nivelAcceso === "GESTION")
          .map((p) => p.ministerioId);
        setMinisteriosGestionablesIds(new Set(gestionables));
        setTieneGestionGlobal(alc.esAdminGlobal || gestionables.length > 0);
      })
      .catch(() => {
        if (activo) {
          setTieneGestionGlobal(false);
          setMinisteriosGestionablesIds(new Set());
        }
      });
    return () => {
      activo = false;
    };
  }, [esAdmin, soloLectura, usuario?.rol]);

  const puedeGestionar =
    !soloLectura &&
    (esAdmin ||
      (usuario?.rol === RolSistema.LIDER_MINISTERIO &&
        (!esVistaGlobal || tieneGestionGlobal)));

  const puedeGestionarMinisterio = useCallback(
    (itemMinId?: string | null) => {
      if (soloLectura) return false;
      if (esAdmin) return true;
      if (!itemMinId) return false;
      return (
        usuario?.rol === RolSistema.LIDER_MINISTERIO &&
        ministeriosGestionablesIds.has(itemMinId)
      );
    },
    [soloLectura, esAdmin, usuario?.rol, ministeriosGestionablesIds]
  );

  const hoy = useMemo(() => new Date(), []);
  const hoyStr = useMemo(() => formatearYyyyMmDd(hoy), [hoy]);
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [fechaSeleccionadaMobile, setFechaSeleccionadaMobile] =
    useState(hoyStr);
  const [modoMobile, setModoMobile] = useState<"mes" | "lista">("mes");
  const [subTab, setSubTab] = useState<"calendario" | "horarios" | "turnos">(
    initialSubTab ?? "calendario"
  );
  const [ocultarRutinaFija, setOcultarRutinaFija] = useState(false);
  const [incluirIglesiaFiltro, setIncluirIglesiaFiltro] = useState(true);
  const [todosMinisteriosFiltro, setTodosMinisteriosFiltro] = useState(true);
  const [ministeriosSeleccionadosIds, setMinisteriosSeleccionadosIds] =
    useState<string[]>([]);
  const [popoverFiltroAbierto, setPopoverFiltroAbierto] = useState(false);
  const popoverFiltroRef = useRef<HTMLDivElement | null>(null);
  const [busquedaHorariosFijos, setBusquedaHorariosFijos] = useState("");
  const [filtroMinHorariosFijos, setFiltroMinHorariosFijos] = useState("");
  const [filtroDiaHorariosFijos, setFiltroDiaHorariosFijos] = useState<
    number | null
  >(null);
  const [ministeriosHorariosAbiertos, setMinisteriosHorariosAbiertos] =
    useState<Record<string, boolean>>({});
  const [paginaMinHorarios, setPaginaMinHorarios] = useState(1);

  const [data, setData] = useState<CalendarioAgendaResponseDto | null>(null);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  // Modal: Crear / Editar Horario Fijo (Cronograma)
  const [modalCronAbierto, setModalCronAbierto] = useState(false);
  const [cronEditId, setCronEditId] = useState<string | null>(null);
  const [cronEsGeneral, setCronEsGeneral] = useState(false);
  const [cronMinisterioId, setCronMinisterioId] = useState(ministerioId ?? "");
  const [cronTitulo, setCronTitulo] = useState("");
  const [cronFrecuencia, setCronFrecuencia] =
    useState<FrecuenciaCronogramaDto>("SEMANAL");
  const [cronDiaSemana, setCronDiaSemana] = useState(5); // Viernes por defecto
  const [cronSemanaMes, setCronSemanaMes] = useState(1);
  const [cronHora, setCronHora] = useState("20:00");
  const [cronHoraFin, setCronHoraFin] = useState("21:30");
  const [cronLugar, setCronLugar] = useState("");
  const [cronEspacioId, setCronEspacioId] = useState<string>("OTRO_LIBRE");
  const [cronSemanasExcluidas, setCronSemanasExcluidas] = useState<number[]>([]);
  const [cronDescripcion, setCronDescripcion] = useState("");
  const [cronVisibilidad, setCronVisibilidad] =
    useState<VisibilidadAgendaDto>("PUBLICO_CONGREGACION");
  const [guardandoCron, setGuardandoCron] = useState(false);
  const [errorCron, setErrorCron] = useState<string | null>(null);

  // Modales de Espacios Comunes (Admin) y Períodos de Receso
  const [modalEspaciosAbierto, setModalEspaciosAbierto] = useState(false);
  const [nuevoEspacioNombre, setNuevoEspacioNombre] = useState("");
  const [nuevoEspacioCap, setNuevoEspacioCap] = useState("");
  const [guardandoEspacio, setGuardandoEspacio] = useState(false);
  const [errorEspacio, setErrorEspacio] = useState<string | null>(null);

  const [modalRecesosAbierto, setModalRecesosAbierto] = useState(false);
  const [modalIcsAbierto, setModalIcsAbierto] = useState(false);
  const [menuConfigurarAbierto, setMenuConfigurarAbierto] = useState(false);
  const [configSheetMobileAbierto, setConfigSheetMobileAbierto] = useState(false);
  const [filtrosHorariosAbierto, setFiltrosHorariosAbierto] = useState(false);
  const [cronMenuMobile, setCronMenuMobile] = useState<{
    cron: CronogramaActividadDto;
    esGeneral: boolean;
  } | null>(null);
  const menuConfigRef = useRef<HTMLDivElement | null>(null);
  const [editRecesoId, setEditRecesoId] = useState<string | null>(null);
  const [recesoTitulo, setRecesoTitulo] = useState("");
  const [recesoMinisterioId, setRecesoMinisterioId] = useState(ministerioId ?? "");
  const [recesoFechaInicio, setRecesoFechaInicio] = useState("");
  const [recesoFechaFin, setRecesoFechaFin] = useState("");
  const [guardandoReceso, setGuardandoReceso] = useState(false);
  const [errorReceso, setErrorReceso] = useState<string | null>(null);

  // Modal: Suscribir Ministerio a Reunión General
  const [cronParaSuscribir, setCronParaSuscribir] =
    useState<CronogramaActividadDto | null>(null);
  const [subMinisterioId, setSubMinisterioId] = useState(ministerioId ?? "");
  const [subRolServicio, setSubRolServicio] = useState("");
  const [guardandoSub, setGuardandoSub] = useState(false);

  // Modal: Nueva Reunión de Equipo / Evento Especial / Suspensión Global
  const [modalEventoAbierto, setModalEventoAbierto] = useState(false);
  const [evtTipo, setEvtTipo] = useState<TipoEventoAgendaDto>("REUNION_EQUIPO");
  const [evtMinisterioId, setEvtMinisterioId] = useState(ministerioId ?? "");
  const [evtTitulo, setEvtTitulo] = useState("");
  const [evtFechaInicioDate, setEvtFechaInicioDate] = useState("");
  const [evtFechaInicioTime, setEvtFechaInicioTime] = useState("20:00");
  const [evtFechaFinDate, setEvtFechaFinDate] = useState("");
  const [evtFechaFinTime, setEvtFechaFinTime] = useState("23:59");
  const [evtLugar, setEvtLugar] = useState("");
  const [evtEspacioId, setEvtEspacioId] = useState<string>("OTRO_LIBRE");
  const [evtDescripcion, setEvtDescripcion] = useState("");
  const [evtMotivo, setEvtMotivo] = useState("");
  const [evtVisibilidad, setEvtVisibilidad] =
    useState<VisibilidadAgendaDto>("PUBLICO_CONGREGACION");
  const [evtCronOrigenId, setEvtCronOrigenId] = useState<string | null>(null);
  const [evtFechaOrig, setEvtFechaOrig] = useState<string | null>(null);
  const [guardandoEvt, setGuardandoEvt] = useState(false);
  const [errorEvt, setErrorEvt] = useState<string | null>(null);

  // Modal: Acción sobre ocurrencia regular (Reprogramar o Suspender solo esta fecha)
  const [ocurrenciaRegularActiva, setOcurrenciaRegularActiva] =
    useState<OcurrenciaCalendarioDto | null>(null);

  // Modal: Detalle de Reunión de Equipo / Evento (Reprogramar, Cancelar, CRUD de Notas)
  const [reunionActivaId, setReunionActivaId] = useState<string | null>(null);
  const [tabReunion, setTabReunion] = useState<
    "reprogramar" | "turnos" | "materiales" | "notas"
  >("reprogramar");
  const [turnosReunionCount, setTurnosReunionCount] = useState(0);
  const [materialesReunionCount, setMaterialesReunionCount] = useState(0);
  const [editReuFechaDate, setEditReuFechaDate] = useState("");
  const [editReuFechaTime, setEditReuFechaTime] = useState("20:00");
  const [editReuFechaFinTime, setEditReuFechaFinTime] = useState("21:30");
  const [editReuLugar, setEditReuLugar] = useState("");
  const [editReuMotivo, setEditReuMotivo] = useState("");
  const [guardandoReu, setGuardandoReu] = useState(false);

  // Notas CRUD dentro del detalle de reunión
  const [notaEditId, setNotaEditId] = useState<string | null>(null);
  const [notaTitulo, setNotaTitulo] = useState("");
  const [notaContenido, setNotaContenido] = useState("");
  const [guardandoNota, setGuardandoNota] = useState(false);
  const [errorNota, setErrorNota] = useState<string | null>(null);

  const grilla = useMemo(() => construirGrillaMes(anio, mes), [anio, mes]);
  const desdeRango = grilla[0]?.fecha ?? formatearYyyyMmDd(new Date(anio, mes, 1));
  const hastaRango =
    grilla[grilla.length - 1]?.fecha ??
    formatearYyyyMmDd(new Date(anio, mes + 1, 0));

  const cargar = useCallback(async (forceRefresh = true) => {
    const agendaKey = samiQueryKeys.agendaCalendario({
      desde: desdeRango,
      hasta: hastaRango,
      ministerioId: ministerioId || undefined
    });
    const cachedCal = queryClient.getQueryData<CalendarioAgendaResponseDto>(agendaKey);
    const cachedMins = esVistaGlobal
      ? queryClient.getQueryData<{ total: number; items: MinisterioWebItemDto[] }>(
          samiQueryKeys.ministeriosLista()
        )
      : null;

    if (cachedCal && !forceRefresh) {
      setData(cachedCal);
      if (cachedMins) setMinisterios(cachedMins.items);
      setCargando(false);
    } else if (!cachedCal) {
      setCargando(true);
    }
    setError(null);
    try {
      const alcanceMinisterio = ministerioId || undefined;
      const staleTime = forceRefresh ? 0 : SAMI_QUERY_STALE_TIME_MS;
      const [cal, mins] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: agendaKey,
          queryFn: () =>
            samiWebApi.obtenerCalendarioAgenda({
              desde: desdeRango,
              hasta: hastaRango,
              ministerioId: alcanceMinisterio
            }),
          staleTime
        }),
        esVistaGlobal
          ? queryClient.fetchQuery({
              queryKey: samiQueryKeys.ministeriosLista(),
              queryFn: () => samiWebApi.listarMinisterios(),
              staleTime
            })
          : Promise.resolve({ total: 0, items: [] as MinisterioWebItemDto[] })
      ]);
      setData(cal);
      if (esVistaGlobal) {
        setMinisterios(mins.items);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el calendario en este momento."
      );
    } finally {
      setCargando(false);
    }
  }, [desdeRango, hastaRango, ministerioId, esVistaGlobal, queryClient]);

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  const reunionActiva: ReunionAgendaDto | null = useMemo(() => {
    if (!reunionActivaId || !data) return null;
    return data.reuniones.find((r) => r.id === reunionActivaId) ?? null;
  }, [reunionActivaId, data]);

  useEffect(() => {
    setTabReunion("reprogramar");
    setMaterialesReunionCount(0);
  }, [reunionActivaId]);

  useEffect(() => {
    if (reunionActiva) {
      const localDt = formatearDatetimeLocalInput(reunionActiva.fechaInicio);
      const [dPart = "", tPart = "20:00"] = localDt.split("T");
      setEditReuFechaDate(dPart);
      setEditReuFechaTime(tPart.slice(0, 5) || "20:00");
      const finSource = reunionActiva.fechaFin || reunionActiva.fechaHoraFin;
      if (finSource) {
        const localFin = formatearDatetimeLocalInput(finSource);
        const [, tfPart = "21:30"] = localFin.split("T");
        setEditReuFechaFinTime(tfPart.slice(0, 5) || "21:30");
      } else {
        setEditReuFechaFinTime("21:30");
      }
      setEditReuLugar(reunionActiva.lugar);
      setEditReuMotivo(reunionActiva.motivoCambio ?? "");
    }
  }, [reunionActiva]);

  const esOcurrenciaRutinaFija = useCallback((oc: OcurrenciaCalendarioDto) => {
    return (
      oc.origen === "CRONOGRAMA" &&
      !oc.reunionId &&
      !oc.suspendido &&
      oc.tipo !== "REPROGRAMACION" &&
      oc.tipo !== "SUSPENSION_GLOBAL" &&
      oc.cantidadNotas === 0
    );
  }, []);

  const pasaFiltroCalendario = useCallback(
    (item: {
      ministerioId?: string | null;
      visibilidad?: string | null;
    }): boolean => {
      if (!esVistaGlobal) return true;
      if (
        !incluirIglesiaFiltro &&
        !todosMinisteriosFiltro &&
        ministeriosSeleccionadosIds.length === 0
      ) {
        return false;
      }
      const setMins = new Set(ministeriosSeleccionadosIds);
      if (item.visibilidad === "SOLO_MINISTERIO") {
        return Boolean(
          item.ministerioId &&
            (todosMinisteriosFiltro || setMins.has(item.ministerioId))
        );
      }
      if (!item.ministerioId) {
        return incluirIglesiaFiltro;
      }
      return (
        incluirIglesiaFiltro ||
        todosMinisteriosFiltro ||
        setMins.has(item.ministerioId)
      );
    },
    [
      esVistaGlobal,
      incluirIglesiaFiltro,
      todosMinisteriosFiltro,
      ministeriosSeleccionadosIds
    ]
  );

  const ocurrenciasPorFecha = useMemo(() => {
    const mapa = new Map<string, OcurrenciaCalendarioDto[]>();
    if (!data) return mapa;
    for (const oc of data.ocurrencias) {
      if (ocultarRutinaFija && esOcurrenciaRutinaFija(oc)) {
        continue;
      }
      if (!pasaFiltroCalendario(oc)) {
        continue;
      }
      const lista = mapa.get(oc.fecha) ?? [];
      lista.push(oc);
      mapa.set(oc.fecha, lista);
    }
    // En cada fecha, mostrar primero los eventos destacados/especiales y luego la rutina fija
    for (const [, lista] of mapa) {
      lista.sort((a, b) => {
        const aRutina = esOcurrenciaRutinaFija(a) ? 1 : 0;
        const bRutina = esOcurrenciaRutinaFija(b) ? 1 : 0;
        if (aRutina !== bRutina) return aRutina - bRutina;
        return a.horaInicio.localeCompare(b.horaInicio);
      });
    }
    return mapa;
  }, [data, ocultarRutinaFija, esOcurrenciaRutinaFija, pasaFiltroCalendario]);

  function cambiarMes(delta: number) {
    const next = new Date(anio, mes + delta, 1);
    setAnio(next.getFullYear());
    setMes(next.getMonth());
    const nextHoy = new Date();
    if (
      next.getFullYear() === nextHoy.getFullYear() &&
      next.getMonth() === nextHoy.getMonth()
    ) {
      setFechaSeleccionadaMobile(formatearYyyyMmDd(nextHoy));
    } else {
      setFechaSeleccionadaMobile(formatearYyyyMmDd(next));
    }
  }

  function irAHoy() {
    const ahora = new Date();
    setAnio(ahora.getFullYear());
    setMes(ahora.getMonth());
    setFechaSeleccionadaMobile(formatearYyyyMmDd(ahora));
  }

  function abrirNuevoCronograma(esGeneral: boolean) {
    setCronEditId(null);
    setCronEsGeneral(esGeneral);
    setCronMinisterioId(esGeneral ? "" : (ministerioId ?? ministerios[0]?.id ?? ""));
    setCronTitulo("");
    setCronFrecuencia("SEMANAL");
    setCronDiaSemana(esGeneral ? 0 : 5);
    setCronSemanaMes(1);
    setCronHora(esGeneral ? "10:00" : "20:30");
    setCronHoraFin(esGeneral ? "12:00" : "22:00");
    setCronLugar("");
    setCronEspacioId("OTRO_LIBRE");
    setCronSemanasExcluidas([]);
    setCronDescripcion("");
    setCronVisibilidad("PUBLICO_CONGREGACION");
    setErrorCron(null);
    setModalCronAbierto(true);
  }

  function abrirEditarCronograma(cron: CronogramaActividadDto) {
    setCronEditId(cron.id);
    setCronEsGeneral(cron.ministerioId === null);
    setCronMinisterioId(cron.ministerioId ?? "");
    setCronTitulo(cron.titulo);
    setCronFrecuencia(cron.frecuencia);
    setCronDiaSemana(cron.diaSemana);
    setCronSemanaMes(cron.semanaDelMes ?? 1);
    setCronSemanasExcluidas(cron.semanasExcluidas ?? []);
    setCronHora(cron.horaInicio);
    setCronHoraFin(cron.horaFin ?? "21:30");
    setCronEspacioId(cron.espacioComunId ? cron.espacioComunId : "OTRO_LIBRE");
    setCronLugar(cron.lugarLibre || cron.lugar);
    setCronDescripcion(cron.descripcion);
    setCronVisibilidad(cron.visibilidad ?? "PUBLICO_CONGREGACION");
    setErrorCron(null);
    setModalCronAbierto(true);
  }

  async function crearPlantillaGeneralRapida(
    titulo: string,
    diaSemana: number,
    horaInicio: string
  ) {
    setError(null);
    try {
      const res = await samiWebApi.crearCronograma({
        ministerioId: null,
        titulo,
        descripcion: "Reunión general de Iglesia Río de Vida",
        frecuencia: "SEMANAL",
        diaSemana,
        semanaDelMes: null,
        semanasExcluidas: [],
        horaInicio,
        duracionMinutos: 120,
        lugar: "Templo Principal",
        lugarLibre: "Templo Principal",
        visibilidad: "PUBLICO_CONGREGACION"
      });
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la reunión general."
      );
    }
  }

  async function manejarGuardarCronograma(e: FormEvent) {
    e.preventDefault();
    setErrorCron(null);

    const esEspacioComun =
      cronEspacioId && cronEspacioId !== "OTRO_LIBRE";
    const payload = {
      ministerioId: cronEsGeneral ? null : cronMinisterioId || ministerioId || null,
      titulo: cronTitulo,
      descripcion: cronDescripcion,
      frecuencia: cronFrecuencia,
      diaSemana: cronDiaSemana,
      semanaDelMes: cronFrecuencia === "MENSUAL_ORDINAL" ? cronSemanaMes : null,
      semanasExcluidas: cronFrecuencia === "SEMANAL" ? cronSemanasExcluidas : [],
      horaInicio: cronHora,
      horaFin: cronHoraFin || null,
      duracionMinutos: 90,
      lugar: esEspacioComun ? "" : cronLugar,
      espacioComunId: esEspacioComun ? cronEspacioId : null,
      lugarLibre: esEspacioComun ? "" : cronLugar,
      visibilidad: cronEsGeneral ? "PUBLICO_CONGREGACION" : cronVisibilidad
    };

    const val = CrearCronogramaSchema.safeParse(payload);
    if (!val.success) {
      setErrorCron(
        val.error.issues[0]?.message ?? "Revisá los datos del horario fijo."
      );
      return;
    }

    setGuardandoCron(true);
    try {
      const res = cronEditId
        ? await samiWebApi.actualizarCronograma(cronEditId, val.data)
        : await samiWebApi.crearCronograma(val.data);
      setModalCronAbierto(false);
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setErrorCron(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el horario fijo."
      );
    } finally {
      setGuardandoCron(false);
    }
  }

  async function manejarEliminarCronograma(id: string) {
    setError(null);
    try {
      const res = await samiWebApi.eliminarCronograma(id);
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar este horario fijo."
      );
    }
  }

  async function manejarSuscribir(e: FormEvent) {
    e.preventDefault();
    if (!cronParaSuscribir) return;
    const targetMin = ministerioId || subMinisterioId;
    if (!targetMin) return;

    setGuardandoSub(true);
    try {
      const res = await samiWebApi.suscribirMinisterioACronograma(
        cronParaSuscribir.id,
        {
          ministerioId: targetMin,
          rolServicio: subRolServicio.trim()
        }
      );
      setCronParaSuscribir(null);
      setSubRolServicio("");
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos suscribir el ministerio."
      );
    } finally {
      setGuardandoSub(false);
    }
  }

  async function manejarDesuscribir(cronogramaId: string, minId: string) {
    setError(null);
    try {
      const res = await samiWebApi.desuscribirMinisterioDeCronograma(
        cronogramaId,
        minId
      );
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar la suscripción."
      );
    }
  }

  function abrirNuevoEvento(opts?: {
    tipo?: TipoEventoAgendaDto;
    fechaStr?: string;
    hora?: string;
    titulo?: string;
    ministerioId?: string | null;
    cronOrigenId?: string | null;
    fechaOrig?: string | null;
    lugar?: string;
  }) {
    const fechaBase = opts?.fechaStr ?? formatearYyyyMmDd(new Date());
    const horaBase = opts?.hora ?? "20:00";
    setEvtTipo(opts?.tipo ?? "REUNION_EQUIPO");
    setEvtMinisterioId(
      opts?.ministerioId !== undefined
        ? (opts.ministerioId ?? "")
        : (ministerioId ?? "")
    );
    setEvtTitulo(opts?.titulo ?? "");
    setEvtFechaInicioDate(fechaBase);
    setEvtFechaInicioTime(horaBase);
    setEvtFechaFinDate(opts?.tipo === "SUSPENSION_GLOBAL" ? fechaBase : "");
    setEvtFechaFinTime(opts?.tipo === "SUSPENSION_GLOBAL" ? "23:59" : "21:30");
    setEvtLugar(opts?.lugar ?? "");
    setEvtEspacioId("OTRO_LIBRE");
    setEvtDescripcion("");
    setEvtMotivo("");
    setEvtVisibilidad("PUBLICO_CONGREGACION");
    setEvtCronOrigenId(opts?.cronOrigenId ?? null);
    setEvtFechaOrig(opts?.fechaOrig ?? null);
    setErrorEvt(null);
    setModalEventoAbierto(true);
  }

  async function manejarGuardarEvento(e: FormEvent) {
    e.preventDefault();
    setErrorEvt(null);

    const esEspacioComunEvt =
      evtTipo !== "SUSPENSION_GLOBAL" &&
      evtEspacioId &&
      evtEspacioId !== "OTRO_LIBRE";
    const payload = {
      ministerioId:
        evtTipo === "SUSPENSION_GLOBAL"
          ? null
          : evtMinisterioId || ministerioId || null,
      cronogramaOrigenId: evtCronOrigenId,
      fechaOcurrenciaOriginal: evtFechaOrig,
      tipo: evtTipo,
      titulo: evtTitulo,
      descripcion: evtDescripcion,
      fechaInicio: new Date(`${evtFechaInicioDate}T${evtFechaInicioTime || "20:00"}`).toISOString(),
      fechaFin: evtFechaFinDate
        ? new Date(`${evtFechaFinDate}T${evtFechaFinTime || "23:59"}`).toISOString()
        : evtFechaFinTime
          ? new Date(`${evtFechaInicioDate}T${evtFechaFinTime}`).toISOString()
          : null,
      lugar: esEspacioComunEvt ? "" : evtLugar,
      espacioComunId: esEspacioComunEvt ? evtEspacioId : null,
      lugarLibre: esEspacioComunEvt ? "" : evtLugar,
      motivoCambio: evtMotivo.trim() ? evtMotivo.trim() : null,
      visibilidad:
        evtTipo === "SUSPENSION_GLOBAL" ? "PUBLICO_CONGREGACION" : evtVisibilidad
    };

    const val = CrearReunionAgendaSchema.safeParse(payload);
    if (!val.success) {
      setErrorEvt(
        val.error.issues[0]?.message ?? "Revisá los datos del evento."
      );
      return;
    }

    setGuardandoEvt(true);
    try {
      const res = await samiWebApi.crearReunionAgenda(val.data);
      setModalEventoAbierto(false);
      setOcurrenciaRegularActiva(null);
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setErrorEvt(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar el evento en la agenda."
      );
    } finally {
      setGuardandoEvt(false);
    }
  }

  async function manejarReprogramarReunion(e: FormEvent) {
    e.preventDefault();
    if (!reunionActiva) return;
    setGuardandoReu(true);
    try {
      const res = await samiWebApi.actualizarReunionAgenda(reunionActiva.id, {
        fechaInicio: new Date(`${editReuFechaDate}T${editReuFechaTime || "20:00"}`).toISOString(),
        fechaFin: editReuFechaFinTime
          ? new Date(`${editReuFechaDate}T${editReuFechaFinTime}`).toISOString()
          : undefined,
        lugar: editReuLugar,
        motivoCambio: editReuMotivo.trim() || null
      });
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos reprogramar la reunión."
      );
    } finally {
      setGuardandoReu(false);
    }
  }

  async function manejarCambiarEstadoReunion(
    estado: "CANCELADA" | "REALIZADA" | "PROGRAMADA"
  ) {
    if (!reunionActiva) return;
    setGuardandoReu(true);
    try {
      const res = await samiWebApi.actualizarReunionAgenda(reunionActiva.id, {
        estado,
        motivoCambio: editReuMotivo.trim() || reunionActiva.motivoCambio
      });
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado."
      );
    } finally {
      setGuardandoReu(false);
    }
  }

  async function manejarEliminarReunion(id: string) {
    setGuardandoReu(true);
    try {
      const res = await samiWebApi.eliminarReunionAgenda(id);
      setReunionActivaId(null);
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el evento."
      );
    } finally {
      setGuardandoReu(false);
    }
  }

  async function manejarGuardarNota(e: FormEvent) {
    e.preventDefault();
    if (!reunionActiva) return;
    setErrorNota(null);

    const val = CrearNotaReunionSchema.safeParse({
      titulo: notaTitulo,
      contenido: notaContenido
    });
    if (!val.success) {
      setErrorNota(
        val.error.issues[0]?.message ?? "Escribí el contenido de la nota."
      );
      return;
    }

    setGuardandoNota(true);
    try {
      if (notaEditId) {
        await samiWebApi.actualizarNotaReunion(notaEditId, val.data);
        setConfirmacion("Nota actualizada correctamente.");
      } else {
        await samiWebApi.agregarNotaReunion(reunionActiva.id, val.data);
        setConfirmacion("Nota agregada a la reunión.");
      }
      setNotaEditId(null);
      setNotaTitulo("");
      setNotaContenido("");
      await cargar();
    } catch (err) {
      setErrorNota(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la nota."
      );
    } finally {
      setGuardandoNota(false);
    }
  }

  function empezarEditarNota(nota: NotaReunionDto) {
    setNotaEditId(nota.id);
    setNotaTitulo(nota.titulo);
    setNotaContenido(nota.contenido);
    setErrorNota(null);
  }

  async function manejarEliminarNota(notaId: string) {
    setErrorNota(null);
    try {
      await samiWebApi.eliminarNotaReunion(notaId);
      if (notaEditId === notaId) {
        setNotaEditId(null);
        setNotaTitulo("");
        setNotaContenido("");
      }
      setConfirmacion("Nota eliminada correctamente.");
      await cargar();
    } catch (err) {
      setErrorNota(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar la nota."
      );
    }
  }

  function manejarClickOcurrencia(oc: OcurrenciaCalendarioDto) {
    if (oc.cronogramaId && oc.origen === "CRONOGRAMA") {
      router.push(`/agenda/ocurrencia/${oc.cronogramaId}/${oc.fecha}`);
      return;
    }
    if (oc.reunionId) {
      router.push(`/agenda/reuniones/${oc.reunionId}`);
      return;
    }
    if (oc.cronogramaId) {
      router.push(`/agenda/ocurrencia/${oc.cronogramaId}/${oc.fecha}`);
    }
  }

  const cronogramasGenerales = data?.cronogramasGenerales ?? [];
  const cronogramasPropios = useMemo(
    () =>
      (data?.cronogramas ?? []).filter((c) =>
        ministerioId ? c.ministerioId === ministerioId : c.ministerioId !== null
      ),
    [data, ministerioId]
  );
  const reunionesLista = useMemo(() => {
    const base = (data?.reuniones ?? []).filter(
      (r) =>
        r.tipo === "REUNION_EQUIPO" ||
        r.tipo === "ACTIVIDAD_ESPECIAL" ||
        r.tipo === "REPROGRAMACION" ||
        r.tipo === "SUSPENSION_GLOBAL"
    );
    return base.filter((r) => pasaFiltroCalendario(r));
  }, [data, pasaFiltroCalendario]);

  const totalHorariosFijos =
    cronogramasGenerales.length + cronogramasPropios.length;

  const cambiarSubTab = useCallback(
    (nextTab: "calendario" | "horarios" | "turnos") => {
      setSubTab(nextTab);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        if (esVistaGlobal) {
          url.searchParams.set("tab", nextTab);
        } else {
          url.searchParams.set("tab", "agenda");
          url.searchParams.set("subtab", nextTab);
        }
        window.history.replaceState(null, "", url.toString());
      }
    },
    [esVistaGlobal]
  );

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    if (esVistaGlobal) {
      const param = sp.get("tab");
      if (param === "calendario" || param === "horarios") {
        setSubTab(param);
      }
    } else {
      const sub = sp.get("subtab");
      if (sub === "calendario" || sub === "horarios" || sub === "turnos") {
        setSubTab(sub);
      }
    }
  }, [esVistaGlobal]);

  useEffect(() => {
    if (!menuConfigurarAbierto) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (
        menuConfigRef.current &&
        !menuConfigRef.current.contains(ev.target as Node)
      ) {
        setMenuConfigurarAbierto(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenuConfigurarAbierto(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuConfigurarAbierto]);

  useEffect(() => {
    if (!popoverFiltroAbierto) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (
        popoverFiltroRef.current &&
        !popoverFiltroRef.current.contains(ev.target as Node)
      ) {
        setPopoverFiltroAbierto(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setPopoverFiltroAbierto(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [popoverFiltroAbierto]);

  const resumenFiltroCalendario = useMemo(() => {
    if (incluirIglesiaFiltro && todosMinisteriosFiltro) {
      return "Todo";
    }
    const cantMins = todosMinisteriosFiltro
      ? ministerios.length
      : ministeriosSeleccionadosIds.length;
    if (incluirIglesiaFiltro && cantMins === 0) {
      return "Solo Iglesia";
    }
    if (incluirIglesiaFiltro && cantMins > 0) {
      return `Iglesia + ${cantMins} min.`;
    }
    if (!incluirIglesiaFiltro && todosMinisteriosFiltro) {
      return "Todos los min.";
    }
    if (!incluirIglesiaFiltro && cantMins > 0) {
      return `${cantMins} ministerio${cantMins === 1 ? "" : "s"}`;
    }
    return "Ninguno seleccionado";
  }, [
    incluirIglesiaFiltro,
    todosMinisteriosFiltro,
    ministeriosSeleccionadosIds.length,
    ministerios.length
  ]);

  const cronogramasPropiosFiltrados = useMemo(() => {
    const q = busquedaHorariosFijos.trim().toLowerCase();
    return cronogramasPropios.filter((c) => {
      if (filtroMinHorariosFijos && c.ministerioId !== filtroMinHorariosFijos) {
        return false;
      }
      if (
        filtroDiaHorariosFijos !== null &&
        c.diaSemana !== filtroDiaHorariosFijos
      ) {
        return false;
      }
      if (!q) return true;
      const regla = formatearReglaCronograma(c).toLowerCase();
      return (
        c.titulo.toLowerCase().includes(q) ||
        (c.ministerioNombre ?? "").toLowerCase().includes(q) ||
        (c.lugar ?? "").toLowerCase().includes(q) ||
        regla.includes(q)
      );
    });
  }, [
    cronogramasPropios,
    busquedaHorariosFijos,
    filtroMinHorariosFijos,
    filtroDiaHorariosFijos
  ]);

  useEffect(() => {
    setPaginaMinHorarios(1);
    setMinisteriosHorariosAbiertos({});
  }, [busquedaHorariosFijos, filtroMinHorariosFijos, filtroDiaHorariosFijos]);

  const gruposMinisteriosHorarios = useMemo(() => {
    const mapa = new Map<
      string,
      {
        id: string;
        nombre: string;
        color: string;
        horarios: typeof cronogramasPropiosFiltrados;
      }
    >();
    for (const c of cronogramasPropiosFiltrados) {
      const id = c.ministerioId ?? "sin-ministerio";
      const actual = mapa.get(id);
      if (actual) {
        actual.horarios.push(c);
      } else {
        mapa.set(id, {
          id,
          nombre: c.ministerioNombre ?? "Sin ministerio",
          color: c.ministerioColor,
          horarios: [c]
        });
      }
    }
    return Array.from(mapa.values())
      .map((g) => {
        const ordenados = [...g.horarios].sort((a, b) => {
          if (a.diaSemana !== b.diaSemana) return a.diaSemana - b.diaSemana;
          return a.horaInicio.localeCompare(b.horaInicio);
        });
        const resumenHorarios = ordenados
          .slice(0, 3)
          .map(
            (h) => `${DIAS_SEMANA_CORTOS[h.diaSemana] ?? "Día"} ${h.horaInicio}`
          )
          .join(" · ");
        return {
          ...g,
          horarios: ordenados,
          resumenHorarios:
            ordenados.length > 3
              ? `${resumenHorarios} · +${ordenados.length - 3}`
              : resumenHorarios
        };
      })
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [cronogramasPropiosFiltrados]);

  const autoExpandirHorarios = Boolean(
    busquedaHorariosFijos.trim() ||
      filtroDiaHorariosFijos !== null ||
      filtroMinHorariosFijos
  );
  const MIN_HORARIOS_POR_PAGINA = 10;
  const totalPaginasMinHorarios = Math.max(
    1,
    Math.ceil(gruposMinisteriosHorarios.length / MIN_HORARIOS_POR_PAGINA)
  );
  const paginaMinHorariosSegura = Math.min(
    Math.max(1, paginaMinHorarios),
    totalPaginasMinHorarios
  );
  const gruposMinisteriosPaginados = useMemo(() => {
    const start = (paginaMinHorariosSegura - 1) * MIN_HORARIOS_POR_PAGINA;
    return gruposMinisteriosHorarios.slice(
      start,
      start + MIN_HORARIOS_POR_PAGINA
    );
  }, [gruposMinisteriosHorarios, paginaMinHorariosSegura]);
  const filtrosHorariosCount =
    (filtroMinHorariosFijos ? 1 : 0) +
    (filtroDiaHorariosFijos !== null ? 1 : 0);

  return (
    <div className="space-y-3 md:space-y-5">
      <SwipeableTabPager
        activeTabId={subTab}
        onTabChange={(id) =>
          cambiarSubTab(id as "calendario" | "horarios" | "turnos")
        }
        ariaLabel="Secciones de agenda"
        accentColor={colorAcento}
        disableViewportLock={!esVistaGlobal}
        hideHeaderSlotOnMobile={esVistaGlobal && !confirmacion && !error}
        headerSlot={
          <div className={confirmacion || error || !esVistaGlobal ? "space-y-3 pb-1 md:space-y-4 md:pb-2" : "hidden md:block md:space-y-4 md:pb-2"}>
      {/* Cabecera limpia: oculta en mobile para evitar recorte arriba de tabs */}
      <div className={`flex-col justify-between gap-2.5 sm:flex-row sm:items-center ${esVistaGlobal ? "hidden md:flex" : "flex"}`}>
        <div className={esVistaGlobal ? "hidden md:block" : ""}>
          <h2 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[#1C1B18] sm:text-[19px] dark:text-[#F3F2EE]">
            <CalendarDays
              className="h-5 w-5 shrink-0"
              style={{ color: colorAcento }}
              aria-hidden="true"
            />
            <span className="truncate">
              {esVistaGlobal
                ? "Agenda General y Cronogramas"
                : `Agenda · ${ministerioNombre ?? "Ministerio"}`}
            </span>
          </h2>
          <p className="mt-0.5 hidden text-sm text-[#6E6B63] md:block dark:text-[#9E9B93]">
            {esVistaGlobal
              ? "Reuniones generales de la iglesia, horarios fijos y actividades del mes."
              : "Horarios semanales o mensuales, servicios suscriptos y actas de equipo."}
          </p>
        </div>

        <div className={puedeGestionar ? "grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end" : "flex flex-wrap items-center justify-end gap-2"}>
          <Link
            href="/agenda/plantillas-turnos"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#7DD3DF] sm:w-auto"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Plantillas de turnos</span>
          </Link>
          {puedeGestionar ? (
            <button
              type="button"
              onClick={() => abrirNuevoEvento({ tipo: "REUNION_EQUIPO" })}
              style={{ backgroundColor: colorAcento }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90 sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nuevo evento</span>
            </button>
          ) : null}

          <div ref={menuConfigRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuConfigurarAbierto}
              onClick={() => setMenuConfigurarAbierto((v) => !v)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] sm:w-auto"
            >
              <Settings
                className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <span>Configurar</span>
              <ChevronDown
                className="h-3.5 w-3.5 opacity-75"
                aria-hidden="true"
              />
            </button>

            {menuConfigurarAbierto ? (
              <div
                role="menu"
                aria-label="Configuración de agenda"
                className="absolute right-0 top-full z-40 mt-1.5 w-64 space-y-1 rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              >
                {puedeGestionar ? (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuConfigurarAbierto(false);
                        abrirNuevoCronograma(esVistaGlobal && esAdmin);
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#1C1B18] hover:bg-[#F7F5F0] focus:bg-[#F7F5F0] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                    >
                      <Repeat
                        className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        aria-hidden="true"
                      />
                      <span>Nuevo horario / culto fijo</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuConfigurarAbierto(false);
                        setRecesoTitulo("");
                        setRecesoMinisterioId(ministerioId ?? "");
                        setRecesoFechaInicio("");
                        setRecesoFechaFin("");
                        setErrorReceso(null);
                        setModalRecesosAbierto(true);
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#1C1B18] hover:bg-[#F7F5F0] focus:bg-[#F7F5F0] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                    >
                      <CalendarClock
                        className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        aria-hidden="true"
                      />
                      <span>Recesos ({data?.periodosReceso?.length ?? 0})</span>
                    </button>
                    {esAdmin ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuConfigurarAbierto(false);
                            setNuevoEspacioNombre("");
                            setNuevoEspacioCap("");
                            setErrorEspacio(null);
                            setModalEspaciosAbierto(true);
                          }}
                          className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#1C1B18] hover:bg-[#F7F5F0] focus:bg-[#F7F5F0] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                        >
                          <MapPin
                            className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                            aria-hidden="true"
                          />
                          <span>
                            Espacios ({data?.espaciosComunes?.length ?? 0})
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuConfigurarAbierto(false);
                            abrirNuevoEvento({
                              tipo: "SUSPENSION_GLOBAL",
                              titulo:
                                "Actividades suspendidas (Evento Especial)"
                            });
                          }}
                          className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#B45309] hover:bg-[#FEF3E6] focus:bg-[#FEF3E6] focus:outline-none dark:text-[#FCD39D] dark:hover:bg-[#2B2214]"
                        >
                          <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>Suspensión global</span>
                        </button>
                      </>
                    ) : null}
                    <div className="my-1 border-t border-[#EFECE6] dark:border-[#2B2E2C]" />
                  </>
                ) : null}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuConfigurarAbierto(false);
                    setModalIcsAbierto(true);
                  }}
                  className="flex min-h-[42px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-[#1C1B18] hover:bg-[#F7F5F0] focus:bg-[#F7F5F0] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                >
                  <CalendarDays
                    className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                    aria-hidden="true"
                  />
                  <span>Sincronizar calendario (.ics)</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] px-4 py-3 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{confirmacion}</span>
          </span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            className="text-xs underline"
          >
            Cerrar
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

          </div>
        }
        tabs={[
          {
            id: "calendario",
            label: "Calendario",
            icon: <CalendarDays className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />,
            render: () => (
      <div className="space-y-4">
      {/* Calendario Mensual Interactivo (Móvil compacto estilo Apple/Google + Escritorio grilla completa) */}
      <section className="rounded-xl border border-[#E6E3DC] bg-white p-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:rounded-2xl md:p-5 md:shadow-saac">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 md:mb-4">
          <div className="flex w-full items-center justify-between gap-1.5 md:w-auto md:justify-start md:gap-2">
            <div className="flex items-center gap-1 md:gap-2">
              <button
                type="button"
                onClick={() => cambiarMes(-1)}
                aria-label="Mes anterior"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#1C1B18] transition active:bg-[#EAE6DE] [@media(hover:hover)]:hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] md:h-10 md:w-10"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <h3 className="min-w-[140px] text-center text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] md:min-w-[180px] md:text-base">
                {nombreMesAnio(anio, mes)}
              </h3>
              <button
                type="button"
                onClick={() => cambiarMes(1)}
                aria-label="Mes siguiente"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#1C1B18] transition active:bg-[#EAE6DE] [@media(hover:hover)]:hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] md:h-10 md:w-10"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <button
              type="button"
              onClick={irAHoy}
              className="inline-flex h-9 items-center rounded-xl border border-[#E6E3DC] px-2.5 text-[13px] font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:text-[#F3F2EE] dark:hover:bg-[#242725] md:ml-1 md:h-10 md:px-3"
            >
              Hoy
            </button>
          </div>

          <div className="flex w-full flex-nowrap items-center justify-between gap-1.5 md:w-auto lg:flex-nowrap">
            {/* Switcher Mes / Agenda exclusivo móvil */}
            <div className="inline-flex h-9 shrink-0 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-0.5 dark:border-[#2B2E2C] dark:bg-[#242725] md:hidden">
              <button
                type="button"
                onClick={() => setModoMobile("mes")}
                className={`rounded-lg px-2.5 text-[13px] font-semibold transition ${
                  modoMobile === "mes"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                Mes
              </button>
              <button
                type="button"
                onClick={() => setModoMobile("lista")}
                className={`rounded-lg px-2.5 text-[13px] font-semibold transition ${
                  modoMobile === "lista"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                Agenda
              </button>
            </div>

            {esVistaGlobal && ministerios.length > 0 ? (
              <div ref={popoverFiltroRef} className="relative min-w-0 flex-1 md:flex-none">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={popoverFiltroAbierto}
                  onClick={() => setPopoverFiltroAbierto((v) => !v)}
                  className="inline-flex h-9 w-full shrink-0 items-center justify-between gap-1.5 whitespace-nowrap rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-[13px] font-medium text-[#1C1B18] transition hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] md:min-h-[40px] md:w-auto md:px-3"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Filter
                      className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                      aria-hidden="true"
                    />
                    <span className="truncate">{resumenFiltroCalendario}</span>
                  </span>
                  <ChevronDown
                    className="h-3.5 w-3.5 shrink-0 opacity-70"
                    aria-hidden="true"
                  />
                </button>

                {popoverFiltroAbierto ? (
                  <div
                    role="dialog"
                    aria-label="Filtrar vista del calendario"
                    className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-2xl border border-[#E6E3DC] bg-white p-3 shadow-xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  >
                    <div className="mb-2.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIncluirIglesiaFiltro(true);
                          setTodosMinisteriosFiltro(true);
                          setMinisteriosSeleccionadosIds(
                            ministerios.map((m) => m.id)
                          );
                        }}
                        className="flex-1 rounded-lg bg-[#E6F2F4] px-2 py-1.5 text-xs font-semibold text-[#005A70] hover:bg-[#D5EAEE] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                      >
                        Todas
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIncluirIglesiaFiltro(true);
                          setTodosMinisteriosFiltro(false);
                          setMinisteriosSeleccionadosIds([]);
                        }}
                        className="flex-1 rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-2 py-1.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        Solo Iglesia
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIncluirIglesiaFiltro(false);
                          setTodosMinisteriosFiltro(false);
                          setMinisteriosSeleccionadosIds([]);
                        }}
                        className="rounded-lg border border-[#E6E3DC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#6E6B63] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]"
                      >
                        Limpiar
                      </button>
                    </div>

                    <label className="mb-1.5 flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-2.5 py-1.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
                      <input
                        type="checkbox"
                        checked={incluirIglesiaFiltro}
                        onChange={(e) =>
                          setIncluirIglesiaFiltro(e.target.checked)
                        }
                        className="h-4 w-4 shrink-0 accent-[#005A70]"
                      />
                      <span className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        Actividades generales (Iglesia)
                      </span>
                    </label>

                    <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                      {ministerios.map((m) => {
                        const checked =
                          todosMinisteriosFiltro ||
                          ministeriosSeleccionadosIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                if (todosMinisteriosFiltro) {
                                  setTodosMinisteriosFiltro(false);
                                  setMinisteriosSeleccionadosIds(
                                    ministerios
                                      .filter((x) => x.id !== m.id)
                                      .map((x) => x.id)
                                  );
                                } else if (
                                  ministeriosSeleccionadosIds.includes(m.id)
                                ) {
                                  setMinisteriosSeleccionadosIds((prev) =>
                                    prev.filter((id) => id !== m.id)
                                  );
                                } else {
                                  const next = [
                                    ...ministeriosSeleccionadosIds,
                                    m.id
                                  ];
                                  if (next.length >= ministerios.length) {
                                    setTodosMinisteriosFiltro(true);
                                  }
                                  setMinisteriosSeleccionadosIds(next);
                                }
                              }}
                              className="h-4 w-4 shrink-0 accent-[#005A70]"
                            />
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: m.colorAcento || "#005A70"
                              }}
                            />
                            <span className="truncate text-xs font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {m.nombre}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              role="switch"
              aria-checked={ocultarRutinaFija}
              aria-label={
                ocultarRutinaFija
                  ? "Mostrar rutina fija"
                  : "Ocultar rutina fija"
              }
              title={
                ocultarRutinaFija
                  ? "Mostrando solo eventos especiales"
                  : "Ocultar rutina fija"
              }
              onClick={() => setOcultarRutinaFija((v) => !v)}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border text-[13px] font-semibold transition md:h-auto md:min-h-[40px] md:w-auto md:px-3 ${
                ocultarRutinaFija
                  ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                  : "border-[#E6E3DC] bg-[#F7F5F0] text-[#57534E] hover:bg-[#EFECE6] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
              }`}
            >
              {ocultarRutinaFija ? (
                <EyeOff className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="hidden whitespace-nowrap md:inline">
                {ocultarRutinaFija
                  ? "Solo eventos especiales"
                  : "Ocultar rutina fija"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setConfigSheetMobileAbierto(true)}
              aria-label="Configurar agenda"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-[#57534E] transition active:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC] md:hidden"
            >
              <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="-mt-1.5 mb-3 hidden text-xs text-[#78746C] dark:text-[#9E9B93] xl:block">
          Tocá un evento para ver notas, mover fecha o hacer una excepción.
        </p>

        {cargando && !data ? (
          <SkeletonCalendar />
        ) : (
          <>
            {/* ============================================================
                VISTA MÓVIL (< md): ESTILO APPLE / GOOGLE CALENDAR
               ============================================================ */}
            <div className="md:hidden">
              {modoMobile === "mes" ? (
                <div className="space-y-2.5">
                  {/* Mini-grilla mensual compacta con puntos de color */}
                  <div>
                    <div className="mb-1 grid grid-cols-7 text-center text-[10.5px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      {DIAS_SEMANA_CORTOS.map((d) => (
                        <div key={d}>{d.slice(0, 2)}</div>
                      ))}
                    </div>
                    <div className="grid grid-cols-7 gap-y-0.5">
                      {grilla.map((celda) => {
                        const items = ocurrenciasPorFecha.get(celda.fecha) ?? [];
                        const seleccionado =
                          celda.fecha === fechaSeleccionadaMobile;
                        const puntos = items.slice(0, 3);
                        return (
                          <button
                            key={celda.fecha}
                            type="button"
                            onClick={() =>
                              setFechaSeleccionadaMobile(celda.fecha)
                            }
                            className={`flex h-9 flex-col items-center justify-center rounded-xl py-0.5 transition ${
                              !celda.esMesActual ? "opacity-35" : ""
                            }`}
                          >
                            <span
                              style={
                                seleccionado
                                  ? { backgroundColor: colorAcento }
                                  : undefined
                              }
                              className={`flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums transition ${
                                seleccionado
                                  ? "text-white"
                                  : celda.esHoy
                                    ? "bg-[#E6F2F4] text-[#005A70] ring-1 ring-[#005A70]/40 dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                                    : "text-[#1C1B18] dark:text-[#F3F2EE]"
                              }`}
                            >
                              {celda.diaNumero}
                            </span>
                            <span className="mt-0.5 flex h-1 items-center justify-center gap-0.5">
                              {puntos.map((oc) => (
                                <span
                                  key={oc.clave}
                                  style={{
                                    backgroundColor: oc.suspendido
                                      ? "#B91C1C"
                                      : oc.colorAcento || colorAcento
                                  }}
                                  className="h-1 w-1 rounded-full"
                                />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Timeline del día seleccionado */}
                  {(() => {
                    const [yy, mm, dd] = fechaSeleccionadaMobile
                      .split("-")
                      .map(Number);
                    const fechaObj =
                      yy && mm && dd ? new Date(yy, mm - 1, dd) : new Date();
                    const rawEtiquetaDia = fechaObj.toLocaleDateString("es-AR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long"
                    });
                    const etiquetaDia =
                      rawEtiquetaDia.charAt(0).toUpperCase() +
                      rawEtiquetaDia.slice(1);
                    const eventosDia =
                      ocurrenciasPorFecha.get(fechaSeleccionadaMobile) ?? [];

                    return (
                      <div className="border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <h4 className="truncate text-[14px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {etiquetaDia}
                          </h4>
                          {puedeGestionar ? (
                            <button
                              type="button"
                              onClick={() =>
                                abrirNuevoEvento({
                                  tipo: "REUNION_EQUIPO",
                                  fechaStr: fechaSeleccionadaMobile
                                })
                              }
                              style={{ backgroundColor: colorAcento }}
                              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl px-3 text-[13px] font-semibold text-white transition active:scale-[0.98]"
                            >
                              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              <span>Agendar</span>
                            </button>
                          ) : null}
                        </div>

                        {eventosDia.length === 0 ? (
                          <p className="rounded-xl bg-[#F7F5F0] py-5 text-center text-xs text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                            Sin actividades programadas para este día.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {eventosDia.map((oc) => (
                              <button
                                key={oc.clave}
                                type="button"
                                onClick={() => manejarClickOcurrencia(oc)}
                                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                                  oc.suspendido
                                    ? "border-[#F3C6C6] bg-[#FDECEC] text-[#B91C1C]"
                                    : oc.estadoEfectivo === "FINALIZADA"
                                      ? "border-[#E6E3DC] bg-[#F7F5F0]/60 text-[#6E6B63] opacity-50 hover:opacity-85 dark:border-[#2B2E2C] dark:bg-[#242725]/60 dark:text-[#9E9B93]"
                                      : "border-[#E6E3DC] bg-[#F7F5F0]/80 text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                                }`}
                              >
                                <DeskCalendarTaco
                                  fechaIso={fechaSeleccionadaMobile}
                                  accentColor={
                                    oc.suspendido
                                      ? "#B91C1C"
                                      : oc.colorAcento || colorAcento
                                  }
                                  compact
                                  dimmed={oc.estadoEfectivo === "FINALIZADA"}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                                      {oc.esMultidia && oc.diaIndice && oc.totalDias
                                        ? `Día ${oc.diaIndice}/${oc.totalDias}${oc.diaIndice === 1 ? ` · ${oc.horaInicio} hs` : oc.diaIndice === oc.totalDias && oc.horaFin ? ` · fin ${oc.horaFin} hs` : ""}`
                                        : `${oc.horaInicio}${oc.horaFin ? `–${oc.horaFin}` : ""} hs`}
                                    </span>
                                    <div className="flex items-center gap-1">
                                      {oc.enCurso ? (
                                        <span className="inline-flex items-center rounded-full bg-[#0F4C5C]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#0F4C5C] dark:text-[#7DD3DF]">
                                          En curso
                                        </span>
                                      ) : oc.estadoEfectivo === "FINALIZADA" && !oc.suspendido ? (
                                        <span className="inline-flex items-center rounded-full bg-black/5 px-2 py-0.5 text-[10.5px] font-semibold text-[#6E6B63] dark:bg-white/10 dark:text-[#9E9B93]">
                                          Finalizada
                                        </span>
                                      ) : null}
                                      {oc.saacEventId ? (
                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E8F1EC] px-2 py-0.5 text-[10.5px] font-semibold text-[#2D6A4F] dark:bg-[#1E3B2E] dark:text-[#8CC6A8]">
                                          <Tent className="h-3 w-3" strokeWidth={1.75} />
                                          Campamento
                                        </span>
                                      ) : null}
                                      {oc.cantidadNotas > 0 ? (
                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[10.5px] font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                                          <FileText className="h-3 w-3" />
                                          {oc.cantidadNotas}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                  <p
                                    className={`mt-0.5 text-sm font-semibold ${
                                      oc.suspendido ? "line-through" : ""
                                    }`}
                                  >
                                    {oc.titulo}
                                  </p>
                                  {oc.lugar || oc.rolServicio || oc.motivoEstado ? (
                                    <p className="mt-0.5 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                      {oc.rolServicio
                                        ? `Servicio: ${oc.rolServicio}`
                                        : oc.motivoEstado || oc.lugar}
                                    </p>
                                  ) : null}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : (
                /* Vista Agenda (Lista cronológica del mes en móvil) */
                <div className="space-y-3">
                  {(() => {
                    const diasConEventos = grilla.filter(
                      (c) =>
                        c.esMesActual &&
                        (ocurrenciasPorFecha.get(c.fecha)?.length ?? 0) > 0
                    );
                    if (diasConEventos.length === 0) {
                      return (
                        <p className="rounded-xl bg-[#F7F5F0] py-6 text-center text-xs text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                          No hay actividades programadas en{" "}
                          {nombreMesAnio(anio, mes)}.
                        </p>
                      );
                    }
                    return diasConEventos.map((celda) => {
                      const items = ocurrenciasPorFecha.get(celda.fecha) ?? [];
                      const [yy, mm, dd] = celda.fecha.split("-").map(Number);
                      const dObj =
                        yy && mm && dd ? new Date(yy, mm - 1, dd) : new Date();
                      const diaCorto = dObj.toLocaleDateString("es-AR", {
                        weekday: "short"
                      });
                      return (
                        <div key={celda.fecha} className="flex gap-3">
                          <div className="flex w-11 shrink-0 flex-col items-center pt-1">
                            <span className="text-[10.5px] font-semibold uppercase text-[#78746C]">
                              {diaCorto}
                            </span>
                            <span
                              style={
                                celda.esHoy
                                  ? { backgroundColor: colorAcento }
                                  : undefined
                              }
                              className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                                celda.esHoy
                                  ? "text-white"
                                  : "text-[#1C1B18] dark:text-[#F3F2EE]"
                              }`}
                            >
                              {celda.diaNumero}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {items.map((oc) => (
                              <button
                                key={oc.clave}
                                type="button"
                                onClick={() => manejarClickOcurrencia(oc)}
                                style={{
                                  borderLeftWidth: "3px",
                                  borderLeftColor: oc.suspendido
                                    ? "#B91C1C"
                                    : oc.colorAcento || colorAcento
                                }}
                                className="block w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/80 px-3 py-2 text-left dark:border-[#2B2E2C] dark:bg-[#242725]"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE] ${
                                      oc.suspendido ? "line-through opacity-75" : ""
                                    }`}
                                  >
                                    {oc.titulo}
                                  </span>
                                  <span className="shrink-0 text-xs font-semibold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                                    {oc.horaInicio}
                                  </span>
                                </div>
                                {oc.lugar || oc.rolServicio ? (
                                  <p className="mt-0.5 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                    {oc.rolServicio
                                      ? `Servicio: ${oc.rolServicio}`
                                      : oc.lugar}
                                  </p>
                                ) : null}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>

            {/* ============================================================
                VISTA ESCRITORIO (>= md): GRILLA MENSUAL COMPLETA
               ============================================================ */}
            <div className="hidden overflow-x-auto md:block">
              <div className="min-w-[700px]">
                <div className="grid grid-cols-7 border-b border-[#EFECE6] pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
                  {DIAS_SEMANA_CORTOS.map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>

                <div className="grid grid-cols-7 divide-x divide-y divide-[#EFECE6] border-b border-l border-r border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                  {grilla.map((celda) => {
                    const items = ocurrenciasPorFecha.get(celda.fecha) ?? [];
                    return (
                      <div
                        key={celda.fecha}
                        className={`min-h-[112px] p-1.5 ${
                          celda.esMesActual
                            ? "bg-white dark:bg-[#1C1E1D]"
                            : "bg-[#F7F5F0]/60 opacity-60 dark:bg-[#141514]/60"
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                              celda.esHoy
                                ? "bg-[#005A70] text-white"
                                : "text-[#57534E] dark:text-[#C8C4BC]"
                            }`}
                          >
                            {celda.diaNumero}
                          </span>
                          {puedeGestionar && celda.esMesActual ? (
                            <button
                              type="button"
                              title={`Agendar el ${celda.fecha}`}
                              onClick={() =>
                                abrirNuevoEvento({
                                  tipo: "REUNION_EQUIPO",
                                  fechaStr: celda.fecha
                                })
                              }
                              className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[#78746C] opacity-60 hover:bg-[#F2EFE9] hover:opacity-100 dark:hover:bg-[#242725]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          {items.map((oc) => {
                            const esRutina = esOcurrenciaRutinaFija(oc);
                            const esGeneral =
                              oc.tipo === "REUNION_GENERAL" ||
                              oc.origen === "SUSCRIPCION_GENERAL";
                            const tooltipCompleto = `${oc.horaInicio} hs · ${oc.titulo}${oc.ministerioNombre ? ` (${oc.ministerioNombre})` : ""}${oc.rolServicio ? ` · Servicio: ${oc.rolServicio}` : ""}${oc.lugar ? ` · ${oc.lugar}` : ""}`;

                            if (esRutina && esGeneral) {
                              return (
                                <button
                                  key={oc.clave}
                                  type="button"
                                  onClick={() => manejarClickOcurrencia(oc)}
                                  title={tooltipCompleto}
                                  className={`flex w-full items-start gap-1.5 rounded-md border border-teal-200/80 bg-teal-50/70 px-1.5 py-1 text-left text-[11.5px] leading-tight text-[#005A70] transition hover:bg-teal-100/70 dark:border-teal-800/60 dark:bg-teal-950/35 dark:text-[#7DD3DF] dark:hover:bg-teal-950/60 ${
                                    oc.estadoEfectivo === "FINALIZADA" ? "opacity-50 hover:opacity-85" : ""
                                  }`}
                                >
                                  <span className="shrink-0 font-bold tabular-nums">
                                    {oc.horaInicio}
                                  </span>
                                  <span className="line-clamp-2 font-semibold">
                                    {oc.titulo}
                                  </span>
                                </button>
                              );
                            }

                            if (esRutina) {
                              return (
                                <button
                                  key={oc.clave}
                                  type="button"
                                  onClick={() => manejarClickOcurrencia(oc)}
                                  title={tooltipCompleto}
                                  className={`flex w-full items-start gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-left text-[11.5px] leading-tight text-[#57534E] transition hover:border-[#E6E3DC] hover:bg-[#F5F3EE] hover:text-[#1C1B18] dark:text-[#B8B4AC] dark:hover:border-[#2B2E2C] dark:hover:bg-[#242725] dark:hover:text-[#F3F2EE] ${
                                    oc.estadoEfectivo === "FINALIZADA" ? "opacity-50 hover:opacity-85" : ""
                                  }`}
                                >
                                  <span
                                    aria-hidden="true"
                                    className="mt-1 h-2 w-2 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor:
                                        oc.colorAcento || colorAcento
                                    }}
                                  />
                                  <span className="shrink-0 font-semibold tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                                    {oc.horaInicio}
                                  </span>
                                  <span className="line-clamp-2 font-medium">
                                    {oc.titulo}
                                  </span>
                                </button>
                              );
                            }

                            return (
                              <button
                                key={oc.clave}
                                type="button"
                                onClick={() => manejarClickOcurrencia(oc)}
                                title={tooltipCompleto}
                                className={`block w-full rounded-lg border px-1.5 py-1 text-left text-[11.5px] leading-tight shadow-[0_1px_2px_rgba(28,27,24,0.04)] transition ${
                                  oc.estadoEfectivo === "FINALIZADA" ? "opacity-50 hover:opacity-85" : "hover:opacity-95"
                                } ${
                                  oc.suspendido
                                    ? "border-[#F3C6C6] bg-[#FDECEC] text-[#B91C1C] line-through dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                                    : oc.tipo === "REPROGRAMACION"
                                      ? "border-[#F3D7B3] bg-[#FEF3E6] text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
                                      : "border-[#CFE2E6] bg-[#E6F2F4]/70 text-[#1C1B18] dark:border-[#1E4B55] dark:bg-[#005A70]/25 dark:text-[#F3F2EE]"
                                }`}
                                style={
                                  !oc.suspendido && oc.tipo !== "REPROGRAMACION"
                                    ? {
                                        borderLeftWidth: "3px",
                                        borderLeftColor:
                                          oc.colorAcento || colorAcento
                                      }
                                    : undefined
                                }
                              >
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-bold tabular-nums">
                                    {oc.esMultidia && oc.diaIndice && oc.totalDias
                                      ? `Día ${oc.diaIndice}/${oc.totalDias}`
                                      : oc.horaInicio}
                                  </span>
                                  {oc.saacEventId ? (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-[#E8F1EC] px-1 py-0.5 text-[9.5px] font-semibold text-[#2D6A4F] dark:bg-[#1E3B2E] dark:text-[#8CC6A8]">
                                      <Tent className="h-2.5 w-2.5" strokeWidth={1.75} />
                                      Campa
                                    </span>
                                  ) : oc.cantidadNotas > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#005A70] dark:text-[#67C6D4]">
                                      <FileText className="h-2.5 w-2.5" />
                                      {oc.cantidadNotas}
                                    </span>
                                  ) : null}
                                </div>
                                <p className="line-clamp-2 font-semibold">
                                  {oc.titulo}
                                </p>
                                {oc.rolServicio ? (
                                  <p className="truncate text-[10px] opacity-80">
                                    Servicio: {oc.rolServicio}
                                  </p>
                                ) : oc.motivoEstado ? (
                                  <p className="truncate text-[10px] not-italic no-underline opacity-85">
                                    {oc.motivoEstado}
                                  </p>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Lista de Reuniones de Equipo, Especiales y Actas del Mes */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-[#1C1B18] sm:text-base dark:text-[#F3F2EE]">
              Reuniones de Equipo, Excepciones y Actas ({reunionesLista.length})
            </h3>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Abrí cualquier reunión para reprogramar fecha/hora, cancelarla o
              gestionar sus notas.
            </p>
          </div>
        </div>

        {reunionesLista.length === 0 ? (
          <p className="rounded-xl bg-[#F7F5F0] p-5 text-center text-sm text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
            No hay reuniones de equipo ni excepciones cargadas en{" "}
            {nombreMesAnio(anio, mes)}.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {reunionesLista.map((r) => {
              const abrirReunion = () => {
                router.push(`/agenda/reuniones/${r.id}`);
              };
              const estadoLabel =
                r.tipo === "SUSPENSION_GLOBAL"
                  ? "Suspensión Global"
                  : r.estado === "CANCELADA"
                    ? "Cancelada"
                    : r.estado === "REPROGRAMADA"
                      ? "Reprogramada"
                      : r.estado === "REALIZADA"
                        ? "Realizada"
                        : "Programada";
              const estadoClase =
                r.estado === "CANCELADA" || r.tipo === "SUSPENSION_GLOBAL"
                  ? "bg-[#FDECEC] text-[#B91C1C]"
                  : r.estado === "REPROGRAMADA" || r.tipo === "REPROGRAMACION"
                    ? "bg-[#FEF3E6] text-[#B45309]"
                    : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]";
              const origenLabel = r.ministerioNombre
                ? r.ministerioNombre
                : r.saacEventId
                  ? "Iglesia General"
                  : null;
              const metaPartes = [
                formatearFechaHoraLegible(r.fechaInicio),
                r.lugar || null,
                origenLabel
              ].filter((x): x is string => Boolean(x));

              return (
                <div key={r.id} className="py-3">
                  {/* Mobile (< sm): card clickeable compacta de 3 líneas */}
                  <button
                    type="button"
                    onClick={abrirReunion}
                    className="block w-full rounded-xl text-left transition active:bg-[#F7F5F0] sm:hidden dark:active:bg-[#242725]"
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-11 shrink-0">
                        <DeskCalendarTaco
                          fechaIso={r.fechaInicio}
                          accentColor={
                            r.estado === "CANCELADA" ||
                            r.tipo === "SUSPENSION_GLOBAL"
                              ? "#B91C1C"
                              : r.ministerioColor || colorAcento
                          }
                          dimmed={
                            r.estado === "REALIZADA" || r.estado === "CANCELADA"
                          }
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-snug ${
                              r.estado === "CANCELADA"
                                ? "text-[#78746C] line-through"
                                : "text-[#1C1B18] dark:text-[#F3F2EE]"
                            }`}
                          >
                            {r.titulo}
                          </span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${estadoClase}`}
                          >
                            {estadoLabel}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {r.saacEventId ? (
                            <span className="mr-1.5 inline-flex items-center gap-0.5 rounded border border-[#C6DFD2] bg-[#E8F1EC] px-1.5 py-0.5 align-middle text-[10px] font-semibold text-[#2D6A4F] dark:border-[#2F5A45] dark:bg-[#1E3B2E] dark:text-[#8CC6A8]">
                              <Tent className="h-2.5 w-2.5" strokeWidth={1.75} />
                              Campamento
                            </span>
                          ) : null}
                          {metaPartes.join(" · ")}
                        </p>
                        {r.motivoCambio ? (
                          <p className="mt-0.5 truncate text-[11.5px] italic text-[#78746C] dark:text-[#9E9B93]">
                            Motivo: {r.motivoCambio}
                          </p>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 flex min-h-[36px] items-center justify-between border-t border-[#F0EDE6] pt-2 text-xs dark:border-[#2B2E2C]">
                      <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        <FileText className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                        {r.notas.length} nota{r.notas.length === 1 ? "" : "s"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#005A70] dark:text-[#67C6D4]">
                        Abrir notas
                        <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                      </span>
                    </div>
                  </button>

                  {/* Desktop (>= sm): layout horizontal original */}
                  <div className="hidden items-center justify-between gap-3 sm:flex">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <DeskCalendarTaco
                        fechaIso={r.fechaInicio}
                        accentColor={
                          r.estado === "CANCELADA" ||
                          r.tipo === "SUSPENSION_GLOBAL"
                            ? "#B91C1C"
                            : r.ministerioColor || colorAcento
                        }
                        dimmed={
                          r.estado === "REALIZADA" || r.estado === "CANCELADA"
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-base font-semibold ${
                              r.estado === "CANCELADA"
                                ? "text-[#78746C] line-through"
                                : "text-[#1C1B18] dark:text-[#F3F2EE]"
                            }`}
                          >
                            {r.titulo}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${estadoClase}`}
                          >
                            {estadoLabel}
                          </span>
                          {r.saacEventId ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#C6DFD2] bg-[#E8F1EC] px-2 py-0.5 text-[11px] font-semibold text-[#2D6A4F] dark:border-[#2F5A45] dark:bg-[#1E3B2E] dark:text-[#8CC6A8]">
                              <Tent className="h-3 w-3" strokeWidth={1.75} />
                              Campamento
                            </span>
                          ) : null}
                          {origenLabel ? (
                            <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                              · {origenLabel}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarClock className="h-3.5 w-3.5" />
                            {formatearFechaHoraLegible(r.fechaInicio)}
                          </span>
                          {r.lugar ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {r.lugar}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1 font-semibold text-[#005A70] dark:text-[#67C6D4]">
                            <FileText className="h-3.5 w-3.5" />
                            {r.notas.length} nota{r.notas.length === 1 ? "" : "s"}
                          </span>
                        </p>
                        {r.motivoCambio ? (
                          <p className="mt-1 text-xs italic text-[#78746C] dark:text-[#9E9B93]">
                            Motivo: {r.motivoCambio}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={abrirReunion}
                      className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                      <span>Abrir notas y horario</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>

            )
          },
          {
            id: "horarios",
            label: "Horarios y reglas",
            badgeCount: totalHorariosFijos,
            icon: <Repeat className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />,
            render: () => (
      /* Pestaña Horarios y reglas: Reuniones Generales + Horarios Fijos */
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Tarjeta A: Reuniones Generales de la Iglesia (y suscripciones) */}
        <section className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:rounded-2xl md:p-5 md:shadow-saac">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] md:text-base">
                Reuniones Generales de la Iglesia
              </h3>
              <p className="hidden text-xs text-[#6E6B63] dark:text-[#9E9B93] md:block">
                {esVistaGlobal
                  ? "Cultos y encuentros generales a los que los ministerios pueden suscribirse."
                  : "Suscribí este ministerio a los servicios generales que acompaña (ej. Música, Ujieres)."}
              </p>
            </div>
            {esVistaGlobal && esAdmin ? (
              <button
                type="button"
                onClick={() => abrirNuevoCronograma(true)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Nueva</span>
              </button>
            ) : null}
          </div>

          {cronogramasGenerales.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-dashed border-[#E6E3DC] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Todavía no hay reuniones generales cargadas.
              </p>
              {esAdmin ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void crearPlantillaGeneralRapida(
                        "Reunión General",
                        0,
                        "10:00"
                      )
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ Reunión General (Dom 10:00)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void crearPlantillaGeneralRapida(
                        "Reunión de Estudio y Oración",
                        3,
                        "20:00"
                      )
                    }
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ Estudio y Oración (Mié 20:00)</span>
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {/* Mobile compact 2-line divide-y list */}
              <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] md:hidden">
                {cronogramasGenerales.map((cg) => {
                  const tieneAcciones = puedeGestionar;
                  return (
                    <div key={cg.id} className="px-3.5 py-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: colorAcento }}
                            />
                            <p className="truncate text-[15px] font-semibold text-[var(--text)]">
                              {cg.titulo}
                            </p>
                          </div>
                          <p className="mt-0.5 text-[12px] leading-snug tabular-nums text-[var(--text-muted)]">
                            {formatearReglaCronograma(cg)}
                            {cg.lugar ? ` · ${cg.lugar}` : ""}
                          </p>
                        </div>

                        {tieneAcciones ? (
                          <button
                            type="button"
                            aria-label={`Acciones de ${cg.titulo}`}
                            onClick={() =>
                              setCronMenuMobile({ cron: cg, esGeneral: true })
                            }
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                          >
                            <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        ) : null}
                      </div>

                      {cg.suscripciones.length > 0 ? (
                        <div
                          data-no-swipe="true"
                          className="mt-2 flex touch-pan-x items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar"
                        >
                          {cg.suscripciones.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-2 text-[11px] font-medium text-[var(--text)]"
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: s.ministerioColor }}
                              />
                              <span>
                                {formatearEtiquetaSuscripcion(
                                  s.ministerioNombre,
                                  s.rolServicio
                                )}
                              </span>
                              {esVistaGlobal && puedeGestionar ? (
                                <button
                                  type="button"
                                  aria-label={`Quitar ${s.ministerioNombre}`}
                                  onClick={() =>
                                    void manejarDesuscribir(cg.id, s.ministerioId)
                                  }
                                  className="ml-0.5 text-[var(--text-muted)] hover:text-[#B91C1C]"
                                >
                                  ×
                                </button>
                              ) : null}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {/* Desktop cards preserved */}
              <div className="hidden space-y-2.5 md:block">
                {cronogramasGenerales.map((cg) => {
                  const miSuscripcion = ministerioId
                    ? cg.suscripciones.find((s) => s.ministerioId === ministerioId)
                    : undefined;

                  return (
                    <div
                      key={cg.id}
                      className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {cg.titulo}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            <Clock className="h-3.5 w-3.5" />
                            <span>{formatearReglaCronograma(cg)}</span>
                            {cg.lugar ? <span>· {cg.lugar}</span> : null}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {ministerioId && puedeGestionar ? (
                            miSuscripcion ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void manejarDesuscribir(cg.id, ministerioId)
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#E6F2F4] px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#FDECEC] hover:text-[#B91C1C] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                              >
                                <Check className="h-3.5 w-3.5" />
                                <span>Suscripto · Quitar</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setCronParaSuscribir(cg);
                                  setSubMinisterioId(ministerioId);
                                  setSubRolServicio("");
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#005A70] px-2.5 text-xs font-semibold text-white hover:bg-[#004657]"
                              >
                                <BellPlus className="h-3.5 w-3.5" />
                                <span>Suscribir ministerio</span>
                              </button>
                            )
                          ) : esVistaGlobal && puedeGestionar ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setCronParaSuscribir(cg);
                                  setSubMinisterioId(ministerios[0]?.id ?? "");
                                  setSubRolServicio("");
                                }}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                              >
                                <BellPlus className="h-3.5 w-3.5" />
                                <span>Suscribir equipo</span>
                              </button>
                              {esAdmin ? (
                                <button
                                  type="button"
                                  title="Quitar reunión general"
                                  onClick={() =>
                                    void manejarEliminarCronograma(cg.id)
                                  }
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#78746C] hover:bg-[#FDECEC] hover:text-[#B91C1C]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </>
                          ) : null}
                        </div>
                      </div>

                      {/* Equipos suscriptos a esta reunión general */}
                      {cg.suscripciones.length > 0 ? (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {cg.suscripciones.map((s) => (
                            <span
                              key={s.id}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6E3DC] bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                            >
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: s.ministerioColor }}
                              />
                              <span>
                                {formatearEtiquetaSuscripcion(
                                  s.ministerioNombre,
                                  s.rolServicio
                                )}
                              </span>
                              {esVistaGlobal && puedeGestionar ? (
                                <button
                                  type="button"
                                  title="Quitar suscripción"
                                  onClick={() =>
                                    void manejarDesuscribir(cg.id, s.ministerioId)
                                  }
                                  className="ml-0.5 text-[#78746C] hover:text-[#B91C1C]"
                                >
                                  ×
                                </button>
                              ) : null}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Tarjeta B: Horarios Fijos de Ministerios (múltiples horarios semanales o mensuales) */}
        <section className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:rounded-2xl md:p-5 md:shadow-saac">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] md:text-base">
                {esVistaGlobal
                  ? "Horarios Fijos por Ministerio"
                  : "Horarios Fijos de este Ministerio"}
              </h3>
              <p className="hidden text-xs text-[#6E6B63] dark:text-[#9E9B93] md:block">
                Podés cargar varios horarios semanales o mensuales (ej. ensayos los
                martes y actividad los viernes o 3er viernes del mes).
              </p>
            </div>
            {puedeGestionar ? (
              <button
                type="button"
                onClick={() => abrirNuevoCronograma(false)}
                className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="md:hidden">Agregar</span>
                <span className="hidden md:inline">Agregar horario</span>
              </button>
            ) : null}
          </div>

          {cronogramasPropios.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#F7F5F0] p-4 text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
              Todavía no hay horarios fijos configurados. Tocá &ldquo;Agregar
              horario&rdquo; para fijar un día semanal o mensual.
            </p>
          ) : (
            <div className="space-y-3">
              {/* Mobile CompactFilterBar */}
              <div className="md:hidden">
                <CompactFilterBar
                  searchValue={busquedaHorariosFijos}
                  onSearchChange={setBusquedaHorariosFijos}
                  searchPlaceholder="Buscar por nombre, día o lugar..."
                  filterCount={filtrosHorariosCount}
                  onOpenFilters={
                    esVistaGlobal && ministerios.length > 0
                      ? () => setFiltrosHorariosAbierto(true)
                      : undefined
                  }
                />
              </div>

              {/* Desktop inline filters */}
              <div className="hidden flex-col gap-2 md:flex sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    type="text"
                    value={busquedaHorariosFijos}
                    onChange={(e) => setBusquedaHorariosFijos(e.target.value)}
                    placeholder="Buscar por nombre, día o lugar..."
                    className="min-h-[38px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-8 pr-3 text-xs text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>
                {esVistaGlobal && ministerios.length > 0 ? (
                  <select
                    aria-label="Filtrar horarios fijos por ministerio"
                    value={filtroMinHorariosFijos}
                    onChange={(e) => setFiltroMinHorariosFijos(e.target.value)}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todos los ministerios</option>
                    {ministerios.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>

              {/* Filtro rápido horizontal por día de la semana */}
              <div
                data-no-swipe="true"
                role="group"
                aria-label="Filtrar por día de la semana"
                className="flex touch-pan-x items-center gap-1.5 overflow-x-auto overscroll-x-contain py-1 no-scrollbar"
              >
                <button
                  type="button"
                  onClick={() => setFiltroDiaHorariosFijos(null)}
                  className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12px] font-medium transition ${
                    filtroDiaHorariosFijos === null
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]"
                  }`}
                >
                  Todos
                </button>
                {DIAS_SEMANA_CORTOS.map((diaCorto, idx) => {
                  const activo = filtroDiaHorariosFijos === idx;
                  return (
                    <button
                      key={diaCorto}
                      type="button"
                      onClick={() =>
                        setFiltroDiaHorariosFijos((prev) =>
                          prev === idx ? null : idx
                        )
                      }
                      className={`h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12px] font-medium transition ${
                        activo
                          ? "border-[#005A70] bg-[#005A70] text-white"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-soft)]"
                      }`}
                    >
                      {diaCorto}
                    </button>
                  );
                })}
              </div>

              {cronogramasPropiosFiltrados.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#F7F5F0] p-4 text-center text-xs text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
                  <p>No hay horarios fijos que coincidan con esa búsqueda.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setBusquedaHorariosFijos("");
                      setFiltroMinHorariosFijos("");
                      setFiltroDiaHorariosFijos(null);
                    }}
                    className="mt-2 font-semibold text-[#005A70] underline dark:text-[#7DD3DF]"
                  >
                    Limpiar filtros
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile (< md): Acordeón por ministerio en vista global o lista compacta */}
                  {esVistaGlobal ? (
                    <div className="space-y-2.5 md:hidden">
                      <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                        {gruposMinisteriosPaginados.map((grupo) => {
                          const abierto =
                            autoExpandirHorarios ||
                            Boolean(ministeriosHorariosAbiertos[grupo.id]);
                          return (
                            <div key={grupo.id}>
                              <button
                                type="button"
                                aria-expanded={abierto}
                                onClick={() =>
                                  setMinisteriosHorariosAbiertos((prev) => ({
                                    ...prev,
                                    [grupo.id]: !abierto
                                  }))
                                }
                                className="flex min-h-[56px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition active:bg-[var(--surface-soft)]/60"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <span
                                    aria-hidden="true"
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: grupo.color }}
                                  />
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[15px] font-semibold text-[var(--text)]">
                                      {grupo.nombre}
                                    </p>
                                    <p className="truncate text-[12px] tabular-nums text-[var(--text-muted)]">
                                      {grupo.resumenHorarios}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                                    {grupo.horarios.length}{" "}
                                    {grupo.horarios.length === 1
                                      ? "horario"
                                      : "horarios"}
                                  </span>
                                  <ChevronDown
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                    className={`h-4 w-4 text-[var(--text-muted)] transition-transform ${
                                      abierto ? "rotate-180" : ""
                                    }`}
                                  />
                                </div>
                              </button>

                              {abierto ? (
                                <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] bg-[var(--background)]/40">
                                  {grupo.horarios.map((c) => {
                                    const esSoloMin =
                                      c.visibilidad === "SOLO_MINISTERIO";
                                    return (
                                      <div key={c.id} className="px-3.5 py-3 pl-8">
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0 flex-1">
                                            <p className="truncate text-[14.5px] font-semibold text-[var(--text)]">
                                              {c.titulo}
                                            </p>
                                            <p className="mt-0.5 text-[12px] leading-snug tabular-nums text-[var(--text-muted)]">
                                              {formatearReglaCronograma(c)}
                                              {c.lugar ? ` · ${c.lugar}` : ""}
                                            </p>
                                          </div>

                                          {puedeGestionarMinisterio(
                                            c.ministerioId
                                          ) ? (
                                            <button
                                              type="button"
                                              aria-label={`Acciones de ${c.titulo}`}
                                              onClick={() =>
                                                setCronMenuMobile({
                                                  cron: c,
                                                  esGeneral: false
                                                })
                                              }
                                              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                                            >
                                              <MoreHorizontal
                                                className="h-4 w-4"
                                                strokeWidth={1.75}
                                              />
                                            </button>
                                          ) : null}
                                        </div>

                                        {esSoloMin ? (
                                          <div
                                            data-no-swipe="true"
                                            className="mt-1.5 flex touch-pan-x items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar"
                                          >
                                            <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md border border-amber-300/70 bg-amber-50 px-2 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-300">
                                              Solo ministerio
                                            </span>
                                          </div>
                                        ) : null}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>

                      {gruposMinisteriosHorarios.length >
                      MIN_HORARIOS_POR_PAGINA ? (
                        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs text-[var(--text-muted)]">
                          <span className="tabular-nums">
                            {(paginaMinHorariosSegura - 1) *
                              MIN_HORARIOS_POR_PAGINA +
                              1}
                            –
                            {Math.min(
                              gruposMinisteriosHorarios.length,
                              paginaMinHorariosSegura * MIN_HORARIOS_POR_PAGINA
                            )}{" "}
                            de {gruposMinisteriosHorarios.length}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={paginaMinHorariosSegura <= 1}
                              onClick={() =>
                                setPaginaMinHorarios((p) => Math.max(1, p - 1))
                              }
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-40"
                            >
                              <ChevronLeft
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span>Anterior</span>
                            </button>
                            <button
                              type="button"
                              disabled={
                                paginaMinHorariosSegura >=
                                totalPaginasMinHorarios
                              }
                              onClick={() =>
                                setPaginaMinHorarios((p) =>
                                  Math.min(totalPaginasMinHorarios, p + 1)
                                )
                              }
                              className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold text-[var(--text)] disabled:opacity-40"
                            >
                              <span>Siguiente</span>
                              <ChevronRight
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] md:hidden">
                      {cronogramasPropiosFiltrados.map((c) => {
                        const esSoloMin = c.visibilidad === "SOLO_MINISTERIO";
                        return (
                          <div key={c.id} className="px-3.5 py-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span
                                    aria-hidden="true"
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{ backgroundColor: c.ministerioColor }}
                                  />
                                  <p className="truncate text-[15px] font-semibold text-[var(--text)]">
                                    {c.titulo}
                                  </p>
                                </div>
                                <p className="mt-0.5 text-[12px] leading-snug tabular-nums text-[var(--text-muted)]">
                                  {formatearReglaCronograma(c)}
                                  {c.lugar ? ` · ${c.lugar}` : ""}
                                </p>
                              </div>

                              {puedeGestionarMinisterio(c.ministerioId) ? (
                                <button
                                  type="button"
                                  aria-label={`Acciones de ${c.titulo}`}
                                  onClick={() =>
                                    setCronMenuMobile({
                                      cron: c,
                                      esGeneral: false
                                    })
                                  }
                                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                                >
                                  <MoreHorizontal
                                    className="h-4 w-4"
                                    strokeWidth={1.75}
                                  />
                                </button>
                              ) : null}
                            </div>

                            {esSoloMin ? (
                              <div
                                data-no-swipe="true"
                                className="mt-2 flex touch-pan-x items-center gap-1.5 overflow-x-auto overscroll-x-contain no-scrollbar"
                              >
                                <span className="inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-md border border-amber-300/70 bg-amber-50 px-2 text-[11px] font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-300">
                                  Solo ministerio
                                </span>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Desktop cards preserved */}
                  <div className="hidden max-h-[260px] space-y-2 overflow-y-auto pr-1 md:block">
                    {cronogramasPropiosFiltrados.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-start justify-between gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3 dark:border-[#2B2E2C] dark:bg-[#242725]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: c.ministerioColor }}
                            />
                            <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {c.titulo}
                            </p>
                            {esVistaGlobal && c.ministerioNombre ? (
                              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-[#6E6B63] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
                                {c.ministerioNombre}
                              </span>
                            ) : null}
                            {c.visibilidad === "SOLO_MINISTERIO" ? (
                              <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                                Solo ministerio
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            {formatearReglaCronograma(c)}
                            {c.lugar ? ` · ${c.lugar}` : ""}
                          </p>
                        </div>

                        {puedeGestionarMinisterio(c.ministerioId) ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title="Editar horario"
                              onClick={() => abrirEditarCronograma(c)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#57534E] hover:bg-white dark:text-[#C8C4BC] dark:hover:bg-[#1C1E1D]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Quitar horario"
                              onClick={() => void manejarEliminarCronograma(c.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#78746C] hover:bg-[#FDECEC] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </section>
      </div>

            )
          },
          ...(!esVistaGlobal && ministerioId
            ? [
                {
                  id: "turnos",
                  label: "Turnos y Tareas",
                  icon: (
                    <CalendarCheck2
                      className="h-4 w-4"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  ),
                  render: () => (
                    <MinisterioTurnosTab
                      ministerioId={ministerioId}
                      ministerioNombre={ministerioNombre ?? "Ministerio"}
                      colorAcento={colorAcento}
                    />
                  )
                }
              ]
            : [])
        ]}
      />

      {/* ==================================================================
          MODAL 1: CREAR / EDITAR HORARIO FIJO (SEMANAL O MENSUAL ORDINAL)
         ================================================================== */}
      <BottomSheet
        open={modalCronAbierto}
        title={
          cronEditId
            ? "Editar horario fijo"
            : cronEsGeneral
              ? "Nueva Reunión General de la Iglesia"
              : "Nuevo horario fijo de ministerio"
        }
        subtitle="Fijá una reunión semanal (ej. todos los viernes 21h) o mensual (ej. 3er viernes de cada mes)."
        onClose={() => setModalCronAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarCronograma(e)}
          className="space-y-4"
        >
          {errorCron ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorCron}
            </div>
          ) : null}

          {esVistaGlobal && !cronEditId ? (
            <div className="grid grid-cols-2 gap-2">
              {esAdmin ? (
                <button
                  type="button"
                  onClick={() => setCronEsGeneral(true)}
                  className={`min-h-[42px] rounded-xl border text-sm font-semibold ${
                    cronEsGeneral
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  Reunión General
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setCronEsGeneral(false)}
                className={`min-h-[42px] rounded-xl border text-sm font-semibold ${
                  !cronEsGeneral
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                De un Ministerio
              </button>
            </div>
          ) : null}

          {esVistaGlobal && !cronEsGeneral && !cronEditId ? (
            <div>
              <label
                htmlFor="cron-min"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Ministerio *
              </label>
              <select
                id="cron-min"
                required
                value={cronMinisterioId}
                onChange={(e) => setCronMinisterioId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">-- Seleccioná un ministerio --</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="cron-titulo"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre de la actividad *
            </label>
            <input
              id="cron-titulo"
              type="text"
              required
              placeholder={
                cronEsGeneral
                  ? "Ej. Reunión General / Estudio y Oración"
                  : "Ej. Reunión de Adolescentes / Ensayo de Alabanza"
              }
              value={cronTitulo}
              onChange={(e) => setCronTitulo(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCronFrecuencia("SEMANAL")}
              className={`min-h-[44px] rounded-xl border text-sm font-semibold ${
                cronFrecuencia === "SEMANAL"
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              }`}
            >
              Semanal (todas las semanas)
            </button>
            <button
              type="button"
              onClick={() => setCronFrecuencia("MENSUAL_ORDINAL")}
              className={`min-h-[44px] rounded-xl border text-sm font-semibold ${
                cronFrecuencia === "MENSUAL_ORDINAL"
                  ? "border-[#005A70] bg-[#005A70] text-white"
                  : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              }`}
            >
              Mensual (ej. 3er viernes)
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {cronFrecuencia === "MENSUAL_ORDINAL" ? (
              <div>
                <label
                  htmlFor="cron-semana"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Semana del mes
                </label>
                <select
                  id="cron-semana"
                  value={cronSemanaMes}
                  onChange={(e) => setCronSemanaMes(Number(e.target.value))}
                  className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-3 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  {Object.entries(SEMANAS_MES_LABELS).map(([num, label]) => (
                    <option key={num} value={num}>
                      {label} del mes
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label
                htmlFor="cron-dia"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Día de la semana
              </label>
              <select
                id="cron-dia"
                value={cronDiaSemana}
                onChange={(e) => setCronDiaSemana(Number(e.target.value))}
                className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-3 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {DIAS_SEMANA_LABELS.map((label, idx) => (
                  <option key={label} value={idx}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0">
                <label
                  htmlFor="cron-hora"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Hora inicio *
                </label>
                <CleanTimePicker
                  id="cron-hora"
                  required
                  value={cronHora}
                  onChange={setCronHora}
                  ariaLabel="Hora de inicio"
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="cron-hora-fin"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Hora fin
                </label>
                <CleanTimePicker
                  id="cron-hora-fin"
                  value={cronHoraFin}
                  onChange={setCronHoraFin}
                  placeholder="Opcional"
                  ariaLabel="Hora de fin"
                />
              </div>
            </div>
          </div>

          {cronFrecuencia === "SEMANAL" ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]">
                Excluir semanas del mes (opcional, ej. excepto el 3er viernes)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { num: 1, label: "1ª" },
                  { num: 2, label: "2ª" },
                  { num: 3, label: "3ª" },
                  { num: 4, label: "4ª" },
                  { num: 5, label: "Última" }
                ].map((sem) => {
                  const activa = cronSemanasExcluidas.includes(sem.num);
                  return (
                    <button
                      key={sem.num}
                      type="button"
                      onClick={() =>
                        setCronSemanasExcluidas((prev) =>
                          activa
                            ? prev.filter((n) => n !== sem.num)
                            : [...prev, sem.num]
                        )
                      }
                      className={`min-h-[34px] rounded-full border px-3 text-xs font-semibold transition ${
                        activa
                          ? "border-[#B91C1C] bg-[#FDECEC] text-[#B91C1C] dark:border-[#FCA5A5]/40 dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                          : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      }`}
                    >
                      {activa ? `Excepto ${sem.label}` : sem.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <label
              htmlFor="cron-espacio"
              className="block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Espacio / Lugar (control de superposición)
            </label>
            <select
              id="cron-espacio"
              value={cronEspacioId}
              onChange={(e) => setCronEspacioId(e.target.value)}
              className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-3 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              {(data?.espaciosComunes ?? []).map((esp) => (
                <option key={esp.id} value={esp.id}>
                  {esp.nombre}
                  {esp.capacidad ? ` (${esp.capacidad} pers.)` : ""}
                </option>
              ))}
              <option value="OTRO_LIBRE">Otro (lugar libre)</option>
            </select>

            {cronEspacioId === "OTRO_LIBRE" ? (
              <input
                id="cron-lugar"
                type="text"
                placeholder="Ej. Templo Principal, Salón de Jóvenes, Casa de líderes..."
                value={cronLugar}
                onChange={(e) => setCronLugar(e.target.value)}
                className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-4 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            ) : null}
          </div>

          {!cronEsGeneral ? (
            <div>
              <label
                htmlFor="cron-visibilidad"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Visibilidad en calendario
              </label>
              <select
                id="cron-visibilidad"
                value={cronVisibilidad}
                onChange={(e) =>
                  setCronVisibilidad(e.target.value as VisibilidadAgendaDto)
                }
                className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-3 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="PUBLICO_CONGREGACION">
                  Visible en agenda general y otros ministerios
                </option>
                <option value="SOLO_MINISTERIO">
                  Solo este ministerio (reunión interna / ensayo)
                </option>
              </select>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalCronAbierto(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoCron}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoCron ? "Guardando..." : "Guardar Horario"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ==================================================================
          MODAL 2: SUSCRIBIR MINISTERIO A REUNIÓN GENERAL
         ================================================================== */}
      <BottomSheet
        open={Boolean(cronParaSuscribir)}
        title="Suscribir Ministerio a Reunión General"
        subtitle={
          cronParaSuscribir
            ? `${cronParaSuscribir.titulo} · ${formatearReglaCronograma(cronParaSuscribir)}`
            : undefined
        }
        onClose={() => setCronParaSuscribir(null)}
      >
        <form onSubmit={(e) => void manejarSuscribir(e)} className="space-y-4">
          {esVistaGlobal ? (
            <div>
              <label
                htmlFor="sub-min"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Ministerio que sirve *
              </label>
              <select
                id="sub-min"
                required
                value={subMinisterioId}
                onChange={(e) => setSubMinisterioId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">-- Seleccioná un ministerio --</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="sub-rol"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Tarea / Rol en el servicio (opcional)
            </label>
            <input
              id="sub-rol"
              type="text"
              placeholder="Ej. Alabanza y Música, Ujieres y Recepción, Sonido"
              value={subRolServicio}
              onChange={(e) => setSubRolServicio(e.target.value)}
              className="min-h-[46px] w-full rounded-xl bg-[#F2EFE9] px-4 text-base text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setCronParaSuscribir(null)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoSub}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoSub ? "Suscribiendo..." : "Confirmar Suscripción"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ==================================================================
          MODAL 3: ACCIÓN SOBRE OCURRENCIA REGULAR (REPROGRAMAR O SUSPENDER)
         ================================================================== */}
      <BottomSheet
        open={Boolean(ocurrenciaRegularActiva)}
        title={ocurrenciaRegularActiva?.titulo ?? "Actividad regular"}
        subtitle={
          ocurrenciaRegularActiva
            ? `Fecha original: ${ocurrenciaRegularActiva.fecha} · ${ocurrenciaRegularActiva.horaInicio} hs`
            : undefined
        }
        onClose={() => setOcurrenciaRegularActiva(null)}
      >
        {ocurrenciaRegularActiva ? (
          <div className="space-y-3">
            <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              Podés crear una excepción solo para esta fecha sin modificar el
              horario fijo semanal/mensual (por ejemplo, mover del viernes al
              sábado por cesión de salón o suspender esta fecha).
            </p>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  const oc = ocurrenciaRegularActiva;
                  setOcurrenciaRegularActiva(null);
                  abrirNuevoEvento({
                    tipo: "REPROGRAMACION",
                    fechaStr: oc.fecha,
                    hora: oc.horaInicio,
                    titulo: `${oc.titulo} (Reprogramada)`,
                    ministerioId: oc.ministerioId,
                    cronOrigenId: oc.cronogramaId,
                    fechaOrig: oc.fecha,
                    lugar: oc.lugar
                  });
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <CalendarClock className="h-4 w-4" />
                <span>Mover a otro día / hora</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const oc = ocurrenciaRegularActiva;
                  setOcurrenciaRegularActiva(null);
                  abrirNuevoEvento({
                    tipo: "SUSPENSION",
                    fechaStr: oc.fecha,
                    hora: oc.horaInicio,
                    titulo: `${oc.titulo} · Suspendida`,
                    ministerioId: oc.ministerioId,
                    cronOrigenId: oc.cronogramaId,
                    fechaOrig: oc.fecha,
                    lugar: oc.lugar
                  });
                }}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] px-4 text-sm font-semibold text-[#B91C1C] hover:bg-[#FAD7D7]"
              >
                <Ban className="h-4 w-4" />
                <span>Suspender esta fecha</span>
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* ==================================================================
          MODAL 4: NUEVA REUNIÓN DE EQUIPO / ESPECIAL / REPROGRAMACIÓN / SUSPENSIÓN
         ================================================================== */}
      <BottomSheet
        open={modalEventoAbierto}
        stickyLayout
        maxHeightClass="max-h-[90dvh]"
        title={
          evtTipo === "SUSPENSION_GLOBAL"
            ? "Suspensión global"
            : evtTipo === "REPROGRAMACION"
              ? "Reprogramar actividad"
              : evtTipo === "SUSPENSION"
                ? "Suspender fecha"
                : "Agendar evento"
        }
        subtitle={
          evtTipo === "SUSPENSION_GLOBAL"
            ? "Suspende las actividades regulares en el rango elegido."
            : "Visible en el calendario con notas y actas."
        }
        onClose={() => setModalEventoAbierto(false)}
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalEventoAbierto(false)}
              className="h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-[14px] font-medium text-[var(--text)] transition hover:opacity-85"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-agendar-evento"
              disabled={guardandoEvt}
              className="h-11 flex-[2] rounded-xl bg-[#005A70] px-5 text-[14px] font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEvt ? "Guardando..." : "Guardar en Agenda"}
            </button>
          </div>
        }
      >
        <form
          id="form-agendar-evento"
          onSubmit={(e) => void manejarGuardarEvento(e)}
          className="space-y-3"
        >
          {errorEvt ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEvt}
            </div>
          ) : null}

          {!evtCronOrigenId && evtTipo !== "SUSPENSION_GLOBAL" ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setEvtTipo("REUNION_EQUIPO")}
                className={`h-11 rounded-xl border px-2 text-[13px] font-semibold transition ${
                  evtTipo === "REUNION_EQUIPO"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                }`}
              >
                Reunión de Equipo
              </button>
              <button
                type="button"
                onClick={() => setEvtTipo("ACTIVIDAD_ESPECIAL")}
                className={`h-11 rounded-xl border px-2 text-[13px] font-semibold transition ${
                  evtTipo === "ACTIVIDAD_ESPECIAL"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                }`}
              >
                Actividad Especial
              </button>
            </div>
          ) : null}

          {esVistaGlobal && evtTipo !== "SUSPENSION_GLOBAL" && !evtCronOrigenId ? (
            <div className="min-w-0">
              <label
                htmlFor="evt-min"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Ministerio (opcional)
              </label>
              <select
                id="evt-min"
                value={evtMinisterioId}
                onChange={(e) => setEvtMinisterioId(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                <option value="">Iglesia General</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="min-w-0">
            <label
              htmlFor="evt-titulo"
              className="mb-1 block text-sm font-semibold text-[var(--text)]"
            >
              Título *
            </label>
            <input
              id="evt-titulo"
              type="text"
              required
              placeholder="Ej. Reunión mensual de líderes"
              value={evtTitulo}
              onChange={(e) => setEvtTitulo(e.target.value)}
              className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="evt-inicio-date"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                {evtTipo === "REPROGRAMACION" ? "Nueva fecha *" : "Fecha *"}
              </label>
              <CleanDatePicker
                id="evt-inicio-date"
                required
                value={evtFechaInicioDate}
                onChange={setEvtFechaInicioDate}
                ariaLabel={evtTipo === "REPROGRAMACION" ? "Nueva fecha" : "Fecha"}
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="evt-inicio-time"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Hora *
              </label>
              <CleanTimePicker
                id="evt-inicio-time"
                required
                value={evtFechaInicioTime}
                onChange={setEvtFechaInicioTime}
                ariaLabel="Hora de inicio"
              />
            </div>
          </div>

          {evtTipo === "SUSPENSION_GLOBAL" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label
                  htmlFor="evt-fin-date"
                  className="mb-1 block text-sm font-semibold text-[var(--text)]"
                >
                  Hasta fecha
                </label>
                <CleanDatePicker
                  id="evt-fin-date"
                  minDate={evtFechaInicioDate || undefined}
                  value={evtFechaFinDate}
                  onChange={setEvtFechaFinDate}
                  placeholder="Opcional"
                  ariaLabel="Hasta fecha"
                />
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="evt-fin-time"
                  className="mb-1 block text-sm font-semibold text-[var(--text)]"
                >
                  Hasta hora
                </label>
                <CleanTimePicker
                  id="evt-fin-time"
                  value={evtFechaFinTime}
                  onChange={setEvtFechaFinTime}
                  placeholder="Opcional"
                  ariaLabel="Hasta hora"
                />
              </div>
            </div>
          ) : (
            <div className="min-w-0 space-y-2">
              <div className="min-w-0">
                <label
                  htmlFor="evt-fin-time-puntual"
                  className="mb-1 block text-sm font-semibold text-[var(--text)]"
                >
                  Hora de fin (opcional)
                </label>
                <CleanTimePicker
                  id="evt-fin-time-puntual"
                  value={evtFechaFinTime}
                  onChange={setEvtFechaFinTime}
                  placeholder="Sin hora de fin"
                  ariaLabel="Hora de fin"
                />
              </div>
              <label
                htmlFor="evt-espacio"
                className="block text-sm font-semibold text-[var(--text)]"
              >
                Espacio / Lugar
              </label>
              <select
                id="evt-espacio"
                value={evtEspacioId}
                onChange={(e) => setEvtEspacioId(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                {(data?.espaciosComunes ?? []).map((esp) => (
                  <option key={esp.id} value={esp.id}>
                    {esp.nombre}
                    {esp.capacidad ? ` (${esp.capacidad} pers.)` : ""}
                  </option>
                ))}
                <option value="OTRO_LIBRE">Otro (lugar libre)</option>
              </select>
              {evtEspacioId === "OTRO_LIBRE" ? (
                <input
                  id="evt-lugar"
                  type="text"
                  placeholder="Ej. Salón anexo / Casa de líderes"
                  value={evtLugar}
                  onChange={(e) => setEvtLugar(e.target.value)}
                  className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
                />
              ) : null}
            </div>
          )}

          {evtTipo === "REPROGRAMACION" ||
          evtTipo === "SUSPENSION" ||
          evtTipo === "SUSPENSION_GLOBAL" ? (
            <div className="min-w-0">
              <label
                htmlFor="evt-motivo"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Motivo del cambio o suspensión
              </label>
              <input
                id="evt-motivo"
                type="text"
                placeholder="Ej. Se cede el salón a Matrimonios"
                value={evtMotivo}
                onChange={(e) => setEvtMotivo(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              />
            </div>
          ) : (
            <div className="min-w-0">
              <label
                htmlFor="evt-desc"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Temario o descripción breve (opcional)
              </label>
              <textarea
                id="evt-desc"
                rows={2}
                value={evtDescripcion}
                onChange={(e) => setEvtDescripcion(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              />
            </div>
          )}

          {evtTipo !== "SUSPENSION_GLOBAL" ? (
            <div className="min-w-0">
              <label
                htmlFor="evt-visibilidad"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Visibilidad en calendario
              </label>
              <select
                id="evt-visibilidad"
                value={evtVisibilidad}
                onChange={(e) =>
                  setEvtVisibilidad(e.target.value as VisibilidadAgendaDto)
                }
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                <option value="PUBLICO_CONGREGACION">
                  Visible en agenda general y otros ministerios
                </option>
                <option value="SOLO_MINISTERIO">
                  Solo este ministerio (reunión interna / ensayo)
                </option>
              </select>
            </div>
          ) : null}
        </form>
      </BottomSheet>

      {/* ==================================================================
          MODAL 5: DETALLE DE REUNIÓN (3 PESTAÑAS: REPROGRAMAR, MATERIALES, NOTAS)
         ================================================================== */}
      <BottomSheet
        open={Boolean(reunionActiva)}
        title={reunionActiva?.titulo ?? "Detalle de Reunión"}
        subtitle={
          reunionActiva
            ? `${formatearFechaHoraLegible(reunionActiva.fechaInicio)}${reunionActiva.lugar ? ` · ${reunionActiva.lugar}` : ""}`
            : undefined
        }
        maxWidthClass="lg:max-w-2xl"
        onClose={() => setReunionActivaId(null)}
      >
        {reunionActiva ? (
          <div>
            <SubSectionTabs
              ariaLabel="Secciones de la reunión"
              activeId={tabReunion}
              onChange={setTabReunion}
              accentColor={colorAcento}
              items={[
                {
                  id: "reprogramar",
                  label: "Reprogramar / Estado",
                  Icon: CalendarClock
                },
                {
                  id: "turnos",
                  label: "Turnos",
                  count: turnosReunionCount,
                  Icon: Users
                },
                {
                  id: "materiales",
                  label: "Materiales",
                  count: materialesReunionCount,
                  Icon: BookOpen
                },
                {
                  id: "notas",
                  label: "Notas y Actas",
                  count: reunionActiva.notas.length,
                  Icon: FileText
                }
              ]}
            />

            {/* Pestaña 1: Reprogramar / Estado */}
            <div className={tabReunion === "reprogramar" ? "block" : "hidden"}>
              {puedeGestionarMinisterio(reunionActiva.ministerioId) ? (
                <form
                  onSubmit={(e) => void manejarReprogramarReunion(e)}
                  className="space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]"
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                    Mover fecha / horario o cambiar estado
                  </p>
                  {reunionActiva.estadoEfectivo === "FINALIZADA" ||
                  reunionActiva.estado === "REALIZADA" ? (
                    <div className="rounded-xl border border-amber-300/80 bg-amber-50/80 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/35 dark:text-amber-200">
                      Esta reunión ya figura como finalizada; podés reprogramarla si el cambio se registró tarde.
                    </div>
                  ) : null}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="min-w-0">
                      <CleanDatePicker
                        required
                        ariaLabel="Nueva fecha"
                        value={editReuFechaDate}
                        onChange={setEditReuFechaDate}
                      />
                    </div>
                    <div className="min-w-0">
                      <CleanTimePicker
                        required
                        ariaLabel="Hora de inicio"
                        value={editReuFechaTime}
                        onChange={setEditReuFechaTime}
                      />
                    </div>
                    <div className="min-w-0">
                      <CleanTimePicker
                        ariaLabel="Hora de fin"
                        placeholder="Hora fin"
                        value={editReuFechaFinTime}
                        onChange={setEditReuFechaFinTime}
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Lugar"
                    value={editReuLugar}
                    onChange={(e) => setEditReuLugar(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                  <input
                    type="text"
                    placeholder="Motivo del cambio o cancelación (opcional)"
                    value={editReuMotivo}
                    onChange={(e) => setEditReuMotivo(e.target.value)}
                    className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={guardandoReu}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      <span>Guardar nueva fecha/hora</span>
                    </button>

                    {reunionActiva.estado !== "CANCELADA" ? (
                      <button
                        type="button"
                        disabled={guardandoReu}
                        onClick={() =>
                          void manejarCambiarEstadoReunion("CANCELADA")
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#FDECEC] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FAD7D7]"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Cancelar reunión</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={guardandoReu}
                        onClick={() =>
                          void manejarCambiarEstadoReunion("PROGRAMADA")
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#E6F2F4] px-3 text-xs font-semibold text-[#005A70]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Reactivar</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={guardandoReu}
                      onClick={() => void manejarEliminarReunion(reunionActiva.id)}
                      className="ml-auto inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar evento</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
                  <p>
                    <span className="font-semibold">Estado:</span>{" "}
                    {reunionActiva.estado === "CANCELADA"
                      ? "Cancelada"
                      : reunionActiva.estado === "REPROGRAMADA"
                        ? "Reprogramada"
                        : "Programada"}
                  </p>
                  <p>
                    <span className="font-semibold">Fecha y horario:</span>{" "}
                    {formatearFechaHoraLegible(reunionActiva.fechaInicio)}
                  </p>
                  {reunionActiva.lugar ? (
                    <p>
                      <span className="font-semibold">Lugar:</span>{" "}
                      {reunionActiva.lugar}
                    </p>
                  ) : null}
                  {reunionActiva.motivoCambio ? (
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      Motivo: {reunionActiva.motivoCambio}
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            {/* Pestaña 2: Turnos de Servidores */}
            <div className={tabReunion === "turnos" ? "block" : "hidden"}>
              <TurnosReunionPanel
                reunionId={reunionActiva.id}
                ministerioId={reunionActiva.ministerioId}
                puedeGestionar={puedeGestionarMinisterio(
                  reunionActiva.ministerioId
                )}
                onCountChange={setTurnosReunionCount}
              />
            </div>

            {/* Pestaña 3: Materiales (N) */}
            <div className={tabReunion === "materiales" ? "block" : "hidden"}>
              <MaterialesClasePanel
                eventoId={reunionActiva.id}
                puedeGestionar={puedeGestionarMinisterio(
                  reunionActiva.ministerioId
                )}
                onCountChange={setMaterialesReunionCount}
              />
            </div>

            {/* Pestaña 3: Notas y Actas (N) */}
            <div
              className={
                tabReunion === "notas" ? "block space-y-3" : "hidden"
              }
            >
              {puedeGestionarMinisterio(reunionActiva.ministerioId) ? (
                <form
                  onSubmit={(e) => void manejarGuardarNota(e)}
                  className="space-y-2.5 rounded-xl border border-[#EFECE6] bg-white p-3.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  {errorNota ? (
                    <p className="text-xs font-semibold text-[#B91C1C]">
                      {errorNota}
                    </p>
                  ) : null}
                  <input
                    type="text"
                    placeholder="Título breve de la nota (opcional, ej. Acuerdos de julio)"
                    value={notaTitulo}
                    onChange={(e) => setNotaTitulo(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  <textarea
                    rows={3}
                    required
                    placeholder="Escribí los acuerdos, responsables, pedidos de oración o tareas pendientes..."
                    value={notaContenido}
                    onChange={(e) => setNotaContenido(e.target.value)}
                    className="w-full rounded-xl bg-[#F2EFE9] p-3 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    {notaEditId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setNotaEditId(null);
                          setNotaTitulo("");
                          setNotaContenido("");
                        }}
                        className="min-h-[38px] rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        Cancelar edición
                      </button>
                    ) : null}
                    <button
                      type="submit"
                      disabled={guardandoNota}
                      className="min-h-[38px] rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                    >
                      {guardandoNota
                        ? "Guardando..."
                        : notaEditId
                          ? "Actualizar Nota"
                          : "+ Agregar Nota"}
                    </button>
                  </div>
                </form>
              ) : null}

              {reunionActiva.notas.length === 0 ? (
                <p className="rounded-xl bg-[#F7F5F0] p-4 text-center text-sm text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                  Todavía no hay notas cargadas en esta reunión.
                </p>
              ) : (
                <div className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
                  {reunionActiva.notas.map((n) => (
                    <article
                      key={n.id}
                      className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          {n.titulo ? (
                            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {n.titulo}
                            </p>
                          ) : null}
                          <p className="text-[11.5px] text-[#78746C] dark:text-[#9E9B93]">
                            {n.autorEmail.split("@")[0]} ·{" "}
                            {formatearFechaHoraLegible(n.actualizadoEn)}
                          </p>
                        </div>

                        {puedeGestionarMinisterio(reunionActiva.ministerioId) ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              title="Modificar nota"
                              onClick={() => empezarEditarNota(n)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2 text-xs font-semibold text-[#57534E] hover:text-[#005A70] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              title="Eliminar nota"
                              onClick={() => void manejarEliminarNota(n.id)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-white px-2 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#1C1E1D] dark:text-[#FCA5A5]"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Eliminar</span>
                            </button>
                          </div>
                        ) : null}
                      </div>

                      <p className="mt-2 whitespace-pre-wrap text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                        {n.contenido}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {/* ==================================================================
          MODAL 6: GESTIÓN DE ESPACIOS COMUNES (SOLO ADMIN)
         ================================================================== */}
      <BottomSheet
        open={modalEspaciosAbierto && esAdmin}
        title="Espacios Comunes"
        subtitle="Salones y lugares compartidos para controlar superposición horaria."
        onClose={() => setModalEspaciosAbierto(false)}
      >
        <div className="space-y-4">
          {errorEspacio ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorEspacio}
            </p>
          ) : null}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (nuevoEspacioNombre.trim().length < 2) return;
              setGuardandoEspacio(true);
              setErrorEspacio(null);
              try {
                await samiWebApi.crearEspacioComun({
                  nombre: nuevoEspacioNombre.trim(),
                  capacidad: nuevoEspacioCap ? Number(nuevoEspacioCap) : null
                });
                setNuevoEspacioNombre("");
                setNuevoEspacioCap("");
                await cargar();
              } catch (err) {
                setErrorEspacio(
                  err instanceof ApiClientError
                    ? err.message
                    : "No pudimos crear el espacio."
                );
              } finally {
                setGuardandoEspacio(false);
              }
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <input
              type="text"
              required
              minLength={2}
              placeholder="Ej. Templo, Salón, Escuela..."
              value={nuevoEspacioNombre}
              onChange={(e) => setNuevoEspacioNombre(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl bg-[#F2EFE9] px-3.5 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            <input
              type="number"
              min={1}
              placeholder="Cap. (opc.)"
              value={nuevoEspacioCap}
              onChange={(e) => setNuevoEspacioCap(e.target.value)}
              className="min-h-[44px] w-full rounded-xl bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] sm:w-28 dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            <button
              type="submit"
              disabled={guardandoEspacio}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              Agregar
            </button>
          </form>

          {(data?.espaciosComunes ?? []).length === 0 ? (
            <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              Todavía no hay espacios comunes configurados.
            </p>
          ) : (
            <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
              {(data?.espaciosComunes ?? []).map((esp) => (
                <li
                  key={esp.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {esp.nombre}
                    {esp.capacidad ? (
                      <span className="ml-2 text-xs font-normal text-[#6E6B63]">
                        ({esp.capacidad} personas)
                      </span>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await samiWebApi.eliminarEspacioComun(esp.id);
                      await cargar();
                    }}
                    className="rounded-lg p-1.5 text-[#B91C1C] hover:bg-[#FDECEC]"
                    title="Desactivar espacio"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </BottomSheet>

      {/* ==================================================================
          MODAL 7: PERÍODOS DE RECESO / VACACIONES
         ================================================================== */}
      <BottomSheet
        open={modalRecesosAbierto && puedeGestionar}
        title="Períodos de Receso y Vacaciones"
        subtitle="Omiten ocurrencias automáticas de horarios fijos; podés seguir creando eventos especiales puntuales."
        onClose={() => {
          setModalRecesosAbierto(false);
          setEditRecesoId(null);
          setRecesoTitulo("");
          setRecesoFechaInicio("");
          setRecesoFechaFin("");
          setErrorReceso(null);
        }}
      >
        <div className="space-y-4">
          {errorReceso ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorReceso}
            </p>
          ) : null}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!recesoTitulo.trim() || !recesoFechaInicio || !recesoFechaFin)
                return;
              setGuardandoReceso(true);
              setErrorReceso(null);
              try {
                if (editRecesoId) {
                  await samiWebApi.actualizarPeriodoReceso(editRecesoId, {
                    titulo: recesoTitulo.trim(),
                    fechaInicio: recesoFechaInicio,
                    fechaFin: recesoFechaFin
                  });
                } else {
                  await samiWebApi.crearPeriodoReceso({
                    titulo: recesoTitulo.trim(),
                    ministerioId: recesoMinisterioId || null,
                    fechaInicio: recesoFechaInicio,
                    fechaFin: recesoFechaFin
                  });
                }
                setEditRecesoId(null);
                setRecesoTitulo("");
                setRecesoFechaInicio("");
                setRecesoFechaFin("");
                await cargar();
              } catch (err) {
                setErrorReceso(
                  err instanceof ApiClientError
                    ? err.message
                    : editRecesoId
                      ? "No pudimos actualizar el período de receso."
                      : "No pudimos crear el período de receso."
                );
              } finally {
                setGuardandoReceso(false);
              }
            }}
            className="space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
          >
            <input
              type="text"
              required
              placeholder="Ej. Vacaciones de Verano, Receso de Julio..."
              value={recesoTitulo}
              onChange={(e) => setRecesoTitulo(e.target.value)}
              className="min-h-[42px] w-full rounded-xl bg-white px-3.5 text-sm text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />

            {esVistaGlobal && !editRecesoId ? (
              <select
                value={recesoMinisterioId}
                onChange={(e) => setRecesoMinisterioId(e.target.value)}
                className="min-h-[42px] w-full rounded-xl bg-white px-3 text-sm text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                {esAdmin ? <option value="">Toda la iglesia</option> : null}
                {ministerios
                  .filter((m) => puedeGestionarMinisterio(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
              </select>
            ) : null}

            <div className="grid min-w-0 grid-cols-2 gap-2">
              <div className="min-w-0">
                <input
                  type="date"
                  required
                  aria-label="Inicio del receso"
                  value={recesoFechaInicio}
                  onChange={(e) => setRecesoFechaInicio(e.target.value)}
                  className="block min-h-[42px] w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#DCD8CE] bg-white px-3 py-2 text-[16px] leading-tight tabular-nums text-[#1C1B18] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] [&::-webkit-date-and-time-value]:text-left"
                />
              </div>
              <div className="min-w-0">
                <input
                  type="date"
                  required
                  aria-label="Fin del receso"
                  value={recesoFechaFin}
                  onChange={(e) => setRecesoFechaFin(e.target.value)}
                  className="block min-h-[42px] w-full min-w-0 max-w-full appearance-none box-border rounded-xl border border-[#DCD8CE] bg-white px-3 py-2 text-[16px] leading-tight tabular-nums text-[#1C1B18] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] [&::-webkit-date-and-time-value]:text-left"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="submit"
                disabled={guardandoReceso}
                className="min-h-[42px] flex-1 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
              >
                {guardandoReceso
                  ? "Guardando..."
                  : editRecesoId
                    ? "Guardar cambios"
                    : "+ Agregar período de receso"}
              </button>
              {editRecesoId ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditRecesoId(null);
                    setRecesoTitulo("");
                    setRecesoFechaInicio("");
                    setRecesoFechaFin("");
                    setErrorReceso(null);
                  }}
                  className="min-h-[42px] rounded-xl border border-[#D4D0C7] bg-white px-3.5 text-sm font-semibold text-[#57544D] hover:bg-[#F7F5F0] dark:border-[#3A3D3A] dark:bg-[#1C1E1D] dark:text-[#C9C6BE]"
                >
                  Cancelar
                </button>
              ) : null}
            </div>
          </form>

          {(() => {
            const recesosVisibles = (data?.periodosReceso ?? []).filter(
              (pr) => esAdmin || puedeGestionarMinisterio(pr.ministerioId)
            );
            if (recesosVisibles.length === 0) {
              return (
                <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  No hay períodos de receso registrados.
                </p>
              );
            }
            return (
              <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                {recesosVisibles.map((pr) => (
                  <li
                    key={pr.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {pr.titulo}
                      </p>
                      <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {pr.ministerioNombre ?? "Toda la iglesia"} · {pr.fechaInicio} al{" "}
                        {pr.fechaFin}
                      </p>
                    </div>
                    {puedeGestionarMinisterio(pr.ministerioId) ||
                    (esAdmin && pr.ministerioId === null) ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditRecesoId(pr.id);
                            setRecesoTitulo(pr.titulo);
                            setRecesoFechaInicio(pr.fechaInicio);
                            setRecesoFechaFin(pr.fechaFin);
                            setErrorReceso(null);
                          }}
                          className="rounded-lg p-1.5 text-[#005A70] hover:bg-[#EAF4F6] dark:text-[#5DC2C7] dark:hover:bg-[#1E2E30]"
                          title="Editar receso"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              setErrorReceso(null);
                              await samiWebApi.eliminarPeriodoReceso(pr.id);
                              if (editRecesoId === pr.id) {
                                setEditRecesoId(null);
                                setRecesoTitulo("");
                                setRecesoFechaInicio("");
                                setRecesoFechaFin("");
                              }
                              await cargar();
                            } catch (err) {
                              setErrorReceso(
                                err instanceof ApiClientError
                                  ? err.message
                                  : "No pudimos eliminar el período de receso."
                              );
                            }
                          }}
                          className="rounded-lg p-1.5 text-[#B91C1C] hover:bg-[#FDECEC]"
                          title="Eliminar receso"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            );
          })()}
        </div>
      </BottomSheet>
      <ActionBottomSheet
        open={configSheetMobileAbierto}
        title="Configurar agenda"
        onClose={() => setConfigSheetMobileAbierto(false)}
        actions={[
          ...(puedeGestionar
            ? [
                {
                  id: "cfg-cron",
                  label: "Nuevo horario / culto fijo",
                  description: "Definir actividad semanal o mensual",
                  icon: Repeat,
                  tone: "accent" as const,
                  onClick: () => abrirNuevoCronograma(esVistaGlobal && esAdmin)
                },
                {
                  id: "cfg-recesos",
                  label: `Recesos (${data?.periodosReceso?.length ?? 0})`,
                  description: "Vacaciones y fechas omitidas",
                  icon: CalendarClock,
                  tone: "accent" as const,
                  onClick: () => {
                    setRecesoTitulo("");
                    setRecesoMinisterioId(ministerioId ?? "");
                    setRecesoFechaInicio("");
                    setRecesoFechaFin("");
                    setErrorReceso(null);
                    setModalRecesosAbierto(true);
                  }
                }
              ]
            : []),
          ...(puedeGestionar && esAdmin
            ? [
                {
                  id: "cfg-espacios",
                  label: `Espacios (${data?.espaciosComunes?.length ?? 0})`,
                  description: "Salones y lugares compartidos",
                  icon: MapPin,
                  tone: "accent" as const,
                  onClick: () => {
                    setNuevoEspacioNombre("");
                    setNuevoEspacioCap("");
                    setErrorEspacio(null);
                    setModalEspaciosAbierto(true);
                  }
                },
                {
                  id: "cfg-susp",
                  label: "Suspensión global",
                  description: "Suspender actividades regulares",
                  icon: Ban,
                  tone: "danger" as const,
                  onClick: () =>
                    abrirNuevoEvento({
                      tipo: "SUSPENSION_GLOBAL",
                      titulo: "Actividades suspendidas (Evento Especial)"
                    })
                }
              ]
            : []),
          {
            id: "cfg-ics",
            label: "Sincronizar calendario (.ics)",
            description: "Exportar a Google o Apple Calendar",
            icon: CalendarDays,
            tone: "accent" as const,
            onClick: () => setModalIcsAbierto(true)
          }
        ]}
      />

      <FilterBottomSheet
        open={filtrosHorariosAbierto}
        title="Filtrar horarios fijos"
        resultCount={cronogramasPropiosFiltrados.length}
        onClear={() => {
          setFiltroMinHorariosFijos("");
          setFiltroDiaHorariosFijos(null);
        }}
        onClose={() => setFiltrosHorariosAbierto(false)}
      >
        <div>
          <label
            htmlFor="mob-horarios-min"
            className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Ministerio
          </label>
          <select
            id="mob-horarios-min"
            value={filtroMinHorariosFijos}
            onChange={(e) => setFiltroMinHorariosFijos(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[16px] text-[var(--text)]"
          >
            <option value="">Todos los ministerios</option>
            {ministerios.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </div>
      </FilterBottomSheet>

      <ActionBottomSheet
        open={cronMenuMobile !== null}
        title={cronMenuMobile?.cron.titulo ?? "Horario"}
        subtitle={
          cronMenuMobile
            ? formatearReglaCronograma(cronMenuMobile.cron)
            : undefined
        }
        onClose={() => setCronMenuMobile(null)}
        actions={
          cronMenuMobile
            ? cronMenuMobile.esGeneral
              ? [
                  ...(ministerioId && puedeGestionar
                    ? cronMenuMobile.cron.suscripciones.some(
                        (s) => s.ministerioId === ministerioId
                      )
                      ? [
                          {
                            id: "unsuscribir",
                            label: "Quitar suscripción",
                            icon: XCircle,
                            tone: "danger" as const,
                            onClick: () =>
                              void manejarDesuscribir(
                                cronMenuMobile.cron.id,
                                ministerioId
                              )
                          }
                        ]
                      : [
                          {
                            id: "suscribir-min",
                            label: "Suscribir ministerio",
                            icon: BellPlus,
                            tone: "accent" as const,
                            onClick: () => {
                              setCronParaSuscribir(cronMenuMobile.cron);
                              setSubMinisterioId(ministerioId);
                              setSubRolServicio("");
                            }
                          }
                        ]
                    : [
                        {
                          id: "suscribir-eq",
                          label: "Suscribir equipo",
                          icon: BellPlus,
                          tone: "accent" as const,
                          onClick: () => {
                            setCronParaSuscribir(cronMenuMobile.cron);
                            setSubMinisterioId(ministerios[0]?.id ?? "");
                            setSubRolServicio("");
                          }
                        }
                      ]),
                  ...(esAdmin
                    ? [
                        {
                          id: "editar-gen",
                          label: "Editar horario",
                          icon: Pencil,
                          onClick: () =>
                            abrirEditarCronograma(cronMenuMobile.cron)
                        },
                        {
                          id: "eliminar-gen",
                          label: "Eliminar",
                          icon: Trash2,
                          tone: "danger" as const,
                          onClick: () =>
                            void manejarEliminarCronograma(
                              cronMenuMobile.cron.id
                            )
                        }
                      ]
                    : [])
                ]
              : [
                  {
                    id: "editar-hor",
                    label: "Editar horario",
                    icon: Pencil,
                    onClick: () => abrirEditarCronograma(cronMenuMobile.cron)
                  },
                  {
                    id: "eliminar-hor",
                    label: "Eliminar",
                    icon: Trash2,
                    tone: "danger" as const,
                    onClick: () =>
                      void manejarEliminarCronograma(cronMenuMobile.cron.id)
                  }
                ]
            : []
        }
      />

      <SincronizarIcsModal
        open={modalIcsAbierto}
        onClose={() => setModalIcsAbierto(false)}
      />
    </div>
  );
}
