"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Plus,
  Search,
  Settings2,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConflictoHorarioTurnoDto,
  EventoTurnosMinisterioResumenDto,
  MinisterioTurnosResumenResponseDto,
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
import { useAuth } from "../auth/AuthContext";

type VistaTurnosMin = "fechas" | "carga";
type RangoPreset = "4sem" | "6sem" | "8sem" | "mes";
type FiltroCargaPersona = "TODOS" | "CON_TURNOS" | "SIN_TURNOS" | "PENDIENTES";

function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function calcularRango(preset: RangoPreset): { desde: string; hasta: string } {
  const hoy = new Date();
  if (preset === "mes") {
    const ini = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
    return { desde: formatYmd(ini), hasta: formatYmd(fin) };
  }
  const dias = preset === "4sem" ? 28 : preset === "8sem" ? 56 : 42;
  const fin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + dias);
  return { desde: formatYmd(hoy), hasta: formatYmd(fin) };
}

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
  return { diaSemana, diaNum: String(d ?? ""), mes };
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

function enlaceDetalleEvento(ev: {
  reunionAgendaId: string | null;
  cronogramaActividadId: string | null;
  fecha: string;
}): string | null {
  if (ev.reunionAgendaId) return `/agenda/reuniones/${ev.reunionAgendaId}`;
  if (ev.cronogramaActividadId) {
    return `/agenda/ocurrencia/${ev.cronogramaActividadId}/${ev.fecha}`;
  }
  return null;
}

function badgeCoberturaClass(ev: EventoTurnosMinisterioResumenDto): string {
  if (ev.rechazados > 0) {
    return "border-[#E9B8B0] bg-[#FDF1EE] text-[#9C3826] dark:border-[#5D2E27] dark:bg-[#2D1A17] dark:text-[#F6B4A7]";
  }
  if (ev.puestosTotales !== null && ev.puestosCubiertos >= ev.puestosTotales && ev.puestosTotales > 0) {
    return "border-[#BBE0C9] bg-[#E6F4EC] text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]";
  }
  return "border-[#F0D5A0] bg-[#FEF7E8] text-[#8F5608] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD34D]";
}

function recalcularEventoResumen(
  ev: EventoTurnosMinisterioResumenDto
): EventoTurnosMinisterioResumenDto {
  let puestosCubiertos = 0;
  let confirmados = 0;
  let pendientes = 0;
  let rechazados = 0;
  for (const g of ev.grupos) {
    for (const t of g.tareasEfectivas) {
      for (const a of t.asignaciones) {
        if (a.estado !== "RECHAZADO") puestosCubiertos += 1;
        if (a.estado === "CONFIRMADO") confirmados += 1;
        if (a.estado === "PENDIENTE") pendientes += 1;
        if (a.estado === "RECHAZADO") rechazados += 1;
      }
    }
  }
  return { ...ev, puestosCubiertos, confirmados, pendientes, rechazados };
}

export function MinisterioTurnosTab({
  ministerioId,
  ministerioNombre,
  colorAcento = "#005A70"
}: {
  ministerioId: string;
  ministerioNombre: string;
  colorAcento?: string;
}) {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const queueScope = `ministerio-turnos:${ministerioId}`;
  const { status: syncStatus } = useOptimisticQueueStatus(queueScope);

  const [vista, setVista] = useState<VistaTurnosMin>("fechas");
  const [rangoPreset, setRangoPreset] = useState<RangoPreset>("6sem");
  const { desde, hasta } = useMemo(
    () => calcularRango(rangoPreset),
    [rangoPreset]
  );

  const queryKey = samiQueryKeys.ministerioTurnosResumen(
    ministerioId,
    desde,
    hasta
  );

  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: () =>
      samiWebApi.obtenerTurnosResumenMinisterio(ministerioId, { desde, hasta }),
    staleTime: 30_000
  });

  // Estado acordeón de fechas (la próxima inmediata arranca abierta)
  const [expandedEventos, setExpandedEventos] = useState<Record<string, boolean>>({});
  const [initExpandedDone, setInitExpandedDone] = useState(false);

  useEffect(() => {
    setInitExpandedDone(false);
  }, [ministerioId, rangoPreset]);

  useEffect(() => {
    if (!data || initExpandedDone) return;
    if (data.eventos.length > 0) {
      setExpandedEventos({ [data.eventos[0]!.key]: true });
    } else {
      setExpandedEventos({});
    }
    setInitExpandedDone(true);
  }, [data, initExpandedDone]);

  // Estado vista Carga por Persona
  const [busquedaPersonaCarga, setBusquedaPersonaCarga] = useState("");
  const [filtroCarga, setFiltroCarga] = useState<FiltroCargaPersona>("TODOS");
  const [expandedPersonas, setExpandedPersonas] = useState<Record<string, boolean>>({});

  // Toast flotante (cero saltos de layout)
  const [toast, setToast] = useState<{
    tipo: "error" | "info";
    texto: string;
  } | null>(null);
  const mostrarToast = (tipo: "error" | "info", texto: string) => {
    setToast({ tipo, texto });
    setTimeout(() => {
      setToast((curr) => (curr?.texto === texto ? null : curr));
    }, 4500);
  };

  // BottomSheet asignación rápida 0 ms
  const [asignando, setAsignando] = useState<{
    evento: EventoTurnosMinisterioResumenDto;
    grupoTareasId: string;
    grupoNombre: string;
    tareaPlantillaId: string | null;
    rolTurno: string;
    cupoEfectivo: number | null;
  } | null>(null);
  const [busquedaPicker, setBusquedaPicker] = useState("");
  const [soloDelMinisterio, setSoloDelMinisterio] = useState(true);
  const [conflictoPendiente, setConflictoPendiente] = useState<{
    persona: PersonaListaItemDto;
    target: NonNullable<typeof asignando>;
    mensaje: string;
    conflictos: ConflictoHorarioTurnoDto[];
  } | null>(null);

  const { data: personasResp } = useQuery({
    queryKey: samiQueryKeys.personasLista("turnos-picker"),
    queryFn: () => samiWebApi.listarPersonas(),
    staleTime: 3 * 60_000,
    enabled: Boolean(asignando)
  });

  const personasPicker = useMemo(() => {
    const todas = (personasResp?.items ?? []).filter((p) => !p.enDisciplina);
    const base = soloDelMinisterio
      ? todas.filter((p) =>
          p.ministerios?.some((m) => m.ministerioId === ministerioId)
        )
      : todas;
    const ordenadas = [...base].sort((a, b) => {
      const aEn = a.ministerios?.some((m) => m.ministerioId === ministerioId) ? 0 : 1;
      const bEn = b.ministerios?.some((m) => m.ministerioId === ministerioId) ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
    });
    const q = busquedaPicker.trim();
    if (!q) return ordenadas.slice(0, 24);
    return ordenadas
      .filter((p) => coincideTextoNormalizado(p.nombreCompleto, q))
      .slice(0, 24);
  }, [personasResp, soloDelMinisterio, ministerioId, busquedaPicker]);

  const invalidarAlDrenar = () => {
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.ministerioTurnosResumenRoot(ministerioId)
    });
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.detalleTurnosRoot()
    });
    void queryClient.invalidateQueries({
      queryKey: samiQueryKeys.misProximosTurnosRoot()
    });
  };

  function encolarAsignacion(
    target: NonNullable<typeof asignando>,
    persona: PersonaListaItemDto,
    ignorarConflictoHorario = false
  ) {
    const evKey = target.evento.key;
    const tempId = `tmp-mt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tempTurno: TurnoReunionItemDto = {
      id: tempId,
      reunionAgendaId: target.evento.reunionAgendaId ?? "virtual",
      personaId: persona.id,
      grupoTareasId: target.grupoTareasId,
      tareaPlantillaId: target.tareaPlantillaId,
      nombre: persona.nombre,
      apellido: persona.apellido,
      nombreCompleto: persona.nombreCompleto,
      telefono: persona.telefono,
      avatarUrl: null,
      rolTurno: target.rolTurno,
      estado: "PENDIENTE",
      notas: null,
      motivoRechazo: null,
      confirmadoEn: null,
      asignadoPorNombre: usuario?.email ?? "Yo"
    };

    // Actualización optimista 0 ms
    queryClient.setQueryData<MinisterioTurnosResumenResponseDto>(
      queryKey,
      (old) => {
        if (!old) return old;
        return {
          ...old,
          eventos: old.eventos.map((ev) => {
            if (ev.key !== evKey) return ev;
            const nextGrupos = ev.grupos.map((g) => {
              if (g.grupoTareasId !== target.grupoTareasId) return g;
              return {
                ...g,
                tareasEfectivas: g.tareasEfectivas.map((t) =>
                  t.tareaPlantillaId === target.tareaPlantillaId &&
                  t.nombre === target.rolTurno
                    ? { ...t, asignaciones: [...t.asignaciones, tempTurno] }
                    : t
                )
              };
            });
            return recalcularEventoResumen({ ...ev, grupos: nextGrupos });
          })
        };
      }
    );

    if (target.cupoEfectivo === 1) {
      setAsignando(null);
      setBusquedaPicker("");
    }

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const ctxKey = `reu:${evKey}`;
        let reuId =
          ctx.getValue<string>(ctxKey) ??
          target.evento.reunionAgendaId ??
          null;
        if (!reuId && target.evento.cronogramaActividadId) {
          const mat = await samiWebApi.materializarOcurrenciaAgenda(
            target.evento.cronogramaActividadId,
            target.evento.fecha
          );
          reuId = mat.id;
          ctx.setValue(ctxKey, reuId);
        }
        if (!reuId) throw new Error("No se pudo obtener la reunión.");
        const creado = await samiWebApi.crearTurnoReunion(reuId, {
          personaId: persona.id,
          rolTurno: target.rolTurno,
          grupoTareasId: target.grupoTareasId,
          tareaPlantillaId: target.tareaPlantillaId,
          ignorarConflictoHorario
        });
        ctx.registerId(tempId, creado.id);
        return { creado, reuId };
      },
      onSuccess: ({ creado, reuId }) => {
        queryClient.setQueryData<MinisterioTurnosResumenResponseDto>(
          queryKey,
          (old) => {
            if (!old) return old;
            return {
              ...old,
              eventos: old.eventos.map((ev) => {
                if (ev.key !== evKey) return ev;
                return {
                  ...ev,
                  reunionAgendaId: ev.reunionAgendaId ?? reuId,
                  grupos: ev.grupos.map((g) => ({
                    ...g,
                    tareasEfectivas: g.tareasEfectivas.map((t) => ({
                      ...t,
                      asignaciones: t.asignaciones.map((a) =>
                        a.id === tempId ? creado : a
                      )
                    }))
                  }))
                };
              })
            };
          }
        );
      },
      onError: (err) => {
        // Revertir solo el chip fallido
        queryClient.setQueryData<MinisterioTurnosResumenResponseDto>(
          queryKey,
          (old) => {
            if (!old) return old;
            return {
              ...old,
              eventos: old.eventos.map((ev) => {
                if (ev.key !== evKey) return ev;
                return recalcularEventoResumen({
                  ...ev,
                  grupos: ev.grupos.map((g) => ({
                    ...g,
                    tareasEfectivas: g.tareasEfectivas.map((t) => ({
                      ...t,
                      asignaciones: t.asignaciones.filter((a) => a.id !== tempId)
                    }))
                  }))
                });
              })
            };
          }
        );

        if (err instanceof ApiClientError && err.statusCode === 409) {
          const payload = err.payload as
            | { code?: string; conflictos?: ConflictoHorarioTurnoDto[] }
            | undefined;
          if (payload?.code === "CONFLICTO_HORARIO_TURNO") {
            setConflictoPendiente({
              persona,
              target,
              mensaje: err.message,
              conflictos: payload.conflictos ?? []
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
      onSettledAll: invalidarAlDrenar
    });
  }

  function encolarQuitarTurno(
    ev: EventoTurnosMinisterioResumenDto,
    turno: TurnoReunionItemDto
  ) {
    const prev =
      queryClient.getQueryData<MinisterioTurnosResumenResponseDto>(queryKey);

    queryClient.setQueryData<MinisterioTurnosResumenResponseDto>(
      queryKey,
      (old) => {
        if (!old) return old;
        return {
          ...old,
          eventos: old.eventos.map((item) => {
            if (item.key !== ev.key) return item;
            return recalcularEventoResumen({
              ...item,
              grupos: item.grupos.map((g) => ({
                ...g,
                tareasEfectivas: g.tareasEfectivas.map((t) => ({
                  ...t,
                  asignaciones: t.asignaciones.filter((a) => a.id !== turno.id)
                }))
              }))
            });
          })
        };
      }
    );

    samiOptimisticQueue.enqueue(queueScope, {
      task: async (ctx) => {
        const reuId =
          ctx.getValue<string>(`reu:${ev.key}`) ?? ev.reunionAgendaId;
        if (!reuId) return;
        const realId = ctx.resolveId(turno.id);
        await samiWebApi.eliminarTurnoReunion(reuId, realId);
      },
      onError: (err) => {
        if (prev) queryClient.setQueryData(queryKey, prev);
        mostrarToast(
          "error",
          err instanceof ApiClientError
            ? err.message
            : "No pudimos quitar el turno."
        );
      },
      onSettledAll: invalidarAlDrenar
    });
  }

  const cargaFiltrada = useMemo(() => {
    const lista = data?.cargaPorPersona ?? [];
    const q = busquedaPersonaCarga.trim();
    return lista.filter((p) => {
      if (filtroCarga === "CON_TURNOS" && p.totalTurnos === 0) return false;
      if (filtroCarga === "SIN_TURNOS" && p.totalTurnos > 0) return false;
      if (
        filtroCarga === "PENDIENTES" &&
        p.pendientes === 0 &&
        p.rechazados === 0
      ) {
        return false;
      }
      if (q && !coincideTextoNormalizado(p.nombreCompleto, q)) return false;
      return true;
    });
  }, [data, busquedaPersonaCarga, filtroCarga]);

  const maxTurnosCarga = useMemo(() => {
    const lista = data?.cargaPorPersona ?? [];
    return Math.max(1, ...lista.map((p) => p.totalTurnos));
  }, [data]);

  const todosEventosExpandidos = useMemo(() => {
    const evs = data?.eventos ?? [];
    return evs.length > 0 && evs.every((e) => Boolean(expandedEventos[e.key]));
  }, [data, expandedEventos]);

  const toggleTodosEventos = () => {
    const evs = data?.eventos ?? [];
    if (todosEventosExpandidos) {
      setExpandedEventos({});
    } else {
      const next: Record<string, boolean> = {};
      for (const e of evs) next[e.key] = true;
      setExpandedEventos(next);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-sm font-medium text-[#B91C1C]"
      >
        No pudimos cargar los turnos y tareas de {ministerioNombre}.
      </div>
    );
  }

  if (!data.tieneGruposConfigurados && data.eventos.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/70 px-6 py-10 text-center dark:border-[#3A3E3C] dark:bg-[#242725]/40">
        <CalendarCheck2
          className="mx-auto h-7 w-7 text-[#005A70] dark:text-[#67C6D4]"
          aria-hidden="true"
        />
        <p className="mt-2.5 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
          Todavía no hay puestos configurados para {ministerioNombre}
        </p>
        <p className="mx-auto mt-1 max-w-md text-sm text-[#6E6B63] dark:text-[#9E9B93]">
          Creá un grupo de tareas en <strong>Plantillas de Turnos</strong> y
          vinculalo a las rutinas del calendario para asignar puestos y equilibrar
          la carga del equipo desde aquí.
        </p>
        <Link
          href="/agenda/plantillas-turnos"
          style={{ backgroundColor: colorAcento }}
          className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
        >
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          <span>Configurar puestos en Plantillas de Turnos</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra superior: selector vista + rango + sync pill + link plantillas */}
      <div className="flex flex-col gap-2.5 rounded-2xl border border-[#E6E3DC] bg-white p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="inline-flex rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-1 dark:border-[#2B2E2C] dark:bg-[#141514]">
          <button
            type="button"
            onClick={() => setVista("fechas")}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
              vista === "fechas"
                ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#242725] dark:text-[#F3F2EE]"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
            }`}
          >
            Por Fecha / Evento
          </button>
          <button
            type="button"
            onClick={() => setVista("carga")}
            className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold transition sm:text-sm ${
              vista === "carga"
                ? "bg-white text-[#1C1B18] shadow-sm dark:bg-[#242725] dark:text-[#F3F2EE]"
                : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
            }`}
          >
            Carga por Persona
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={rangoPreset}
            onChange={(e) => setRangoPreset(e.target.value as RangoPreset)}
            aria-label="Rango de fechas"
            className="min-h-[40px] rounded-xl border border-[#DCD8CE] bg-white px-3 text-[16px] font-medium text-[#1C1B18] sm:text-xs dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="4sem">Próximas 4 semanas</option>
            <option value="6sem">Próximas 6 semanas</option>
            <option value="8sem">Próximas 8 semanas</option>
            <option value="mes">Este mes</option>
          </select>

          {syncStatus === "saving" ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full border border-[#DCD8CE] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#005A70] dark:text-[#7DD3DF]" />
              <span>Guardando...</span>
            </span>
          ) : syncStatus === "saved" ? (
            <span className="inline-flex h-7 items-center gap-1 rounded-full border border-[#BBE0C9] bg-[#E6F4EC] px-2.5 text-xs font-medium text-[#156A3B] dark:border-[#245238] dark:bg-[#142A1E] dark:text-[#6EE7A0]">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sincronizado</span>
            </span>
          ) : null}

          <Link
            href="/agenda/plantillas-turnos"
            className="inline-flex min-h-[38px] items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            <span>Plantillas de turnos</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* VISTA 1: POR FECHA / EVENTO */}
      {vista === "fechas" ? (
        data.eventos.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/60 px-5 py-8 text-center text-sm text-[#6E6B63] dark:border-[#3A3E3C] dark:bg-[#242725]/40 dark:text-[#9E9B93]">
            No hay eventos ni ocurrencias programadas en este rango de fechas.
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <p className="text-xs font-semibold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                {data.eventos.length}{" "}
                {data.eventos.length === 1 ? "fecha" : "fechas"} en el período
              </p>
              <button
                type="button"
                onClick={toggleTodosEventos}
                className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
              >
                {todosEventosExpandidos ? "Colapsar todas" : "Expandir todas"}
              </button>
            </div>

            {data.eventos.map((ev) => {
              const abierto = Boolean(expandedEventos[ev.key]);
              const taco = partesFechaTaco(ev.fecha);
              const hrefDetalle = enlaceDetalleEvento(ev);
              return (
                <article
                  key={ev.key}
                  className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <button
                    type="button"
                    aria-expanded={abierto}
                    onClick={() =>
                      setExpandedEventos((prev) => ({
                        ...prev,
                        [ev.key]: !abierto
                      }))
                    }
                    className="flex min-h-[68px] w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] text-center dark:border-[#3A3E3C] dark:bg-[#242725]">
                        <span className="text-[9.5px] font-bold leading-none text-[#005A70] dark:text-[#67C6D4]">
                          {taco.diaSemana}
                        </span>
                        <span className="text-[16px] font-bold leading-tight tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                          {taco.diaNum}
                        </span>
                        <span className="text-[9px] font-semibold leading-none text-[#6E6B63] dark:text-[#9E9B93]">
                          {taco.mes}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {ev.titulo}
                        </p>
                        <p className="mt-0.5 truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {ev.horaInicio} hs
                          {ev.lugar ? ` · ${ev.lugar}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${badgeCoberturaClass(ev)}`}
                      >
                        {ev.puestosTotales !== null
                          ? `${ev.puestosCubiertos}/${ev.puestosTotales}`
                          : `${ev.puestosCubiertos} asig.`}
                        {ev.rechazados > 0 ? ` · ${ev.rechazados} reemp.` : ""}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#6E6B63] transition-transform ${
                          abierto ? "rotate-180" : ""
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {abierto ? (
                    <div className="space-y-3 border-t border-[#EFECE6] bg-[#FAF8F4]/50 px-3.5 py-3 dark:border-[#2B2E2C] dark:bg-[#141514]/40">
                      {hrefDetalle ? (
                        <div className="flex justify-end">
                          <Link
                            href={hrefDetalle}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                          >
                            <span>Abrir reunión completa</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Link>
                        </div>
                      ) : null}

                      {ev.grupos.map((g) => (
                        <div
                          key={g.grupoTareasId}
                          className="overflow-hidden rounded-xl border border-[#E6E3DC] bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                        >
                          <div className="flex items-center gap-2 border-b border-[#EFECE6] px-3 py-2 dark:border-[#2B2E2C]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                backgroundColor: g.colorHex || colorAcento
                              }}
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {g.nombre}
                            </span>
                          </div>

                          <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                            {g.tareasEfectivas.map((t) => {
                              const activosCount = t.asignaciones.filter(
                                (a) => a.estado !== "RECHAZADO"
                              ).length;
                              const completo =
                                t.cupoEfectivo !== null &&
                                activosCount >= t.cupoEfectivo;
                              return (
                                <li
                                  key={`${g.grupoTareasId}-${t.tareaPlantillaId ?? t.nombre}`}
                                  className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                        {t.nombre}
                                      </span>
                                      <span className="text-[11px] tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                                        {t.cupoEfectivo === null
                                          ? `${activosCount} asig.`
                                          : `${activosCount}/${t.cupoEfectivo}`}
                                      </span>
                                      {t.fueraDeRutinaActual ? (
                                        <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]">
                                          Fuera de rutina
                                        </span>
                                      ) : null}
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                      {t.asignaciones.map((a) => (
                                        <span
                                          key={a.id}
                                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${estiloChipEstado(a.estado)}`}
                                        >
                                          <span className="max-w-[160px] truncate">
                                            {a.nombreCompleto}
                                          </span>
                                          {data.puedeGestionarTurnos ? (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                encolarQuitarTurno(ev, a)
                                              }
                                              aria-label={`Quitar a ${a.nombreCompleto} de ${t.nombre}`}
                                              className="ml-0.5 rounded-full p-0.5 opacity-75 hover:opacity-100"
                                            >
                                              <X className="h-3 w-3" />
                                            </button>
                                          ) : null}
                                        </span>
                                      ))}
                                      {t.asignaciones.length === 0 ? (
                                        <span className="text-xs italic text-[#8D8980]">
                                          Sin asignar
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>

                                  {data.puedeGestionarTurnos &&
                                  !t.fueraDeRutinaActual &&
                                  !completo ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBusquedaPicker("");
                                        setSoloDelMinisterio(true);
                                        setAsignando({
                                          evento: ev,
                                          grupoTareasId: g.grupoTareasId,
                                          grupoNombre: g.nombre,
                                          tareaPlantillaId: t.tareaPlantillaId,
                                          rolTurno: t.nombre,
                                          cupoEfectivo: t.cupoEfectivo
                                        });
                                      }}
                                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1 rounded-xl border border-[#005A70]/35 bg-[#E6F2F4]/60 px-3 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#67C6D4]/40 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                                    >
                                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                      <span>Asignar</span>
                                    </button>
                                  ) : null}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* VISTA 2: CARGA POR PERSONA */
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={busquedaPersonaCarga}
                onChange={(e) => setBusquedaPersonaCarga(e.target.value)}
                placeholder="Buscar persona..."
                className="min-h-[42px] w-full rounded-xl border border-[#DCD8CE] bg-white pl-9 pr-8 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none sm:text-sm dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
              {busquedaPersonaCarga ? (
                <button
                  type="button"
                  onClick={() => setBusquedaPersonaCarga("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78746C]"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ["TODOS", "Todos"],
                  ["CON_TURNOS", "Con turnos"],
                  ["SIN_TURNOS", "Sin turnos"],
                  ["PENDIENTES", "Pend. / Reemp."]
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltroCarga(id)}
                  className={`min-h-[36px] rounded-xl border px-3 text-xs font-semibold transition ${
                    filtroCarga === id
                      ? "border-[#005A70] bg-[#005A70] text-white"
                      : "border-[#E6E3DC] bg-white text-[#57534E] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {cargaFiltrada.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DCD8CE] bg-[#F7F5F0]/60 px-5 py-8 text-center text-sm text-[#6E6B63] dark:border-[#3A3E3C] dark:bg-[#242725]/40 dark:text-[#9E9B93]">
              <Users className="mx-auto mb-1.5 h-5 w-5 opacity-70" />
              No hay personas que coincidan con el filtro.
            </div>
          ) : (
            <div className="divide-y divide-[#EFECE6] overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {cargaFiltrada.map((p) => {
                const abierto = Boolean(expandedPersonas[p.personaId]);
                const pct =
                  p.totalTurnos === 0
                    ? 0
                    : Math.max(8, Math.round((p.totalTurnos / maxTurnosCarga) * 100));
                return (
                  <div key={p.personaId} className="px-3.5 py-3 sm:px-4">
                    <button
                      type="button"
                      disabled={p.detalle.length === 0}
                      onClick={() =>
                        setExpandedPersonas((prev) => ({
                          ...prev,
                          [p.personaId]: !abierto
                        }))
                      }
                      className="flex w-full items-center justify-between gap-3 text-left disabled:cursor-default"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[15px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {p.nombreCompleto}
                          </span>
                          {!p.esIntegranteMinisterio ? (
                            <span className="rounded bg-[#F2EFE9] px-1.5 py-0.5 text-[10px] font-semibold text-[#6E6B63] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]">
                              Apoyo
                            </span>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[#EFECE6] sm:w-36 dark:bg-[#2B2E2C]">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: colorAcento
                              }}
                            />
                          </div>
                          <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                            {p.totalTurnos === 0
                              ? "Sin turnos asignados"
                              : `${p.totalTurnos} ${p.totalTurnos === 1 ? "turno" : "turnos"} · ${p.confirmados} conf.${p.rechazados > 0 ? ` · ${p.rechazados} rech.` : ""}`}
                          </span>
                        </div>
                      </div>
                      {p.detalle.length > 0 ? (
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#6E6B63] transition-transform ${
                            abierto ? "rotate-180" : ""
                          }`}
                          aria-hidden="true"
                        />
                      ) : null}
                    </button>

                    {abierto && p.detalle.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                        {p.detalle.map((d) => {
                          const taco = partesFechaTaco(d.fecha);
                          const href = enlaceDetalleEvento({
                            reunionAgendaId: d.reunionAgendaId,
                            cronogramaActividadId: d.cronogramaActividadId,
                            fecha: d.fecha
                          });
                          const chip = (
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums ${estiloChipEstado(d.estado)}`}
                            >
                              <strong className="capitalize">
                                {taco.diaSemana.toLowerCase()} {taco.diaNum}
                              </strong>
                              <span>· {d.rolTurno}</span>
                            </span>
                          );
                          return href ? (
                            <Link
                              key={d.turnoId}
                              href={href}
                              className="transition hover:opacity-85"
                            >
                              {chip}
                            </Link>
                          ) : (
                            <span key={d.turnoId}>{chip}</span>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BottomSheet de asignación rápida 0 ms */}
      <BottomSheet
        open={Boolean(asignando)}
        title={asignando ? `Asignar · ${asignando.rolTurno}` : "Asignar turno"}
        subtitle={
          asignando
            ? `${asignando.evento.titulo} · ${asignando.evento.fecha} ${asignando.evento.horaInicio} hs`
            : undefined
        }
        onClose={() => {
          setAsignando(null);
          setBusquedaPicker("");
        }}
      >
        {asignando ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]" />
              <input
                type="text"
                autoFocus
                value={busquedaPicker}
                onChange={(e) => setBusquedaPicker(e.target.value)}
                placeholder="Buscar persona..."
                className="min-h-[44px] w-full rounded-xl border border-[#DCD8CE] bg-white pl-9 pr-3 text-[16px] text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#4E4B45] dark:text-[#C8C4BC]">
              <input
                type="checkbox"
                checked={soloDelMinisterio}
                onChange={(e) => setSoloDelMinisterio(e.target.checked)}
                className="h-4 w-4 accent-[#005A70]"
              />
              <span>Solo integrantes de {ministerioNombre}</span>
            </label>

            <ul className="max-h-72 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
              {personasPicker.length === 0 ? (
                <li className="px-3 py-5 text-center text-xs text-[#6E6B63]">
                  No encontramos personas con ese filtro.
                </li>
              ) : (
                personasPicker.map((persona) => {
                  const yaAsignado = asignando.evento.grupos
                    .find((g) => g.grupoTareasId === asignando.grupoTareasId)
                    ?.tareasEfectivas.find(
                      (t) =>
                        t.tareaPlantillaId === asignando.tareaPlantillaId &&
                        t.nombre === asignando.rolTurno
                    )
                    ?.asignaciones.some(
                      (a) =>
                        a.personaId === persona.id && a.estado !== "RECHAZADO"
                    );
                  return (
                    <li key={persona.id}>
                      <button
                        type="button"
                        disabled={Boolean(yaAsignado)}
                        onClick={() => encolarAsignacion(asignando, persona)}
                        className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition hover:bg-[#FAF8F4] disabled:opacity-55 dark:hover:bg-[#242725]"
                      >
                        <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                          {persona.nombreCompleto}
                        </span>
                        {yaAsignado ? (
                          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#156A3B] dark:text-[#6EE7A0]">
                            <Check className="h-3.5 w-3.5" /> Asignado
                          </span>
                        ) : (
                          <Plus className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]" />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        ) : null}
      </BottomSheet>

      {/* BottomSheet de conflicto horario 409 */}
      <BottomSheet
        open={Boolean(conflictoPendiente)}
        title="Conflicto de horario detectado"
        onClose={() => setConflictoPendiente(null)}
      >
        {conflictoPendiente ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 rounded-xl border border-[#F0D5A0] bg-[#FEF7E8] p-3 text-sm text-[#8F5608] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD34D]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{conflictoPendiente.mensaje}</span>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConflictoPendiente(null)}
                className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const cp = conflictoPendiente;
                  setConflictoPendiente(null);
                  encolarAsignacion(cp.target, cp.persona, true);
                }}
                className="min-h-[44px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white"
              >
                Asignar igual
              </button>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      {toast ? (
        <div
          role="alert"
          className="fixed bottom-20 right-4 z-50 max-w-sm rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 py-3 text-sm font-medium text-[#991B1B] shadow-lg sm:bottom-6 dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]"
        >
          {toast.texto}
        </div>
      ) : null}
    </div>
  );
}
