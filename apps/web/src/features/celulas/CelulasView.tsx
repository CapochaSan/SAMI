"use client";

import {
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarClock,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  Library,
  Lock,
  MapPin,
  Plus,
  Search,
  Users,
  X
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "../../shared/query/sami-query-client";
import { Skeleton, SkeletonCard } from "../../shared/ui/Skeleton";
import {
  CelulaResumenDto,
  EncuentroCelulaResumenDto,
  FrecuenciaCelulaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { CleanTimePicker } from "../../components/ui/CleanTimePicker";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { useAuth } from "../auth/AuthContext";
import { BibliotecaExplorerView } from "../biblioteca/BibliotecaExplorerView";
import { CelulaBibliotecaSelector } from "./CelulaBibliotecaSelector";
import { EncuentroDetalleSheet } from "./EncuentroDetalleSheet";
import { SeguimientoPersonalCelulaTab } from "./SeguimientoPersonalCelulaTab";

type SubSeccionCelulas =
  | "inicio"
  | "celulas"
  | "encuentros"
  | "seguimiento"
  | "biblioteca";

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

const COLORES_CELULA = [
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
];

export function formatearHorarioCelula(c: {
  diaSemana: number | null;
  horario: string | null;
  horaFin?: string | null;
  frecuencia: FrecuenciaCelulaDto;
}): string {
  const partes: string[] = [];
  if (c.diaSemana !== null && c.diaSemana >= 0 && c.diaSemana <= 6) {
    partes.push(DIAS_SEMANA[c.diaSemana]!);
  }
  if (c.horario) {
    partes.push(
      c.horaFin ? `${c.horario} – ${c.horaFin} hs` : `${c.horario} hs`
    );
  }
  partes.push(ETIQUETA_FRECUENCIA[c.frecuencia] ?? "Semanal");
  return partes.join(" · ");
}

function formatearFechaCorta(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function CelulasView() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const cachedCel = queryClient.getQueryData<{
    total: number;
    items: CelulaResumenDto[];
  }>(samiQueryKeys.celulasResumen());
  const cachedEnc = queryClient.getQueryData<{
    total: number;
    items: EncuentroCelulaResumenDto[];
  }>(samiQueryKeys.celulasEncuentros());
  const cachedMin = queryClient.getQueryData<{
    total: number;
    items: MinisterioWebItemDto[];
  }>(samiQueryKeys.ministeriosLista());
  const cachedPer = queryClient.getQueryData<{
    items: PersonaListaItemDto[];
  }>(samiQueryKeys.personasLista(""));

  const [subSeccion, setSubSeccion] = useState<SubSeccionCelulas>("inicio");
  const [accesoPermitido, setAccesoPermitido] = useState<boolean | null>(
    cachedCel ? true : null
  );
  const [celulasEncargadoIds, setCelulasEncargadoIds] = useState<string[]>([]);
  const [puedeCrearCelula, setPuedeCrearCelula] = useState(false);

  const [celulas, setCelulas] = useState<CelulaResumenDto[]>(
    cachedCel?.items ?? []
  );
  const [encuentros, setEncuentros] = useState<EncuentroCelulaResumenDto[]>(
    cachedEnc?.items ?? []
  );
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>(
    cachedMin?.items ?? []
  );
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>(() =>
    cachedPer?.items
      ? [...cachedPer.items].sort((a, b) =>
          a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
        )
      : []
  );
  const [cargando, setCargando] = useState(!cachedCel);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [filtroMinisterio, setFiltroMinisterio] = useState<string>("TODOS");
  const [filtroCelulaEncuentro, setFiltroCelulaEncuentro] =
    useState<string>("TODAS");
  const [busquedaEncuentro, setBusquedaEncuentro] = useState("");
  const [encDesde, setEncDesde] = useState("");
  const [encHasta, setEncHasta] = useState("");
  const [pageEnc, setPageEnc] = useState(1);
  const [pageSizeEnc, setPageSizeEnc] = useState(12);
  const [exportandoEnc, setExportandoEnc] = useState(false);
  const [enviandoRecordatorio, setEnviandoRecordatorio] = useState(false);
  const [modalPendientes, setModalPendientes] = useState(false);
  const [cargandoPendientes, setCargandoPendientes] = useState(false);
  const [enviandoPendientes, setEnviandoPendientes] = useState(false);
  const [pendientesItems, setPendientesItems] = useState<
    Array<{
      id: string;
      nombre: string;
      frecuencia: string;
      ultimoRecordatorioAt: string | null;
      enCooldown24h: boolean;
      encargados: Array<{
        personaId: string;
        nombreCompleto: string;
        email: string | null;
      }>;
    }>
  >([]);
  const [seleccionPendientes, setSeleccionPendientes] = useState<
    Record<string, boolean>
  >({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Sheet de encuentro abierto
  const [encuentroAbiertoId, setEncuentroAbiertoId] = useState<string | null>(
    null
  );
  const [mobileCelFiltersOpen, setMobileCelFiltersOpen] = useState(false);
  const [mobileEncFiltersOpen, setMobileEncFiltersOpen] = useState(false);
  const [mobileEncActionsOpen, setMobileEncActionsOpen] = useState(false);
  const [celulaBibliotecaId, setCelulaBibliotecaId] = useState("");

  // Modal Crear Encuentro
  const [modalCrearEncuentro, setModalCrearEncuentro] = useState(false);
  const [encCelulaId, setEncCelulaId] = useState("");
  const [encFecha, setEncFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [encTema, setEncTema] = useState("");
  const [encLugar, setEncLugar] = useState("");
  const [encNotas, setEncNotas] = useState("");
  const [guardandoEnc, setGuardandoEnc] = useState(false);
  const [errorEnc, setErrorEnc] = useState<string | null>(null);

  // Modal Crear Célula
  const [modalCrear, setModalCrear] = useState(false);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [ministerioId, setMinisterioId] = useState("");
  const [diaSemana, setDiaSemana] = useState<string>("4");
  const [horario, setHorario] = useState("20:00");
  const [horaFin, setHoraFin] = useState("");
  const [frecuencia, setFrecuencia] = useState<FrecuenciaCelulaDto>("SEMANAL");
  const [lugar, setLugar] = useState("");
  const [colorAcento, setColorAcento] = useState("#005A70");
  const [umbralAusencias, setUmbralAusencias] = useState("");
  const [busquedaEncargado, setBusquedaEncargado] = useState("");
  const [encargadosIds, setEncargadosIds] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (
        !silencioso &&
        !queryClient.getQueryData(samiQueryKeys.celulasResumen())
      ) {
        setCargando(true);
      }
      setError(null);
      try {
        const staleTime = silencioso ? 0 : SAMI_QUERY_STALE_TIME_MS;
        const alcance = await queryClient.fetchQuery({
          queryKey: samiQueryKeys.miAlcance(),
          queryFn: () => samiWebApi.obtenerMiAlcance(),
          staleTime
        });
        setAccesoPermitido(alcance.puedeAccederCelulas);
        setCelulasEncargadoIds(alcance.celulasEncargadoIds);

        const tieneGestionMinisterio = alcance.permisosMinisterios.some(
          (p) => p.nivelAcceso === "GESTION"
        );
        setPuedeCrearCelula(alcance.esAdminGlobal || tieneGestionMinisterio);

        if (!alcance.puedeAccederCelulas) {
          if (!silencioso) setCargando(false);
          return;
        }

        const [resCel, resEnc, resMin, resPer] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: samiQueryKeys.celulasResumen(),
            queryFn: () => samiWebApi.listarCelulas(),
            staleTime
          }),
          queryClient
            .fetchQuery({
              queryKey: samiQueryKeys.celulasEncuentros(),
              queryFn: () => samiWebApi.listarEncuentrosCelula(),
              staleTime
            })
            .catch(() => ({
              total: 0,
              items: []
            })),
          queryClient
            .fetchQuery({
              queryKey: samiQueryKeys.ministeriosLista(),
              queryFn: () => samiWebApi.listarMinisterios(),
              staleTime
            })
            .catch(() => ({ total: 0, items: [] })),
          queryClient
            .fetchQuery({
              queryKey: samiQueryKeys.personasLista(""),
              queryFn: () => samiWebApi.listarPersonas(),
              staleTime
            })
            .catch(() => ({ total: 0, items: [] }))
        ]);

        setCelulas(resCel.items);
        setEncuentros(resEnc.items);
        setMinisterios(resMin.items);
        setPersonas(
          [...resPer.items].sort((a, b) =>
            a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
          )
        );
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar las células en este momento."
        );
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [queryClient]
  );

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  useEffect(() => {
    setPage(1);
  }, [busqueda, filtroMinisterio]);

  useEffect(() => {
    setPageEnc(1);
  }, [filtroCelulaEncuentro, busquedaEncuentro, encDesde, encHasta]);

  const celulasGestionables = useMemo(() => {
    if (esAdmin) return celulas;
    const setEnc = new Set(celulasEncargadoIds);
    return celulas.filter((c) => setEnc.has(c.id));
  }, [celulas, esAdmin, celulasEncargadoIds]);

  const kpis = useMemo(() => {
    const totalIntegrantes = celulas.reduce(
      (acc, c) => acc + c.totalEncargados + c.totalAsistentes,
      0
    );
    const totalEncargados = celulas.reduce(
      (acc, c) => acc + c.totalEncargados,
      0
    );
    const conAsistencia = encuentros.filter((e) => e.totalIntegrantes > 0);
    const promedioAsistenciaPct =
      conAsistencia.length > 0
        ? Math.round(
            (conAsistencia.reduce(
              (acc, e) => acc + e.totalPresentes / e.totalIntegrantes,
              0
            ) /
              conAsistencia.length) *
              100
          )
        : 0;
    return {
      totalCelulas: celulas.length,
      totalIntegrantes,
      totalEncargados,
      totalEncuentros: encuentros.length,
      promedioAsistenciaPct
    };
  }, [celulas, encuentros]);

  const celulasFiltradas = useMemo(() => {
    const q = busqueda.trim();
    return celulas.filter((c) => {
      if (filtroMinisterio === "SIN_MINISTERIO" && c.ministerioId !== null) {
        return false;
      }
      if (
        filtroMinisterio !== "TODOS" &&
        filtroMinisterio !== "SIN_MINISTERIO" &&
        c.ministerioId !== filtroMinisterio
      ) {
        return false;
      }
      if (!q) return true;
      return (
        coincideTextoNormalizado(c.nombre, q) ||
        coincideTextoNormalizado(c.lugar, q) ||
        (c.ministerioNombre &&
          coincideTextoNormalizado(c.ministerioNombre, q)) ||
        c.encargados.some((e) => coincideTextoNormalizado(e.nombreCompleto, q))
      );
    });
  }, [celulas, busqueda, filtroMinisterio]);

  const celulasPaginadas = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return celulasFiltradas.slice(inicio, inicio + pageSize);
  }, [celulasFiltradas, page, pageSize]);

  const encuentrosFiltrados = useMemo(() => {
    const q = busquedaEncuentro.trim();
    return encuentros.filter((e) => {
      if (
        filtroCelulaEncuentro !== "TODAS" &&
        e.celulaId !== filtroCelulaEncuentro
      ) {
        return false;
      }
      const iso = e.fecha.slice(0, 10);
      if (encDesde && iso < encDesde) return false;
      if (encHasta && iso > encHasta) return false;
      if (!q) return true;
      return (
        coincideTextoNormalizado(e.tema, q) ||
        coincideTextoNormalizado(e.lugar, q) ||
        coincideTextoNormalizado(e.celulaNombre, q) ||
        coincideTextoNormalizado(e.notasGenerales, q)
      );
    });
  }, [
    encuentros,
    filtroCelulaEncuentro,
    busquedaEncuentro,
    encDesde,
    encHasta
  ]);

  const encuentrosPaginados = useMemo(() => {
    const inicio = (pageEnc - 1) * pageSizeEnc;
    return encuentrosFiltrados.slice(inicio, inicio + pageSizeEnc);
  }, [encuentrosFiltrados, pageEnc, pageSizeEnc]);

  async function manejarEnviarRecordatorioMasivo() {
    setEnviandoRecordatorio(true);
    setError(null);
    try {
      const res = await samiWebApi.enviarRecordatorioAsistenciaMasivo({
        soloPendientes: false
      });
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el recordatorio por correo."
      );
    } finally {
      setEnviandoRecordatorio(false);
    }
  }

  async function abrirModalRecordarPendientes() {
    setModalPendientes(true);
    setCargandoPendientes(true);
    setError(null);
    try {
      const res = await samiWebApi.listarCelulasPendientesAsistencia(7);
      setPendientesItems(res.items);
      const selInicial: Record<string, boolean> = {};
      for (const item of res.items) {
        if (!item.enCooldown24h) {
          selInicial[item.id] = true;
        }
      }
      setSeleccionPendientes(selInicial);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos consultar las células sin asistencia."
      );
      setModalPendientes(false);
    } finally {
      setCargandoPendientes(false);
    }
  }

  async function confirmarRecordarPendientes() {
    const ids = pendientesItems
      .filter((i) => !i.enCooldown24h && seleccionPendientes[i.id])
      .map((i) => i.id);
    if (ids.length === 0) return;
    setEnviandoPendientes(true);
    setError(null);
    try {
      const res = await samiWebApi.recordarAsistenciaPendientes(ids);
      setConfirmacion(res.mensaje);
      setModalPendientes(false);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar los recordatorios pendientes."
      );
    } finally {
      setEnviandoPendientes(false);
    }
  }

  async function manejarExportarEncuentros(formato: "pdf" | "csv") {
    if (encuentrosFiltrados.length === 0) return;
    setExportandoEnc(true);
    setError(null);
    try {
      const promedioPct = Math.round(
        encuentrosFiltrados.reduce((acc, e) => {
          const pct =
            e.totalIntegrantes > 0
              ? (e.totalPresentes / e.totalIntegrantes) * 100
              : 0;
          return acc + pct;
        }, 0) / encuentrosFiltrados.length
      );

      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: "Encuentros y Asistencia de Células",
        subtitulo: `${encuentrosFiltrados.length} encuentro(s) filtrados${encDesde || encHasta ? ` · Período ${encDesde || "..."} a ${encHasta || "..."}` : ""}`,
        nombreArchivoBase: `SAMI-Encuentros-Celulas-${new Date().toISOString().slice(0, 10)}`,
        resumen: [
          `Encuentros exportados: ${encuentrosFiltrados.length}`,
          `Asistencia promedio del listado: ${promedioPct}%`
        ],
        kpiCards: [
          {
            etiqueta: "Encuentros",
            valor: String(encuentrosFiltrados.length),
            color: "#005A70"
          },
          {
            etiqueta: "Asistencia prom.",
            valor: `${promedioPct}%`,
            color: "#0F766E"
          },
          {
            etiqueta: "Total presentes",
            valor: String(
              encuentrosFiltrados.reduce((a, e) => a + e.totalPresentes, 0)
            ),
            color: "#B45309"
          }
        ],
        graficos: [
          {
            titulo: "Asistencia (%) en los encuentros recientes",
            maxValor: 100,
            unidad: "%",
            barras: encuentrosFiltrados.slice(0, 10).map((e) => {
              const pct =
                e.totalIntegrantes > 0
                  ? Math.round((e.totalPresentes / e.totalIntegrantes) * 100)
                  : 0;
              return {
                etiqueta: `${e.fecha.slice(5, 10)} · ${e.celulaNombre}`,
                valor: pct,
                etiquetaValor: `${pct}% (${e.totalPresentes}/${e.totalIntegrantes})`,
                color: e.celulaColor || "#005A70"
              };
            })
          }
        ],
        columnas: ["Fecha", "Célula", "Tema visto", "Lugar", "Asistencia"],
        proporcionesColumnas: [14, 22, 32, 18, 14],
        filas: encuentrosFiltrados.map((e) => {
          const pct =
            e.totalIntegrantes > 0
              ? Math.round((e.totalPresentes / e.totalIntegrantes) * 100)
              : 0;
          return [
            e.fecha.slice(0, 10),
            e.celulaNombre,
            e.tema || "Sin tema",
            e.lugar || "—",
            `${e.totalPresentes}/${e.totalIntegrantes} (${pct}%)`
          ];
        })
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

  const candidatosEncargado = useMemo(() => {
    const q = busquedaEncargado.trim();
    if (!q) return personas.slice(0, 40);
    return personas.filter((p) =>
      coincideTextoNormalizado(p.nombreCompleto, q)
    );
  }, [personas, busquedaEncargado]);

  function toggleEncargado(id: string) {
    setEncargadosIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function manejarCrearCelula(e: FormEvent) {
    e.preventDefault();
    setErrorModal(null);
    if (nombre.trim().length < 2) {
      setErrorModal("Ingresá un nombre para la célula (al menos 2 caracteres).");
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.crearCelula({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        ministerioId: ministerioId || null,
        diaSemana: diaSemana === "" ? null : Number(diaSemana),
        horario: horario.trim() || null,
        horaFin: horaFin.trim() || null,
        frecuencia,
        lugar: lugar.trim(),
        colorAcento,
        umbralAusenciasConsecutivas:
          umbralAusencias === "" ? null : Number(umbralAusencias),
        encargadosIds
      });
      setModalCrear(false);
      setNombre("");
      setDescripcion("");
      setMinisterioId("");
      setHoraFin("");
      setLugar("");
      setUmbralAusencias("");
      setEncargadosIds([]);
      setBusquedaEncargado("");
      setConfirmacion(res.mensaje);
      void cargar(true);
    } catch (err) {
      setErrorModal(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la célula."
      );
    } finally {
      setGuardando(false);
    }
  }

  async function manejarCrearEncuentro(e: FormEvent) {
    e.preventDefault();
    setErrorEnc(null);
    if (!encCelulaId) {
      setErrorEnc("Seleccioná una célula.");
      return;
    }
    setGuardandoEnc(true);
    try {
      const res = await samiWebApi.crearEncuentroCelula(encCelulaId, {
        fecha: encFecha,
        tema: encTema.trim(),
        lugar: encLugar.trim(),
        notasGenerales: encNotas.trim()
      });
      setModalCrearEncuentro(false);
      setEncTema("");
      setEncLugar("");
      setEncNotas("");
      setConfirmacion(res.mensaje);
      await cargar(true);
      setEncuentroAbiertoId(res.encuentro.id);
    } catch (err) {
      setErrorEnc(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear el encuentro."
      );
    } finally {
      setGuardandoEnc(false);
    }
  }

  if (cargando) {
    return (
      <div className="space-y-4" aria-label="Cargando sección de células">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-8 w-56 rounded-xl" />
          <Skeleton className="h-10 w-36 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (accesoPermitido === false) {
    return (
      <div className="flex min-h-[55vh] items-center justify-center p-4">
        <div className="max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-7 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <BookOpen
            className="mx-auto h-9 w-9 text-[#005A70] dark:text-[#67C6D4]"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-[20px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Sección exclusiva de encargados de célula
          </h1>
          <p className="mt-2 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Para acceder a esta sección debés figurar como encargado de al menos
            una célula o contar con permiso de lectura asignado desde Usuarios.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            Volver al Inicio
          </Link>
        </div>
      </div>
    );
  }

  const encFiltrosActivosCount =
    (filtroCelulaEncuentro !== "TODAS" ? 1 : 0) +
    (encDesde ? 1 : 0) +
    (encHasta ? 1 : 0);

  const encActionsMobile: ActionSheetItem[] = [
    ...(encuentrosFiltrados.length > 0
      ? [
          {
            id: "enc-pdf",
            label: "Exportar PDF",
            description: "Listado de encuentros y asistencia",
            icon: Download,
            tone: "accent" as const,
            disabled: exportandoEnc,
            onClick: () => void manejarExportarEncuentros("pdf")
          },
          {
            id: "enc-csv",
            label: "Exportar Excel (CSV)",
            description: "Planilla descargable de encuentros",
            icon: FileSpreadsheet,
            tone: "accent" as const,
            disabled: exportandoEnc,
            onClick: () => void manejarExportarEncuentros("csv")
          }
        ]
      : []),
    ...(esAdmin && celulas.length > 0
      ? [
          {
            id: "enc-remind",
            label: "Recordar pendientes",
            description: "Notificar células sin asistencia reciente",
            icon: BellRing,
            tone: "accent" as const,
            onClick: () => void abrirModalRecordarPendientes()
          }
        ]
      : [])
  ];

  const abrirNuevoEncuentroModal = () => {
    setErrorEnc(null);
    const celDef =
      filtroCelulaEncuentro !== "TODAS"
        ? celulasGestionables.find((c) => c.id === filtroCelulaEncuentro) ??
          celulasGestionables[0]
        : celulasGestionables[0];
    setEncCelulaId(celDef?.id ?? "");
    setEncLugar(celDef?.lugar ?? "");
    setModalCrearEncuentro(true);
  };

  const celulasHeaderSlot = (
    <div className="space-y-2 md:space-y-4">
      <header className="hidden items-center justify-between gap-3 lg:flex">
        <h1 className="flex items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
          <BookOpen className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]" />
          <span>Células y Grupos Pequeños</span>
        </h1>

        {esAdmin && celulas.length > 0 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void abrirModalRecordarPendientes()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657]"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span>Recordar pendientes</span>
            </button>
            <button
              type="button"
              disabled={enviandoRecordatorio}
              onClick={() => void manejarEnviarRecordatorioMasivo()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-60 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <BellRing className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
              <span>
                {enviandoRecordatorio
                  ? "Enviando recordatorios..."
                  : "Recordar asistencia a encargados"}
              </span>
            </button>
          </div>
        ) : null}
      </header>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 py-2.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
        >
          <span>{confirmacion}</span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}
    </div>
  );

  return (
    <div>
      <SwipeableTabPager
        ariaLabel="Subsecciones de células"
        activeTabId={subSeccion}
        onTabChange={(id) => setSubSeccion(id as SubSeccionCelulas)}
        headerSlot={celulasHeaderSlot}
        tabs={[
          {
            id: "inicio",
            label: "Inicio",
            icon: <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
        <div className="space-y-4">
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setSubSeccion("celulas")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Células activas
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {kpis.totalCelulas}
              </p>
            </button>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Integrantes totales
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {kpis.totalIntegrantes}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSubSeccion("encuentros")}
              className="rounded-2xl border border-[#E6E3DC] bg-white p-4 text-left shadow-saac transition hover:border-[#005A70]/40 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Encuentros
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {kpis.totalEncuentros}
              </p>
            </button>

            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Asistencia prom.
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {kpis.totalEncuentros > 0
                  ? `${kpis.promedioAsistenciaPct}%`
                  : "—"}
              </p>
            </div>
          </section>

          {/* Últimos encuentros con acceso rápido a asistencia */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Últimos encuentros
              </h2>
              <div className="flex items-center gap-2">
                {celulasGestionables.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorEnc(null);
                      setEncCelulaId(celulasGestionables[0]?.id ?? "");
                      setEncLugar(celulasGestionables[0]?.lugar ?? "");
                      setModalCrearEncuentro(true);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Nuevo encuentro</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setSubSeccion("encuentros")}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Ver todos
                </button>
              </div>
            </div>

            {encuentros.length === 0 ? (
              <p className="py-5 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Todavía no se registraron encuentros. Creá uno para tomar
                asistencia y notas.
              </p>
            ) : (
              <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {encuentros.slice(0, 5).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => setEncuentroAbiertoId(e.id)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-[#FAF8F4] dark:hover:bg-[#242725]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          style={{
                            backgroundColor: `${e.celulaColor || "#005A70"}1A`,
                            color: e.celulaColor || "#005A70"
                          }}
                          className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        >
                          {e.celulaNombre}
                        </span>
                        <span className="text-xs tabular-nums text-[#78746C]">
                          {formatearFechaCorta(e.fecha)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {e.tema || "Encuentro sin tema especificado"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      {e.totalPresentes}/{e.totalIntegrantes} asist.
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
            )
          },
          {
            id: "celulas",
            label: "Células",
            badgeCount: celulas.length,
            icon: <BookOpen className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
        <div className="space-y-3 md:space-y-4">
          {/* Mobile CompactFilterBar */}
          <div className="md:hidden">
            <CompactFilterBar
              searchValue={busqueda}
              onSearchChange={setBusqueda}
              searchPlaceholder="Buscar célula o encargado..."
              searchAriaLabel="Buscar células"
              filterCount={filtroMinisterio !== "TODOS" ? 1 : 0}
              onOpenFilters={
                ministerios.length > 0
                  ? () => setMobileCelFiltersOpen(true)
                  : undefined
              }
              primaryAction={
                puedeCrearCelula ? (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorModal(null);
                      setModalCrear(true);
                    }}
                    className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#005A70] px-3 text-[13.5px] font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Nueva</span>
                  </button>
                ) : undefined
              }
              chips={
                filtroMinisterio !== "TODOS"
                  ? [
                      {
                        id: "cel-min-active",
                        label:
                          filtroMinisterio === "SIN_MINISTERIO"
                            ? "Independientes"
                            : (ministerios.find((m) => m.id === filtroMinisterio)
                                ?.nombre ?? "Ministerio"),
                        active: true,
                        removable: true,
                        onClick: () => setFiltroMinisterio("TODOS")
                      }
                    ]
                  : undefined
              }
            />
          </div>

          <section className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block sm:p-4">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por nombre, encargado o lugar..."
                  aria-label="Buscar células"
                  className="min-h-[42px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A70]/30 dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              {ministerios.length > 0 ? (
                <select
                  aria-label="Filtrar células por ministerio"
                  value={filtroMinisterio}
                  onChange={(e) => setFiltroMinisterio(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="TODOS">Todos los ministerios</option>
                  <option value="SIN_MINISTERIO">
                    Independientes (sin ministerio)
                  </option>
                  {ministerios.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              ) : null}

              {puedeCrearCelula ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorModal(null);
                    setModalCrear(true);
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Nueva Célula</span>
                </button>
              ) : null}
            </div>
          </section>

          {celulasFiltradas.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {celulas.length === 0
                  ? "Todavía no hay células asignadas"
                  : "No encontramos células con ese filtro"}
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
                {celulasPaginadas.map((c) => (
                  <Link
                    key={c.id}
                    href={`/celulas/${c.id}`}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-2.5 transition hover:border-[#005A70] md:rounded-2xl md:bg-[#F7F5F0]/55 md:p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:dark:bg-[#242725]/60 dark:hover:border-[#33A1A6] dark:hover:bg-[#1C1E1D]"
                  >
                    {/* Franja izquierda compacta en mobile, superior en desktop */}
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: c.colorAcento || "#005A70" }}
                      className="absolute bottom-0 left-0 top-0 w-[3px] md:bottom-auto md:right-0 md:h-1 md:w-auto"
                    />

                    {/* Vista Mobile compacta (3-4 por pantalla) */}
                    <div className="space-y-0.5 pl-1.5 md:hidden">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          <HighlightedText text={c.nombre} query={busqueda} />
                        </h2>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#4E4940] dark:bg-[#2A2D2B] dark:text-[#D5D1C8]">
                          <Users className="h-3 w-3" aria-hidden="true" />
                          {(c.totalEncargados ?? 0) + (c.totalAsistentes ?? 0)}
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-[#A09B92]" aria-hidden="true" />
                      </div>
                      <p className="truncate text-[12px] text-[#5C564C] dark:text-[#B5B0A6]">
                        {formatearHorarioCelula(c)}
                        {c.ministerioNombre ? ` · ${c.ministerioNombre}` : ""}
                      </p>
                      <p className="truncate text-[11.5px] text-[#78746C] dark:text-[#9E9B93]">
                        {[
                          c.lugar || null,
                          c.encargados.length > 0
                            ? c.encargados
                                .map((e) => e.nombreCompleto.split(" ")[0])
                                .join(", ")
                            : null
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Sin dirección ni encargado"}
                      </p>
                    </div>

                    {/* Vista Desktop original intacta */}
                    <div className="hidden md:block">
                      <div className="flex items-start justify-between gap-2 pt-0.5">
                        <h2 className="text-[15.5px] font-semibold leading-snug text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                          <HighlightedText text={c.nombre} query={busqueda} />
                        </h2>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-[#78746C] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#57534E] ring-1 ring-[#E6E3DC] dark:bg-[#1C1E1D] dark:text-[#C8C4BC] dark:ring-[#2B2E2C]">
                          <CalendarClock
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                          <span>{formatearHorarioCelula(c)}</span>
                        </span>

                        {c.ministerioNombre ? (
                          <span
                            style={{
                              backgroundColor: `${c.ministerioColor || "#005A70"}1A`,
                              color: c.ministerioColor || "#005A70"
                            }}
                            className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                          >
                            {c.ministerioNombre}
                          </span>
                        ) : null}
                      </div>

                      {c.lugar ? (
                        <p className="mt-2 flex items-center gap-1 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          <MapPin
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            <HighlightedText text={c.lugar} query={busqueda} />
                          </span>
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-3 hidden items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5 text-xs dark:border-[#2B2E2C] md:flex">
                      <span className="truncate text-[#6E6B63] dark:text-[#9E9B93]">
                        {c.encargados.length > 0
                          ? c.encargados
                              .map((e) => e.nombreCompleto.split(" ")[0])
                              .join(", ")
                          : "Sin encargado"}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2 py-0.5 font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        <span>{c.totalEncargados + c.totalAsistentes}</span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>

              <PaginationBar
                totalItems={celulasFiltradas.length}
                page={page}
                pageSize={pageSize}
                pageSizeOptions={[12, 24, 48]}
                itemLabel="células"
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          )}
        </div>
            )
          },
          {
            id: "encuentros",
            label: "Encuentros",
            badgeCount: encuentros.length,
            icon: <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />,
            render: () => (
        <div className="space-y-3 md:space-y-4">
          {/* Mobile CompactFilterBar + single primary button */}
          <div className="space-y-2 md:hidden">
            {celulasGestionables.length > 0 ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={abrirNuevoEncuentroModal}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-[14px] font-semibold text-white"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Nuevo encuentro</span>
                </button>
              </div>
            ) : null}
            <CompactFilterBar
              searchValue={busquedaEncuentro}
              onSearchChange={setBusquedaEncuentro}
              searchPlaceholder="Tema, lugar, célula..."
              searchAriaLabel="Buscar encuentros"
              filterCount={encFiltrosActivosCount}
              onOpenFilters={() => setMobileEncFiltersOpen(true)}
              onOpenActions={
                encActionsMobile.length > 0
                  ? () => setMobileEncActionsOpen(true)
                  : undefined
              }
              actionsAriaLabel="Acciones de encuentros"
              chips={[
                ...(filtroCelulaEncuentro !== "TODAS"
                  ? [
                      {
                        id: "e-cel",
                        label:
                          celulas.find((c) => c.id === filtroCelulaEncuentro)
                            ?.nombre ?? "Célula",
                        active: true,
                        removable: true,
                        onClick: () => setFiltroCelulaEncuentro("TODAS")
                      }
                    ]
                  : []),
                ...(encDesde
                  ? [
                      {
                        id: "e-desde",
                        label: `Desde: ${encDesde}`,
                        active: true,
                        removable: true,
                        onClick: () => setEncDesde("")
                      }
                    ]
                  : []),
                ...(encHasta
                  ? [
                      {
                        id: "e-hasta",
                        label: `Hasta: ${encHasta}`,
                        active: true,
                        removable: true,
                        onClick: () => setEncHasta("")
                      }
                    ]
                  : [])
              ]}
            />
          </div>

          <section className="hidden space-y-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="text"
                  value={busquedaEncuentro}
                  onChange={(e) => setBusquedaEncuentro(e.target.value)}
                  placeholder="Buscar por tema, lugar, célula o nota..."
                  aria-label="Buscar encuentros"
                  className="min-h-[40px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A70]/30 dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>

              {celulas.length > 1 ? (
                <select
                  aria-label="Filtrar encuentros por célula"
                  value={filtroCelulaEncuentro}
                  onChange={(e) => setFiltroCelulaEncuentro(e.target.value)}
                  className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="TODAS">Todas las células</option>
                  {celulas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              ) : null}

              <input
                type="date"
                aria-label="Desde fecha"
                value={encDesde}
                onChange={(e) => setEncDesde(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-xs tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
              <input
                type="date"
                aria-label="Hasta fecha"
                value={encHasta}
                onChange={(e) => setEncHasta(e.target.value)}
                className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-xs tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />

              {busquedaEncuentro ||
              filtroCelulaEncuentro !== "TODAS" ||
              encDesde ||
              encHasta ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusquedaEncuentro("");
                    setFiltroCelulaEncuentro("TODAS");
                    setEncDesde("");
                    setEncHasta("");
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {encuentrosFiltrados.length > 0 ? (
                  <>
                    <button
                      type="button"
                      disabled={exportandoEnc}
                      onClick={() => void manejarExportarEncuentros("pdf")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <Download className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                      <span>Exportar PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportandoEnc}
                      onClick={() => void manejarExportarEncuentros("csv")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>Exportar Excel</span>
                    </button>
                  </>
                ) : null}
                {esAdmin && celulas.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void abrirModalRecordarPendientes()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657] lg:hidden"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>Recordar pendientes</span>
                  </button>
                ) : null}
              </div>

              {celulasGestionables.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrorEnc(null);
                    const celDef =
                      filtroCelulaEncuentro !== "TODAS"
                        ? celulasGestionables.find(
                            (c) => c.id === filtroCelulaEncuentro
                          ) ?? celulasGestionables[0]
                        : celulasGestionables[0];
                    setEncCelulaId(celDef?.id ?? "");
                    setEncLugar(celDef?.lugar ?? "");
                    setModalCrearEncuentro(true);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657] sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nuevo encuentro</span>
                </button>
              ) : null}
            </div>
          </section>

          {encuentrosFiltrados.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <ClipboardCheck
                className="mx-auto h-8 w-8 text-[#78746C]"
                aria-hidden="true"
              />
              <p className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {encuentros.length === 0
                  ? "Todavía no hay encuentros cargados"
                  : "No hay encuentros que coincidan con esos filtros"}
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Registrá cada reunión para llevar tema, notas generales y
                asistencia miembro por miembro.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="grid grid-cols-1 gap-3 p-3.5 md:grid-cols-2 sm:p-4">
                {encuentrosPaginados.map((e) => {
                  const [yy, mm, dd] = e.fecha.slice(0, 10).split("-").map(Number);
                  const monthShort =
                    yy && mm && dd
                      ? new Date(yy, mm - 1, dd)
                          .toLocaleDateString("es-AR", { month: "short" })
                          .replace(".", "")
                          .toUpperCase()
                      : "";
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => setEncuentroAbiertoId(e.id)}
                      className="group relative overflow-hidden rounded-xl border border-[#E6E3DC] bg-white px-3 py-2.5 text-left transition hover:border-[#005A70] md:rounded-2xl md:bg-[#F7F5F0]/55 md:p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:dark:bg-[#242725]/60 dark:hover:bg-[#1C1E1D]"
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: e.celulaColor || "#005A70" }}
                        className="absolute bottom-0 left-0 top-0 w-[3px] md:w-1.5"
                      />
                      {/* Mobile compacto: taco de fecha + 2 líneas */}
                      <div className="flex min-h-[44px] items-center gap-3 pl-1.5 md:hidden">
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-[#F2EFE9] tabular-nums dark:bg-[#262927]">
                          <span className="text-[10px] font-bold leading-none text-[#78746C] dark:text-[#9E9B93]">
                            {monthShort}
                          </span>
                          <span className="text-[16px] font-bold leading-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                            {dd ? String(dd).padStart(2, "0") : "—"}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              <HighlightedText
                                text={e.tema || "Encuentro de célula"}
                                query={busquedaEncuentro}
                              />
                            </h3>
                            <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                              {e.totalPresentes}/{e.totalIntegrantes}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[12px] text-[#6E6B63] dark:text-[#9E9B93]">
                            {e.celulaNombre}
                            {e.lugar ? ` · ${e.lugar}` : ""}
                          </p>
                        </div>
                      </div>

                      {/* Desktop intacto */}
                      <div className="hidden pl-2.5 md:block">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              style={{
                                backgroundColor: `${e.celulaColor || "#005A70"}1A`,
                                color: e.celulaColor || "#005A70"
                              }}
                              className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                            >
                              {e.celulaNombre}
                            </span>
                            <span className="text-xs font-semibold tabular-nums text-[#78746C]">
                              {formatearFechaCorta(e.fecha)}
                            </span>
                          </div>

                          <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                            {e.totalPresentes} / {e.totalIntegrantes} presentes
                          </span>
                        </div>

                        <h3 className="mt-2 text-base font-semibold text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                          <HighlightedText
                            text={e.tema || "Encuentro de célula"}
                            query={busquedaEncuentro}
                          />
                        </h3>

                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {e.lugar ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              <span>
                                <HighlightedText
                                  text={e.lugar}
                                  query={busquedaEncuentro}
                                />
                              </span>
                            </span>
                          ) : null}
                          {e.notasGenerales ? (
                            <p className="mt-2 line-clamp-2 w-full rounded-r-lg border-l-2 border-[#005A70]/45 bg-[#FAF8F3] px-3 py-1.5 text-[12.5px] leading-relaxed text-[#4F4C45] dark:border-[#67C6D4]/50 dark:bg-[#232624] dark:text-[#CFCBC2]">
                              {e.notasGenerales}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <PaginationBar
                totalItems={encuentrosFiltrados.length}
                page={pageEnc}
                pageSize={pageSizeEnc}
                pageSizeOptions={[12, 24, 50]}
                itemLabel="encuentros"
                onPageChange={setPageEnc}
                onPageSizeChange={setPageSizeEnc}
              />
            </div>
          )}
        </div>
            )
          },
          {
            id: "seguimiento",
            label: "Seguimiento",
            icon: <Lock className="h-4 w-4" strokeWidth={1.75} />,
            render: () => <SeguimientoPersonalCelulaTab celulas={celulas} />
          },
          {
            id: "biblioteca",
            label: "Biblioteca",
            icon: <Library className="h-4 w-4" strokeWidth={1.75} />,
            render: () => {
              const celSel =
                celulas.find((c) => c.id === celulaBibliotecaId) ?? celulas[0];
              if (!celSel) {
                return (
                  <div className="rounded-2xl border border-dashed border-[#D6CFC2] p-8 text-center text-sm text-[#6E675C]">
                    Creá una célula primero para curar su biblioteca.
                  </div>
                );
              }
              return (
                <div className="space-y-3">
                  <CelulaBibliotecaSelector
                    celulas={celulas}
                    selectedId={celSel.id}
                    onSelect={(id) => setCelulaBibliotecaId(id)}
                  />
                  <BibliotecaExplorerView
                    key={celSel.id}
                    contexto="celula"
                    celulaIdFija={celSel.id}
                    celulaNombreFija={celSel.nombre}
                    celulaMinisterioId={celSel.ministerioId}
                    puedeGestionarCelula={
                      esAdmin || celulasEncargadoIds.includes(celSel.id)
                    }
                  />
                </div>
              );
            }
          }
        ]}
      />

      {/* Mobile FilterBottomSheets & ActionBottomSheet */}
      <FilterBottomSheet
        open={mobileCelFiltersOpen}
        title="Filtrar células"
        resultCount={celulasFiltradas.length}
        onClear={() => setFiltroMinisterio("TODOS")}
        onClose={() => setMobileCelFiltersOpen(false)}
      >
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Ministerio
          </label>
          <select
            aria-label="Filtrar células por ministerio"
            value={filtroMinisterio}
            onChange={(e) => setFiltroMinisterio(e.target.value)}
            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
          >
            <option value="TODOS">Todos los ministerios</option>
            <option value="SIN_MINISTERIO">
              Independientes (sin ministerio)
            </option>
            {ministerios.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </div>
      </FilterBottomSheet>

      <FilterBottomSheet
        open={mobileEncFiltersOpen}
        title="Filtrar encuentros"
        resultCount={encuentrosFiltrados.length}
        onClear={() => {
          setFiltroCelulaEncuentro("TODAS");
          setEncDesde("");
          setEncHasta("");
        }}
        onClose={() => setMobileEncFiltersOpen(false)}
      >
        {celulas.length > 1 ? (
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Célula
            </label>
            <select
              aria-label="Filtrar encuentros por célula"
              value={filtroCelulaEncuentro}
              onChange={(e) => setFiltroCelulaEncuentro(e.target.value)}
              className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            >
              <option value="TODAS">Todas las células</option>
              {celulas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="mob-enc-desde"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Desde fecha
            </label>
            <input
              id="mob-enc-desde"
              type="date"
              value={encDesde}
              onChange={(e) => setEncDesde(e.target.value)}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="mob-enc-hasta"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Hasta fecha
            </label>
            <input
              id="mob-enc-hasta"
              type="date"
              value={encHasta}
              onChange={(e) => setEncHasta(e.target.value)}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
        </div>
      </FilterBottomSheet>

      <ActionBottomSheet
        open={mobileEncActionsOpen}
        title="Acciones de encuentros"
        subtitle={`${encuentrosFiltrados.length} encuentro${encuentrosFiltrados.length === 1 ? "" : "s"} en la vista`}
        actions={encActionsMobile}
        onClose={() => setMobileEncActionsOpen(false)}
      />

      {/* Sheet Detalle de Encuentro + Asistencia */}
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

      {/* Modal Crear Encuentro */}
      <BottomSheet
        open={modalCrearEncuentro}
        title="Nuevo encuentro de célula"
        subtitle="Al crearlo se abrirá automáticamente la lista para tomar asistencia."
        closeOnBackdropClick={false}
        onClose={() => setModalCrearEncuentro(false)}
      >
        <form
          onSubmit={(e) => void manejarCrearEncuentro(e)}
          className="space-y-4"
        >
          {errorEnc ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEnc}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="nenc-cel"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Célula *
              </label>
              <select
                id="nenc-cel"
                required
                value={encCelulaId}
                onChange={(e) => {
                  setEncCelulaId(e.target.value);
                  const found = celulasGestionables.find(
                    (c) => c.id === e.target.value
                  );
                  if (found?.lugar) setEncLugar(found.lugar);
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {celulasGestionables.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="nenc-fecha"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Fecha *
              </label>
              <input
                id="nenc-fecha"
                type="date"
                required
                value={encFecha}
                onChange={(e) => setEncFecha(e.target.value)}
                className="ios-date-input min-h-[46px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="nenc-tema"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Tema visto *
            </label>
            <input
              id="nenc-tema"
              type="text"
              required
              minLength={2}
              value={encTema}
              onChange={(e) => setEncTema(e.target.value)}
              placeholder="Ej. El buen pastor · Juan 10"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="nenc-lugar"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Lugar
            </label>
            <input
              id="nenc-lugar"
              type="text"
              value={encLugar}
              onChange={(e) => setEncLugar(e.target.value)}
              placeholder="Casa anfitriona, salón..."
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="nenc-notas"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Notas generales (opcional)
            </label>
            <textarea
              id="nenc-notas"
              rows={2}
              value={encNotas}
              onChange={(e) => setEncNotas(e.target.value)}
              placeholder="Observaciones iniciales del encuentro..."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalCrearEncuentro(false)}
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

      {/* Modal Recordar Pendientes (últimos 7 días) */}
      <BottomSheet
        open={modalPendientes}
        title="Recordar asistencia pendiente"
        subtitle={`${pendientesItems.length} célula(s) sin asistencia cargada en los últimos 7 días`}
        onClose={() => {
          if (!enviandoPendientes) setModalPendientes(false);
        }}
      >
        {cargandoPendientes ? (
          <p className="py-4 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Buscando células sin asistencia reciente...
          </p>
        ) : pendientesItems.length === 0 ? (
          <p className="py-4 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Todas las células activas tienen asistencia cargada en los últimos 7 días.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {pendientesItems.map((item) => {
                const horaRec = item.ultimoRecordatorioAt
                  ? new Intl.DateTimeFormat("es-AR", {
                      timeZone: "America/Argentina/Cordoba",
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false
                    }).format(new Date(item.ultimoRecordatorioAt))
                  : null;
                const checked = Boolean(
                  !item.enCooldown24h && seleccionPendientes[item.id]
                );
                return (
                  <label
                    key={item.id}
                    className={`flex min-h-[48px] items-start gap-3 rounded-xl border p-3 ${
                      item.enCooldown24h
                        ? "cursor-not-allowed border-[#EFECE6] bg-[#F7F5F0]/70 opacity-65 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
                        : "cursor-pointer border-[#E6E3DC] bg-white hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={item.enCooldown24h}
                      checked={checked}
                      onChange={(e) =>
                        setSeleccionPendientes((prev) => ({
                          ...prev,
                          [item.id]: e.target.checked
                        }))
                      }
                      className="mt-1 h-4 w-4 shrink-0 accent-[#005A70]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.nombre}
                      </p>
                      <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {item.encargados.length > 0
                          ? `Encargados: ${item.encargados.map((e) => e.nombreCompleto).join(", ")}`
                          : "Sin encargados asignados"}
                      </p>
                      {item.enCooldown24h && horaRec ? (
                        <p className="mt-0.5 text-[11px] font-semibold text-[#B45309] dark:text-[#FCD39D]">
                          Recordado hoy {horaRec} hs (cooldown 24 hs)
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={enviandoPendientes}
                onClick={() => setModalPendientes(false)}
                className="min-h-[44px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={
                  enviandoPendientes ||
                  pendientesItems.filter(
                    (i) => !i.enCooldown24h && seleccionPendientes[i.id]
                  ).length === 0
                }
                onClick={() => void confirmarRecordarPendientes()}
                className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
              >
                {enviandoPendientes
                  ? "Enviando..."
                  : `Enviar recordatorio (${
                      pendientesItems.filter(
                        (i) => !i.enCooldown24h && seleccionPendientes[i.id]
                      ).length
                    })`}
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Modal Nueva Célula */}
      <BottomSheet
        open={modalCrear}
        title="Nueva Célula"
        stickyLayout
        maxHeightClass="max-h-[88dvh]"
        closeOnBackdropClick={false}
        onClose={() => setModalCrear(false)}
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalCrear(false)}
              className="h-11 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 text-[14px] font-medium text-[var(--text)] transition hover:opacity-85"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="form-nueva-celula"
              disabled={guardando}
              className="inline-flex h-11 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-[14px] font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              <Check className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{guardando ? "Creando..." : "Crear Célula"}</span>
            </button>
          </div>
        }
      >
        <form
          id="form-nueva-celula"
          onSubmit={(e) => void manejarCrearCelula(e)}
          className="space-y-3.5"
        >
          {errorModal ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorModal}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor="cel-nombre"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Nombre de la célula *
              </label>
              <input
                id="cel-nombre"
                type="text"
                required
                minLength={2}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ingresá un nombre"
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="cel-ministerio"
                className="mb-1 block text-sm font-semibold text-[var(--text)]"
              >
                Ministerio asociado (opcional)
              </label>
              <select
                id="cel-ministerio"
                value={ministerioId}
                onChange={(e) => setMinisterioId(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                <option value="">Ninguno (independiente)</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="cel-dia"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Día
              </label>
              <select
                id="cel-dia"
                value={diaSemana}
                onChange={(e) => setDiaSemana(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                <option value="">A definir</option>
                {DIAS_SEMANA.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label
                htmlFor="cel-frecuencia"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Período
              </label>
              <select
                id="cel-frecuencia"
                value={frecuencia}
                onChange={(e) =>
                  setFrecuencia(e.target.value as FrecuenciaCelulaDto)
                }
                className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
              >
                <option value="SEMANAL">Semanal</option>
                <option value="QUINCENAL">Quincenal</option>
                <option value="MENSUAL">Mensual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label
                htmlFor="cel-hora"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Hora de inicio
              </label>
              <CleanTimePicker
                id="cel-hora"
                ariaLabel="Hora de inicio de la célula"
                value={horario}
                onChange={setHorario}
                placeholder="Ej. 20:00"
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="cel-hora-fin"
                className="mb-1 block text-xs font-semibold text-[var(--text)]"
              >
                Hora de fin (opcional)
              </label>
              <CleanTimePicker
                id="cel-hora-fin"
                ariaLabel="Hora de fin de la célula"
                value={horaFin}
                onChange={setHoraFin}
                placeholder="Ej. 21:30"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="cel-lugar"
              className="mb-1 block text-sm font-semibold text-[var(--text)]"
            >
              Lugar / dirección (opcional)
            </label>
            <input
              id="cel-lugar"
              type="text"
              value={lugar}
              onChange={(e) => setLugar(e.target.value)}
              placeholder="Casa anfitriona, salón, etc."
              className="h-11 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none"
            />
          </div>

          <div className="min-w-0">
            <label
              htmlFor="cel-umbral-ausencias"
              className="mb-1 block text-sm font-semibold text-[var(--text)]"
            >
              Aviso por ausencias consecutivas (opcional)
            </label>
            <select
              id="cel-umbral-ausencias"
              value={umbralAusencias}
              onChange={(e) => setUmbralAusencias(e.target.value)}
              className="min-h-[44px] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none sm:text-sm"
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
            <span className="mb-1.5 block text-sm font-semibold text-[var(--text)]">
              Color identificador
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              {COLORES_CELULA.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setColorAcento(col)}
                  aria-label={`Color ${col}`}
                  aria-pressed={colorAcento === col}
                  style={{ backgroundColor: col }}
                  className={`h-8 w-8 rounded-full transition ${
                    colorAcento === col
                      ? "ring-2 ring-[#1C1B18] ring-offset-2 dark:ring-white dark:ring-offset-[#1C1E1D]"
                      : "opacity-80 hover:opacity-100"
                  }`}
                />
              ))}
              {(() => {
                const esCustom = !COLORES_CELULA.includes(colorAcento);
                return (
                  <div
                    style={esCustom ? { backgroundColor: colorAcento } : undefined}
                    className={`relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border ${
                      esCustom
                        ? "border-transparent ring-2 ring-[#1C1B18] ring-offset-2 dark:ring-white dark:ring-offset-[#1C1E1D]"
                        : "border-dashed border-[var(--text-muted)] bg-[var(--surface-soft)] text-[var(--text)]"
                    }`}
                  >
                    <Plus
                      className={`h-4 w-4 ${esCustom ? "text-white drop-shadow" : ""}`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <input
                      type="color"
                      value={colorAcento}
                      onChange={(e) => setColorAcento(e.target.value)}
                      aria-label="Elegir color personalizado"
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                );
              })()}
            </div>
          </div>

          <div>
            <label
              htmlFor="cel-buscar-enc"
              className="mb-1 block text-sm font-semibold text-[var(--text)]"
            >
              Encargados de célula ({encargadosIds.length} seleccionados)
            </label>
            <input
              id="cel-buscar-enc"
              type="text"
              value={busquedaEncargado}
              onChange={(e) => setBusquedaEncargado(e.target.value)}
              placeholder="Buscar encargado por nombre o apellido..."
              className="mb-2 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)] focus:border-[#005A70] focus:bg-[var(--surface)] focus:outline-none"
            />
            {encargadosIds.length > 0 ? (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {encargadosIds.map((id) => {
                  const per = personas.find((p) => p.id === id);
                  if (!per) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => toggleEncargado(id)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#005A70]/30 bg-[#E6F2F4] px-2 text-[12px] font-medium text-[#005A70] dark:border-[#67C6D4]/30 dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                    >
                      <span className="max-w-[160px] truncate">{per.nombreCompleto}</span>
                      <X className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="max-h-[168px] divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {candidatosEncargado.length === 0 ? (
                <p className="px-3 py-3 text-center text-[13px] text-[var(--text-muted)]">
                  No se encontraron personas con ese nombre.
                </p>
              ) : (
                candidatosEncargado.map((p) => {
                  const checked = encargadosIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 px-3 py-2 text-[14px] ${
                        checked ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEncargado(p.id)}
                        className="h-4 w-4 shrink-0 rounded accent-[#005A70]"
                      />
                      <span className="truncate font-medium text-[var(--text)]">
                        {p.nombreCompleto}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
