"use client";

import {
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  KeyRound,
  Mail,
  MoreHorizontal,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  UsersRound,
  X
} from "lucide-react";
import {
  FormEvent,
  KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { QRCodeSVG } from "qrcode.react";
import { createPortal } from "react-dom";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CodigoUnionIglesiaDto,
  CrearInvitacionSchema,
  InvitacionResumenDto,
  MinisterioWebItemDto,
  NivelAccesoMinisterioDto,
  PermisoMinisterioUsuarioDto,
  PersonaListaItemDto,
  ResetearPasswordUsuarioSchema,
  RolSistema,
  UsuarioSinIglesiaDto,
  VigenciaCodigoUnionDto
} from "../../shared/contracts";
import { ActionBottomSheet } from "../../components/mobile/ActionBottomSheet";
import {
  CompactFilterBar,
  type CompactFilterChip
} from "../../components/mobile/CompactFilterBar";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { formatearTiempoRelativoEs } from "../../shared/utils/relative-time";
import {
  compareSortable,
  nextSortState,
  SortableHeader,
  SortState
} from "../../shared/ui/SortableHeader";
import { useAuth } from "../auth/AuthContext";

interface UsuarioTablaItem {
  id: string;
  email: string;
  rol: string;
  activo: boolean;
  esAncianoOPastor: boolean;
  verTodosMinisterios: boolean;
  puedeModificarPersonas?: boolean;
  verTodasCelulas?: boolean;
  permisosMinisterios: PermisoMinisterioUsuarioDto[];
  proveedorAuth: string;
  personaId: string | null;
  creadoEn: string;
  enLinea?: boolean;
  lastSeenAt?: string | null;
  appActiva?: "SAMI" | "SAAC" | null;
}

type UsuarioSortKey = "email" | "rol" | "proveedor" | "activo";
type InvitacionSortKey = "email" | "rol" | "estado";
type TabUsuarios = "usuarios" | "invitaciones" | "codigos";

const ETIQUETA_ROL: Record<string, string> = {
  ADMIN_PASTOR: "Pastor / Administrador",
  ADMIN_SISTEMA: "Administrador de Sistema",
  PASTOR_ANCIANO: "Pastor / Anciano",
  LIDER_MINISTERIO: "Líder de Ministerio",
  SERVIDOR: "Servidor",
  MIEMBRO: "Miembro"
};

function badgeRolEstilo(rol: string): string {
  switch (rol) {
    case "ADMIN_PASTOR":
    case "PASTOR_ANCIANO":
      return "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]";
    case "ADMIN_SISTEMA":
      return "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#5B21B6]/25 dark:text-[#DDD6FE]";
    case "LIDER_MINISTERIO":
      return "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]";
    case "SERVIDOR":
      return "bg-[#F2EFE9] text-[#57534E] dark:bg-[#2A2D2B] dark:text-[#C8C4BC]";
    default:
      return "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#2A2D2B] dark:text-[#9E9B93]";
  }
}

function badgeEstadoInvitacion(estado: string): string {
  switch (estado) {
    case "PENDIENTE":
      return "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]";
    case "ACEPTADA":
      return "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]";
    case "REVOCADA":
      return "bg-[#FDECEC] text-[#B91C1C] dark:bg-[#B91C1C]/25 dark:text-[#FCA5A5]";
    default:
      return "bg-[#F2EFE9] text-[#6E6B63] dark:bg-[#2A2D2B] dark:text-[#9E9B93]";
  }
}

export function UsuariosInvitacionesView() {
  const { usuario: usuarioActual } = useAuth();
  const [iglesiaNombre, setIglesiaNombre] = useState("Iglesia Río de Vida");
  const [usuarios, setUsuarios] = useState<UsuarioTablaItem[]>([]);
  const [usuariosSinIglesia, setUsuariosSinIglesia] = useState<
    UsuarioSinIglesiaDto[]
  >([]);
  const [invitaciones, setInvitaciones] = useState<InvitacionResumenDto[]>([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [pageUsuarios, setPageUsuarios] = useState(1);
  const [pageSizeUsuarios, setPageSizeUsuarios] = useState(15);
  const [busquedaPersonaInv, setBusquedaPersonaInv] = useState("");

  const [cargando, setCargando] = useState(true);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  // Pestaña activa sincronizada con ?tab=
  const [tabActiva, setTabActiva] = useState<TabUsuarios>("usuarios");

  // Filtros y ordenamiento
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [rolFiltro, setRolFiltro] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState<"" | "ACTIVO" | "INACTIVO">(
    ""
  );
  const [consejeriaFiltro, setConsejeriaFiltro] = useState<"" | "CON" | "SIN">(
    ""
  );
  const [personaVinculoFiltro, setPersonaVinculoFiltro] = useState<
    "" | "CON" | "SIN"
  >("");
  const [filtrosUsuariosSheetAbierto, setFiltrosUsuariosSheetAbierto] =
    useState(false);
  const [estadoInvitacionFiltro, setEstadoInvitacionFiltro] = useState<
    "" | "PENDIENTE" | "ACEPTADA" | "REVOCADA"
  >("");
  const [sortUsuarios, setSortUsuarios] = useState<SortState<UsuarioSortKey>>({
    key: "email",
    dir: "asc"
  });
  const [sortInv, setSortInv] = useState<SortState<InvitacionSortKey>>({
    key: "email",
    dir: "asc"
  });

  // BottomSheet Invitar
  const [modalInvitarAbierto, setModalInvitarAbierto] = useState(false);
  const [emailInvitado, setEmailInvitado] = useState("");
  const [rolAsignado, setRolAsignado] = useState<RolSistema>(
    RolSistema.LIDER_MINISTERIO
  );
  const [personaIdOpcional, setPersonaIdOpcional] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<{
    mensaje: string;
    enlace?: string;
    token?: string;
  } | null>(null);
  const [errorForm, setErrorForm] = useState<string | null>(null);
  const [revocandoId, setRevocandoId] = useState<string | null>(null);

  // Modales de Administración de Usuario (Rol, Clave, Estado)
  const [usuarioEditandoRol, setUsuarioEditandoRol] =
    useState<UsuarioTablaItem | null>(null);
  const [nuevoRolEdit, setNuevoRolEdit] = useState<RolSistema>(
    RolSistema.SERVIDOR
  );
  const [nuevoEsAnciano, setNuevoEsAnciano] = useState(false);
  const [guardandoRol, setGuardandoRol] = useState(false);

  const [usuarioResetClave, setUsuarioResetClave] =
    useState<UsuarioTablaItem | null>(null);
  const [nuevaClave, setNuevaClave] = useState("");
  const [errorClave, setErrorClave] = useState<string | null>(null);
  const [guardandoClave, setGuardandoClave] = useState(false);
  const [cambiandoEstadoId, setCambiandoEstadoId] = useState<string | null>(
    null
  );
  const [usuarioAEliminar, setUsuarioAEliminar] =
    useState<UsuarioTablaItem | null>(null);
  const [eliminandoUsuario, setEliminandoUsuario] = useState(false);
  const [errorEliminarUsuario, setErrorEliminarUsuario] = useState<{
    mensaje: string;
    esConflictoHistorial: boolean;
  } | null>(null);

  // Modal Permisos / Ministerios por usuario
  const [usuarioPermisos, setUsuarioPermisos] =
    useState<UsuarioTablaItem | null>(null);
  const [permVerTodos, setPermVerTodos] = useState(false);
  const [permModificarPersonas, setPermModificarPersonas] = useState(false);
  const [permVerTodasCelulas, setPermVerTodasCelulas] = useState(false);
  const [permMapa, setPermMapa] = useState<
    Record<string, "" | NivelAccesoMinisterioDto>
  >({});
  const [guardandoPermisos, setGuardandoPermisos] = useState(false);

  // Códigos de Unión Temporal (Talleres)
  const [codigosUnion, setCodigosUnion] = useState<CodigoUnionIglesiaDto[]>([]);
  const [cuVigencia, setCuVigencia] = useState<VigenciaCodigoUnionDto>("24h");
  const [cuMaxUsos, setCuMaxUsos] = useState("");
  const [cuRequiereAprob, setCuRequiereAprob] = useState(false);
  const [generandoCodigo, setGenerandoCodigo] = useState(false);
  const [codigoQrAmpliado, setCodigoQrAmpliado] =
    useState<CodigoUnionIglesiaDto | null>(null);
  const [enlaceQrCopiado, setEnlaceQrCopiado] = useState(false);
  const [copiadoCodigoId, setCopiadoCodigoId] = useState<string | null>(null);
  const [modalNuevoCodigoAbierto, setModalNuevoCodigoAbierto] = useState(false);
  const [codigoAccionMobile, setCodigoAccionMobile] =
    useState<CodigoUnionIglesiaDto | null>(null);
  const [pageCodigos, setPageCodigos] = useState(1);
  const PAGE_SIZE_CODIGOS = 10;

  const cargarPanel = useCallback(async () => {
    setCargando(true);
    setErrorGeneral(null);
    try {
      const [panel, resPersonas, resMinisterios, resCodigos] = await Promise.all([
        samiWebApi.obtenerPanelUsuariosEInvitaciones(),
        samiWebApi.listarPersonas().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarCodigosUnion().catch(() => [])
      ]);
      setCodigosUnion(resCodigos);
      if (panel.iglesia?.nombre) {
        setIglesiaNombre(panel.iglesia.nombre);
      }
      setUsuarios(panel.usuarios);
      setUsuariosSinIglesia(panel.usuariosSinIglesia ?? []);
      setInvitaciones(panel.invitaciones);
      setPersonas(
        [...resPersonas.items].sort((a, b) =>
          a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
        )
      );
      setMinisterios(resMinisterios.items);
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el panel de usuarios e invitaciones."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  const [menuGestion, setMenuGestion] = useState<{
    usuario: UsuarioTablaItem;
    top: number;
    left: number;
    openUpward: boolean;
  } | null>(null);
  const menuPortalRef = useRef<HTMLDivElement | null>(null);
  const [busquedaPermMin, setBusquedaPermMin] = useState("");
  const [soloAsignadosPermMin, setSoloAsignadosPermMin] = useState(false);

  useEffect(() => {
    if (!menuGestion) return;
    function cerrarMenu(e: MouseEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-usuario-menu]")) return;
      setMenuGestion(null);
    }
    function cerrarConEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuGestion(null);
    }
    function cerrarEnScrollOResize() {
      setMenuGestion(null);
    }
    document.addEventListener("mousedown", cerrarMenu);
    document.addEventListener("keydown", cerrarConEsc);
    window.addEventListener("scroll", cerrarEnScrollOResize, true);
    window.addEventListener("resize", cerrarEnScrollOResize);
    return () => {
      document.removeEventListener("mousedown", cerrarMenu);
      document.removeEventListener("keydown", cerrarConEsc);
      window.removeEventListener("scroll", cerrarEnScrollOResize, true);
      window.removeEventListener("resize", cerrarEnScrollOResize);
    };
  }, [menuGestion]);

  useEffect(() => {
    if (!menuGestion) return;
    const frame = window.requestAnimationFrame(() => {
      const firstItem = menuPortalRef.current?.querySelector<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      );
      firstItem?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [menuGestion]);

  function alternarMenuGestion(
    u: UsuarioTablaItem,
    triggerEl: HTMLButtonElement
  ) {
    if (menuGestion?.usuario.id === u.id) {
      setMenuGestion(null);
      return;
    }
    const rect = triggerEl.getBoundingClientRect();
    const menuWidth = 232;
    const estimatedHeight = 232;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );
    const top = openUpward ? rect.top - 6 : rect.bottom + 6;
    setMenuGestion({ usuario: u, top, left, openUpward });
  }

  function manejarTecladoMenu(e: ReactKeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuPortalRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      ) ?? []
    );
    if (items.length === 0) return;
    const idxActual = items.indexOf(
      document.activeElement as HTMLButtonElement
    );
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idxActual + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idxActual - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  function abrirModalPermisos(u: UsuarioTablaItem) {
    setUsuarioPermisos(u);
    setPermVerTodos(u.verTodosMinisterios);
    setPermModificarPersonas(Boolean(u.puedeModificarPersonas));
    setPermVerTodasCelulas(Boolean(u.verTodasCelulas));
    setBusquedaPermMin("");
    setSoloAsignadosPermMin(false);
    const mapa: Record<string, "" | NivelAccesoMinisterioDto> = {};
    for (const p of u.permisosMinisterios) {
      mapa[p.ministerioId] = p.nivelAcceso;
    }
    setPermMapa(mapa);
  }

  async function manejarGuardarPermisos(e: FormEvent) {
    e.preventDefault();
    if (!usuarioPermisos) return;
    setGuardandoPermisos(true);
    setErrorGeneral(null);
    try {
      const permisosMinisterios = Object.entries(permMapa)
        .filter(([, nivel]) => nivel === "GESTION" || nivel === "SOLO_LECTURA")
        .map(([ministerioId, nivelAcceso]) => ({
          ministerioId,
          nivelAcceso: nivelAcceso as NivelAccesoMinisterioDto
        }));
      const res = await samiWebApi.actualizarPermisosUsuario(
        usuarioPermisos.id,
        {
          verTodosMinisterios: permVerTodos,
          puedeModificarPersonas: permModificarPersonas,
          verTodasCelulas: permVerTodasCelulas,
          permisosMinisterios
        }
      );
      setUsuarioPermisos(null);
      setConfirmacion({ mensaje: res.mensaje });
      await cargarPanel();
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar los permisos del usuario."
      );
    } finally {
      setGuardandoPermisos(false);
    }
  }

  useEffect(() => {
    void cargarPanel();
  }, [cargarPanel]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (
      tabParam === "usuarios" ||
      tabParam === "invitaciones" ||
      tabParam === "codigos"
    ) {
      setTabActiva(tabParam);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setBusquedaDebounced(busqueda);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [busqueda]);

  const cambiarTab = useCallback((nuevaTab: TabUsuarios) => {
    setTabActiva(nuevaTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nuevaTab);
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  const mapaPersonasPorId = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of personas) {
      map.set(p.id, `${p.nombre} ${p.apellido}`.trim());
    }
    return map;
  }, [personas]);

  const hayFiltrosUsuariosActivos = Boolean(
    busqueda.trim() ||
      rolFiltro ||
      estadoFiltro ||
      consejeriaFiltro ||
      personaVinculoFiltro
  );

  const filtrosUsuariosSheetCount =
    (estadoFiltro ? 1 : 0) +
    (rolFiltro ? 1 : 0) +
    (consejeriaFiltro ? 1 : 0) +
    (personaVinculoFiltro ? 1 : 0);

  const chipsUsuariosActivos = useMemo<CompactFilterChip[]>(() => {
    const lista: CompactFilterChip[] = [];
    if (estadoFiltro) {
      lista.push({
        id: "estado",
        label: estadoFiltro === "ACTIVO" ? "Activos" : "Inactivos",
        active: true,
        removable: true,
        onClick: () => {
          setEstadoFiltro("");
          setPageUsuarios(1);
        }
      });
    }
    if (rolFiltro) {
      lista.push({
        id: "rol",
        label: ETIQUETA_ROL[rolFiltro] ?? rolFiltro,
        active: true,
        removable: true,
        onClick: () => {
          setRolFiltro("");
          setPageUsuarios(1);
        }
      });
    }
    if (consejeriaFiltro) {
      lista.push({
        id: "consejeria",
        label:
          consejeriaFiltro === "CON" ? "Con Consejería" : "Sin Consejería",
        active: true,
        removable: true,
        onClick: () => {
          setConsejeriaFiltro("");
          setPageUsuarios(1);
        }
      });
    }
    if (personaVinculoFiltro) {
      lista.push({
        id: "persona",
        label:
          personaVinculoFiltro === "CON" ? "Con persona" : "Sin persona",
        active: true,
        removable: true,
        onClick: () => {
          setPersonaVinculoFiltro("");
          setPageUsuarios(1);
        }
      });
    }
    return lista;
  }, [estadoFiltro, rolFiltro, consejeriaFiltro, personaVinculoFiltro]);

  function limpiarFiltrosUsuarios() {
    setBusqueda("");
    setBusquedaDebounced("");
    setRolFiltro("");
    setEstadoFiltro("");
    setConsejeriaFiltro("");
    setPersonaVinculoFiltro("");
    setPageUsuarios(1);
  }

  const usuariosFiltrados = useMemo(() => {
    const q = busquedaDebounced.trim().toLowerCase();
    const lista = usuarios.filter((u) => {
      if (rolFiltro && u.rol !== rolFiltro) return false;
      if (estadoFiltro === "ACTIVO" && !u.activo) return false;
      if (estadoFiltro === "INACTIVO" && u.activo) return false;
      if (consejeriaFiltro === "CON" && !u.esAncianoOPastor) return false;
      if (consejeriaFiltro === "SIN" && u.esAncianoOPastor) return false;
      if (personaVinculoFiltro === "CON" && !u.personaId) return false;
      if (personaVinculoFiltro === "SIN" && u.personaId) return false;
      if (!q) return true;
      const nombrePersona = u.personaId
        ? (mapaPersonasPorId.get(u.personaId) ?? "")
        : "";
      return (
        u.email.toLowerCase().includes(q) ||
        (ETIQUETA_ROL[u.rol] ?? u.rol).toLowerCase().includes(q) ||
        (nombrePersona ? coincideTextoNormalizado(nombrePersona, q) : false)
      );
    });
    return [...lista].sort((a, b) => {
      switch (sortUsuarios.key) {
        case "email":
          return compareSortable(a.email, b.email, sortUsuarios.dir);
        case "rol":
          return compareSortable(
            ETIQUETA_ROL[a.rol] ?? a.rol,
            ETIQUETA_ROL[b.rol] ?? b.rol,
            sortUsuarios.dir
          );
        case "proveedor":
          return compareSortable(
            a.proveedorAuth,
            b.proveedorAuth,
            sortUsuarios.dir
          );
        case "activo":
          return compareSortable(a.activo, b.activo, sortUsuarios.dir);
      }
    });
  }, [
    usuarios,
    busquedaDebounced,
    rolFiltro,
    estadoFiltro,
    consejeriaFiltro,
    personaVinculoFiltro,
    mapaPersonasPorId,
    sortUsuarios
  ]);

  const invitacionesFiltradas = useMemo(() => {
    const q = busquedaDebounced.trim().toLowerCase();
    const lista = invitaciones.filter((inv) => {
      if (rolFiltro && inv.rolAsignado !== rolFiltro) return false;
      if (estadoInvitacionFiltro && inv.estado !== estadoInvitacionFiltro) {
        return false;
      }
      if (!q) return true;
      return (
        inv.emailInvitado.toLowerCase().includes(q) ||
        inv.token.toLowerCase().includes(q)
      );
    });
    return [...lista].sort((a, b) => {
      switch (sortInv.key) {
        case "email":
          return compareSortable(a.emailInvitado, b.emailInvitado, sortInv.dir);
        case "rol":
          return compareSortable(
            ETIQUETA_ROL[a.rolAsignado] ?? a.rolAsignado,
            ETIQUETA_ROL[b.rolAsignado] ?? b.rolAsignado,
            sortInv.dir
          );
        case "estado":
          return compareSortable(a.estado, b.estado, sortInv.dir);
      }
    });
  }, [
    invitaciones,
    busquedaDebounced,
    rolFiltro,
    estadoInvitacionFiltro,
    sortInv
  ]);

  async function manejarCrearInvitacion(e: FormEvent) {
    e.preventDefault();
    setErrorForm(null);
    setConfirmacion(null);

    const validacion = CrearInvitacionSchema.safeParse({
      emailInvitado,
      rolAsignado,
      personaIdOpcional: personaIdOpcional || null
    });

    if (!validacion.success) {
      setErrorForm(
        validacion.error.issues[0]?.message ??
          "Revisá los datos de la invitación."
      );
      return;
    }

    setEnviando(true);
    try {
      const creada = await samiWebApi.crearInvitacion(validacion.data);
      setEmailInvitado("");
      setPersonaIdOpcional("");
      setModalInvitarAbierto(false);
      setConfirmacion({
        mensaje: `¡Invitación enviada a ${creada.emailInvitado}! También podés compartirle el enlace directo o el código.`,
        enlace: creada.enlaceAceptacion,
        token: creada.token
      });
      await cargarPanel();
    } catch (err) {
      setErrorForm(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la invitación."
      );
    } finally {
      setEnviando(false);
    }
  }

  async function manejarRevocar(inv: InvitacionResumenDto) {
    setRevocandoId(inv.id);
    try {
      await samiWebApi.revocarInvitacion(inv.id);
      await cargarPanel();
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar la invitación."
      );
    } finally {
      setRevocandoId(null);
    }
  }

  async function manejarGuardarRol(e: FormEvent) {
    e.preventDefault();
    if (!usuarioEditandoRol) return;
    setGuardandoRol(true);
    setErrorGeneral(null);
    try {
      const res = await samiWebApi.actualizarRolUsuario(usuarioEditandoRol.id, {
        rol: nuevoRolEdit,
        esAncianoOPastor: nuevoEsAnciano
      });
      setUsuarioEditandoRol(null);
      setConfirmacion({ mensaje: res.mensaje });
      await cargarPanel();
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar los permisos del usuario."
      );
    } finally {
      setGuardandoRol(false);
    }
  }

  async function manejarResetearClave(e: FormEvent) {
    e.preventDefault();
    if (!usuarioResetClave) return;
    setErrorClave(null);

    const validacion = ResetearPasswordUsuarioSchema.safeParse({
      nuevaPassword: nuevaClave
    });
    if (!validacion.success) {
      setErrorClave(
        validacion.error.issues[0]?.message ??
          "La contraseña debe tener al menos 8 caracteres."
      );
      return;
    }

    setGuardandoClave(true);
    try {
      const res = await samiWebApi.resetearPasswordUsuario(
        usuarioResetClave.id,
        validacion.data.nuevaPassword
      );
      setUsuarioResetClave(null);
      setNuevaClave("");
      setConfirmacion({ mensaje: res.mensaje });
    } catch (err) {
      setErrorClave(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos resetear la contraseña."
      );
    } finally {
      setGuardandoClave(false);
    }
  }

  async function manejarCambiarEstado(u: UsuarioTablaItem) {
    setCambiandoEstadoId(u.id);
    setErrorGeneral(null);
    try {
      const res = await samiWebApi.cambiarEstadoUsuario(u.id, !u.activo);
      setConfirmacion({ mensaje: res.mensaje });
      await cargarPanel();
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cambiar el estado del usuario."
      );
    } finally {
      setCambiandoEstadoId(null);
    }
  }

  async function manejarEliminarUsuarioConfirmado() {
    if (!usuarioAEliminar || eliminandoUsuario) return;
    setEliminandoUsuario(true);
    setErrorEliminarUsuario(null);
    try {
      const res = await samiWebApi.eliminarUsuario(usuarioAEliminar.id);
      setUsuarioAEliminar(null);
      setConfirmacion({ mensaje: res.mensaje });
      await cargarPanel();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setErrorEliminarUsuario({
          mensaje: err.message,
          esConflictoHistorial: err.statusCode === 409
        });
      } else {
        setErrorEliminarUsuario({
          mensaje: "No pudimos eliminar el usuario en este momento.",
          esConflictoHistorial: false
        });
      }
    } finally {
      setEliminandoUsuario(false);
    }
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <SwipeableTabPager
        activeTabId={tabActiva}
        onTabChange={(id) => cambiarTab(id as TabUsuarios)}
        ariaLabel="Secciones de administración de usuarios"
        headerSlot={
          <div className="space-y-3 pb-1 md:space-y-4 md:pb-2">
            {/* Encabezado estilo SAAC */}
            <header className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center sm:gap-3">
              <div className="hidden sm:block">
                <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                  Administración de Usuarios e Invitaciones
                </h1>
                <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
                  {iglesiaNombre} · Gestión de cuentas, roles, claves y estado de
                  acceso.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setErrorForm(null);
                  setModalInvitarAbierto(true);
                }}
                className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] sm:min-h-[46px] sm:w-auto sm:px-5 sm:text-base"
              >
                <UserPlus aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                <span>Nuevo Usuario / Invitar</span>
              </button>
            </header>

            {errorGeneral ? (
              <div
                role="alert"
                className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4] sm:p-4 sm:text-base"
              >
                {errorGeneral}
              </div>
            ) : null}

            {confirmacion ? (
              <div
                role="status"
                className="space-y-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-3.5 text-sm text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF] sm:p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold sm:text-base">
                    <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                    <span>{confirmacion.mensaje}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setConfirmacion(null)}
                    className="rounded-lg px-2 py-1 text-xs font-semibold hover:bg-white/50 dark:hover:bg-white/10"
                  >
                    Cerrar
                  </button>
                </div>
                {confirmacion.token ? (
                  <p className="break-all">
                    <strong>Código:</strong> <code>{confirmacion.token}</code>
                  </p>
                ) : null}
                {confirmacion.enlace ? (
                  <p className="break-all">
                    <strong>Enlace directo:</strong> <code>{confirmacion.enlace}</code>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        }
        tabs={[
          {
            id: "usuarios",
            label: "Usuarios",
            badgeCount: usuarios.length,
            icon: <UsersRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />,
            render: () => (
              <div className="space-y-3 md:space-y-5">
                {/* Barra compacta móvil (< md) */}
                <div className="md:hidden">
                  <CompactFilterBar
                    searchValue={busqueda}
                    onSearchChange={(val) => {
                      setBusqueda(val);
                      setPageUsuarios(1);
                    }}
                    searchPlaceholder="Buscar por correo o nombre..."
                    searchAriaLabel="Buscar usuario por correo o nombre"
                    filterCount={filtrosUsuariosSheetCount}
                    onOpenFilters={() => setFiltrosUsuariosSheetAbierto(true)}
                    chips={chipsUsuariosActivos.length > 0 ? chipsUsuariosActivos : undefined}
                  />
                </div>

                {/* Barra de filtros combinables estilo SAAC (desktop) */}
                <section className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C] dark:text-[#9E9B93]"
                  />
                  <label htmlFor="usuarios-busqueda" className="sr-only">
                    Buscar usuario por correo o nombre
                  </label>
                  <input
                    id="usuarios-busqueda"
                    type="text"
                    value={busqueda}
                    onChange={(e) => {
                      setBusqueda(e.target.value);
                      setPageUsuarios(1);
                    }}
                    placeholder="Buscar por correo o nombre..."
                    className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#8E8A82] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
                  />
                </div>

                {hayFiltrosUsuariosActivos ? (
                  <button
                    type="button"
                    onClick={limpiarFiltrosUsuarios}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                    <span>Limpiar filtros</span>
                  </button>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  aria-label="Filtrar por estado"
                  value={estadoFiltro}
                  onChange={(e) => {
                    setEstadoFiltro(
                      e.target.value as "" | "ACTIVO" | "INACTIVO"
                    );
                    setPageUsuarios(1);
                  }}
                  className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Estado: Todos</option>
                  <option value="ACTIVO">Activos</option>
                  <option value="INACTIVO">Inactivos</option>
                </select>

                <select
                  aria-label="Filtrar por rol"
                  value={rolFiltro}
                  onChange={(e) => {
                    setRolFiltro(e.target.value);
                    setPageUsuarios(1);
                  }}
                  className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Todos los roles</option>
                  <option value={RolSistema.ADMIN_PASTOR}>
                    Pastor / Administrador
                  </option>
                  <option value={RolSistema.PASTOR_ANCIANO}>
                    Pastor / Anciano
                  </option>
                  <option value={RolSistema.ADMIN_SISTEMA}>
                    Administrador de Sistema
                  </option>
                  <option value={RolSistema.LIDER_MINISTERIO}>
                    Líder de Ministerio
                  </option>
                  <option value={RolSistema.SERVIDOR}>Servidor</option>
                  <option value={RolSistema.MIEMBRO}>Miembro</option>
                </select>

                <select
                  aria-label="Filtrar por permiso de Consejería"
                  value={consejeriaFiltro}
                  onChange={(e) => {
                    setConsejeriaFiltro(e.target.value as "" | "CON" | "SIN");
                    setPageUsuarios(1);
                  }}
                  className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Consejería: Todos</option>
                  <option value="CON">Con Consejería</option>
                  <option value="SIN">Sin Consejería</option>
                </select>

                <select
                  aria-label="Filtrar por vínculo de persona"
                  value={personaVinculoFiltro}
                  onChange={(e) => {
                    setPersonaVinculoFiltro(
                      e.target.value as "" | "CON" | "SIN"
                    );
                    setPageUsuarios(1);
                  }}
                  className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="">Persona: Todos</option>
                  <option value="CON">Con persona asociada</option>
                  <option value="SIN">Sin persona asociada</option>
                </select>
              </div>
            </div>
          </section>

      {/* Tabla principal de Usuarios estilo SAAC */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex items-center justify-between border-b border-[#EFECE6] px-5 py-4 dark:border-[#2B2E2C]">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Usuarios de la Congregación ({usuariosFiltrados.length})
            </h2>
            <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
              Podés modificar roles, resetear contraseñas o activar/desactivar
              cuentas.
            </p>
          </div>
        </div>

        {cargando ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Cargando usuarios...
          </p>
        ) : usuariosFiltrados.length === 0 ? (
          <div className="flex flex-col items-start gap-3 p-6">
            <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
              No hay usuarios que coincidan con los filtros seleccionados.
            </p>
            {hayFiltrosUsuariosActivos ? (
              <button
                type="button"
                onClick={limpiarFiltrosUsuarios}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar filtros</span>
              </button>
            ) : null}
          </div>
        ) : (
          <>
            {/* Vista móvil compacta con botón desplegable "Gestionar ▾" */}
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
              {usuariosFiltrados
                .slice(
                  (pageUsuarios - 1) * pageSizeUsuarios,
                  pageUsuarios * pageSizeUsuarios
                )
                .map((u) => {
                  const esYo = usuarioActual?.id === u.id;
                  const menuAbierto = menuGestion?.usuario.id === u.id;
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2.5 p-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 truncate text-[15.5px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                          {usuarioActual?.esSuperAdmin && u.enLinea ? (
                            <span
                              className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                              aria-label="En línea"
                            />
                          ) : null}
                          <span className="truncate">{u.email}</span>
                          {esYo ? (
                            <span className="shrink-0 text-xs font-medium text-[#78746C]">
                              (Vos)
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${badgeRolEstilo(u.rol)}`}
                          >
                            {ETIQUETA_ROL[u.rol] ?? u.rol}
                          </span>
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                              u.activo
                                ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                                : "bg-[#FDECEC] text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                            }`}
                          >
                            {u.activo ? "Activo" : "Inactivo"}
                          </span>
                          {usuarioActual?.esSuperAdmin && u.enLinea ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              En línea{u.appActiva ? ` · ${u.appActiva}` : ""}
                            </span>
                          ) : usuarioActual?.esSuperAdmin && u.lastSeenAt ? (
                            <span className="text-[11px] tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                              {formatearTiempoRelativoEs(u.lastSeenAt)}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div data-usuario-menu className="shrink-0">
                        <button
                          type="button"
                          aria-haspopup="menu"
                          aria-expanded={menuAbierto}
                          aria-label="Gestionar usuario"
                          onClick={(e) =>
                            alternarMenuGestion(u, e.currentTarget)
                          }
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-sm font-semibold text-[#1C1B18] transition active:bg-[#EAE6DE] sm:min-h-[44px] sm:px-3 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                        >
                          <MoreHorizontal
                            aria-hidden="true"
                            className="h-4 w-4 sm:hidden"
                          />
                          <span className="hidden sm:inline">Gestionar</span>
                          <ChevronDown
                            aria-hidden="true"
                            className={`hidden h-4 w-4 text-[#6E6B63] transition-transform sm:inline dark:text-[#9E9B93] ${
                              menuAbierto ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Vista escritorio: tabla */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                    <th scope="col" className="px-5 py-3">
                      <SortableHeader
                        label="Usuario"
                        sortKey="email"
                        currentSort={sortUsuarios}
                        onSort={(k) =>
                          setSortUsuarios((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">
                      <SortableHeader
                        label="Permisos / Roles"
                        sortKey="rol"
                        currentSort={sortUsuarios}
                        onSort={(k) =>
                          setSortUsuarios((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">
                      <SortableHeader
                        label="Acceso"
                        sortKey="proveedor"
                        currentSort={sortUsuarios}
                        onSort={(k) =>
                          setSortUsuarios((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">
                      <SortableHeader
                        label="Estado"
                        sortKey="activo"
                        currentSort={sortUsuarios}
                        onSort={(k) =>
                          setSortUsuarios((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {usuariosFiltrados
                    .slice(
                      (pageUsuarios - 1) * pageSizeUsuarios,
                      pageUsuarios * pageSizeUsuarios
                    )
                    .map((u) => {
                      const esYo = usuarioActual?.id === u.id;
                      return (
                        <tr
                          key={u.id}
                          className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                        >
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap items-center gap-2">
                              {usuarioActual?.esSuperAdmin && u.enLinea ? (
                                <span
                                  className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500"
                                  aria-label="En línea"
                                />
                              ) : null}
                              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                {u.email}
                                {esYo ? (
                                  <span className="ml-2 text-xs font-medium text-[#78746C]">
                                    (Vos)
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            {usuarioActual?.esSuperAdmin && u.enLinea ? (
                              <p className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                En línea{u.appActiva ? ` · ${u.appActiva}` : ""}
                              </p>
                            ) : usuarioActual?.esSuperAdmin && u.lastSeenAt ? (
                              <p className="mt-0.5 text-xs tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                                {formatearTiempoRelativoEs(u.lastSeenAt)}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeRolEstilo(u.rol)}`}
                              >
                                {ETIQUETA_ROL[u.rol] ?? u.rol}
                              </span>
                              {u.esAncianoOPastor ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                                  <ShieldCheck
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                  />
                                  <span>Consejería</span>
                                </span>
                              ) : null}
                          {u.rol !== "ADMIN_PASTOR" && u.puedeModificarPersonas ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                              <span>Modifica personas</span>
                            </span>
                          ) : null}
                          {u.rol !== "ADMIN_PASTOR" && u.verTodasCelulas ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                              <Eye aria-hidden="true" className="h-3 w-3" />
                              <span>Vista: Células</span>
                            </span>
                          ) : null}
                          {u.rol !== "ADMIN_PASTOR" && u.verTodosMinisterios ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                              <Eye aria-hidden="true" className="h-3 w-3" />
                              <span>Vista: Todos los ministerios</span>
                            </span>
                          ) : null}
                          {u.rol !== "ADMIN_PASTOR"
                            ? u.permisosMinisterios.map((pm) => (
                                <span
                                  key={pm.ministerioId}
                                  className="inline-flex items-center gap-1 rounded-full bg-[#F5F3EE] px-2 py-0.5 text-[11px] font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                                >
                                  <span>{pm.ministerioNombre ?? "Ministerio"}</span>
                                  <span className="opacity-70">
                                    · {pm.nivelAcceso === "GESTION" ? "Gestión" : "Vista"}
                                  </span>
                                </span>
                              ))
                            : null}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        {u.proveedorAuth === "GOOGLE"
                          ? "Google OAuth"
                          : "Correo y clave"}
                      </td>
                      <td className="px-4 py-3.5">
                        {u.activo ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-[#005A70] dark:bg-[#7DD3DF]"
                            />
                            <span>Activo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]">
                            <span
                              aria-hidden="true"
                              className="h-1.5 w-1.5 rounded-full bg-[#B91C1C]"
                            />
                            <span>Inactivo</span>
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div data-usuario-menu className="inline-flex justify-end">
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={menuGestion?.usuario.id === u.id}
                            onClick={(e) =>
                              alternarMenuGestion(u, e.currentTarget)
                            }
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] shadow-saac transition hover:bg-[#F5F3EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
                          >
                            <span>Gestionar</span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-4 w-4 text-[#6E6B63] transition-transform dark:text-[#9E9B93] ${
                                menuGestion?.usuario.id === u.id
                                  ? "rotate-180"
                                  : ""
                              }`}
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>

            <PaginationBar
              totalItems={usuariosFiltrados.length}
              page={pageUsuarios}
              pageSize={pageSizeUsuarios}
              pageSizeOptions={[10, 15, 30, 50]}
              itemLabel="usuarios"
              onPageChange={setPageUsuarios}
              onPageSizeChange={setPageSizeUsuarios}
            />
          </>
        )}
      </section>
              </div>
            )
          },
          {
            id: "invitaciones",
            label: "Invitaciones",
            badgeCount: invitaciones.length,
            icon: <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />,
            render: () => (
      <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col justify-between gap-3 border-b border-[#EFECE6] px-5 py-4 sm:flex-row sm:items-center dark:border-[#2B2E2C]">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Invitaciones ({invitacionesFiltradas.length})
            </h2>
            <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
              Historial de invitaciones emitidas y control inmediato de
              revocación.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filtrar invitaciones por estado"
              value={estadoInvitacionFiltro}
              onChange={(e) =>
                setEstadoInvitacionFiltro(
                  e.target.value as "" | "PENDIENTE" | "ACEPTADA" | "REVOCADA"
                )
              }
              className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Estado: Todas</option>
              <option value="PENDIENTE">Pendientes</option>
              <option value="ACEPTADA">Aceptadas</option>
              <option value="REVOCADA">Revocadas</option>
            </select>
          </div>
        </div>

        {cargando ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Cargando invitaciones...
          </p>
        ) : invitacionesFiltradas.length === 0 ? (
          <p className="p-6 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Aún no hay invitaciones registradas para este criterio.
          </p>
        ) : (
          <>
            {/* Vista móvil compacta de invitaciones */}
            <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
              {invitacionesFiltradas.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-start justify-between gap-2 p-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {inv.emailInvitado}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeRolEstilo(inv.rolAsignado)}`}
                      >
                        {ETIQUETA_ROL[inv.rolAsignado] ?? inv.rolAsignado}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeEstadoInvitacion(inv.estado)}`}
                      >
                        {inv.estado}
                      </span>
                    </div>
                    <code className="mt-1 hidden rounded bg-[#F2EFE9] px-1.5 py-0.5 text-[11px] text-[#57534E] sm:inline-block dark:bg-[#242725] dark:text-[#C8C4BC]">
                      {inv.token}
                    </code>
                  </div>
                  {inv.estado === "PENDIENTE" ? (
                    <button
                      type="button"
                      disabled={revocandoId === inv.id}
                      onClick={() => void manejarRevocar(inv)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#B91C1C]"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Revocar</span>
                    </button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                    <th scope="col" className="px-5 py-3">
                      <SortableHeader
                        label="Correo Invitado"
                        sortKey="email"
                        currentSort={sortInv}
                        onSort={(k) =>
                          setSortInv((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th scope="col" className="px-4 py-3">
                      <SortableHeader
                        label="Rol Asignado"
                        sortKey="rol"
                        currentSort={sortInv}
                        onSort={(k) =>
                          setSortInv((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                    >
                      Código
                    </th>
                    <th scope="col" className="px-4 py-3">
                      <SortableHeader
                        label="Estado"
                        sortKey="estado"
                        currentSort={sortInv}
                        onSort={(k) =>
                          setSortInv((prev) => nextSortState(prev, k))
                        }
                      />
                    </th>
                    <th
                      scope="col"
                      className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                    >
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {invitacionesFiltradas.map((inv) => (
                    <tr
                      key={inv.id}
                      className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                    >
                      <td className="px-5 py-3.5 text-base font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {inv.emailInvitado}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeRolEstilo(inv.rolAsignado)}`}
                        >
                          {ETIQUETA_ROL[inv.rolAsignado] ?? inv.rolAsignado}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <code className="rounded-lg bg-[#F2EFE9] px-2 py-1 text-xs text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                          {inv.token}
                        </code>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeEstadoInvitacion(inv.estado)}`}
                        >
                          {inv.estado}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inv.estado === "PENDIENTE" ? (
                          <button
                            type="button"
                            disabled={revocandoId === inv.id}
                            onClick={() => void manejarRevocar(inv)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                          >
                            <X aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>
                              {revocandoId === inv.id
                                ? "Revocando..."
                                : "Revocar"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-sm text-[#78746C] dark:text-[#9E9B93]">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
            )
          },
          {
            id: "codigos",
            label: "Códigos temporales",
            badgeCount: codigosUnion.length,
            icon: <QrCode className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />,
            render: () => {
              const totalPagCodigos = Math.max(
                1,
                Math.ceil(codigosUnion.length / PAGE_SIZE_CODIGOS)
              );
              const pagCodigosActual = Math.min(pageCodigos, totalPagCodigos);
              const startCod = (pagCodigosActual - 1) * PAGE_SIZE_CODIGOS;
              const codigosPaginados = codigosUnion.slice(
                startCod,
                startCod + PAGE_SIZE_CODIGOS
              );

              return (
      <section className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 shadow-none sm:p-6 md:rounded-2xl md:p-5 md:shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        {/* Cabecera compacta móvil */}
        <div className="mb-3 flex items-center justify-between gap-2 md:hidden">
          <h2 className="truncate text-[15px] font-semibold tabular-nums text-[var(--text)]">
            Códigos Temporales ({codigosUnion.length})
          </h2>
          <button
            type="button"
            onClick={() => setModalNuevoCodigoAbierto(true)}
            className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[#005A70] px-3.5 text-[13px] font-semibold text-white"
          >
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Nuevo código</span>
          </button>
        </div>

        <div className="mb-4 hidden flex-col justify-between gap-2 sm:flex-row sm:items-center md:flex">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <QrCode className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
              <span>Código de Unión Temporal (Talleres)</span>
            </h2>
            <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              Generá un código o enlace directo temporal para que varios servidores se unan sin invitación individual.
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setGenerandoCodigo(true);
            try {
              await samiWebApi.crearCodigoUnion({
                vigencia: cuVigencia,
                maxUsos: cuMaxUsos.trim() ? Number(cuMaxUsos) : null,
                requiereAprobacion: cuRequiereAprob
              });
              setCuMaxUsos("");
              await cargarPanel();
            } catch (err) {
              setErrorGeneral(
                err instanceof ApiClientError
                  ? err.message
                  : "No pudimos generar el código de unión."
              );
            } finally {
              setGenerandoCodigo(false);
            }
          }}
          className="mb-4 hidden flex-wrap items-end gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 md:flex dark:border-[#2B2E2C] dark:bg-[#242725]/60"
        >
          <div>
            <label
              htmlFor="cu-vigencia"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Vigencia
            </label>
            <select
              id="cu-vigencia"
              value={cuVigencia}
              onChange={(e) =>
                setCuVigencia(e.target.value as VigenciaCodigoUnionDto)
              }
              className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <option value="2h">2 horas</option>
              <option value="24h">24 horas</option>
              <option value="7d">7 días</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cu-max-usos"
              className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Límite de usos (opc.)
            </label>
            <input
              id="cu-max-usos"
              type="number"
              min={1}
              max={1000}
              placeholder="Ilimitado"
              value={cuMaxUsos}
              onChange={(e) => setCuMaxUsos(e.target.value)}
              className="min-h-[42px] w-32 rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />
          </div>

          <label className="flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]">
            <input
              type="checkbox"
              checked={cuRequiereAprob}
              onChange={(e) => setCuRequiereAprob(e.target.checked)}
              className="h-4 w-4 accent-[#005A70]"
            />
            <span>Requiere aprobación</span>
          </label>

          <button
            type="submit"
            disabled={generandoCodigo}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{generandoCodigo ? "Generando..." : "Generar código"}</span>
          </button>
        </form>

        {codigosUnion.length === 0 ? (
          <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Todavía no generaste códigos de unión temporal.
          </p>
        ) : (
          <>
            {/* Lista compacta móvil (< md): 2 líneas + Copiar + ⋯ */}
            <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface)] md:hidden">
              {codigosPaginados.map((c) => {
                const expiraMs = new Date(c.expiraEn).getTime();
                const vencido = expiraMs < Date.now();
                const minutosRest = Math.max(
                  0,
                  Math.round((expiraMs - Date.now()) / 60000)
                );
                const estadoTxt = !c.activo
                  ? "Revocado"
                  : vencido
                    ? "Vencido"
                    : "Activo";
                const expTxt = !c.activo
                  ? "Revocado"
                  : vencido
                    ? "Expirado"
                    : minutosRest >= 1440
                      ? `Expira en ${Math.round(minutosRest / 1440)}d`
                      : minutosRest >= 60
                        ? `Expira en ${Math.round(minutosRest / 60)}h`
                        : `Expira en ${minutosRest}m`;
                const enlaceDirecto =
                  typeof window !== "undefined"
                    ? `${window.location.origin}/login?codigo=${c.codigo}`
                    : `/login?codigo=${c.codigo}`;
                const vigente = c.activo && !vencido;

                return (
                  <div
                    key={c.id}
                    className="flex min-h-[64px] items-center justify-between gap-2.5 px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[15px] font-semibold tracking-wide tabular-nums text-[var(--text)]">
                          {c.codigo}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            vigente
                              ? "bg-[#ECFDF5] text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "bg-[#FDECEC] text-[#B91C1C] dark:bg-red-950/50 dark:text-red-300"
                          }`}
                        >
                          {estadoTxt}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] tabular-nums text-[var(--text-muted)]">
                        Usos: {c.usosActuales} / {c.maxUsos ?? "∞"} · {expTxt}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(enlaceDirecto);
                          setCopiadoCodigoId(c.id);
                          setTimeout(() => setCopiadoCodigoId(null), 2000);
                        }}
                        className="inline-flex h-10 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] font-medium text-[var(--text)]"
                      >
                        {copiadoCodigoId === c.id ? (
                          <Check className="h-3.5 w-3.5 text-[#047857]" strokeWidth={1.75} aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{copiadoCodigoId === c.id ? "Copiado" : "Copiar"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCodigoAccionMobile(c)}
                        aria-label={`Más opciones para código ${c.codigo}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      >
                        <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Lista desktop (>= md): intacta */}
            <div className="hidden space-y-2.5 md:block">
            {codigosPaginados.map((c) => {
              const expiraMs = new Date(c.expiraEn).getTime();
              const vencido = expiraMs < Date.now();
              const minutosRest = Math.max(
                0,
                Math.round((expiraMs - Date.now()) / 60000)
              );
              const tiempoTxt = !c.activo
                ? "Revocado"
                : vencido
                  ? "Vencido"
                  : minutosRest >= 1440
                    ? `Expira en ${Math.round(minutosRest / 1440)}d`
                    : minutosRest >= 60
                      ? `Expira en ${Math.round(minutosRest / 60)}h`
                      : `Expira en ${minutosRest}m`;
              const enlaceDirecto =
                typeof window !== "undefined"
                  ? `${window.location.origin}/login?codigo=${c.codigo}`
                  : `/login?codigo=${c.codigo}`;
              const vigente = c.activo && !vencido;

              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/60 p-3.5 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#242725]/60"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#E6F2F4] px-2.5 py-0.5 font-mono text-sm font-bold tracking-wider text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                        {c.codigo}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          vigente
                            ? "bg-[#ECFDF5] text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-300"
                            : "bg-[#FDECEC] text-[#B91C1C] dark:bg-red-950/50 dark:text-red-300"
                        }`}
                      >
                        {tiempoTxt}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        Usos: {c.usosActuales} / {c.maxUsos ?? "∞"}
                      </span>
                      {c.requiereAprobacion ? (
                        <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                          Con aprobación
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(enlaceDirecto);
                        setCopiadoCodigoId(c.id);
                        setTimeout(() => setCopiadoCodigoId(null), 2000);
                      }}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {copiadoCodigoId === c.id ? "¡Copiado!" : "Copiar link"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCodigoQrAmpliado(c)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4]/50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ampliar</span>
                    </button>

                    {c.activo ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await samiWebApi.revocarCodigoUnion(c.id);
                          await cargarPanel();
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#FDECEC] px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FAD7D7] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revocar</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
            </div>

            {codigosUnion.length > PAGE_SIZE_CODIGOS ? (
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
                <span className="text-[12.5px] font-medium tabular-nums text-[var(--text-muted)]">
                  {startCod + 1}–{Math.min(startCod + PAGE_SIZE_CODIGOS, codigosUnion.length)} de{" "}
                  {codigosUnion.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagCodigosActual <= 1}
                    onClick={() => setPageCodigos((p) => Math.max(1, p - 1))}
                    className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text)] disabled:opacity-40"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    disabled={pagCodigosActual >= totalPagCodigos}
                    onClick={() =>
                      setPageCodigos((p) => Math.min(totalPagCodigos, p + 1))
                    }
                    className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text)] disabled:opacity-40"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </section>
              );
            }
          }
        ]}
      />

      {/* BottomSheet generador de código temporal (mobile) */}
      <BottomSheet
        open={modalNuevoCodigoAbierto}
        title="Nuevo código temporal"
        subtitle="Generá un código para que varios servidores se unan sin invitación individual."
        onClose={() => setModalNuevoCodigoAbierto(false)}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setGenerandoCodigo(true);
            try {
              await samiWebApi.crearCodigoUnion({
                vigencia: cuVigencia,
                maxUsos: cuMaxUsos.trim() ? Number(cuMaxUsos) : null,
                requiereAprobacion: cuRequiereAprob
              });
              setCuMaxUsos("");
              setModalNuevoCodigoAbierto(false);
              await cargarPanel();
            } catch (err) {
              setErrorGeneral(
                err instanceof ApiClientError
                  ? err.message
                  : "No pudimos generar el código de unión."
              );
            } finally {
              setGenerandoCodigo(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="cu-vigencia-mobile"
              className="mb-1 block text-[13px] font-semibold text-[var(--text)]"
            >
              Vigencia
            </label>
            <select
              id="cu-vigencia-mobile"
              value={cuVigencia}
              onChange={(e) =>
                setCuVigencia(e.target.value as VigenciaCodigoUnionDto)
              }
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] font-medium text-[var(--text)]"
            >
              <option value="2h">2 horas</option>
              <option value="24h">24 horas</option>
              <option value="7d">7 días</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="cu-max-usos-mobile"
              className="mb-1 block text-[13px] font-semibold text-[var(--text)]"
            >
              Límite de usos (opcional)
            </label>
            <input
              id="cu-max-usos-mobile"
              type="number"
              min={1}
              max={1000}
              placeholder="Ilimitado"
              value={cuMaxUsos}
              onChange={(e) => setCuMaxUsos(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] tabular-nums text-[var(--text)]"
            />
          </div>

          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[14px] font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={cuRequiereAprob}
              onChange={(e) => setCuRequiereAprob(e.target.checked)}
              className="h-4 w-4 accent-[#005A70]"
            />
            <span>Requiere aprobación manual</span>
          </label>

          <button
            type="submit"
            disabled={generandoCodigo}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-[14px] font-semibold text-white disabled:opacity-60"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{generandoCodigo ? "Generando..." : "Generar código"}</span>
          </button>
        </form>
      </BottomSheet>

      <ActionBottomSheet
        open={Boolean(codigoAccionMobile)}
        title={codigoAccionMobile?.codigo ?? "Opciones de código"}
        onClose={() => setCodigoAccionMobile(null)}
        actions={
          codigoAccionMobile
            ? [
                {
                  id: "qr",
                  label: "Ampliar QR",
                  icon: QrCode,
                  tone: "accent",
                  onClick: () => setCodigoQrAmpliado(codigoAccionMobile)
                },
                ...(codigoAccionMobile.activo
                  ? [
                      {
                        id: "revoke",
                        label: "Revocar código",
                        icon: Trash2,
                        tone: "danger" as const,
                        onClick: () => {
                          void (async () => {
                            await samiWebApi.revocarCodigoUnion(
                              codigoAccionMobile.id
                            );
                            await cargarPanel();
                          })();
                        }
                      }
                    ]
                  : [])
              ]
            : []
        }
      />

      <FilterBottomSheet
        open={filtrosUsuariosSheetAbierto}
        title="Filtrar usuarios"
        subtitle="Combiná criterios para encontrar cuentas específicas."
        resultCount={usuariosFiltrados.length}
        onClose={() => setFiltrosUsuariosSheetAbierto(false)}
        onClear={limpiarFiltrosUsuarios}
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="usuarios-sheet-estado"
              className="block text-[13px] font-semibold text-[var(--text)]"
            >
              Estado de cuenta
            </label>
            <select
              id="usuarios-sheet-estado"
              value={estadoFiltro}
              onChange={(e) => {
                setEstadoFiltro(e.target.value as "" | "ACTIVO" | "INACTIVO");
                setPageUsuarios(1);
              }}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-[15px] font-medium text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            >
              <option value="">Todos</option>
              <option value="ACTIVO">Activos</option>
              <option value="INACTIVO">Inactivos</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="usuarios-sheet-rol"
              className="block text-[13px] font-semibold text-[var(--text)]"
            >
              Rol
            </label>
            <select
              id="usuarios-sheet-rol"
              value={rolFiltro}
              onChange={(e) => {
                setRolFiltro(e.target.value);
                setPageUsuarios(1);
              }}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-[15px] font-medium text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            >
              <option value="">Todos los roles</option>
              <option value={RolSistema.ADMIN_PASTOR}>
                Pastor / Administrador
              </option>
              <option value={RolSistema.PASTOR_ANCIANO}>
                Pastor / Anciano
              </option>
              <option value={RolSistema.ADMIN_SISTEMA}>
                Administrador de Sistema
              </option>
              <option value={RolSistema.LIDER_MINISTERIO}>
                Líder de Ministerio
              </option>
              <option value={RolSistema.SERVIDOR}>Servidor</option>
              <option value={RolSistema.MIEMBRO}>Miembro</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="usuarios-sheet-consejeria"
              className="block text-[13px] font-semibold text-[var(--text)]"
            >
              Permiso de Consejería
            </label>
            <select
              id="usuarios-sheet-consejeria"
              value={consejeriaFiltro}
              onChange={(e) => {
                setConsejeriaFiltro(e.target.value as "" | "CON" | "SIN");
                setPageUsuarios(1);
              }}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-[15px] font-medium text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            >
              <option value="">Todos</option>
              <option value="CON">Con Consejería</option>
              <option value="SIN">Sin Consejería</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="usuarios-sheet-persona"
              className="block text-[13px] font-semibold text-[var(--text)]"
            >
              Vínculo con persona
            </label>
            <select
              id="usuarios-sheet-persona"
              value={personaVinculoFiltro}
              onChange={(e) => {
                setPersonaVinculoFiltro(e.target.value as "" | "CON" | "SIN");
                setPageUsuarios(1);
              }}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-[15px] font-medium text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            >
              <option value="">Todos</option>
              <option value="CON">Con persona asociada</option>
              <option value="SIN">Sin persona asociada</option>
            </select>
          </div>
        </div>
      </FilterBottomSheet>

      <BottomSheet
        open={Boolean(codigoQrAmpliado)}
        title="Código de Unión para Taller"
        subtitle="Escaneá el código QR o compartí el enlace para que los participantes se unan a la congregación."
        onClose={() => {
          setCodigoQrAmpliado(null);
          setEnlaceQrCopiado(false);
        }}
      >
        {codigoQrAmpliado ? (
          <CodigoQrModalBody
            codigoItem={codigoQrAmpliado}
            copiado={enlaceQrCopiado}
            onCopiar={() => {
              const url =
                typeof window !== "undefined"
                  ? `${window.location.origin}/unirse?codigo=${codigoQrAmpliado.codigo}`
                  : `/unirse?codigo=${codigoQrAmpliado.codigo}`;
              void navigator.clipboard?.writeText(url);
              setEnlaceQrCopiado(true);
              window.setTimeout(() => setEnlaceQrCopiado(false), 2000);
            }}
          />
        ) : null}
      </BottomSheet>

      {/* BottomSheet: Invitar miembro o líder */}
      <BottomSheet
        open={modalInvitarAbierto}
        title="Invitar miembro o líder"
        subtitle="Enviá una invitación por correo electrónico con enlace directo de acceso."
        onClose={() => setModalInvitarAbierto(false)}
      >
        {errorForm ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C]"
          >
            {errorForm}
          </div>
        ) : null}

        <form
          onSubmit={(e) => void manejarCrearInvitacion(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="inv-email"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Correo electrónico *
            </label>
            <input
              id="inv-email"
              type="email"
              required
              value={emailInvitado}
              onChange={(e) => setEmailInvitado(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />

            {usuariosSinIglesia.length > 0 ? (
              <div className="mt-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-3 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="mb-2 text-xs font-semibold text-[#57534E] dark:text-[#C8C4BC]">
                  Cuentas creadas sin iglesia asociada (tocá para elegir):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {usuariosSinIglesia.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setEmailInvitado(u.email)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        emailInvitado.trim().toLowerCase() ===
                        u.email.toLowerCase()
                          ? "border-[#005A70] bg-[#005A70] text-white"
                          : "border-[#E6E3DC] bg-white text-[#1C1B18] hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                      }`}
                    >
                      {u.email}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="inv-rol"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Rol en el sistema *
            </label>
            <select
              id="inv-rol"
              value={rolAsignado}
              onChange={(e) => setRolAsignado(e.target.value as RolSistema)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value={RolSistema.LIDER_MINISTERIO}>
                Líder de Ministerio
              </option>
              <option value={RolSistema.SERVIDOR}>Servidor de Recepción</option>
              <option value={RolSistema.ADMIN_PASTOR}>
                Pastor / Administrador
              </option>
              <option value={RolSistema.PASTOR_ANCIANO}>
                Pastor / Anciano
              </option>
              <option value={RolSistema.ADMIN_SISTEMA}>
                Administrador de Sistema
              </option>
              <option value={RolSistema.MIEMBRO}>
                Miembro (solo directorio)
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="inv-persona-buscar"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Vincular con ficha del directorio (opcional)
            </label>

            {personaIdOpcional ? (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3 py-2 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                <span className="truncate">
                  {personas.find((p) => p.id === personaIdOpcional)
                    ?.nombreCompleto ?? "Persona seleccionada"}
                </span>
                <button
                  type="button"
                  onClick={() => setPersonaIdOpcional("")}
                  className="rounded-lg p-1 hover:bg-black/5"
                  aria-label="Quitar vinculación"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                id="inv-persona-buscar"
                type="text"
                value={busquedaPersonaInv}
                onChange={(e) => setBusquedaPersonaInv(e.target.value)}
                placeholder="Buscar persona por nombre o apellido..."
                className="min-h-[44px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="mt-2 max-h-40 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {personas
                .filter((p) =>
                  busquedaPersonaInv.trim()
                    ? coincideTextoNormalizado(
                        p.nombreCompleto,
                        busquedaPersonaInv
                      ) || (p.telefono ?? "").includes(busquedaPersonaInv.trim())
                    : true
                )
                .slice(0, 30)
                .map((p) => {
                  const sel = personaIdOpcional === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setPersonaIdOpcional(sel ? "" : p.id)
                      }
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition ${
                        sel
                          ? "bg-[#E6F2F4]/80 font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                          : "text-[#1C1B18] hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                      }`}
                    >
                      <span className="truncate">{p.nombreCompleto}</span>
                      <span className="shrink-0 text-xs text-[#78746C]">
                        {p.telefono || "Sin teléfono"}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalInvitarAbierto(false)}
              className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={enviando}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <Mail aria-hidden="true" className="h-4 w-4" />
              <span>{enviando ? "Enviando..." : "Enviar Invitación"}</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet: Editar Rol y Permisos */}
      <BottomSheet
        open={Boolean(usuarioEditandoRol)}
        title="Asignar o cambiar rol"
        subtitle={usuarioEditandoRol?.email}
        onClose={() => setUsuarioEditandoRol(null)}
      >
        <form
          onSubmit={(e) => void manejarGuardarRol(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="edit-usr-rol"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Rol del sistema *
            </label>
            <select
              id="edit-usr-rol"
              value={nuevoRolEdit}
              onChange={(e) => setNuevoRolEdit(e.target.value as RolSistema)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value={RolSistema.ADMIN_PASTOR}>
                Pastor / Administrador
              </option>
              <option value={RolSistema.PASTOR_ANCIANO}>
                Pastor / Anciano
              </option>
              <option value={RolSistema.ADMIN_SISTEMA}>
                Administrador de Sistema
              </option>
              <option value={RolSistema.LIDER_MINISTERIO}>
                Líder de Ministerio
              </option>
              <option value={RolSistema.SERVIDOR}>Servidor de Recepción</option>
              <option value={RolSistema.MIEMBRO}>
                Miembro (sin acceso al portal MVP)
              </option>
            </select>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={nuevoEsAnciano}
              onChange={(e) => setNuevoEsAnciano(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong>Habilitar para Consejería Confidencial:</strong>{" "}
              permite crear notas cifradas propias y compartirlas selectivamente
              (Anciano / Pastor).
            </span>
          </label>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setUsuarioEditandoRol(null)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoRol}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoRol ? "Guardando..." : "Guardar Permisos"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet: Resetear Contraseña */}
      <BottomSheet
        open={Boolean(usuarioResetClave)}
        title="Resetear contraseña"
        subtitle={
          usuarioResetClave
            ? `Asigná una nueva contraseña temporal para ${usuarioResetClave.email}.`
            : undefined
        }
        onClose={() => setUsuarioResetClave(null)}
      >
        <form
          onSubmit={(e) => void manejarResetearClave(e)}
          className="space-y-4"
        >
          {errorClave ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorClave}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="reset-nueva-clave"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nueva contraseña temporal (mín. 8 caracteres) *
            </label>
            <div className="flex gap-2">
              <input
                id="reset-nueva-clave"
                type="text"
                required
                minLength={8}
                value={nuevaClave}
                onChange={(e) => setNuevaClave(e.target.value)}
                placeholder="Ej. RioDeVida2026!"
                className="min-h-[48px] flex-1 rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
              <button
                type="button"
                onClick={() => {
                  const sufijo = Math.floor(1000 + Math.random() * 9000);
                  setNuevaClave(`SamiRdv${sufijo}!`);
                }}
                className="min-h-[48px] shrink-0 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Sugerir
              </button>
            </div>
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setUsuarioResetClave(null)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoClave}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <KeyRound aria-hidden="true" className="h-4 w-4" />
              <span>
                {guardandoClave ? "Actualizando..." : "Confirmar Nueva Clave"}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet Permisos y Ministerios Asociados por Usuario */}
      <BottomSheet
        open={Boolean(usuarioPermisos)}
        title="Permisos y Vistas Personalizadas"
        subtitle={
          usuarioPermisos
            ? `Configurá qué puede gestionar o consultar ${usuarioPermisos.email}.`
            : undefined
        }
        onClose={() => setUsuarioPermisos(null)}
      >
        <form
          onSubmit={(e) => void manejarGuardarPermisos(e)}
          className="space-y-4"
        >
          <div className="space-y-2.5">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <input
                type="checkbox"
                checked={permModificarPersonas}
                onChange={(e) => setPermModificarPersonas(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[#005A70]"
              />
              <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                <strong>Puede modificar personas existentes</strong> (editar
                datos personales, avanzar etapas, promover a miembro y gestionar
                familias). Sin este permiso, solo puede agregar personas nuevas.
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <input
                type="checkbox"
                checked={permVerTodasCelulas}
                onChange={(e) => setPermVerTodasCelulas(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[#005A70]"
              />
              <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                <strong>Acceso de solo lectura a Células</strong> (permite ver
                el resumen, células y encuentros de la iglesia aunque no sea
                encargado de célula).
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <input
                type="checkbox"
                checked={permVerTodos}
                onChange={(e) => setPermVerTodos(e.target.checked)}
                className="mt-0.5 h-5 w-5 accent-[#005A70]"
              />
              <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                <strong>Permitir vista de todos los ministerios</strong>{" "}
                (consulta de solo lectura en todos los portales ministeriales
                sin modificar horarios ni integrantes).
              </span>
            </label>
          </div>

          <div className="space-y-2.5">
            {(() => {
              const asignadosCount = Object.values(permMapa).filter(
                (v) => v === "GESTION" || v === "SOLO_LECTURA"
              ).length;
              const ministeriosFiltradosPerm = ministerios.filter((m) => {
                if (soloAsignadosPermMin) {
                  const n = permMapa[m.id] ?? "";
                  if (n !== "GESTION" && n !== "SOLO_LECTURA") return false;
                }
                if (busquedaPermMin.trim()) {
                  return coincideTextoNormalizado(
                    m.nombre,
                    busquedaPermMin.trim()
                  );
                }
                return true;
              });

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Permisos por ministerio específico
                    </p>
                    <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      {asignadosCount} de {ministerios.length} asignados
                    </span>
                  </div>

                  {ministerios.length === 0 ? (
                    <p className="rounded-xl bg-[#F7F5F0] p-4 text-sm text-[#6E6B63]">
                      Todavía no hay ministerios creados.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <div className="relative flex-1">
                          <Search
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                          />
                          <input
                            type="text"
                            value={busquedaPermMin}
                            onChange={(e) => setBusquedaPermMin(e.target.value)}
                            placeholder="Buscar ministerio..."
                            aria-label="Buscar ministerio para asignar permisos"
                            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-9 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                          />
                          {busquedaPermMin ? (
                            <button
                              type="button"
                              onClick={() => setBusquedaPermMin("")}
                              aria-label="Limpiar búsqueda de ministerios"
                              className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#78746C] hover:text-[#1C1B18]"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          aria-pressed={soloAsignadosPermMin}
                          onClick={() => setSoloAsignadosPermMin((v) => !v)}
                          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border px-3.5 text-xs font-semibold transition ${
                            soloAsignadosPermMin
                              ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                              : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                          }`}
                        >
                          Solo asignados ({asignadosCount})
                        </button>
                      </div>

                      {ministeriosFiltradosPerm.length === 0 ? (
                        <p className="rounded-xl bg-[#F7F5F0] p-4 text-center text-sm text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                          No hay ministerios que coincidan con este filtro.
                        </p>
                      ) : (
                        <div className="max-h-[300px] space-y-2 overflow-y-auto pr-1">
                          {ministeriosFiltradosPerm.map((m) => {
                            const nivel = permMapa[m.id] ?? "";
                            return (
                              <div
                                key={m.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFECE6] bg-white px-3.5 py-2.5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                                    style={{
                                      backgroundColor:
                                        m.colorAcento || "#005A70"
                                    }}
                                  />
                                  <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                    {m.nombre}
                                  </span>
                                </div>

                                <div className="inline-flex rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] p-0.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
                                  {(
                                    [
                                      { v: "", label: "Sin acceso" },
                                      { v: "SOLO_LECTURA", label: "Solo vista" },
                                      { v: "GESTION", label: "Gestión" }
                                    ] as const
                                  ).map((opt) => (
                                    <button
                                      key={opt.label}
                                      type="button"
                                      onClick={() =>
                                        setPermMapa((prev) => ({
                                          ...prev,
                                          [m.id]: opt.v
                                        }))
                                      }
                                      className={`min-h-[36px] rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                        nivel === opt.v
                                          ? "bg-[#005A70] text-white"
                                          : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
                                      }`}
                                    >
                                      {opt.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </>
              );
            })()}
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setUsuarioPermisos(null)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoPermisos}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoPermisos ? "Guardando..." : "Guardar Permisos"}
            </button>
          </div>
        </form>
      </BottomSheet>
      {/* Menú contextual flotante "Gestionar ▾" en Portal (evita recorte por overflow de tabla) */}
      {menuGestion && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuPortalRef}
              data-usuario-menu
              role="menu"
              aria-label={`Acciones para ${menuGestion.usuario.email}`}
              onKeyDown={manejarTecladoMenu}
              style={{
                position: "fixed",
                top: `${menuGestion.top}px`,
                left: `${menuGestion.left}px`,
                width: "232px",
                transform: menuGestion.openUpward
                  ? "translateY(-100%)"
                  : undefined
              }}
              className="z-50 overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-xl dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const u = menuGestion.usuario;
                  setMenuGestion(null);
                  setUsuarioEditandoRol(u);
                  setNuevoRolEdit(u.rol as RolSistema);
                  setNuevoEsAnciano(u.esAncianoOPastor);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] focus:bg-[#F5F3EE] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725] dark:focus:bg-[#242725]"
              >
                <Shield
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                />
                <span>Cambiar Rol</span>
              </button>

              {menuGestion.usuario.rol !== "ADMIN_PASTOR" ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const u = menuGestion.usuario;
                    setMenuGestion(null);
                    abrirModalPermisos(u);
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] focus:bg-[#F5F3EE] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725] dark:focus:bg-[#242725]"
                >
                  <UsersRound
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                  />
                  <span>Permisos de Ministerios</span>
                </button>
              ) : null}

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const u = menuGestion.usuario;
                  setMenuGestion(null);
                  setUsuarioResetClave(u);
                  setNuevaClave("");
                  setErrorClave(null);
                }}
                className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] focus:bg-[#F5F3EE] focus:outline-none dark:text-[#F3F2EE] dark:hover:bg-[#242725] dark:focus:bg-[#242725]"
              >
                <KeyRound
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#B45309] dark:text-[#FCD39D]"
                />
                <span>Resetear Clave</span>
              </button>

              {usuarioActual?.id !== menuGestion.usuario.id ? (
                <>
                  <div className="my-1 border-t border-[#EFECE6] dark:border-[#2B2E2C]" />
                  <button
                    type="button"
                    role="menuitem"
                    disabled={cambiandoEstadoId === menuGestion.usuario.id}
                    onClick={() => {
                      const u = menuGestion.usuario;
                      setMenuGestion(null);
                      void manejarCambiarEstado(u);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold transition focus:outline-none disabled:opacity-50 ${
                      menuGestion.usuario.activo
                        ? "text-[#B91C1C] hover:bg-[#FDECEC] focus:bg-[#FDECEC] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E] dark:focus:bg-[#3A1E1E]"
                        : "text-[#005A70] hover:bg-[#E6F2F4] focus:bg-[#E6F2F4] dark:text-[#7DD3DF] dark:hover:bg-[#005A70]/25 dark:focus:bg-[#005A70]/25"
                    }`}
                  >
                    <Power aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                      {cambiandoEstadoId === menuGestion.usuario.id
                        ? "Actualizando..."
                        : menuGestion.usuario.activo
                          ? "Desactivar cuenta"
                          : "Activar cuenta"}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const u = menuGestion.usuario;
                      setMenuGestion(null);
                      setErrorEliminarUsuario(null);
                      setUsuarioAEliminar(u);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] focus:bg-[#FDECEC] focus:outline-none dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E] dark:focus:bg-[#3A1E1E]"
                  >
                    <Trash2 aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>Eliminar usuario</span>
                  </button>
                </>
              ) : null}
            </div>,
            document.body
          )
        : null}

      {/* Modal de confirmación para eliminar usuario */}
      <BottomSheet
        open={Boolean(usuarioAEliminar)}
        title="Eliminar cuenta de usuario"
        subtitle={
          usuarioAEliminar
            ? `Cuenta: ${usuarioAEliminar.email}`
            : undefined
        }
        onClose={() => {
          if (!eliminandoUsuario) {
            setUsuarioAEliminar(null);
            setErrorEliminarUsuario(null);
          }
        }}
      >
        {usuarioAEliminar ? (
          <div className="space-y-4 py-1">
            <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#C8C4BC]">
              Esta acción es <strong>irreversible</strong> y solo se permite en
              cuentas sin actividad histórica registrada (por ejemplo, altas de
              prueba o errores de carga).
            </p>

            {errorEliminarUsuario ? (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
              >
                <p className="font-medium">{errorEliminarUsuario.mensaje}</p>
                {errorEliminarUsuario.esConflictoHistorial &&
                usuarioAEliminar.activo ? (
                  <button
                    type="button"
                    disabled={cambiandoEstadoId === usuarioAEliminar.id}
                    onClick={async () => {
                      const objetivo = usuarioAEliminar;
                      await manejarCambiarEstado(objetivo);
                      setUsuarioAEliminar(null);
                      setErrorEliminarUsuario(null);
                    }}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
                  >
                    <Power aria-hidden="true" className="h-4 w-4" />
                    <span>Desactivar cuenta ahora</span>
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={eliminandoUsuario}
                onClick={() => {
                  setUsuarioAEliminar(null);
                  setErrorEliminarUsuario(null);
                }}
                className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminandoUsuario}
                onClick={() => void manejarEliminarUsuarioConfirmado()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-50"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                <span>
                  {eliminandoUsuario ? "Eliminando..." : "Eliminar definitivamente"}
                </span>
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}

function CodigoQrModalBody({
  codigoItem,
  copiado,
  onCopiar
}: {
  codigoItem: CodigoUnionIglesiaDto;
  copiado: boolean;
  onCopiar: () => void;
}) {
  const svgContainerRef = useRef<HTMLDivElement | null>(null);
  const urlUnion =
    typeof window !== "undefined"
      ? `${window.location.origin}/unirse?codigo=${codigoItem.codigo}`
      : `/unirse?codigo=${codigoItem.codigo}`;

  function descargarPng() {
    const svgEl = svgContainerRef.current?.querySelector("svg");
    if (!svgEl) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8"
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const size = 640;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0, size, size);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        a.download = `sami-qr-${codigoItem.codigo}.png`;
        a.click();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }

  function abrirParaProyectar() {
    window.open(
      `/proyectar-qr?codigo=${encodeURIComponent(codigoItem.codigo)}`,
      "_blank",
      "noopener,noreferrer"
    );
  }

  return (
    <div className="space-y-4 py-2 text-center">
      <div
        ref={svgContainerRef}
        className="mx-auto inline-flex flex-col items-center rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-sm"
      >
        <QRCodeSVG
          value={urlUnion}
          size={200}
          bgColor="#FFFFFF"
          fgColor="#0F172A"
          level="M"
          includeMargin
        />
        <p className="mt-2 font-mono text-2xl font-bold tracking-[0.2em] text-[#005A70]">
          {codigoItem.codigo}
        </p>
        <p className="mt-1 text-xs text-[#6E6B63]">
          Usos: {codigoItem.usosActuales} / {codigoItem.maxUsos ?? "∞"}
        </p>
      </div>

      <p className="break-all rounded-xl bg-[#F2EFE9] px-3 py-2 font-mono text-xs text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
        {urlUnion}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={onCopiar}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
        >
          {copiado ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              <span>Copiado</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copiar enlace</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={descargarPng}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Descargar PNG</span>
        </button>

        <button
          type="button"
          onClick={abrirParaProyectar}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Abrir para proyectar</span>
        </button>
      </div>
    </div>
  );
}
