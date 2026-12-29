"use client";

import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Download,
  FileSpreadsheet,
  Search,
  Upload,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
import { useDebounce } from "../../shared/hooks/useDebounce";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "../../components/mobile/ActionBottomSheet";
import { CompactFilterBar } from "../../components/mobile/CompactFilterBar";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import {
  compareSortable,
  nextSortState,
  SortableHeader,
  SortState
} from "../../shared/ui/SortableHeader";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "./estado-badge";
import {
  aplicarFiltrosAvanzadosPersona,
  contarFiltrosAvanzadosActivos,
  FILTROS_PERSONA_VACIOS,
  FiltrosAvanzadosButton,
  FiltrosAvanzadosModal,
  FiltrosAvanzadosPersonaState
} from "./FiltrosAvanzadosPersona";
import {
  clearPersonasLastState,
  getCachedPersonas,
  invalidatePersonasCache,
  readPersonasLastState,
  savePersonasLastState,
  setCachedPersonas
} from "./personas-directory-cache";
import { ImportarLoteModal } from "./ImportarLoteModal";

type PersonaSortKey = "nombre" | "telefono" | "edad" | "estado" | "fechaVisita";

function formatearFechaCorta(iso: string | null): string {
  if (!iso) return "—";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "—";
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  });
}

function inicialesPersona(nombreCompleto: string): string {
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "P";
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ""}${partes[partes.length - 1]![0] ?? ""}`.toUpperCase();
}

export function DirectorioPersonasView() {
  const { usuario } = useAuth();
  const { setOverride: setMobileHeader } = useMobileHeader();
  const puedeImportar =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialFromUrl = useMemo(() => {
    const q = searchParams.get("q") ?? "";
    const estado = (searchParams.get("estado") ?? "") as EstadoPersonaDto | "";
    const sexo = (searchParams.get("sexo") ?? "") as FiltrosAvanzadosPersonaState["sexo"];
    const edadMin = searchParams.get("edadMin") ?? "";
    const edadMax = searchParams.get("edadMax") ?? "";
    const participacionMinisterio = (searchParams.get("pm") ?? "TODOS") as FiltrosAvanzadosPersonaState["participacionMinisterio"];
    const ministerioId = searchParams.get("ministerioId") ?? "";
    const rolMinisterio = (searchParams.get("rolMin") ?? "") as FiltrosAvanzadosPersonaState["rolMinisterio"];
    const participacionCelula = (searchParams.get("pc") ?? "TODOS") as NonNullable<FiltrosAvanzadosPersonaState["participacionCelula"]>;
    const celulaId = searchParams.get("celulaId") ?? "";
    const filtroServicio = (searchParams.get("servicio") ?? "") as NonNullable<FiltrosAvanzadosPersonaState["filtroServicio"]>;
    const sinDiscipulador = searchParams.get("sinDisc") === "1";
    const sortBy = (searchParams.get("sortBy") ?? "nombre") as PersonaSortKey;
    const sortDir = (searchParams.get("sortDir") === "desc" ? "desc" : "asc") as "asc" | "desc";
    const pageRaw = Number(searchParams.get("page") ?? "1");
    const sizeRaw = Number(searchParams.get("pageSize") ?? "25");
    return {
      q,
      filtros: {
        ...FILTROS_PERSONA_VACIOS,
        estado,
        sexo,
        edadMin,
        edadMax,
        participacionMinisterio:
          participacionMinisterio === "EN_MINISTERIO" ||
          participacionMinisterio === "SIN_MINISTERIO"
            ? participacionMinisterio
            : "TODOS",
        ministerioId,
        rolMinisterio,
        participacionCelula:
          participacionCelula === "EN_CELULA" ||
          participacionCelula === "SIN_CELULA"
            ? participacionCelula
            : "TODOS",
        celulaId,
        filtroServicio:
          filtroServicio === "SIRVIENDO" || filtroServicio === "SIN_SERVICIO"
            ? filtroServicio
            : "",
        sinDiscipulador
      } as FiltrosAvanzadosPersonaState,
      sort: {
        key: ["nombre", "telefono", "edad", "estado", "fechaVisita"].includes(sortBy)
          ? sortBy
          : "nombre",
        dir: sortDir
      } as SortState<PersonaSortKey>,
      page: Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1,
      pageSize: [15, 25, 50, 100].includes(sizeRaw) ? sizeRaw : 25
    };
  }, []);

  const [filtros, setFiltros] = useState<FiltrosAvanzadosPersonaState>(
    initialFromUrl.filtros
  );
  const [modalFiltrosAbierto, setModalFiltrosAbierto] = useState(false);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);
  const [menuAccionesAbierto, setMenuAccionesAbierto] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const menuAccionesRef = useRef<HTMLDivElement | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [celulas, setCelulas] = useState<CelulaResumenDto[]>([]);
  const [busqueda, setBusqueda] = useState(initialFromUrl.q);
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [page, setPage] = useState(initialFromUrl.page);
  const [pageSize, setPageSize] = useState(initialFromUrl.pageSize);
  const isFirstFilterEffect = useRef(true);
  const restoredScrollRef = useRef(false);

  const [sort, setSort] = useState<SortState<PersonaSortKey>>(initialFromUrl.sort);

  const currentQueryString = useMemo(() => {
    const params = new URLSearchParams();
    if (busquedaDebounced.trim()) params.set("q", busquedaDebounced.trim());
    if (filtros.estado) params.set("estado", filtros.estado);
    if (filtros.sexo) params.set("sexo", filtros.sexo);
    if (filtros.edadMin.trim()) params.set("edadMin", filtros.edadMin.trim());
    if (filtros.edadMax.trim()) params.set("edadMax", filtros.edadMax.trim());
    if (filtros.participacionMinisterio !== "TODOS") {
      params.set("pm", filtros.participacionMinisterio);
    }
    if (filtros.ministerioId) params.set("ministerioId", filtros.ministerioId);
    if (filtros.rolMinisterio) params.set("rolMin", filtros.rolMinisterio);
    if (filtros.participacionCelula && filtros.participacionCelula !== "TODOS") {
      params.set("pc", filtros.participacionCelula);
    }
    if (filtros.celulaId) params.set("celulaId", filtros.celulaId);
    if (filtros.filtroServicio) params.set("servicio", filtros.filtroServicio);
    if (filtros.sinDiscipulador) params.set("sinDisc", "1");
    if (sort.key !== "nombre") params.set("sortBy", sort.key);
    if (sort.dir !== "asc") params.set("sortDir", sort.dir);
    if (page > 1) params.set("page", String(page));
    if (pageSize !== 25) params.set("pageSize", String(pageSize));
    return params.toString();
  }, [busquedaDebounced, filtros, sort, page, pageSize]);

  const fetchCacheKey = useMemo(() => {
    const params = new URLSearchParams();
    if (busquedaDebounced.trim()) params.set("q", busquedaDebounced.trim());
    if (filtros.estado) params.set("estado", filtros.estado);
    if (filtros.sexo) params.set("sexo", filtros.sexo);
    if (filtros.edadMin.trim()) params.set("edadMin", filtros.edadMin.trim());
    if (filtros.edadMax.trim()) params.set("edadMax", filtros.edadMax.trim());
    if (filtros.participacionMinisterio !== "TODOS") {
      params.set("pm", filtros.participacionMinisterio);
    }
    if (filtros.ministerioId) params.set("ministerioId", filtros.ministerioId);
    if (filtros.rolMinisterio) params.set("rolMin", filtros.rolMinisterio);
    if (filtros.participacionCelula && filtros.participacionCelula !== "TODOS") {
      params.set("pc", filtros.participacionCelula);
    }
    if (filtros.celulaId) params.set("celulaId", filtros.celulaId);
    if (filtros.filtroServicio) params.set("servicio", filtros.filtroServicio);
    if (filtros.sinDiscipulador) params.set("sinDisc", "1");
    return params.toString();
  }, [busquedaDebounced, filtros]);

  const initialCacheHit = getCachedPersonas(fetchCacheKey);

  const [personas, setPersonas] = useState<PersonaListaItemDto[]>(
    () => initialCacheHit?.entry.items ?? []
  );
  const [cargando, setCargando] = useState<boolean>(() => !initialCacheHit);
  const [revalidando, setRevalidando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const [usandoBusquedaDifusa, setUsandoBusquedaDifusa] = useState<boolean>(
    () => initialCacheHit?.entry.usandoBusquedaDifusa ?? false
  );

  useEffect(() => {
    if (!menuAccionesAbierto) return;
    function manejarClickAfuera(e: MouseEvent) {
      if (
        menuAccionesRef.current &&
        !menuAccionesRef.current.contains(e.target as Node)
      ) {
        setMenuAccionesAbierto(false);
      }
    }
    function manejarTeclaEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuAccionesAbierto(false);
      }
    }
    document.addEventListener("mousedown", manejarClickAfuera);
    document.addEventListener("keydown", manejarTeclaEsc);
    return () => {
      document.removeEventListener("mousedown", manejarClickAfuera);
      document.removeEventListener("keydown", manejarTeclaEsc);
    };
  }, [menuAccionesAbierto]);

  useEffect(() => {
    samiWebApi
      .listarMinisterios()
      .then((res) => setMinisterios(res.items))
      .catch(() => setMinisterios([]));
    samiWebApi
      .listarCelulas()
      .then((res) => setCelulas(res.items))
      .catch(() => setCelulas([]));
  }, []);

  const tieneFiltrosExtra = Boolean(
    filtros.sexo ||
      filtros.edadMin.trim() !== "" ||
      filtros.edadMax.trim() !== "" ||
      filtros.participacionMinisterio !== "TODOS" ||
      filtros.ministerioId ||
      filtros.rolMinisterio ||
      (filtros.participacionCelula && filtros.participacionCelula !== "TODOS") ||
      filtros.celulaId ||
      filtros.filtroServicio ||
      filtros.sinDiscipulador
  );

  // Sync state to URL Search Params & sessionStorage without resetting scroll
  useEffect(() => {
    const activeUrlQs = searchParams.toString();
    if (currentQueryString !== activeUrlQs) {
      const nextUrl = currentQueryString
        ? `/personas?${currentQueryString}`
        : "/personas";
      router.replace(nextUrl, { scroll: false });
    }
    const prev = readPersonasLastState();
    savePersonasLastState({
      queryString: currentQueryString,
      scrollY: prev && prev.queryString === currentQueryString ? prev.scrollY : 0
    });
  }, [currentQueryString, router, searchParams]);

  // Restore scroll position once cached/loaded data renders
  useEffect(() => {
    if (cargando || restoredScrollRef.current) return;
    const saved = readPersonasLastState();
    if (saved && saved.scrollY > 0 && saved.queryString === currentQueryString) {
      restoredScrollRef.current = true;
      requestAnimationFrame(() => {
        window.scrollTo({ top: saved.scrollY, behavior: "instant" as ScrollBehavior });
      });
    } else {
      restoredScrollRef.current = true;
    }
  }, [cargando, currentQueryString]);

  const persistScrollBeforeNavigate = () => {
    savePersonasLastState({
      queryString: currentQueryString,
      scrollY: typeof window !== "undefined" ? window.scrollY : 0
    });
  };

  useEffect(() => {
    const controller = new AbortController();
    const termino = busquedaDebounced.trim();
    const minNum =
      filtros.edadMin.trim() !== "" && !Number.isNaN(Number(filtros.edadMin))
        ? Number(filtros.edadMin)
        : undefined;
    const maxNum =
      filtros.edadMax.trim() !== "" && !Number.isNaN(Number(filtros.edadMax))
        ? Number(filtros.edadMax)
        : undefined;

    const cached = getCachedPersonas(fetchCacheKey);
    if (cached && refreshTick === 0) {
      setPersonas(cached.entry.items);
      setUsandoBusquedaDifusa(cached.entry.usandoBusquedaDifusa);
      setCargando(false);
      if (cached.isFresh) {
        setRevalidando(false);
        return () => controller.abort();
      }
      setRevalidando(true);
    }

    async function cargarPersonas() {
      if (!cached || refreshTick > 0) {
        if (!cached) setCargando(true);
        else setRevalidando(true);
      }
      setError(null);
      try {
        if (termino.length >= 2 && !tieneFiltrosExtra) {
          setUsandoBusquedaDifusa(true);
          const resDifuso = await samiWebApi.buscarGlobal({
            q: termino,
            limite: 20,
            estado: filtros.estado,
            signal: controller.signal
          });
          const mapped = resDifuso.personas.map((p) => ({
            id: p.id,
            nombre: p.nombre,
            apellido: p.apellido,
            nombreCompleto: p.nombreCompleto,
            telefono: p.telefono,
            email: p.email,
            fechaVisita: p.fechaVisita,
            fechaNacimiento: null,
            sexo: null,
            estadoCivil: null,
            edad: null,
            categoriaEtaria: null,
            estado: p.estado,
            estadoPrevio: null,
            fechaBautismo: null,
            bautismoAprobadoPorId: null,
            tipoIncorporacion: null,
            iglesiaOrigen: null,
            ministerios: []
          }));
          setPersonas(mapped);
          setCachedPersonas(fetchCacheKey, {
            items: mapped,
            usandoBusquedaDifusa: true
          });
        } else {
          setUsandoBusquedaDifusa(false);
          const res = await samiWebApi.listarPersonas({
            estado: filtros.estado,
            q: termino,
            sexo: filtros.sexo,
            edadMin: minNum,
            edadMax: maxNum,
            filtroServicio: filtros.filtroServicio || undefined,
            sinDiscipulador: filtros.sinDiscipulador || undefined,
            signal: controller.signal
          });
          setPersonas(res.items);
          setCachedPersonas(fetchCacheKey, {
            items: res.items,
            usandoBusquedaDifusa: false
          });
        }
      } catch (err: unknown) {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: string }).name === "AbortError"
        ) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el directorio de personas."
        );
      } finally {
        if (!controller.signal.aborted) {
          setCargando(false);
          setRevalidando(false);
        }
      }
    }

    void cargarPersonas();
    return () => {
      controller.abort();
    };
  }, [
    fetchCacheKey,
    filtros.estado,
    filtros.sexo,
    filtros.edadMin,
    filtros.edadMax,
    filtros.filtroServicio,
    filtros.sinDiscipulador,
    busquedaDebounced,
    tieneFiltrosExtra,
    refreshTick
  ]);

  const personasOrdenadas = useMemo(() => {
    const copia = personas.filter((p) =>
      aplicarFiltrosAvanzadosPersona(p, filtros)
    );
    copia.sort((a, b) => {
      switch (sort.key) {
        case "nombre":
          return compareSortable(a.nombreCompleto, b.nombreCompleto, sort.dir);
        case "telefono":
          return compareSortable(a.telefono ?? "", b.telefono ?? "", sort.dir);
        case "edad":
          return compareSortable(a.edad, b.edad, sort.dir);
        case "estado":
          return compareSortable(
            ETIQUETA_ESTADO_PERSONA[a.estado],
            ETIQUETA_ESTADO_PERSONA[b.estado],
            sort.dir
          );
        case "fechaVisita":
          return compareSortable(
            a.fechaVisita ? new Date(a.fechaVisita).getTime() : null,
            b.fechaVisita ? new Date(b.fechaVisita).getTime() : null,
            sort.dir
          );
      }
    });
    return copia;
  }, [personas, filtros, sort]);

  const personasPaginadas = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return personasOrdenadas.slice(inicio, inicio + pageSize);
  }, [personasOrdenadas, page, pageSize]);

  useEffect(() => {
    if (isFirstFilterEffect.current) {
      isFirstFilterEffect.current = false;
      return;
    }
    setPage(1);
  }, [busquedaDebounced, filtros, sort]);

  const filtrosActivosCount = contarFiltrosAvanzadosActivos(filtros);
  const hayAlgunFiltro = Boolean(busqueda || filtrosActivosCount > 0);

  // Mostrar título "Personas" + contador en el header superior mobile (sin duplicar <h1>)
  useEffect(() => {
    setMobileHeader({
      title: "Personas",
      badgeCount: cargando ? null : personasOrdenadas.length
    });
    return () => setMobileHeader(null);
  }, [cargando, personasOrdenadas.length, setMobileHeader]);

  const mobileExportActions: ActionSheetItem[] = [
    {
      id: "exp-pdf",
      label: "Exportar PDF",
      description: "Listado filtrado listo para imprimir",
      icon: Download,
      tone: "accent",
      disabled: exportando || personasOrdenadas.length === 0,
      onClick: () => void manejarExportarFiltradas("pdf")
    },
    {
      id: "exp-csv",
      label: "Exportar Excel (CSV)",
      description: "Planilla descargable con los filtros actuales",
      icon: FileSpreadsheet,
      tone: "accent",
      disabled: exportando || personasOrdenadas.length === 0,
      onClick: () => void manejarExportarFiltradas("csv")
    },
    ...(puedeImportar
      ? [
          {
            id: "imp-xlsx",
            label: "Importar Excel",
            description: "Alta o actualización por lote desde planilla",
            icon: Upload,
            tone: "accent" as const,
            onClick: () => setModalImportarAbierto(true)
          }
        ]
      : [])
  ];

  const isSirviendoActive =
    filtros.estado === "MIEMBRO_BAUTIZADO" &&
    filtros.filtroServicio === "SIRVIENDO";
  const isSinServicioActive =
    filtros.estado === "MIEMBRO_BAUTIZADO" &&
    filtros.filtroServicio === "SIN_SERVICIO";

  function limpiarTodo() {
    setBusqueda("");
    setFiltros(FILTROS_PERSONA_VACIOS);
    setPage(1);
    clearPersonasLastState();
    router.replace("/personas", { scroll: false });
  }

  async function manejarExportarFiltradas(formato: "pdf" | "csv") {
    if (personasOrdenadas.length === 0) return;
    setExportando(true);
    setError(null);
    try {
      const conteoEstados = new Map<string, number>();
      for (const p of personasOrdenadas) {
        const et = ETIQUETA_ESTADO_PERSONA[p.estado] ?? p.estado;
        conteoEstados.set(et, (conteoEstados.get(et) ?? 0) + 1);
      }
      const criterios: string[] = [];
      if (busqueda.trim()) criterios.push(`Búsqueda: "${busqueda.trim()}"`);
      if (filtros.estado)
        criterios.push(`Estado: ${ETIQUETA_ESTADO_PERSONA[filtros.estado]}`);
      if (filtros.sexo)
        criterios.push(
          `Sexo: ${filtros.sexo === "MASCULINO" ? "Masculino" : "Femenino"}`
        );
      if (filtros.edadMin || filtros.edadMax) {
        criterios.push(
          `Edad: ${filtros.edadMin || "0"} a ${filtros.edadMax || "+"} años`
        );
      }

      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: "Listado de Personas",
        subtitulo:
          criterios.length > 0
            ? `Filtros aplicados: ${criterios.join(" · ")}`
            : "Directorio congregacional completo",
        nombreArchivoBase: `SAMI-Personas-${new Date().toISOString().slice(0, 10)}`,
        resumen: [
          `Total en listado exportado: ${personasOrdenadas.length} persona(s)`,
          ...(criterios.length > 0 ? [`Filtros: ${criterios.join(" · ")}`] : [])
        ],
        kpiCards: [
          {
            etiqueta: "Personas listadas",
            valor: String(personasOrdenadas.length),
            color: "#005A70"
          },
          {
            etiqueta: "Miembros Bautizados",
            valor: String(
              personasOrdenadas.filter(
                (p) => p.estado === "MIEMBRO_BAUTIZADO"
              ).length
            ),
            color: "#0F766E"
          },
          {
            etiqueta: "Con teléfono",
            valor: String(
              personasOrdenadas.filter((p) => Boolean(p.telefono)).length
            ),
            color: "#334155"
          }
        ],
        graficos:
          conteoEstados.size > 1
            ? [
                {
                  titulo: "Distribución por etapa",
                  barras: [...conteoEstados.entries()].map(([et, cant]) => ({
                    etiqueta: et,
                    valor: cant,
                    etiquetaValor: `${cant}`,
                    color: "#005A70"
                  }))
                }
              ]
            : undefined,
        columnas: ["Nombre", "Teléfono", "Correo", "Edad", "Estado", "Primera visita"],
        proporcionesColumnas: [26, 17, 21, 8, 16, 12],
        filas: personasOrdenadas.map((p) => [
          p.nombreCompleto,
          p.telefono || "—",
          p.email || "—",
          p.edad !== null ? `${p.edad}` : "—",
          ETIQUETA_ESTADO_PERSONA[p.estado] ?? p.estado,
          formatearFechaCorta(p.fechaVisita)
        ])
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar el listado filtrado."
      );
    } finally {
      setExportando(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3 md:space-y-4">
      <header className="hidden flex-wrap items-center justify-between gap-2.5 md:flex">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[20px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:text-[22px]">
            Personas
          </h1>
          <span className="inline-flex shrink-0 items-center rounded-full bg-[#E6F2F4] px-3 py-1 text-[12.5px] font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
            {cargando
              ? "Actualizando..."
              : `${personasOrdenadas.length} persona${personasOrdenadas.length === 1 ? "" : "s"}`}
          </span>
        </div>

        {puedeImportar || personasOrdenadas.length > 0 ? (
          <div ref={menuAccionesRef} className="relative">
            <button
              type="button"
              disabled={exportando}
              aria-haspopup="menu"
              aria-expanded={menuAccionesAbierto}
              onClick={() => setMenuAccionesAbierto((prev) => !prev)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] shadow-saac transition [@media(hover:hover)]:hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] [@media(hover:hover)]:dark:hover:bg-[#242725]"
            >
              <span>
                {exportando
                  ? "Exportando..."
                  : puedeImportar
                    ? "Exportar / Importar"
                    : "Exportar"}
              </span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 text-[#6E6B63] transition-transform dark:text-[#9E9B93] ${
                  menuAccionesAbierto ? "rotate-180" : ""
                }`}
              />
            </button>

            {menuAccionesAbierto ? (
              <div
                role="menu"
                aria-label="Opciones de exportación e importación"
                className="absolute right-0 z-30 mt-1.5 w-56 overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-lg dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={exportando || personasOrdenadas.length === 0}
                  onClick={() => {
                    setMenuAccionesAbierto(false);
                    void manejarExportarFiltradas("pdf");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-40 dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                >
                  <Download
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                  />
                  <span>Exportar PDF</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={exportando || personasOrdenadas.length === 0}
                  onClick={() => {
                    setMenuAccionesAbierto(false);
                    void manejarExportarFiltradas("csv");
                  }}
                  className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] disabled:opacity-40 dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                >
                  <FileSpreadsheet
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[#0F766E] dark:text-[#5EEAD4]"
                  />
                  <span>Exportar Excel (CSV)</span>
                </button>

                {puedeImportar ? (
                  <>
                    <div className="my-1 border-t border-[#EFECE6] dark:border-[#2B2E2C]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuAccionesAbierto(false);
                        setModalImportarAbierto(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-left text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/70 dark:text-[#7DD3DF] dark:hover:bg-[#005A70]/25"
                    >
                      <Upload
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      <span>Importar Excel</span>
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </header>

      {/* Barra compacta mobile: buscador + Filtros + ⋯ + chips horizontales en 1 sola fila */}
      <div className="md:hidden">
        <CompactFilterBar
          searchValue={busqueda}
          onSearchChange={setBusqueda}
          searchPlaceholder="Nombre, apellido o teléfono..."
          searchAriaLabel="Buscar persona por nombre, apellido o teléfono"
          filterCount={filtrosActivosCount}
          onOpenFilters={() => setModalFiltrosAbierto(true)}
          onOpenActions={
            puedeImportar || personasOrdenadas.length > 0
              ? () => setMobileActionsOpen(true)
              : undefined
          }
          actionsAriaLabel="Exportar o importar personas"
          chips={[
            {
              id: "chip-sirviendo",
              label: "Miembros sirviendo",
              active: isSirviendoActive,
              onClick: () =>
                setFiltros((prev) =>
                  prev.estado === "MIEMBRO_BAUTIZADO" &&
                  prev.filtroServicio === "SIRVIENDO"
                    ? { ...prev, estado: "", filtroServicio: "" }
                    : {
                        ...prev,
                        estado: "MIEMBRO_BAUTIZADO",
                        filtroServicio: "SIRVIENDO"
                      }
                )
            },
            {
              id: "chip-sin-servicio",
              label: "Sin servicio activo",
              active: isSinServicioActive,
              onClick: () =>
                setFiltros((prev) =>
                  prev.estado === "MIEMBRO_BAUTIZADO" &&
                  prev.filtroServicio === "SIN_SERVICIO"
                    ? { ...prev, estado: "", filtroServicio: "" }
                    : {
                        ...prev,
                        estado: "MIEMBRO_BAUTIZADO",
                        filtroServicio: "SIN_SERVICIO"
                      }
                )
            },
            {
              id: "chip-sin-disc",
              label: "Sin discipulador",
              active: Boolean(filtros.sinDiscipulador),
              onClick: () =>
                setFiltros((prev) => ({
                  ...prev,
                  sinDiscipulador: !prev.sinDiscipulador
                }))
            },
            ...(hayAlgunFiltro
              ? [
                  {
                    id: "chip-limpiar",
                    label: "Limpiar",
                    removable: true,
                    onClick: limpiarTodo
                  }
                ]
              : [])
          ]}
        />
        {usandoBusquedaDifusa ? (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#005A70] dark:text-[#67C6D4]">
            <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Búsqueda inteligente activa.</span>
          </p>
        ) : null}
      </div>

      {/* Barra superior desktop con buscador + botón Filtros estilo SAAC */}
      <section className="hidden space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] md:block">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C] dark:text-[#9E9B93]"
            />
            <label htmlFor="directorio-busqueda" className="sr-only">
              Buscar persona por nombre, apellido o teléfono
            </label>
            <input
              id="directorio-busqueda"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Nombre, apellido o teléfono..."
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#8E8A82] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
            />
          </div>

          <div className="flex items-center gap-2">
            <FiltrosAvanzadosButton
              filtros={filtros}
              onClick={() => setModalFiltrosAbierto(true)}
            />

            {hayAlgunFiltro ? (
              <button
                type="button"
                onClick={limpiarTodo}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Filtros rápidos derivados (Servicio y Acompañamiento) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setFiltros((prev) =>
                prev.estado === "MIEMBRO_BAUTIZADO" &&
                prev.filtroServicio === "SIRVIENDO"
                  ? { ...prev, estado: "", filtroServicio: "" }
                  : {
                      ...prev,
                      estado: "MIEMBRO_BAUTIZADO",
                      filtroServicio: "SIRVIENDO"
                    }
              )
            }
            className={`inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-xs font-semibold transition ${
              filtros.estado === "MIEMBRO_BAUTIZADO" &&
              filtros.filtroServicio === "SIRVIENDO"
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            }`}
          >
            Miembros sirviendo
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltros((prev) =>
                prev.estado === "MIEMBRO_BAUTIZADO" &&
                prev.filtroServicio === "SIN_SERVICIO"
                  ? { ...prev, estado: "", filtroServicio: "" }
                  : {
                      ...prev,
                      estado: "MIEMBRO_BAUTIZADO",
                      filtroServicio: "SIN_SERVICIO"
                    }
              )
            }
            className={`inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-xs font-semibold transition ${
              filtros.estado === "MIEMBRO_BAUTIZADO" &&
              filtros.filtroServicio === "SIN_SERVICIO"
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            }`}
          >
            Miembros sin servicio activo
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltros((prev) => ({
                ...prev,
                sinDiscipulador: !prev.sinDiscipulador
              }))
            }
            className={`inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-xs font-semibold transition ${
              filtros.sinDiscipulador
                ? "border-[#005A70] bg-[#005A70] text-white"
                : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            }`}
          >
            Sin discipulador asignado
          </button>
        </div>

        {usandoBusquedaDifusa ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#005A70] dark:text-[#67C6D4]">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
              Búsqueda inteligente activa (tolera acentos, mayúsculas y errores
              de tipeo).
            </span>
          </p>
        ) : null}
      </section>

      <ActionBottomSheet
        open={mobileActionsOpen}
        title="Acciones del directorio"
        subtitle={`${personasOrdenadas.length} persona${personasOrdenadas.length === 1 ? "" : "s"} en la vista actual`}
        actions={mobileExportActions}
        onClose={() => setMobileActionsOpen(false)}
      />

      <ImportarLoteModal
        abierto={modalImportarAbierto}
        ministerios={ministerios}
        onCerrar={() => setModalImportarAbierto(false)}
        onImportado={() => {
          invalidatePersonasCache();
          setRefreshTick((n) => n + 1);
        }}
      />

      <FiltrosAvanzadosModal
        abierto={modalFiltrosAbierto}
        filtros={filtros}
        ministerios={ministerios}
        celulas={celulas}
        onChange={setFiltros}
        onLimpiar={() => setFiltros(FILTROS_PERSONA_VACIOS)}
        onCerrar={() => setModalFiltrosAbierto(false)}
      />

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {revalidando && !cargando ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-2 text-xs font-medium text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#005A70]" />
          Actualizando listado en segundo plano...
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          Buscando personas...
        </div>
      ) : personasOrdenadas.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No encontramos personas con esos filtros
          </p>
          <p className="mt-1.5 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Probá limpiando los filtros o ampliando el rango de edad.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {/* Vista móvil: filas en 2 líneas claras sin truncar nombres */}
          <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
            {personasPaginadas.map((persona) => (
              <Link
                key={persona.id}
                href={`/personas/${persona.id}`}
                onClick={persistScrollBeforeNavigate}
                className="flex min-h-[68px] items-center gap-3 px-3.5 py-3 transition active:bg-[#F5F3EE] [@media(hover:hover)]:hover:bg-[#FAF8F4] dark:active:bg-[#242725] [@media(hover:hover)]:dark:hover:bg-[#222524]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2EFE9] text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  {inicialesPersona(persona.nombreCompleto)}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="break-words text-[16px] font-semibold leading-snug text-[#1C1B18] dark:text-[#F3F2EE]">
                      {persona.nombreCompleto}
                    </p>
                    <ArrowRight
                      aria-hidden="true"
                      className="mt-1 h-4 w-4 shrink-0 text-[#78746C] dark:text-[#9E9B93]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1">
                    <p className="text-[14px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      {persona.telefono ?? "Sin teléfono"}
                      {persona.edad !== null ? ` · ${persona.edad} años` : ""}
                    </p>
                    <EstadoBadge estado={persona.estado} />
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {/* Vista escritorio: tabla ordenable optimizada para 1280px–1440px sin recorte horizontal */}
          <div className="hidden min-w-0 overflow-x-auto md:block">
            <table className="w-full table-auto border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                  <th scope="col" className="min-w-0 max-w-[230px] px-3 py-3 xl:max-w-[280px] xl:px-4">
                    <SortableHeader
                      label="Persona"
                      sortKey="nombre"
                      currentSort={sort}
                      onSort={(k) => setSort((prev) => nextSortState(prev, k))}
                    />
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 xl:px-4">
                    <SortableHeader
                      label="Teléfono"
                      sortKey="telefono"
                      currentSort={sort}
                      onSort={(k) => setSort((prev) => nextSortState(prev, k))}
                    />
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 xl:px-4">
                    <SortableHeader
                      label="Edad / Sexo"
                      sortKey="edad"
                      currentSort={sort}
                      onSort={(k) => setSort((prev) => nextSortState(prev, k))}
                    />
                  </th>
                  <th scope="col" className="whitespace-nowrap px-3 py-3 xl:px-4">
                    <SortableHeader
                      label="Estado"
                      sortKey="estado"
                      currentSort={sort}
                      onSort={(k) => setSort((prev) => nextSortState(prev, k))}
                    />
                  </th>
                  <th scope="col" className="hidden whitespace-nowrap px-3 py-3 xl:px-4 2xl:table-cell">
                    <SortableHeader
                      label="Primera Visita"
                      sortKey="fechaVisita"
                      currentSort={sort}
                      onSort={(k) => setSort((prev) => nextSortState(prev, k))}
                    />
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-3 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93] xl:px-4"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {personasPaginadas.map((persona) => (
                  <tr
                    key={persona.id}
                    className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <td className="min-w-0 max-w-[230px] px-3 py-3 xl:max-w-[280px] xl:px-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F2EFE9] text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE] xl:h-9 xl:w-9"
                        >
                          {inicialesPersona(persona.nombreCompleto)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/personas/${persona.id}`}
                            title={persona.nombreCompleto}
                            onClick={persistScrollBeforeNavigate}
                            className="block truncate text-[14.5px] font-semibold text-[#1C1B18] hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4] xl:text-[15px]"
                          >
                            {persona.nombreCompleto}
                          </Link>
                          {persona.email ? (
                            <p
                              title={persona.email}
                              className="truncate text-[13px] text-[#6E6B63] dark:text-[#9E9B93]"
                            >
                              {persona.email}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 xl:px-4">
                      <p className="text-sm font-medium tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                        {persona.telefono ?? (
                          <span className="font-normal text-[#78746C] dark:text-[#9E9B93]">
                            Sin tel.
                          </span>
                        )}
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93] xl:px-4">
                      {persona.edad !== null ? (
                        <>
                          {persona.edad}
                          <span className="xl:hidden">a</span>
                          <span className="hidden xl:inline"> años</span>
                        </>
                      ) : (
                        "—"
                      )}
                      {persona.sexo
                        ? ` · ${persona.sexo === "MASCULINO" ? "Masc." : "Fem."}`
                        : ""}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 xl:px-4">
                      <EstadoBadge estado={persona.estado} />
                    </td>

                    <td className="hidden whitespace-nowrap px-3 py-3 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93] xl:px-4 2xl:table-cell">
                      {formatearFechaCorta(persona.fechaVisita)}
                    </td>

                    <td className="whitespace-nowrap px-3 py-3 text-right xl:px-4">
                      <Link
                        href={`/personas/${persona.id}`}
                        onClick={persistScrollBeforeNavigate}
                        className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-[#F5F3EE] px-2.5 py-1.5 text-xs font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
                      >
                        <span>Ver ficha</span>
                        <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationBar
            totalItems={personasOrdenadas.length}
            page={page}
            pageSize={pageSize}
            itemLabel="personas"
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </section>
      )}
    </div>
  );
}
