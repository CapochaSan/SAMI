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
import { Columns3, LayoutGrid, Search, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AsignacionMasivaMinisterioOutput,
  CrearMinisterioSchema,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  RolSistema,
  SexoDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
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

const FILTROS_ESTADO: Array<{ value: EstadoPersonaDto | ""; label: string }> = [
  { value: "", label: "Todos" },
  { value: "MIEMBRO_BAUTIZADO", label: ETIQUETA_ESTADO_PERSONA.MIEMBRO_BAUTIZADO },
  { value: "LIDER_ACTIVO", label: ETIQUETA_ESTADO_PERSONA.LIDER_ACTIVO },
  { value: "EN_DISCIPULADO", label: ETIQUETA_ESTADO_PERSONA.EN_DISCIPULADO },
  {
    value: "ASISTENTE_RECURRENTE",
    label: ETIQUETA_ESTADO_PERSONA.ASISTENTE_RECURRENTE
  },
  { value: "VISITANTE_NUEVO", label: ETIQUETA_ESTADO_PERSONA.VISITANTE_NUEVO }
];

export function MinisteriosView() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 }
    })
  );

  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [avisoRN03, setAvisoRN03] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  // Modo dual de vista: Portales (grilla compacta escalable) vs Organizar (Drag & Drop enfocado)
  const [modoVista, setModoVista] = useState<"portales" | "organizar">(
    "portales"
  );
  const [busquedaMinisterio, setBusquedaMinisterio] = useState("");
  const [filtroTipoMinisterio, setFiltroTipoMinisterio] = useState<
    "TODOS" | "SENSIBLE" | "APOYO"
  >("TODOS");
  const [idsOrganizador, setIdsOrganizador] = useState<string[]>([]);
  const [verTodosCarrusel, setVerTodosCarrusel] = useState(false);

  // Filtros de la columna "Personas Disponibles" (debounce 300ms)
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [filtroEstado, setFiltroEstado] = useState<EstadoPersonaDto | "">("");
  const [filtroSexo, setFiltroSexo] = useState<SexoDto | "">("");
  const [filtroEdadMin, setFiltroEdadMin] = useState("");
  const [filtroEdadMax, setFiltroEdadMax] = useState("");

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
  const [nuevoEsSensible, setNuevoEsSensible] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [guardandoCrear, setGuardandoCrear] = useState(false);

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

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    setErrorGeneral(null);
    try {
      const [resMin, resPer] = await Promise.all([
        samiWebApi.listarMinisterios(),
        samiWebApi.listarPersonas()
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
      setCargando(false);
    }
  }, [asigMinisterioId]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const mapaPersonas = useMemo(
    () => new Map(personas.map((p) => [p.id, p])),
    [personas]
  );

  // Lista filtrada de Personas Disponibles (con normalización sin tildes en memoria)
  const personasDisponibles = useMemo(() => {
    const norm = (s: string) =>
      s
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
    const q = norm(busquedaDebounced.trim());
    const qDigitos = busquedaDebounced.replace(/\D/g, "");
    const minVal = filtroEdadMin.trim() !== "" ? Number(filtroEdadMin) : null;
    const maxVal = filtroEdadMax.trim() !== "" ? Number(filtroEdadMax) : null;

    return personas.filter((p) => {
      if (filtroEstado && p.estado !== filtroEstado) return false;
      if (filtroSexo && p.sexo !== filtroSexo) return false;
      if (minVal !== null || maxVal !== null) {
        if (p.edad === null || p.edad === undefined) return false;
        if (minVal !== null && !Number.isNaN(minVal) && p.edad < minVal) {
          return false;
        }
        if (maxVal !== null && !Number.isNaN(maxVal) && p.edad > maxVal) {
          return false;
        }
      }
      if (!q) return true;
      const coincideTexto = norm(p.nombreCompleto).includes(q);
      const coincideTel =
        qDigitos.length >= 3 && p.telefono.replace(/\D/g, "").includes(qDigitos);
      return coincideTexto || coincideTel;
    });
  }, [
    personas,
    busquedaDebounced,
    filtroEstado,
    filtroSexo,
    filtroEdadMin,
    filtroEdadMax
  ]);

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

      await cargarDatos();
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
        "Escribí una justificación clara de al menos 5 caracteres para registrar esta excepción (RN-03)."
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
      await cargarDatos();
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
      await cargarDatos();
      setConfirmacion(
        `${personaNombre} fue retirado del equipo "${ministerio.nombre}".`
      );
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
      esSensible: nuevoEsSensible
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
      setNuevoEsSensible(false);
      setConfirmacion(
        `¡Ministerio creado! "${creado.nombre}" ya está listo en el tablero.`
      );
      await cargarDatos();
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
      if (filtroTipoMinisterio === "SENSIBLE" && !m.esSensible) return false;
      if (filtroTipoMinisterio === "APOYO" && m.esSensible) return false;
      if (!q) return true;
      return (
        m.nombre.toLowerCase().includes(q) ||
        m.descripcion.toLowerCase().includes(q)
      );
    });
  }, [ministerios, busquedaMinisterio, filtroTipoMinisterio]);

  const ministeriosEnOrganizador = useMemo(() => {
    if (verTodosCarrusel) return ministerios;
    const seleccionados = ministerios.filter((m) =>
      idsOrganizador.includes(m.id)
    );
    if (seleccionados.length > 0) return seleccionados;
    return ministerios.slice(0, 2);
  }, [ministerios, idsOrganizador, verTodosCarrusel]);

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
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Ministerios y Equipos
          </h1>
          <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
            Explorá tus portales ministeriales u organizá equipos con Drag &amp;
            Drop y asignación masiva (RN-03)
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {esAdmin ? (
            <button
              type="button"
              onClick={() => {
                setErrorCrear(null);
                setMostrarCrear(true);
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <span>+ Nuevo Ministerio</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setErrorAsignar(null);
              setMostrarAsignar(true);
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <span>+ Asignar Integrante</span>
          </button>
        </div>
      </header>

      {/* Selector de Vista estilo SAAC: Portales (compacto) vs Organizar Equipos (Drag & Drop) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-[#E6E3DC] bg-white p-1 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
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
            <span>Organizar Equipos (Drag &amp; Drop)</span>
          </button>
        </div>

        {modoVista === "portales" ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaMinisterio}
                onChange={(e) => setBusquedaMinisterio(e.target.value)}
                placeholder="Buscar ministerio..."
                aria-label="Buscar ministerio por nombre"
                className="min-h-[42px] w-56 rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-8 text-sm text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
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

            <div className="inline-flex rounded-xl border border-[#E6E3DC] bg-white p-1 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {(
                [
                  { id: "TODOS", label: "Todos" },
                  { id: "SENSIBLE", label: "Sensibles" },
                  { id: "APOYO", label: "Apoyo" }
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFiltroTipoMinisterio(f.id)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition ${
                    filtroTipoMinisterio === f.id
                      ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                      : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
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
            Personas omitidas en la asignación masiva por reglas RN-03 (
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
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Cargando ministerios...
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
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {ministeriosFiltradosPortales.map((min) => (
              <MinisterioResumenCard
                key={min.id}
                ministerio={min}
                mapaPersonas={mapaPersonas}
                onSumarClick={(minId) => {
                  setOmitidosMasivo([]);
                  setMinisterioMasivoId(minId);
                }}
                onOrganizarClick={abrirEnOrganizador}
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

                  {/* Buscador debounced 300ms + botón Limpiar */}
                  <div className="mb-3 flex gap-2">
                    <input
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar persona por nombre o teléfono..."
                      aria-label="Buscar persona disponible"
                      className="min-h-[44px] flex-1 rounded-xl border border-transparent bg-[#F2EFE9] px-3.5 text-[15px] text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                    />
                    {busqueda.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setBusqueda("")}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <span>Limpiar</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Filtros de Edad y Sexo */}
                  <div className="mb-3 grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={filtroEdadMin}
                      onChange={(e) => setFiltroEdadMin(e.target.value)}
                      placeholder="Edad min"
                      aria-label="Edad desde"
                      className="min-h-[38px] rounded-xl border border-transparent bg-[#F2EFE9] px-2.5 text-sm tabular-nums text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={filtroEdadMax}
                      onChange={(e) => setFiltroEdadMax(e.target.value)}
                      placeholder="Edad max"
                      aria-label="Edad hasta"
                      className="min-h-[38px] rounded-xl border border-transparent bg-[#F2EFE9] px-2.5 text-sm tabular-nums text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                    />
                    <select
                      aria-label="Filtrar por sexo"
                      value={filtroSexo}
                      onChange={(e) =>
                        setFiltroSexo(e.target.value as SexoDto | "")
                      }
                      className="min-h-[38px] rounded-xl border border-transparent bg-[#F2EFE9] px-2 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <option value="">Sexo: Todos</option>
                      <option value="MASCULINO">Masculino</option>
                      <option value="FEMENINO">Femenino</option>
                    </select>
                  </div>

                  {/* Filtro de estado */}
                  <div className="mb-4 flex flex-wrap gap-1.5">
                    {FILTROS_ESTADO.map((f) => {
                      const activo = filtroEstado === f.value;
                      return (
                        <button
                          key={f.value || "TODOS"}
                          type="button"
                          onClick={() => setFiltroEstado(f.value)}
                          className={`min-h-[34px] rounded-lg px-2.5 text-[12px] font-semibold transition ${
                            activo
                              ? "bg-[#005A70] text-white"
                              : "bg-[#F5F3EE] text-[#6E6B63] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#9E9B93]"
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Lista scrolleable de tarjetas arrastrables */}
                  <div className="max-h-[60vh] space-y-2.5 overflow-y-auto pr-1">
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
        title="Autorizar Excepción RN-03"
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
        subtitle="Definí el nombre y si requiere membresía obligatoria sin excepciones."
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
              checked={nuevoEsSensible}
              onChange={(e) => setNuevoEsSensible(e.target.checked)}
              className="mt-1 h-5 w-5 accent-brand-petrol"
            />
            <span className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Es un <strong>Ministerio Sensible</strong> (Niños, Finanzas,
              Consejería): exige Miembro Bautizado o Líder Activo sin
              excepciones.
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
                  {m.nombre} ({m.esSensible ? "Sensible" : "Área de Apoyo"})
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

          <div>
            <p className="mb-2 text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Rol en el equipo *
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setAsigRol("TITULAR_LIDER")}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold ${
                  asigRol === "TITULAR_LIDER"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                Titular / Líder
              </button>
              <button
                type="button"
                onClick={() => setAsigRol("SERVIDOR_COLABORADOR")}
                className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold ${
                  asigRol === "SERVIDOR_COLABORADOR"
                    ? "border-[#005A70] bg-[#005A70] text-white"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                Servidor / Colaborador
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
                  Autorizar excepción administrativa (RN-03)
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
              void cargarDatos();
            }}
          />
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
