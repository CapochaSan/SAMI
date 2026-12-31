"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  Loader2,
  MapPin,
  Music2,
  Plus,
  Search,
  Settings2,
  UserPlus,
  Users,
  X,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConflictoHorarioTurnoDto,
  DetalleTurnosReunionDto,
  GrupoTurnosInstanciaDto,
  PersonaListaItemDto,
  TurnoReunionItemDto
} from "../../shared/contracts";
import {
  samiOptimisticQueue,
  useOptimisticQueueStatus
} from "../../shared/query/optimistic-serial-queue";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { useAuth } from "../auth/AuthContext";
import { SetlistReunionTab } from "./SetlistReunionTab";

export type DetalleReunionTurnosViewProps =
  | { mode: "reunion"; reunionId: string }
  | { mode: "ocurrencia"; cronogramaId: string; fecha: string };

function partesFechaTaco(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
  const diaSemana = new Intl.DateTimeFormat("es-AR", { weekday: "short" })
    .format(dt)
    .replace(".", "")
    .toUpperCase();
  const mes = new Intl.DateTimeFormat("es-AR", { month: "short" })
    .format(dt)
    .replace(".", "")
    .toUpperCase();
  return { diaSemana, diaNum: String(d ?? ""), mes, anio: String(y ?? "") };
}

function estiloChipEstado(estado: TurnoReunionItemDto["estado"]) {
  if (estado === "CONFIRMADO") {
    return "border-[#BBE0C9] bg-[#E6F4EC] text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]";
  }
  if (estado === "RECHAZADO") {
    return "border-[#F4C2C2] bg-[#FDECEC] text-[#A82020] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]";
  }
  return "border-[#F3D9A4] bg-[#FEF6E6] text-[#9A5B06] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD34D]";
}

function recalcularResumen(
  dto: DetalleTurnosReunionDto
): DetalleTurnosReunionDto {
  let totalOcupados = 0;
  let totalConfirmados = 0;
  let totalPendientes = 0;
  let totalRechazados = 0;

  const grupos = dto.grupos.map((g) => {
    let gOc = 0;
    let gConf = 0;
    let gPend = 0;
    let gRech = 0;
    const tareas = g.tareas.map((t) => {
      const oc = t.asignaciones.filter((a) => a.estado !== "RECHAZADO").length;
      gOc += oc;
      gConf += t.asignaciones.filter((a) => a.estado === "CONFIRMADO").length;
      gPend += t.asignaciones.filter((a) => a.estado === "PENDIENTE").length;
      gRech += t.asignaciones.filter((a) => a.estado === "RECHAZADO").length;
      return { ...t, ocupados: oc };
    });
    totalOcupados += gOc;
    totalConfirmados += gConf;
    totalPendientes += gPend;
    totalRechazados += gRech;
    return {
      ...g,
      tareas,
      ocupados: gOc,
      confirmados: gConf,
      pendientes: gPend,
      rechazados: gRech
    };
  });

  totalOcupados += dto.turnosSinGrupo.filter(
    (a) => a.estado !== "RECHAZADO"
  ).length;
  totalConfirmados += dto.turnosSinGrupo.filter(
    (a) => a.estado === "CONFIRMADO"
  ).length;
  totalPendientes += dto.turnosSinGrupo.filter(
    (a) => a.estado === "PENDIENTE"
  ).length;
  totalRechazados += dto.turnosSinGrupo.filter(
    (a) => a.estado === "RECHAZADO"
  ).length;

  return {
    ...dto,
    grupos,
    cobertura: {
      ...dto.cobertura,
      ocupados: totalOcupados,
      confirmados: totalConfirmados,
      pendientes: totalPendientes,
      rechazados: totalRechazados
    }
  };
}

export function DetalleReunionTurnosView(props: DetalleReunionTurnosViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { usuario } = useAuth();

  const queueScope =
    props.mode === "reunion"
      ? `reunion:${props.reunionId}`
      : `reunion:${props.cronogramaId}:${props.fecha}`;
  const { status: syncStatus } = useOptimisticQueueStatus(queueScope);

  const [tab, setTab] = useState<"turnos" | "canciones" | "notas" | "horario">(
    "turnos"
  );
  const [toastMsg, setToastMsg] = useState<{
    tipo: "error" | "info";
    texto: string;
  } | null>(null);

  // Sheet de asignación rápida
  const [asignandoTarget, setAsignandoTarget] = useState<{
    grupoTareasId: string;
    grupoNombre: string;
    ministerioId: string | null;
    tareaPlantillaId: string | null;
    rolTurno: string;
    cupoMaximo: number | null;
    esPuntual: boolean;
  } | null>(null);
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [soloDelMinisterio, setSoloDelMinisterio] = useState(true);
  const [rolPuntualInput, setRolPuntualInput] = useState("");
  const [notaTurnoInput, setNotaTurnoInput] = useState("");
  const [conflictoPendiente, setConflictoPendiente] = useState<{
    persona: PersonaListaItemDto;
    rolTurno: string;
    grupoTareasId: string;
    tareaPlantillaId: string | null;
    notas: string | null;
    mensaje: string;
    conflictos: ConflictoHorarioTurnoDto[];
  } | null>(null);

  // Sheet sumar grupo puntual (ADMIN_PASTOR)
  const [sheetSumarGrupo, setSheetSumarGrupo] = useState(false);

  // Notas y actas
  const [notaTitulo, setNotaTitulo] = useState("");
  const [notaContenido, setNotaContenido] = useState("");
  const [guardandoNota, setGuardandoNota] = useState(false);

  // Horario / excepción
  const [editFecha, setEditFecha] = useState("");
  const [editHoraIni, setEditHoraIni] = useState("");
  const [editHoraFin, setEditHoraFin] = useState("");
  const [editMotivo, setEditMotivo] = useState("");
  const [guardandoHorario, setGuardandoHorario] = useState(false);

  const queryKey =
    props.mode === "reunion"
      ? samiQueryKeys.detalleReunionTurnos(props.reunionId)
      : samiQueryKeys.detalleOcurrenciaTurnos(props.cronogramaId, props.fecha);

  const { data: detalle, isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      props.mode === "reunion"
        ? samiWebApi.obtenerDetalleReunionTurnos(props.reunionId)
        : samiWebApi.obtenerDetalleOcurrenciaTurnos(
            props.cronogramaId,
            props.fecha
          ),
    staleTime: 30_000
  });

  // Prefetch suave de ocurrencias adyacentes para navegación instantánea
  useEffect(() => {
    if (!detalle?.esRutinaFija || !detalle.cronogramaId) return;
    const cId = detalle.cronogramaId;
    if (detalle.prevFechaOcurrencia) {
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.detalleOcurrenciaTurnos(
          cId,
          detalle.prevFechaOcurrencia
        ),
        queryFn: () =>
          samiWebApi.obtenerDetalleOcurrenciaTurnos(
            cId,
            detalle.prevFechaOcurrencia!
          ),
        staleTime: 30_000
      });
    }
    if (detalle.nextFechaOcurrencia) {
      void queryClient.prefetchQuery({
        queryKey: samiQueryKeys.detalleOcurrenciaTurnos(
          cId,
          detalle.nextFechaOcurrencia
        ),
        queryFn: () =>
          samiWebApi.obtenerDetalleOcurrenciaTurnos(
            cId,
            detalle.nextFechaOcurrencia!
          ),
        staleTime: 30_000
      });
    }
  }, [
    detalle?.esRutinaFija,
    detalle?.cronogramaId,
    detalle?.prevFechaOcurrencia,
    detalle?.nextFechaOcurrencia,
    queryClient
  ]);

  const { data: personasResp } = useQuery({
    queryKey: samiQueryKeys.personasLista("turnos-picker"),
    queryFn: () => samiWebApi.listarPersonas(),
    staleTime: 3 * 60_000,
    enabled: Boolean(asignandoTarget)
  });

  const { data: todosGruposPlantilla = [] } = useQuery({
    queryKey: samiQueryKeys.plantillasTurnos(),
    queryFn: () => samiWebApi.listarPlantillasTurnos(),
    enabled: sheetSumarGrupo
  });

  const mostrarToast = (tipo: "error" | "info", texto: string) => {
    setToastMsg({ tipo, texto });
    setTimeout(() => {
      setToastMsg((curr) => (curr?.texto === texto ? null : curr));
    }, 4500);
  };

  const personasFiltradas = useMemo(() => {
    const todas = (personasResp?.items ?? []).filter((p) => !p.enDisciplina);
    const minId = asignandoTarget?.ministerioId ?? null;
    const base =
      soloDelMinisterio && minId
        ? todas.filter((p) =>
            p.ministerios?.some((m) => m.ministerioId === minId)
          )
        : todas;
    const ordenadas = [...base].sort((a, b) => {
      const aEn =
        minId && a.ministerios?.some((m) => m.ministerioId === minId) ? 0 : 1;
      const bEn =
        minId && b.ministerios?.some((m) => m.ministerioId === minId) ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
    });
    const q = busquedaPersona.trim();
    if (!q) return ordenadas.slice(0, 24);
    return ordenadas
      .filter((p) => coincideTextoNormalizado(p.nombreCompleto, q))
      .slice(0, 24);
  }, [personasResp, asignandoTarget, soloDelMinisterio, busquedaPersona]);

  const asignadosEnTareaActual = useMemo(() => {
    if (!asignandoTarget || !detalle) return new Set<string>();
    const grupo = detalle.grupos.find(
      (g) => g.grupoTareasId === asignandoTarget.grupoTareasId
    );
    const tarea = grupo?.tareas.find((t) =>
      asignandoTarget.tareaPlantillaId
        ? t.tareaPlantillaId === asignandoTarget.tareaPlantillaId
        : t.esPuntual && t.nombre === (rolPuntualInput.trim() || asignandoTarget.rolTurno)
    );
    return new Set(
      (tarea?.asignaciones ?? [])
        .filter((a) => a.estado !== "RECHAZADO")
        .map((a) => a.personaId)
    );
  }, [asignandoTarget, detalle, rolPuntualInput]);

  const invalidarTurnos = () => {
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.detalleTurnosRoot()
    });
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.misProximosTurnosRoot()
    });
  };

  function encolarAsignacion(p: {
    persona: PersonaListaItemDto;
    rolTurno: string;
    grupoTareasId: string;
    tareaPlantillaId: string | null;
    notas: string | null;
    ignorarConflictoHorario: boolean;
    cerrarSheetAlAsignar: boolean;
  }) {
    const tempId = `tmp-turno-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tempTurno: TurnoReunionItemDto = {
      id: tempId,
      reunionAgendaId: detalle?.reunionAgendaId ?? "virtual",
      personaId: p.persona.id,
      grupoTareasId: p.grupoTareasId,
      tareaPlantillaId: p.tareaPlantillaId,
      nombre: p.persona.nombre,
      apellido: p.persona.apellido,
      nombreCompleto: p.persona.nombreCompleto,
      telefono: p.persona.telefono,
      avatarUrl: null,
      rolTurno: p.rolTurno,
      estado: "PENDIENTE",
      notas: p.notas,
      motivoRechazo: null,
      confirmadoEn: null,
      asignadoPorNombre: usuario?.email ?? "Yo"
    };

    // 0 ms optimistic insert
    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) => {
      if (!old) return old;
      const nextGrupos = old.grupos.map((g) => {
        if (g.grupoTareasId !== p.grupoTareasId) return g;
        let matched = false;
        const nextTareas = g.tareas.map((t) => {
          const isMatch = p.tareaPlantillaId
            ? t.tareaPlantillaId === p.tareaPlantillaId
            : t.esPuntual && t.nombre === p.rolTurno;
          if (isMatch) {
            matched = true;
            return { ...t, asignaciones: [...t.asignaciones, tempTurno] };
          }
          return t;
        });
        if (!matched) {
          nextTareas.push({
            tareaPlantillaId: null,
            nombre: p.rolTurno,
            cupoMaximo: null,
            orden: nextTareas.length + 100,
            esPuntual: true,
            ocupados: 1,
            asignaciones: [tempTurno]
          });
        }
        return { ...g, tareas: nextTareas };
      });
      return recalcularResumen({ ...old, grupos: nextGrupos });
    });

    if (p.cerrarSheetAlAsignar) {
      setAsignandoTarget(null);
      setBusquedaPersona("");
      setNotaTurnoInput("");
      setRolPuntualInput("");
    }

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        let reuId =
          ctx.getValue<string>("reunionAgendaId") ??
          detalle?.reunionAgendaId ??
          null;
        if (!reuId && props.mode === "ocurrencia") {
          const mat = await samiWebApi.materializarOcurrenciaAgenda(
            props.cronogramaId,
            props.fecha
          );
          reuId = mat.id;
          ctx.setValue("reunionAgendaId", reuId);
        }
        if (!reuId) throw new Error("No se pudo obtener la reunión.");
        const creado = await samiWebApi.crearTurnoReunion(reuId, {
          personaId: p.persona.id,
          rolTurno: p.rolTurno,
          grupoTareasId: p.grupoTareasId,
          tareaPlantillaId: p.tareaPlantillaId,
          notas: p.notas,
          ignorarConflictoHorario: p.ignorarConflictoHorario
        });
        ctx.registerId(tempId, creado.id);
        return { creado, reuId };
      },
      onSuccess: ({ creado, reuId }) => {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) => {
          if (!old) return old;
          return {
            ...old,
            reunionAgendaId: old.reunionAgendaId ?? reuId,
            grupos: old.grupos.map((g) => ({
              ...g,
              tareas: g.tareas.map((t) => ({
                ...t,
                asignaciones: t.asignaciones.map((a) =>
                  a.id === tempId ? creado : a
                )
              }))
            }))
          };
        });
      },
      onError: (err) => {
        // Revertir únicamente el chip fallido sin tocar otros chips en curso
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) => {
          if (!old) return old;
          const nextGrupos = old.grupos.map((g) => ({
            ...g,
            tareas: g.tareas
              .map((t) => ({
                ...t,
                asignaciones: t.asignaciones.filter((a) => a.id !== tempId)
              }))
              .filter((t) => !t.esPuntual || t.asignaciones.length > 0)
          }));
          return recalcularResumen({ ...old, grupos: nextGrupos });
        });

        if (err instanceof ApiClientError && err.statusCode === 409) {
          const payload = err.payload as
            | { code?: string; conflictos?: ConflictoHorarioTurnoDto[] }
            | undefined;
          if (payload?.code === "CONFLICTO_HORARIO_TURNO" && payload.conflictos) {
            setConflictoPendiente({
              persona: p.persona,
              rolTurno: p.rolTurno,
              grupoTareasId: p.grupoTareasId,
              tareaPlantillaId: p.tareaPlantillaId,
              notas: p.notas,
              mensaje: err.message,
              conflictos: payload.conflictos
            });
            return;
          }
        }
        mostrarToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No pudimos asignar el turno."
        );
      },
      onSettledAll: invalidarTurnos
    });
  }

  function encolarQuitar(turnoId: string, rolTurno: string) {
    const prev = queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey);
    // 0 ms optimistic remove
    queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, (old) => {
      if (!old) return old;
      const nextGrupos = old.grupos.map((g) => ({
        ...g,
        tareas: g.tareas.map((t) => ({
          ...t,
          asignaciones: t.asignaciones.filter((a) => a.id !== turnoId)
        }))
      }));
      return recalcularResumen({
        ...old,
        grupos: nextGrupos,
        turnosSinGrupo: old.turnosSinGrupo.filter((a) => a.id !== turnoId)
      });
    });

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const reuId =
          ctx.getValue<string>("reunionAgendaId") ??
          detalle?.reunionAgendaId ??
          null;
        const realTurnoId = ctx.resolveId(turnoId);
        if (!reuId) throw new Error("Reunión no disponible.");
        return samiWebApi.eliminarTurnoReunion(reuId, realTurnoId);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(queryKey, prev);
        mostrarToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : `No pudimos quitar el turno de ${rolTurno}.`
        );
      },
      onSettledAll: invalidarTurnos
    });
  }

  async function copiarAnterior(grupoTareasId?: string) {
    if (!detalle) return;
    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        let reuId =
          ctx.getValue<string>("reunionAgendaId") ??
          detalle.reunionAgendaId ??
          null;
        if (!reuId && props.mode === "ocurrencia") {
          const mat = await samiWebApi.materializarOcurrenciaAgenda(
            props.cronogramaId,
            props.fecha
          );
          reuId = mat.id;
          ctx.setValue("reunionAgendaId", reuId);
        }
        if (!reuId) return null;
        return samiWebApi.copiarTurnosReunionAnterior(reuId, grupoTareasId);
      },
      onSuccess: (res) => {
        if (!res) return;
        if (!res.reunionOrigenId) {
          mostrarToast(
            "info",
            "No encontramos turnos en la fecha anterior para copiar."
          );
        } else {
          mostrarToast(
            "info",
            `Se copiaron ${res.copiados} turno${res.copiados === 1 ? "" : "s"} desde «${res.reunionOrigenTitulo}»${res.omitidos > 0 ? ` (${res.omitidos} omitidos)` : ""}.`
          );
        }
      },
      onError: (err) => {
        mostrarToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No pudimos copiar los turnos anteriores."
        );
      },
      onSettledAll: invalidarTurnos
    });
  }

  async function garantizarReunionMaterializada(): Promise<string | null> {
    if (!detalle) return null;
    if (detalle.reunionAgendaId) return detalle.reunionAgendaId;
    if (props.mode === "ocurrencia") {
      const mat = await samiWebApi.materializarOcurrenciaAgenda(
        props.cronogramaId,
        props.fecha
      );
      return mat.id;
    }
    return null;
  }

  async function handleGuardarNota(e: FormEvent) {
    e.preventDefault();
    if (!notaContenido.trim()) return;
    setGuardandoNota(true);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.agregarNotaReunion(reuId, {
        titulo: notaTitulo.trim(),
        contenido: notaContenido.trim()
      });
      setNotaTitulo("");
      setNotaContenido("");
      mostrarToast("info", "Nota / acta guardada correctamente.");
      invalidarTurnos();
    } catch (err) {
      mostrarToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar la nota."
      );
    } finally {
      setGuardandoNota(false);
    }
  }

  async function handleReprogramar(e: FormEvent) {
    e.preventDefault();
    if (!detalle) return;
    setGuardandoHorario(true);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      const f = editFecha || detalle.fecha;
      const hi = editHoraIni || detalle.horaInicio;
      const hf = editHoraFin || detalle.horaFin || "";
      await samiWebApi.actualizarReunionAgenda(reuId, {
        fechaInicio: `${f}T${hi}`,
        fechaFin: hf ? `${f}T${hf}` : null,
        estado: "REPROGRAMADA",
        motivoCambio: editMotivo.trim() || null
      });
      mostrarToast("info", "Horario actualizado correctamente.");
      invalidarTurnos();
    } catch (err) {
      mostrarToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el horario."
      );
    } finally {
      setGuardandoHorario(false);
    }
  }

  async function handleCancelarFecha() {
    if (!detalle) return;
    setGuardandoHorario(true);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.actualizarReunionAgenda(reuId, {
        estado: "CANCELADA",
        motivoCambio: editMotivo.trim() || "Fecha cancelada"
      });
      mostrarToast("info", "La fecha quedó marcada como cancelada.");
      invalidarTurnos();
    } catch (err) {
      mostrarToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cancelar la fecha."
      );
    } finally {
      setGuardandoHorario(false);
    }
  }

  async function handleSumarGrupo(grupoId: string) {
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.agregarGrupoAReunion(reuId, grupoId);
      setSheetSumarGrupo(false);
      invalidarTurnos();
    } catch (err) {
      mostrarToast(
        "error",
        err instanceof ApiClientError
          ? err.message
          : "No pudimos sumar el grupo."
      );
    }
  }

  if (isLoading || !detalle) {
    return (
      <div className="space-y-4">
        <SkeletonCard lines={3} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  const taco = partesFechaTaco(detalle.fecha);
  const gruposPresentesIds = new Set(
    detalle.grupos.map((g) => g.grupoTareasId)
  );
  const gruposParaSumar = todosGruposPlantilla.filter(
    (g) => !gruposPresentesIds.has(g.id)
  );

  const renderTarjetaGrupo = (g: GrupoTurnosInstanciaDto) => {
    const acento = g.colorHex || g.ministerioColor || "#005A70";
    return (
      <section
        key={g.grupoTareasId}
        className="flex flex-col rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
      >
        <header className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b border-[#EFECE6] pb-3 dark:border-[#2B2E2C]">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: acento }}
                aria-hidden="true"
              />
              <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                {g.nombre}
              </h3>
              {g.ministerioNombre ? (
                <span className="rounded-md bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#4E4B45] dark:bg-[#2B2E2C] dark:text-[#D1CEC7]">
                  {g.ministerioNombre}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              {g.cupoTotal !== null
                ? `${g.ocupados} / ${g.cupoTotal} puestos cubiertos`
                : `${g.ocupados} asignados`}
              {g.rechazados > 0 ? (
                <span className="ml-1.5 font-semibold text-[#A82020] dark:text-[#FCA5A5]">
                  · {g.rechazados} por cubrir
                </span>
              ) : null}
            </p>
          </div>

          {g.puedeEditarEsteGrupo ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void copiarAnterior(g.grupoTareasId)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DCD8CE] bg-white px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copiar anterior</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSoloDelMinisterio(Boolean(g.ministerioId));
                  setRolPuntualInput("");
                  setBusquedaPersona("");
                  setNotaTurnoInput("");
                  setAsignandoTarget({
                    grupoTareasId: g.grupoTareasId,
                    grupoNombre: g.nombre,
                    ministerioId: g.ministerioId,
                    tareaPlantillaId: null,
                    rolTurno: "",
                    cupoMaximo: null,
                    esPuntual: true
                  });
                }}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EFECE6] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tarea</span>
              </button>
            </div>
          ) : null}
        </header>

        {g.tareas.length === 0 ? (
          <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Sin puestos activos para esta rutina.
          </p>
        ) : (
          <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {g.tareas.map((t) => {
              const esHistorica = Boolean(t.fueraDeRutinaActual);
              const hayCupo =
                !esHistorica &&
                (t.cupoMaximo === null || t.ocupados < t.cupoMaximo);
              return (
                <li
                  key={t.tareaPlantillaId ?? `puntual-${t.nombre}`}
                  className="space-y-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-semibold ${
                          esHistorica
                            ? "text-[#6E6B63] dark:text-[#9E9B93]"
                            : "text-[#1C1B18] dark:text-[#F3F2EE]"
                        }`}
                      >
                        {t.nombre}
                      </span>
                      {esHistorica ? (
                        <span className="rounded bg-[#FEF6E6] px-1.5 py-0.5 text-[10px] font-semibold text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]">
                          Fuera de rutina actual
                        </span>
                      ) : t.cupoMaximo !== null && t.cupoMaximo > 1 ? (
                        <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {t.ocupados}/{t.cupoMaximo}
                        </span>
                      ) : t.cupoMaximo === null ? (
                        <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {t.ocupados} asign.
                        </span>
                      ) : null}
                      {t.cupoModificado ? (
                        <span className="rounded bg-[#E6F2F4] px-1.5 py-0.5 text-[10px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
                          Cupo ajustado
                        </span>
                      ) : null}
                      {t.esPuntual ? (
                        <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:bg-[#2B2E2C] dark:text-[#9E9B93]">
                          Puntual
                        </span>
                      ) : null}
                    </div>

                    {g.puedeEditarEsteGrupo && hayCupo ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSoloDelMinisterio(Boolean(g.ministerioId));
                          setBusquedaPersona("");
                          setNotaTurnoInput("");
                          setAsignandoTarget({
                            grupoTareasId: g.grupoTareasId,
                            grupoNombre: g.nombre,
                            ministerioId: g.ministerioId,
                            tareaPlantillaId: t.tareaPlantillaId,
                            rolTurno: t.nombre,
                            cupoMaximo: t.cupoMaximo,
                            esPuntual: false
                          });
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#E6F2F4] px-2.5 text-xs font-semibold text-[#005A70] transition hover:bg-[#D2E8EC] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Asignar</span>
                      </button>
                    ) : null}
                  </div>

                  {t.asignaciones.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {t.asignaciones.map((a) => (
                        <span
                          key={a.id}
                          title={
                            a.estado === "RECHAZADO" && a.motivoRechazo
                              ? `No puede: ${a.motivoRechazo}`
                              : a.notas ?? undefined
                          }
                          className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium ${estiloChipEstado(a.estado)}`}
                        >
                          {a.estado === "CONFIRMADO" ? (
                            <CheckCircle2
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                          ) : a.estado === "RECHAZADO" ? (
                            <XCircle
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <Clock
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span>{a.nombreCompleto}</span>
                          {g.puedeEditarEsteGrupo ? (
                            <button
                              type="button"
                              onClick={() => encolarQuitar(a.id, t.nombre)}
                              aria-label={`Quitar a ${a.nombreCompleto} de ${t.nombre}`}
                              className="ml-0.5 rounded-full p-0.5 hover:bg-black/10"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs italic text-[#9A958C] dark:text-[#6E6B63]">
                      Sin asignar
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  };

  const tabTurnosContent = (
    <div className="space-y-4">
      {detalle.puedeAdministrarGrupos ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => void copiarAnterior()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCD8CE] bg-white px-3.5 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Copiar toda la reunión anterior</span>
          </button>
          <button
            type="button"
            onClick={() => setSheetSumarGrupo(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Sumar grupo a esta fecha</span>
          </button>
        </div>
      ) : null}

      {detalle.grupos.length === 0 && detalle.turnosSinGrupo.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/60 px-6 py-10 text-center dark:border-[#3A3E3C] dark:bg-[#242725]/40">
          <Users className="mx-auto h-6 w-6 text-[#6E6B63]" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Todavía no hay grupos de tareas suscriptos a esta fecha
          </p>
          <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Configurá los grupos y sus puestos en{" "}
            <Link
              href="/agenda/plantillas-turnos"
              className="font-semibold text-[#005A70] underline dark:text-[#67C6D4]"
            >
              Plantillas de turnos
            </Link>
            .
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {detalle.grupos.map(renderTarjetaGrupo)}
        </div>
      )}

      {detalle.turnosSinGrupo.length > 0 ? (
        <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <h3 className="mb-3 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Turnos generales / sin agrupar
          </h3>
          <div className="flex flex-wrap gap-2">
            {detalle.turnosSinGrupo.map((a) => (
              <span
                key={a.id}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-medium ${estiloChipEstado(a.estado)}`}
              >
                <span className="font-semibold">{a.rolTurno}:</span>
                <span>{a.nombreCompleto}</span>
              </span>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );

  const tabNotasContent = (
    <div className="space-y-4">
      {detalle.puedeEditarReunion ? (
        <form
          onSubmit={(e) => void handleGuardarNota(e)}
          className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          <input
            type="text"
            value={notaTitulo}
            onChange={(e) => setNotaTitulo(e.target.value)}
            placeholder="Título de la nota o acta (opcional)"
            className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
          />
          <textarea
            rows={4}
            value={notaContenido}
            onChange={(e) => setNotaContenido(e.target.value)}
            placeholder="Escribí los acuerdos, oración o novedades de la reunión..."
            className="w-full rounded-xl border border-[#DCD8CE] bg-white p-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={guardandoNota || !notaContenido.trim()}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {guardandoNota ? "Guardando..." : "Guardar nota / acta"}
            </button>
          </div>
        </form>
      ) : null}

      {detalle.notas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[#DCD8CE] p-6 text-center text-sm text-[#6E6B63] dark:border-[#3A3E3C] dark:text-[#9E9B93]">
          No hay notas ni actas registradas para esta fecha.
        </p>
      ) : (
        <div className="space-y-3">
          {detalle.notas.map((n) => (
            <article
              key={n.id}
              className="space-y-1.5 rounded-2xl border border-[#E6E3DC] bg-white p-4 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {n.titulo || "Nota de reunión"}
                </h4>
                <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  {n.autorEmail}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm text-[#4E4B45] dark:text-[#D1CEC7]">
                {n.contenido}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );

  const tabHorarioContent = (
    <div className="rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      {detalle.puedeEditarReunion ? (
        <form onSubmit={(e) => void handleReprogramar(e)} className="space-y-3">
          <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Reprogramar o cancelar esta fecha específica
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="date"
              value={editFecha || detalle.fecha}
              onChange={(e) => setEditFecha(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
            />
            <input
              type="time"
              value={editHoraIni || detalle.horaInicio}
              onChange={(e) => setEditHoraIni(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
            />
            <input
              type="time"
              value={editHoraFin || detalle.horaFin || ""}
              onChange={(e) => setEditHoraFin(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
            />
          </div>
          <input
            type="text"
            value={editMotivo}
            onChange={(e) => setEditMotivo(e.target.value)}
            placeholder="Motivo del cambio (opcional)"
            className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
          />
          <div className="flex flex-wrap justify-between gap-2 pt-1">
            <button
              type="button"
              disabled={guardandoHorario}
              onClick={() => void handleCancelarFecha()}
              className="min-h-[44px] rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 text-sm font-semibold text-[#A82020] hover:bg-[#FADADA] disabled:opacity-50"
            >
              Cancelar fecha
            </button>
            <button
              type="submit"
              disabled={guardandoHorario}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {guardandoHorario ? "Guardando..." : "Guardar cambio"}
            </button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          Solo un Pastor/Administrador o encargado del área puede modificar el
          horario de esta fecha.
        </p>
      )}
    </div>
  );

  const headerSlot = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            href="/agenda"
            className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver a Agenda</span>
          </Link>
          {syncStatus === "saving" ? (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]">
              <Loader2 className="h-3 w-3 animate-spin text-[#005A70]" />
              <span>Guardando...</span>
            </span>
          ) : syncStatus === "saved" ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full border border-[#BBE0C9] bg-[#E6F4EC] px-2.5 text-xs font-medium text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span>Sincronizado</span>
            </span>
          ) : null}
        </div>

        {detalle.esRutinaFija && detalle.cronogramaId ? (
          <div className="flex items-center gap-1.5">
            {detalle.prevFechaOcurrencia ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/agenda/ocurrencia/${detalle.cronogramaId}/${detalle.prevFechaOcurrencia}`
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span>Anterior</span>
              </button>
            ) : null}
            {detalle.nextFechaOcurrencia ? (
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/agenda/ocurrencia/${detalle.cronogramaId}/${detalle.nextFechaOcurrencia}`
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#4E4B45] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#D1CEC7]"
              >
                <span>Siguiente</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Cabecera editorial con taco de fecha */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0] text-center dark:border-[#3A3E3C] dark:bg-[#242725]">
            <span className="text-[10px] font-bold tracking-wider text-[#005A70] dark:text-[#7DD3DF]">
              {taco.diaSemana}
            </span>
            <span className="text-2xl font-bold leading-none tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
              {taco.diaNum}
            </span>
            <span className="text-[10px] font-semibold text-[#6E6B63] dark:text-[#9E9B93]">
              {taco.mes}
            </span>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#1C1B18] sm:text-2xl dark:text-[#F3F2EE]">
                {detalle.titulo}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  detalle.estado === "CANCELADA"
                    ? "bg-[#FDECEC] text-[#A82020] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
                    : detalle.estado === "REPROGRAMADA"
                      ? "bg-[#FEF6E6] text-[#9A5B06] dark:bg-[#2B2214] dark:text-[#FCD34D]"
                      : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                }`}
              >
                {detalle.estado === "CANCELADA"
                  ? "Cancelada"
                  : detalle.estado === "REPROGRAMADA"
                    ? "Reprogramada"
                    : detalle.esRutinaFija
                      ? "Rutina fija"
                      : "Evento especial"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4" aria-hidden="true" />
                {detalle.horaInicio}
                {detalle.horaFin ? ` – ${detalle.horaFin}` : ""} hs
              </span>
              {detalle.lugar ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  {detalle.lugar}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Resumen global de cobertura */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2 text-xs font-semibold tabular-nums text-[#1C1B18] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]">
            {detalle.cobertura.cupoTotal !== null
              ? `${detalle.cobertura.ocupados} / ${detalle.cobertura.cupoTotal} puestos cubiertos`
              : `${detalle.cobertura.ocupados} turnos asignados`}
            {detalle.cobertura.rechazados > 0 ? (
              <span className="ml-2 text-[#A82020] dark:text-[#FCA5A5]">
                · {detalle.cobertura.rechazados} necesita reemplazo
              </span>
            ) : null}
          </div>
          <Link
            href="/agenda/plantillas-turnos"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#7DD3DF]"
          >
            <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Plantillas de turnos</span>
          </Link>
        </div>
      </div>

      {/* Conflicto horario 409 */}
      {conflictoPendiente ? (
        <div className="space-y-2 rounded-2xl border border-[#F3D9A4] bg-[#FEF6E6] p-4 dark:border-[#5C411D] dark:bg-[#2B2214]">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5B06] dark:text-[#FCD34D]" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#7A4704] dark:text-[#FDE68A]">
                {conflictoPendiente.mensaje}
              </p>
              <ul className="text-xs text-[#7A4704]/90 dark:text-[#FCD34D]/90">
                {conflictoPendiente.conflictos.map((c) => (
                  <li key={c.asignacionId}>
                    • {c.rolTurno} en «{c.reunionTitulo}»
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConflictoPendiente(null)}
              className="min-h-[38px] rounded-lg border border-[#DCD8CE] bg-white px-3 text-xs font-semibold text-[#4E4B45]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                const c = conflictoPendiente;
                setConflictoPendiente(null);
                encolarAsignacion({
                  persona: c.persona,
                  rolTurno: c.rolTurno,
                  grupoTareasId: c.grupoTareasId,
                  tareaPlantillaId: c.tareaPlantillaId,
                  notas: c.notas,
                  ignorarConflictoHorario: true,
                  cerrarSheetAlAsignar: false
                });
              }}
              className="min-h-[38px] rounded-lg bg-[#9A5B06] px-3 text-xs font-semibold text-white"
            >
              Asignar igual
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );

  const esMultiCupo =
    asignandoTarget !== null &&
    (asignandoTarget.cupoMaximo === null || asignandoTarget.cupoMaximo > 1);

  return (
    <div className="pb-10">
      <SwipeableTabPager
        ariaLabel="Secciones de la reunión"
        activeTabId={tab}
        onTabChange={(id) =>
          setTab(id as "turnos" | "canciones" | "notas" | "horario")
        }
        headerSlot={headerSlot}
        tabs={[
          {
            id: "turnos",
            label: "Turnos y Equipos",
            badgeCount: detalle.cobertura.ocupados,
            icon: <Users className="h-4 w-4" aria-hidden="true" />,
            render: () => tabTurnosContent
          },
          {
            id: "canciones",
            label: "Canciones",
            badgeCount: detalle.canciones?.length ?? 0,
            icon: <Music2 className="h-4 w-4" aria-hidden="true" />,
            render: () => (
              <SetlistReunionTab
                detalle={detalle}
                queryKey={queryKey}
                queueScope={queueScope}
                onToast={(tipo, texto) =>
                  setToastMsg({
                    tipo: tipo === "error" ? "error" : "info",
                    texto
                  })
                }
              />
            )
          },
          {
            id: "notas",
            label: "Notas y Actas",
            badgeCount: detalle.notas.length,
            icon: <FileText className="h-4 w-4" aria-hidden="true" />,
            render: () => tabNotasContent
          },
          {
            id: "horario",
            label: "Horario y Excepción",
            icon: <CalendarClock className="h-4 w-4" aria-hidden="true" />,
            render: () => tabHorarioContent
          }
        ]}
      />

      {/* Bottom Sheet para asignar servidor (multi-cupo queda abierto para asignar varios seguidos) */}
      <BottomSheet
        open={Boolean(asignandoTarget)}
        title={
          asignandoTarget?.esPuntual
            ? `Agregar tarea puntual · ${asignandoTarget.grupoNombre}`
            : `Asignar · ${asignandoTarget?.rolTurno ?? ""}`
        }
        subtitle={
          esMultiCupo
            ? `${asignandoTarget?.grupoNombre} · Tocá varias personas seguidas`
            : asignandoTarget?.grupoNombre
        }
        onClose={() => setAsignandoTarget(null)}
      >
        {asignandoTarget ? (
          <div className="space-y-3">
            {asignandoTarget.esPuntual ? (
              <input
                type="text"
                value={rolPuntualInput}
                onChange={(e) => setRolPuntualInput(e.target.value)}
                placeholder="Nombre de la tarea puntual (ej. Video extra)"
                className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
              />
            ) : null}

            <input
              type="text"
              value={notaTurnoInput}
              onChange={(e) => setNotaTurnoInput(e.target.value)}
              placeholder="Nota breve opcional (ej. llegar 15 min antes)"
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
            />

            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E6B63]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={busquedaPersona}
                onChange={(e) => setBusquedaPersona(e.target.value)}
                placeholder="Buscar persona por nombre o apellido..."
                className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white pl-9 pr-3 text-[16px] sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725]"
              />
            </div>

            {asignandoTarget.ministerioId ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4E4B45] dark:text-[#C8C4BC]">
                <input
                  type="checkbox"
                  checked={!soloDelMinisterio}
                  onChange={(e) => setSoloDelMinisterio(!e.target.checked)}
                  className="h-4 w-4 accent-[#005A70]"
                />
                <span>Buscar en toda la iglesia</span>
              </label>
            ) : null}

            <ul className="max-h-64 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
              {personasFiltradas.length === 0 ? (
                <li className="px-3 py-4 text-center text-xs text-[#6E6B63]">
                  Sin resultados. Probá destildar el filtro de ministerio.
                </li>
              ) : (
                personasFiltradas.map((p) => {
                  const yaAsignada = asignadosEnTareaActual.has(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        disabled={
                          yaAsignada ||
                          (asignandoTarget.esPuntual &&
                            rolPuntualInput.trim().length < 2)
                        }
                        onClick={() =>
                          encolarAsignacion({
                            persona: p,
                            rolTurno: asignandoTarget.esPuntual
                              ? rolPuntualInput.trim()
                              : asignandoTarget.rolTurno,
                            grupoTareasId: asignandoTarget.grupoTareasId,
                            tareaPlantillaId: asignandoTarget.tareaPlantillaId,
                            notas: notaTurnoInput.trim() || null,
                            ignorarConflictoHorario: false,
                            cerrarSheetAlAsignar: !esMultiCupo
                          })
                        }
                        className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 text-left text-sm transition hover:bg-[#F7F5F0] disabled:opacity-60 dark:hover:bg-[#242725]"
                      >
                        <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {p.nombreCompleto}
                        </span>
                        {yaAsignada ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#156A3B] dark:text-[#6EE7A0]">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Asignado
                          </span>
                        ) : (
                          <span className="shrink-0 text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                            Asignar
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>

            {esMultiCupo ? (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setAsignandoTarget(null)}
                  className="min-h-[40px] rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white hover:bg-[#004657]"
                >
                  Listo
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </BottomSheet>

      {/* Bottom Sheet sumar grupo puntual */}
      <BottomSheet
        open={sheetSumarGrupo}
        title="Sumar grupo a esta fecha"
        subtitle="Solo afecta a esta reunión puntual"
        onClose={() => setSheetSumarGrupo(false)}
      >
        {gruposParaSumar.length === 0 ? (
          <p className="py-4 text-center text-sm text-[#6E6B63]">
            Todos los grupos activos ya están incluidos en esta fecha.
          </p>
        ) : (
          <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
            {gruposParaSumar.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  onClick={() => void handleSumarGrupo(g.id)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3.5 text-left text-sm hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                >
                  <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {g.nombre}
                  </span>
                  <span className="text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                    Sumar
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </BottomSheet>

      {/* Toast flotante (cero layout shift) */}
      {toastMsg ? (
        <div
          role={toastMsg.tipo === "error" ? "alert" : "status"}
          className={`fixed bottom-20 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-lg sm:bottom-6 ${
            toastMsg.tipo === "error"
              ? "border-[#F4C2C2] bg-[#FDECEC] text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
              : "border-[#BFE0E5] bg-[#E6F2F4] text-[#004657] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
          }`}
        >
          {toastMsg.texto}
        </div>
      ) : null}
    </div>
  );
}
