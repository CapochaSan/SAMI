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
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CrearMinisterioSchema,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolEnMinisterioDto,
  RolSistema
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "../personas/estado-badge";
import { DraggablePersonaCard } from "./DraggablePersonaCard";
import { MinisterioBoardCard } from "./MinisterioBoardCard";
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

  // Filtros de la columna "Personas Disponibles" (debounce 300ms)
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [filtroEstado, setFiltroEstado] = useState<EstadoPersonaDto | "">("");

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
  const [asigRol, setAsigRol] = useState<RolEnMinisterioDto>("SERVIDOR_EQUIPO");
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

    return personas.filter((p) => {
      if (filtroEstado && p.estado !== filtroEstado) return false;
      if (!q) return true;
      const coincideTexto = norm(p.nombreCompleto).includes(q);
      const coincideTel =
        qDigitos.length >= 3 && p.telefono.replace(/\D/g, "").includes(qDigitos);
      return coincideTexto || coincideTel;
    });
  }, [personas, busquedaDebounced, filtroEstado]);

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

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
            Tablero de Equipos · RN-03
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
            Ministerios y Equipos de Servicio
          </h1>
          <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
            Arrastrá personas desde Disponibles hacia Titular o Servidores, o
            usá los botones de 1 clic en cualquier dispositivo.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setErrorAsignar(null);
              setMostrarAsignar(true);
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
          >
            <span aria-hidden="true">✚</span>
            <span>Asignar Integrante</span>
          </button>

          {esAdmin ? (
            <button
              type="button"
              onClick={() => {
                setErrorCrear(null);
                setMostrarCrear(true);
              }}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-white px-5 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5 dark:border-brand-teal dark:bg-[#1E2120] dark:text-brand-teal"
            >
              <span aria-hidden="true">✦</span>
              <span>Crear Ministerio</span>
            </button>
          ) : null}
        </div>
      </header>

      {confirmacion ? (
        <div
          role="status"
          className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-4 text-base font-bold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          ✓ {confirmacion}
        </div>
      ) : null}

      {avisoRN03 ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-brand-amber bg-amber-50 p-4 text-base font-semibold text-amber-950 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <p>⚠ {avisoRN03}</p>
          <button
            type="button"
            onClick={() => setAvisoRN03(null)}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-amber-400 px-3 text-sm font-bold"
          >
            Entendido
          </button>
        </div>
      ) : null}

      {errorGeneral ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {errorGeneral}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-lg font-semibold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300">
          Cargando tablero de ministerios...
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={manejarDragStart}
          onDragEnd={(e) => void manejarDragEnd(e)}
        >
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Columna izquierda: Personas Disponibles */}
            <aside className="xl:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-[#E7E5E0] bg-white p-5 dark:border-[#2E3331] dark:bg-[#1E2120]">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
                      Personas Disponibles
                    </h2>
                    <p className="text-sm text-[#57534E] dark:text-stone-300">
                      Arrastrá o tocá &ldquo;Asignar a...&rdquo;
                    </p>
                  </div>
                  <span className="rounded-full bg-brand-petrol/10 px-3 py-1 text-sm font-bold text-brand-petrol dark:bg-brand-teal/20 dark:text-brand-teal">
                    {personasDisponibles.length}
                  </span>
                </div>

                {/* Buscador debounced 300ms + botón Limpiar */}
                <div className="mb-3 flex gap-2">
                  <input
                    type="text"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar por nombre o teléfono..."
                    aria-label="Buscar persona disponible"
                    className="min-h-[48px] flex-1 rounded-xl border-[1.5px] border-stone-300 bg-[#F9F7F3] px-3.5 text-base text-[#18181B] focus:border-brand-petrol focus:bg-white focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
                  />
                  {busqueda.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setBusqueda("")}
                      className="inline-flex min-h-[48px] items-center gap-1 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] px-3 text-sm font-bold text-[#18181B] dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
                    >
                      <span aria-hidden="true">✕</span>
                      <span>Limpiar</span>
                    </button>
                  ) : null}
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
                        className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-bold transition ${
                          activo
                            ? "border-brand-petrol bg-brand-petrol text-white"
                            : "border-[#E7E5E0] bg-[#F9F7F3] text-[#57534E] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-300"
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

            {/* Columnas de Ministerios Activos */}
            <section className="xl:col-span-8">
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {ministerios.map((min) => (
                  <MinisterioBoardCard
                    key={min.id}
                    ministerio={min}
                    mapaPersonas={mapaPersonas}
                    quitandoKey={quitandoKey}
                    onQuitar={(m, pId, pNom) =>
                      void manejarQuitarIntegrante(m, pId, pNom)
                    }
                    onSumarClick={(minId) => {
                      setAsigMinisterioId(minId);
                      setErrorAsignar(null);
                      setMostrarAsignar(true);
                    }}
                  />
                ))}
              </div>
            </section>
          </div>

          <DragOverlay>
            {personaArrastrada ? (
              <div className="w-72 rounded-xl border-2 border-brand-petrol bg-white p-3.5 shadow-2xl dark:border-brand-teal dark:bg-[#1E2120]">
                <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  ⋮⋮ {personaArrastrada.nombreCompleto}
                </p>
                <div className="mt-1">
                  <EstadoBadge estado={personaArrastrada.estado} />
                </div>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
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
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAsigRol("SERVIDOR_EQUIPO")}
                className={`min-h-[48px] rounded-xl border-[1.5px] px-4 text-base font-bold ${
                  asigRol === "SERVIDOR_EQUIPO"
                    ? "border-brand-petrol bg-brand-petrol text-white"
                    : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
                }`}
              >
                Servidor de Equipo
              </button>
              <button
                type="button"
                onClick={() => setAsigRol("TITULAR_LIDER")}
                className={`min-h-[48px] rounded-xl border-[1.5px] px-4 text-base font-bold ${
                  asigRol === "TITULAR_LIDER"
                    ? "border-brand-petrol bg-brand-petrol text-white"
                    : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
                }`}
              >
                Titular / Líder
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
