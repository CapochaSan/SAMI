"use client";

import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderKanban,
  Home,
  Inbox,
  KeyRound,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  UserCheck,
  X
} from "lucide-react";
import Link from "next/link";
import { formatWhatsAppUrl } from "@sami/contracts";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  EstadoSolicitudAcompanamientoDto,
  MinisterioWebItemDto,
  NotaConfidencialVisibleDto,
  PersonaListaItemDto,
  PreferenciaContactoAcompanamientoDto,
  ProcesoPastoralResumenDto,
  ReglaComparticionResumenDto,
  RolSistema,
  SolicitudAcompanamientoPastoralDto,
  TipoSolicitudAcompanamientoDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { ActionBottomSheet } from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { OdometerNumber } from "../../components/ui/OdometerNumber";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { PastoralVaultHeaderIllustration } from "../../shared/ui/EditorialIllustrations";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { useAuth } from "../auth/AuthContext";
import { CompartirConsejeriaModal } from "./CompartirConsejeriaModal";
import { CompromisoConfidencialidadModal } from "./CompromisoConfidencialidadModal";
import {
  contarFiltrosConsejeriaActivos,
  FILTROS_CONSEJERIA_VACIOS,
  FiltrosConsejeriaPanel,
  FiltrosConsejeriaState,
  notaCumpleFiltrosConsejeria
} from "./FiltrosConsejeriaPanel";
import { GestionarSeguimientoModal } from "./GestionarSeguimientoModal";
import { NotaConfidencialCard } from "./NotaConfidencialCard";
import { NuevaNotaConfidencialModal } from "./NuevaNotaConfidencialModal";
import { ProcesoPastoralModal } from "./ProcesoPastoralModal";

type TabConsejeria =
  | "inicio"
  | "solicitudes"
  | "seguimiento"
  | "procesos"
  | "compartidas"
  | "activas"
  | "archivo";
type FiltroOrigenNotas = "TODAS" | "MIS_NOTAS" | "COMPARTIDAS_CONMIGO";

const ETIQUETA_TIPO_SOLICITUD: Record<TipoSolicitudAcompanamientoDto, string> = {
  ORACION: "Oración",
  CHARLA_PERSONAL: "Charla personal",
  CONSEJERIA: "Consejería",
  VISITA: "Visita",
  OTRO: "Otro"
};

const ETIQUETA_PREFERENCIA_CONTACTO: Record<
  PreferenciaContactoAcompanamientoDto,
  string
> = {
  WHATSAPP: "WhatsApp",
  LLAMADA: "Llamada",
  PRESENCIAL: "Presencial"
};

const ETIQUETA_ESTADO_SOLICITUD: Record<
  EstadoSolicitudAcompanamientoDto,
  string
> = {
  PENDIENTE: "Pendiente",
  EN_CONTACTO: "En contacto",
  ATENDIDA: "Atendida",
  ARCHIVADA: "Archivada"
};

function formatearFechaCorta(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

export function ConsejeriaView() {
  const { usuario } = useAuth();
  const puedeCrear = Boolean(usuario?.esAncianoOPastor);
  const puedeVerSolicitudesPortal = Boolean(
    usuario &&
      (usuario.rol === RolSistema.ADMIN_PASTOR ||
        usuario.esAncianoOPastor === true ||
        usuario.esSuperAdmin === true)
  );

  // Todo vive SOLO en memoria React; nunca se persiste en localStorage/sessionStorage/SW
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

  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [celulas, setCelulas] = useState<CelulaResumenDto[]>([]);
  const [procesos, setProcesos] = useState<ProcesoPastoralResumenDto[]>([]);
  const [suscriptasIds, setSuscriptasIds] = useState<Set<string>>(new Set());
  const [solicitudesPortal, setSolicitudesPortal] = useState<
    SolicitudAcompanamientoPastoralDto[]
  >([]);
  const [filtroEstadoSolicitud, setFiltroEstadoSolicitud] = useState<
    "TODAS" | EstadoSolicitudAcompanamientoDto
  >("PENDIENTE");
  const [mensajesReveladosIds, setMensajesReveladosIds] = useState<Set<string>>(
    new Set()
  );
  const [actualizandoSolicitudId, setActualizandoSolicitudId] = useState<
    string | null
  >(null);
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);

  const [pageActivas, setPageActivas] = useState(1);
  const [pageSizeActivas, setPageSizeActivas] = useState(10);
  const [pageArchivo, setPageArchivo] = useState(1);
  const [pageSizeArchivo, setPageSizeArchivo] = useState(10);
  const [modalSeguimientoAbierto, setModalSeguimientoAbierto] = useState(false);
  const [procesoModalState, setProcesoModalState] = useState<{
    abierto: boolean;
    modo: "crear" | "editar" | "concluir" | "compartir";
    proceso?: ProcesoPastoralResumenDto | null;
  }>({ abierto: false, modo: "crear", proceso: null });

  const [tabActiva, setTabActiva] = useState<TabConsejeria>("inicio");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (
      t === "inicio" ||
      t === "solicitudes" ||
      t === "seguimiento" ||
      t === "procesos" ||
      t === "compartidas" ||
      t === "activas" ||
      t === "archivo"
    ) {
      setTabActiva(t);
    }
  }, []);
  const [busquedaSeguimiento, setBusquedaSeguimiento] = useState("");
  const [busquedaProcesos, setBusquedaProcesos] = useState("");
  const [filtroEstadoProceso, setFiltroEstadoProceso] = useState<
    "TODOS" | "EN_CURSO" | "CONCLUIDO"
  >("TODOS");
  const [notaInicialPersonaId, setNotaInicialPersonaId] = useState<
    string | undefined
  >(undefined);
  const [notaInicialProcesoId, setNotaInicialProcesoId] = useState<
    string | undefined
  >(undefined);
  const [origenActivas, setOrigenActivas] = useState<FiltroOrigenNotas>("TODAS");
  const [busqueda, setBusqueda] = useState("");
  const [filtros, setFiltros] = useState<FiltrosConsejeriaState>(
    FILTROS_CONSEJERIA_VACIOS
  );
  const [filtrosAbiertosDesktop, setFiltrosAbiertosDesktop] = useState(false);
  const [filtrosAbiertosMobile, setFiltrosAbiertosMobile] = useState(false);

  const [seleccionadasIds, setSeleccionadasIds] = useState<string[]>([]);
  const [notasParaCompartir, setNotasParaCompartir] = useState<
    NotaConfidencialVisibleDto[] | null
  >(null);
  const [compromisoPendiente, setCompromisoPendiente] = useState<{
    reglaComparticionId?: string | null;
    accesoId?: string | null;
    etiqueta?: string;
  } | null>(null);

  const [cargando, setCargando] = useState(true);
  const [procesandoLote, setProcesandoLote] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [modalNuevaAbierto, setModalNuevaAbierto] = useState(false);
  const [menuAccionesMobileAbierto, setMenuAccionesMobileAbierto] =
    useState(false);
  const [infoCifradoAbierta, setInfoCifradoAbierta] = useState(false);
  const [infoCifradoMobileAbierta, setInfoCifradoMobileAbierta] =
    useState(false);

  const cargarBoveda = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [
        resNotas,
        resPersonas,
        resMinisterios,
        resUsuarios,
        resCelulas,
        resProcesos,
        resSuscripciones,
        resSolicitudes
      ] = await Promise.all([
        samiWebApi.listarMisNotasConfidenciales(),
        samiWebApi.listarPersonas(),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarUsuariosActivos(),
        samiWebApi.listarCelulas().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarProcesosPastorales().catch(() => []),
        samiWebApi.listarMisSuscripcionesSeguimiento().catch(() => ({ personaIds: [] })),
        puedeVerSolicitudesPortal
          ? samiWebApi.listarSolicitudesAcompanamientoPastoral().catch(() => [])
          : Promise.resolve([])
      ]);
      setMisNotas(resNotas.misNotas);
      setCompartidasConmigo(resNotas.compartidasConmigo);
      setArchivadas(resNotas.archivadas ?? []);
      setReglasOtorgadas(resNotas.reglasOtorgadas ?? []);
      setReglasRecibidas(resNotas.reglasRecibidas ?? []);
      setPersonas(resPersonas.items);
      setMinisterios(resMinisterios.items);
      setCelulas(resCelulas.items);
      setProcesos(resProcesos);
      setSuscriptasIds(new Set(resSuscripciones.personaIds ?? []));
      setSolicitudesPortal(Array.isArray(resSolicitudes) ? resSolicitudes : []);
      setUsuariosActivos(resUsuarios);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar las notas confidenciales en este momento."
      );
    } finally {
      setCargando(false);
    }
  }, [puedeVerSolicitudesPortal]);

  useEffect(() => {
    void cargarBoveda();

    // Limpiar notas descifradas de la memoria al desmontar la vista (RN-06)
    return () => {
      setMisNotas([]);
      setCompartidasConmigo([]);
      setArchivadas([]);
      setReglasOtorgadas([]);
      setReglasRecibidas([]);
      setProcesos([]);
      setSolicitudesPortal([]);
      setMensajesReveladosIds(new Set());
    };
  }, [cargarBoveda]);

  const personasMapa = useMemo(
    () => new Map(personas.map((p) => [p.id, p])),
    [personas]
  );

  const filtrosCount = contarFiltrosConsejeriaActivos(filtros);

  const notasActivasFiltradas = useMemo(() => {
    let base: NotaConfidencialVisibleDto[] = [];
    if (origenActivas === "TODAS") {
      base = [...misNotas, ...compartidasConmigo];
    } else if (origenActivas === "MIS_NOTAS") {
      base = misNotas;
    } else {
      base = compartidasConmigo;
    }

    return base
      .filter((n) =>
        notaCumpleFiltrosConsejeria(n, filtros, busqueda, personasMapa, procesos)
      )
      .sort(
        (a, b) =>
          new Date(b.fechaCreacion).getTime() -
          new Date(a.fechaCreacion).getTime()
      );
  }, [misNotas, compartidasConmigo, origenActivas, filtros, busqueda, personasMapa, procesos]);

  const notasArchivadasFiltradas = useMemo(() => {
    return archivadas
      .filter((n) =>
        notaCumpleFiltrosConsejeria(n, filtros, busqueda, personasMapa, procesos)
      )
      .sort(
        (a, b) =>
          new Date(b.fechaCreacion).getTime() -
          new Date(a.fechaCreacion).getTime()
      );
  }, [archivadas, filtros, busqueda, personasMapa, procesos]);

  const notasActivasPaginadas = useMemo(() => {
    const start = (pageActivas - 1) * pageSizeActivas;
    return notasActivasFiltradas.slice(start, start + pageSizeActivas);
  }, [notasActivasFiltradas, pageActivas, pageSizeActivas]);

  const notasArchivadasPaginadas = useMemo(() => {
    const start = (pageArchivo - 1) * pageSizeArchivo;
    return notasArchivadasFiltradas.slice(start, start + pageSizeArchivo);
  }, [notasArchivadasFiltradas, pageArchivo, pageSizeArchivo]);

  useEffect(() => {
    setPageActivas(1);
    setPageArchivo(1);
  }, [filtros, busqueda, origenActivas]);

  const notasPropiasActivasFiltradas = useMemo(
    () => notasActivasFiltradas.filter((n) => n.esAutor),
    [notasActivasFiltradas]
  );

  // Notas objetivo para acciones por lote: las seleccionadas manualmente o todas las filtradas propias
  const notasObjetivoLote = useMemo(() => {
    if (seleccionadasIds.length > 0) {
      const setSel = new Set(seleccionadasIds);
      return misNotas.filter((n) => setSel.has(n.notaId));
    }
    if (filtrosCount > 0 || busqueda.trim().length > 0) {
      return notasPropiasActivasFiltradas;
    }
    return [];
  }, [
    seleccionadasIds,
    misNotas,
    filtrosCount,
    busqueda,
    notasPropiasActivasFiltradas
  ]);

  const ministerioFiltroNombre = useMemo(() => {
    if (!filtros.ministerioId) return undefined;
    return ministerios.find((m) => m.id === filtros.ministerioId)?.nombre;
  }, [filtros.ministerioId, ministerios]);

  const reglasOtorgadasActivas = useMemo(
    () => reglasOtorgadas.filter((r) => r.activa),
    [reglasOtorgadas]
  );
  const reglasOtorgadasRevocadas = useMemo(
    () => reglasOtorgadas.filter((r) => !r.activa),
    [reglasOtorgadas]
  );

  function toggleSeleccionNota(notaId: string) {
    setSeleccionadasIds((prev) =>
      prev.includes(notaId)
        ? prev.filter((id) => id !== notaId)
        : [...prev, notaId]
    );
  }

  async function manejarArchivarLote(
    ids: string[],
    archivar: boolean
  ) {
    if (ids.length === 0) return;
    setProcesandoLote(true);
    setError(null);
    try {
      const res = await samiWebApi.archivarNotasConfidencialesLote(
        ids,
        archivar
      );
      setSeleccionadasIds([]);
      setConfirmacion(res.mensaje);
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos procesar el archivo de notas en este momento."
      );
    } finally {
      setProcesandoLote(false);
    }
  }

  async function manejarRevocarRegla(regla: ReglaComparticionResumenDto) {
    setProcesandoLote(true);
    setError(null);
    try {
      const res = await samiWebApi.revocarReglaComparticion(
        regla.id,
        "Revocación directa desde Compartidas y Accesos."
      );
      setConfirmacion(res.mensaje);
      await cargarBoveda();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar esta regla de compartición."
      );
    } finally {
      setProcesandoLote(false);
    }
  }

  const procesosEnCurso = useMemo(
    () => procesos.filter((p) => p.estado === "EN_CURSO"),
    [procesos]
  );

  const personasSeguimiento = useMemo(() => {
    const q = busquedaSeguimiento.trim().toLowerCase();
    return personas
      .filter((p) => suscriptasIds.has(p.id))
      .filter((p) =>
        q.length === 0 ? true : p.nombreCompleto.toLowerCase().includes(q)
      );
  }, [personas, suscriptasIds, busquedaSeguimiento]);

  const procesosFiltrados = useMemo(() => {
    const q = busquedaProcesos.trim().toLowerCase();
    return procesos.filter((p) => {
      if (filtroEstadoProceso !== "TODOS" && p.estado !== filtroEstadoProceso) {
        return false;
      }
      if (!q) return true;
      const enTitulo = p.titulo.toLowerCase().includes(q);
      const enPart = p.participantes.some((x) =>
        x.nombreCompleto.toLowerCase().includes(q)
      );
      return enTitulo || enPart;
    });
  }, [procesos, filtroEstadoProceso, busquedaProcesos]);

  const todasNotasActivas = useMemo(
    () => [...misNotas, ...compartidasConmigo],
    [misNotas, compartidasConmigo]
  );

  const solicitudesPendientesCount = useMemo(
    () => solicitudesPortal.filter((s) => s.estado === "PENDIENTE").length,
    [solicitudesPortal]
  );

  const solicitudesFiltradas = useMemo(() => {
    if (filtroEstadoSolicitud === "TODAS") return solicitudesPortal;
    return solicitudesPortal.filter((s) => s.estado === filtroEstadoSolicitud);
  }, [solicitudesPortal, filtroEstadoSolicitud]);

  async function manejarActualizarEstadoSolicitud(
    id: string,
    estado: EstadoSolicitudAcompanamientoDto
  ) {
    setActualizandoSolicitudId(id);
    setError(null);
    try {
      const res = await samiWebApi.actualizarEstadoSolicitudAcompanamiento(
        id,
        estado
      );
      setSolicitudesPortal((prev) =>
        prev.map((s) =>
          s.id === id
            ? { ...s, estado: res.estado, atendidaEn: res.atendidaEn }
            : s
        )
      );
      setConfirmacion(`Solicitud marcada como ${ETIQUETA_ESTADO_SOLICITUD[estado]}.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado de la solicitud."
      );
    } finally {
      setActualizandoSolicitudId(null);
    }
  }

  function toggleMensajeSolicitud(id: string) {
    setMensajesReveladosIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const tabs = [
    {
      id: "inicio" as const,
      label: "Inicio",
      icon: <Home className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    ...(puedeVerSolicitudesPortal
      ? [
          {
            id: "solicitudes" as const,
            label: "Solicitudes del Portal",
            badgeCount: solicitudesPendientesCount,
            icon: <Inbox className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          }
        ]
      : []),
    {
      id: "seguimiento" as const,
      label: "Seguimiento",
      badgeCount: suscriptasIds.size,
      icon: <UserCheck className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "procesos" as const,
      label: "Procesos",
      badgeCount: procesos.length,
      icon: <FolderKanban className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "compartidas" as const,
      label: "Compartidas y Accesos",
      badgeCount: reglasOtorgadasActivas.length + reglasRecibidas.length,
      icon: <KeyRound className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "activas" as const,
      label: "Notas Activas",
      badgeCount: misNotas.length + compartidasConmigo.length,
      icon: <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "archivo" as const,
      label: "Archivo",
      badgeCount: archivadas.length,
      icon: <Archive className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    }
  ];

  const totalTabActual =
    tabActiva === "archivo"
      ? notasArchivadasFiltradas.length
      : notasActivasFiltradas.length;

  const renderFiltrosNotas = (modo: "activas" | "archivo") => (
    <div className="mb-3 space-y-3">
      {/* Mobile (< md): 1 fila búsqueda + Filtros + chips horizontales */}
      <div className="md:hidden">
        <CompactFilterBar
          searchValue={busqueda}
          onSearchChange={setBusqueda}
          searchPlaceholder="Buscar persona, título..."
          searchAriaLabel="Buscar en notas de consejería"
          filterCount={filtrosCount}
          onOpenFilters={() => setFiltrosAbiertosMobile(true)}
          chips={
            modo === "activas"
              ? [
                  {
                    id: "todas",
                    label: `Todas (${misNotas.length + compartidasConmigo.length})`,
                    active: origenActivas === "TODAS",
                    onClick: () => setOrigenActivas("TODAS")
                  },
                  {
                    id: "mias",
                    label: `Mis notas (${misNotas.length})`,
                    active: origenActivas === "MIS_NOTAS",
                    onClick: () => setOrigenActivas("MIS_NOTAS")
                  },
                  {
                    id: "compartidas",
                    label: `Compartidas conmigo (${compartidasConmigo.length})`,
                    active: origenActivas === "COMPARTIDAS_CONMIGO",
                    onClick: () => setOrigenActivas("COMPARTIDAS_CONMIGO")
                  }
                ]
              : undefined
          }
        />
      </div>

      <section className="hidden space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por persona, título o contenido..."
              aria-label="Buscar en notas de consejería"
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltrosAbiertosDesktop((prev) => !prev)}
              className={`hidden min-h-[46px] items-center gap-2 rounded-xl border px-4 text-base font-semibold transition md:inline-flex ${
                filtrosCount > 0 || filtrosAbiertosDesktop
                  ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                  : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              }`}
            >
              <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
              <span>Filtros{filtrosCount > 0 ? ` (${filtrosCount})` : ""}</span>
            </button>

            {filtrosCount > 0 || busqueda ? (
              <button
                type="button"
                onClick={() => {
                  setFiltros(FILTROS_CONSEJERIA_VACIOS);
                  setBusqueda("");
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>
        </div>

        {modo === "activas" ? (
          <div className="flex flex-wrap items-center gap-2">
            {[
              {
                id: "TODAS" as const,
                label: `Todas (${misNotas.length + compartidasConmigo.length})`
              },
              {
                id: "MIS_NOTAS" as const,
                label: `Mis notas (${misNotas.length})`
              },
              {
                id: "COMPARTIDAS_CONMIGO" as const,
                label: `Compartidas conmigo (${compartidasConmigo.length})`
              }
            ].map((op) => {
              const activo = origenActivas === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setOrigenActivas(op.id)}
                  className={`min-h-[40px] rounded-full border px-3.5 text-sm font-semibold transition ${
                    activo
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {op.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      <FiltrosConsejeriaPanel
        abiertoDesktop={filtrosAbiertosDesktop}
        abiertoMobile={false}
        filtros={filtros}
        personas={personas}
        ministerios={ministerios}
        celulas={celulas}
        suscriptasIds={suscriptasIds}
        totalResultados={totalTabActual}
        onChange={setFiltros}
        onLimpiar={() => setFiltros(FILTROS_CONSEJERIA_VACIOS)}
        onCerrarMobile={() => setFiltrosAbiertosMobile(false)}
      />
    </div>
  );

  return (
    <div className="min-w-0">
      <SwipeableTabPager
        ariaLabel="Subsecciones de Consejería Confidencial"
        activeTabId={tabActiva}
        onTabChange={(next) => {
          setTabActiva(next as TabConsejeria);
          setSeleccionadasIds([]);
        }}
        headerSlot={
          <div className="space-y-2.5 pb-1 md:space-y-4 md:pb-0">
            <div className="hidden md:block">
              <PastoralVaultHeaderIllustration />
            </div>
            <header className="flex scroll-mt-20 flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 sm:flex-wrap sm:justify-start sm:gap-2.5">
                  <div className="relative flex items-center gap-2.5">
                    <h1 className="hidden text-[22px] font-semibold tracking-tight text-[#1C1B18] sm:block dark:text-[#F3F2EE]">
                      Consejería Confidencial
                    </h1>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          typeof window !== "undefined" &&
                          window.matchMedia("(max-width: 767px)").matches
                        ) {
                          setInfoCifradoMobileAbierta(true);
                        } else {
                          setInfoCifradoAbierta((v) => !v);
                        }
                      }}
                      aria-expanded={infoCifradoAbierta || infoCifradoMobileAbierta}
                      aria-label="Ver detalles de cifrado y privacidad RN-06"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 py-0.5 text-xs font-medium text-[#6E6B63] transition-colors hover:border-[#005A70]/40 hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
                    >
                      <Lock className="h-3 w-3 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
                      <span>Cifrado RN-06</span>
                    </button>

                    {infoCifradoAbierta ? (
                      <div
                        role="dialog"
                        aria-label="Información de cifrado RN-06"
                        className="absolute left-0 top-full z-40 mt-2 hidden w-80 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-lg md:block dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                      >
                        <div className="flex items-start gap-2.5">
                          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" />
                          <div className="space-y-1 text-xs leading-relaxed text-[#4F4D47] dark:text-[#C5C2BA]">
                            <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              Bóveda Cifrada (RN-06)
                            </p>
                            <p>
                              Todas las notas y procesos se protegen con cifrado{" "}
                              <strong>AES-256-GCM</strong> en reposo.
                            </p>
                            <p>
                              Aislamiento estricto: nunca se almacenan en caché
                              local, modo offline, auditoría general ni otros
                              módulos del ecosistema.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInfoCifradoAbierta(false)}
                          className="mt-3 w-full rounded-lg border border-[#E6E3DC] py-1.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                        >
                          Entendido
                        </button>
                      </div>
                    ) : null}
                  </div>

                  {puedeCrear ? (
                    <div className="flex items-center gap-1.5 md:hidden">
                      <button
                        type="button"
                        onClick={() => {
                          setNotaInicialPersonaId(undefined);
                          setNotaInicialProcesoId(undefined);
                          setModalNuevaAbierto(true);
                        }}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-[13.5px] font-semibold text-white"
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                        <span>Nueva nota</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMenuAccionesMobileAbierto(true)}
                        aria-label="Más acciones de Consejería"
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      >
                        <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
                <p className="mt-0.5 hidden text-[15px] text-[#6E6B63] sm:block dark:text-[#9E9B93]">
                  Bóveda cifrada con secreto pastoral, procesos y compartición
                  granular revocable.
                </p>
              </div>

              {puedeCrear ? (
                <div className="hidden flex-wrap items-center gap-2 md:flex">
                  <button
                    type="button"
                    onClick={() => setModalSeguimientoAbierto(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <UserCheck aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Seguimiento ({suscriptasIds.size})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setProcesoModalState({ abierto: true, modo: "crear", proceso: null })
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#005A70] bg-white px-3.5 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/60 dark:border-[#67C6D4] dark:bg-transparent dark:text-[#67C6D4]"
                  >
                    <FolderKanban aria-hidden="true" className="h-4 w-4" />
                    <span>Nuevo proceso</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotaInicialPersonaId(undefined);
                      setNotaInicialProcesoId(undefined);
                      setModalNuevaAbierto(true);
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    <span>Nueva nota</span>
                  </button>
                </div>
              ) : null}
            </header>

            {confirmacion ? (
              <div
                role="status"
                className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-3.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF] md:p-4 md:text-base"
              >
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span>{confirmacion}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmacion(null)}
                  aria-label="Cerrar aviso"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {error ? (
              <div
                role="alert"
                className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4] md:p-4 md:text-base"
              >
                {error}
              </div>
            ) : null}
          </div>
        }
        tabs={tabs.map((tab) => ({
          ...tab,
          render: () =>
            cargando ? (
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
                Descifrando tus notas autorizadas...
              </div>
            ) : tab.id === "inicio" ? (
        <div className="space-y-5">
          {/* KPIs compactos */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setTabActiva("procesos")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Procesos en curso
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                <OdometerNumber value={procesosEnCurso.length} />
              </p>
              <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {procesos.length} en total
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTabActiva("seguimiento")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Personas en seguimiento
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                <OdometerNumber value={suscriptasIds.size} />
              </p>
              <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Acompañamiento prioritario
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTabActiva("activas")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Notas activas
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                <OdometerNumber value={misNotas.length + compartidasConmigo.length} />
              </p>
              <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {misNotas.length} propias · {compartidasConmigo.length} compartidas
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTabActiva("compartidas")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Accesos activos compartidos
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                <OdometerNumber value={reglasOtorgadasActivas.length} />
              </p>
              <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                {reglasRecibidas.length} recibidos
              </p>
            </button>
          </div>

          <div className="grid min-w-0 gap-5 lg:grid-cols-3">
            {/* Procesos en curso recientes */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac sm:p-5 lg:col-span-2 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 truncate text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Procesos en curso recientes
                </h2>
                <button
                  type="button"
                  onClick={() => setTabActiva("procesos")}
                  className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  <span>Ver todos</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {procesosEnCurso.length === 0 ? (
                <p className="py-4 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  No hay procesos pastorales en curso en este momento.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {procesosEnCurso.slice(0, 5).map((proc) => (
                    <Link
                      key={proc.id}
                      href={`/consejeria/procesos/${proc.id}`}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 px-4 py-3 text-left transition hover:border-[#005A70]/40 hover:bg-[#E6F2F4]/40 dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:hover:bg-[#005A70]/20"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {proc.titulo}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {proc.participantes.map((x) => x.nombreCompleto).join(", ")} ·{" "}
                          {proc.totalNotas} nota(s)
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </section>

            {/* Accesos rápidos */}
            <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <h2 className="mb-3 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Accesos rápidos
              </h2>
              {puedeCrear ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNotaInicialPersonaId(undefined);
                      setNotaInicialProcesoId(undefined);
                      setModalNuevaAbierto(true);
                    }}
                    className="flex min-h-[46px] w-full min-w-0 items-center justify-between gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Nueva nota</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setProcesoModalState({
                        abierto: true,
                        modo: "crear",
                        proceso: null
                      })
                    }
                    className="flex min-h-[46px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#005A70] bg-white px-4 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/50 dark:border-[#67C6D4] dark:bg-transparent dark:text-[#67C6D4]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FolderKanban className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">Nuevo proceso</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setModalSeguimientoAbierto(true)}
                    className="flex min-h-[46px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <UserCheck className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                      <span className="truncate">Gestionar seguimiento</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  Podés consultar las notas y procesos compartidos contigo desde
                  las pestañas superiores.
                </p>
              )}
            </section>
          </div>
        </div>
      ) : tab.id === "solicitudes" ? (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Solicitudes de acompañamiento pastoral
                </h2>
                <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Pedidos enviados desde el Portal de Miembros. Protegidos bajo cifrado RN-06 (AES-256-GCM, sin caché local).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "PENDIENTE", label: "Pendientes" },
                    { id: "EN_CONTACTO", label: "En contacto" },
                    { id: "ATENDIDA", label: "Atendidas" },
                    { id: "ARCHIVADA", label: "Archivadas" },
                    { id: "TODAS", label: "Todas" }
                  ] as const
                ).map((op) => {
                  const count =
                    op.id === "TODAS"
                      ? solicitudesPortal.length
                      : solicitudesPortal.filter((s) => s.estado === op.id)
                          .length;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => setFiltroEstadoSolicitud(op.id)}
                      className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold transition ${
                        filtroEstadoSolicitud === op.id
                          ? "border-[#005A70] bg-[#005A70] text-white"
                          : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      }`}
                    >
                      {op.label} ({count})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {solicitudesFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                No hay solicitudes en este estado
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Cuando alguien solicite acompañamiento desde el Portal, aparecerá aquí de forma confidencial.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {solicitudesFiltradas.map((sol) => {
                const revelado = mensajesReveladosIds.has(sol.id);
                const waUrl = formatWhatsAppUrl(sol.solicitanteTelefono);
                const ocupado = actualizandoSolicitudId === sol.id;
                return (
                  <article
                    key={sol.id}
                    className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {sol.solicitanteNombre}
                          </h3>
                          <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                            {ETIQUETA_TIPO_SOLICITUD[sol.tipo]}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              sol.estado === "PENDIENTE"
                                ? "bg-[#FEF3E6] text-[#92400E] dark:bg-[#2B2214] dark:text-[#FCD39D]"
                                : sol.estado === "EN_CONTACTO"
                                  ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                                  : sol.estado === "ATENDIDA"
                                    ? "bg-[#E6F4EC] text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                                    : "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                            }`}
                          >
                            {ETIQUETA_ESTADO_SOLICITUD[sol.estado]}
                          </span>
                        </div>
                        <p className="text-xs text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                          {formatearFechaCorta(sol.createdAt)} · Preferencia:{" "}
                          {ETIQUETA_PREFERENCIA_CONTACTO[sol.preferenciaContacto]}
                          {sol.disponibilidadHoraria
                            ? ` · ${sol.disponibilidadHoraria}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#BBE0C9] bg-[#E6F4EC] px-3 text-xs font-semibold text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        ) : null}
                        {sol.solicitanteTelefono ? (
                          <a
                            href={`tel:${sol.solicitanteTelefono.replace(/\s+/g, "")}`}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>Llamar</span>
                          </a>
                        ) : null}
                      </div>
                    </div>

                    {sol.mensaje ? (
                      <div className="space-y-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3 dark:border-[#2B2E2C] dark:bg-[#242725]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]">
                            <Lock className="h-3 w-3" />
                            <span>Mensaje confidencial</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleMensajeSolicitud(sol.id)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#005A70] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                          >
                            {revelado ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Ocultar</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Ver mensaje</span>
                              </>
                            )}
                          </button>
                        </div>
                        <p
                          className={`whitespace-pre-line text-sm text-[#1C1B18] transition dark:text-[#F3F2EE] ${
                            revelado ? "" : "select-none blur-sm"
                          }`}
                          aria-hidden={!revelado}
                        >
                          {sol.mensaje}
                        </p>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {sol.estado !== "EN_CONTACTO" ? (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() =>
                            void manejarActualizarEstadoSolicitud(
                              sol.id,
                              "EN_CONTACTO"
                            )
                          }
                          className="min-h-[38px] rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3 text-xs font-semibold text-[#005A70] disabled:opacity-50 dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                        >
                          Marcar en contacto
                        </button>
                      ) : null}
                      {sol.estado !== "ATENDIDA" ? (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() =>
                            void manejarActualizarEstadoSolicitud(
                              sol.id,
                              "ATENDIDA"
                            )
                          }
                          className="min-h-[38px] rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white disabled:opacity-50"
                        >
                          Marcar atendida
                        </button>
                      ) : null}
                      {sol.estado !== "ARCHIVADA" ? (
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() =>
                            void manejarActualizarEstadoSolicitud(
                              sol.id,
                              "ARCHIVADA"
                            )
                          }
                          className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#6E6B63] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C5C2BA]"
                        >
                          Archivar
                        </button>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : tab.id === "seguimiento" ? (
        <section className="space-y-4 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Personas en tu seguimiento ({suscriptasIds.size})
              </h2>
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Lista prioritaria para registrar acompañamientos rápidamente.
              </p>
            </div>
            {puedeCrear ? (
              <button
                type="button"
                onClick={() => setModalSeguimientoAbierto(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Gestionar seguimiento</span>
              </button>
            ) : null}
          </div>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="search"
              value={busquedaSeguimiento}
              onChange={(e) => setBusquedaSeguimiento(e.target.value)}
              placeholder="Buscar en tus personas en seguimiento..."
              className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {personasSeguimiento.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              {suscriptasIds.size === 0
                ? "Todavía no tenés personas suscriptas al seguimiento. Usá «Gestionar seguimiento» para agregarlas."
                : "No hay personas en seguimiento que coincidan con la búsqueda."}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {personasSeguimiento.map((p) => {
                const notasPersonaCount = todasNotasActivas.filter(
                  (n) => n.personaId === p.id
                ).length;
                return (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <div>
                      <Link
                        href={`/personas/${p.id}`}
                        className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                      >
                        {p.nombreCompleto}
                      </Link>
                      <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {notasPersonaCount} nota(s) activa(s)
                        {p.ministerios && p.ministerios.length > 0
                          ? ` · ${p.ministerios.map((m) => m.ministerioNombre).join(", ")}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {puedeCrear ? (
                        <button
                          type="button"
                          onClick={() => {
                            setNotaInicialPersonaId(p.id);
                            setNotaInicialProcesoId(undefined);
                            setModalNuevaAbierto(true);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Nueva nota</span>
                        </button>
                      ) : null}
                      {notasPersonaCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            setFiltros({
                              ...FILTROS_CONSEJERIA_VACIOS,
                              personaId: p.id
                            });
                            setTabActiva("activas");
                          }}
                          className="inline-flex min-h-[36px] items-center rounded-lg border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                        >
                          Ver notas
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : tab.id === "procesos" ? (
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="search"
                  value={busquedaProcesos}
                  onChange={(e) => setBusquedaProcesos(e.target.value)}
                  placeholder="Buscar proceso por título o participante..."
                  className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "TODOS", label: `Todos (${procesos.length})` },
                    { id: "EN_CURSO", label: `En curso (${procesosEnCurso.length})` },
                    {
                      id: "CONCLUIDO",
                      label: `Concluidos (${procesos.length - procesosEnCurso.length})`
                    }
                  ] as const
                ).map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => setFiltroEstadoProceso(op.id)}
                    className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold transition ${
                      filtroEstadoProceso === op.id
                        ? "border-[#005A70] bg-[#005A70] text-white"
                        : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {procesosFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                No hay procesos pastorales para mostrar
              </p>
              <p className="mt-1.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Creá un proceso para agrupar notas de un acompañamiento individual,
                matrimonial o familiar.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {procesosFiltrados.map((proc) => (
                <div
                  key={proc.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac transition hover:border-[#005A70]/40 sm:flex-row sm:items-center sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <Link
                    href={`/consejeria/procesos/${proc.id}`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {proc.titulo}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          proc.estado === "CONCLUIDO"
                            ? "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                            : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                        }`}
                      >
                        {proc.estado === "CONCLUIDO" ? "Concluido" : "En curso"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      {proc.participantes.map((x) => x.nombreCompleto).join(", ")} ·{" "}
                      {proc.totalNotas} nota(s)
                      {proc.fechaInicio
                        ? ` · Inicio: ${formatearFechaCorta(proc.fechaInicio)}`
                        : ""}
                    </p>
                  </Link>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/consejeria/procesos/${proc.id}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657]"
                    >
                      <span>Abrir proceso</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : tab.id === "activas" ? (
        <div className="space-y-3">
          {renderFiltrosNotas("activas")}
          {notasObjetivoLote.length > 0 ? (
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#005A70]/40 bg-[#E6F2F4]/80 p-3.5 sm:flex-row sm:items-center dark:border-[#67C6D4]/40 dark:bg-[#0F2A30] md:p-4">
              <p className="text-sm font-semibold text-[#005A70] dark:text-[#7DD3DF] md:text-base">
                {seleccionadasIds.length > 0
                  ? `${notasObjetivoLote.length} nota(s) propia(s) seleccionada(s)`
                  : `${notasObjetivoLote.length} nota(s) propia(s) coinciden con tus filtros`}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {seleccionadasIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSeleccionadasIds([])}
                    className="min-h-[44px] rounded-xl bg-white px-3.5 text-sm font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    Quitar selección
                  </button>
                ) : null}

                <button
                  type="button"
                  disabled={procesandoLote}
                  onClick={() => setNotasParaCompartir(notasObjetivoLote)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
                >
                  <Share2 aria-hidden="true" className="h-4 w-4" />
                  <span>
                    Compartir{" "}
                    {seleccionadasIds.length > 0 ? "seleccionadas" : "filtradas"} (
                    {notasObjetivoLote.length})
                  </span>
                </button>

                <button
                  type="button"
                  disabled={procesandoLote}
                  onClick={() =>
                    void manejarArchivarLote(
                      notasObjetivoLote.map((n) => n.notaId),
                      true
                    )
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                >
                  <Archive aria-hidden="true" className="h-4 w-4" />
                  <span>
                    Archivar{" "}
                    {seleccionadasIds.length > 0 ? "seleccionadas" : "filtradas"} (
                    {notasObjetivoLote.length})
                  </span>
                </button>
              </div>
            </div>
          ) : null}
          {notasActivasFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                No hay notas activas para mostrar con estos criterios
              </p>
              <p className="mt-1.5 text-base text-[#6E6B63] dark:text-[#9E9B93]">
                {puedeCrear
                  ? "Usá «Nueva nota» para registrar un acompañamiento o ajustá los filtros."
                  : "Cuando un consejero comparta notas contigo, aparecerán aquí en modo solo lectura."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {notasActivasPaginadas.map((nota) => (
                <NotaConfidencialCard
                  key={nota.notaId}
                  nota={nota}
                  usuariosActivos={usuariosActivos}
                  procesos={procesos}
                  mostrarNombrePersona
                  compacta
                  seleccionable={nota.esAutor}
                  seleccionada={seleccionadasIds.includes(nota.notaId)}
                  onToggleSeleccion={toggleSeleccionNota}
                  onSolicitarCompartirIndividual={(n) =>
                    setNotasParaCompartir([n])
                  }
                  onSolicitarAceptarConfidencialidad={(n) =>
                    setCompromisoPendiente({
                      reglaComparticionId: n.reglaComparticionId,
                      accesoId: n.accesoIdDestinatario,
                      etiqueta: n.autorNombre
                        ? `Compartida por ${n.autorNombre}`
                        : undefined
                    })
                  }
                  onActualizada={(msg) => {
                    setConfirmacion(msg);
                    void cargarBoveda();
                  }}
                />
              ))}
              <PaginationBar
                page={pageActivas}
                pageSize={pageSizeActivas}
                totalItems={notasActivasFiltradas.length}
                pageSizeOptions={[10, 20]}
                itemLabel="notas"
                onPageChange={setPageActivas}
                onPageSizeChange={(size) => {
                  setPageSizeActivas(size);
                  setPageActivas(1);
                }}
              />
            </div>
          )}
        </div>
      ) : tab.id === "compartidas" ? (
        <div className="space-y-5">
          {/* Bloque 1: Reglas otorgadas por el usuario */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Accesos que compartiste ({reglasOtorgadasActivas.length}{" "}
                activos)
              </h2>
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Gestioná y revocá en un clic cualquier regla individual o por
                lote que hayas compartido.
              </p>
            </div>

            {reglasOtorgadasActivas.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                No tenés reglas de compartición activas en este momento.
              </p>
            ) : (
              <ul className="space-y-3">
                {reglasOtorgadasActivas.map((regla) => (
                  <li
                    key={regla.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <div className="space-y-1">
                      <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {regla.etiquetaResumen} → Compartido con{" "}
                        {regla.destinatarioEmail} ·{" "}
                        <span className="tabular-nums">
                          {formatearFechaCorta(regla.fechaCreacion)}
                        </span>
                      </p>
                      <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        Motivo: {regla.motivo}
                        {regla.incluirFuturasNotas
                          ? " · Incluye futuras notas sobre esta persona"
                          : ""}
                      </p>
                      <p className="text-xs font-medium text-[#6E6B63] dark:text-[#9E9B93]">
                        {regla.fechaAceptacionConfidencialidad
                          ? `Confidencialidad aceptada el ${formatearFechaCorta(regla.fechaAceptacionConfidencialidad)}`
                          : "Pendiente de aceptación de confidencialidad por el destinatario"}
                      </p>
                    </div>

                    {(usuario?.id === regla.autorUsuarioId ||
                      usuario?.rol === RolSistema.ADMIN_PASTOR) ? (
                      <button
                        type="button"
                        disabled={procesandoLote}
                        onClick={() => void manejarRevocarRegla(regla)}
                        className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#FDECEC] px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] disabled:opacity-50 dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                        <span>Revocar acceso</span>
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            {reglasOtorgadasRevocadas.length > 0 ? (
              <div className="mt-5 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#78746C]">
                  Historial de reglas revocadas ({reglasOtorgadasRevocadas.length})
                </p>
                <ul className="space-y-2">
                  {reglasOtorgadasRevocadas.slice(0, 10).map((r) => (
                    <li
                      key={r.id}
                      className="rounded-xl border border-[#EFECE6] px-3.5 py-2.5 text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]"
                    >
                      {r.etiquetaResumen} → {r.destinatarioEmail} · Revocada el{" "}
                      {formatearFechaCorta(r.fechaRevocacion)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {/* Bloque 2: Compartidas conmigo */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Compartidas conmigo ({reglasRecibidas.length} accesos ·{" "}
                {compartidasConmigo.length} notas)
              </h2>
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Notas recibidas de otros consejeros en modo solo lectura. No
                pueden ser re-compartidas.
              </p>
            </div>

            {reglasRecibidas.length === 0 && compartidasConmigo.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                No tenés notas compartidas activas de otros consejeros.
              </p>
            ) : (
              <div className="space-y-3">
                {reglasRecibidas.map((regla) => (
                  <div
                    key={regla.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <div className="space-y-1">
                      <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {regla.etiquetaResumen}
                      </p>
                      <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        Compartida por <strong>{regla.autorEmail}</strong> ·{" "}
                        {formatearFechaCorta(regla.fechaCreacion)} · Motivo:{" "}
                        {regla.motivo}
                      </p>
                    </div>

                    {regla.fechaAceptacionConfidencialidad ? (
                      <button
                        type="button"
                        onClick={() => {
                          setOrigenActivas("COMPARTIDAS_CONMIGO");
                          setTabActiva("activas");
                        }}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#E6F2F4] px-4 text-sm font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                      >
                        Ir a leer notas
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setCompromisoPendiente({
                            reglaComparticionId: regla.id,
                            etiqueta: `${regla.etiquetaResumen} · Por ${regla.autorEmail}`
                          })
                        }
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
                      >
                        <Lock aria-hidden="true" className="h-4 w-4" />
                        <span>Aceptar y ver</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Pestaña 3: Archivo */
        <div className="space-y-4">
          {renderFiltrosNotas("archivo")}
          {notasArchivadasFiltradas.length > 1 ? (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={procesandoLote}
                onClick={() =>
                  void manejarArchivarLote(
                    notasArchivadasFiltradas.map((n) => n.notaId),
                    false
                  )
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <ArchiveRestore aria-hidden="true" className="h-4 w-4" />
                <span>
                  Desarchivar visibles ({notasArchivadasFiltradas.length})
                </span>
              </button>
            </div>
          ) : null}

          {notasArchivadasFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Tu archivo de consejería está vacío
              </p>
              <p className="mt-1.5 text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Cuando archives notas finalizadas desde Notas Activas, quedarán
                resguardadas aquí y podrás desarchivarlas cuando lo necesites.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {notasArchivadasPaginadas.map((nota) => (
                <NotaConfidencialCard
                  key={nota.notaId}
                  nota={nota}
                  usuariosActivos={usuariosActivos}
                  procesos={procesos}
                  mostrarNombrePersona
                  compacta
                  onActualizada={(msg) => {
                    setConfirmacion(msg);
                    void cargarBoveda();
                  }}
                />
              ))}
              <PaginationBar
                page={pageArchivo}
                pageSize={pageSizeArchivo}
                totalItems={notasArchivadasFiltradas.length}
                pageSizeOptions={[10, 20]}
                itemLabel="notas"
                onPageChange={setPageArchivo}
                onPageSizeChange={(size) => {
                  setPageSizeArchivo(size);
                  setPageArchivo(1);
                }}
              />
            </div>
          )}
        </div>
      )
        }))}
      />

      <FiltrosConsejeriaPanel
        abiertoDesktop={false}
        abiertoMobile={filtrosAbiertosMobile}
        filtros={filtros}
        personas={personas}
        ministerios={ministerios}
        celulas={celulas}
        suscriptasIds={suscriptasIds}
        totalResultados={totalTabActual}
        onChange={setFiltros}
        onLimpiar={() => setFiltros(FILTROS_CONSEJERIA_VACIOS)}
        onCerrarMobile={() => setFiltrosAbiertosMobile(false)}
      />

      <NuevaNotaConfidencialModal
        abierto={modalNuevaAbierto}
        personas={personas}
        ministerios={ministerios}
        celulas={celulas}
        procesos={procesos}
        suscriptasIds={suscriptasIds}
        initialPersonaId={notaInicialPersonaId}
        initialProcesoId={notaInicialProcesoId}
        onCerrar={() => {
          setModalNuevaAbierto(false);
          setNotaInicialPersonaId(undefined);
          setNotaInicialProcesoId(undefined);
        }}
        onSolicitarNuevoProceso={() =>
          setProcesoModalState({ abierto: true, modo: "crear", proceso: null })
        }
        onCreada={(msg) => {
          setModalNuevaAbierto(false);
          setNotaInicialPersonaId(undefined);
          setNotaInicialProcesoId(undefined);
          setConfirmacion(msg);
          void cargarBoveda();
        }}
      />

      <GestionarSeguimientoModal
        abierto={modalSeguimientoAbierto}
        personas={personas}
        ministerios={ministerios}
        celulas={celulas}
        suscriptasIds={suscriptasIds}
        onCerrar={() => setModalSeguimientoAbierto(false)}
        onActualizado={(msg) => {
          setModalSeguimientoAbierto(false);
          setConfirmacion(msg);
          void cargarBoveda();
        }}
      />

      <ProcesoPastoralModal
        abierto={procesoModalState.abierto}
        modo={procesoModalState.modo}
        proceso={procesoModalState.proceso}
        personas={personas}
        ministerios={ministerios}
        celulas={celulas}
        usuariosActivos={usuariosActivos}
        usuarioActualId={usuario?.id}
        onCerrar={() =>
          setProcesoModalState({ abierto: false, modo: "crear", proceso: null })
        }
        onGuardado={(msg) => {
          setProcesoModalState({ abierto: false, modo: "crear", proceso: null });
          setConfirmacion(msg);
          void cargarBoveda();
        }}
      />

      {usuario ? (
        <CompartirConsejeriaModal
          abierto={Boolean(notasParaCompartir && notasParaCompartir.length > 0)}
          notas={notasParaCompartir ?? []}
          usuariosActivos={usuariosActivos}
          autorUsuarioId={usuario.id}
          ministerioFiltroId={filtros.ministerioId || undefined}
          ministerioFiltroNombre={ministerioFiltroNombre}
          onCerrar={() => setNotasParaCompartir(null)}
          onCompartido={(msg) => {
            setNotasParaCompartir(null);
            setSeleccionadasIds([]);
            setConfirmacion(msg);
            void cargarBoveda();
          }}
        />
      ) : null}

      <CompromisoConfidencialidadModal
        abierto={Boolean(compromisoPendiente)}
        reglaComparticionId={compromisoPendiente?.reglaComparticionId}
        accesoId={compromisoPendiente?.accesoId}
        etiquetaContexto={compromisoPendiente?.etiqueta}
        onCerrar={() => setCompromisoPendiente(null)}
        onAceptado={(msg) => {
          setCompromisoPendiente(null);
          setConfirmacion(msg);
          void cargarBoveda();
        }}
      />

      <BottomSheet
        open={infoCifradoMobileAbierta}
        onClose={() => setInfoCifradoMobileAbierta(false)}
        title="Privacidad y Cifrado RN-06"
        subtitle="Bóveda Pastoral Protegida"
      >
        <div className="space-y-3 text-sm leading-relaxed text-[#4F4D47] dark:text-[#C5C2BA]">
          <p>
            Cada nota y proceso pastoral se almacena con cifrado{" "}
            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
              AES-256-GCM
            </strong>{" "}
            y control estricto de acceso (ACL) por autor o compartición explícita.
          </p>
          <p>
            Por regla <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">RN-06</strong>,
            este contenido jamás se guarda en caché local del dispositivo, no se
            sincroniza offline ni aparece en la auditoría general ni en SAAC.
          </p>
          <button
            type="button"
            onClick={() => setInfoCifradoMobileAbierta(false)}
            className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#005A70] text-sm font-semibold text-white"
          >
            Entendido
          </button>
        </div>
      </BottomSheet>

      <ActionBottomSheet
        open={menuAccionesMobileAbierto}
        title="Acciones de Consejería"
        onClose={() => setMenuAccionesMobileAbierto(false)}
        actions={[
          {
            id: "seg",
            label: `Seguimiento (${suscriptasIds.size})`,
            icon: UserCheck,
            onClick: () => setModalSeguimientoAbierto(true)
          },
          {
            id: "proc",
            label: "Nuevo proceso",
            icon: FolderKanban,
            tone: "accent",
            onClick: () =>
              setProcesoModalState({ abierto: true, modo: "crear", proceso: null })
          }
        ]}
      />
    </div>
  );
}
