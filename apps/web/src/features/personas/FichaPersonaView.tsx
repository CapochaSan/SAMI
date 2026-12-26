"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Bell,
  BellOff,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  Link2,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlink,
  User,
  UserCheck,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { formatWhatsAppUrl, sanitizePhone } from "@sami/contracts";
import {
  invalidatePersonasCache,
  readPersonasLastState
} from "./personas-directory-cache";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import {
  EliminarPersonaPorErrorSchema,
  EstadoPersonaDto,
  PersonaDetalleDto,
  PersonaListaItemDto,
  PromoverAMiembroOutput,
  RegistrarSeguimientoOperativoPersonaSchema,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { useAuth } from "../auth/AuthContext";
import { registrarPersonaReciente } from "../busqueda/recientes-storage";
import { NotasConfidencialesPersonaPanel } from "../consejeria/NotasConfidencialesPersonaPanel";
import { CambiarEstadoPersonaModal } from "./CambiarEstadoPersonaModal";
import { DisciplinaPastoralModal } from "./DisciplinaPastoralModal";
import { EditarPersonaModal } from "./EditarPersonaModal";
import { EstadoBadge } from "./estado-badge";
import { GrupoFamiliarCard } from "./GrupoFamiliarCard";
import { PromoverMiembroModal } from "./PromoverMiembroModal";

type TabFichaPersona =
  | "general"
  | "vinculos"
  | "participaciones"
  | "consejeria"
  | "perfil";

const ETIQUETA_TIPO_SEGUIMIENTO: Record<string, string> = {
  SEGUIMIENTO_INICIAL: "Seguimiento inicial de bienvenida",
  REINGRESO_VISITA: "Nueva visita / reingreso",
  CAMBIO_ESTADO: "Cambio de estado en la iglesia",
  ASIGNACION_MINISTERIO: "Asignación a ministerio",
  CONTACTO_PASTORAL: "Contacto pastoral operativo",
  REACTIVACION: "Reactivación pastoral",
  ACTUALIZACION_DATOS: "Actualización de datos personales"
};

const ETIQUETA_SEXO: Record<string, string> = {
  MASCULINO: "Masculino",
  FEMENINO: "Femenino"
};

const ETIQUETA_ESTADO_CIVIL: Record<string, string> = {
  SOLTERO: "Soltero/a",
  CASADO: "Casado/a",
  VIUDO: "Viudo/a",
  DIVORCIADO: "Divorciado/a",
  UNION_DE_HECHO: "Unión de hecho"
};

const ETIQUETA_TIPO_INCORPORACION: Record<string, string> = {
  BAUTISMO_LOCAL: "Bautismo Local",
  TRASLADO_CERTIFICADO: "Traslado Certificado"
};

const ETIQUETA_ROL_USUARIO: Record<string, string> = {
  ADMIN_PASTOR: "Pastor / Administrador",
  LIDER_MINISTERIO: "Encargado / Líder",
  SERVIDOR: "Siervo",
  MIEMBRO: "Miembro"
};

function normalizarTexto(txt: string): string {
  return txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function formatearFecha(iso: string | null): string {
  if (!iso) return "No registrada";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "No registrada";
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

function formatearDni(dni?: string | null): string {
  if (!dni) return "No registrado";
  const digits = dni.replace(/\D/g, "");
  if (!digits) return "No registrado";
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function FichaPersonaView({ personaId }: { personaId: string }) {
  const { usuario } = useAuth();
  const router = useRouter();
  const [persona, setPersona] = useState<PersonaDetalleDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tabActiva, setTabActiva] = useState<TabFichaPersona>("general");
  const [busquedaPart, setBusquedaPart] = useState("");
  const [filtroRolPart, setFiltroRolPart] = useState("TODOS");
  const [filtroAnioPart, setFiltroAnioPart] = useState("TODOS");
  const [paginaPart, setPaginaPart] = useState(1);
  const [tamanoPaginaPart, setTamanoPaginaPart] = useState<10 | 20>(10);

  // Modales
  const [modalPromoverAbierto, setModalPromoverAbierto] = useState(false);
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [modalCambiarEstadoAbierto, setModalCambiarEstadoAbierto] =
    useState(false);
  const [modalDisciplinaAbierto, setModalDisciplinaAbierto] = useState(false);
  const [modalEliminarAbierto, setModalEliminarAbierto] = useState(false);
  const [motivoEliminacion, setMotivoEliminacion] = useState("");
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);

  // Feedback
  const [mensajeConfirmacion, setMensajeConfirmacion] = useState<string | null>(
    null
  );
  const [mostrarCelebracion, setMostrarCelebracion] = useState(false);

  // Permisos y RN-06
  const [tieneNotasConfidencialesPersona, setTieneNotasConfidencialesPersona] =
    useState(false);
  const [suscriptoSeguimiento, setSuscriptoSeguimiento] = useState(false);
  const [cambiandoSuscripcion, setCambiandoSuscripcion] = useState(false);
  const [puedeModificarPersonas, setPuedeModificarPersonas] = useState(
    () => usuario?.rol === RolSistema.ADMIN_PASTOR
  );

  // Selector buscable de Discipulador / Mentor
  const [mostrandoSelectorDiscipulador, setMostrandoSelectorDiscipulador] =
    useState(false);
  const [personasCandidatasDiscipulador, setPersonasCandidatasDiscipulador] =
    useState<PersonaListaItemDto[]>([]);
  const [busquedaDiscipulador, setBusquedaDiscipulador] = useState("");
  const [guardandoDiscipulador, setGuardandoDiscipulador] = useState(false);

  // Nuevo seguimiento operativo rápido (Pestaña 4 - Sub-sección A)
  const [notaSeguimientoRapido, setNotaSeguimientoRapido] = useState("");
  const [tipoSeguimientoRapido, setTipoSeguimientoRapido] =
    useState("CONTACTO_PASTORAL");
  const [guardandoSeguimiento, setGuardandoSeguimiento] = useState(false);
  const [errorSeguimiento, setErrorSeguimiento] = useState<string | null>(null);
  const [busquedaSeg, setBusquedaSeg] = useState("");
  const [filtroTipoSeg, setFiltroTipoSeg] = useState<string>("TODOS");
  const [filtroEstadoSeg, setFiltroEstadoSeg] = useState<
    "TODOS" | "PENDIENTE" | "COMPLETADO"
  >("TODOS");
  const [paginaSeg, setPaginaSeg] = useState(1);
  const [tamanoPaginaSeg, setTamanoPaginaSeg] = useState(10);
  const usuarioCambioTamanoSegRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (
      window.matchMedia("(max-width: 767px)").matches &&
      !usuarioCambioTamanoSegRef.current
    ) {
      setTamanoPaginaSeg(5);
    }
  }, []);

  // Vincular cuenta de usuario (Pestaña 4 - Sub-sección B)
  const [mostrandoVincularUsuario, setMostrandoVincularUsuario] =
    useState(false);
  const [usuariosDisponibles, setUsuariosDisponibles] = useState<
    Array<{
      id: string;
      email: string;
      rol: string;
      personaId: string | null;
      sinIglesia?: boolean;
    }>
  >([]);
  const [busquedaUsuarioVinc, setBusquedaUsuarioVinc] = useState("");
  const [vinculandoUsuario, setVinculandoUsuario] = useState(false);

  const cargarDetalle = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setError(null);
      try {
        const data = await samiWebApi.obtenerPersonaDetalle(personaId);
        setPersona(data);
        registrarPersonaReciente({
          id: data.id,
          nombreCompleto: data.nombreCompleto,
          telefono: data.telefono ?? "",
          estado: data.estado
        });
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar la ficha de esta persona."
        );
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [personaId]
  );

  const seguimientosFiltrados = useMemo(() => {
    const lista = persona?.seguimientosOperativos ?? [];
    const q = normalizarTexto(busquedaSeg.trim());
    return lista.filter((seg) => {
      if (filtroTipoSeg !== "TODOS" && seg.tipo !== filtroTipoSeg) {
        return false;
      }
      if (filtroEstadoSeg === "COMPLETADO" && !seg.completado) {
        return false;
      }
      if (filtroEstadoSeg === "PENDIENTE" && seg.completado) {
        return false;
      }
      if (q) {
        const titulo = normalizarTexto(
          ETIQUETA_TIPO_SEGUIMIENTO[seg.tipo] ?? seg.tipo
        );
        const desc = normalizarTexto(seg.nota ?? "");
        if (!titulo.includes(q) && !desc.includes(q)) {
          return false;
        }
      }
      return true;
    });
  }, [persona?.seguimientosOperativos, busquedaSeg, filtroTipoSeg, filtroEstadoSeg]);

  const participacionesEventos = useMemo(() => {
    const lista = persona?.seguimientosOperativos ?? [];
    return lista
      .filter(
        (seg) =>
          seg.autorId === "INTEGRACION_SAAC" &&
          (seg.nota.includes("[SAAC_EVENTO:") ||
            seg.nota.startsWith("Participación registrada en evento SAAC:"))
      )
      .map((seg) => {
        const raw = seg.nota
          .replace(/^Participación registrada en evento SAAC:\s*/i, "")
          .replace(/\s*\[SAAC_EVENTO:[^\]]+\]\s*$/, "")
          .trim();
        let eventoNombre = raw;
        let rol: string | null = null;
        let fechas: string | null = null;

        const rolIdx = raw.indexOf("· Rol:");
        let sinRol = raw;
        if (rolIdx >= 0) {
          rol = raw.slice(rolIdx + "· Rol:".length).trim() || null;
          sinRol = raw.slice(0, rolIdx).trim();
        }
        const matchFechas = sinRol.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
        if (matchFechas) {
          eventoNombre = (matchFechas[1] ?? "").trim();
          fechas = (matchFechas[2] ?? "").trim() || null;
        } else {
          eventoNombre = sinRol;
        }

        const yearMatch =
          (fechas ?? "").match(/\b(20\d{2})\b/) ??
          seg.fecha.match(/\b(20\d{2})\b/);

        return {
          id: seg.id,
          eventoNombre: eventoNombre || "Evento / Campamento",
          fechas,
          rol,
          anio: yearMatch ? yearMatch[1]! : null,
          fechaRegistro: seg.fecha
        };
      });
  }, [persona?.seguimientosOperativos]);

  const rolesParticipacionDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const p of participacionesEventos) {
      if (p.rol) set.add(p.rol.toUpperCase());
    }
    return Array.from(set).sort();
  }, [participacionesEventos]);

  const aniosParticipacionDisponibles = useMemo(() => {
    const set = new Set<string>();
    for (const p of participacionesEventos) {
      if (p.anio) set.add(p.anio);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [participacionesEventos]);

  const participacionesFiltradas = useMemo(() => {
    const q = normalizarTexto(busquedaPart.trim());
    return participacionesEventos.filter((p) => {
      if (
        filtroRolPart !== "TODOS" &&
        (p.rol ?? "").toUpperCase() !== filtroRolPart
      ) {
        return false;
      }
      if (filtroAnioPart !== "TODOS" && p.anio !== filtroAnioPart) {
        return false;
      }
      if (q && !normalizarTexto(p.eventoNombre).includes(q)) {
        return false;
      }
      return true;
    });
  }, [participacionesEventos, busquedaPart, filtroRolPart, filtroAnioPart]);

  useEffect(() => {
    setPaginaPart(1);
  }, [busquedaPart, filtroRolPart, filtroAnioPart, tamanoPaginaPart]);

  const hayFiltrosSegActivos = Boolean(
    busquedaSeg.trim() ||
      filtroTipoSeg !== "TODOS" ||
      filtroEstadoSeg !== "TODOS"
  );

  const seguimientosPaginados = useMemo(() => {
    const totalPages = Math.max(
      1,
      Math.ceil(seguimientosFiltrados.length / tamanoPaginaSeg)
    );
    const safePage = Math.min(Math.max(1, paginaSeg), totalPages);
    const inicio = (safePage - 1) * tamanoPaginaSeg;
    return seguimientosFiltrados.slice(inicio, inicio + tamanoPaginaSeg);
  }, [seguimientosFiltrados, paginaSeg, tamanoPaginaSeg]);

  useEffect(() => {
    void cargarDetalle();
  }, [cargarDetalle]);

  useEffect(() => {
    if (!usuario) return;
    if (usuario.rol === RolSistema.ADMIN_PASTOR) {
      setPuedeModificarPersonas(true);
      return;
    }
    let activo = true;
    samiWebApi
      .obtenerMiAlcance()
      .then((alc) => {
        if (activo) {
          setPuedeModificarPersonas(Boolean(alc.puedeModificarPersonas));
        }
      })
      .catch(() => {
        if (activo) setPuedeModificarPersonas(false);
      });
    return () => {
      activo = false;
    };
  }, [usuario]);

  useEffect(() => {
    if (
      !usuario ||
      (usuario.rol !== RolSistema.ADMIN_PASTOR &&
        usuario.rol !== RolSistema.LIDER_MINISTERIO)
    ) {
      return;
    }
    let activo = true;
    samiWebApi
      .listarMisSuscripcionesSeguimiento()
      .then((res) => {
        if (activo) {
          setSuscriptoSeguimiento(res.personaIds.includes(personaId));
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [usuario, personaId]);

  useEffect(() => {
    if (!usuario || usuario.esAncianoOPastor) return;
    let activo = true;
    async function chequearAccesoConfidencial() {
      try {
        const res = await samiWebApi.consultarNotasConfidencialesPersona(
          personaId
        );
        if (activo) {
          setTieneNotasConfidencialesPersona(res.notas.length > 0);
        }
      } catch {
        if (activo) setTieneNotasConfidencialesPersona(false);
      }
    }
    void chequearAccesoConfidencial();
    return () => {
      activo = false;
    };
  }, [usuario, personaId]);

  useEffect(() => {
    if (
      persona &&
      !(Boolean(usuario?.esAncianoOPastor) || tieneNotasConfidencialesPersona) &&
      tabActiva === "consejeria"
    ) {
      setTabActiva("general");
    }
  }, [persona, usuario?.esAncianoOPastor, tieneNotasConfidencialesPersona, tabActiva]);

  const candidatosDiscipuladorFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaDiscipulador.trim());
    return personasCandidatasDiscipulador
      .filter((c) => c.id !== personaId)
      .filter((c) =>
        q
          ? normalizarTexto(c.nombreCompleto).includes(q) ||
            (c.telefono ?? "").includes(q)
          : true
      )
      .slice(0, 30);
  }, [personasCandidatasDiscipulador, busquedaDiscipulador, personaId]);

  async function abrirSelectorDiscipulador() {
    if (mostrandoSelectorDiscipulador) {
      setMostrandoSelectorDiscipulador(false);
      return;
    }
    setMostrandoSelectorDiscipulador(true);
    if (personasCandidatasDiscipulador.length === 0) {
      try {
        const res = await samiWebApi.listarPersonas();
        setPersonasCandidatasDiscipulador(res.items);
      } catch {
        setError("No pudimos cargar el listado de personas para discipulador.");
      }
    }
  }

  async function manejarAsignarDiscipulador(discipuladorId: string | null) {
    if (!persona) return;
    setGuardandoDiscipulador(true);
    setError(null);
    try {
      const res = await samiWebApi.actualizarPersona(persona.id, {
        discipuladorId,
        nota: discipuladorId
          ? "Asignación de discipulador / mentor desde la ficha."
          : "Se quitó el discipulador / mentor asignado."
      });
      setMostrandoSelectorDiscipulador(false);
      setBusquedaDiscipulador("");
      setMensajeConfirmacion(res.mensaje);
      await cargarDetalle(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el discipulador asignado."
      );
    } finally {
      setGuardandoDiscipulador(false);
    }
  }

  async function manejarToggleSuscripcionSeguimiento() {
    if (!persona) return;
    setCambiandoSuscripcion(true);
    setError(null);
    try {
      if (suscriptoSeguimiento) {
        const res = await samiWebApi.desuscribirseSeguimiento(persona.id);
        setSuscriptoSeguimiento(false);
        setMensajeConfirmacion(res.mensaje);
      } else {
        const res = await samiWebApi.suscribirseSeguimiento(persona.id);
        setSuscriptoSeguimiento(true);
        setMensajeConfirmacion(res.mensaje);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu suscripción de seguimiento."
      );
    } finally {
      setCambiandoSuscripcion(false);
    }
  }

  async function manejarGuardarSeguimientoRapido(e: FormEvent) {
    e.preventDefault();
    if (!persona) return;
    setErrorSeguimiento(null);

    const validacion = RegistrarSeguimientoOperativoPersonaSchema.safeParse({
      tipo: tipoSeguimientoRapido,
      nota: notaSeguimientoRapido
    });
    if (!validacion.success) {
      setErrorSeguimiento(
        validacion.error.issues[0]?.message ??
          "Escribí una nota breve de al menos 3 caracteres."
      );
      return;
    }

    setGuardandoSeguimiento(true);
    try {
      const res = await samiWebApi.registrarSeguimientoOperativoPersona(
        persona.id,
        validacion.data
      );
      setNotaSeguimientoRapido("");
      setPaginaSeg(1);
      setMensajeConfirmacion(res.mensaje);
      await cargarDetalle(true);
    } catch (err) {
      setErrorSeguimiento(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el seguimiento operativo."
      );
    } finally {
      setGuardandoSeguimiento(false);
    }
  }

  function manejarPromocionExitosa(resultado: PromoverAMiembroOutput) {
    invalidatePersonasCache();
    setModalPromoverAbierto(false);
    setMensajeConfirmacion(
      `¡Membresía registrada! ${resultado.nombreCompleto} ahora figura como Miembro Bautizado.`
    );
    setMostrarCelebracion(true);
    void cargarDetalle(true);
  }

  function manejarCambioEstadoExitoso(
    mensaje: string,
    nuevoEstado: EstadoPersonaDto
  ) {
    invalidatePersonasCache();
    setModalCambiarEstadoAbierto(false);
    setMensajeConfirmacion(mensaje);
    if (nuevoEstado === "MIEMBRO_BAUTIZADO") {
      setMostrarCelebracion(true);
    }
    void cargarDetalle(true);
  }

  async function abrirSelectorUsuario() {
    if (mostrandoVincularUsuario) {
      setMostrandoVincularUsuario(false);
      return;
    }
    setMostrandoVincularUsuario(true);
    try {
      const panel = await samiWebApi.obtenerPanelUsuariosEInvitaciones();
      const lista = [
        ...panel.usuarios.map((u) => ({
          id: u.id,
          email: u.email,
          rol: u.rol,
          personaId: u.personaId,
          sinIglesia: false
        })),
        ...(panel.usuariosSinIglesia ?? []).map((u) => ({
          id: u.id,
          email: u.email,
          rol: "SIN_IGLESIA",
          personaId: null,
          sinIglesia: true
        }))
      ];
      setUsuariosDisponibles(lista);
    } catch {
      setError("No pudimos cargar el listado de cuentas de usuario.");
    }
  }

  async function manejarVincularUsuario(usuarioId: string, vincular: boolean) {
    if (!persona) return;
    setVinculandoUsuario(true);
    setError(null);
    try {
      const res = await samiWebApi.vincularUsuarioAPersona(
        usuarioId,
        vincular ? persona.id : null
      );
      setPersona((prev) =>
        prev
          ? {
              ...prev,
              usuarioVinculado: vincular
                ? {
                    id: res.usuario.id,
                    email: res.usuario.email,
                    rol: res.usuario.rol,
                    activo: res.usuario.activo
                  }
                : null
            }
          : prev
      );
      setMostrandoVincularUsuario(false);
      setBusquedaUsuarioVinc("");
      setMensajeConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la vinculación de usuario."
      );
    } finally {
      setVinculandoUsuario(false);
    }
  }

  async function manejarEliminarPorError(e: FormEvent) {
    e.preventDefault();
    if (!persona) return;
    setErrorEliminar(null);

    const validacion = EliminarPersonaPorErrorSchema.safeParse({
      motivo: motivoEliminacion
    });
    if (!validacion.success) {
      setErrorEliminar(
        validacion.error.issues[0]?.message ??
          "Escribí el motivo de eliminación (al menos 5 caracteres)."
      );
      return;
    }

    setEliminando(true);
    try {
      await samiWebApi.eliminarPersonaPorError(
        persona.id,
        validacion.data.motivo
      );
      invalidatePersonasCache();
      router.replace("/personas");
    } catch (err) {
      setErrorEliminar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el registro en este momento."
      );
    } finally {
      setEliminando(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando ficha de la persona...
      </div>
    );
  }

  if (error && !persona) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
        <Link
          href="/personas"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white hover:bg-[#004657]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Volver al Directorio</span>
        </Link>
      </div>
    );
  }

  if (!persona) return null;

  const esAdminOPastor =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    Boolean(usuario?.esAncianoOPastor);
  const rolPuedeGestionarEstado =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;
  const puedeVerConsejeria =
    Boolean(usuario?.esAncianoOPastor) || tieneNotasConfidencialesPersona;

  const ministeriosActivos = persona.asignacionesMinisterio.filter(
    (a) => a.activa !== false
  );
  const ministeriosHistoricos = persona.asignacionesMinisterio.filter(
    (a) => a.activa === false
  );
  const celulasActivas = (persona.celulas ?? []).filter(
    (c) => c.activa !== false
  );
  const celulasHistoricas = (persona.celulas ?? []).filter(
    (c) => c.activa === false
  );

  const estaSirviendo = Boolean(
    persona.estaSirviendo ??
      (ministeriosActivos.some(
        (m) => m.rolEnMinisterio !== "ASISTENTE_MINISTERIO"
      ) ||
        celulasActivas.some((c) => c.rolEnCelula === "ENCARGADO"))
  );
  const tieneDiscipulador = Boolean(
    persona.tieneDiscipulador ?? persona.discipuladorId
  );

  const transicionesDisponibles = persona.transicionesDisponibles ?? [];
  const mostrarBotonPromover =
    puedeModificarPersonas &&
    rolPuedeGestionarEstado &&
    (persona.estado === "VISITANTE_NUEVO" ||
      persona.estado === "ASISTENTE_RECURRENTE" ||
      persona.estado === "EN_DISCIPULADO" ||
      persona.estado === "TRASLADADO");

  const whatsappUrl = formatWhatsAppUrl(persona.telefono);

  const subgruposActivos = (persona.subgrupos ?? []).filter((s) => s.activo);
  const subgruposHistoricos = (persona.subgrupos ?? []).filter((s) => !s.activo);

  const totalVinculos =
    (persona.grupoFamiliar ? 1 : 0) +
    ministeriosActivos.length +
    celulasActivas.length +
    subgruposActivos.length;

  const tabsFicha = [
    {
      id: "general" as const,
      label: "Información General",
      icon: <User className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "vinculos" as const,
      label: "Vínculos",
      badgeCount: totalVinculos,
      icon: <Users className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    {
      id: "participaciones" as const,
      label: "Participaciones",
      badgeCount: participacionesEventos.length,
      icon: <Calendar className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    },
    ...(puedeVerConsejeria
      ? [
          {
            id: "consejeria" as const,
            label: "Consejería Confidencial",
            icon: <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          }
        ]
      : []),
    {
      id: "perfil" as const,
      label: "Perfil",
      badgeCount: persona.seguimientosOperativos.length,
      icon: <ClipboardList className="h-4 w-4 shrink-0" strokeWidth={1.75} />
    }
  ];

  return (
    <div className="space-y-4 sm:space-y-5">
      <CelebrationFeedback
        visible={mostrarCelebracion}
        message={mensajeConfirmacion ?? "¡Nueva membresía registrada!"}
        onComplete={() => setMostrarCelebracion(false)}
      />

      <SwipeableTabPager
        ariaLabel="Secciones de la ficha personal"
        activeTabId={tabActiva}
        onTabChange={(id) => setTabActiva(id as TabFichaPersona)}
        headerSlot={
          <div className="space-y-2.5 pb-2 md:space-y-4 md:pb-0">
            {/* Navegación de regreso */}
            <div>
              <Link
                href={(() => {
                  const saved = readPersonasLastState();
                  return saved && saved.queryString
                    ? `/personas?${saved.queryString}`
                    : "/personas";
                })()}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4] md:min-h-[44px] md:text-sm"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                <span>Volver al Directorio de Personas</span>
              </Link>
            </div>

            {mensajeConfirmacion ? (
              <div
                role="status"
                className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-3.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF] md:p-4 md:text-base"
              >
                <span className="flex items-center gap-2.5">
                  <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
                  <span>{mensajeConfirmacion}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMensajeConfirmacion(null)}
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

            {/* Encabezado compacto persistente */}
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 md:p-5 md:shadow-saac">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center md:gap-4">
                <div className="min-w-0 space-y-1.5 md:space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-[19px] font-semibold tracking-tight text-[var(--text)] md:text-[22px]">
                      {persona.nombreCompleto}
                    </h1>
                    <EstadoBadge estado={persona.estado} />
                  </div>

                  {/* Indicadores derivados + bandera pastoral */}
                  <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        estaSirviendo
                          ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                          : "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                      }`}
                    >
                      <HeartHandshake aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>{estaSirviendo ? "En Servicio" : "Sin servicio activo"}</span>
                    </span>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        tieneDiscipulador
                          ? "bg-[#E7F4EC] text-[#166534] dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                      }`}
                    >
                      <UserCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>
                        {tieneDiscipulador
                          ? `En acompañamiento · ${persona.discipuladorNombre ?? "Asignado"}`
                          : "Sin discipulador"}
                      </span>
                    </span>

                    {esAdminOPastor && persona.enDisciplina ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] ring-1 ring-[#F3D7B3] dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800">
                        <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>En disciplina pastoral</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--text)] transition hover:bg-[var(--surface-soft)] sm:flex-none"
                    >
                      <MessageCircle
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                        strokeWidth={1.75}
                      />
                      <span>WhatsApp</span>
                    </a>
                  ) : null}

                  {puedeModificarPersonas ? (
                    <button
                      type="button"
                      onClick={() => setModalEditarAbierto(true)}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] sm:flex-none"
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                      <span>Editar datos</span>
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          </div>
        }
        tabs={tabsFicha.map((tab) => ({
          ...tab,
          render: () => (
            <>
      {/* ============================================================
          PESTAÑA 1: INFORMACIÓN GENERAL
      ============================================================ */}
      {tab.id === "general" ? (
        <div className="space-y-5">
          {/* Bloque 1: Datos Personales y Contacto */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                >
                  <User className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Datos personales y contacto
                  </h2>
                  <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                    Información básica para el cuidado pastoral y contacto diario.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-3 text-base text-[#6E6B63] sm:grid-cols-2 dark:text-[#9E9B93]">
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  DNI:
                </strong>{" "}
                {formatearDni(persona.dni)}
              </p>
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Teléfono:
                </strong>{" "}
                {persona.telefono ?? "Sin teléfono cargado"}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Correo:
                </strong>{" "}
                {persona.email ?? "Sin correo cargado"}
              </p>
              <p className="flex items-center gap-1.5">
                <MapPin
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#78746C]"
                />
                <span>
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Barrio / Zona:
                  </strong>{" "}
                  {persona.barrioZona ?? "Sin especificar"}
                </span>
              </p>
              <p className="flex items-center gap-1.5">
                <MapPin
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-[#78746C]"
                />
                <span>
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Domicilio:
                  </strong>{" "}
                  {persona.domicilio ?? "No registrado"}
                </span>
              </p>
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Nacimiento:
                </strong>{" "}
                {formatearFecha(persona.fechaNacimiento)}
                {persona.edad !== null ? ` (${persona.edad} años)` : ""}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Sexo:
                </strong>{" "}
                {persona.sexo
                  ? ETIQUETA_SEXO[persona.sexo] ?? persona.sexo
                  : "Sin especificar"}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Estado Civil:
                </strong>{" "}
                {persona.estadoCivil
                  ? ETIQUETA_ESTADO_CIVIL[persona.estadoCivil] ??
                    persona.estadoCivil
                  : "Sin especificar"}
              </p>
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Primera visita:
                </strong>{" "}
                {formatearFecha(persona.fechaVisita)}
              </p>
            </div>

            {(() => {
              const telRaw = sanitizePhone(persona.telefonoEmergencia) ?? "";
              const telDigits = telRaw.replace(/\D/g, "");
              const waEmergUrl = formatWhatsAppUrl(persona.telefonoEmergencia);
              return (
                <div className="mt-5 rounded-xl border border-[#E6E3DC] bg-[#FAF8F5] p-4 dark:border-[#2B2E2C] dark:bg-[#151716]">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <ShieldAlert
                          aria-hidden="true"
                          strokeWidth={1.75}
                          className="h-4 w-4 shrink-0 text-[#1B4332] dark:text-[#86B89A]"
                        />
                        <h3 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#6E6B63] dark:text-[#9E9B93]">
                          Contacto de Emergencia / Tutor
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 gap-x-6 gap-y-1 text-[15px] text-[#6E6B63] sm:grid-cols-2 dark:text-[#9E9B93]">
                        <p className="truncate">
                          <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            Padre / Madre / Tutor:
                          </strong>{" "}
                          {persona.tutorNombre?.trim() || "No registrado"}
                        </p>
                        <p className="tabular-nums">
                          <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            Teléfono de emergencia:
                          </strong>{" "}
                          {telRaw || "No registrado"}
                        </p>
                      </div>
                    </div>
                    {telDigits.length >= 6 ? (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={`tel:${telRaw.startsWith("+") ? "+" : ""}${telDigits}`}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-[14px] font-medium text-[#1C1B18] transition hover:bg-[#F3F1EC] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#252826]"
                        >
                          <Phone
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4"
                          />
                          <span>Llamar</span>
                        </a>
                        {waEmergUrl ? (
                        <a
                          href={waEmergUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#1B4332]/25 bg-[#1B4332] px-3.5 text-[14px] font-medium text-white transition hover:bg-[#143326]"
                        >
                          <MessageCircle
                            aria-hidden="true"
                            strokeWidth={1.75}
                            className="h-4 w-4"
                          />
                          <span>WhatsApp</span>
                        </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* Bloque 2: Ciclo de Vida y Estado */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Estado en la congregación
                  </h2>
                  <EstadoBadge estado={persona.estado} />
                </div>
                <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  {persona.estado === "FALLECIDO"
                    ? "Registro histórico terminal. Excluido automáticamente de listados activos y cumpleaños."
                    : "Las transiciones de estado están guiadas por las reglas pastorales y dejan registro en el historial operativo."}
                </p>
              </div>

              {puedeModificarPersonas && rolPuedeGestionarEstado ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  {mostrarBotonPromover ? (
                    <button
                      type="button"
                      onClick={() => setModalPromoverAbierto(true)}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                    >
                      <Award aria-hidden="true" className="h-4 w-4" />
                      <span>Promover a Miembro</span>
                    </button>
                  ) : null}

                  {transicionesDisponibles.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setModalCambiarEstadoAbierto(true)}
                      className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                      />
                      <span>Cambiar estado</span>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>

          {/* Bloque 3: Membresía y Discipulador / Mentor */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <Award className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Membresía y acompañamiento
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Datos de bautismo, incorporación y discipulador asignado.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-3 text-base text-[#6E6B63] sm:grid-cols-2 dark:text-[#9E9B93]">
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Fecha de bautismo:
                </strong>{" "}
                {formatearFecha(persona.fechaBautismo)}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Tipo de incorporación:
                </strong>{" "}
                {persona.tipoIncorporacion
                  ? ETIQUETA_TIPO_INCORPORACION[persona.tipoIncorporacion] ??
                    persona.tipoIncorporacion
                  : "Sin especificar"}
              </p>
              <p className="sm:col-span-2">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Iglesia de bautismo / origen:
                </strong>{" "}
                {persona.iglesiaOrigen ?? "No registrada"}
              </p>
            </div>

            {/* Discipulador / Mentor asignado */}
            <div className="mt-5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Discipulador / Mentor asignado
                  </p>
                  {persona.discipuladorId ? (
                    <Link
                      href={`/personas/${persona.discipuladorId}`}
                      className="mt-0.5 inline-flex items-center gap-1 text-base font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                    >
                      <span>
                        {persona.discipuladorNombre ?? "Ver ficha del discipulador"}
                      </span>
                      <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  ) : (
                    <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Sin discipulador asignado actualmente.
                    </p>
                  )}
                </div>

                {puedeModificarPersonas ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {persona.discipuladorId ? (
                      <button
                        type="button"
                        disabled={guardandoDiscipulador}
                        onClick={() => void manejarAsignarDiscipulador(null)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-3.5 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#1C1E1D] dark:text-[#FCA5A5]"
                      >
                        <X aria-hidden="true" className="h-4 w-4" />
                        <span>Quitar</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void abrirSelectorDiscipulador()}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                    >
                      <UserCheck aria-hidden="true" className="h-4 w-4" />
                      <span>
                        {mostrandoSelectorDiscipulador
                          ? "Cerrar selector"
                          : persona.discipuladorId
                            ? "Cambiar discipulador"
                            : "Asignar discipulador"}
                      </span>
                    </button>
                  </div>
                ) : null}
              </div>

              {mostrandoSelectorDiscipulador ? (
                <div className="mt-3.5 space-y-2.5">
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                    />
                    <input
                      type="text"
                      value={busquedaDiscipulador}
                      onChange={(e) => setBusquedaDiscipulador(e.target.value)}
                      placeholder="Buscar persona por nombre o teléfono..."
                      className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-10 pr-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    />
                  </div>
                  <div className="max-h-56 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                    {candidatosDiscipuladorFiltrados.length === 0 ? (
                      <p className="p-3.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        No encontramos personas con ese criterio.
                      </p>
                    ) : (
                      candidatosDiscipuladorFiltrados.map((cand) => {
                        const esActual = persona.discipuladorId === cand.id;
                        return (
                          <div
                            key={cand.id}
                            className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-base font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                {cand.nombreCompleto}
                              </p>
                              <p className="text-xs text-[#78746C]">
                                {cand.telefono ?? "Sin teléfono"}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={guardandoDiscipulador || esActual}
                              onClick={() =>
                                void manejarAsignarDiscipulador(cand.id)
                              }
                              className="min-h-[40px] shrink-0 rounded-xl bg-[#E6F2F4] px-3.5 text-sm font-semibold text-[#005A70] hover:bg-[#D1E8EC] disabled:opacity-50 dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                            >
                              {esActual ? "Actual" : "Seleccionar"}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </section>

          {/* Bloque 4: Situación Pastoral / Disciplina (EXCLUSIVO ADMIN_PASTOR / Ancianos) */}
          {esAdminOPastor ? (
            <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      persona.enDisciplina
                        ? "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/50 dark:text-amber-300"
                        : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                    }`}
                  >
                    {persona.enDisciplina ? (
                      <ShieldAlert className="h-5 w-5" />
                    ) : (
                      <ShieldCheck className="h-5 w-5" />
                    )}
                  </span>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        Situación Pastoral / Disciplina
                      </h2>
                      <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]">
                        Solo Pastores y Ancianos
                      </span>
                    </div>

                    {persona.estado !== "MIEMBRO_BAUTIZADO" ? (
                      <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                        La situación pastoral de disciplina aplica únicamente a
                        personas en estado{" "}
                        <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          Miembro Bautizado
                        </strong>
                        .
                      </p>
                    ) : persona.enDisciplina ? (
                      <div className="space-y-1 text-base text-[#1C1B18] dark:text-[#F3F2EE]">
                        <p className="font-semibold text-[#B45309] dark:text-amber-300">
                          Disciplina pastoral activa desde{" "}
                          {formatearFecha(persona.fechaInicioDisciplina ?? null)}
                        </p>
                        {persona.motivoDisciplina ? (
                          <p className="text-sm text-[#57534E] dark:text-[#C8C4BC]">
                            {persona.motivoDisciplina}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                          Sin proceso de disciplina activo. Esta sección es
                          invisible para otros roles.
                        </p>
                        {persona.notaLevantamientoDisciplina ? (
                          <p className="text-xs text-[#57534E] dark:text-[#C8C4BC]">
                            Última restauración:{" "}
                            {persona.notaLevantamientoDisciplina}
                          </p>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                {persona.estado === "MIEMBRO_BAUTIZADO" ? (
                  <button
                    type="button"
                    onClick={() => setModalDisciplinaAbierto(true)}
                    className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <ShieldAlert
                      aria-hidden="true"
                      className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                    />
                    <span>
                      {persona.enDisciplina
                        ? "Levantar disciplina"
                        : "Registrar situación"}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl bg-[#F2EFE9] px-3.5 text-xs font-semibold text-[#78746C] dark:bg-[#242725] dark:text-[#9E9B93]">
                    Solo Miembros Bautizados
                  </span>
                )}
              </div>
            </section>
          ) : null}

          {/* Acción de corrección (solo ADMIN_PASTOR) */}
          {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => {
                  setErrorEliminar(null);
                  setMotivoEliminacion("");
                  setModalEliminarAbierto(true);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FDECEC] px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
              >
                <Trash2 aria-hidden="true" className="h-4 w-4" />
                <span>Eliminar registro por error</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* ============================================================
          PESTAÑA 2: VÍNCULOS (FAMILIA, MINISTERIOS Y CÉLULAS)
      ============================================================ */}
      {tab.id === "vinculos" ? (
        <div className="space-y-5">
          {/* Grupo Familiar */}
          <GrupoFamiliarCard
            personaId={persona.id}
            personaApellido={persona.apellido}
            grupoFamiliar={persona.grupoFamiliar ?? null}
            soloLectura={!puedeModificarPersonas}
            onActualizado={(msg, grupoActualizado) => {
              setMensajeConfirmacion(msg);
              if (grupoActualizado !== undefined) {
                setPersona((prev) =>
                  prev ? { ...prev, grupoFamiliar: grupoActualizado } : prev
                );
              } else {
                void cargarDetalle(true);
              }
            }}
          />

          {/* Ministerios y Equipos (activos e históricos) */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <Users className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Ministerios y Equipos
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Participación activa e historial de servicio en áreas de la iglesia.
                </p>
              </div>
            </div>

            {ministeriosActivos.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Esta persona no tiene asignaciones activas en ministerios.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {ministeriosActivos.map((asig) => {
                  const color = asig.colorAcento || "#005A70";
                  const esEncargado =
                    asig.esEncargado ?? asig.rolEnMinisterio === "TITULAR_LIDER";
                  const esAsistente =
                    asig.rolEnMinisterio === "ASISTENTE_MINISTERIO";
                  const iniciales = asig.ministerioNombre
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0] ?? "")
                    .join("")
                    .toUpperCase();

                  return (
                    <Link
                      key={`${asig.ministerioId}-activo`}
                      href={`/ministerios/${asig.ministerioId}`}
                      className="group relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:hover:border-[#33A1A6] dark:hover:bg-[#1C1E1D]"
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: color }}
                        className="absolute bottom-0 left-0 top-0 w-1.5"
                      />

                      {asig.logoUrl ? (
                        <img
                          src={asig.logoUrl}
                          alt={`Logo de ${asig.ministerioNombre}`}
                          className="ml-1 h-11 w-11 shrink-0 rounded-xl border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          style={{ backgroundColor: color }}
                          className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
                        >
                          {iniciales || "M"}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-base font-semibold text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                            {asig.ministerioNombre}
                          </p>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#78746C] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                          />
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                            {esAsistente ? "Asistente" : "Siervo"}
                          </span>
                          {esEncargado ? (
                            <span className="rounded-full bg-[#005A70] px-2.5 py-0.5 text-xs font-semibold text-white">
                              Encargado
                            </span>
                          ) : null}
                          {asig.esExcepcionAutorizada ? (
                            <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                              Excepción RN-03
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {ministeriosHistoricos.length > 0 ? (
              <div className="mt-5 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Participación histórica (finalizada)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {ministeriosHistoricos.map((asig, idx) => (
                    <Link
                      key={`${asig.ministerioId}-hist-${idx}`}
                      href={`/ministerios/${asig.ministerioId}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/40 px-3.5 py-2.5 text-sm text-[#6E6B63] transition hover:border-[#005A70] dark:border-[#2B2E2C] dark:bg-[#242725]/40 dark:text-[#9E9B93]"
                    >
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {asig.ministerioNombre}
                      </span>
                      <span className="shrink-0 rounded-full bg-[#EFECE6] px-2 py-0.5 text-xs font-semibold text-[#6E6B63] dark:bg-[#2B2E2C] dark:text-[#9E9B93]">
                        {asig.esEncargado ||
                        asig.rolEnMinisterio === "TITULAR_LIDER"
                          ? "Ex Encargado"
                          : "Finalizado"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Células / Grupos Pequeños */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <BookOpen className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Células y Grupos Pequeños
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Participación en células de discipulado y acompañamiento cercano.
                </p>
              </div>
            </div>

            {celulasActivas.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Esta persona no participa actualmente en ninguna célula activa.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {celulasActivas.map((cel) => (
                  <Link
                    key={cel.celulaId}
                    href={`/celulas/${cel.celulaId}`}
                    className="group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 px-4 py-3.5 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: cel.colorAcento || "#005A70" }}
                      className="absolute bottom-0 left-0 top-0 w-1.5"
                    />
                    <div className="ml-1.5 min-w-0">
                      <p className="truncate text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {cel.celulaNombre}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          cel.rolEnCelula === "ENCARGADO"
                            ? "bg-[#005A70] text-white"
                            : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                        }`}
                      >
                        {cel.rolEnCelula === "ENCARGADO"
                          ? "Encargado"
                          : "Asistente"}
                      </span>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#78746C] opacity-60 group-hover:opacity-100" />
                  </Link>
                ))}
              </div>
            )}

            {celulasHistoricas.length > 0 ? (
              <div className="mt-4 border-t border-[#EFECE6] pt-3.5 dark:border-[#2B2E2C]">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Células anteriores
                </p>
                <div className="flex flex-wrap gap-2">
                  {celulasHistoricas.map((cel) => (
                    <Link
                      key={`${cel.celulaId}-hist`}
                      href={`/celulas/${cel.celulaId}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/40 px-3 py-1.5 text-xs font-semibold text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]"
                    >
                      <span>{cel.celulaNombre}</span>
                      <span>·</span>
                      <span>
                        {cel.rolEnCelula === "ENCARGADO"
                          ? "Encargado"
                          : "Asistente"}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Subgrupos / Clases (Escuela Bíblica) */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <GraduationCap className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Subgrupos / Clases
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Participación en clases de Escuela Bíblica y subgrupos ministeriales.
                </p>
              </div>
            </div>

            {subgruposActivos.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Esta persona no participa actualmente en ninguna clase o subgrupo activo.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {subgruposActivos.map((sg) => {
                  const etiquetaRol =
                    sg.rol === "ENCARGADO_CLASE"
                      ? "Encargado de clase"
                      : sg.rol === "MAESTRO"
                        ? "Maestro"
                        : "Alumno";
                  return (
                    <Link
                      key={sg.id}
                      href={`/ministerios/${sg.ministerioId}/clases/${sg.subgrupoId}`}
                      className="group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 px-4 py-3.5 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {sg.subgrupoNombre}
                        </p>
                        <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {sg.ministerioNombre}
                        </p>
                        <span
                          className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            sg.rol === "ENCARGADO_CLASE"
                              ? "bg-[#005A70] text-white"
                              : sg.rol === "MAESTRO"
                                ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                : "bg-[#EFECE6] text-[#1C1B18] dark:bg-[#2B2E2C] dark:text-[#F3F2EE]"
                          }`}
                        >
                          {etiquetaRol}
                        </span>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[#78746C] opacity-60 group-hover:opacity-100" />
                    </Link>
                  );
                })}
              </div>
            )}

            {subgruposHistoricos.length > 0 ? (
              <div className="mt-4 border-t border-[#EFECE6] pt-3.5 dark:border-[#2B2E2C]">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Clases anteriores
                </p>
                <div className="flex flex-wrap gap-2">
                  {subgruposHistoricos.map((sg) => {
                    const etiquetaRol =
                      sg.rol === "ENCARGADO_CLASE"
                        ? "Encargado de clase"
                        : sg.rol === "MAESTRO"
                          ? "Maestro"
                          : "Alumno";
                    return (
                      <Link
                        key={`${sg.id}-hist`}
                        href={`/ministerios/${sg.ministerioId}/clases/${sg.subgrupoId}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/40 px-3 py-1.5 text-xs font-semibold text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]"
                      >
                        <span>{sg.subgrupoNombre}</span>
                        <span>·</span>
                        <span>{etiquetaRol}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {/* ============================================================
          PESTAÑA: PARTICIPACIÓN EN EVENTOS Y CAMPAMENTOS
      ============================================================ */}
      {tab.id === "participaciones" ? (
        <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#EAF4F6] text-[#005A70] dark:bg-[#142D34] dark:text-[#67C6D4]">
                <Calendar aria-hidden="true" className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Participación en Eventos y Campamentos
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Historial sincronizado desde SAAC (campamentos, retiros y roles).
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#F5F3EE] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#57544D] dark:bg-[#242725] dark:text-[#C5C2BA]">
              {participacionesFiltradas.length} registro
              {participacionesFiltradas.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <div className="relative sm:col-span-6">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaPart}
                onChange={(e) => setBusquedaPart(e.target.value)}
                placeholder="Buscar por nombre de evento..."
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-3 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#171918] dark:text-[#F3F2EE]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar por rol en el evento"
                value={filtroRolPart}
                onChange={(e) => setFiltroRolPart(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#171918] dark:text-[#F3F2EE]"
              >
                <option value="TODOS">Todos los roles</option>
                {rolesParticipacionDisponibles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar por año"
                value={filtroAnioPart}
                onChange={(e) => setFiltroAnioPart(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#171918] dark:text-[#F3F2EE]"
              >
                <option value="TODOS">Todos los años</option>
                {aniosParticipacionDisponibles.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {participacionesFiltradas.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#FAF9F6] px-4 py-6 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#171918] dark:text-[#9E9B93]">
              {participacionesEventos.length === 0
                ? "Aún no hay participaciones en eventos o campamentos registradas para esta persona."
                : "No se encontraron participaciones con los filtros seleccionados."}
            </p>
          ) : (
            (() => {
              const totalPart = participacionesFiltradas.length;
              const totalPagPart = Math.max(
                1,
                Math.ceil(totalPart / tamanoPaginaPart)
              );
              const safePagPart = Math.min(paginaPart, totalPagPart);
              const startPart = (safePagPart - 1) * tamanoPaginaPart;
              const endPart = Math.min(totalPart, startPart + tamanoPaginaPart);
              const visiblesPart = participacionesFiltradas.slice(
                startPart,
                endPart
              );

              return (
                <>
                  <ul className="divide-y divide-[#EEEBE4] rounded-xl border border-[#E6E3DC] bg-[#FAF9F6]/60 dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#171918]/60">
                    {visiblesPart.map((part) => (
                      <li
                        key={part.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {part.eventoNombre}
                          </p>
                          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            {part.fechas ?? formatearFecha(part.fechaRegistro)}
                          </p>
                        </div>
                        {part.rol ? (
                          <span className="inline-flex items-center rounded-full bg-[#EAF4F6] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#142D34] dark:text-[#67C6D4]">
                            {part.rol}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    <div className="flex items-center gap-2">
                      <span>
                        Mostrando <strong>{startPart + 1}</strong>–
                        <strong>{endPart}</strong> de{" "}
                        <strong>{totalPart}</strong>
                      </span>
                      <select
                        aria-label="Participaciones por página"
                        value={tamanoPaginaPart}
                        onChange={(e) =>
                          setTamanoPaginaPart(Number(e.target.value) as 10 | 20)
                        }
                        className="h-8 rounded-lg border border-[#E6E3DC] bg-white px-2 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#171918] dark:text-[#F3F2EE]"
                      >
                        <option value={10}>10 / pág</option>
                        <option value={20}>20 / pág</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePagPart <= 1}
                        onClick={() => setPaginaPart((p) => Math.max(1, p - 1))}
                        className="h-8 rounded-lg border border-[#E6E3DC] px-2.5 font-semibold text-[#1C1B18] disabled:opacity-40 dark:border-[#2B2E2C] dark:text-[#F3F2EE]"
                      >
                        Anterior
                      </button>
                      <span className="tabular-nums">
                        Pág. {safePagPart} / {totalPagPart}
                      </span>
                      <button
                        type="button"
                        disabled={safePagPart >= totalPagPart}
                        onClick={() =>
                          setPaginaPart((p) => Math.min(totalPagPart, p + 1))
                        }
                        className="h-8 rounded-lg border border-[#E6E3DC] px-2.5 font-semibold text-[#1C1B18] disabled:opacity-40 dark:border-[#2B2E2C] dark:text-[#F3F2EE]"
                      >
                        Siguiente
                      </button>
                    </div>
                  </div>
                </>
              );
            })()
          )}
        </section>
      ) : null}

      {/* ============================================================
          PESTAÑA 3: CONSEJERÍA CONFIDENCIAL (RN-06)
      ============================================================ */}
      {tab.id === "consejeria" && puedeVerConsejeria ? (
        tabActiva === "consejeria" ? (
          <NotasConfidencialesPersonaPanel
            personaId={persona.id}
            personaNombre={persona.nombreCompleto}
          />
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-10 text-center">
            <Lock
              className="mb-2.5 h-6 w-6 text-[#005A70] dark:text-[#67C6D4]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <p className="text-[15px] font-semibold text-[var(--text)]">
              Consejería Confidencial (RN-06)
            </p>
            <p className="mt-1 max-w-sm text-[13px] text-[var(--text-muted)]">
              Deslizá hasta esta pestaña para consultar las notas autorizadas.
            </p>
          </div>
        )
      ) : null}

      {/* ============================================================
          PESTAÑA 4: PERFIL (SUB-SECCIÓN A: SEGUIMIENTO / SUB-SECCIÓN B: USUARIO)
      ============================================================ */}
      {tab.id === "perfil" ? (
        <div className="space-y-5">
          {/* Sub-sección A: Historial de Seguimiento Operativo (RN-04, restringido a Pastores/Ancianos y Encargados del ministerio/célula) */}
          {(persona as { puedeVerHistorialOperativo?: boolean }).puedeVerHistorialOperativo !== false ? (
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                >
                  <ClipboardList className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Historial de Seguimiento Operativo
                  </h2>
                  <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                    Registro cronológico de visitas, contactos y cambios de etapa (RN-04).
                  </p>
                </div>
              </div>

              {rolPuedeGestionarEstado ? (
                <button
                  type="button"
                  disabled={cambiandoSuscripcion}
                  onClick={() => void manejarToggleSuscripcionSeguimiento()}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition disabled:opacity-60 ${
                    suscriptoSeguimiento
                      ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] hover:bg-[#D4E8EC] dark:border-[#67C6D4] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                      : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {suscriptoSeguimiento ? (
                    <>
                      <BellOff aria-hidden="true" className="h-4 w-4" />
                      <span>Dejar seguimiento</span>
                    </>
                  ) : (
                    <>
                      <Bell
                        aria-hidden="true"
                        className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                      />
                      <span>Suscribirme a seguimiento</span>
                    </>
                  )}
                </button>
              ) : null}
            </div>

            {/* Formulario rápido para nuevo seguimiento operativo */}
            <form
              onSubmit={(e) => void manejarGuardarSeguimientoRapido(e)}
              className="mb-5 space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="seg-rapido-nota"
                  className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Registrar nuevo seguimiento operativo
                </label>
                <select
                  aria-label="Tipo de seguimiento operativo"
                  value={tipoSeguimientoRapido}
                  onChange={(e) => setTipoSeguimientoRapido(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                >
                  <option value="CONTACTO_PASTORAL">Contacto operativo</option>
                  <option value="REINGRESO_VISITA">Nueva visita</option>
                  <option value="ACTUALIZACION_DATOS">Nota administrativa</option>
                </select>
              </div>

              {errorSeguimiento ? (
                <p
                  role="alert"
                  className="text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
                >
                  {errorSeguimiento}
                </p>
              ) : null}

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="seg-rapido-nota"
                  type="text"
                  value={notaSeguimientoRapido}
                  onChange={(e) => setNotaSeguimientoRapido(e.target.value)}
                  placeholder="Ej. Llamamos para confirmar asistencia del domingo (no escribir aquí temas confidenciales)..."
                  className="min-h-[46px] flex-1 rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                />
                <button
                  type="submit"
                  disabled={guardandoSeguimiento}
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  <span>
                    {guardandoSeguimiento ? "Guardando..." : "Registrar"}
                  </span>
                </button>
              </div>
            </form>

            {persona.seguimientosOperativos.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Aún no hay registros de seguimiento operativo para esta persona.
              </p>
            ) : (
              <div className="space-y-4">
                {/* Barra de filtros compacta */}
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/60 p-3 dark:border-[#2B2E2C] dark:bg-[#242725]/40">
                  <div className="relative min-w-[200px] flex-1">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                    />
                    <input
                      type="text"
                      value={busquedaSeg}
                      onChange={(e) => {
                        setBusquedaSeg(e.target.value);
                        setPaginaSeg(1);
                      }}
                      placeholder="Buscar por título o descripción..."
                      aria-label="Buscar en historial de seguimiento"
                      className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-8 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    />
                    {busquedaSeg ? (
                      <button
                        type="button"
                        onClick={() => {
                          setBusquedaSeg("");
                          setPaginaSeg(1);
                        }}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#1C1B18] dark:hover:text-[#F3F2EE]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  <select
                    aria-label="Filtrar por tipo de evento"
                    value={filtroTipoSeg}
                    onChange={(e) => {
                      setFiltroTipoSeg(e.target.value);
                      setPaginaSeg(1);
                    }}
                    className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="TODOS">Todos los tipos</option>
                    {Object.entries(ETIQUETA_TIPO_SEGUIMIENTO).map(
                      ([clave, etiqueta]) => (
                        <option key={clave} value={clave}>
                          {etiqueta}
                        </option>
                      )
                    )}
                  </select>

                  <select
                    aria-label="Filtrar por estado del seguimiento"
                    value={filtroEstadoSeg}
                    onChange={(e) => {
                      setFiltroEstadoSeg(
                        e.target.value as "TODOS" | "PENDIENTE" | "COMPLETADO"
                      );
                      setPaginaSeg(1);
                    }}
                    className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <option value="TODOS">Todos los estados</option>
                    <option value="PENDIENTE">Pendiente</option>
                    <option value="COMPLETADO">Completado</option>
                  </select>

                  {hayFiltrosSegActivos ? (
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaSeg("");
                        setFiltroTipoSeg("TODOS");
                        setFiltroEstadoSeg("TODOS");
                        setPaginaSeg(1);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:text-[#67C6D4] dark:hover:bg-[#005A70]/25"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Limpiar filtros</span>
                    </button>
                  ) : null}
                </div>

                {seguimientosFiltrados.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#E6E3DC] bg-[#F7F5F0]/50 px-4 py-6 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725]/40 dark:text-[#9E9B93]">
                    No hay registros que coincidan con los filtros seleccionados.
                  </p>
                ) : (
                  <>
                    <ol className="space-y-3 border-l-2 border-[#E6E3DC] pl-5 dark:border-[#2B2E2C]">
                      {seguimientosPaginados.map((seg) => (
                        <li
                          key={seg.id}
                          className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/60 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {ETIQUETA_TIPO_SEGUIMIENTO[seg.tipo] ?? seg.tipo}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                seg.completado
                                  ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                                  : "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]"
                              }`}
                            >
                              {seg.completado ? "Completado" : "Pendiente"}
                            </span>
                          </div>
                          <p className="mt-1 text-sm tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                            {formatearFecha(seg.fecha)}
                          </p>
                          <p className="mt-2 text-base text-[#1C1B18] dark:text-[#E5E3DD]">
                            {seg.nota}
                          </p>
                        </li>
                      ))}
                    </ol>

                    <PaginationBar
                      totalItems={seguimientosFiltrados.length}
                      page={paginaSeg}
                      pageSize={tamanoPaginaSeg}
                      onPageChange={setPaginaSeg}
                      onPageSizeChange={(size) => {
                        usuarioCambioTamanoSegRef.current = true;
                        setTamanoPaginaSeg(size);
                        setPaginaSeg(1);
                      }}
                      pageSizeOptions={[5, 10, 20]}
                      itemLabel="registros"
                    />
                  </>
                )}
              </div>
            )}
          </section>
          ) : null}

          {/* Sub-sección B: Configuración de Usuario */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                >
                  <Settings2 className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Configuración de Usuario SAMI
                  </h2>
                  <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                    Cuenta de acceso al sistema vinculada a esta ficha.
                  </p>
                </div>
              </div>

              {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href="/usuarios"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <ExternalLink aria-hidden="true" className="h-4 w-4" />
                    <span>Gestionar en Usuarios</span>
                  </Link>

                  <button
                    type="button"
                    onClick={() => void abrirSelectorUsuario()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
                  >
                    <Link2 aria-hidden="true" className="h-4 w-4" />
                    <span>
                      {mostrandoVincularUsuario
                        ? "Cerrar"
                        : persona.usuarioVinculado
                          ? "Cambiar cuenta"
                          : "Asociar usuario"}
                    </span>
                  </button>
                </div>
              ) : null}
            </div>

            {persona.usuarioVinculado ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
                <div className="space-y-1">
                  <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {persona.usuarioVinculado.email}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      {ETIQUETA_ROL_USUARIO[persona.usuarioVinculado.rol] ??
                        persona.usuarioVinculado.rol}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        persona.usuarioVinculado.activo
                          ? "bg-[#E7F4EC] text-[#166534] dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-[#FDECEC] text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                      }`}
                    >
                      {persona.usuarioVinculado.activo ? "Cuenta activa" : "Cuenta inactiva"}
                    </span>
                  </div>
                </div>

                {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
                  <button
                    type="button"
                    disabled={vinculandoUsuario}
                    onClick={() =>
                      void manejarVincularUsuario(
                        persona.usuarioVinculado!.id,
                        false
                      )
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] dark:bg-[#1C1E1D] dark:text-[#FCA5A5]"
                  >
                    <Unlink aria-hidden="true" className="h-4 w-4" />
                    <span>Desvincular</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <p className="mt-4 text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Esta persona no tiene una cuenta de acceso a SAMI vinculada
                actualmente.
              </p>
            )}

            {usuario?.rol === RolSistema.ADMIN_PASTOR &&
            mostrandoVincularUsuario ? (
              <div className="mt-4 space-y-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <input
                  type="text"
                  value={busquedaUsuarioVinc}
                  onChange={(e) => setBusquedaUsuarioVinc(e.target.value)}
                  placeholder="Buscar cuenta por correo electrónico..."
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                />
                <div className="max-h-48 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  {usuariosDisponibles
                    .filter((u) =>
                      busquedaUsuarioVinc.trim()
                        ? u.email
                            .toLowerCase()
                            .includes(busquedaUsuarioVinc.trim().toLowerCase())
                        : true
                    )
                    .map((u) => {
                      const esActual = persona.usuarioVinculado?.id === u.id;
                      return (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {u.email}
                            </p>
                            <p className="text-xs text-[#78746C]">
                              {u.sinIglesia
                                ? "Cuenta sin iglesia asignada"
                                : u.personaId && !esActual
                                  ? "Vinculada a otra ficha"
                                  : ETIQUETA_ROL_USUARIO[u.rol] ?? u.rol}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={vinculandoUsuario || esActual}
                            onClick={() =>
                              void manejarVincularUsuario(u.id, true)
                            }
                            className="min-h-[40px] shrink-0 rounded-xl bg-[#E6F2F4] px-3.5 text-xs font-semibold text-[#005A70] hover:bg-[#D1E8EC] disabled:opacity-50 dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                          >
                            {esActual ? "Actual" : "Vincular"}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
            </>
          )
        }))}
      />

      {/* Modales */}
      <EditarPersonaModal
        abierto={modalEditarAbierto}
        persona={persona}
        onCerrar={() => setModalEditarAbierto(false)}
        onGuardado={(msg) => {
          invalidatePersonasCache();
          setModalEditarAbierto(false);
          setMensajeConfirmacion(msg);
          void cargarDetalle(true);
        }}
      />

      <CambiarEstadoPersonaModal
        abierto={modalCambiarEstadoAbierto}
        persona={persona}
        onCerrar={() => setModalCambiarEstadoAbierto(false)}
        onExito={manejarCambioEstadoExitoso}
      />

      {esAdminOPastor ? (
        <DisciplinaPastoralModal
          abierto={modalDisciplinaAbierto}
          persona={persona}
          onCerrar={() => setModalDisciplinaAbierto(false)}
          onGuardado={(msg) => {
            setModalDisciplinaAbierto(false);
            setMensajeConfirmacion(msg);
            void cargarDetalle(true);
          }}
        />
      ) : null}

      <PromoverMiembroModal
        abierto={modalPromoverAbierto}
        personaId={persona.id}
        personaNombre={persona.nombreCompleto}
        onCerrar={() => setModalPromoverAbierto(false)}
        onExito={manejarPromocionExitosa}
      />

      <BottomSheet
        open={modalEliminarAbierto}
        title="Eliminar registro por error"
        subtitle={`Esta acción quitará a ${persona.nombreCompleto} del directorio, ministerios y estadísticas, dejando constancia del motivo.`}
        onClose={() => setModalEliminarAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarEliminarPorError(e)}
          className="space-y-4"
        >
          {errorEliminar ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEliminar}
            </div>
          ) : null}

          <div className="rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-3.5 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]">
            Usá esta opción únicamente si el registro fue cargado por error o
            está duplicado. Para personas que dejaron de asistir, se trasladaron
            o fallecieron, utilizá <strong>Cambiar estado</strong>.
          </div>

          <div>
            <label
              htmlFor="motivo-eliminacion"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota obligatoria de justificación *
            </label>
            <textarea
              id="motivo-eliminacion"
              rows={3}
              required
              value={motivoEliminacion}
              onChange={(e) => setMotivoEliminacion(e.target.value)}
              placeholder="Ej. Persona duplicada por error de tipeo en el teléfono al cargar en recepción."
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#B91C1C] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={eliminando}
              onClick={() => setModalEliminarAbierto(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={eliminando}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white transition hover:bg-[#991B1B] disabled:opacity-60"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              <span>
                {eliminando ? "Eliminando..." : "Confirmar Eliminación"}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
