"use client";

import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  List,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  User,
  X
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AsignacionTareaMinisterioDto,
  EstadoAsignacionTareaDto,
  IntegranteDetalleMinisterioDto,
  TipoTareaMinisterioDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  construirGrillaMes,
  DIAS_SEMANA_CORTOS,
  formatearYyyyMmDd,
  nombreMesAnio
} from "../agenda/agenda-helpers";
import { useAuth } from "../auth/AuthContext";
import {
  IconoTareaPicker,
  PALETA_TAREA,
  TareaIcono
} from "./tarea-iconos";

const ETIQUETA_ESTADO: Record<EstadoAsignacionTareaDto, string> = {
  PENDIENTE: "Pendiente",
  CONFIRMADA: "En curso",
  COMPLETADA: "Completada",
  CANCELADA: "Cancelada"
};

const ESTADOS_ORDENADOS: EstadoAsignacionTareaDto[] = [
  "PENDIENTE",
  "CONFIRMADA",
  "COMPLETADA",
  "CANCELADA"
];

function EstadoTareaPill({
  estado,
  puedeGestionar,
  actualizando,
  onCambiarEstado
}: {
  estado: EstadoAsignacionTareaDto;
  puedeGestionar: boolean;
  actualizando?: boolean;
  onCambiarEstado: (nuevo: EstadoAsignacionTareaDto) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [abierto]);

  if (!puedeGestionar) {
    return (
      <span
        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${claseEstado(estado)}`}
      >
        {ETIQUETA_ESTADO[estado]}
      </span>
    );
  }

  return (
    <div
      ref={ref}
      className="relative shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={actualizando}
        aria-haspopup="menu"
        aria-expanded={abierto}
        title="Cambiar estado en 1 clic"
        onClick={() => setAbierto((prev) => !prev)}
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition hover:ring-2 hover:ring-[#005A70]/30 disabled:opacity-60 ${claseEstado(estado)}`}
      >
        <span>{actualizando ? "..." : ETIQUETA_ESTADO[estado]}</span>
        <span aria-hidden="true" className="text-[9px] opacity-75">
          ▾
        </span>
      </button>

      {abierto ? (
        <div
          role="menu"
          aria-label="Cambiar estado de la tarea"
          className="absolute right-0 z-30 mt-1 w-36 overflow-hidden rounded-xl border border-[#E6E3DC] bg-white p-1 shadow-lg dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          {ESTADOS_ORDENADOS.map((est) => {
            const activo = est === estado;
            return (
              <button
                key={est}
                type="button"
                role="menuitem"
                onClick={() => {
                  setAbierto(false);
                  if (!activo) onCambiarEstado(est);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                  activo
                    ? "bg-[#F2EFE9] dark:bg-[#242725]"
                    : "hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                }`}
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${claseEstado(est)}`}
                >
                  {ETIQUETA_ESTADO[est]}
                </span>
                {activo ? (
                  <Check className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function claseEstado(estado: EstadoAsignacionTareaDto): string {
  switch (estado) {
    case "COMPLETADA":
      return "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]";
    case "CONFIRMADA":
      return "bg-[#ECFDF5] text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-300";
    case "CANCELADA":
      return "bg-[#FDECEC] text-[#B91C1C] dark:bg-red-950/50 dark:text-red-300";
    default:
      return "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200";
  }
}

function formatearFechaLarga(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

export interface TareasMinisterioTabProps {
  ministerioId: string;
  ministerioNombre: string;
  colorAcento: string;
  integrantes: IntegranteDetalleMinisterioDto[];
  puedeGestionar: boolean;
}

export function TareasMinisterioTab({
  ministerioId,
  ministerioNombre,
  colorAcento,
  integrantes,
  puedeGestionar: puedeGestionarProp
}: TareasMinisterioTabProps) {
  const { usuario } = useAuth();
  const hoy = useMemo(() => new Date(), []);
  const hoyStr = useMemo(() => formatearYyyyMmDd(hoy), [hoy]);

  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [fechaSelMobile, setFechaSelMobile] = useState(hoyStr);
  const [vista, setVista] = useState<"calendario" | "lista">("calendario");

  const [tipos, setTipos] = useState<TipoTareaMinisterioDto[]>([]);
  const [asignaciones, setAsignaciones] = useState<
    AsignacionTareaMinisterioDto[]
  >([]);
  const [puedeGestionarApi, setPuedeGestionarApi] =
    useState(puedeGestionarProp);
  const puedeGestionar = puedeGestionarProp && puedeGestionarApi;

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);

  // Filtros
  const [filtroPersonaId, setFiltroPersonaId] = useState("");
  const [filtroTipoId, setFiltroTipoId] = useState("");

  // Modal Gestionar / Crear Tipo de Tarea
  const [modalTipoAbierto, setModalTipoAbierto] = useState(false);
  const [editTipoId, setEditTipoId] = useState<string | null>(null);
  const [tipoNombre, setTipoNombre] = useState("");
  const [tipoDescripcion, setTipoDescripcion] = useState("");
  const [tipoColor, setTipoColor] = useState(colorAcento || "#005A70");
  const [tipoIcono, setTipoIcono] = useState("book-open");
  const [guardandoTipo, setGuardandoTipo] = useState(false);
  const [errorTipo, setErrorTipo] = useState<string | null>(null);

  // Modal Asignar Tarea
  const [modalAsignarAbierto, setModalAsignarAbierto] = useState(false);
  const [asigTipoId, setAsigTipoId] = useState("");
  const [asigFecha, setAsigFecha] = useState(hoyStr);
  const [asigHora, setAsigHora] = useState("");
  const [asigTituloEvento, setAsigTituloEvento] = useState("");
  const [asigNotas, setAsigNotas] = useState("");
  const [asigPersonaIds, setAsigPersonaIds] = useState<string[]>([]);
  const [guardandoAsig, setGuardandoAsig] = useState(false);
  const [errorAsig, setErrorAsig] = useState<string | null>(null);

  // Modal Detalle / Edición de Asignación
  const [asigActiva, setAsigActiva] =
    useState<AsignacionTareaMinisterioDto | null>(null);
  const [editEstado, setEditEstado] =
    useState<EstadoAsignacionTareaDto>("PENDIENTE");
  const [editFecha, setEditFecha] = useState("");
  const [editHora, setEditHora] = useState("");
  const [editPersonaId, setEditPersonaId] = useState("");
  const [editNotas, setEditNotas] = useState("");
  const [guardandoEditAsig, setGuardandoEditAsig] = useState(false);
  const [cambiandoEstadoId, setCambiandoEstadoId] = useState<string | null>(
    null
  );

  const grilla = useMemo(() => construirGrillaMes(anio, mes), [anio, mes]);
  const desdeRango =
    grilla[0]?.fecha ?? formatearYyyyMmDd(new Date(anio, mes, 1));
  const hastaRango =
    grilla[grilla.length - 1]?.fecha ??
    formatearYyyyMmDd(new Date(anio, mes + 1, 0));

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setError(null);
      try {
        const [resTipos, resAsig] = await Promise.all([
          samiWebApi.listarTiposTareaMinisterio(ministerioId),
          samiWebApi.listarAsignacionesTareaMinisterio(ministerioId, {
            desde: desdeRango,
            hasta: hastaRango
          })
        ]);
        setTipos(resTipos.items);
        setAsignaciones(resAsig.items);
        setPuedeGestionarApi(resTipos.puedeGestionar);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar las tareas del ministerio."
        );
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [ministerioId, desdeRango, hastaRango]
  );

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  const integrantesOrdenados = useMemo(
    () =>
      [...integrantes].sort((a, b) =>
        a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
      ),
    [integrantes]
  );

  const asignacionesFiltradas = useMemo(() => {
    return asignaciones.filter((a) => {
      if (filtroPersonaId && a.personaId !== filtroPersonaId) return false;
      if (filtroTipoId && a.tipoTareaId !== filtroTipoId) return false;
      return true;
    });
  }, [asignaciones, filtroPersonaId, filtroTipoId]);

  const asignacionesPorFecha = useMemo(() => {
    const mapa = new Map<string, AsignacionTareaMinisterioDto[]>();
    for (const a of asignacionesFiltradas) {
      const lista = mapa.get(a.fecha) ?? [];
      lista.push(a);
      mapa.set(a.fecha, lista);
    }
    return mapa;
  }, [asignacionesFiltradas]);

  const fechasOrdenadasConTareas = useMemo(
    () => [...asignacionesPorFecha.keys()].sort(),
    [asignacionesPorFecha]
  );

  function cambiarMes(delta: number) {
    const next = new Date(anio, mes + delta, 1);
    setAnio(next.getFullYear());
    setMes(next.getMonth());
    const ahora = new Date();
    if (
      next.getFullYear() === ahora.getFullYear() &&
      next.getMonth() === ahora.getMonth()
    ) {
      setFechaSelMobile(formatearYyyyMmDd(ahora));
    } else {
      setFechaSelMobile(formatearYyyyMmDd(next));
    }
  }

  function irAHoy() {
    const ahora = new Date();
    setAnio(ahora.getFullYear());
    setMes(ahora.getMonth());
    setFechaSelMobile(formatearYyyyMmDd(ahora));
  }

  function abrirCrearTipo() {
    setEditTipoId(null);
    setTipoNombre("");
    setTipoDescripcion("");
    setTipoColor(colorAcento || "#005A70");
    setTipoIcono("book-open");
    setErrorTipo(null);
    setModalTipoAbierto(true);
  }

  function abrirEditarTipo(t: TipoTareaMinisterioDto) {
    setEditTipoId(t.id);
    setTipoNombre(t.nombre);
    setTipoDescripcion(t.descripcion);
    setTipoColor(t.color || "#005A70");
    setTipoIcono(t.icono || "check-square");
    setErrorTipo(null);
    setModalTipoAbierto(true);
  }

  async function manejarGuardarTipo(e: FormEvent) {
    e.preventDefault();
    setErrorTipo(null);
    if (tipoNombre.trim().length < 2) {
      setErrorTipo("Escribí un nombre de al menos 2 caracteres.");
      return;
    }
    setGuardandoTipo(true);
    try {
      const payload = {
        nombre: tipoNombre.trim(),
        descripcion: tipoDescripcion.trim(),
        color: tipoColor,
        icono: tipoIcono
      };
      const res = editTipoId
        ? await samiWebApi.actualizarTipoTareaMinisterio(
            ministerioId,
            editTipoId,
            payload
          )
        : await samiWebApi.crearTipoTareaMinisterio(ministerioId, payload);
      setModalTipoAbierto(false);
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setErrorTipo(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el tipo de tarea."
      );
    } finally {
      setGuardandoTipo(false);
    }
  }

  async function manejarEliminarTipo(tipoId: string) {
    setError(null);
    try {
      const res = await samiWebApi.eliminarTipoTareaMinisterio(
        ministerioId,
        tipoId
      );
      if (filtroTipoId === tipoId) setFiltroTipoId("");
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el tipo de tarea."
      );
    }
  }

  function abrirAsignarTarea(fechaBase?: string) {
    setAsigTipoId(tipos[0]?.id ?? "");
    setAsigFecha(fechaBase || fechaSelMobile || hoyStr);
    setAsigHora("");
    setAsigTituloEvento("");
    setAsigNotas("");
    setAsigPersonaIds([]);
    setErrorAsig(null);
    setModalAsignarAbierto(true);
  }

  async function manejarCrearAsignacion(e: FormEvent) {
    e.preventDefault();
    setErrorAsig(null);
    if (!asigTipoId) {
      setErrorAsig("Seleccioná un tipo de tarea.");
      return;
    }
    if (asigPersonaIds.length === 0) {
      setErrorAsig("Seleccioná al menos una persona del equipo.");
      return;
    }
    setGuardandoAsig(true);
    try {
      const res = await samiWebApi.crearAsignacionTareaMinisterio(
        ministerioId,
        {
          tipoTareaId: asigTipoId,
          personaIds: asigPersonaIds,
          fecha: asigFecha,
          horaInicio: asigHora.trim() ? asigHora.trim() : null,
          tituloEvento: asigTituloEvento.trim(),
          notas: asigNotas.trim()
        }
      );
      setModalAsignarAbierto(false);
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setErrorAsig(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos asignar la tarea."
      );
    } finally {
      setGuardandoAsig(false);
    }
  }

  function abrirDetalleAsignacion(a: AsignacionTareaMinisterioDto) {
    setAsigActiva(a);
    setEditEstado(a.estado);
    setEditFecha(a.fecha);
    setEditHora(a.horaInicio ?? "");
    setEditPersonaId(a.personaId);
    setEditNotas(a.notas ?? "");
  }

  async function manejarCambioEstadoRapido(
    a: AsignacionTareaMinisterioDto,
    nuevoEstado: EstadoAsignacionTareaDto
  ) {
    if (!puedeGestionar) return;
    setCambiandoEstadoId(a.id);
    setError(null);
    try {
      setAsignaciones((prev) =>
        prev.map((item) =>
          item.id === a.id ? { ...item, estado: nuevoEstado } : item
        )
      );
      await samiWebApi.actualizarAsignacionTareaMinisterio(ministerioId, a.id, {
        estado: nuevoEstado
      });
      setConfirmacion(
        `Estado actualizado a "${ETIQUETA_ESTADO[nuevoEstado]}".`
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado de la tarea."
      );
      await cargar(true);
    } finally {
      setCambiandoEstadoId(null);
    }
  }

  async function manejarActualizarAsignacion(e: FormEvent) {
    e.preventDefault();
    if (!asigActiva || !puedeGestionar) return;
    setGuardandoEditAsig(true);
    try {
      const res = await samiWebApi.actualizarAsignacionTareaMinisterio(
        ministerioId,
        asigActiva.id,
        {
          estado: editEstado,
          fecha: editFecha,
          horaInicio: editHora.trim() ? editHora.trim() : null,
          personaId: editPersonaId,
          notas: editNotas.trim()
        }
      );
      setAsigActiva(null);
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la asignación."
      );
    } finally {
      setGuardandoEditAsig(false);
    }
  }

  async function manejarEliminarAsignacion(id: string) {
    if (!puedeGestionar) return;
    try {
      const res = await samiWebApi.eliminarAsignacionTareaMinisterio(
        ministerioId,
        id
      );
      setAsigActiva(null);
      setConfirmacion(res.mensaje);
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar la asignación."
      );
    }
  }

  async function manejarExportar(formato: "pdf" | "csv") {
    setExportando(true);
    setError(null);
    try {
      const completadas = asignacionesFiltradas.filter(
        (a) => a.estado === "COMPLETADA"
      ).length;
      const conteoPorTipo = new Map<
        string,
        { nombre: string; color: string; count: number }
      >();
      for (const a of asignacionesFiltradas) {
        const prev = conteoPorTipo.get(a.tipoTareaId) ?? {
          nombre: a.tipoTareaNombre,
          color: a.tipoTareaColor,
          count: 0
        };
        prev.count += 1;
        conteoPorTipo.set(a.tipoTareaId, prev);
      }

      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: `Cronograma de Tareas · ${ministerioNombre}`,
        subtitulo: `${nombreMesAnio(anio, mes)} · ${asignacionesFiltradas.length} asignación(es) filtradas`,
        nombreArchivoBase: `SAMI-Tareas-${ministerioNombre.replace(/[^a-zA-Z0-9]+/g, "-")}-${anio}-${String(mes + 1).padStart(2, "0")}`,
        resumen: [
          `Ministerio: ${ministerioNombre}`,
          `Período visualizado: ${nombreMesAnio(anio, mes)}`
        ],
        kpiCards: [
          {
            etiqueta: "Asignaciones",
            valor: String(asignacionesFiltradas.length),
            color: colorAcento
          },
          {
            etiqueta: "Completadas",
            valor: String(completadas),
            color: "#0F766E"
          },
          {
            etiqueta: "Tipos de tarea",
            valor: String(conteoPorTipo.size),
            color: "#334155"
          },
          {
            etiqueta: "Personas",
            valor: String(
              new Set(asignacionesFiltradas.map((a) => a.personaId)).size
            ),
            color: "#B45309"
          }
        ],
        graficos:
          conteoPorTipo.size > 0
            ? [
                {
                  titulo: "Distribución por tipo de tarea",
                  unidad: " asig.",
                  barras: [...conteoPorTipo.values()]
                    .sort((a, b) => b.count - a.count)
                    .map((t) => ({
                      etiqueta: t.nombre,
                      valor: t.count,
                      etiquetaValor: `${t.count}`,
                      color: t.color
                    }))
                }
              ]
            : undefined,
        columnas: ["Fecha", "Hora", "Tarea", "Responsable", "Evento", "Estado"],
        proporcionesColumnas: [14, 9, 20, 24, 19, 14],
        filas: asignacionesFiltradas.map((a) => [
          a.fecha,
          a.horaInicio ?? "—",
          a.tipoTareaNombre,
          a.personaNombre,
          a.tituloEvento || "—",
          ETIQUETA_ESTADO[a.estado] ?? a.estado
        ])
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar las tareas."
      );
    } finally {
      setExportando(false);
    }
  }

  const miPersonaId = usuario?.personaId ?? null;
  const soloMisTareasActivo = Boolean(
    miPersonaId && filtroPersonaId === miPersonaId
  );

  return (
    <div className="space-y-4">
      {/* Cabecera y Catálogo de Tipos de Tarea */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Tareas del Equipo ({tipos.length} tipos)
            </h2>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Definí roles/tareas del equipo (enseñanza, alabanza, proyección,
              cocina, recepción...) y organizá quién sirve cada día.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {puedeGestionar ? (
              <>
                <button
                  type="button"
                  onClick={abrirCrearTipo}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <Settings2 className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Nuevo tipo de tarea</span>
                </button>
                <button
                  type="button"
                  disabled={tipos.length === 0}
                  onClick={() => abrirAsignarTarea()}
                  style={{ backgroundColor: colorAcento }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Asignar tarea</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {/* Chips de tipos de tarea (tocá para filtrar) */}
        {tipos.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-[#E6E3DC] bg-[#F7F5F0] p-4 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]">
            Todavía no creaste tipos de tarea para {ministerioNombre}.{" "}
            {puedeGestionar
              ? 'Tocá "Nuevo tipo de tarea" para empezar (ej. Enseñanza, Alabanza, Proyección, Cocina).'
              : ""}
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {tipos.map((t) => {
              const seleccionado = filtroTipoId === t.id;
              return (
                <div
                  key={t.id}
                  style={
                    seleccionado
                      ? { backgroundColor: t.color, color: "#FFFFFF" }
                      : {
                          backgroundColor: `${t.color}16`,
                          color: t.color
                        }
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setFiltroTipoId(seleccionado ? "" : t.id)
                    }
                    className="inline-flex items-center gap-1.5"
                    title={t.descripcion || `Filtrar por ${t.nombre}`}
                  >
                    <TareaIcono iconoId={t.icono} className="h-3.5 w-3.5" />
                    <span>{t.nombre}</span>
                  </button>
                  {puedeGestionar ? (
                    <button
                      type="button"
                      onClick={() => abrirEditarTipo(t)}
                      aria-label={`Editar ${t.nombre}`}
                      className="ml-0.5 rounded p-0.5 opacity-75 hover:opacity-100"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 py-2.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
        >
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

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {/* Barra de navegación de mes + filtros por persona y tipo + vista Calendario/Lista */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
          {/* Navegación mes */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              aria-label="Mes anterior"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="min-w-[140px] text-center text-sm font-semibold capitalize text-[#1C1B18] dark:text-[#F3F2EE] sm:min-w-[170px] sm:text-base">
              {nombreMesAnio(anio, mes)}
            </h3>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              aria-label="Mes siguiente"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={irAHoy}
              className="inline-flex h-9 items-center rounded-xl border border-[#E6E3DC] px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:text-[#F3F2EE]"
            >
              Hoy
            </button>
          </div>

          {/* Toggle vista + Exportar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-0.5 dark:border-[#2B2E2C] dark:bg-[#242725]">
              <button
                type="button"
                onClick={() => setVista("calendario")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  vista === "calendario"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Calendario</span>
              </button>
              <button
                type="button"
                onClick={() => setVista("lista")}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  vista === "lista"
                    ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                    : "text-[#6E6B63] dark:text-[#9E9B93]"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>Lista</span>
              </button>
            </div>

            {asignacionesFiltradas.length > 0 ? (
              <div className="inline-flex gap-1">
                <button
                  type="button"
                  disabled={exportando}
                  onClick={() => void manejarExportar("pdf")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <Download className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={exportando}
                  onClick={() => void manejarExportar("csv")}
                  className="inline-flex h-9 items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
                  <span>Excel</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Filtros por Persona y Tipo de Tarea */}
        <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[#EFECE6] pb-3.5 dark:border-[#2B2E2C]">
          <select
            aria-label="Filtrar tareas por persona"
            value={filtroPersonaId}
            onChange={(e) => setFiltroPersonaId(e.target.value)}
            className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="">Todas las personas</option>
            {integrantesOrdenados.map((i) => (
              <option key={i.personaId} value={i.personaId}>
                {i.nombreCompleto}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por tipo de tarea"
            value={filtroTipoId}
            onChange={(e) => setFiltroTipoId(e.target.value)}
            className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="">Todos los tipos de tarea</option>
            {tipos.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>

          {miPersonaId ? (
            <button
              type="button"
              onClick={() =>
                setFiltroPersonaId(soloMisTareasActivo ? "" : miPersonaId)
              }
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                soloMisTareasActivo
                  ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                  : "border-[#E6E3DC] bg-white text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>Mis tareas</span>
            </button>
          ) : null}

          {filtroPersonaId || filtroTipoId ? (
            <button
              type="button"
              onClick={() => {
                setFiltroPersonaId("");
                setFiltroTipoId("");
              }}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </div>

        {cargando ? (
          <p className="py-10 text-center text-sm text-[#6E6B63]">
            Cargando cronograma de tareas...
          </p>
        ) : vista === "calendario" ? (
          <>
            {/* Móvil (< md): Mini-calendario estilo Apple/Google + tareas del día */}
            <div className="space-y-4 md:hidden">
              <div>
                <div className="mb-1.5 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                  {DIAS_SEMANA_CORTOS.map((d) => (
                    <div key={d}>{d.slice(0, 2)}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-y-1">
                  {grilla.map((celda) => {
                    const items = asignacionesPorFecha.get(celda.fecha) ?? [];
                    const sel = celda.fecha === fechaSelMobile;
                    const puntos = items.slice(0, 3);
                    return (
                      <button
                        key={celda.fecha}
                        type="button"
                        onClick={() => setFechaSelMobile(celda.fecha)}
                        className={`flex flex-col items-center justify-center rounded-xl py-1.5 ${
                          !celda.esMesActual ? "opacity-35" : ""
                        }`}
                      >
                        <span
                          style={
                            sel ? { backgroundColor: colorAcento } : undefined
                          }
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums ${
                            sel
                              ? "text-white"
                              : celda.esHoy
                                ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                                : "text-[#1C1B18] dark:text-[#F3F2EE]"
                          }`}
                        >
                          {celda.diaNumero}
                        </span>
                        <span className="mt-1 flex h-1.5 items-center justify-center gap-0.5">
                          {puntos.map((a) => (
                            <span
                              key={a.id}
                              style={{ backgroundColor: a.tipoTareaColor }}
                              className="h-1.5 w-1.5 rounded-full"
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#EFECE6] pt-3.5 dark:border-[#2B2E2C]">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold capitalize text-[#1C1B18] dark:text-[#F3F2EE]">
                    {formatearFechaLarga(fechaSelMobile)}
                  </h4>
                  {puedeGestionar && tipos.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => abrirAsignarTarea(fechaSelMobile)}
                      style={{ backgroundColor: colorAcento }}
                      className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Asignar</span>
                    </button>
                  ) : null}
                </div>

                {(asignacionesPorFecha.get(fechaSelMobile) ?? []).length ===
                0 ? (
                  <p className="rounded-xl bg-[#F7F5F0] py-5 text-center text-xs text-[#6E6B63] dark:bg-[#242725]">
                    Sin tareas asignadas para este día.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(asignacionesPorFecha.get(fechaSelMobile) ?? []).map(
                      (a) => (
                        <div
                          key={a.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => abrirDetalleAsignacion(a)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              abrirDetalleAsignacion(a);
                            }
                          }}
                          className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/80 p-3 text-left transition hover:border-[#005A70]/35 dark:border-[#2B2E2C] dark:bg-[#242725]"
                        >
                          <span
                            style={{ backgroundColor: a.tipoTareaColor }}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                          >
                            <TareaIcono
                              iconoId={a.tipoTareaIcono}
                              className="h-4 w-4"
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                {a.tipoTareaNombre}
                              </span>
                              <EstadoTareaPill
                                estado={a.estado}
                                puedeGestionar={puedeGestionar}
                                actualizando={cambiandoEstadoId === a.id}
                                onCambiarEstado={(nuevo) =>
                                  void manejarCambioEstadoRapido(a, nuevo)
                                }
                              />
                            </div>
                            <p className="truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                              {a.personaNombre}
                              {a.horaInicio ? ` · ${a.horaInicio} hs` : ""}
                              {a.tituloEvento ? ` · ${a.tituloEvento}` : ""}
                            </p>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Escritorio (>= md): Grilla mensual completa */}
            <div className="hidden overflow-x-auto md:block">
              <div className="min-w-[700px]">
                <div className="grid grid-cols-7 border-b border-[#EFECE6] pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C]">
                  {DIAS_SEMANA_CORTOS.map((d) => (
                    <div key={d}>{d}</div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-[#EFECE6] border-b border-l border-r border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                  {grilla.map((celda) => {
                    const items = asignacionesPorFecha.get(celda.fecha) ?? [];
                    return (
                      <div
                        key={celda.fecha}
                        className={`min-h-[112px] p-1.5 ${
                          celda.esMesActual
                            ? "bg-white dark:bg-[#1C1E1D]"
                            : "bg-[#F7F5F0]/60 opacity-55 dark:bg-[#141514]/60"
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                              celda.esHoy
                                ? "bg-[#005A70] text-white"
                                : "text-[#57534E] dark:text-[#C8C4BC]"
                            }`}
                          >
                            {celda.diaNumero}
                          </span>
                          {puedeGestionar &&
                          celda.esMesActual &&
                          tipos.length > 0 ? (
                            <button
                              type="button"
                              title={`Asignar tarea el ${celda.fecha}`}
                              onClick={() => abrirAsignarTarea(celda.fecha)}
                              className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[#78746C] opacity-60 hover:bg-[#F2EFE9] hover:opacity-100 dark:hover:bg-[#242725]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>

                        <div className="space-y-1">
                          {items.map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => abrirDetalleAsignacion(a)}
                              style={{
                                borderLeftWidth: "3px",
                                borderLeftColor: a.tipoTareaColor
                              }}
                              className={`block w-full rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-1.5 py-1 text-left text-[11px] leading-tight transition hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] ${
                                a.estado === "CANCELADA"
                                  ? "opacity-55 line-through"
                                  : ""
                              }`}
                            >
                              <div className="flex items-center gap-1 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                <span style={{ color: a.tipoTareaColor }}>
                                  <TareaIcono
                                    iconoId={a.tipoTareaIcono}
                                    className="h-3 w-3 shrink-0"
                                  />
                                </span>
                                <span className="truncate">
                                  {a.tipoTareaNombre}
                                </span>
                              </div>
                              <p className="truncate text-[10.5px] text-[#6E6B63] dark:text-[#9E9B93]">
                                {a.personaNombre}
                              </p>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : fechasOrdenadasConTareas.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            No hay tareas asignadas en {nombreMesAnio(anio, mes)} con los
            filtros actuales.
          </p>
        ) : (
          /* Vista Lista agrupada por día (ideal para ver qué le toca a cada uno en el día) */
          <div className="space-y-4">
            {fechasOrdenadasConTareas.map((fecha) => {
              const items = asignacionesPorFecha.get(fecha) ?? [];
              return (
                <div
                  key={fecha}
                  className="overflow-hidden rounded-xl border border-[#E6E3DC] dark:border-[#2B2E2C]"
                >
                  <div className="flex items-center justify-between bg-[#F7F5F0] px-4 py-2 dark:bg-[#242725]">
                    <span className="text-xs font-semibold capitalize text-[#1C1B18] dark:text-[#F3F2EE]">
                      {formatearFechaLarga(fecha)}
                    </span>
                    <span className="text-[11px] font-semibold tabular-nums text-[#78746C]">
                      {items.length} tarea{items.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="divide-y divide-[#EFECE6] bg-white dark:divide-[#2B2E2C] dark:bg-[#1C1E1D]">
                    {items.map((a) => (
                      <div
                        key={a.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => abrirDetalleAsignacion(a)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            abrirDetalleAsignacion(a);
                          }
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[#FAF8F4] dark:hover:bg-[#242725]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            style={{ backgroundColor: a.tipoTareaColor }}
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                          >
                            <TareaIcono
                              iconoId={a.tipoTareaIcono}
                              className="h-4 w-4"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {a.tipoTareaNombre}{" "}
                              <span className="font-normal text-[#6E6B63] dark:text-[#9E9B93]">
                                · {a.personaNombre}
                              </span>
                            </p>
                            <p className="truncate text-xs text-[#78746C]">
                              {a.horaInicio ? `${a.horaInicio} hs` : "Sin hora"}
                              {a.tituloEvento ? ` · ${a.tituloEvento}` : ""}
                              {a.notas ? ` · ${a.notas}` : ""}
                            </p>
                          </div>
                        </div>
                        <EstadoTareaPill
                          estado={a.estado}
                          puedeGestionar={puedeGestionar}
                          actualizando={cambiandoEstadoId === a.id}
                          onCambiarEstado={(nuevo) =>
                            void manejarCambioEstadoRapido(a, nuevo)
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal Crear / Editar Tipo de Tarea (con selector buscable de íconos) */}
      <BottomSheet
        open={modalTipoAbierto && puedeGestionar}
        title={editTipoId ? "Editar tipo de tarea" : "Nuevo tipo de tarea"}
        subtitle={`Personalizá nombre, color e ícono para ${ministerioNombre}.`}
        closeOnBackdropClick={false}
        onClose={() => setModalTipoAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarTipo(e)}
          className="space-y-4"
        >
          {errorTipo ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorTipo}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="tt-nombre"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre de la tarea *
            </label>
            <input
              id="tt-nombre"
              type="text"
              required
              minLength={2}
              value={tipoNombre}
              onChange={(e) => setTipoNombre(e.target.value)}
              placeholder="Ej. Enseñanza, Proyección, Consola, Cocina, Recepción..."
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="tt-desc"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción breve (opcional)
            </label>
            <input
              id="tt-desc"
              type="text"
              value={tipoDescripcion}
              onChange={(e) => setTipoDescripcion(e.target.value)}
              placeholder="Qué incluye esta responsabilidad..."
              className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {/* Paleta de color */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78746C]">
              Color identificador
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {PALETA_TAREA.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setTipoColor(hex)}
                  aria-label={`Color ${hex}`}
                  style={{ backgroundColor: hex }}
                  className={`h-7 w-7 rounded-full transition ${
                    tipoColor.toLowerCase() === hex.toLowerCase()
                      ? "ring-2 ring-[#1C1B18] ring-offset-2 dark:ring-white"
                      : "opacity-75 hover:opacity-100"
                  }`}
                />
              ))}
              <input
                type="color"
                aria-label="Color personalizado"
                value={/^#[0-9A-Fa-f]{6}$/.test(tipoColor) ? tipoColor : "#005A70"}
                onChange={(e) => setTipoColor(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </div>
          </div>

          {/* Buscador de Íconos */}
          <IconoTareaPicker
            value={tipoIcono}
            color={tipoColor}
            onChange={setTipoIcono}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {editTipoId ? (
              <button
                type="button"
                onClick={() => {
                  const id = editTipoId;
                  setModalTipoAbierto(false);
                  void manejarEliminarTipo(id);
                }}
                className="inline-flex min-h-[42px] items-center gap-1 rounded-xl bg-[#FDECEC] px-3 text-xs font-semibold text-[#B91C1C]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Eliminar tipo</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setModalTipoAbierto(false)}
                className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoTipo}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
              >
                <Check className="h-4 w-4" />
                <span>{guardandoTipo ? "Guardando..." : "Guardar tarea"}</span>
              </button>
            </div>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Asignar Tarea a Integrantes */}
      <BottomSheet
        open={modalAsignarAbierto && puedeGestionar}
        title="Asignar tarea al equipo"
        subtitle="Podés elegir una o varias personas para cubrir esta tarea en la fecha seleccionada."
        closeOnBackdropClick={false}
        onClose={() => setModalAsignarAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarCrearAsignacion(e)}
          className="space-y-4"
        >
          {errorAsig ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]"
            >
              {errorAsig}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="asig-tipo"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Tarea *
              </label>
              <select
                id="asig-tipo"
                required
                value={asigTipoId}
                onChange={(e) => setAsigTipoId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                {tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="asig-fecha"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Fecha *
                </label>
                <input
                  id="asig-fecha"
                  type="date"
                  required
                  value={asigFecha}
                  onChange={(e) => setAsigFecha(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label
                  htmlFor="asig-hora"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Hora (opc.)
                </label>
                <input
                  id="asig-hora"
                  type="time"
                  value={asigHora}
                  onChange={(e) => setAsigHora(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-sm tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="asig-evento"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Reunión o evento (opcional)
            </label>
            <input
              id="asig-evento"
              type="text"
              value={asigTituloEvento}
              onChange={(e) => setAsigTituloEvento(e.target.value)}
              placeholder="Ej. Reunión Viernes / Culto Domingo 10h"
              className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <p className="mb-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              ¿A quién le toca? ({asigPersonaIds.length} seleccionado/s) *
            </p>
            <div className="max-h-44 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {integrantesOrdenados.length === 0 ? (
                <p className="p-3 text-xs text-[#6E6B63]">
                  Primero sumá integrantes al ministerio para asignarles tareas.
                </p>
              ) : (
                integrantesOrdenados.map((i) => {
                  const checked = asigPersonaIds.includes(i.personaId);
                  return (
                    <label
                      key={i.personaId}
                      className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm ${
                        checked ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAsigPersonaIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== i.personaId)
                              : [...prev, i.personaId]
                          )
                        }
                        className="h-4 w-4 accent-[#005A70]"
                      />
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {i.nombreCompleto}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="asig-notas"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Notas o detalles (opcional)
            </label>
            <textarea
              id="asig-notas"
              rows={2}
              value={asigNotas}
              onChange={(e) => setAsigNotas(e.target.value)}
              placeholder="Ej. Llegar 30 min antes para prueba de sonido..."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalAsignarAbierto(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoAsig}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoAsig ? "Asignando..." : "Confirmar asignación"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Detalle / Edición de Asignación */}
      <BottomSheet
        open={Boolean(asigActiva)}
        title={asigActiva?.tipoTareaNombre ?? "Detalle de tarea"}
        subtitle={
          asigActiva
            ? `${asigActiva.personaNombre} · ${formatearFechaLarga(asigActiva.fecha)}`
            : undefined
        }
        onClose={() => setAsigActiva(null)}
      >
        {asigActiva ? (
          <form
            onSubmit={(e) => void manejarActualizarAsignacion(e)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ed-asig-pers"
                  className="mb-1 block text-xs font-semibold text-[#6E6B63]"
                >
                  Responsable
                </label>
                <select
                  id="ed-asig-pers"
                  disabled={!puedeGestionar}
                  value={editPersonaId}
                  onChange={(e) => setEditPersonaId(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  {integrantesOrdenados.map((i) => (
                    <option key={i.personaId} value={i.personaId}>
                      {i.nombreCompleto}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="ed-asig-estado"
                  className="mb-1 block text-xs font-semibold text-[#6E6B63]"
                >
                  Estado
                </label>
                <select
                  id="ed-asig-estado"
                  disabled={!puedeGestionar}
                  value={editEstado}
                  onChange={(e) =>
                    setEditEstado(e.target.value as EstadoAsignacionTareaDto)
                  }
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm text-[#1C1B18] disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="PENDIENTE">Pendiente</option>
                  <option value="CONFIRMADA">Confirmada</option>
                  <option value="COMPLETADA">Completada</option>
                  <option value="CANCELADA">Cancelada</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="ed-asig-fecha"
                  className="mb-1 block text-xs font-semibold text-[#6E6B63]"
                >
                  Fecha
                </label>
                <input
                  id="ed-asig-fecha"
                  type="date"
                  disabled={!puedeGestionar}
                  value={editFecha}
                  onChange={(e) => setEditFecha(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm tabular-nums text-[#1C1B18] disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label
                  htmlFor="ed-asig-hora"
                  className="mb-1 block text-xs font-semibold text-[#6E6B63]"
                >
                  Hora
                </label>
                <input
                  id="ed-asig-hora"
                  type="time"
                  disabled={!puedeGestionar}
                  value={editHora}
                  onChange={(e) => setEditHora(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm tabular-nums text-[#1C1B18] disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="ed-asig-notas"
                className="mb-1 block text-xs font-semibold text-[#6E6B63]"
              >
                Notas
              </label>
              <textarea
                id="ed-asig-notas"
                rows={3}
                disabled={!puedeGestionar}
                value={editNotas}
                onChange={(e) => setEditNotas(e.target.value)}
                className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-sm text-[#1C1B18] disabled:opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
              {puedeGestionar ? (
                <button
                  type="button"
                  onClick={() => void manejarEliminarAsignacion(asigActiva.id)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#FDECEC] px-3 text-xs font-semibold text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Eliminar</span>
                </button>
              ) : (
                <span className="text-xs text-[#6E6B63]">Solo vista</span>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAsigActiva(null)}
                  className="min-h-[40px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  Cerrar
                </button>
                {puedeGestionar ? (
                  <button
                    type="submit"
                    disabled={guardandoEditAsig}
                    className="min-h-[40px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
                  >
                    {guardandoEditAsig ? "Guardando..." : "Guardar cambios"}
                  </button>
                ) : null}
              </div>
            </div>
          </form>
        ) : null}
      </BottomSheet>
    </div>
  );
}
