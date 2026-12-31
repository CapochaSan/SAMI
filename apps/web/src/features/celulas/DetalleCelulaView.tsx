"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  Check,
  ClipboardCheck,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Filter,
  Library,
  Lock,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { formatWhatsAppUrl, sanitizePhone } from "@sami/contracts";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaDetalleDto,
  EncuentroCelulaResumenDto,
  EstadoPersonaDto,
  FrecuenciaCelulaDto,
  IntegranteCelulaDto,
  MaterialItemDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnCelulaDto,
  RolSistema,
  TipoSeguimientoCelulaDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "../../components/mobile/ActionBottomSheet";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { BibliotecaExplorerView } from "../biblioteca/BibliotecaExplorerView";
import { AlertasAusenciasBanner } from "../acompanamiento/AlertasAusenciasBanner";
import { CleanTimePicker } from "../../components/ui/CleanTimePicker";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";
import { MaterialBibliotecaCombobox } from "./MaterialBibliotecaCombobox";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
import { NuevaNotaConfidencialModal } from "../consejeria/NuevaNotaConfidencialModal";
import { formatearHorarioCelula } from "./CelulasView";
import { EncuentroDetalleSheet } from "./EncuentroDetalleSheet";

const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
];

const ETIQUETA_TIPO_SEG: Record<TipoSeguimientoCelulaDto, string> = {
  REUNION: "Juntada / Devocional",
  SEGUIMIENTO_PERSONAL: "Seguimiento personal",
  ORACION: "Motivo de oración",
  VISITA: "Visita"
};

export function DetalleCelulaView({ celulaId }: { celulaId: string }) {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const router = useRouter();
  const { setOverride: setMobileHeader } = useMobileHeader();

  const [celula, setCelula] = useState<CelulaDetalleDto | null>(null);
  const puedeGestionar = Boolean(celula?.puedeGestionar);
  const puedeVerEncuentros = celula ? (celula.puedeVerEncuentros ?? puedeGestionar) : true;
  const puedeGestionarIntegrantes = Boolean(
    celula?.puedeGestionarIntegrantes ?? puedeGestionar
  );
  const [notaConfidencialPersona, setNotaConfidencialPersona] = useState<{
    id: string;
    nombre: string;
  } | null>(null);
  const [modalNotaConfidencialAbierto, setModalNotaConfidencialAbierto] =
    useState(false);
  const [encuentros, setEncuentros] = useState<EncuentroCelulaResumenDto[]>([]);
  const [busquedaEnc, setBusquedaEnc] = useState("");
  const [pageEnc, setPageEnc] = useState(1);
  const [pageSizeEnc, setPageSizeEnc] = useState(10);
  const [exportandoEnc, setExportandoEnc] = useState(false);
  const [enviandoRec, setEnviandoRec] = useState(false);
  const [encuentroAbiertoId, setEncuentroAbiertoId] = useState<string | null>(
    null
  );
  const [modalCrearEnc, setModalCrearEnc] = useState(false);
  const [encFecha, setEncFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [encTema, setEncTema] = useState("");
  const [encLugar, setEncLugar] = useState("");
  const [encNotas, setEncNotas] = useState("");
  const [encMaterialId, setEncMaterialId] = useState("");
  const [materialesBib, setMaterialesBib] = useState<MaterialItemDto[]>([]);
  const [guardandoEnc, setGuardandoEnc] = useState(false);

  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [tab, setTab] = useState<
    "integrantes" | "encuentros" | "seguimiento" | "biblioteca"
  >("integrantes");
  const [busquedaMiembros, setBusquedaMiembros] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Modal Sumar personas
  const [modalSumar, setModalSumar] = useState(false);
  const [busquedaModal, setBusquedaModal] = useState("");
  const [filtroMinisterioModal, setFiltroMinisterioModal] = useState("");
  const [filtroEstadoModal, setFiltroEstadoModal] = useState<
    "" | EstadoPersonaDto
  >("");
  const [soloSinCelulaModal, setSoloSinCelulaModal] = useState(false);
  const [filtroSexoModal, setFiltroSexoModal] = useState<"" | "M" | "F">("");
  const [edadMinModal, setEdadMinModal] = useState("");
  const [edadMaxModal, setEdadMaxModal] = useState("");
  const [filtrosSumarMobileOpen, setFiltrosSumarMobileOpen] = useState(false);
  const [personaCelulaMap, setPersonaCelulaMap] = useState<
    Map<string, string[]>
  >(() => new Map());
  const [seleccionados, setSeleccionados] = useState<
    Record<string, RolEnCelulaDto>
  >({});
  const [guardandoSumar, setGuardandoSumar] = useState(false);

  // Modal Editar Célula
  const [modalEditar, setModalEditar] = useState(false);
  const [editNombre, setEditNombre] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editMinId, setEditMinId] = useState("");
  const [editDia, setEditDia] = useState("");
  const [editHora, setEditHora] = useState("");
  const [editHoraFin, setEditHoraFin] = useState("");
  const [editFreq, setEditFreq] = useState<FrecuenciaCelulaDto>("SEMANAL");
  const [editLugar, setEditLugar] = useState("");
  const [editColorAcento, setEditColorAcento] = useState("#005A70");
  const [editUmbralAusencias, setEditUmbralAusencias] = useState("");
  const [guardandoEdit, setGuardandoEdit] = useState(false);

  // Seguimiento
  const [segTipo, setSegTipo] = useState<TipoSeguimientoCelulaDto>("REUNION");
  const [segPersonaId, setSegPersonaId] = useState("");
  const [segFecha, setSegFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [segNota, setSegNota] = useState("");
  const [guardandoSeg, setGuardandoSeg] = useState(false);

  // Eliminar
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [menuAccionesMobile, setMenuAccionesMobile] = useState(false);
  const [selectedIntegranteMobile, setSelectedIntegranteMobile] =
    useState<IntegranteCelulaDto | null>(null);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setError(null);
      try {
        const [det, encs, mins, pers] = await Promise.all([
          samiWebApi.obtenerDetalleCelula(celulaId),
          samiWebApi
            .listarEncuentrosCelula({ celulaId })
            .catch(() => ({ total: 0, items: [] })),
          samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
          samiWebApi.listarPersonas().catch(() => ({ total: 0, items: [] }))
        ]);
        setCelula(det);
        setEncuentros(encs.items);
        setMinisterios(mins.items);
        setTodasPersonas(
          [...pers.items].sort((a, b) =>
            a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
          )
        );
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el detalle de esta célula."
        );
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [celulaId]
  );

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab");
    if (
      t === "encuentros" ||
      t === "seguimiento" ||
      t === "integrantes" ||
      t === "biblioteca"
    ) {
      setTab(t);
    }
  }, []);

  // Encabezado móvil contextual con el nombre y color de la célula
  useEffect(() => {
    if (!celula) return;
    setMobileHeader({
      title: celula.nombre,
      colorAcento: celula.colorAcento,
      backHref: "/celulas",
      ocultarFabMobile: true
    });
    return () => setMobileHeader(null);
  }, [celula, setMobileHeader]);

  const todosIntegrantes: IntegranteCelulaDto[] = useMemo(() => {
    if (!celula) return [];
    return [...celula.encargadosDetalle, ...celula.asistentesDetalle];
  }, [celula]);

  const integrantesFiltrados = useMemo(() => {
    const q = busquedaMiembros.trim();
    if (!q) return todosIntegrantes;
    return todosIntegrantes.filter(
      (i) =>
        coincideTextoNormalizado(i.nombreCompleto, q) ||
        (i.telefono ?? "").includes(q)
    );
  }, [todosIntegrantes, busquedaMiembros]);

  const integrantesPaginados = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return integrantesFiltrados.slice(inicio, inicio + pageSize);
  }, [integrantesFiltrados, page, pageSize]);

  const idsActuales = useMemo(
    () => new Set(todosIntegrantes.map((i) => i.personaId)),
    [todosIntegrantes]
  );

  useEffect(() => {
    if (!modalSumar) return;
    samiWebApi
      .listarCelulas()
      .then((res) => {
        const m = new Map<string, string[]>();
        for (const c of res.items) {
          if (c.id === celulaId) continue;
          for (const enc of c.encargados ?? []) {
            const list = m.get(enc.personaId) ?? [];
            if (!list.includes(c.nombre)) list.push(c.nombre);
            m.set(enc.personaId, list);
          }
        }
        setPersonaCelulaMap(m);
      })
      .catch(() => undefined);
  }, [modalSumar, celulaId]);

  const candidatosModal = useMemo(() => {
    const q = busquedaModal.trim();
    const minAge = edadMinModal.trim() ? Number(edadMinModal) : null;
    const maxAge = edadMaxModal.trim() ? Number(edadMaxModal) : null;
    const hoy = new Date();
    return todasPersonas.filter((p) => {
      if (idsActuales.has(p.id)) return false;
      if (
        soloSinCelulaModal &&
        (personaCelulaMap.get(p.id)?.length ?? 0) > 0
      ) {
        return false;
      }
      if (
        filtroMinisterioModal &&
        !(p.ministerios ?? []).some(
          (m) => m.ministerioId === filtroMinisterioModal
        )
      ) {
        return false;
      }
      if (filtroEstadoModal && p.estado !== filtroEstadoModal) {
        return false;
      }
      if (filtroSexoModal) {
        const sx = ((p as { sexo?: string | null }).sexo ?? "").toUpperCase();
        if (filtroSexoModal === "M" && sx !== "M" && sx !== "MASCULINO") {
          return false;
        }
        if (filtroSexoModal === "F" && sx !== "F" && sx !== "FEMENINO") {
          return false;
        }
      }
      if (minAge !== null || maxAge !== null) {
        const fn = (p as { fechaNacimiento?: string | null }).fechaNacimiento;
        if (!fn) return false;
        const dob = new Date(fn.includes("T") ? fn : `${fn}T00:00:00`);
        if (Number.isNaN(dob.getTime())) return false;
        let edad = hoy.getFullYear() - dob.getFullYear();
        const mo = hoy.getMonth() - dob.getMonth();
        if (mo < 0 || (mo === 0 && hoy.getDate() < dob.getDate())) edad -= 1;
        if (minAge !== null && Number.isFinite(minAge) && edad < minAge) {
          return false;
        }
        if (maxAge !== null && Number.isFinite(maxAge) && edad > maxAge) {
          return false;
        }
      }
      if (!q) return true;
      return (
        coincideTextoNormalizado(p.nombreCompleto, q) ||
        (p.telefono ?? "").includes(q) ||
        ((p as { dni?: string | null }).dni ?? "").includes(q)
      );
    });
  }, [
    todasPersonas,
    idsActuales,
    busquedaModal,
    filtroMinisterioModal,
    filtroEstadoModal,
    soloSinCelulaModal,
    filtroSexoModal,
    edadMinModal,
    edadMaxModal,
    personaCelulaMap
  ]);

  const filtrosSumarActivosCount = useMemo(() => {
    let n = 0;
    if (soloSinCelulaModal) n += 1;
    if (filtroMinisterioModal) n += 1;
    if (filtroEstadoModal) n += 1;
    if (filtroSexoModal) n += 1;
    if (edadMinModal.trim() || edadMaxModal.trim()) n += 1;
    return n;
  }, [
    soloSinCelulaModal,
    filtroMinisterioModal,
    filtroEstadoModal,
    filtroSexoModal,
    edadMinModal,
    edadMaxModal
  ]);

  const todosVisiblesSeleccionados = useMemo(
    () =>
      candidatosModal.length > 0 &&
      candidatosModal.every((p) => p.id in seleccionados),
    [candidatosModal, seleccionados]
  );

  function alternarSeleccionarTodosVisibles() {
    setSeleccionados((prev) => {
      if (todosVisiblesSeleccionados) {
        const next = { ...prev };
        for (const c of candidatosModal) {
          delete next[c.id];
        }
        return next;
      }
      const next = { ...prev };
      for (const c of candidatosModal) {
        if (!(c.id in next)) {
          next[c.id] = "ASISTENTE";
        }
      }
      return next;
    });
  }

  function abrirEditar() {
    if (!celula) return;
    setEditNombre(celula.nombre);
    setEditDesc(celula.descripcion);
    setEditMinId(celula.ministerioId ?? "");
    setEditDia(celula.diaSemana === null ? "" : String(celula.diaSemana));
    setEditHora(celula.horario ?? "");
    setEditHoraFin(celula.horaFin ?? "");
    setEditFreq(celula.frecuencia);
    setEditLugar(celula.lugar);
    setEditColorAcento(celula.colorAcento || "#005A70");
    setEditUmbralAusencias(
      celula.umbralAusenciasConsecutivas != null
        ? String(celula.umbralAusenciasConsecutivas)
        : ""
    );
    setModalEditar(true);
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    if (!celula) return;
    setGuardandoEdit(true);
    setError(null);
    try {
      const res = await samiWebApi.actualizarCelula(celula.id, {
        nombre: editNombre.trim(),
        descripcion: editDesc.trim(),
        ministerioId: editMinId || null,
        diaSemana: editDia === "" ? null : Number(editDia),
        horario: editHora.trim() || null,
        horaFin: editHoraFin.trim() || null,
        frecuencia: editFreq,
        lugar: editLugar.trim(),
        colorAcento: editColorAcento,
        colorHex: editColorAcento,
        umbralAusenciasConsecutivas:
          editUmbralAusencias === "" ? null : Number(editUmbralAusencias)
      });
      setCelula(res.celula);
      setModalEditar(false);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la célula."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function manejarSumar(e: FormEvent) {
    e.preventDefault();
    if (!celula) return;
    const ids = Object.keys(seleccionados);
    if (ids.length === 0) return;

    setGuardandoSumar(true);
    setError(null);
    try {
      const res = await samiWebApi.agregarIntegrantesCelula(
        celula.id,
        ids.map((personaId) => ({
          personaId,
          rolEnCelula: seleccionados[personaId] ?? "ASISTENTE"
        }))
      );
      setCelula(res.celula);
      setSeleccionados({});
      setModalSumar(false);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos sumar a las personas seleccionadas."
      );
    } finally {
      setGuardandoSumar(false);
    }
  }

  async function manejarCambiarRol(personaId: string, rol: RolEnCelulaDto) {
    if (!celula) return;
    try {
      const res = await samiWebApi.actualizarRolIntegranteCelula(
        celula.id,
        personaId,
        rol
      );
      setCelula(res.celula);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el rol."
      );
    }
  }

  async function manejarQuitar(personaId: string) {
    if (!celula) return;
    try {
      const res = await samiWebApi.quitarIntegranteCelula(celula.id, personaId);
      setCelula(res.celula);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante."
      );
    }
  }

  async function manejarAgregarSeguimiento(e: FormEvent) {
    e.preventDefault();
    if (!celula || segNota.trim().length < 3) return;
    setGuardandoSeg(true);
    setError(null);
    try {
      const res = await samiWebApi.crearSeguimientoCelula(celula.id, {
        personaId: segPersonaId || null,
        tipo: segTipo,
        fecha: segFecha,
        nota: segNota.trim()
      });
      setCelula(res.celula);
      setSegNota("");
      setSegPersonaId("");
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar la nota."
      );
    } finally {
      setGuardandoSeg(false);
    }
  }

  async function manejarEliminarSeg(segId: string) {
    if (!celula) return;
    try {
      const res = await samiWebApi.eliminarSeguimientoCelula(celula.id, segId);
      setCelula(res.celula);
      setConfirmacion(res.mensaje);
    } catch {
      // Silenciar
    }
  }

  useEffect(() => {
    if (!modalCrearEnc) return;
    void samiWebApi
      .listarMateriales()
      .then((res) => setMaterialesBib(res.items))
      .catch(() => setMaterialesBib([]));
  }, [modalCrearEnc]);

  async function manejarCrearEncuentroLocal(e: FormEvent) {
    e.preventDefault();
    if (!celula) return;
    setGuardandoEnc(true);
    setError(null);
    try {
      const res = await samiWebApi.crearEncuentroCelula(celula.id, {
        fecha: encFecha,
        tema: encTema.trim(),
        lugar: encLugar.trim(),
        notasGenerales: encNotas.trim(),
        materialId: encMaterialId || null
      });
      setModalCrearEnc(false);
      setEncTema("");
      setEncNotas("");
      setEncMaterialId("");
      setConfirmacion(res.mensaje);
      await cargar(true);
      setEncuentroAbiertoId(res.encuentro.id);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear el encuentro."
      );
    } finally {
      setGuardandoEnc(false);
    }
  }

  const encuentrosFiltrados = useMemo(() => {
    const q = busquedaEnc.trim();
    if (!q) return encuentros;
    return encuentros.filter(
      (e) =>
        coincideTextoNormalizado(e.tema, q) ||
        coincideTextoNormalizado(e.lugar, q) ||
        coincideTextoNormalizado(e.notasGenerales, q)
    );
  }, [encuentros, busquedaEnc]);

  const encuentrosPaginados = useMemo(() => {
    const ini = (pageEnc - 1) * pageSizeEnc;
    return encuentrosFiltrados.slice(ini, ini + pageSizeEnc);
  }, [encuentrosFiltrados, pageEnc, pageSizeEnc]);

  const ultimoRecordatorioIso =
    (celula as (typeof celula & { ultimoRecordatorioAt?: string | null }) | null)
      ?.ultimoRecordatorioAt ?? null;
  const enCooldownRec = Boolean(
    ultimoRecordatorioIso &&
      Date.now() - new Date(ultimoRecordatorioIso).getTime() <
        24 * 60 * 60 * 1000
  );
  const horaRecordatorioHoy =
    ultimoRecordatorioIso && enCooldownRec
      ? new Intl.DateTimeFormat("es-AR", {
          timeZone: "America/Argentina/Cordoba",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(new Date(ultimoRecordatorioIso))
      : null;

  async function manejarEnviarRecordatorio() {
    if (!celula || enCooldownRec) return;
    setEnviandoRec(true);
    setError(null);
    try {
      const res = await samiWebApi.enviarRecordatorioAsistenciaCelula(
        celula.id
      );
      setConfirmacion(res.mensaje);
      setCelula((prev) =>
        prev
          ? ({
              ...prev,
              ultimoRecordatorioAt: new Date().toISOString()
            } as typeof prev)
          : prev
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el recordatorio."
      );
    } finally {
      setEnviandoRec(false);
    }
  }

  async function manejarExportarEncuentrosCelula(formato: "pdf" | "csv") {
    if (!celula || encuentrosFiltrados.length === 0) return;
    setExportandoEnc(true);
    setError(null);
    try {
      const promPct = Math.round(
        encuentrosFiltrados.reduce(
          (acc, e) =>
            acc +
            (e.totalIntegrantes > 0
              ? (e.totalPresentes / e.totalIntegrantes) * 100
              : 0),
          0
        ) / encuentrosFiltrados.length
      );
      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: `Encuentros · ${celula.nombre}`,
        subtitulo: `${encuentrosFiltrados.length} encuentro(s) · Asistencia promedio ${promPct}%`,
        nombreArchivoBase: `SAMI-Encuentros-${celula.nombre.replace(/[^a-zA-Z0-9]+/g, "-")}`,
        resumen: [
          `Célula: ${celula.nombre}`,
          `Total encuentros listados: ${encuentrosFiltrados.length}`,
          `Asistencia promedio: ${promPct}%`
        ],
        kpiCards: [
          {
            etiqueta: "Encuentros",
            valor: String(encuentrosFiltrados.length),
            color: celula.colorAcento || "#005A70"
          },
          {
            etiqueta: "Asistencia prom.",
            valor: `${promPct}%`,
            color: "#0F766E"
          }
        ],
        columnas: ["Fecha", "Tema visto", "Lugar", "Asistencia"],
        proporcionesColumnas: [16, 44, 24, 16],
        filas: encuentrosFiltrados.map((e) => [
          e.fecha.slice(0, 10),
          e.tema || "Sin tema",
          e.lugar || "—",
          `${e.totalPresentes}/${e.totalIntegrantes}`
        ])
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar los encuentros."
      );
    } finally {
      setExportandoEnc(false);
    }
  }

  async function manejarEliminarCelula() {
    if (!celula) return;
    setEliminando(true);
    try {
      await samiWebApi.eliminarCelula(celula.id);
      router.push("/celulas");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar la célula."
      );
      setEliminando(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 text-sm text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        Cargando célula...
      </div>
    );
  }

  if (!celula) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          {error || "No encontramos esta célula."}
        </p>
        <Link
          href="/celulas"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#005A70] underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a Células</span>
        </Link>
      </div>
    );
  }

  const mobileCellActions: ActionSheetItem[] = [
    ...(puedeGestionar
      ? [
          {
            id: "cel-edit",
            label: "Editar célula",
            description: "Nombre, horario, lugar o ministerio",
            icon: Pencil,
            tone: "accent" as const,
            onClick: abrirEditar
          },
          {
            id: "cel-delete",
            label: "Eliminar célula",
            description: "Las personas del directorio no se borran",
            icon: Trash2,
            tone: "danger" as const,
            onClick: () => setConfirmandoEliminar(true)
          }
        ]
      : [])
  ];

  const mobileIntegranteActions: ActionSheetItem[] = selectedIntegranteMobile
    ? [
        {
          id: "int-ficha",
          label: "Ver ficha de persona",
          icon: ArrowUpRight,
          tone: "accent",
          onClick: () => router.push(`/personas/${selectedIntegranteMobile.personaId}`)
        },
        ...(puedeGestionar
          ? [
              {
                id: "int-rol",
                label:
                  selectedIntegranteMobile.rolEnCelula === "ENCARGADO"
                    ? "Cambiar a Asistente"
                    : "Promover a Encargado",
                icon: Check,
                onClick: () =>
                  void manejarCambiarRol(
                    selectedIntegranteMobile.personaId,
                    selectedIntegranteMobile.rolEnCelula === "ENCARGADO"
                      ? "ASISTENTE"
                      : "ENCARGADO"
                  )
              }
            ]
          : []),
        ...(usuario?.esAncianoOPastor
          ? [
              {
                id: "int-nota",
                label: "Nota confidencial (RN-06)",
                description: "Registro pastoral privado en Consejería",
                icon: Lock,
                tone: "accent" as const,
                onClick: () => {
                  setNotaConfidencialPersona({
                    id: selectedIntegranteMobile.personaId,
                    nombre: selectedIntegranteMobile.nombreCompleto
                  });
                  setModalNotaConfidencialAbierto(true);
                }
              }
            ]
          : []),
        ...(puedeGestionarIntegrantes
          ? [
              {
                id: "int-remove",
                label: "Quitar de la célula",
                icon: UserMinus,
                tone: "danger" as const,
                onClick: () =>
                  void manejarQuitar(selectedIntegranteMobile.personaId)
              }
            ]
          : [])
      ]
    : [];

  const cellHeaderSlot = (
    <div className="space-y-2.5 md:space-y-4">
      <div className="hidden lg:block">
        <Link
          href="/celulas"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:text-[#F3F2EE]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a Células</span>
        </Link>
      </div>

      {/* Resumen compacto en mobile / completo en desktop */}
      <section className="relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 md:rounded-2xl md:p-5 md:shadow-saac">
        <span
          aria-hidden="true"
          style={{ backgroundColor: celula.colorAcento || "#005A70" }}
          className="absolute left-0 right-0 top-0 h-1 md:h-1.5"
        />

        <div className="flex flex-col gap-2.5 pt-0.5 md:flex-row md:flex-wrap md:items-start md:justify-between md:gap-3 md:pt-1">
          <div className="min-w-0">
            <h1 className="hidden text-[20px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE] lg:block">
              {celula.nombre}
            </h1>

            {/* Metadata compacta y adaptable en mobile (sin recortar badges) */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs md:mt-1 md:gap-2">
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--surface-soft)] px-2.5 py-1 font-medium text-[var(--text)]">
                <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{formatearHorarioCelula(celula)}</span>
              </span>

              {celula.ministerioId && celula.ministerioNombre ? (
                <Link
                  href={`/ministerios/${celula.ministerioId}`}
                  style={{
                    backgroundColor: `${celula.ministerioColor || "#005A70"}1A`,
                    color: celula.ministerioColor || "#005A70"
                  }}
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 font-semibold hover:underline"
                >
                  <span>{celula.ministerioNombre}</span>
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.75} />
                </Link>
              ) : null}

              {celula.lugar ? (
                <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[var(--text-muted)]">
                  <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{celula.lugar}</span>
                </span>
              ) : null}
            </div>
          </div>

          {(puedeGestionar || puedeGestionarIntegrantes) ? (
            <>
              {/* Fila compacta en mobile: Sumar · Recordar · ⋯ */}
              <div className="flex items-center gap-2 md:hidden">
                {puedeGestionarIntegrantes ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSeleccionados({});
                      setBusquedaModal("");
                      setModalSumar(true);
                    }}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-[14px] font-semibold text-white"
                  >
                    <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Sumar</span>
                  </button>
                ) : null}
                {puedeGestionar && esAdmin ? (
                  <button
                    type="button"
                    disabled={enviandoRec || enCooldownRec}
                    onClick={() => void manejarEnviarRecordatorio()}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[13.5px] font-semibold text-[var(--text)] disabled:opacity-60"
                  >
                    <BellRing className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} />
                    <span className="truncate">
                      {enviandoRec
                        ? "Enviando..."
                        : enCooldownRec && horaRecordatorioHoy
                          ? `Hoy ${horaRecordatorioHoy}`
                          : "Recordar"}
                    </span>
                  </button>
                ) : null}
                {puedeGestionar ? (
                  <button
                    type="button"
                    aria-label="Más acciones de célula"
                    onClick={() => setMenuAccionesMobile(true)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                  >
                    <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              {/* Botones completos en escritorio */}
              <div className="hidden flex-wrap items-center gap-1.5 md:flex">
              {puedeGestionar && esAdmin ? (
                <button
                  type="button"
                  disabled={enviandoRec || enCooldownRec}
                  onClick={() => void manejarEnviarRecordatorio()}
                  title={
                    enCooldownRec && horaRecordatorioHoy
                      ? `Recordado hoy ${horaRecordatorioHoy} hs`
                      : "Enviar recordatorio de asistencia por correo a los encargados"
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <BellRing className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>
                    {enviandoRec
                      ? "Enviando..."
                      : enCooldownRec && horaRecordatorioHoy
                        ? `Recordado hoy ${horaRecordatorioHoy}`
                        : "Recordar asistencia"}
                  </span>
                </button>
              ) : null}
              {puedeGestionarIntegrantes ? (
                <button
                  type="button"
                  onClick={() => {
                    setSeleccionados({});
                    setBusquedaModal("");
                    setModalSumar(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Sumar</span>
                </button>
              ) : null}
              {puedeGestionar ? (
                <>
              <button
                type="button"
                onClick={abrirEditar}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmandoEliminar((p) => !p)}
                aria-label="Eliminar célula"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
                </>
              ) : null}
              </div>
            </>
          ) : null}
        </div>

        {confirmandoEliminar ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-xs">
            <span className="font-semibold text-[#991B1B]">
              ¿Eliminar esta célula? Las personas del directorio no se borran.
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmandoEliminar(false)}
                className="min-h-[36px] rounded-lg bg-white px-3 py-1 font-semibold text-[#1C1B18]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={eliminando}
                onClick={() => void manejarEliminarCelula()}
                className="min-h-[36px] rounded-lg bg-[#B91C1C] px-3 py-1 font-semibold text-white"
              >
                {eliminando ? "Eliminando..." : "Sí, eliminar"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {confirmacion ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 py-2.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
          <span>{confirmacion}</span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <AlertasAusenciasBanner ambito="CELULA" ambitoId={celula.id} />

      {error ? (
        <div className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]">
          {error}
        </div>
      ) : null}
    </div>
  );

  const activeCellTab = !puedeVerEncuentros && tab === "encuentros" ? "integrantes" : tab;

  return (
    <div>
      <SwipeableTabPager
        ariaLabel="Subsecciones de la célula"
        accentColor={celula.colorAcento || "#005A70"}
        activeTabId={activeCellTab}
        onTabChange={(id) =>
          setTab(
            id as "integrantes" | "encuentros" | "seguimiento" | "biblioteca"
          )
        }
        headerSlot={cellHeaderSlot}
        tabs={[
          {
            id: "integrantes",
            label: "Integrantes",
            badgeCount: todosIntegrantes.length,
            icon: <Users className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
        <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] md:rounded-2xl md:shadow-saac">
          <div className="border-b border-[var(--border)] p-3 md:p-3.5">
            <div className="relative">
              <Search
                aria-hidden="true"
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={busquedaMiembros}
                onChange={(e) => {
                  setBusquedaMiembros(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar integrante de la célula..."
                className="h-11 w-full rounded-xl bg-[var(--surface-soft)] pl-9 pr-3 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:bg-[var(--surface)] focus:outline-none md:min-h-[40px] md:h-10 md:text-sm"
              />
            </div>
          </div>

          {integrantesFiltrados.length === 0 ? (
            <p className="p-6 text-center text-sm text-[var(--text-muted)]">
              Todavía no hay personas en esta célula.
            </p>
          ) : (
            <>
            {/* Mobile compact 2-line scan rows */}
            <ul className="divide-y divide-[var(--border)] md:hidden">
              {integrantesPaginados.map((i) => {
                const waUrl = formatWhatsAppUrl(i.telefono);
                const telMostrar = sanitizePhone(i.telefono);
                return (
                  <li
                    key={i.personaId}
                    className="flex min-h-[68px] items-center justify-between gap-2.5 px-3.5 py-3"
                  >
                    <Link
                      href={`/personas/${i.personaId}`}
                      className="min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[15px] font-medium text-[var(--text)]">
                          <HighlightedText
                            text={i.nombreCompleto}
                            query={busquedaMiembros}
                          />
                        </span>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                            i.rolEnCelula === "ENCARGADO"
                              ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                              : "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                          }`}
                        >
                          {i.rolEnCelula === "ENCARGADO"
                            ? "Encargado"
                            : "Asistente"}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] tabular-nums text-[var(--text-muted)]">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#005A70] dark:bg-[#67C6D4]" />
                        <span className="truncate">
                          {ETIQUETA_ESTADO_PERSONA[i.estado]}
                          {" · "}
                          {telMostrar || "Sin teléfono"}
                          {i.edad !== null ? ` · ${i.edad} años` : ""}
                        </span>
                      </p>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Escribir por WhatsApp a ${i.nombreCompleto}`}
                          className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] text-[#005A70] active:scale-[0.96] dark:text-[#7DD3DF]"
                        >
                          <MessageCircle
                            className="h-[18px] w-[18px]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setSelectedIntegranteMobile(i)}
                        aria-label={`Más opciones para ${i.nombreCompleto}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] active:scale-[0.96]"
                      >
                        <MoreHorizontal
                          className="h-[18px] w-[18px]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Desktop rows preserved */}
            <ul className="hidden divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:block">
              {integrantesPaginados.map((i) => {
                const waUrl = formatWhatsAppUrl(i.telefono);
                const telMostrar = sanitizePhone(i.telefono);
                return (
                  <li
                    key={i.personaId}
                    className="space-y-2.5 px-4 py-3.5"
                  >
                    {/* Fila 1: Nombre completo + badge de rol + botón compacto de WhatsApp a la derecha */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          href={`/personas/${i.personaId}`}
                          className="break-words text-[16px] font-semibold leading-snug text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                        >
                          <HighlightedText
                            text={i.nombreCompleto}
                            query={busquedaMiembros}
                          />
                        </Link>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                            i.rolEnCelula === "ENCARGADO"
                              ? "border border-[#B7DDE3] bg-[#E6F2F4] text-[#005A70] dark:border-[#1E4B55] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                              : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                          }`}
                        >
                          {i.rolEnCelula === "ENCARGADO"
                            ? "Encargado"
                            : "Asistente"}
                        </span>
                      </div>

                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Escribir por WhatsApp a ${i.nombreCompleto}`}
                          title="Escribir por WhatsApp"
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#E6F2F4] px-3 text-[13px] font-semibold text-[#005A70] transition active:scale-[0.98] [@media(hover:hover)]:hover:bg-[#D2EAEE] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                        >
                          <MessageCircle
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </a>
                      ) : null}
                    </div>

                    {/* Fila 2: Píldora de estado (nowrap) + teléfono/edad a la izquierda, selector de rol + quitar a la derecha */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <EstadoBadge estado={i.estado} />
                        <span className="text-[13.5px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {telMostrar || "Sin teléfono"}
                          {i.edad !== null ? ` · ${i.edad} años` : ""}
                        </span>
                      </div>

                      {(puedeGestionar || puedeGestionarIntegrantes || usuario?.esAncianoOPastor) ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          {usuario?.esAncianoOPastor ? (
                            <button
                              type="button"
                              onClick={() => {
                                setNotaConfidencialPersona({
                                  id: i.personaId,
                                  nombre: i.nombreCompleto
                                });
                                setModalNotaConfidencialAbierto(true);
                              }}
                              title="Crear nota confidencial (Consejería RN-06)"
                              aria-label={`Crear nota confidencial para ${i.nombreCompleto}`}
                              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#67C6D4]"
                            >
                              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Nota confidencial</span>
                            </button>
                          ) : null}

                          {puedeGestionar ? (
                            <select
                              aria-label={`Rol de ${i.nombreCompleto}`}
                              value={i.rolEnCelula}
                              onChange={(e) =>
                                void manejarCambiarRol(
                                  i.personaId,
                                  e.target.value as RolEnCelulaDto
                                )
                              }
                              className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-sm font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                            >
                              <option value="ENCARGADO">Encargado</option>
                              <option value="ASISTENTE">Asistente</option>
                            </select>
                          ) : null}

                          {puedeGestionarIntegrantes ? (
                            <button
                              type="button"
                              onClick={() => void manejarQuitar(i.personaId)}
                              aria-label={`Quitar a ${i.nombreCompleto} de la célula`}
                              title="Quitar de la célula"
                              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F5F3EE] text-[#B91C1C] transition hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
                            >
                              <UserMinus className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
            </>
          )}

          <PaginationBar
            totalItems={integrantesFiltrados.length}
            page={page}
            pageSize={pageSize}
            pageSizeOptions={[10, 15, 30, 50]}
            itemLabel="integrantes"
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </section>
            )
          },
          ...(puedeVerEncuentros
            ? [
                {
                  id: "encuentros",
                  label: "Encuentros",
                  badgeCount: encuentros.length,
                  icon: <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />,
                  render: () => (
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaEnc}
                onChange={(e) => {
                  setBusquedaEnc(e.target.value);
                  setPageEnc(1);
                }}
                placeholder="Buscar por tema, lugar o nota..."
                className="min-h-[40px] w-full rounded-xl bg-white pl-9 pr-3 text-sm text-[#1C1B18] ring-1 ring-[#E6E3DC] focus:outline-none focus:ring-2 focus:ring-[#005A70] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:ring-[#2B2E2C]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {encuentrosFiltrados.length > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={exportandoEnc}
                    onClick={() => void manejarExportarEncuentrosCelula("pdf")}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#005A70]" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={exportandoEnc}
                    onClick={() => void manejarExportarEncuentrosCelula("csv")}
                    className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Excel</span>
                  </button>
                </>
              ) : null}
              {puedeGestionar ? (
                <button
                  type="button"
                  onClick={() => {
                    setEncLugar(celula.lugar ?? "");
                    setModalCrearEnc(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657] sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nuevo encuentro</span>
                </button>
              ) : null}
            </div>
          </div>

          {encuentrosFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {encuentros.length === 0
                  ? `Todavía no hay encuentros cargados en ${celula.nombre}`
                  : "Ningún encuentro coincide con la búsqueda"}
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Creá un encuentro para tomar asistencia y registrar notas
                generales.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="grid grid-cols-1 gap-3 p-3.5 md:grid-cols-2 sm:p-4">
                {encuentrosPaginados.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setEncuentroAbiertoId(e.id)}
                    className="rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0]/55 p-4 text-left transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/60 dark:hover:bg-[#1C1E1D]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[#78746C]">
                        {new Date(
                          `${e.fecha.slice(0, 10)}T12:00:00`
                        ).toLocaleDateString("es-AR", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric"
                        })}
                      </span>
                      <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                        {e.totalPresentes} / {e.totalIntegrantes} presentes
                      </span>
                    </div>
                    <p className="mt-1.5 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      <HighlightedText
                        text={e.tema || "Encuentro de célula"}
                        query={busquedaEnc}
                      />
                    </p>
                    {e.lugar ? (
                      <p className="mt-1 flex items-center gap-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          <HighlightedText
                            text={e.lugar}
                            query={busquedaEnc}
                          />
                        </span>
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>
              <PaginationBar
                totalItems={encuentrosFiltrados.length}
                page={pageEnc}
                pageSize={pageSizeEnc}
                pageSizeOptions={[10, 20, 50]}
                itemLabel="encuentros"
                onPageChange={setPageEnc}
                onPageSizeChange={setPageSizeEnc}
              />
            </div>
          )}

          <EncuentroDetalleSheet
            encuentroId={encuentroAbiertoId}
            onClose={() => setEncuentroAbiertoId(null)}
            onUpdated={(msg) => {
              if (msg) setConfirmacion(msg);
              void cargar(true);
            }}
            onDeleted={(msg) => {
              if (msg) setConfirmacion(msg);
              void cargar(true);
            }}
          />

          <BottomSheet
            open={modalCrearEnc && puedeGestionar}
            title={`Nuevo encuentro · ${celula.nombre}`}
            subtitle="Al crearlo se abrirá la lista para tomar asistencia."
            closeOnBackdropClick={false}
            onClose={() => setModalCrearEnc(false)}
          >
            <form
              onSubmit={(e) => void manejarCrearEncuentroLocal(e)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="det-enc-fecha"
                    className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Fecha *
                  </label>
                  <input
                    id="det-enc-fecha"
                    type="date"
                    required
                    value={encFecha}
                    onChange={(e) => setEncFecha(e.target.value)}
                    className="ios-date-input min-h-[46px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="det-enc-lugar"
                    className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Lugar
                  </label>
                  <input
                    id="det-enc-lugar"
                    type="text"
                    value={encLugar}
                    onChange={(e) => setEncLugar(e.target.value)}
                    placeholder="Casa anfitriona, salón..."
                    className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="det-enc-tema"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Tema visto *
                </label>
                <input
                  id="det-enc-tema"
                  type="text"
                  required
                  minLength={2}
                  value={encTema}
                  onChange={(e) => setEncTema(e.target.value)}
                  placeholder="Ej. Estudio de Romanos 8"
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label
                  htmlFor="det-enc-material"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Material utilizado (opcional)
                </label>
                <MaterialBibliotecaCombobox
                  id="det-enc-material"
                  value={encMaterialId}
                  onChange={setEncMaterialId}
                  materiales={materialesBib}
                  celulaId={celula.id}
                />
              </div>
              <div>
                <label
                  htmlFor="det-enc-notas"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Notas generales (opcional)
                </label>
                <textarea
                  id="det-enc-notas"
                  rows={2}
                  value={encNotas}
                  onChange={(e) => setEncNotas(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalCrearEnc(false)}
                  className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEnc}
                  className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                >
                  {guardandoEnc ? "Creando..." : "Crear y tomar asistencia"}
                </button>
              </div>
            </form>
          </BottomSheet>
        </section>
                  )
                }
              ]
            : []),
          {
            id: "seguimiento",
            label: "Notas",
            badgeCount: celula.seguimientos.length,
            icon: <ClipboardList className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
        <div className="space-y-4">
          {/* Registrar nota general del encuentro/juntada (solo si puedeGestionar) */}
          {puedeGestionar ? (
          <form
            onSubmit={(e) => void manejarAgregarSeguimiento(e)}
            className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Notas generales de la célula / juntada
              </p>
              {usuario?.esAncianoOPastor ? (
                <button
                  type="button"
                  onClick={() => {
                    setNotaConfidencialPersona(null);
                    setModalNotaConfidencialAbierto(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 py-1 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#67C6D4]"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Crear nota confidencial (Consejería)</span>
                </button>
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <select
                aria-label="Tipo de registro"
                value={segTipo}
                onChange={(e) =>
                  setSegTipo(e.target.value as TipoSeguimientoCelulaDto)
                }
                className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="REUNION">Juntada / Devocional</option>
                <option value="ORACION">Motivo de oración</option>
                <option value="VISITA">Visita</option>
              </select>

              <input
                type="date"
                aria-label="Fecha"
                value={segFecha}
                onChange={(e) => setSegFecha(e.target.value)}
                className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <textarea
              rows={3}
              required
              minLength={3}
              value={segNota}
              onChange={(e) => setSegNota(e.target.value)}
              placeholder="Anotá tema compartido, pedidos de oración o resumen general de la juntada..."
              className="min-h-[110px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={guardandoSeg || segNota.trim().length < 3}
                className="min-h-[40px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
              >
                {guardandoSeg ? "Guardando..." : "Guardar registro"}
              </button>
            </div>
          </form>
          ) : null}

          {/* Historial */}
          <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {celula.seguimientos.length === 0 ? (
              <p className="p-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Todavía no hay notas ni seguimientos cargados en esta célula.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {celula.seguimientos.map((s) => (
                  <li key={s.id} className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                          {ETIQUETA_TIPO_SEG[s.tipo]}
                        </span>
                        {s.personaNombre ? (
                          <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                            {s.personaNombre}
                          </span>
                        ) : null}
                        <span className="tabular-nums text-[#78746C]">
                          {new Date(s.fecha).toLocaleDateString("es-AR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric"
                          })}
                        </span>
                      </div>

                      {puedeGestionar ? (
                        <button
                          type="button"
                          onClick={() => void manejarEliminarSeg(s.id)}
                          aria-label="Eliminar nota"
                          className="rounded-lg p-1 text-[#78746C] hover:bg-[#FDECEC] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <p className="mt-2 whitespace-pre-line text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                      {s.nota}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
            )
          },
          {
            id: "biblioteca",
            label: "Biblioteca",
            icon: <Library className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
              <BibliotecaExplorerView
                contexto="celula"
                celulaIdFija={celula.id}
                celulaNombreFija={celula.nombre}
                celulaMinisterioId={celula.ministerioId}
                puedeGestionarCelula={puedeGestionar}
              />
            )
          }
        ]}
      />

      <ActionBottomSheet
        open={menuAccionesMobile}
        title={celula.nombre}
        actions={mobileCellActions}
        onClose={() => setMenuAccionesMobile(false)}
      />

      <ActionBottomSheet
        open={selectedIntegranteMobile !== null}
        title={selectedIntegranteMobile?.nombreCompleto ?? "Integrante"}
        subtitle={
          selectedIntegranteMobile
            ? `${selectedIntegranteMobile.rolEnCelula === "ENCARGADO" ? "Encargado" : "Asistente"} · ${ETIQUETA_ESTADO_PERSONA[selectedIntegranteMobile.estado]}`
            : undefined
        }
        actions={mobileIntegranteActions}
        onClose={() => setSelectedIntegranteMobile(null)}
      />

      {/* Modal Sumar Integrantes */}
      <BottomSheet
        open={modalSumar}
        title="Sumar personas a la célula"
        closeOnBackdropClick={false}
        onClose={() => setModalSumar(false)}
      >
        <form onSubmit={(e) => void manejarSumar(e)} className="space-y-3.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaModal}
                onChange={(e) => setBusquedaModal(e.target.value)}
                placeholder="Buscar por nombre, apellido, DNI o teléfono..."
                className="min-h-[44px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <button
              type="button"
              onClick={() => setFiltrosSumarMobileOpen(true)}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] sm:hidden dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <Filter className="h-4 w-4" />
              <span>Filtros</span>
              {filtrosSumarActivosCount > 0 ? (
                <span className="rounded-full bg-[#005A70] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {filtrosSumarActivosCount}
                </span>
              ) : null}
            </button>
          </div>

          <div className="hidden space-y-2 sm:block">
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filtrar por ministerio"
                value={filtroMinisterioModal}
                onChange={(e) => setFiltroMinisterioModal(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Todos los ministerios</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por estado"
                value={filtroEstadoModal}
                onChange={(e) =>
                  setFiltroEstadoModal(e.target.value as "" | EstadoPersonaDto)
                }
                className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Todos los estados</option>
                {(Object.keys(ETIQUETA_ESTADO_PERSONA) as EstadoPersonaDto[]).map(
                  (estado) => (
                    <option key={estado} value={estado}>
                      {ETIQUETA_ESTADO_PERSONA[estado]}
                    </option>
                  )
                )}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-3 font-semibold dark:border-[#2B2E2C] dark:bg-[#242725]">
                <input
                  type="checkbox"
                  checked={soloSinCelulaModal}
                  onChange={(e) => setSoloSinCelulaModal(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#005A70]"
                />
                Sin célula asignada
              </label>
              <select
                aria-label="Filtrar por sexo"
                value={filtroSexoModal}
                onChange={(e) => setFiltroSexoModal(e.target.value as "" | "M" | "F")}
                className="h-9 rounded-full border border-[#E6E3DC] bg-white px-3 font-medium dark:border-[#2B2E2C] dark:bg-[#242725]"
              >
                <option value="">Sexo: Todos</option>
                <option value="F">Femenino</option>
                <option value="M">Masculino</option>
              </select>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  min={0}
                  max={120}
                  placeholder="Edad mín"
                  value={edadMinModal}
                  onChange={(e) => setEdadMinModal(e.target.value)}
                  className="h-9 w-20 rounded-full border border-[#E6E3DC] bg-white px-2.5 text-center tabular-nums dark:border-[#2B2E2C] dark:bg-[#242725]"
                />
                <span>–</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  placeholder="máx"
                  value={edadMaxModal}
                  onChange={(e) => setEdadMaxModal(e.target.value)}
                  className="h-9 w-20 rounded-full border border-[#E6E3DC] bg-white px-2.5 text-center tabular-nums dark:border-[#2B2E2C] dark:bg-[#242725]"
                />
              </div>
              {[
                { label: "0–12", min: "0", max: "12" },
                { label: "13–17", min: "13", max: "17" },
                { label: "18–29", min: "18", max: "29" },
                { label: "30+", min: "30", max: "" }
              ].map((r) => (
                <button
                  key={r.label}
                  type="button"
                  onClick={() => {
                    setEdadMinModal(r.min);
                    setEdadMaxModal(r.max);
                  }}
                  className={`h-8 rounded-full border px-2.5 font-semibold ${
                    edadMinModal === r.min && edadMaxModal === r.max
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-white text-[#5C564C] dark:border-[#2B2E2C] dark:bg-[#242725]"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {candidatosModal.length > 0 ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                <input
                  type="checkbox"
                  checked={todosVisiblesSeleccionados}
                  onChange={alternarSeleccionarTodosVisibles}
                  className="h-4 w-4 rounded accent-[#005A70]"
                />
                <span>
                  {todosVisiblesSeleccionados
                    ? "Deseleccionar todos"
                    : `Seleccionar todos (${candidatosModal.length})`}
                </span>
              </label>
              <button
                type="button"
                onClick={alternarSeleccionarTodosVisibles}
                className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
              >
                {todosVisiblesSeleccionados
                  ? "Quitar visibles"
                  : `Marcar ${candidatosModal.length} visibles`}
              </button>
            </div>
          ) : null}

          <div className="max-h-72 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {candidatosModal.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                No hay personas disponibles que coincidan con los filtros.
              </p>
            ) : null}
            {candidatosModal.map((p) => {
              const marcado = p.id in seleccionados;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 ${
                    marcado ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20" : ""
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={marcado}
                      onChange={() =>
                        setSeleccionados((prev) => {
                          if (p.id in prev) {
                            const next = { ...prev };
                            delete next[p.id];
                            return next;
                          }
                          return { ...prev, [p.id]: "ASISTENTE" };
                        })
                      }
                      className="h-4 w-4 rounded accent-[#005A70]"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        <HighlightedText
                          text={p.nombreCompleto}
                          query={busquedaModal}
                        />
                      </span>
                      {(personaCelulaMap.get(p.id)?.length ?? 0) > 0 ? (
                        <span className="mt-0.5 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                          En: {personaCelulaMap.get(p.id)!.join(", ")}
                        </span>
                      ) : null}
                    </div>
                  </label>

                  {marcado ? (
                    <select
                      value={seleccionados[p.id] ?? "ASISTENTE"}
                      onChange={(e) =>
                        setSeleccionados((prev) => ({
                          ...prev,
                          [p.id]: e.target.value as RolEnCelulaDto
                        }))
                      }
                      className="h-8 rounded-lg border border-[#005A70]/40 bg-white px-2 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <option value="ASISTENTE">Asistente</option>
                      <option value="ENCARGADO">Encargado</option>
                    </select>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalSumar(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoSumar || Object.keys(seleccionados).length === 0}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              <span>
                {guardandoSumar
                  ? "Agregando..."
                  : `Agregar ${Object.keys(seleccionados).length} seleccionados`}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Editar Célula */}
      <BottomSheet
        open={modalEditar}
        title="Editar célula"
        closeOnBackdropClick={false}
        onClose={() => setModalEditar(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-3.5"
        >
          <div>
            <label className="mb-1 block text-sm font-semibold">Nombre *</label>
            <input
              type="text"
              required
              minLength={2}
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">
              Ministerio asociado
            </label>
            <select
              value={editMinId}
              onChange={(e) => setEditMinId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
            >
              <option value="">Ninguno (independiente)</option>
              {ministerios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Día
              </label>
              <select
                value={editDia}
                onChange={(e) => setEditDia(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm dark:border-[#2B2E2C] dark:bg-[#242725]"
              >
                <option value="">Día a definir</option>
                {DIAS_SEMANA.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Frecuencia
              </label>
              <select
                value={editFreq}
                onChange={(e) =>
                  setEditFreq(e.target.value as FrecuenciaCelulaDto)
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm dark:border-[#2B2E2C] dark:bg-[#242725]"
              >
                <option value="SEMANAL">Semanal</option>
                <option value="QUINCENAL">Quincenal</option>
                <option value="MENSUAL">Mensual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label
                htmlFor="edit-cel-hora"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Hora de inicio
              </label>
              <CleanTimePicker
                id="edit-cel-hora"
                ariaLabel="Hora de inicio de la célula"
                value={editHora}
                onChange={setEditHora}
                placeholder="Ej. 20:00"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="edit-cel-hora-fin"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Hora de fin (opcional)
              </label>
              <CleanTimePicker
                id="edit-cel-hora-fin"
                ariaLabel="Hora de fin de la célula"
                value={editHoraFin}
                onChange={setEditHoraFin}
                placeholder="Ej. 21:30"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold">Lugar</label>
            <input
              type="text"
              value={editLugar}
              onChange={(e) => setEditLugar(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-cel-umbral-ausencias"
              className="mb-1 block text-sm font-semibold"
            >
              Aviso de acompañamiento por ausencias
            </label>
            <select
              id="edit-cel-umbral-ausencias"
              value={editUmbralAusencias}
              onChange={(e) => setEditUmbralAusencias(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-[16px] sm:text-sm dark:border-[#2B2E2C] dark:bg-[#242725]"
            >
              <option value="">Usar valor de la iglesia</option>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={String(n)}>
                  Avisar a las {n} ausencias consecutivas
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold">
              Color identificador
            </label>
            <div className="mb-2 flex items-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 py-2 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <span
                className="h-4 w-4 shrink-0 rounded-full"
                style={{ backgroundColor: editColorAcento }}
              />
              <span className="truncate text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Vista previa: {editNombre || celula.nombre}
              </span>
              <span className="ml-auto text-[11px] font-mono text-[#6E6B63]">
                {editColorAcento}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                "#005A70",
                "#147A7D",
                "#1F5E4B",
                "#2F6F4E",
                "#4D7C0F",
                "#B45309",
                "#C85A32",
                "#9A3412",
                "#7C3AED",
                "#BE185D",
                "#334155"
              ].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Elegir color ${hex}`}
                  onClick={() => setEditColorAcento(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-9 w-9 rounded-full transition ${
                    editColorAcento.toLowerCase() === hex.toLowerCase()
                      ? "ring-2 ring-[#1C1B18] ring-offset-2 dark:ring-white dark:ring-offset-[#1C1E1D]"
                      : "opacity-85 hover:opacity-100"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalEditar(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </BottomSheet>

      <FilterBottomSheet
        open={filtrosSumarMobileOpen}
        title="Filtrar candidatos"
        resultCount={candidatosModal.length}
        onClear={() => {
          setSoloSinCelulaModal(false);
          setFiltroMinisterioModal("");
          setFiltroEstadoModal("");
          setFiltroSexoModal("");
          setEdadMinModal("");
          setEdadMaxModal("");
        }}
        onClose={() => setFiltrosSumarMobileOpen(false)}
      >
        <div className="space-y-3">
          <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] px-3 text-sm font-semibold dark:border-[#2B2E2C]">
            <input
              type="checkbox"
              checked={soloSinCelulaModal}
              onChange={(e) => setSoloSinCelulaModal(e.target.checked)}
              className="h-4 w-4 accent-[#005A70]"
            />
            Solo sin célula asignada
          </label>
          <select
            value={filtroMinisterioModal}
            onChange={(e) => setFiltroMinisterioModal(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
          >
            <option value="">Todos los ministerios</option>
            {ministerios.map((m) => (
              <option key={m.id} value={m.id}>{m.nombre}</option>
            ))}
          </select>
          <select
            value={filtroEstadoModal}
            onChange={(e) => setFiltroEstadoModal(e.target.value as "" | EstadoPersonaDto)}
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
          >
            <option value="">Todos los estados</option>
            {(Object.keys(ETIQUETA_ESTADO_PERSONA) as EstadoPersonaDto[]).map((estado) => (
              <option key={estado} value={estado}>{ETIQUETA_ESTADO_PERSONA[estado]}</option>
            ))}
          </select>
          <select
            value={filtroSexoModal}
            onChange={(e) => setFiltroSexoModal(e.target.value as "" | "M" | "F")}
            className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base dark:border-[#2B2E2C] dark:bg-[#242725]"
          >
            <option value="">Sexo: Todos</option>
            <option value="F">Femenino</option>
            <option value="M">Masculino</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              max={120}
              placeholder="Edad mín."
              value={edadMinModal}
              onChange={(e) => setEdadMinModal(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums dark:border-[#2B2E2C] dark:bg-[#242725]"
            />
            <input
              type="number"
              min={0}
              max={120}
              placeholder="Edad máx."
              value={edadMaxModal}
              onChange={(e) => setEdadMaxModal(e.target.value)}
              className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-base tabular-nums dark:border-[#2B2E2C] dark:bg-[#242725]"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { label: "0–12", min: "0", max: "12" },
              { label: "13–17", min: "13", max: "17" },
              { label: "18–29", min: "18", max: "29" },
              { label: "30+", min: "30", max: "" }
            ].map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setEdadMinModal(r.min);
                  setEdadMaxModal(r.max);
                }}
                className={`min-h-[38px] rounded-full border px-3 text-xs font-semibold ${
                  edadMinModal === r.min && edadMaxModal === r.max
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#242725]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </FilterBottomSheet>

      <NuevaNotaConfidencialModal
        abierto={modalNotaConfidencialAbierto}
        personas={todasPersonas}
        ministerios={ministerios}
        personaFijaId={notaConfidencialPersona?.id}
        personaFijaNombre={notaConfidencialPersona?.nombre}
        onCerrar={() => {
          setModalNotaConfidencialAbierto(false);
          setNotaConfidencialPersona(null);
        }}
        onCreada={(msg) => {
          setModalNotaConfidencialAbierto(false);
          setNotaConfidencialPersona(null);
          setConfirmacion(`${msg} (Guardada en Consejería Confidencial RN-06)`);
        }}
      />
    </div>
  );
}
