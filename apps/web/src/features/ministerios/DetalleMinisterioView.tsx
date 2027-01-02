"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Cake,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  GraduationCap,
  LayoutGrid,
  Library,
  MapPin,
  MessageCircle,
  Palette,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatWhatsAppUrl } from "@sami/contracts";
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AnuncioIglesiaDto,
  ActualizarMinisterioSchema,
  AsignacionMasivaMinisterioOutput,
  CelulaResumenDto,
  CrearSubgrupoSchema,
  DetalleMinisterioWebDto,
  EspacioComunDto,
  EstadoPersonaDto,
  FrecuenciaCelulaDto,
  IntegranteDetalleMinisterioDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolSistema,
  SexoDto,
  SubgrupoResumenDto,
  PestanaMinisterioIdDto,
  PestanaMinisterioOcultableDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";
import { obtenerInicialesMinisterio } from "./iniciales-ministerio";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import {
  compareSortable,
  nextSortState,
  SortableHeader,
  SortState
} from "../../shared/ui/SortableHeader";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { AgendaWorkspace } from "../agenda/AgendaWorkspace";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
import { ImportarLoteModal } from "../personas/ImportarLoteModal";
import { AsignacionMasivaModal } from "./AsignacionMasivaModal";
import { BibliotecaExplorerView } from "../biblioteca/BibliotecaExplorerView";
import { AnunciosCarruselDestacado } from "../portal/AnunciosCarruselDestacado";

type SubSeccionMinisterio =
  | "inicio"
  | "cumpleanos"
  | "integrantes"
  | "celulas"
  | "clases"
  | "materiales"
  | "agenda";

type TabRol = "TODOS" | "SIERVOS" | "ASISTENTE_MINISTERIO";

type IntegranteSortField = "nombre" | "edad" | "estado" | "telefono";

const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
];

const ETIQUETA_FRECUENCIA: Record<FrecuenciaCelulaDto, string> = {
  SEMANAL: "Semanal",
  QUINCENAL: "Quincenal",
  MENSUAL: "Mensual"
};

const ORDEN_PESTANAS_MINISTERIO_DEFAULT: PestanaMinisterioIdDto[] = [
  "INICIO",
  "CUMPLEANOS",
  "INTEGRANTES",
  "CELULAS",
  "CLASES",
  "AGENDA"
];

const ETIQUETA_PESTANA_MINISTERIO: Record<PestanaMinisterioIdDto, string> = {
  INICIO: "Inicio",
  CUMPLEANOS: "Cumpleaños",
  INTEGRANTES: "Integrantes",
  TAREAS: "Tareas",
  CELULAS: "Células",
  CLASES: "Clases",
  AGENDA: "Agenda"
};

const PALETA_MINISTERIO: Array<{ hex: string; nombre: string }> = [
  { hex: "#005A70", nombre: "Petróleo Río de Vida" },
  { hex: "#1F624E", nombre: "Bosque" },
  { hex: "#0F766E", nombre: "Turquesa" },
  { hex: "#B45309", nombre: "Ámbar Cálido" },
  { hex: "#6D28D9", nombre: "Violeta" },
  { hex: "#9F1239", nombre: "Borgoña" },
  { hex: "#334155", nombre: "Pizarra" }
];

function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function comprimirImagenLogoLocal(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(
        new Error("Seleccioná un archivo de imagen válido (PNG, JPG o WebP).")
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("La imagen supera el máximo de 5 MB."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () =>
      reject(new Error("No pudimos leer la imagen seleccionada."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () =>
        reject(new Error("No pudimos procesar la imagen seleccionada."));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Tu navegador no pudo preparar la vista previa."));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const png = canvas.toDataURL("image/png");
        if (png.length <= 220000) {
          resolve(png);
        } else {
          resolve(canvas.toDataURL("image/jpeg", 0.88));
        }
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  });
}

export function DetalleMinisterioView({
  ministerioId
}: {
  ministerioId: string;
}) {
  const router = useRouter();
  const { usuario } = useAuth();
  const { setOverride: setMobileHeader } = useMobileHeader();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const puedeGestionar =
    esAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [subSeccion, setSubSeccion] = useState<SubSeccionMinisterio>("inicio");
  const [agendaInitialSubTab, setAgendaInitialSubTab] = useState<
    "calendario" | "horarios" | "turnos" | undefined
  >(undefined);
  const [detalle, setDetalle] = useState<DetalleMinisterioWebDto | null>(null);
  const [celulasMinisterio, setCelulasMinisterio] = useState<
    CelulaResumenDto[]
  >([]);
  const [anunciosMinisterio, setAnunciosMinisterio] = useState<
    AnuncioIglesiaDto[]
  >([]);
  const esSoloLectura = detalle?.nivelAccesoUsuario === "SOLO_LECTURA";
  const puedeGestionarEfectivo =
    !esSoloLectura &&
    (puedeGestionar || detalle?.nivelAccesoUsuario === "GESTION");

  const [otrosMinisterios, setOtrosMinisterios] = useState<
    MinisterioWebItemDto[]
  >([]);
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [omitidosMasivo, setOmitidosMasivo] = useState<
    AsignacionMasivaMinisterioOutput["omitidos"]
  >([]);

  // Filtros exclusivos de integrantes del ministerio
  const [tabActiva, setTabActiva] = useState<TabRol>("TODOS");
  const [busquedaIntegrante, setBusquedaIntegrante] = useState("");
  const [mostrarFiltrosInt, setMostrarFiltrosInt] = useState(false);
  const [filtroEstadoInt, setFiltroEstadoInt] = useState<EstadoPersonaDto | "">(
    ""
  );
  const [filtroSexoInt, setFiltroSexoInt] = useState<SexoDto | "">("");
  const [filtroEdadMinInt, setFiltroEdadMinInt] = useState("");
  const [filtroEdadMaxInt, setFiltroEdadMaxInt] = useState("");

  const [quitandoId, setQuitandoId] = useState<string | null>(null);
  const [cambiandoEncargadoId, setCambiandoEncargadoId] = useState<
    string | null
  >(null);
  const [sort, setSort] = useState<SortState<IntegranteSortField>>({
    key: "nombre",
    dir: "asc"
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [logoConError, setLogoConError] = useState(false);

  // Modales en Integrantes
  const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);

  // Modal Editar Información y Personalización del Ministerio (solo ADMIN_PASTOR)
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [editNombre, setEditNombre] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editRequiereSeguimiento, setEditRequiereSeguimiento] = useState(true);
  const [editSoloSiervos, setEditSoloSiervos] = useState(false);
  const [editAdmiteSubgrupos, setEditAdmiteSubgrupos] = useState(false);
  const [editOrdenPestanas, setEditOrdenPestanas] = useState<
    PestanaMinisterioIdDto[]
  >(ORDEN_PESTANAS_MINISTERIO_DEFAULT);
  const [editOcultasPestanas, setEditOcultasPestanas] = useState<
    PestanaMinisterioOcultableDto[]
  >([]);
  const [editColorAcento, setEditColorAcento] = useState("#005A70");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [procesandoLogo, setProcesandoLogo] = useState(false);
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  // Modal Crear Célula del ministerio
  const [modalNuevaCelula, setModalNuevaCelula] = useState(false);
  const [celNombre, setCelNombre] = useState("");
  const [celDescripcion, setCelDescripcion] = useState("");
  const [celDia, setCelDia] = useState("5");
  const [celHorario, setCelHorario] = useState("20:00");
  const [celFrecuencia, setCelFrecuencia] =
    useState<FrecuenciaCelulaDto>("SEMANAL");
  const [celLugar, setCelLugar] = useState("");
  const [celEncargadosIds, setCelEncargadosIds] = useState<string[]>([]);
  const [guardandoCelula, setGuardandoCelula] = useState(false);
  const [errorCelula, setErrorCelula] = useState<string | null>(null);

  // Subgrupos / Clases del ministerio
  const [subgruposMinisterio, setSubgruposMinisterio] = useState<
    SubgrupoResumenDto[]
  >([]);
  const [espaciosComunes, setEspaciosComunes] = useState<EspacioComunDto[]>([]);
  const [modalNuevaClase, setModalNuevaClase] = useState(false);
  const [claseNombre, setClaseNombre] = useState("");
  const [claseDescripcion, setClaseDescripcion] = useState("");
  const [claseEdadMin, setClaseEdadMin] = useState("");
  const [claseEdadMax, setClaseEdadMax] = useState("");
  const [claseEspacioId, setClaseEspacioId] = useState("");
  const [claseLugarLibre, setClaseLugarLibre] = useState("");
  const [claseUmbralAusencias, setClaseUmbralAusencias] = useState("");
  const [guardandoClase, setGuardandoClase] = useState(false);
  const [errorClase, setErrorClase] = useState<string | null>(null);

  async function manejarSubirLogoLocal(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;

    setErrorEdit(null);
    setProcesandoLogo(true);
    try {
      const dataUrl = await comprimirImagenLogoLocal(archivo);
      setEditLogoUrl(dataUrl);
    } catch (err) {
      setErrorEdit(
        err instanceof Error
          ? err.message
          : "No pudimos cargar la imagen seleccionada."
      );
    } finally {
      setProcesandoLogo(false);
    }
  }

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) {
        setCargando(true);
      }
      setError(null);
      setLogoConError(false);
      try {
        const [det, per, mins, cels, subs, espacios, anunciosMin] = await Promise.all([
          samiWebApi.obtenerDetalleMinisterio(ministerioId),
          samiWebApi.listarPersonas(),
          samiWebApi.listarMinisterios(),
          samiWebApi.listarCelulas(ministerioId).catch(() => ({
            total: 0,
            items: []
          })),
          samiWebApi.listarSubgruposMinisterio(ministerioId).catch(() => []),
          samiWebApi.listarEspaciosComunes().catch(() => []),
          samiWebApi.listarAnunciosMinisterio(ministerioId).catch(() => [])
        ]);
        setDetalle(det);
        setTodasPersonas(per.items);
        setOtrosMinisterios(mins.items);
        setCelulasMinisterio(cels.items);
        setAnunciosMinisterio(Array.isArray(anunciosMin) ? anunciosMin : []);
        setSubgruposMinisterio(Array.isArray(subs) ? subs : []);
        setEspaciosComunes(
          Array.isArray(espacios) ? espacios.filter((e) => e.activo) : []
        );
        setEditNombre(det.nombre);
        setEditDescripcion(det.descripcion);
        setEditRequiereSeguimiento(det.requiereSeguimiento ?? true);
        setEditSoloSiervos(Boolean(det.soloSiervos));
        setEditAdmiteSubgrupos(Boolean(det.admiteSubgrupos));
        const ordenBase: PestanaMinisterioIdDto[] = (
          det.configuracionPestanas?.orden ?? []
        ).filter((id) => id !== "TAREAS");
        const ordenNormalizado: PestanaMinisterioIdDto[] = [
          ...ordenBase,
          ...ORDEN_PESTANAS_MINISTERIO_DEFAULT.filter(
            (id) => !ordenBase.includes(id)
          )
        ];
        setEditOrdenPestanas(ordenNormalizado);
        setEditOcultasPestanas(
          (det.configuracionPestanas?.ocultas ?? []).filter(
            (id) => id !== "TAREAS"
          )
        );
        setEditColorAcento(det.colorAcento || "#005A70");
        setEditLogoUrl(det.logoUrl ?? "");
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el portal de este ministerio."
        );
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [ministerioId]
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Redirección retrocompatible (?tab=tareas -> ?tab=agenda&subtab=turnos) y lectura de ?tab/?subtab
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const tabParam = sp.get("tab")?.toLowerCase();
    const subParam = sp.get("subtab")?.toLowerCase();
    if (tabParam === "tareas") {
      setAgendaInitialSubTab("turnos");
      setSubSeccion("agenda");
      router.replace(`/ministerios/${ministerioId}?tab=agenda&subtab=turnos`);
      return;
    }
    if (tabParam === "agenda") {
      setSubSeccion("agenda");
      if (
        subParam === "turnos" ||
        subParam === "horarios" ||
        subParam === "calendario"
      ) {
        setAgendaInitialSubTab(subParam);
      }
      return;
    }
    if (
      tabParam === "inicio" ||
      tabParam === "cumpleanos" ||
      tabParam === "integrantes" ||
      tabParam === "celulas" ||
      tabParam === "clases" ||
      tabParam === "materiales"
    ) {
      setSubSeccion(tabParam);
    }
  }, [ministerioId, router]);

  useEffect(() => {
    if (!detalle) return;
    if (subSeccion === "clases" && !detalle.admiteSubgrupos) {
      setSubSeccion("inicio");
      return;
    }
    const ocultas = new Set<string>(detalle.configuracionPestanas?.ocultas ?? []);
    const mapBack: Partial<Record<SubSeccionMinisterio, PestanaMinisterioIdDto>> = {
      cumpleanos: "CUMPLEANOS",
      integrantes: "INTEGRANTES",
      celulas: "CELULAS",
      clases: "CLASES",
      agenda: "AGENDA"
    };
    const key = mapBack[subSeccion];
    if (key && ocultas.has(key)) {
      setSubSeccion("inicio");
    }
  }, [detalle, subSeccion]);

  // Encabezado móvil contextual con logo, nombre y switcher (⌃⌄) entre ministerios
  useEffect(() => {
    if (!detalle) return;
    setMobileHeader({
      title: detalle.nombre,
      logoUrl: logoConError ? null : detalle.logoUrl,
      colorAcento: detalle.colorAcento,
      backHref: "/ministerios",
      switcherItems: otrosMinisterios.map((m) => ({
        id: m.id,
        label: m.nombre,
        href: `/ministerios/${m.id}`,
        logoUrl: m.logoUrl,
        colorAcento: m.colorAcento,
        activo: m.id === detalle.id
      }))
    });
    return () => setMobileHeader(null);
  }, [detalle, otrosMinisterios, logoConError, setMobileHeader]);

  useEffect(() => {
    setPage(1);
  }, [
    tabActiva,
    sort,
    busquedaIntegrante,
    filtroEstadoInt,
    filtroSexoInt,
    filtroEdadMinInt,
    filtroEdadMaxInt
  ]);

  const idsYaActivos = useMemo(() => {
    if (!detalle) return new Set<string>();
    return new Set([
      ...detalle.titulares.map((i) => i.personaId),
      ...detalle.servidores.map((i) => i.personaId),
      ...detalle.asistentes.map((i) => i.personaId)
    ]);
  }, [detalle]);

  const siervosUnificados = useMemo(() => {
    if (!detalle) return [];
    const encargados = detalle.titulares.map((i) => ({
      ...i,
      esEncargado: true,
      esSiervo: true,
      rolLabel: "Siervo · Encargado"
    }));
    const otrosSiervos = detalle.servidores.map((i) => ({
      ...i,
      esEncargado: false,
      esSiervo: true,
      rolLabel: "Siervo"
    }));
    return [...encargados, ...otrosSiervos];
  }, [detalle]);

  const todosIntegrantesMinisterio = useMemo(() => {
    if (!detalle) return [];
    return [
      ...siervosUnificados,
      ...detalle.asistentes.map((i) => ({
        ...i,
        esEncargado: false,
        esSiervo: false,
        rolLabel: "Asistente"
      }))
    ];
  }, [detalle, siervosUnificados]);

  const filtrosIntegrantesActivosCount = useMemo(() => {
    let n = 0;
    if (filtroEstadoInt) n++;
    if (filtroSexoInt) n++;
    if (filtroEdadMinInt.trim()) n++;
    if (filtroEdadMaxInt.trim()) n++;
    return n;
  }, [filtroEstadoInt, filtroSexoInt, filtroEdadMinInt, filtroEdadMaxInt]);

  const listaActualBase = useMemo(() => {
    if (!detalle) return [];
    const base: Array<
      IntegranteDetalleMinisterioDto & {
        rolLabel: string;
        esEncargado: boolean;
        esSiervo: boolean;
      }
    > =
      tabActiva === "TODOS"
        ? todosIntegrantesMinisterio
        : tabActiva === "SIERVOS"
          ? siervosUnificados
          : detalle.asistentes.map((i) => ({
              ...i,
              esEncargado: false,
              esSiervo: false,
              rolLabel: "Asistente"
            }));

    const q = normalizarTexto(busquedaIntegrante.trim());
    const qDigitos = busquedaIntegrante.replace(/\D/g, "");
    const edadMin = filtroEdadMinInt.trim()
      ? Number(filtroEdadMinInt.trim())
      : null;
    const edadMax = filtroEdadMaxInt.trim()
      ? Number(filtroEdadMaxInt.trim())
      : null;

    return base.filter((item) => {
      if (filtroEstadoInt && item.estado !== filtroEstadoInt) return false;
      if (filtroSexoInt && item.sexo !== filtroSexoInt) return false;
      if (edadMin !== null && !Number.isNaN(edadMin)) {
        if (item.edad === null || item.edad < edadMin) return false;
      }
      if (edadMax !== null && !Number.isNaN(edadMax)) {
        if (item.edad === null || item.edad > edadMax) return false;
      }
      if (!q) return true;
      const coincideNombre = normalizarTexto(item.nombreCompleto).includes(q);
      const coincideTel =
        qDigitos.length >= 3 &&
        (item.telefono ?? "").replace(/\D/g, "").includes(qDigitos);
      return coincideNombre || coincideTel;
    });
  }, [
    detalle,
    tabActiva,
    todosIntegrantesMinisterio,
    siervosUnificados,
    busquedaIntegrante,
    filtroEstadoInt,
    filtroSexoInt,
    filtroEdadMinInt,
    filtroEdadMaxInt
  ]);

  const listaActual = useMemo(() => {
    return [...listaActualBase].sort((a, b) => {
      if (tabActiva === "SIERVOS" && a.esEncargado !== b.esEncargado) {
        return a.esEncargado ? -1 : 1;
      }
      switch (sort.key) {
        case "nombre":
          return compareSortable(a.nombreCompleto, b.nombreCompleto, sort.dir);
        case "edad":
          return compareSortable(a.edad, b.edad, sort.dir);
        case "estado":
          return compareSortable(a.estado, b.estado, sort.dir);
        case "telefono":
          return compareSortable(a.telefono, b.telefono, sort.dir);
      }
    });
  }, [listaActualBase, sort, tabActiva]);

  async function manejarTogglePermisoTurnos(
    personaId: string,
    puedeGestionarTurnos: boolean
  ) {
    setError(null);
    // Actualización optimista (0 ms)
    setDetalle((prev) => {
      if (!prev) return prev;
      const patch = (i: IntegranteDetalleMinisterioDto) =>
        i.personaId === personaId ? { ...i, puedeGestionarTurnos } : i;
      return {
        ...prev,
        titulares: prev.titulares.map(patch),
        servidores: prev.servidores.map(patch)
      };
    });
    try {
      const res = await samiWebApi.actualizarPermisoTurnosIntegrante(
        ministerioId,
        personaId,
        puedeGestionarTurnos
      );
      setConfirmacion(res.mensaje);
    } catch (err) {
      // Rollback ante error
      setDetalle((prev) => {
        if (!prev) return prev;
        const patch = (i: IntegranteDetalleMinisterioDto) =>
          i.personaId === personaId
            ? { ...i, puedeGestionarTurnos: !puedeGestionarTurnos }
            : i;
        return {
          ...prev,
          titulares: prev.titulares.map(patch),
          servidores: prev.servidores.map(patch)
        };
      });
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el permiso de turnos."
      );
    }
  }

  async function manejarToggleEncargado(
    personaId: string,
    esEncargado: boolean
  ) {
    setCambiandoEncargadoId(personaId);
    setError(null);
    try {
      const res = await samiWebApi.actualizarEncargadoMinisterio(
        ministerioId,
        personaId,
        esEncargado
      );
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la marca de Encargado."
      );
    } finally {
      setCambiandoEncargadoId(null);
    }
  }

  const listaActualPaginada = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return listaActual.slice(inicio, inicio + pageSize);
  }, [listaActual, page, pageSize]);

  async function manejarQuitar(personaId: string, nombre: string) {
    setQuitandoId(personaId);
    setError(null);
    try {
      await samiWebApi.desasignarDeMinisterio(ministerioId, personaId);
      setDetalle((prev) =>
        prev
          ? {
              ...prev,
              titulares: prev.titulares.filter((i) => i.personaId !== personaId),
              servidores: prev.servidores.filter(
                (i) => i.personaId !== personaId
              ),
              asistentes: prev.asistentes.filter(
                (i) => i.personaId !== personaId
              )
            }
          : prev
      );
      setConfirmacion(`${nombre} fue retirado del ministerio.`);
      void cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante."
      );
    } finally {
      setQuitandoId(null);
    }
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    setErrorEdit(null);
    const validacion = ActualizarMinisterioSchema.safeParse({
      nombre: editNombre,
      descripcion: editDescripcion,
      esSensible: true,
      soloSiervos: editSoloSiervos,
      admiteSubgrupos: editAdmiteSubgrupos,
      configuracionPestanas: {
        orden: editOrdenPestanas,
        ocultas: editOcultasPestanas
      },
      requiereSeguimiento: editRequiereSeguimiento,
      colorAcento: editColorAcento,
      logoUrl: editLogoUrl.trim() ? editLogoUrl.trim() : null
    });
    if (!validacion.success) {
      setErrorEdit(
        validacion.error.issues[0]?.message ??
          "Revisá los datos del ministerio."
      );
      return;
    }

    setGuardandoEdit(true);
    try {
      const actualizado = await samiWebApi.actualizarMinisterio(
        ministerioId,
        validacion.data
      );
      setDetalle((prev) =>
        prev
          ? {
              ...prev,
              nombre: actualizado.nombre,
              descripcion: actualizado.descripcion,
              soloSiervos: actualizado.soloSiervos ?? prev.soloSiervos,
              admiteSubgrupos:
                actualizado.admiteSubgrupos ??
                validacion.data.admiteSubgrupos ??
                prev.admiteSubgrupos,
              configuracionPestanas:
                actualizado.configuracionPestanas !== undefined
                  ? actualizado.configuracionPestanas
                  : (validacion.data.configuracionPestanas ??
                    prev.configuracionPestanas),
              requiereSeguimiento:
                actualizado.requiereSeguimiento ?? prev.requiereSeguimiento,
              colorAcento: actualizado.colorAcento ?? prev.colorAcento,
              logoUrl:
                actualizado.logoUrl !== undefined
                  ? actualizado.logoUrl
                  : prev.logoUrl
            }
          : prev
      );
      setEditAdmiteSubgrupos(
        Boolean(
          actualizado.admiteSubgrupos ?? validacion.data.admiteSubgrupos ?? false
        )
      );
      setModalEditarAbierto(false);
      setConfirmacion("Información del ministerio actualizada correctamente.");
      await cargar(true);
    } catch (err) {
      setErrorEdit(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la información del ministerio."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function manejarCrearClase(e: FormEvent) {
    e.preventDefault();
    setErrorClase(null);
    const edadMin = claseEdadMin.trim() ? Number(claseEdadMin.trim()) : null;
    const edadMax = claseEdadMax.trim() ? Number(claseEdadMax.trim()) : null;
    const validacion = CrearSubgrupoSchema.safeParse({
      nombre: claseNombre,
      descripcion: claseDescripcion,
      edadMinima: Number.isNaN(edadMin) ? null : edadMin,
      edadMaxima: Number.isNaN(edadMax) ? null : edadMax,
      espacioComunId:
        claseEspacioId && claseEspacioId !== "OTRO" ? claseEspacioId : null,
      lugarLibre: claseEspacioId === "OTRO" ? claseLugarLibre : "",
      umbralAusenciasConsecutivas:
        claseUmbralAusencias === "" ? null : Number(claseUmbralAusencias)
    });
    if (!validacion.success) {
      setErrorClase(
        validacion.error.issues[0]?.message ?? "Revisá los datos de la clase."
      );
      return;
    }

    setGuardandoClase(true);
    try {
      await samiWebApi.crearSubgrupoMinisterio(ministerioId, validacion.data);
      setModalNuevaClase(false);
      setClaseNombre("");
      setClaseDescripcion("");
      setClaseEdadMin("");
      setClaseEdadMax("");
      setClaseEspacioId("");
      setClaseLugarLibre("");
      setClaseUmbralAusencias("");
      setConfirmacion("Clase creada correctamente.");
      await cargar(true);
    } catch (err) {
      setErrorClase(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la clase."
      );
    } finally {
      setGuardandoClase(false);
    }
  }

  async function manejarCrearCelula(e: FormEvent) {
    e.preventDefault();
    if (!detalle) return;
    setErrorCelula(null);
    if (celNombre.trim().length < 2) {
      setErrorCelula("Escribí un nombre de al menos 2 caracteres.");
      return;
    }
    setGuardandoCelula(true);
    try {
      await samiWebApi.crearCelula({
        nombre: celNombre.trim(),
        descripcion: celDescripcion.trim(),
        ministerioId: detalle.id,
        diaSemana: celDia !== "" ? Number(celDia) : null,
        horario: celHorario.trim() || null,
        frecuencia: celFrecuencia,
        lugar: celLugar.trim(),
        colorAcento: detalle.colorAcento || "#005A70",
        encargadosIds: celEncargadosIds
      });
      setModalNuevaCelula(false);
      setCelNombre("");
      setCelDescripcion("");
      setCelLugar("");
      setCelEncargadosIds([]);
      setConfirmacion(`Célula creada dentro de ${detalle.nombre}.`);
      await cargar(true);
    } catch (err) {
      setErrorCelula(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la célula."
      );
    } finally {
      setGuardandoCelula(false);
    }
  }

  function manejarOrdenar(campo: IntegranteSortField) {
    setSort((prev) => nextSortState(prev, campo));
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando portal del ministerio...
      </div>
    );
  }

  if (error && !detalle) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C]"
        >
          {error}
        </div>
        <Link
          href="/ministerios"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Ministerios</span>
        </Link>
      </div>
    );
  }

  if (!detalle) return null;

  const acento = detalle.colorAcento || "#005A70";
  const inicialesMinisterio = obtenerInicialesMinisterio(detalle.nombre);

  const totalIntegrantes =
    detalle.kpis.totalTitulares +
    detalle.kpis.totalServidores +
    detalle.kpis.totalAsistentes;

  const mapTabsMinisterio: Record<
    PestanaMinisterioIdDto,
    {
      id: SubSeccionMinisterio;
      label: string;
      count?: number;
      Icon: typeof LayoutGrid;
    }
  > = {
    INICIO: { id: "inicio", label: "Inicio", Icon: LayoutGrid },
    CUMPLEANOS: {
      id: "cumpleanos",
      label: "Cumpleaños",
      count: detalle.cumpleanosDelMes.length,
      Icon: Cake
    },
    INTEGRANTES: {
      id: "integrantes",
      label: "Integrantes",
      count: totalIntegrantes,
      Icon: Users
    },
    TAREAS: { id: "agenda", label: "Agenda", Icon: CalendarDays },
    CELULAS: {
      id: "celulas",
      label: "Células",
      count: celulasMinisterio.length,
      Icon: BookOpen
    },
    CLASES: {
      id: "clases",
      label: "Clases",
      count: subgruposMinisterio.length,
      Icon: GraduationCap
    },
    AGENDA: { id: "agenda", label: "Agenda", Icon: CalendarDays }
  };

  const ordenConfigMinisterio =
    detalle.configuracionPestanas?.orden ?? ORDEN_PESTANAS_MINISTERIO_DEFAULT;
  const ordenFinalMinisterio: PestanaMinisterioIdDto[] = [
    ...ordenConfigMinisterio,
    ...ORDEN_PESTANAS_MINISTERIO_DEFAULT.filter(
      (id) => !ordenConfigMinisterio.includes(id)
    )
  ];
  const ocultasSetMinisterio = new Set<string>(
    detalle.configuracionPestanas?.ocultas ?? []
  );
  const tabsMinisterioItems = [
    ...ordenFinalMinisterio
      .filter((id) => {
        if (id === "INICIO") return true;
        if (id === "TAREAS") return false;
        if (id === "CLASES" && !detalle.admiteSubgrupos) return false;
        return !ocultasSetMinisterio.has(id);
      })
      .map((id) => mapTabsMinisterio[id]),
    {
      id: "materiales" as SubSeccionMinisterio,
      label: "Materiales",
      Icon: Library
    }
  ];
  const tieneAvisosMinisterio = Boolean(
    confirmacion || omitidosMasivo.length > 0 || error
  );

  return (
    <div className="space-y-4">
      <SwipeableTabPager
        ariaLabel="Subsecciones del ministerio"
        accentColor={acento}
        activeTabId={subSeccion}
        onTabChange={(id) => setSubSeccion(id as SubSeccionMinisterio)}
        hideHeaderSlotOnMobile={!tieneAvisosMinisterio}
        headerSlot={
          <div className="space-y-3 pb-1 md:space-y-4 md:pb-0">
            {/* Barra superior de navegación escritorio */}
            <div className="hidden flex-wrap items-center justify-between gap-3 lg:flex">
              <Link
                href="/ministerios"
                className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                <span>Volver a Ministerios</span>
              </Link>

              {otrosMinisterios.length > 1 ? (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="switcher-portal-ministerio"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cambiar de portal</span>
                  </label>
                  <select
                    id="switcher-portal-ministerio"
                    value={detalle.id}
                    onChange={(e) => {
                      if (e.target.value && e.target.value !== detalle.id) {
                        router.push(`/ministerios/${e.target.value}`);
                      }
                    }}
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    {otrosMinisterios.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {confirmacion ? (
              <div
                role="status"
                className="flex items-center justify-between gap-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] px-4 py-3 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{confirmacion}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmacion(null)}
                  aria-label="Cerrar aviso"
                  className="text-current opacity-70 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {omitidosMasivo.length > 0 ? (
              <div
                role="note"
                className="rounded-2xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
              >
                <p className="font-semibold">
                  Integrantes omitidos ({omitidosMasivo.length}):
                </p>
                <ul className="mt-1.5 list-inside list-disc space-y-1">
                  {omitidosMasivo.map((o) => (
                    <li key={o.personaId}>
                      <strong>{o.nombreCompleto}:</strong> {o.motivo}
                    </li>
                  ))}
                </ul>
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
        tabs={tabsMinisterioItems.map((item) => {
          const IconComp = item.Icon;
          return {
            id: item.id,
            label: item.label,
            badgeCount: item.count,
            icon: <IconComp className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
            render: () => (
              <>
      {/* ================================================================ */}
      {/* SUBSECCIÓN 1: INICIO                                             */}
      {/* ================================================================ */}
      {item.id === "inicio" ? (
        <div className="space-y-4">
          {anunciosMinisterio.length > 0 ? (
            <div className="space-y-2">
              <AnunciosCarruselDestacado anuncios={anunciosMinisterio} />
              {esAdmin ? (
                <div className="flex justify-end">
                  <Link
                    href="/configuracion/portal"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#7DD3DF]"
                  >
                    <span>Gestionar anuncios</span>
                  </Link>
                </div>
              ) : null}
            </div>
          ) : null}
          <header className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="h-2 w-full" style={{ backgroundColor: acento }} />
            <div className="flex flex-col justify-between gap-4 p-5 sm:p-6 lg:flex-row lg:items-start">
              <div className="flex items-start gap-4">
                {detalle.logoUrl && !logoConError ? (
                  <img
                    src={detalle.logoUrl}
                    alt={`Logo del ministerio ${detalle.nombre}`}
                    decoding="async"
                    onError={() => setLogoConError(true)}
                    className="h-14 w-14 shrink-0 rounded-2xl border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white"
                    style={{ backgroundColor: acento }}
                  >
                    {inicialesMinisterio || "MN"}
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                      {detalle.nombre}
                    </h1>
                    {esSoloLectura ? (
                      <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200">
                        Solo vista
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
                    {detalle.descripcion ||
                      "Sin descripción cargada para este ministerio."}
                  </p>
                </div>
              </div>

              {esAdmin ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorEdit(null);
                      setModalEditarAbierto(true);
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <Pencil className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Personalizar y editar</span>
                  </button>
                </div>
              ) : null}
            </div>
          </header>

          {/* 4 Tarjetas KPI del Ministerio (unificando Siervos + Encargados) */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setTabActiva("SIERVOS");
                setSubSeccion("integrantes");
              }}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Siervos
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <p className="text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                  {siervosUnificados.length}
                </p>
                <span className="text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                  {detalle.kpis.totalTitulares}{" "}
                  {detalle.kpis.totalTitulares === 1 ? "encargado" : "encargados"}
                </span>
              </div>
            </button>

            {!detalle.soloSiervos ? (
              <button
                type="button"
                onClick={() => {
                  setTabActiva("ASISTENTE_MINISTERIO");
                  setSubSeccion("integrantes");
                }}
                className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Asistentes
                </p>
                <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detalle.kpis.totalAsistentes}
                </p>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setSubSeccion("celulas")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Células propias
              </p>
              <p
                className="mt-2 text-3xl font-bold tabular-nums"
                style={{ color: acento }}
              >
                {celulasMinisterio.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSubSeccion("cumpleanos")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Cumpleaños mes
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {detalle.cumpleanosDelMes.length}
              </p>
            </button>
          </section>

          {/* Resumen rápido de cumpleaños si hay */}
          {detalle.cumpleanosDelMes.length > 0 ? (
            <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cake
                    className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Próximos cumpleaños del mes ({detalle.cumpleanosDelMes.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSubSeccion("cumpleanos")}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Ver todos
                </button>
              </div>
              <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {detalle.cumpleanosDelMes.slice(0, 3).map((c) => (
                  <div
                    key={c.personaId}
                    className="flex items-center justify-between gap-2 py-2"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
                          c.esHoy
                            ? "bg-[#FEF3E6] text-[#B45309]"
                            : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        }`}
                      >
                        {c.esHoy ? "Hoy" : `Día ${c.diaDelMes}`}
                      </span>
                      <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {c.nombreCompleto}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      {c.edadQueCumple} años
                    </span>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* ================================================================ */}
      {/* SUBSECCIÓN 2: CUMPLEAÑOS                                         */}
      {/* ================================================================ */}
      {item.id === "cumpleanos" ? (
        <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="mb-3 flex items-center gap-2">
            <Cake
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Cumpleaños del Mes en {detalle.nombre}
            </h2>
          </div>

          {detalle.cumpleanosDelMes.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              No hay cumpleaños registrados este mes en {detalle.nombre}.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
              {detalle.cumpleanosDelMes.map((c) => {
                const waUrl = formatWhatsAppUrl(
                  c.telefono,
                  `¡Feliz cumpleaños ${c.nombreCompleto}! Bendiciones desde ${detalle.nombre} · Iglesia Río de Vida.`
                );
                return (
                  <div
                    key={c.personaId}
                    className="flex flex-wrap items-center justify-between gap-2.5 py-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                          c.esHoy
                            ? "bg-[#FEF3E6] text-[#B45309]"
                            : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        }`}
                      >
                        {c.esHoy
                          ? `Hoy · Día ${c.diaDelMes}`
                          : `Día ${c.diaDelMes}`}
                      </span>
                      <Link
                        href={`/personas/${c.personaId}`}
                        className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE]"
                      >
                        {c.nombreCompleto}
                      </Link>
                      <span className="text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        Cumple {c.edadQueCumple} años
                      </span>
                    </div>

                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                        <span>Saludar por WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ================================================================ */}
      {/* SUBSECCIÓN 3: INTEGRANTES (con buscador + filtros propios)       */}
      {/* ================================================================ */}
      {item.id === "integrantes" ? (
        <section className="space-y-3.5">
          {/* Acciones movidas desde Inicio: Importar Excel + Agregar integrantes */}
          {puedeGestionarEfectivo ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalImportarAbierto(true)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <FileSpreadsheet className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                <span>Importar Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOmitidosMasivo([]);
                  setModalAgregarAbierto(true);
                }}
                style={{ backgroundColor: acento }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <UserPlus className="h-4 w-4" />
                <span>Agregar integrantes</span>
              </button>
            </div>
          ) : null}

          {/* Buscador y filtros EXCLUSIVOS para integrantes de este ministerio */}
          <div className="space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="text"
                  value={busquedaIntegrante}
                  onChange={(e) => setBusquedaIntegrante(e.target.value)}
                  placeholder={`Buscar en integrantes de ${detalle.nombre}...`}
                  aria-label="Buscar integrante del ministerio"
                  className="min-h-[42px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-9 pr-8 text-[15px] text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
                {busquedaIntegrante ? (
                  <button
                    type="button"
                    onClick={() => setBusquedaIntegrante("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#1C1B18]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setMostrarFiltrosInt((v) => !v)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3.5 text-sm font-semibold transition ${
                  mostrarFiltrosInt || filtrosIntegrantesActivosCount > 0
                    ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    : "border-[#E6E3DC] bg-white text-[#1C1B18] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span>Filtros</span>
                {filtrosIntegrantesActivosCount > 0 ? (
                  <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#005A70] px-1 text-[11px] font-bold text-white">
                    {filtrosIntegrantesActivosCount}
                  </span>
                ) : null}
              </button>

              {busquedaIntegrante || filtrosIntegrantesActivosCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaIntegrante("");
                    setFiltroEstadoInt("");
                    setFiltroSexoInt("");
                    setFiltroEdadMinInt("");
                    setFiltroEdadMaxInt("");
                  }}
                  className="inline-flex min-h-[42px] items-center rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#C8C4BC]"
                >
                  Limpiar
                </button>
              ) : null}
            </div>

            {mostrarFiltrosInt ? (
              <div className="grid grid-cols-2 gap-2.5 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C] sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="min-int-estado"
                    className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
                  >
                    Estado
                  </label>
                  <select
                    id="min-int-estado"
                    value={filtroEstadoInt}
                    onChange={(e) =>
                      setFiltroEstadoInt(
                        e.target.value as EstadoPersonaDto | ""
                      )
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todos</option>
                    <option value="VISITANTE_NUEVO">
                      {ETIQUETA_ESTADO_PERSONA.VISITANTE_NUEVO}
                    </option>
                    <option value="ASISTENTE_RECURRENTE">
                      {ETIQUETA_ESTADO_PERSONA.ASISTENTE_RECURRENTE}
                    </option>
                    <option value="EN_DISCIPULADO">
                      {ETIQUETA_ESTADO_PERSONA.EN_DISCIPULADO}
                    </option>
                    <option value="MIEMBRO_BAUTIZADO">
                      {ETIQUETA_ESTADO_PERSONA.MIEMBRO_BAUTIZADO}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="min-int-sexo"
                    className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
                  >
                    Sexo
                  </label>
                  <select
                    id="min-int-sexo"
                    value={filtroSexoInt}
                    onChange={(e) =>
                      setFiltroSexoInt(e.target.value as SexoDto | "")
                    }
                    className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">Todos</option>
                    <option value="MASCULINO">Masculino</option>
                    <option value="FEMENINO">Femenino</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="min-int-edad-min"
                    className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
                  >
                    Edad desde
                  </label>
                  <input
                    id="min-int-edad-min"
                    type="number"
                    min={0}
                    max={120}
                    value={filtroEdadMinInt}
                    onChange={(e) => setFiltroEdadMinInt(e.target.value)}
                    placeholder="Mín"
                    className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="min-int-edad-max"
                    className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
                  >
                    Edad hasta
                  </label>
                  <input
                    id="min-int-edad-max"
                    type="number"
                    min={0}
                    max={120}
                    value={filtroEdadMaxInt}
                    onChange={(e) => setFiltroEdadMaxInt(e.target.value)}
                    placeholder="Máx"
                    className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>
              </div>
            ) : null}

            {/* Selector de categoría dentro del ministerio (oculto si es solo siervos) */}
            {!detalle.soloSiervos ? (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(
                  [
                    {
                      id: "TODOS",
                      label: `Todos (${totalIntegrantes})`,
                      Icon: null
                    },
                    {
                      id: "SIERVOS",
                      label: `Siervos (${siervosUnificados.length})`,
                      Icon: Users
                    },
                    {
                      id: "ASISTENTE_MINISTERIO",
                      label: `Asistentes (${detalle.asistentes.length})`,
                      Icon: UserCheck
                    }
                  ] as const
                ).map((t) => {
                  const activo = tabActiva === t.id;
                  const IconComp = t.Icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTabActiva(t.id)}
                      style={activo ? { backgroundColor: acento } : undefined}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition sm:text-sm ${
                        activo
                          ? "text-white"
                          : "bg-[#F5F3EE] text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#C8C4BC]"
                      }`}
                    >
                      {IconComp ? (
                        <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : null}
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {listaActual.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {busquedaIntegrante || filtrosIntegrantesActivosCount > 0
                    ? "Ningún integrante del ministerio coincide con los filtros"
                    : "Todavía no hay integrantes en este nivel"}
                </p>
                {puedeGestionarEfectivo &&
                !busquedaIntegrante &&
                filtrosIntegrantesActivosCount === 0 ? (
                  <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Usá &ldquo;Agregar integrantes&rdquo; para sumar personas.
                  </p>
                ) : null}
              </div>
            ) : (
              <>
                {/* Vista móvil: tarjetas compactas con marca identitaria de Encargado */}
                <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
                  {listaActualPaginada.map((item) => (
                    <div
                      key={item.personaId}
                      className={`flex items-center justify-between gap-2.5 px-3.5 py-3 ${
                        item.esEncargado
                          ? "border-l-[3px] border-l-[#005A70] bg-[#E6F2F4]/25 dark:border-l-[#67C6D4] dark:bg-[#005A70]/10"
                          : ""
                      }`}
                    >
                      <Link
                        href={`/personas/${item.personaId}`}
                        className="min-w-0 flex-1"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="break-words text-[15.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.nombreCompleto}
                          </span>
                          {item.esEncargado ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#B7DDE3] bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                              <Star
                                className="h-3 w-3 fill-current"
                                aria-hidden="true"
                              />
                              <span>Encargado</span>
                            </span>
                          ) : tabActiva === "TODOS" ? (
                            <span className="rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                              {item.rolLabel}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          <span>{item.telefono || "Sin teléfono"}</span>
                          {item.edad !== null ? (
                            <span>· {item.edad} años</span>
                          ) : null}
                          <EstadoBadge estado={item.estado} />
                        </div>
                      </Link>

                      {puedeGestionarEfectivo ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {item.esSiervo ? (
                            <button
                              type="button"
                              disabled={cambiandoEncargadoId === item.personaId}
                              onClick={() =>
                                void manejarToggleEncargado(
                                  item.personaId,
                                  !item.esEncargado
                                )
                              }
                              title={
                                item.esEncargado
                                  ? "Quitar marca de Encargado"
                                  : "Designar como Encargado"
                              }
                              aria-label={
                                item.esEncargado
                                  ? `Quitar Encargado a ${item.nombreCompleto}`
                                  : `Marcar a ${item.nombreCompleto} como Encargado`
                              }
                              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition disabled:opacity-50 ${
                                item.esEncargado
                                  ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                  : "bg-[#F5F3EE] text-[#78746C] dark:bg-[#242725] dark:text-[#9E9B93]"
                              }`}
                            >
                              <Star
                                className={`h-4 w-4 ${item.esEncargado ? "fill-current" : ""}`}
                                aria-hidden="true"
                              />
                            </button>
                          ) : null}

                          {item.esSiervo ? (
                            <button
                              type="button"
                              onClick={() =>
                                void manejarTogglePermisoTurnos(
                                  item.personaId,
                                  !item.puedeGestionarTurnos
                                )
                              }
                              title={
                                item.puedeGestionarTurnos
                                  ? "Quitar permiso de gestión de turnos"
                                  : "Permitir gestionar turnos"
                              }
                              aria-label={
                                item.puedeGestionarTurnos
                                  ? `Quitar gestión de turnos a ${item.nombreCompleto}`
                                  : `Permitir gestionar turnos a ${item.nombreCompleto}`
                              }
                              className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                                item.puedeGestionarTurnos
                                  ? "bg-[#E6F4EC] text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                                  : "bg-[#F5F3EE] text-[#78746C] dark:bg-[#242725] dark:text-[#9E9B93]"
                              }`}
                            >
                              <CalendarCheck2
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </button>
                          ) : null}

                          <button
                            type="button"
                            disabled={quitandoId === item.personaId}
                            onClick={() =>
                              void manejarQuitar(
                                item.personaId,
                                item.nombreCompleto
                              )
                            }
                            aria-label={`Quitar a ${item.nombreCompleto}`}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#B91C1C] hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5]"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>

                {/* Vista escritorio: tabla ordenable */}
                <div className="hidden touch-pan-x overflow-x-auto overscroll-x-contain md:block">
                  <table className="w-full min-w-[740px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                        <th className="px-5 py-3">
                          <SortableHeader
                            label="Persona"
                            sortKey="nombre"
                            currentSort={sort}
                            onSort={manejarOrdenar}
                          />
                        </th>
                        <th className="whitespace-nowrap px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                          Rol
                        </th>
                        <th className="whitespace-nowrap px-4 py-3">
                          <SortableHeader
                            label="Edad / Sexo"
                            sortKey="edad"
                            currentSort={sort}
                            onSort={manejarOrdenar}
                          />
                        </th>
                        <th className="whitespace-nowrap px-4 py-3">
                          <SortableHeader
                            label="Estado"
                            sortKey="estado"
                            currentSort={sort}
                            onSort={manejarOrdenar}
                          />
                        </th>
                        <th className="whitespace-nowrap px-4 py-3">
                          <SortableHeader
                            label="Teléfono"
                            sortKey="telefono"
                            currentSort={sort}
                            onSort={manejarOrdenar}
                          />
                        </th>
                        <th className="whitespace-nowrap px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                          Acciones
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {listaActualPaginada.map((item) => (
                        <tr
                          key={item.personaId}
                          className={`transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524] ${
                            item.esEncargado
                              ? "border-l-[3px] border-l-[#005A70] bg-[#E6F2F4]/20 dark:border-l-[#67C6D4] dark:bg-[#005A70]/10"
                              : ""
                          }`}
                        >
                          <td className="px-5 py-3">
                            <Link
                              href={`/personas/${item.personaId}`}
                              className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                            >
                              {item.nombreCompleto}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            {item.esEncargado ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#B7DDE3] bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                                <Star
                                  className="h-3 w-3 fill-current"
                                  aria-hidden="true"
                                />
                                <span>Siervo · Encargado</span>
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                                {item.rolLabel}
                              </span>
                            )}
                            {item.puedeGestionarTurnos ? (
                              <span className="ml-1.5 inline-flex items-center gap-1 rounded-full bg-[#E6F4EC] px-2 py-0.5 text-[11px] font-semibold text-[#156A3B] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
                                <CalendarCheck2 className="h-3 w-3" aria-hidden="true" />
                                <span>Gestiona turnos</span>
                              </span>
                            ) : null}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                            {item.edad !== null ? `${item.edad} años` : "—"}
                            {item.sexo
                              ? ` · ${item.sexo === "MASCULINO" ? "Masc." : "Fem."}`
                              : ""}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <EstadoBadge estado={item.estado} />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-sm tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                            {item.telefono || "Sin teléfono"}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {puedeGestionarEfectivo && item.esSiervo ? (
                                <button
                                  type="button"
                                  disabled={
                                    cambiandoEncargadoId === item.personaId
                                  }
                                  onClick={() =>
                                    void manejarToggleEncargado(
                                      item.personaId,
                                      !item.esEncargado
                                    )
                                  }
                                  title={
                                    item.esEncargado
                                      ? "Quitar marca de Encargado"
                                      : "Designar como Encargado"
                                  }
                                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold transition disabled:opacity-50 ${
                                    item.esEncargado
                                      ? "bg-[#E6F2F4] text-[#005A70] hover:bg-[#D5E9ED] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                      : "bg-[#F5F3EE] text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#C8C4BC]"
                                  }`}
                                >
                                  <Star
                                    className={`h-3.5 w-3.5 ${item.esEncargado ? "fill-current" : ""}`}
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {item.esEncargado
                                      ? "Encargado"
                                      : "Hacer encargado"}
                                  </span>
                                </button>
                              ) : null}

                              {puedeGestionarEfectivo && item.esSiervo ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void manejarTogglePermisoTurnos(
                                      item.personaId,
                                      !item.puedeGestionarTurnos
                                    )
                                  }
                                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold transition ${
                                    item.puedeGestionarTurnos
                                      ? "bg-[#E6F4EC] text-[#156A3B] hover:bg-[#D5ECDF] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
                                      : "bg-[#F5F3EE] text-[#57534E] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#C8C4BC]"
                                  }`}
                                >
                                  <CalendarCheck2
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {item.puedeGestionarTurnos
                                      ? "Gestiona turnos"
                                      : "Delegar turnos"}
                                  </span>
                                </button>
                              ) : null}

                              <Link
                                href={`/personas/${item.personaId}`}
                                className="inline-flex min-h-[38px] items-center rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                              >
                                Ver ficha
                              </Link>
                              {puedeGestionarEfectivo ? (
                                <button
                                  type="button"
                                  disabled={quitandoId === item.personaId}
                                  onClick={() =>
                                    void manejarQuitar(
                                      item.personaId,
                                      item.nombreCompleto
                                    )
                                  }
                                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5]"
                                >
                                  <X
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span>Quitar</span>
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <PaginationBar
                  totalItems={listaActual.length}
                  page={page}
                  pageSize={pageSize}
                  pageSizeOptions={[10, 15, 30, 50]}
                  itemLabel="integrantes"
                  onPageChange={setPage}
                  onPageSizeChange={setPageSize}
                />
              </>
            )}
          </div>
        </section>
      ) : null}

      {/* ================================================================ */}
      {/* SUBSECCIÓN 4: CÉLULAS PROPIAS DEL MINISTERIO                     */}
      {/* ================================================================ */}
      {item.id === "celulas" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Células de {detalle.nombre} ({celulasMinisterio.length})
            </h2>
            {puedeGestionarEfectivo ? (
              <button
                type="button"
                onClick={() => {
                  setErrorCelula(null);
                  setModalNuevaCelula(true);
                }}
                style={{ backgroundColor: acento }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Nueva Célula</span>
              </button>
            ) : null}
          </div>

          {celulasMinisterio.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <BookOpen
                className="mx-auto h-8 w-8 text-[#78746C]"
                aria-hidden="true"
              />
              <p className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Este ministerio todavía no tiene células asociadas
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Las células creadas aquí serán visibles exclusivamente dentro de{" "}
                {detalle.nombre} y para sus encargados.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {celulasMinisterio.map((c) => (
                <article
                  key={c.id}
                  className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <div
                    className="h-1.5 w-full"
                    style={{ backgroundColor: c.colorAcento || acento }}
                  />
                  <div className="space-y-3 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {c.nombre}
                        </h3>
                        <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {ETIQUETA_FRECUENCIA[c.frecuencia]}
                          {c.diaSemana !== null
                            ? ` · ${DIAS_SEMANA[c.diaSemana]}`
                            : ""}
                          {c.horario ? ` ${c.horario} hs` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                        {c.totalEncargados + c.totalAsistentes} pers.
                      </span>
                    </div>

                    <div className="space-y-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {c.encargados.length > 0 ? (
                        <p className="flex items-center gap-1.5 truncate">
                          <Star className="h-3.5 w-3.5 shrink-0 text-[#005A70] dark:text-[#67C6D4]" />
                          <span className="truncate">
                            Encargado(s):{" "}
                            <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                              {c.encargados
                                .map((e) => e.nombreCompleto)
                                .join(", ")}
                            </strong>
                          </span>
                        </p>
                      ) : null}
                      {c.lugar ? (
                        <p className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{c.lugar}</span>
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
                      <Link
                        href={`/celulas/${c.id}?tab=encuentros`}
                        style={{ backgroundColor: c.colorAcento || acento }}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white transition hover:opacity-90"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        <span>Encuentros y asistencia</span>
                      </Link>
                      <Link
                        href={`/celulas/${c.id}`}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <span>Abrir</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* ================================================================ */}
      {/* SUBSECCIÓN 4B: CLASES / SUBGRUPOS DEL MINISTERIO                 */}
      {/* ================================================================ */}
      {item.id === "clases" && detalle.admiteSubgrupos ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Clases y Subgrupos
              </h2>
              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Aulas, maestros, alumnos y registro de asistencia bíblica.
              </p>
            </div>
            {puedeGestionarEfectivo ? (
              <button
                type="button"
                onClick={() => {
                  setErrorClase(null);
                  setModalNuevaClase(true);
                }}
                style={{ backgroundColor: acento }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>+ Nueva clase</span>
              </button>
            ) : null}
          </div>

          {(Array.isArray(subgruposMinisterio) ? subgruposMinisterio : []).length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <GraduationCap
                className="mx-auto h-8 w-8 text-[#6E6B63] dark:text-[#9E9B93]"
                aria-hidden="true"
              />
              <p className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Todavía no hay clases creadas
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Creá la primera clase para asignar maestros, alumnos y registrar asistencia.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(Array.isArray(subgruposMinisterio) ? subgruposMinisterio : []).map((sg) => {
                const rangoEdad =
                  sg.edadMinima !== null && sg.edadMaxima !== null
                    ? `${sg.edadMinima}–${sg.edadMaxima} años`
                    : sg.edadMinima !== null
                      ? `Desde ${sg.edadMinima} años`
                      : sg.edadMaxima !== null
                        ? `Hasta ${sg.edadMaxima} años`
                        : null;
                const aula = sg.espacioComunNombre || sg.lugarLibre || null;
                const totalEquipo = sg.totalEncargados + sg.totalMaestros;
                return (
                  <Link
                    key={sg.id}
                    href={`/ministerios/${detalle.id}/clases/${sg.id}`}
                    className="group flex flex-col justify-between rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac transition hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:hover:border-[#67C6D4]/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-base font-semibold text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                          {sg.nombre}
                        </h3>
                        {rangoEdad ? (
                          <span className="shrink-0 rounded-full bg-[#EAF4F6] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#173036] dark:text-[#7DD3DF]">
                            {rangoEdad}
                          </span>
                        ) : null}
                      </div>

                      {aula ? (
                        <p className="flex items-center gap-1.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{aula}</span>
                        </p>
                      ) : null}

                      <div className="flex flex-wrap gap-2 pt-1 text-xs">
                        <span className="rounded-lg bg-[#F7F5F0] px-2.5 py-1 font-medium text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                          {totalEquipo} maestro{totalEquipo === 1 ? "" : "s"} / enc.
                        </span>
                        <span className="rounded-lg bg-[#F7F5F0] px-2.5 py-1 font-medium text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                          {sg.totalAlumnos} alumno{sg.totalAlumnos === 1 ? "" : "s"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5 text-xs dark:border-[#2B2E2C]">
                      <span className="truncate text-[#6E6B63] dark:text-[#9E9B93]">
                        {sg.ultimoTemaBiblico
                          ? `Último tema: ${sg.ultimoTemaBiblico}`
                          : "Sin clases registradas"}
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ================================================================ */}
      {/* SUBSECCIÓN 5: AGENDA DEL MINISTERIO                              */}
      {/* ================================================================ */}
      {item.id === "materiales" ? (
        <BibliotecaExplorerView
          contexto="ministerio"
          ministerioIdFijo={detalle.id}
          ministerioNombreFijo={detalle.nombre}
        />
      ) : null}

      {item.id === "agenda" ? (
        <AgendaWorkspace
          ministerioId={detalle.id}
          ministerioNombre={detalle.nombre}
          colorAcento={acento}
          soloLectura={!puedeGestionarEfectivo}
          initialSubTab={agendaInitialSubTab}
        />
      ) : null}
              </>
            )
          };
        })}
      />

      {/* Modal Importar Excel preseleccionado para este ministerio */}
      <ImportarLoteModal
        abierto={modalImportarAbierto}
        ministerios={otrosMinisterios}
        ministerioPreseleccionadoId={detalle.id}
        onCerrar={() => setModalImportarAbierto(false)}
        onImportado={(res) => {
          setConfirmacion(res.mensaje);
          void cargar(true);
        }}
      />

      {/* Modal Multi-selección con Filtros */}
      <AsignacionMasivaModal
        abierto={modalAgregarAbierto}
        ministerioId={detalle.id}
        ministerioNombre={detalle.nombre}
        esSensible={true}
        soloSiervos={Boolean(detalle.soloSiervos)}
        esAdmin={esAdmin}
        personas={todasPersonas}
        idsYaActivos={idsYaActivos}
        onCerrar={() => setModalAgregarAbierto(false)}
        onCompletado={(res) => {
          setModalAgregarAbierto(false);
          setConfirmacion(res.mensaje);
          setOmitidosMasivo(res.omitidos);
          void cargar(true);
        }}
      />

      {/* Modal Crear Célula dentro de este ministerio */}
      <BottomSheet
        open={modalNuevaCelula && puedeGestionarEfectivo}
        title={`Nueva Célula · ${detalle.nombre}`}
        onClose={() => setModalNuevaCelula(false)}
        closeOnBackdropClick={false}
      >
        <form
          onSubmit={(e) => void manejarCrearCelula(e)}
          className="space-y-4"
        >
          {errorCelula ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorCelula}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="min-cel-nombre"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre de la célula *
            </label>
            <input
              id="min-cel-nombre"
              type="text"
              required
              value={celNombre}
              onChange={(e) => setCelNombre(e.target.value)}
              placeholder="Ej. Célula Zona Norte"
              className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="min-cel-dia"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Día
              </label>
              <select
                id="min-cel-dia"
                value={celDia}
                onChange={(e) => setCelDia(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {DIAS_SEMANA.map((d, idx) => (
                  <option key={d} value={String(idx)}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="min-cel-hora"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Horario
              </label>
              <input
                id="min-cel-hora"
                type="time"
                value={celHorario}
                onChange={(e) => setCelHorario(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label
                htmlFor="min-cel-frec"
                className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Frecuencia
              </label>
              <select
                id="min-cel-frec"
                value={celFrecuencia}
                onChange={(e) =>
                  setCelFrecuencia(e.target.value as FrecuenciaCelulaDto)
                }
                className="min-h-[42px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="SEMANAL">Semanal</option>
                <option value="QUINCENAL">Quincenal</option>
                <option value="MENSUAL">Mensual</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="min-cel-lugar"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Lugar habitual
            </label>
            <input
              id="min-cel-lugar"
              type="text"
              value={celLugar}
              onChange={(e) => setCelLugar(e.target.value)}
              placeholder="Ej. Salón anexo o casa anfitriona"
              className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Encargados de la célula (del equipo del ministerio)
            </p>
            <div className="max-h-36 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {[...detalle.titulares, ...detalle.servidores].length === 0 ? (
                <p className="p-3 text-xs text-[#6E6B63]">
                  Podés asignar encargados luego desde la ficha de la célula.
                </p>
              ) : (
                [...detalle.titulares, ...detalle.servidores].map((int) => {
                  const marcado = celEncargadosIds.includes(int.personaId);
                  return (
                    <label
                      key={int.personaId}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() =>
                          setCelEncargadosIds((prev) =>
                            marcado
                              ? prev.filter((id) => id !== int.personaId)
                              : [...prev, int.personaId]
                          )
                        }
                        className="h-4 w-4 accent-[#005A70]"
                      />
                      <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {int.nombreCompleto}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="min-cel-desc"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="min-cel-desc"
              rows={2}
              value={celDescripcion}
              onChange={(e) => setCelDescripcion(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalNuevaCelula(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoCelula}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoCelula ? "Creando..." : "Crear Célula"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Editar Información y Personalización del Ministerio (SIN tag Ministerio Sensible) */}
      <BottomSheet
        open={modalEditarAbierto && esAdmin}
        title="Personalizar y editar ministerio"
        subtitle="Modificá el nombre, identidad visual (color y logo) o descripción."
        onClose={() => setModalEditarAbierto(false)}
        closeOnBackdropClick={false}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          {errorEdit ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEdit}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="edit-min-nombre"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre *
            </label>
            <input
              id="edit-min-nombre"
              type="text"
              required
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-min-desc"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción
            </label>
            <textarea
              id="edit-min-desc"
              rows={3}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {/* Personalización visual del portal: Color de acento + Logo */}
          <div className="space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <Palette
                className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <span>Identidad Visual del Portal</span>
            </p>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Color principal del ministerio
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {PALETA_MINISTERIO.map((c) => {
                  const seleccionado =
                    editColorAcento.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.nombre}
                      onClick={() => setEditColorAcento(c.hex)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                        seleccionado
                          ? "border-[#1C1B18] bg-white text-[#1C1B18] dark:border-white dark:bg-[#1C1E1D] dark:text-white"
                          : "border-[#E6E3DC] bg-white/70 text-[#57534E] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.nombre.split(" ")[0]}</span>
                    </button>
                  );
                })}
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]">
                  <input
                    type="color"
                    value={
                      /^#[0-9A-Fa-f]{6}$/.test(editColorAcento)
                        ? editColorAcento
                        : "#005A70"
                    }
                    onChange={(e) => setEditColorAcento(e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="tabular-nums">
                    {editColorAcento.toUpperCase()}
                  </span>
                </label>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Logo o Emblema (opcional)
              </span>

              <div className="flex flex-wrap items-center gap-3">
                {editLogoUrl ? (
                  <img
                    src={editLogoUrl}
                    alt={`Vista previa del logo de ${editNombre || "ministerio"}`}
                    decoding="async"
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: editColorAcento || "#005A70" }}
                  >
                    {inicialesMinisterio || "MN"}
                  </div>
                )}

                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#005A70] bg-white px-4 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#67C6D4] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {procesandoLogo
                      ? "Procesando imagen..."
                      : "Subir imagen (PC / Celular)"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void manejarSubirLogoLocal(e)}
                    disabled={procesandoLogo}
                    className="sr-only"
                  />
                </label>

                {editLogoUrl ? (
                  <button
                    type="button"
                    onClick={() => setEditLogoUrl("")}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-white px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#1C1E1D] dark:text-[#FCA5A5]"
                  >
                    Quitar imagen
                  </button>
                ) : null}
              </div>

              <div className="mt-2.5">
                <label
                  htmlFor="edit-min-logo"
                  className="mb-1 block text-xs text-[#6E6B63] dark:text-[#9E9B93]"
                >
                  O pegá una URL externa de imagen (opcional):
                </label>
                <input
                  id="edit-min-logo"
                  type="text"
                  placeholder="https://... o /images/logo-ministerio.png"
                  value={editLogoUrl.startsWith("data:image/") ? "" : editLogoUrl}
                  onChange={(e) => setEditLogoUrl(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={editRequiereSeguimiento}
              onChange={(e) => setEditRequiereSeguimiento(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong>Habilitar seguimiento pastoral de participantes</strong>{" "}
              (desmarcalo en áreas técnicas o de servicio como Música o
              Multimedia).
            </span>
          </label>

          <label
            className={`flex items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725] ${
              editAdmiteSubgrupos ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            }`}
            title={
              editAdmiteSubgrupos
                ? "Desactivá 'Admite subgrupos / clases' para habilitar el modo solo siervos."
                : undefined
            }
          >
            <input
              type="checkbox"
              disabled={editAdmiteSubgrupos}
              checked={editSoloSiervos}
              onChange={(e) => {
                const val = e.target.checked;
                setEditSoloSiervos(val);
                if (val) setEditAdmiteSubgrupos(false);
              }}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong className="block font-semibold">
                Ministerio de servicio exclusivo (solo siervos)
              </strong>
              <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Para áreas técnicas o de apoyo como Música, Sonido o Recepción.
                {editAdmiteSubgrupos
                  ? " No se puede combinar con subgrupos/clases."
                  : ""}
              </span>
            </span>
          </label>

          <label
            className={`flex items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725] ${
              editSoloSiervos ? "cursor-not-allowed opacity-60" : "cursor-pointer"
            }`}
            title={
              editSoloSiervos
                ? "Desactivá 'Solo siervos' para habilitar subgrupos / clases."
                : undefined
            }
          >
            <input
              type="checkbox"
              disabled={editSoloSiervos}
              checked={editAdmiteSubgrupos}
              onChange={(e) => {
                const val = e.target.checked;
                setEditAdmiteSubgrupos(val);
                if (val) setEditSoloSiervos(false);
              }}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong className="block font-semibold">
                Admite subgrupos / clases
              </strong>
              <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Ideal para Escuela Bíblica o áreas divididas por edades.
                {editSoloSiervos
                  ? " Desactivá el modo solo siervos para habilitarlo."
                  : ""}
              </span>
            </span>
          </label>

          {/* Pestañas visibles y orden */}
          <div className="space-y-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Pestañas visibles y orden
            </p>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Elegí qué pestañas se muestran en el portal y su orden. «Inicio» siempre permanece visible.
            </p>
            <ul className="divide-y divide-[#E6E3DC] rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {editOrdenPestanas
                .filter((id) => id !== "TAREAS" && (id !== "CLASES" || editAdmiteSubgrupos))
                .map((id, idx, arr) => {
                  const esInicio = id === "INICIO";
                  const visible =
                    esInicio ||
                    !editOcultasPestanas.includes(
                      id as PestanaMinisterioOcultableDto
                    );
                  return (
                    <li
                      key={id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                    >
                      <label className="flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={esInicio}
                          checked={visible}
                          onChange={(e) => {
                            if (esInicio) return;
                            const idOcultable =
                              id as PestanaMinisterioOcultableDto;
                            if (e.target.checked) {
                              setEditOcultasPestanas((prev) =>
                                prev.filter((x) => x !== idOcultable)
                              );
                            } else {
                              setEditOcultasPestanas((prev) =>
                                prev.includes(idOcultable)
                                  ? prev
                                  : [...prev, idOcultable]
                              );
                            }
                          }}
                          className="h-4 w-4 accent-[#005A70]"
                        />
                        <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {ETIQUETA_PESTANA_MINISTERIO[id]}
                          {esInicio ? " (fija)" : ""}
                        </span>
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => {
                            const fullIdx = editOrdenPestanas.indexOf(id);
                            const prevId = arr[idx - 1];
                            if (!prevId) return;
                            const prevFullIdx = editOrdenPestanas.indexOf(prevId);
                            setEditOrdenPestanas((prev) => {
                              const next = [...prev];
                              next[fullIdx] = prevId;
                              next[prevFullIdx] = id;
                              return next;
                            });
                          }}
                          aria-label={`Subir ${ETIQUETA_PESTANA_MINISTERIO[id]}`}
                          className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold text-[#1C1B18] hover:bg-[#F7F5F0] disabled:opacity-30 dark:border-[#2B2E2C] dark:text-[#F3F2EE]"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => {
                            const fullIdx = editOrdenPestanas.indexOf(id);
                            const nextId = arr[idx + 1];
                            if (!nextId) return;
                            const nextFullIdx = editOrdenPestanas.indexOf(nextId);
                            setEditOrdenPestanas((prev) => {
                              const next = [...prev];
                              next[fullIdx] = nextId;
                              next[nextFullIdx] = id;
                              return next;
                            });
                          }}
                          aria-label={`Bajar ${ETIQUETA_PESTANA_MINISTERIO[id]}`}
                          className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold text-[#1C1B18] hover:bg-[#F7F5F0] disabled:opacity-30 dark:border-[#2B2E2C] dark:text-[#F3F2EE]"
                        >
                          ↓
                        </button>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalEditarAbierto(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar Cambios"}
            </button>
          </div>
        </form>
      </BottomSheet>
      <BottomSheet
        open={modalNuevaClase}
        title="Nueva clase / subgrupo"
        subtitle={`Se creará dentro de ${detalle.nombre}.`}
        onClose={() => setModalNuevaClase(false)}
      >
        <form onSubmit={(e) => void manejarCrearClase(e)} className="space-y-4">
          {errorClase ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorClase}
            </p>
          ) : null}

          <div>
            <label
              htmlFor="clase-nombre"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Nombre de la clase *
            </label>
            <input
              id="clase-nombre"
              type="text"
              required
              value={claseNombre}
              onChange={(e) => setClaseNombre(e.target.value)}
              placeholder="Ej. Corderitos (3 a 5 años)"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="clase-desc"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Descripción (opcional)
            </label>
            <textarea
              id="clase-desc"
              rows={2}
              value={claseDescripcion}
              onChange={(e) => setClaseDescripcion(e.target.value)}
              placeholder="Breve detalle de la clase o grupo..."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="clase-edad-min"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Edad mínima
              </label>
              <input
                id="clase-edad-min"
                type="number"
                min={0}
                max={120}
                value={claseEdadMin}
                onChange={(e) => setClaseEdadMin(e.target.value)}
                placeholder="Ej. 6"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label
                htmlFor="clase-edad-max"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Edad máxima
              </label>
              <input
                id="clase-edad-max"
                type="number"
                min={0}
                max={120}
                value={claseEdadMax}
                onChange={(e) => setClaseEdadMax(e.target.value)}
                placeholder="Ej. 8"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base tabular-nums text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="clase-espacio"
              className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Aula / Espacio común
            </label>
            <select
              id="clase-espacio"
              value={claseEspacioId}
              onChange={(e) => setClaseEspacioId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Sin aula asignada</option>
              {(Array.isArray(espaciosComunes) ? espaciosComunes : []).map((ec) => (
                <option key={ec.id} value={ec.id}>
                  {ec.nombre}
                  {ec.capacidad ? ` (cap. ${ec.capacidad})` : ""}
                </option>
              ))}
              <option value="OTRO">Otro (lugar libre)</option>
            </select>
          </div>

          {claseEspacioId === "OTRO" ? (
            <div>
              <label
                htmlFor="clase-lugar-libre"
                className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]"
              >
                Nombre del lugar
              </label>
              <input
                id="clase-lugar-libre"
                type="text"
                value={claseLugarLibre}
                onChange={(e) => setClaseLugarLibre(e.target.value)}
                placeholder="Ej. Patio trasero, Aula Anexo..."
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          ) : null}

          <div>
            <label
              htmlFor="clase-umbral-ausencias"
              className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Aviso por ausencias consecutivas (opcional)
            </label>
            <select
              id="clase-umbral-ausencias"
              value={claseUmbralAusencias}
              onChange={(e) => setClaseUmbralAusencias(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none sm:text-sm dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Usar valor de la iglesia</option>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={String(n)}>
                  Avisar a las {n} ausencias consecutivas
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalNuevaClase(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoClase}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoClase ? "Creando..." : "Crear clase"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
