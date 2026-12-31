"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CronogramaActividadDto,
  GrupoTareasTurnoDto,
  MinisterioWebItemDto,
  RolSistema,
  TareaRutinaConfigItemDto
} from "../../shared/contracts";
import {
  samiOptimisticQueue,
  useOptimisticQueueStatus
} from "../../shared/query/optimistic-serial-queue";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { useAuth } from "../auth/AuthContext";

const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const QUEUE_SCOPE = "plantillas";

function SyncStatusPill({
  status
}: {
  status: "idle" | "saving" | "saved";
}) {
  if (status === "saving") {
    return (
      <span
        aria-live="polite"
        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005A70] dark:text-[#7DD3DF]" />
        <span>Guardando...</span>
      </span>
    );
  }
  if (status === "saved") {
    return (
      <span
        aria-live="polite"
        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-[#BBE0C9] bg-[#E6F4EC] px-2.5 text-xs font-medium text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Sincronizado</span>
      </span>
    );
  }
  return <span className="h-7 w-px shrink-0 opacity-0" aria-hidden="true" />;
}

export function PlantillasTurnosView() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const esAdminPastor =
    usuario?.rol === RolSistema.ADMIN_PASTOR || usuario?.esSuperAdmin === true;

  const { status: syncStatus } = useOptimisticQueueStatus(QUEUE_SCOPE);
  const [toastError, setToastError] = useState<string | null>(null);

  // Form crear grupo (compacto / plegable)
  const [formNuevoAbierto, setFormNuevoAbierto] = useState(false);
  const [nuevoGrupoNombre, setNuevoGrupoNombre] = useState("");
  const [nuevoGrupoMinId, setNuevoGrupoMinId] = useState("");
  const [nuevoGrupoDesc, setNuevoGrupoDesc] = useState("");

  // Búsqueda y acordeones escalables (grupos y rutinas fijas)
  const [busquedaGrupos, setBusquedaGrupos] = useState("");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [groupsInitDone, setGroupsInitDone] = useState(false);
  const [expandedRutinas, setExpandedRutinas] = useState<Record<string, boolean>>({});
  const [rutinasInitDone, setRutinasInitDone] = useState(false);

  // Form nueva tarea por grupo (mantiene foco y cupo elegido)
  const [nuevaTareaNombre, setNuevaTareaNombre] = useState<
    Record<string, string>
  >({});
  const [nuevaTareaModoCupo, setNuevaTareaModoCupo] = useState<
    Record<string, "1" | "MAX" | "ILIMITADO">
  >({});
  const [nuevaTareaCupoMax, setNuevaTareaCupoMax] = useState<
    Record<string, string>
  >({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Personalizador de tareas por rutina fija (desktop inline / mobile BottomSheet)
  const [personalizando, setPersonalizando] = useState<{
    cronogramaId: string;
    cronogramaTitulo: string;
    grupoId: string;
  } | null>(null);
  const [cupoExpandidoId, setCupoExpandidoId] = useState<string | null>(null);

  const { data: grupos = [], isLoading: cargandoGrupos } = useQuery({
    queryKey: samiQueryKeys.plantillasTurnos(),
    queryFn: () => samiWebApi.listarPlantillasTurnos()
  });

  const { data: ministeriosData } = useQuery({
    queryKey: samiQueryKeys.ministeriosLista(),
    queryFn: () => samiWebApi.listarMinisterios()
  });

  const { data: agendaData } = useQuery({
    queryKey: ["agenda", "calendario", "plantillas-rutinas"],
    queryFn: () => {
      const hoy = new Date();
      const desde = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-01`;
      const hasta = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-28`;
      return samiWebApi.obtenerCalendarioAgenda({ desde, hasta });
    }
  });

  const ministerios: MinisterioWebItemDto[] = ministeriosData?.items ?? [];
  const rutinasFijas: CronogramaActividadDto[] = agendaData?.cronogramas ?? [];

  // Estado inicial inteligente: <= 2 grupos abiertos, >= 3 colapsados por defecto
  useEffect(() => {
    if (cargandoGrupos || groupsInitDone) return;
    if (grupos.length === 0) {
      setFormNuevoAbierto(true);
      setExpandedGroups({});
    } else if (grupos.length <= 2) {
      const next: Record<string, boolean> = {};
      for (const g of grupos) next[g.id] = true;
      setExpandedGroups(next);
    } else {
      setExpandedGroups({});
    }
    setGroupsInitDone(true);
  }, [cargandoGrupos, grupos, groupsInitDone]);

  const rutinasVisibles = useMemo(() => {
    return rutinasFijas
      .map((c) => ({
        cronograma: c,
        gruposEnRutina: esAdminPastor
          ? grupos
          : grupos.filter(
              (g) =>
                g.puedeEditarPlantilla &&
                g.cronogramasSuscriptosIds.includes(c.id)
            )
      }))
      .filter((r) => r.gruposEnRutina.length > 0);
  }, [rutinasFijas, grupos, esAdminPastor]);

  useEffect(() => {
    if (rutinasInitDone || rutinasVisibles.length === 0) return;
    if (rutinasVisibles.length <= 2) {
      const next: Record<string, boolean> = {};
      for (const r of rutinasVisibles) next[r.cronograma.id] = true;
      setExpandedRutinas(next);
    } else {
      setExpandedRutinas({});
    }
    setRutinasInitDone(true);
  }, [rutinasVisibles, rutinasInitDone]);

  const gruposFiltrados = useMemo(() => {
    const q = busquedaGrupos.trim();
    if (!q) return grupos;
    return grupos.filter(
      (g) =>
        coincideTextoNormalizado(g.nombre, q) ||
        coincideTextoNormalizado(g.ministerio?.nombre ?? "", q) ||
        g.tareas.some((t) => coincideTextoNormalizado(t.nombre, q))
    );
  }, [grupos, busquedaGrupos]);

  const todosGruposExpandidos =
    gruposFiltrados.length > 0 &&
    gruposFiltrados.every((g) => Boolean(expandedGroups[g.id]));

  const todasRutinasExpandidas =
    rutinasVisibles.length > 0 &&
    rutinasVisibles.every((r) => Boolean(expandedRutinas[r.cronograma.id]));

  const mostrarError = (err: unknown, fallback: string) => {
    const msg = err instanceof ApiClientError ? err.message : fallback;
    setToastError(msg);
    setTimeout(() => {
      setToastError((curr) => (curr === msg ? null : curr));
    }, 5000);
  };

  const invalidarCuandoDrene = () => {
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.plantillasTurnos()
    });
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.detalleTurnosRoot()
    });
  };

  function handleCrearGrupo(e: FormEvent) {
    e.preventDefault();
    const nombre = nuevoGrupoNombre.trim();
    if (nombre.length < 2) {
      mostrarError(
        null,
        "Ingresá un nombre válido para el grupo (mín. 2 caracteres)."
      );
      return;
    }
    const minId = nuevoGrupoMinId || null;
    const minMeta = ministerios.find((m) => m.id === minId) ?? null;
    const desc = nuevoGrupoDesc.trim() || null;
    const tempId = `tmp-group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // 0 ms optimistic insert
    const prevSnapshot = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) => [
        ...old,
        {
          id: tempId,
          nombre,
          descripcion: desc,
          colorHex: minMeta?.colorAcento ?? "#005A70",
          orden: old.length,
          activo: true,
          ministerioId: minId,
          ministerio: minMeta
            ? {
                id: minMeta.id,
                nombre: minMeta.nombre,
                colorHex: minMeta.colorAcento ?? "#005A70"
              }
            : null,
          tareas: [],
          cronogramasSuscriptosIds: [],
          cronogramasSuscriptosConfigs: {},
          puedeEditarPlantilla: true,
          puedeGestionarTurnos: true
        }
      ]
    );
    setNuevoGrupoNombre("");
    setNuevoGrupoMinId("");
    setNuevoGrupoDesc("");
    setFormNuevoAbierto(false);
    setExpandedGroups((curr) => ({ ...curr, [tempId]: true }));

    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const real = await samiWebApi.crearGrupoTareasTurno({
          nombre,
          descripcion: desc,
          ministerioId: minId
        });
        ctx.registerId(tempId, real.id);
        return real;
      },
      onSuccess: (real) => {
        queryClient.setQueryData<GrupoTareasTurnoDto[]>(
          samiQueryKeys.plantillasTurnos(),
          (old = []) => old.map((g) => (g.id === tempId ? real : g))
        );
        setExpandedGroups((curr) => {
          const next = { ...curr, [real.id]: true };
          delete next[tempId];
          return next;
        });
      },
      onError: (err) => {
        if (prevSnapshot) {
          queryClient.setQueryData(
            samiQueryKeys.plantillasTurnos(),
            prevSnapshot
          );
        }
        mostrarError(err, "No pudimos crear el grupo.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function handleEliminarGrupo(grupoId: string) {
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) => old.filter((g) => g.id !== grupoId)
    );
    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const resolvedId = ctx.resolveId(grupoId);
        return samiWebApi.eliminarGrupoTareasTurno(resolvedId);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos eliminar el grupo.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function handleAgregarTarea(e: FormEvent, grupoId: string) {
    e.preventDefault();
    const nombre = (nuevaTareaNombre[grupoId] ?? "").trim();
    if (nombre.length < 2) {
      mostrarError(null, "Indicá el nombre de la tarea.");
      return;
    }
    const modo = nuevaTareaModoCupo[grupoId] ?? "1";
    const cupoMaximo =
      modo === "1"
        ? 1
        : modo === "ILIMITADO"
          ? null
          : Math.max(1, Math.min(30, Number(nuevaTareaCupoMax[grupoId] || 2)));

    const tempTaskId = `tmp-task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );

    // 0 ms insert, limpia input y preserva foco + cupo elegido
    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) =>
        old.map((g) =>
          g.id === grupoId
            ? {
                ...g,
                tareas: [
                  ...g.tareas,
                  {
                    id: tempTaskId,
                    grupoTareasId: grupoId,
                    nombre,
                    cupoMaximo,
                    orden: g.tareas.length,
                    activa: true
                  }
                ]
              }
            : g
        )
    );
    setNuevaTareaNombre((prevMap) => ({ ...prevMap, [grupoId]: "" }));
    inputRefs.current[grupoId]?.focus();

    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const realGrupoId = ctx.resolveId(grupoId);
        const created = await samiWebApi.crearTareaTurnoPlantilla(realGrupoId, {
          nombre,
          cupoMaximo
        });
        ctx.registerId(tempTaskId, created.id);
        return created;
      },
      onSuccess: (created) => {
        queryClient.setQueryData<GrupoTareasTurnoDto[]>(
          samiQueryKeys.plantillasTurnos(),
          (old = []) =>
            old.map((g) => ({
              ...g,
              tareas: g.tareas.map((t) => (t.id === tempTaskId ? created : t))
            }))
        );
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos agregar la tarea.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function handleEliminarTarea(grupoId: string, tareaId: string) {
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) =>
        old.map((g) =>
          g.id === grupoId
            ? { ...g, tareas: g.tareas.filter((t) => t.id !== tareaId) }
            : g
        )
    );

    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const realGrupoId = ctx.resolveId(grupoId);
        const realTareaId = ctx.resolveId(tareaId);
        return samiWebApi.eliminarTareaTurnoPlantilla(realGrupoId, realTareaId);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos quitar la tarea.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function moverOrden(grupo: GrupoTareasTurnoDto, idx: number, dir: -1 | 1) {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= grupo.tareas.length) return;
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    const reordenadas = [...grupo.tareas];
    const [moved] = reordenadas.splice(idx, 1);
    reordenadas.splice(targetIdx, 0, moved!);
    const conOrden = reordenadas.map((t, i) => ({ ...t, orden: i }));

    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) =>
        old.map((g) => (g.id === grupo.id ? { ...g, tareas: conOrden } : g))
    );

    const a = conOrden[idx]!;
    const b = conOrden[targetIdx]!;
    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const realGrupoId = ctx.resolveId(grupo.id);
        await Promise.all([
          samiWebApi.actualizarTareaTurnoPlantilla(
            realGrupoId,
            ctx.resolveId(a.id),
            { orden: a.orden }
          ),
          samiWebApi.actualizarTareaTurnoPlantilla(
            realGrupoId,
            ctx.resolveId(b.id),
            { orden: b.orden }
          )
        ]);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos reordenar las tareas.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function toggleSuscripcion(cronogramaId: string, grupoId: string) {
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    const actuales = grupos
      .filter((g) => g.cronogramasSuscriptosIds.includes(cronogramaId))
      .map((g) => g.id);
    const next = actuales.includes(grupoId)
      ? actuales.filter((id) => id !== grupoId)
      : [...actuales, grupoId];
    const setIds = new Set(next);

    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) =>
        old.map((g) => {
          const ya = g.cronogramasSuscriptosIds.includes(cronogramaId);
          const debe = setIds.has(g.id);
          if (ya === debe) return g;
          return {
            ...g,
            cronogramasSuscriptosIds: debe
              ? [...g.cronogramasSuscriptosIds, cronogramaId]
              : g.cronogramasSuscriptosIds.filter((id) => id !== cronogramaId)
          };
        })
    );

    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const resolved = next.map((id) => ctx.resolveId(id));
        return samiWebApi.suscribirGruposCronograma(cronogramaId, resolved);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos actualizar la suscripción de la rutina.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function guardarConfigTareaEnRutina(
    cronogramaId: string,
    grupo: GrupoTareasTurnoDto,
    tareaId: string,
    parcial: { habilitada?: boolean; cupoMaximoOverride?: number | null }
  ) {
    const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos()
    );
    const configsActuales: TareaRutinaConfigItemDto[] =
      grupo.cronogramasSuscriptosConfigs?.[cronogramaId] ?? [];
    const cfgMap = new Map(configsActuales.map((c) => [c.tareaPlantillaId, c]));
    const existing = cfgMap.get(tareaId) ?? {
      tareaPlantillaId: tareaId,
      habilitada: true,
      cupoMaximoOverride: null
    };
    const nextItem: TareaRutinaConfigItemDto = {
      tareaPlantillaId: tareaId,
      habilitada: parcial.habilitada ?? existing.habilitada,
      cupoMaximoOverride:
        parcial.cupoMaximoOverride !== undefined
          ? parcial.cupoMaximoOverride
          : existing.cupoMaximoOverride
    };
    cfgMap.set(tareaId, nextItem);
    const nextConfigs = Array.from(cfgMap.values());

    queryClient.setQueryData<GrupoTareasTurnoDto[]>(
      samiQueryKeys.plantillasTurnos(),
      (old = []) =>
        old.map((g) =>
          g.id === grupo.id
            ? {
                ...g,
                cronogramasSuscriptosConfigs: {
                  ...(g.cronogramasSuscriptosConfigs ?? {}),
                  [cronogramaId]: nextConfigs
                }
              }
            : g
        )
    );

    samiOptimisticQueue.enqueue(QUEUE_SCOPE, {
      task: async (ctx) => {
        const realGrupoId = ctx.resolveId(grupo.id);
        const realPayload = nextConfigs.map((c) => ({
          ...c,
          tareaPlantillaId: ctx.resolveId(c.tareaPlantillaId)
        }));
        return samiWebApi.configurarTareasRutina(
          cronogramaId,
          realGrupoId,
          realPayload
        );
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), prev);
        mostrarError(err, "No pudimos guardar la personalización de esta rutina.");
      },
      onSettledAll: invalidarCuandoDrene
    });
  }

  function calcularResumenRutina(
    grupo: GrupoTareasTurnoDto,
    cronogramaId: string
  ) {
    const total = grupo.tareas.length;
    const cfgs = grupo.cronogramasSuscriptosConfigs?.[cronogramaId] ?? [];
    const cfgMap = new Map(cfgs.map((c) => [c.tareaPlantillaId, c]));
    let activas = 0;
    let modificadas = 0;
    for (const t of grupo.tareas) {
      const cfg = cfgMap.get(t.id);
      if (!cfg || cfg.habilitada !== false) {
        activas += 1;
        if (cfg && cfg.cupoMaximoOverride !== null) modificadas += 1;
      } else {
        modificadas += 1;
      }
    }
    return { activas, total, personalizada: modificadas > 0 };
  }

  const grupoPersonalizando = personalizando
    ? grupos.find((g) => g.id === personalizando.grupoId) ?? null
    : null;

  const mostrarBloqueRutinas =
    rutinasFijas.length > 0 &&
    grupos.some(
      (g) => esAdminPastor || (g.puedeEditarPlantilla && g.cronogramasSuscriptosIds.length > 0)
    );

  return (
    <div className="space-y-6 pb-10">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/agenda"
            className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Volver a Agenda</span>
          </Link>
          <SyncStatusPill status={syncStatus} />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#1C1B18] sm:text-2xl dark:text-[#F3F2EE]">
              Plantillas de Turnos
            </h1>
            <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              Configurá los grupos de tareas repetitivas por ministerio y
              personalizá qué puestos se usan en cada rutina del calendario.
            </p>
          </div>
          {esAdminPastor ? (
            <button
              type="button"
              onClick={() => setFormNuevoAbierto((v) => !v)}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
            >
              {formNuevoAbierto ? (
                <>
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Cerrar</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Nuevo grupo</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </header>

      {/* Crear grupo (plegable, solo ADMIN_PASTOR) */}
      {esAdminPastor && formNuevoAbierto ? (
        <form
          onSubmit={handleCrearGrupo}
          className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            <Plus
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <span>Nuevo grupo de tareas</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <input
              type="text"
              value={nuevoGrupoNombre}
              onChange={(e) => setNuevoGrupoNombre(e.target.value)}
              placeholder="Ej. Multimedia, Alabanza, Ujieres..."
              maxLength={100}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            <select
              value={nuevoGrupoMinId}
              onChange={(e) => setNuevoGrupoMinId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Sin ministerio dueño (solo Pastores)</option>
              {ministerios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={nuevoGrupoDesc}
              onChange={(e) => setNuevoGrupoDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              maxLength={200}
              className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Crear grupo</span>
            </button>
          </div>
        </form>
      ) : null}

      {/* Listado de grupos y tareas */}
      {cargandoGrupos ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : grupos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/60 px-6 py-10 text-center dark:border-[#3A3E3C] dark:bg-[#242725]/40">
          <Users className="mx-auto h-6 w-6 text-[#6E6B63]" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            Todavía no hay grupos de tareas configurados
          </p>
          <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            {esAdminPastor
              ? "Creá el primer grupo arriba (por ejemplo: Multimedia, Alabanza o Ujieres) y cargá sus puestos repetitivos."
              : "Un Pastor o Administrador puede crear los grupos de tareas desde esta pantalla."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Barra superior de control: contador, buscador (si > 4) y Expandir/Colapsar todos */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Grupos de tareas ({grupos.length})
              </h2>
              {grupos.length > 4 ? (
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#78746C]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={busquedaGrupos}
                    onChange={(e) => setBusquedaGrupos(e.target.value)}
                    placeholder="Filtrar grupo o puesto..."
                    className="min-h-[38px] w-52 rounded-xl border border-[#DCD8CE] bg-white pl-8 pr-7 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-xs dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  {busquedaGrupos ? (
                    <button
                      type="button"
                      onClick={() => setBusquedaGrupos("")}
                      aria-label="Limpiar filtro de grupos"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#78746C]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => {
                if (todosGruposExpandidos) {
                  setExpandedGroups({});
                } else {
                  const next: Record<string, boolean> = {};
                  for (const g of gruposFiltrados) next[g.id] = true;
                  setExpandedGroups(next);
                }
              }}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
            >
              <span>
                {todosGruposExpandidos ? "Colapsar todos" : "Expandir todos"}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          {gruposFiltrados.map((g) => {
            const acento = g.colorHex || g.ministerio?.colorHex || "#005A70";
            const modoCupo = nuevaTareaModoCupo[g.id] ?? "1";
            const abierto = Boolean(expandedGroups[g.id]);
            return (
              <section
                key={g.id}
                className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={abierto}
                  onClick={() =>
                    setExpandedGroups((prev) => ({
                      ...prev,
                      [g.id]: !abierto
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedGroups((prev) => ({
                        ...prev,
                        [g.id]: !abierto
                      }));
                    }
                  }}
                  className="flex min-h-[58px] cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: acento }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {g.nombre}
                        </h3>
                        {g.ministerio ? (
                          <span className="truncate rounded-md bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#4E4B45] dark:bg-[#2B2E2C] dark:text-[#D1CEC7]">
                            {g.ministerio.nombre}
                          </span>
                        ) : null}
                      </div>
                      {abierto && g.descripcion ? (
                        <p className="mt-0.5 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {g.descripcion}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]">
                      {g.tareas.length}{" "}
                      {g.tareas.length === 1 ? "puesto" : "puestos"}
                    </span>
                    {esAdminPastor ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEliminarGrupo(g.id);
                        }}
                        aria-label={`Eliminar grupo ${g.nombre}`}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] hover:border-[#F4C2C2] hover:bg-[#FDECEC] hover:text-[#A82020] dark:border-[#3A3E3C] dark:hover:bg-[#2E1616] dark:hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                    <ChevronDown
                      className={`h-4 w-4 text-[#6E6B63] transition-transform ${
                        abierto ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {abierto ? (
                  <div className="space-y-3 border-t border-[#EFECE6] px-4 pb-4 pt-3 dark:border-[#2B2E2C]">
                  {/* Tareas del grupo */}
                  {g.tareas.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#E6E3DC] px-3 py-3 text-xs text-[#6E6B63] dark:border-[#2B2E2C] dark:text-[#9E9B93]">
                      Sin tareas cargadas todavía.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                      {g.tareas.map((t, idx) => (
                        <li
                          key={t.id}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                              {t.nombre}
                            </p>
                            <p className="text-[11px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                              {t.cupoMaximo === null
                                ? "Múltiple (sin límite)"
                                : t.cupoMaximo === 1
                                  ? "1 persona"
                                  : `Hasta ${t.cupoMaximo} personas`}
                            </p>
                          </div>
                          {g.puedeEditarPlantilla ? (
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moverOrden(g, idx, -1)}
                                aria-label={`Subir ${t.nombre}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] disabled:opacity-30 dark:border-[#3A3E3C]"
                              >
                                <ArrowUp
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                disabled={idx === g.tareas.length - 1}
                                onClick={() => moverOrden(g, idx, 1)}
                                aria-label={`Bajar ${t.nombre}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] disabled:opacity-30 dark:border-[#3A3E3C]"
                              >
                                <ArrowDown
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEliminarTarea(g.id, t.id)}
                                aria-label={`Quitar ${t.nombre}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] hover:bg-[#FDECEC] hover:text-[#A82020] dark:border-[#3A3E3C]"
                              >
                                <Trash2
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}

                {/* Alta ultrarrápida 0 ms (Enter agrega y mantiene foco) */}
                {g.puedeEditarPlantilla ? (
                  <form
                    onSubmit={(e) => handleAgregarTarea(e, g.id)}
                    className="space-y-2 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]"
                  >
                    <input
                      ref={(el) => {
                        inputRefs.current[g.id] = el;
                      }}
                      type="text"
                      value={nuevaTareaNombre[g.id] ?? ""}
                      onChange={(e) =>
                        setNuevaTareaNombre((prev) => ({
                          ...prev,
                          [g.id]: e.target.value
                        }))
                      }
                      placeholder="Nueva tarea (ej. Consola, Voces, Compu 1...)"
                      className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={modoCupo}
                        onChange={(e) =>
                          setNuevaTareaModoCupo((prev) => ({
                            ...prev,
                            [g.id]: e.target.value as "1" | "MAX" | "ILIMITADO"
                          }))
                        }
                        className="min-h-[40px] flex-1 rounded-xl border border-[#DCD8CE] bg-white px-2.5 text-[16px] text-[#1C1B18] sm:text-xs dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <option value="1">Cupo: 1 persona</option>
                        <option value="MAX">Cupo: múltiple (con tope)</option>
                        <option value="ILIMITADO">
                          Cupo: múltiple (sin límite)
                        </option>
                      </select>
                      {modoCupo === "MAX" ? (
                        <input
                          type="number"
                          min={2}
                          max={30}
                          value={nuevaTareaCupoMax[g.id] ?? "4"}
                          onChange={(e) =>
                            setNuevaTareaCupoMax((prev) => ({
                              ...prev,
                              [g.id]: e.target.value
                            }))
                          }
                          aria-label="Cupo máximo"
                          className="min-h-[40px] w-20 rounded-xl border border-[#DCD8CE] bg-white px-2.5 text-[16px] tabular-nums sm:text-xs dark:border-[#3A3E3C] dark:bg-[#242725]"
                        />
                      ) : null}
                      <button
                        type="submit"
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657]"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </form>
                ) : null}
                  </div>
                ) : null}
              </section>
            );
          })}
          </div>
        </div>
      )}

      {/* Suscripción y personalización de tareas por rutina fija (Acordeones escalables) */}
      {mostrarBloqueRutinas ? (
        <section className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock
                className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Grupos suscriptos a rutinas fijas
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                if (todasRutinasExpandidas) {
                  setExpandedRutinas({});
                } else {
                  const next: Record<string, boolean> = {};
                  for (const r of rutinasVisibles) next[r.cronograma.id] = true;
                  setExpandedRutinas(next);
                }
              }}
              className="inline-flex min-h-[34px] items-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#67C6D4]"
            >
              {todasRutinasExpandidas ? "Colapsar rutinas" : "Expandir rutinas"}
            </button>
          </div>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            {esAdminPastor
              ? "Tildá qué grupos participan en cada rutina y usá «Personalizar» para desactivar puestos o ajustar cupos en una fecha específica (ej. menos puestos el miércoles)."
              : "Podés personalizar qué tareas de tu ministerio aplican en cada rutina fija donde ya participa."}
          </p>

          <div className="divide-y divide-[#EFECE6] overflow-hidden rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
            {rutinasVisibles.map(({ cronograma: c, gruposEnRutina }) => {
              const abierta = Boolean(expandedRutinas[c.id]);
              const suscriptosEnRutina = gruposEnRutina.filter((g) =>
                g.cronogramasSuscriptosIds.includes(c.id)
              );
              const totalPuestosActivos = suscriptosEnRutina.reduce(
                (acc, g) => acc + calcularResumenRutina(g, c.id).activas,
                0
              );

              return (
                <div key={c.id}>
                  <button
                    type="button"
                    aria-expanded={abierta}
                    onClick={() =>
                      setExpandedRutinas((prev) => ({
                        ...prev,
                        [c.id]: !abierta
                      }))
                    }
                    className="flex min-h-[56px] w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {c.titulo}
                      </p>
                      <p className="mt-0.5 truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {DIAS_CORTO[c.diaSemana] ?? ""} {c.horaInicio} hs ·{" "}
                        {suscriptosEnRutina.length}{" "}
                        {suscriptosEnRutina.length === 1
                          ? "grupo suscripto"
                          : "grupos suscriptos"}{" "}
                        · {totalPuestosActivos}{" "}
                        {totalPuestosActivos === 1
                          ? "puesto activo"
                          : "puestos activos"}
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#6E6B63] transition-transform ${
                        abierta ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {abierta ? (
                    <div className="grid grid-cols-1 gap-2 border-t border-[#EFECE6] bg-[#FAF8F4]/50 p-3 sm:grid-cols-2 dark:border-[#2B2E2C] dark:bg-[#141514]/40">
                      {gruposEnRutina.map((g) => {
                        const marcado = g.cronogramasSuscriptosIds.includes(c.id);
                        const res = calcularResumenRutina(g, c.id);
                        const acento =
                          g.colorHex || g.ministerio?.colorHex || "#005A70";
                        return (
                          <div
                            key={g.id}
                            className={`flex min-h-[46px] flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                              marcado
                                ? "border-[#005A70]/45 bg-[#E6F2F4]/60 text-[#004657] dark:border-[#67C6D4]/45 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                                : "border-[#E6E3DC] bg-white text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              {esAdminPastor ? (
                                <label className="inline-flex min-w-0 cursor-pointer items-center gap-2">
                                  <input
                                    type="checkbox"
                                    checked={marcado}
                                    onChange={() => toggleSuscripcion(c.id, g.id)}
                                    className="h-4 w-4 shrink-0 accent-[#005A70]"
                                  />
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: acento }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate font-semibold">
                                    {g.nombre}
                                  </span>
                                </label>
                              ) : (
                                <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: acento }}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{g.nombre}</span>
                                </span>
                              )}
                            </div>

                            {marcado && g.tareas.length > 0 ? (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                    res.personalizada
                                      ? "bg-[#005A70] text-white dark:bg-[#67C6D4] dark:text-[#0F2A30]"
                                      : "bg-white/85 text-[#4E4B45] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                                  }`}
                                >
                                  {res.personalizada
                                    ? `${res.activas} de ${res.total} puestos`
                                    : `Todas (${res.total}/${res.total})`}
                                </span>
                                {g.puedeEditarPlantilla ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCupoExpandidoId(null);
                                      setPersonalizando({
                                        cronogramaId: c.id,
                                        cronogramaTitulo: c.titulo,
                                        grupoId: g.id
                                      });
                                    }}
                                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#005A70]/30 bg-white px-2 text-[11px] font-semibold text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#67C6D4]/30 dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
                                  >
                                    <SlidersHorizontal
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                    <span>Personalizar</span>
                                  </button>
                                ) : null}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Bottom Sheet para personalizar tareas y cupos en una rutina puntual */}
      <BottomSheet
        open={Boolean(personalizando && grupoPersonalizando)}
        title={
          grupoPersonalizando
            ? `Personalizar ${grupoPersonalizando.nombre}`
            : "Personalizar tareas"
        }
        subtitle={personalizando?.cronogramaTitulo}
        onClose={() => setPersonalizando(null)}
      >
        {personalizando && grupoPersonalizando ? (
          <div className="space-y-2.5">
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Tocá cada puesto para activarlo o excluirlo únicamente en{" "}
              <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                {personalizando.cronogramaTitulo}
              </strong>
              . Los cambios se aplican al instante.
            </p>
            <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
              {grupoPersonalizando.tareas.map((t) => {
                const cfg = (
                  grupoPersonalizando.cronogramasSuscriptosConfigs?.[
                    personalizando.cronogramaId
                  ] ?? []
                ).find((c) => c.tareaPlantillaId === t.id);
                const habilitada = cfg ? cfg.habilitada : true;
                const override = cfg?.cupoMaximoOverride ?? null;
                const mostrarCupo = cupoExpandidoId === t.id;

                return (
                  <li key={t.id} className="space-y-2 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          guardarConfigTareaEnRutina(
                            personalizando.cronogramaId,
                            grupoPersonalizando,
                            t.id,
                            { habilitada: !habilitada }
                          )
                        }
                        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                            habilitada
                              ? "border-[#005A70] bg-[#005A70] text-white"
                              : "border-[#DCD8CE] bg-[#F7F5F0] text-transparent dark:border-[#3A3E3C] dark:bg-[#242725]"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`truncate text-sm font-semibold ${
                              habilitada
                                ? "text-[#1C1B18] dark:text-[#F3F2EE]"
                                : "text-[#9A958C] line-through dark:text-[#6E6B63]"
                            }`}
                          >
                            {t.nombre}
                          </p>
                          <p className="text-[11px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                            {habilitada
                              ? override !== null
                                ? `Cupo rutina: ${override} (base: ${t.cupoMaximo ?? "∞"})`
                                : `Activa · ${t.cupoMaximo === null ? "Sin límite" : `${t.cupoMaximo} pers.`}`
                              : "Excluida en esta rutina"}
                          </p>
                        </div>
                      </button>

                      {habilitada ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCupoExpandidoId(mostrarCupo ? null : t.id)
                          }
                          className="min-h-[36px] shrink-0 rounded-lg border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-[11px] font-semibold text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
                        >
                          Cupo
                        </button>
                      ) : null}
                    </div>

                    {habilitada && mostrarCupo ? (
                      <div className="flex flex-wrap gap-1.5 pl-8">
                        {(
                          [
                            ["HEREDAR", "Heredar", null],
                            ["1", "1", 1],
                            ["2", "2", 2],
                            ["3", "3", 3],
                            ["4", "4", 4]
                          ] as const
                        ).map(([key, label, val]) => {
                          const activo =
                            val === null ? override === null : override === val;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() =>
                                guardarConfigTareaEnRutina(
                                  personalizando.cronogramaId,
                                  grupoPersonalizando,
                                  t.id,
                                  { cupoMaximoOverride: val }
                                )
                              }
                              className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold tabular-nums transition ${
                                activo
                                  ? "border-[#005A70] bg-[#005A70] text-white"
                                  : "border-[#E6E3DC] bg-white text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#D1CEC7]"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}
      </BottomSheet>

      {/* Toast flotante de error (cero salto vertical de layout) */}
      {toastError ? (
        <div
          role="alert"
          className="fixed bottom-20 right-4 z-50 max-w-sm rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#991B1B] shadow-lg sm:bottom-6 dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
        >
          {toastError}
        </div>
      ) : null}
    </div>
  );
}
