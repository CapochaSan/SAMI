"use client";

import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors
} from "@dnd-kit/core";
import {
  ArrowUpRight,
  Columns3,
  LayoutGrid,
  Search,
  UserPlus,
  X
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "../../shared/query/sami-query-client";
import {
  AsignacionMasivaMinisterioOutput,
  CrearMinisterioSchema,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  RolSistema
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge } from "../personas/estado-badge";
import {
  aplicarFiltrosAvanzadosPersona,
  contarFiltrosAvanzadosActivos,
  FILTROS_PERSONA_VACIOS,
  FiltrosAvanzadosButton,
  FiltrosAvanzadosModal,
  FiltrosAvanzadosPersonaState
} from "../personas/FiltrosAvanzadosPersona";
import { AsignacionMasivaModal } from "./AsignacionMasivaModal";
import { DraggablePersonaCard } from "./DraggablePersonaCard";
import { MinisterioBoardCard } from "./MinisterioBoardCard";
import { MinisterioResumenCard } from "./MinisterioResumenCard";
import { evaluarElegibilidadRN03 } from "./rn03-helper";

interface AsignacionRecienteUndo {
  ministerioId: string;
  ministerioNombre: string;
  personaId: string;
  personaNombre: string;
}

interface SolicitudExcepcionDrop {
  persona: PersonaListaItemDto;
  ministerio: MinisterioWebItemDto;
  rol: RolEnMinisterioDto;
}

export function MinisteriosView() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const cachedMin = queryClient.getQueryData<{
    total: number;
    items: MinisterioWebItemDto[];
  }>(samiQueryKeys.ministeriosLista());
  const cachedPer = queryClient.getQueryData<{
    items: PersonaListaItemDto[];
  }>(samiQueryKeys.personasLista(""));
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    })
  );

  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>(
    cachedMin?.items ?? []
  );
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>(
    cachedPer?.items ?? []
  );
  const [cargando, setCargando] = useState(!cachedMin);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [avisoRN03, setAvisoRN03] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  // Modo dual de vista: Portales (grilla compacta escalable) vs Organizar
  const [modoVista, setModoVista] = useState<"portales" | "organizar">(
    "portales"
  );
  const [ministerioSeleccionadoId, setMinisterioSeleccionadoId] = useState<
    string | null
  >(null);
  const [busquedaMinisterio, setBusquedaMinisterio] = useState("");
  const [idsOrganizador, setIdsOrganizador] = useState<string[]>([]);
  const [verTodosCarrusel, setVerTodosCarrusel] = useState(false);

  // Filtros de la columna "Personas Disponibles" (debounce 300ms + modal filtros avanzados)
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [filtrosDisp, setFiltrosDisp] = useState<FiltrosAvanzadosPersonaState>(
    FILTROS_PERSONA_VACIOS
  );
  const [modalFiltrosDispAbierto, setModalFiltrosDispAbierto] = useState(false);

  // Modal Asignación Masiva por Ministerio
  const [ministerioMasivoId, setMinisterioMasivoId] = useState<string | null>(
    null
  );
  const [omitidosMasivo, setOmitidosMasivo] = useState<
    AsignacionMasivaMinisterioOutput["omitidos"]
  >([]);

  // Estado Drag & Drop
  const [personaArrastrada, setPersonaArrastrada] =
    useState<PersonaListaItemDto | null>(null);
  const [quitandoKey, setQuitandoKey] = useState<string | null>(null);

  // UndoSnackbar (5s para deshacer una asignación recién creada mediante baja lógica)
  const [undoAsignacion, setUndoAsignacion] =
    useState<AsignacionRecienteUndo | null>(null);

  // BottomSheet de Justificación de Excepción RN-03 al soltar (Drop)
  const [excepcionDrop, setExcepcionDrop] =
    useState<SolicitudExcepcionDrop | null>(null);
  const [justificacionDrop, setJustificacionDrop] = useState("");
  const [errorDropSheet, setErrorDropSheet] = useState<string | null>(null);
  const [guardandoDrop, setGuardandoDrop] = useState(false);

  // BottomSheet Crear Ministerio (solo ADMIN_PASTOR)
  const [mostrarCrear, setMostrarCrear] = useState(false);
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaDescripcion, setNuevaDescripcion] = useState("");
  const [nuevoRequiereSeguimiento, setNuevoRequiereSeguimiento] =
    useState(true);
  const [nuevoSoloSiervos, setNuevoSoloSiervos] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [guardandoCrear, setGuardandoCrear] = useState(false);

  const puedeGestionarAlguno = useMemo(
    () =>
      esAdmin ||
      ministerios.some((m) => m.nivelAccesoUsuario !== "SOLO_LECTURA"),
    [esAdmin, ministerios]
  );

  // BottomSheet Asignar Integrante (alternativa 1 clic accesible)
  const [mostrarAsignar, setMostrarAsignar] = useState(false);
  const [asigMinisterioId, setAsigMinisterioId] = useState("");
  const [asigPersonaId, setAsigPersonaId] = useState("");
  const [asigRol, setAsigRol] = useState<RolEnMinisterioDto>(
    "SERVIDOR_COLABORADOR"
  );
  const [asigExcepcion, setAsigExcepcion] = useState(false);
  const [asigJustificacion, setAsigJustificacion] = useState("");
  const [errorAsignar, setErrorAsignar] = useState<string | null>(null);
  const [guardandoAsignar, setGuardandoAsignar] = useState(false);

  const cargarDatos = useCallback(
    async (silencioso = false) => {
      if (
        !silencioso &&
        !queryClient.getQueryData(samiQueryKeys.ministeriosLista())
      ) {
        setCargando(true);
      }
      setErrorGeneral(null);
      try {
        const staleTime = silencioso ? 0 : SAMI_QUERY_STALE_TIME_MS;
        const [resMin, resPer] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: samiQueryKeys.ministeriosLista(),
            queryFn: () => samiWebApi.listarMinisterios(),
            staleTime
          }),
          queryClient.fetchQuery({
            queryKey: samiQueryKeys.personasLista(""),
            queryFn: () => samiWebApi.listarPersonas(),
            staleTime
          })
        ]);
        setMinisterios(resMin.items);
        setPersonas(resPer.items);
        if (resMin.items[0] && !asigMinisterioId) {
          setAsigMinisterioId(resMin.items[0].id);
        }
      } catch (err) {
        setErrorGeneral(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar los ministerios en este momento."
        );
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [asigMinisterioId, queryClient]
  );

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const mapaPersonas = useMemo(
    () => new Map(personas.map((p) => [p.id, p])),
    [personas]
  );

  const ministeriosEnOrganizador = useMemo(() => {
    if (verTodosCarrusel) return ministerios;
    const seleccionados = ministerios.filter((m) =>
      idsOrganizador.includes(m.id)
    );
    if (seleccionados.length > 0) return seleccionados;
    return ministerios.slice(0, 2);
  }, [ministerios, idsOrganizador, verTodosCarrusel]);

  // Lista filtrada de Personas Disponibles (oculta quienes ya integran todos los ministerios en foco)
  const personasDisponibles = useMemo(() => {
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = norm(busquedaDebounced.trim());
    const qDigitos = busquedaDebounced.replace(/\D/g, "");

    return personas.filter((p) => {
      // Si ya forma parte de todos los ministerios actualmente visibles en el tablero, no mostrar como "disponible"
      if (
        ministeriosEnOrganizador.length > 0 &&
        ministeriosEnOrganizador.every((m) =>
          m.integrantesActivos.some((a) => a.personaId === p.id)
        )
      ) {
        return false;
      }
      if (!aplicarFiltrosAvanzadosPersona(p, filtrosDisp)) return false;
      if (!q) return true;
      const coincideTexto = norm(p.nombreCompleto).includes(q);
      const coincideTel =
        qDigitos.length >= 3 &&
        (p.telefono ?? "").replace(/\D/g, "").includes(qDigitos);
      return coincideTexto || coincideTel;
    });
  }, [personas, ministeriosEnOrganizador, busquedaDebounced, filtrosDisp]);

  const ejecutarAsignacion = useCallback(
    async (params: {
      persona: PersonaListaItemDto;
      ministerio: MinisterioWebItemDto;
      rol: RolEnMinisterioDto;
      esExcepcionAutorizada: boolean;
      justificacionExcepcion?: string | null;
    }) => {
      setAvisoRN03(null);
      setConfirmacion(null);

      await samiWebApi.asignarAMinisterio(params.ministerio.id, {
        personaId: params.persona.id,
        rolEnMinisterio: params.rol,
        esExcepcionAutorizada: params.esExcepcionAutorizada,
        justificacionExcepcion: params.justificacionExcepcion ?? null
      });

      await cargarDatos(true);
      setUndoAsignacion({
        ministerioId: params.ministerio.id,
        ministerioNombre: params.ministerio.nombre,
        personaId: params.persona.id,
        personaNombre: params.persona.nombreCompleto
      });
    },
    [cargarDatos]
  );

  function manejarDragStart(event: DragStartEvent) {
    const data = event.active.data.current as
      | { persona?: PersonaListaItemDto }
      | undefined;
    setPersonaArrastrada(data?.persona ?? null);
    setAvisoRN03(null);
  }

  async function manejarDragEnd(event: DragEndEvent) {
    setPersonaArrastrada(null);
    const { active, over } = event;
    if (!over) return;

    const personaData = active.data.current as
      | { persona?: PersonaListaItemDto }
      | undefined;
    const dropData = over.data.current as
      | { ministerioId?: string; rol?: RolEnMinisterioDto }
      | undefined;

    if (!personaData?.persona || !dropData?.ministerioId || !dropData.rol) {
      return;
    }

    const persona = personaData.persona;
    const ministerio = ministerios.find((m) => m.id === dropData.ministerioId);
    if (!ministerio) return;

    const evaluacion = evaluarElegibilidadRN03(
      persona,
      ministerio,
      dropData.rol,
      esAdmin
    );

    if (evaluacion.tipo === "BLOQUEADO") {
      setAvisoRN03(evaluacion.mensaje);
      return;
    }

    if (evaluacion.tipo === "REQUIERE_EXCEPCION_ADMIN") {
      setExcepcionDrop({ persona, ministerio, rol: dropData.rol });
      setJustificacionDrop("");
      setErrorDropSheet(null);
      return;
    }

    try {
      await ejecutarAsignacion({
        persona,
        ministerio,
        rol: dropData.rol,
        esExcepcionAutorizada: false
      });
    } catch (err) {
      setAvisoRN03(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la asignación en el tablero."
      );
    }
  }

  async function manejarConfirmarExcepcionDrop(e: FormEvent) {
    e.preventDefault();
    if (!excepcionDrop) return;

    if (justificacionDrop.trim().length < 5) {
      setErrorDropSheet(
        "Escribí una justificación clara de al menos 5 caracteres para registrar esta excepción."
      );
      return;
    }

    setGuardandoDrop(true);
    setErrorDropSheet(null);
    try {
      await ejecutarAsignacion({
        persona: excepcionDrop.persona,
        ministerio: excepcionDrop.ministerio,
        rol: excepcionDrop.rol,
        esExcepcionAutorizada: true,
        justificacionExcepcion: justificacionDrop.trim()
      });
      setExcepcionDrop(null);
      setJustificacionDrop("");
    } catch (err) {
      setErrorDropSheet(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la excepción."
      );
    } finally {
      setGuardandoDrop(false);
    }
  }

  async function manejarDeshacerAsignacion() {
    if (!undoAsignacion) return;
    const actual = undoAsignacion;
    setUndoAsignacion(null);
    try {
      await samiWebApi.desasignarDeMinisterio(
        actual.ministerioId,
        actual.personaId
      );
      setMinisterios((prev) =>
        prev.map((m) =>
          m.id === actual.ministerioId
            ? {
                ...m,
                integrantesActivos: m.integrantesActivos.filter(
                  (a) => a.personaId !== actual.personaId
                )
              }
            : m
        )
      );
      void cargarDatos(true);
      setConfirmacion(
        `Asignación deshecha: ${actual.personaNombre} fue dado de baja de "${actual.ministerioNombre}".`
      );
    } catch (err) {
      setAvisoRN03(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos deshacer la asignación."
      );
    }
  }

  async function manejarQuitarIntegrante(
    ministerio: MinisterioWebItemDto,
    personaId: string,
    personaNombre: string
  ) {
    const key = `${ministerio.id}:${personaId}`;
    setQuitandoKey(key);
    setAvisoRN03(null);
    try {
      await samiWebApi.desasignarDeMinisterio(ministerio.id, personaId);
      setMinisterios((prev) =>
        prev.map((m) =>
          m.id === ministerio.id
            ? {
                ...m,
                integrantesActivos: m.integrantesActivos.filter(
                  (a) => a.personaId !== personaId
                )
              }
            : m
        )
      );
      setConfirmacion(
        `${personaNombre} fue retirado del equipo "${ministerio.nombre}".`
      );
      void cargarDatos(true);
    } catch (err) {
      setAvisoRN03(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante en este momento."
      );
    } finally {
      setQuitandoKey(null);
    }
  }

  // Modal Crear Ministerio
  async function manejarCrearMinisterio(e: FormEvent) {
    e.preventDefault();
    setErrorCrear(null);

    const validacion = CrearMinisterioSchema.safeParse({
      nombre: nuevoNombre,
      descripcion: nuevaDescripcion,
      esSensible: true,
      soloSiervos: nuevoSoloSiervos,
      requiereSeguimiento: nuevoRequiereSeguimiento
    });

    if (!validacion.success) {
      setErrorCrear(
        validacion.error.issues[0]?.message ??
          "Por favor, revisá los datos del ministerio."
      );
      return;
    }

    setGuardandoCrear(true);
    try {
      const creado = await samiWebApi.crearMinisterio(validacion.data);
      setMostrarCrear(false);
      setNuevoNombre("");
      setNuevaDescripcion("");
      setNuevoRequiereSeguimiento(true);
      setNuevoSoloSiervos(false);
      setConfirmacion(
        `¡Ministerio creado! "${creado.nombre}" ya está listo en el tablero.`
      );
      await cargarDatos(true);
    } catch (err) {
      setErrorCrear(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear el ministerio."
      );
    } finally {
      setGuardandoCrear(false);
    }
  }

  // Modal Asignar Integrante (1 clic accesible)
  const ministerioSeleccionado = useMemo(
    () => ministerios.find((m) => m.id === asigMinisterioId) ?? null,
    [ministerios, asigMinisterioId]
  );
  const personaSeleccionada = useMemo(
    () => personas.find((p) => p.id === asigPersonaId) ?? null,
    [personas, asigPersonaId]
  );

  const evaluacionModal = useMemo(() => {
    if (!personaSeleccionada || !ministerioSeleccionado) {
      return { tipo: "PERMITIDO" as const, mensaje: null };
    }
    return evaluarElegibilidadRN03(
      personaSeleccionada,
      ministerioSeleccionado,
      asigRol,
      esAdmin
    );
  }, [personaSeleccionada, ministerioSeleccionado, asigRol, esAdmin]);

  async function manejarAsignarManual(e: FormEvent) {
    e.preventDefault();
    setErrorAsignar(null);

    if (!ministerioSeleccionado || !personaSeleccionada) {
      setErrorAsignar("Por favor, seleccioná un ministerio y una persona.");
      return;
    }

    if (
      evaluacionModal.tipo === "REQUIERE_EXCEPCION_ADMIN" &&
      (!asigExcepcion || asigJustificacion.trim().length < 5)
    ) {
      setErrorAsignar(
        "Marcá la casilla de excepción autorizada y escribí la justificación (al menos 5 caracteres)."
      );
      return;
    }

    setGuardandoAsignar(true);
    try {
      await ejecutarAsignacion({
        persona: personaSeleccionada,
        ministerio: ministerioSeleccionado,
        rol: asigRol,
        esExcepcionAutorizada:
          evaluacionModal.tipo === "REQUIERE_EXCEPCION_ADMIN" && asigExcepcion,
        justificacionExcepcion:
          evaluacionModal.tipo === "REQUIERE_EXCEPCION_ADMIN" && asigExcepcion
            ? asigJustificacion.trim()
            : null
      });
      setMostrarAsignar(false);
      setAsigPersonaId("");
      setAsigExcepcion(false);
      setAsigJustificacion("");
    } catch (err) {
      setErrorAsignar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos completar la asignación."
      );
    } finally {
      setGuardandoAsignar(false);
    }
  }

  const ministeriosFiltradosPortales = useMemo(() => {
    const q = busquedaMinisterio.trim().toLowerCase();
    return ministerios.filter((m) => {
      if (!q) return true;
      return (
        m.nombre.toLowerCase().includes(q) ||
        m.descripcion.toLowerCase().includes(q)
      );
    });
  }, [ministerios, busquedaMinisterio]);

  async function manejarToggleEncargado(
    ministerio: MinisterioWebItemDto,
    personaId: string,
    esEncargado: boolean
  ) {
    setErrorGeneral(null);
    try {
      const res = await samiWebApi.actualizarEncargadoMinisterio(
        ministerio.id,
        personaId,
        esEncargado
      );
      setMinisterios((prev) =>
        prev.map((m) =>
          m.id === ministerio.id
            ? {
                ...m,
                integrantesActivos: m.integrantesActivos.map((i) =>
                  i.personaId === personaId
                    ? {
                        ...i,
                        rolEnMinisterio: res.rolEnMinisterio,
                        esEncargado: res.esEncargado
                      }
                    : i
                )
              }
            : m
        )
      );
      setConfirmacion(res.mensaje);
    } catch (err) {
      setErrorGeneral(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la responsabilidad de Encargado."
      );
    }
  }

  function alternarMinisterioEnOrganizador(id: string) {
    setVerTodosCarrusel(false);
    setIdsOrganizador((prev) => {
      const base =
        prev.length > 0 ? prev : ministerios.slice(0, 2).map((m) => m.id);
      if (base.includes(id)) {
        const restantes = base.filter((x) => x !== id);
        return restantes.length > 0 ? restantes : base;
      }
      return [...base, id];
    });
  }

  function abrirEnOrganizador(ministerioId: string) {
    setVerTodosCarrusel(false);
    setIdsOrganizador([ministerioId]);
    setModoVista("organizar");
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <h1 className="hidden text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:block">
          Ministerios y Equipos
        </h1>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          {esAdmin ? (
            <button
              type="button"
              onClick={() => {
                setErrorCrear(null);
                setMostrarCrear(true);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[13.5px] font-semibold text-[var(--text)] transition hover:bg-[#EAE6DE] sm:min-h-[40px] sm:border-transparent sm:px-3.5 sm:text-sm"
            >
              <span className="truncate">+ Nuevo Ministerio</span>
            </button>
          ) : null}

          {puedeGestionarAlguno ? (
            <button
              type="button"
              onClick={() => {
                setErrorAsignar(null);
                setMostrarAsignar(true);
              }}
              className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-[13.5px] font-semibold text-white transition hover:bg-[#004657] sm:min-h-[40px] sm:px-3.5 sm:text-sm ${
                !esAdmin ? "col-span-2" : ""
              }`}
            >
              <span className="truncate">+ Asignar Integrante</span>
            </button>
          ) : null}
        </div>
      </header>

      {/* Selector de Vista: en móvil ocultamos el organizador de arrastre para priorizar tarjetas ágiles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="hidden rounded-2xl border border-[#E6E3DC] bg-white p-1 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] lg:inline-flex">
          <button
            type="button"
            onClick={() => setModoVista("portales")}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              modoVista === "portales"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            <span>Portales ({ministerios.length})</span>
          </button>

          {puedeGestionarAlguno ? (
            <button
              type="button"
              onClick={() => setModoVista("organizar")}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
                modoVista === "organizar"
                  ? "bg-[#005A70] text-white"
                  : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
              }`}
            >
              <Columns3 className="h-4 w-4" aria-hidden="true" />
              <span>Organizar Equipos</span>
            </button>
          ) : null}
        </div>

        {modoVista === "portales" ? (
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                aria-hidden="true"
                strokeWidth={1.75}
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              />
              <input
                type="text"
                value={busquedaMinisterio}
                onChange={(e) => setBusquedaMinisterio(e.target.value)}
                placeholder="Buscar ministerio..."
                aria-label="Buscar ministerio por nombre"
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-8 text-[15px] text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[#005A70] focus:outline-none sm:h-[42px] sm:text-sm"
              />
              {busquedaMinisterio ? (
                <button
                  type="button"
                  onClick={() => setBusquedaMinisterio("")}
                  aria-label="Limpiar búsqueda de ministerio"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78746C] hover:text-[#1C1B18]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="rounded-xl bg-[#E6F2F4] px-4 py-3 text-sm font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
        >
          {confirmacion}
        </div>
      ) : null}

      {avisoRN03 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#FEF3E6] px-4 py-3 text-sm font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200"
        >
          <p>{avisoRN03}</p>
          <button
            type="button"
            onClick={() => setAvisoRN03(null)}
            className="inline-flex h-8 items-center rounded-lg bg-white/80 px-3 text-xs font-semibold text-[#B45309]"
          >
            Entendido
          </button>
        </div>
      ) : null}

      {omitidosMasivo.length > 0 ? (
        <div
          role="note"
          className="rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] px-4 py-3 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
        >
          <p className="font-semibold">
            Personas omitidas en la asignación masiva (
            {omitidosMasivo.length}):
          </p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {omitidosMasivo.map((o) => (
              <li key={o.personaId}>
                <strong>{o.nombreCompleto}:</strong> {o.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {errorGeneral ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {errorGeneral}
        </div>
      ) : null}

      {cargando ? (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Cargando ministerios"
        >
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : modoVista === "portales" ? (
        ministeriosFiltradosPortales.length === 0 ? (
          <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              No encontramos ministerios con ese filtro
            </p>
            <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              Probá limpiar la búsqueda o crear un nuevo ministerio.
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ministeriosFiltradosPortales.map((min) => (
              <MinisterioResumenCard
                key={min.id}
                ministerio={min}
                mapaPersonas={mapaPersonas}
                seleccionado={ministerioSeleccionadoId === min.id}
                onSeleccionarClick={(minId) =>
                  setMinisterioSeleccionadoId((prev) =>
                    prev === minId ? null : minId
                  )
                }
              />
            ))}
          </section>
        )
      ) : (
        <div className="space-y-4">
          {/* Selector de ministerios en foco dentro del Organizador Drag & Drop */}
          {ministerios.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E6E3DC] bg-white px-4 py-3 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                En tablero:
              </span>
              {ministerios.map((m) => {
                const activo =
                  verTodosCarrusel ||
                  ministeriosEnOrganizador.some((sel) => sel.id === m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => alternarMinisterioEnOrganizador(m.id)}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                      activo && !verTodosCarrusel
                        ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                        : "border-[#E6E3DC] bg-[#F7F5F0] text-[#6E6B63] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: m.colorAcento || "#005A70" }}
                    />
                    <span>{m.nombre}</span>
                  </button>
                );
              })}

              {ministerios.length > 2 ? (
                <button
                  type="button"
                  onClick={() => setVerTodosCarrusel((v) => !v)}
                  className={`ml-auto inline-flex min-h-[34px] items-center rounded-xl px-3 text-xs font-semibold transition ${
                    verTodosCarrusel
                      ? "bg-[#005A70] text-white"
                      : "bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  }`}
                >
                  {verTodosCarrusel
                    ? "Volver a vista enfocada"
                    : `Ver todos en carrusel (${ministerios.length})`}
                </button>
              ) : null}
            </div>
          ) : null}

          <DndContext
            sensors={sensors}
            onDragStart={manejarDragStart}
            onDragEnd={(e) => void manejarDragEnd(e)}
          >
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
              {/* Columna izquierda: Personas Disponibles estilo SAAC */}
              <aside className="xl:col-span-4">
                <div className="sticky top-20 rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                        DISPONIBLES ({personasDisponibles.length})
                      </h2>
                      <p className="text-[13px] text-[#6E6B63] dark:text-[#9E9B93]">
                        Arrastrá hacia un equipo o tocá Asignar
                      </p>
                    </div>
                  </div>

                  {/* Buscador debounced 300ms + botón Filtros avanzados */}
                  <div className="mb-3 flex items-center gap-2">
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar persona..."
                      aria-label="Buscar persona disponible"
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-[14.5px] text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                    />
                    <FiltrosAvanzadosButton
                      filtros={filtrosDisp}
                      compacto
                      onClick={() => setModalFiltrosDispAbierto(true)}
                    />
                  </div>

                  {busqueda || contarFiltrosAvanzadosActivos(filtrosDisp) > 0 ? (
                    <div className="mb-3 flex items-center justify-between text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      <span>Filtros aplicados</span>
                      <button
                        type="button"
                        onClick={() => {
                          setBusqueda("");
                          setFiltrosDisp(FILTROS_PERSONA_VACIOS);
                        }}
                        className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                      >
                        Limpiar todo
                      </button>
                    </div>
                  ) : null}

                  {/* Lista scrolleable de tarjetas arrastrables (sin scroll horizontal) */}
                  <div className="max-h-[60vh] space-y-2.5 overflow-x-hidden overflow-y-auto pr-1">
                    {personasDisponibles.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#E7E5E0] p-5 text-center text-sm text-[#57534E] dark:border-[#2E3331] dark:text-stone-400">
                        No hay personas con ese filtro.
                      </p>
                    ) : (
                      personasDisponibles.map((persona) => (
                        <DraggablePersonaCard
                          key={persona.id}
                          persona={persona}
                          onAsignarClick={(p) => {
                            setAsigPersonaId(p.id);
                            setAsigExcepcion(false);
                            setAsigJustificacion("");
                            setErrorAsignar(null);
                            setMostrarAsignar(true);
                          }}
                        />
                      ))
                    )}
                  </div>
                </div>
              </aside>

              {/* Columnas de Ministerios en Foco o Carrusel Horizontal */}
              <section className="xl:col-span-8">
                {verTodosCarrusel ? (
                  <div className="flex gap-4 overflow-x-auto pb-3">
                    {ministeriosEnOrganizador.map((min) => (
                      <div key={min.id} className="w-[340px] shrink-0">
                        <MinisterioBoardCard
                          ministerio={min}
                          mapaPersonas={mapaPersonas}
                          quitandoKey={quitandoKey}
                          onQuitar={(m, pId, pNom) =>
                            void manejarQuitarIntegrante(m, pId, pNom)
                          }
                          onToggleEncargado={(m, pId, flag) =>
                            void manejarToggleEncargado(m, pId, flag)
                          }
                          onSumarClick={(minId) => {
                            setOmitidosMasivo([]);
                            setMinisterioMasivoId(minId);
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`grid grid-cols-1 gap-5 ${
                      ministeriosEnOrganizador.length === 1
                        ? "lg:grid-cols-1"
                        : "lg:grid-cols-2"
                    }`}
                  >
                    {ministeriosEnOrganizador.map((min) => (
                      <MinisterioBoardCard
                        key={min.id}
                        ministerio={min}
                        mapaPersonas={mapaPersonas}
                        quitandoKey={quitandoKey}
                        onQuitar={(m, pId, pNom) =>
                          void manejarQuitarIntegrante(m, pId, pNom)
                        }
                        onToggleEncargado={(m, pId, flag) =>
                          void manejarToggleEncargado(m, pId, flag)
                        }
                        onSumarClick={(minId) => {
                          setOmitidosMasivo([]);
                          setMinisterioMasivoId(minId);
                        }}
                      />
                    ))}
                  </div>
                )}
              </section>
            </div>

            <DragOverlay>
              {personaArrastrada ? (
                <div className="w-72 rounded-xl border-2 border-[#005A70] bg-white p-3.5 shadow-2xl dark:border-[#67C6D4] dark:bg-[#1C1E1D]">
                  <p className="text-base font-bold text-[#1C1B18] dark:text-[#F3F2EE]">
                    ⋮⋮ {personaArrastrada.nombreCompleto}
                  </p>
                  <div className="mt-1">
                    <EstadoBadge estado={personaArrastrada.estado} />
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </div>
      )}

      {/* BottomSheet de Excepción Autorizada al soltar (Drop) */}
      <BottomSheet
        open={Boolean(excepcionDrop)}
        title="Autorizar Excepción"
        subtitle={
          excepcionDrop
            ? `${excepcionDrop.persona.nombreCompleto} → ${excepcionDrop.ministerio.nombre} (Servidor de Equipo)`
            : undefined
        }
        onClose={() => setExcepcionDrop(null)}
      >
        <form
          onSubmit={(e) => void manejarConfirmarExcepcionDrop(e)}
          className="space-y-4"
        >
          <div className="rounded-xl border border-brand-amber bg-amber-50 p-4 text-base text-amber-950 dark:bg-amber-950/40 dark:text-amber-200">
            Esta persona aún no es Miembro Bautizado. Como Pastor/Administrador
            podés aprobar su incorporación en este Área de Apoyo registrando la
            justificación obligatoria.
          </div>

          {errorDropSheet ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorDropSheet}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="drop-justificacion"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Justificación de la excepción *
            </label>
            <textarea
              id="drop-justificacion"
              rows={3}
              required
              value={justificacionDrop}
              onChange={(e) => setJustificacionDrop(e.target.value)}
              placeholder="Ej. Apoya en recepción mientras completa el curso de membresía."
              className="w-full rounded-xl border-[1.5px] border-stone-400 bg-white p-3.5 text-base text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setExcepcionDrop(null)}
              className="min-h-[48px] rounded-xl border border-[#E7E5E0] px-5 text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoDrop}
              className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              {guardandoDrop ? "Asignando..." : "Aprobar Excepción y Asignar"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet Crear Ministerio (ADMIN_PASTOR) */}
      <BottomSheet
        open={mostrarCrear && esAdmin}
        title="Nuevo Ministerio"
        subtitle="Todos los ministerios requieren bautismo para sus Siervos."
        onClose={() => setMostrarCrear(false)}
      >
        {errorCrear ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            {errorCrear}
          </div>
        ) : null}

        <form
          onSubmit={(e) => void manejarCrearMinisterio(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="min-nombre"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Nombre del ministerio *
            </label>
            <input
              id="min-nombre"
              type="text"
              value={nuevoNombre}
              onChange={(e) => setNuevoNombre(e.target.value)}
              placeholder="Ej. Alabanza y Adoración"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <div>
            <label
              htmlFor="min-desc"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Descripción breve
            </label>
            <textarea
              id="min-desc"
              rows={3}
              value={nuevaDescripcion}
              onChange={(e) => setNuevaDescripcion(e.target.value)}
              placeholder="Propósito y tareas principales del equipo."
              className="w-full rounded-xl border-[1.5px] border-stone-400 bg-white p-3.5 text-base text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <label className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
            <input
              type="checkbox"
              checked={nuevoRequiereSeguimiento}
              onChange={(e) => setNuevoRequiereSeguimiento(e.target.checked)}
              className="mt-1 h-5 w-5 accent-brand-petrol"
            />
            <span className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Habilitar <strong>seguimiento pastoral de participantes</strong>{" "}
              (desmarcalo para equipos como Música o Multimedia).
            </span>
          </label>

          <label className="flex min-h-[56px] cursor-pointer items-start gap-3 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]">
            <input
              type="checkbox"
              checked={nuevoSoloSiervos}
              onChange={(e) => setNuevoSoloSiervos(e.target.checked)}
              className="mt-1 h-5 w-5 accent-brand-petrol"
            />
            <span className="text-base text-[#18181B] dark:text-[#F4F4F5]">
              <strong className="block font-semibold">
                Ministerio de servicio exclusivo (solo siervos)
              </strong>
              <span className="text-sm text-[#57534E] dark:text-stone-300">
                Para áreas técnicas o de apoyo como Música, Sonido o Recepción.
              </span>
            </span>
          </label>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setMostrarCrear(false)}
              className="min-h-[48px] rounded-xl border border-[#E7E5E0] px-5 text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoCrear}
              className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              {guardandoCrear ? "Creando..." : "Crear Ministerio"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet Asignar Integrante (Respaldo 1 clic accesible) */}
      <BottomSheet
        open={mostrarAsignar}
        title="Asignar Integrante a Ministerio"
        subtitle="Alternativa guiada en 1 clic sin necesidad de arrastrar."
        onClose={() => setMostrarAsignar(false)}
      >
        {errorAsignar ? (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            {errorAsignar}
          </div>
        ) : null}

        <form
          onSubmit={(e) => void manejarAsignarManual(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="asig-ministerio"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Ministerio *
            </label>
            <select
              id="asig-ministerio"
              value={asigMinisterioId}
              onChange={(e) => {
                setAsigMinisterioId(e.target.value);
                setAsigExcepcion(false);
              }}
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            >
              {ministerios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="asig-persona"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Persona *
            </label>
            <select
              id="asig-persona"
              value={asigPersonaId}
              onChange={(e) => {
                setAsigPersonaId(e.target.value);
                setAsigExcepcion(false);
              }}
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            >
              <option value="">-- Seleccioná una persona --</option>
              {personas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombreCompleto} · {p.estado.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            <p className="text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Rol en el ministerio *
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (asigRol === "ASISTENTE_MINISTERIO") {
                    setAsigRol("SERVIDOR_COLABORADOR");
                  }
                }}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold ${
                  asigRol !== "ASISTENTE_MINISTERIO"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                Siervo (Bautizado)
              </button>
              <button
                type="button"
                onClick={() => setAsigRol("ASISTENTE_MINISTERIO")}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold ${
                  asigRol === "ASISTENTE_MINISTERIO"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                Asistente
              </button>
            </div>

            {asigRol !== "ASISTENTE_MINISTERIO" ? (
              <label className="flex min-h-[44px] cursor-pointer items-start gap-2.5 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/60 px-3.5 py-2.5 dark:border-[#1E4B55] dark:bg-[#005A70]/20">
                <input
                  type="checkbox"
                  checked={asigRol === "TITULAR_LIDER"}
                  onChange={(e) =>
                    setAsigRol(
                      e.target.checked ? "TITULAR_LIDER" : "SERVIDOR_COLABORADOR"
                    )
                  }
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#005A70]"
                />
                <span className="text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                  <strong>Designar como Encargado</strong>{" "}
                  <span className="text-[#57534E] dark:text-[#C8C4BC]">
                    (rinde cuenta ante los ancianos por el ministerio)
                  </span>
                </span>
              </label>
            ) : null}
          </div>

          {evaluacionModal.mensaje ? (
            <div
              role="alert"
              className={`rounded-xl border p-4 text-base font-semibold ${
                evaluacionModal.tipo === "BLOQUEADO"
                  ? "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                  : "border-brand-amber bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-200"
              }`}
            >
              {evaluacionModal.mensaje}
            </div>
          ) : null}

          {evaluacionModal.tipo === "REQUIERE_EXCEPCION_ADMIN" && esAdmin ? (
            <div className="space-y-3 rounded-xl border border-brand-amber bg-amber-50/70 p-4 dark:bg-amber-950/30">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={asigExcepcion}
                  onChange={(e) => setAsigExcepcion(e.target.checked)}
                  className="mt-1 h-5 w-5 accent-brand-petrol"
                />
                <span className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  Autorizar excepción administrativa
                </span>
              </label>

              {asigExcepcion ? (
                <textarea
                  rows={2}
                  value={asigJustificacion}
                  onChange={(e) => setAsigJustificacion(e.target.value)}
                  placeholder="Escribí la justificación obligatoria..."
                  className="w-full rounded-xl border-[1.5px] border-stone-400 bg-white p-3 text-base text-[#18181B] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
                />
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setMostrarAsignar(false)}
              className="min-h-[48px] rounded-xl border border-[#E7E5E0] px-5 text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                guardandoAsignar || evaluacionModal.tipo === "BLOQUEADO"
              }
              className="min-h-[48px] rounded-xl bg-brand-petrol px-6 text-base font-bold text-white hover:bg-brand-petrol-dark disabled:opacity-50"
            >
              {guardandoAsignar ? "Asignando..." : "Confirmar Asignación"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Multi-selección con Filtros por Edad, Sexo y Estado */}
      {(() => {
        const minMasivo = ministerios.find((m) => m.id === ministerioMasivoId);
        if (!minMasivo) return null;
        return (
          <AsignacionMasivaModal
            abierto={Boolean(ministerioMasivoId)}
            ministerioId={minMasivo.id}
            ministerioNombre={minMasivo.nombre}
            esSensible={minMasivo.esSensible}
            soloSiervos={Boolean(minMasivo.soloSiervos)}
            esAdmin={esAdmin}
            personas={personas}
            idsYaActivos={
              new Set(minMasivo.integrantesActivos.map((i) => i.personaId))
            }
            onCerrar={() => setMinisterioMasivoId(null)}
            onCompletado={(res) => {
              setMinisterioMasivoId(null);
              setConfirmacion(res.mensaje);
              setOmitidosMasivo(res.omitidos);
              void cargarDatos(true);
            }}
          />
        );
      })()}

      <FiltrosAvanzadosModal
        abierto={modalFiltrosDispAbierto}
        filtros={filtrosDisp}
        ministerios={ministerios}
        incluirInactivo={false}
        onChange={setFiltrosDisp}
        onLimpiar={() => setFiltrosDisp(FILTROS_PERSONA_VACIOS)}
        onCerrar={() => setModalFiltrosDispAbierto(false)}
      />

      {/* Barra de acciones única para el ministerio seleccionado en Portales */}
      {(() => {
        if (modoVista !== "portales" || !ministerioSeleccionadoId) return null;
        const seleccionado = ministerios.find(
          (m) => m.id === ministerioSeleccionadoId
        );
        if (!seleccionado) return null;
        const esSoloLectura = seleccionado.nivelAccesoUsuario === "SOLO_LECTURA";
        return (
          <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 items-center justify-between gap-2 rounded-2xl border border-[#E6E3DC] bg-white/90 px-3.5 py-2.5 shadow-xl backdrop-blur-md dark:border-[#2B2E2C] dark:bg-[#1C1E1D]/90 md:bottom-6 md:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 rounded-full"
                style={{
                  backgroundColor: seleccionado.colorAcento || "#005A70"
                }}
              />
              <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {seleccionado.nombre}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href={`/ministerios/${seleccionado.id}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657]"
              >
                <span>Abrir portal</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>

              {!esSoloLectura ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setOmitidosMasivo([]);
                      setMinisterioMasivoId(seleccionado.id);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <UserPlus
                      className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]"
                      aria-hidden="true"
                    />
                    <span>+ Sumar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => abrirEnOrganizador(seleccionado.id)}
                    className="hidden min-h-[40px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#57534E] transition hover:bg-[#F7F5F0] hover:text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC] lg:inline-flex"
                  >
                    <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Organizar</span>
                  </button>
                </>
              ) : null}

              <button
                type="button"
                aria-label="Limpiar selección"
                onClick={() => setMinisterioSeleccionadoId(null)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#78746C] transition hover:bg-[#F5F3EE] hover:text-[#1C1B18] dark:text-[#9E9B93] dark:hover:bg-[#242725]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* UndoSnackbar (5 segundos) con baja lógica al deshacer */}
      <UndoSnackbar
        open={Boolean(undoAsignacion)}
        message={
          undoAsignacion
            ? `${undoAsignacion.personaNombre} sumado a "${undoAsignacion.ministerioNombre}".`
            : ""
        }
        durationMs={5000}
        onUndo={() => void manejarDeshacerAsignacion()}
        onDismiss={() => setUndoAsignacion(null)}
      />
    </div>
  );
}
