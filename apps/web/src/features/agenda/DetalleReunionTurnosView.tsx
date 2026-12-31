"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileText,
  MapPin,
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
import { FormEvent, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConflictoHorarioTurnoDto,
  DetalleTurnosReunionDto,
  GrupoTurnosInstanciaDto,
  PersonaListaItemDto,
  TurnoReunionItemDto
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { useAuth } from "../auth/AuthContext";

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

export function DetalleReunionTurnosView(props: DetalleReunionTurnosViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { usuario } = useAuth();

  const [tab, setTab] = useState<"turnos" | "notas" | "horario">("turnos");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sheet de asignación rápida
  const [asignandoTarget, setAsignandoTarget] = useState<{
    grupoTareasId: string;
    grupoNombre: string;
    ministerioId: string | null;
    tareaPlantillaId: string | null;
    rolTurno: string;
    esPuntual: boolean;
  } | null>(null);
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [soloDelMinisterio, setSoloDelMinisterio] = useState(true);
  const [rolPuntualInput, setRolPuntualInput] = useState("");
  const [notaTurnoInput, setNotaTurnoInput] = useState("");
  const [conflictoPendiente, setConflictoPendiente] = useState<{
    persona: PersonaListaItemDto;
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

  const personasFiltradas = useMemo(() => {
    const todas = (personasResp?.items ?? []).filter((p) => !p.enDisciplina);
    const minId = asignandoTarget?.ministerioId ?? null;
    const base =
      soloDelMinisterio && minId
        ? todas.filter((p) => p.ministerios?.some((m) => m.ministerioId === minId))
        : todas;
    const ordenadas = [...base].sort((a, b) => {
      const aEn = minId && a.ministerios?.some((m) => m.ministerioId === minId) ? 0 : 1;
      const bEn = minId && b.ministerios?.some((m) => m.ministerioId === minId) ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
    });
    const q = busquedaPersona.trim();
    if (!q) return ordenadas.slice(0, 20);
    return ordenadas
      .filter((p) => coincideTextoNormalizado(p.nombreCompleto, q))
      .slice(0, 20);
  }, [personasResp, asignandoTarget, soloDelMinisterio, busquedaPersona]);

  const invalidarTurnos = () => {
    void queryClient.invalidateQueries({ queryKey: samiQueryKeys.detalleTurnosRoot() });
    void queryClient.invalidateQueries({ queryKey: samiQueryKeys.misProximosTurnosRoot() });
  };

  // Mutación optimista (0 ms) para asignar servidor
  const asignarMut = useMutation({
    mutationFn: async (p: {
      persona: PersonaListaItemDto;
      rolTurno: string;
      grupoTareasId: string;
      tareaPlantillaId: string | null;
      notas: string | null;
      ignorarConflictoHorario: boolean;
    }) => {
      if (detalle?.reunionAgendaId) {
        return samiWebApi.crearTurnoReunion(detalle.reunionAgendaId, {
          personaId: p.persona.id,
          rolTurno: p.rolTurno,
          grupoTareasId: p.grupoTareasId,
          tareaPlantillaId: p.tareaPlantillaId,
          notas: p.notas,
          ignorarConflictoHorario: p.ignorarConflictoHorario
        });
      }
      if (props.mode === "ocurrencia") {
        return samiWebApi.crearTurnoEnOcurrencia({
          cronogramaId: props.cronogramaId,
          fecha: props.fecha,
          personaId: p.persona.id,
          rolTurno: p.rolTurno,
          grupoTareasId: p.grupoTareasId,
          tareaPlantillaId: p.tareaPlantillaId,
          notas: p.notas,
          ignorarConflictoHorario: p.ignorarConflictoHorario
        });
      }
      throw new Error("No se encontró la reunión.");
    },
    onMutate: async (p) => {
      setErrorMsg(null);
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey);
      const tempId = `temp-${Date.now()}`;
      const tempTurno: TurnoReunionItemDto = {
        id: tempId,
        reunionAgendaId: prev?.reunionAgendaId ?? "virtual",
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
      if (prev) {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, {
          ...prev,
          cobertura: {
            ...prev.cobertura,
            ocupados: prev.cobertura.ocupados + 1,
            pendientes: prev.cobertura.pendientes + 1
          },
          grupos: prev.grupos.map((g) => {
            if (g.grupoTareasId !== p.grupoTareasId) return g;
            const tareas = g.tareas.map((t) => {
              if (p.tareaPlantillaId && t.tareaPlantillaId === p.tareaPlantillaId) {
                return {
                  ...t,
                  ocupados: t.ocupados + 1,
                  asignaciones: [...t.asignaciones, tempTurno]
                };
              }
              return t;
            });
            const eraPlantilla = Boolean(p.tareaPlantillaId);
            return {
              ...g,
              ocupados: g.ocupados + 1,
              pendientes: g.pendientes + 1,
              tareas: eraPlantilla
                ? tareas
                : [
                    ...tareas,
                    {
                      tareaPlantillaId: null,
                      nombre: p.rolTurno,
                      cupoMaximo: null,
                      orden: tareas.length + 100,
                      esPuntual: true,
                      ocupados: 1,
                      asignaciones: [tempTurno]
                    }
                  ]
            };
          })
        });
      }
      setAsignandoTarget(null);
      setBusquedaPersona("");
      setNotaTurnoInput("");
      setRolPuntualInput("");
      return { prev, persona: p.persona };
    },
    onError: (err, vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(queryKey, ctx.prev);
      }
      if (err instanceof ApiClientError && err.statusCode === 409) {
        const payload = err.payload as
          | { code?: string; conflictos?: ConflictoHorarioTurnoDto[] }
          | undefined;
        if (payload?.code === "CONFLICTO_HORARIO_TURNO" && payload.conflictos) {
          setConflictoPendiente({
            persona: vars.persona,
            mensaje: err.message,
            conflictos: payload.conflictos
          });
          return;
        }
      }
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos asignar el turno."
      );
    },
    onSuccess: (creado) => {
      setFeedback(`Se asignó a ${creado.nombreCompleto} como ${creado.rolTurno}.`);
    },
    onSettled: () => {
      invalidarTurnos();
    }
  });

  // Mutación optimista (0 ms) para quitar turno
  const quitarMut = useMutation({
    mutationFn: (p: { reunionId: string; turnoId: string }) =>
      samiWebApi.eliminarTurnoReunion(p.reunionId, p.turnoId),
    onMutate: async ({ turnoId }) => {
      setErrorMsg(null);
      await queryClient.cancelQueries({ queryKey });
      const prev = queryClient.getQueryData<DetalleTurnosReunionDto>(queryKey);
      if (prev) {
        queryClient.setQueryData<DetalleTurnosReunionDto>(queryKey, {
          ...prev,
          grupos: prev.grupos.map((g) => ({
            ...g,
            tareas: g.tareas.map((t) => {
              const filtered = t.asignaciones.filter((a) => a.id !== turnoId);
              return {
                ...t,
                asignaciones: filtered,
                ocupados: filtered.filter((a) => a.estado !== "RECHAZADO").length
              };
            })
          })),
          turnosSinGrupo: prev.turnosSinGrupo.filter((a) => a.id !== turnoId)
        });
      }
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(queryKey, ctx.prev);
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "No pudimos quitar el turno."
      );
    },
    onSettled: () => {
      invalidarTurnos();
    }
  });

  async function copiarAnterior(grupoTareasId?: string) {
    if (!detalle) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      let targetReunionId = detalle.reunionAgendaId;
      if (!targetReunionId && props.mode === "ocurrencia") {
        const mat = await samiWebApi.materializarOcurrenciaAgenda(
          props.cronogramaId,
          props.fecha
        );
        targetReunionId = mat.id;
      }
      if (!targetReunionId) return;
      const res = await samiWebApi.copiarTurnosReunionAnterior(
        targetReunionId,
        grupoTareasId
      );
      if (!res.reunionOrigenId) {
        setFeedback("No encontramos turnos en la fecha anterior para copiar.");
      } else {
        setFeedback(
          `Se copiaron ${res.copiados} turno${res.copiados === 1 ? "" : "s"} desde «${res.reunionOrigenTitulo}».`
        );
      }
      invalidarTurnos();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos copiar los turnos anteriores."
      );
    }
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
    setErrorMsg(null);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.agregarNotaReunion(reuId, {
        titulo: notaTitulo.trim(),
        contenido: notaContenido.trim()
      });
      setNotaTitulo("");
      setNotaContenido("");
      setFeedback("Nota / acta guardada correctamente.");
      invalidarTurnos();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "No pudimos guardar la nota."
      );
    } finally {
      setGuardandoNota(false);
    }
  }

  async function handleReprogramar(e: FormEvent) {
    e.preventDefault();
    if (!detalle) return;
    setGuardandoHorario(true);
    setErrorMsg(null);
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
      setFeedback("Horario actualizado correctamente.");
      invalidarTurnos();
    } catch (err) {
      setErrorMsg(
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
    setErrorMsg(null);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.actualizarReunionAgenda(reuId, {
        estado: "CANCELADA",
        motivoCambio: editMotivo.trim() || "Fecha cancelada"
      });
      setFeedback("La fecha quedó marcada como cancelada.");
      invalidarTurnos();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cancelar la fecha."
      );
    } finally {
      setGuardandoHorario(false);
    }
  }

  async function handleSumarGrupo(grupoId: string) {
    setErrorMsg(null);
    try {
      const reuId = await garantizarReunionMaterializada();
      if (!reuId) return;
      await samiWebApi.agregarGrupoAReunion(reuId, grupoId);
      setSheetSumarGrupo(false);
      invalidarTurnos();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : "No pudimos sumar el grupo."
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
  const gruposPresentesIds = new Set(detalle.grupos.map((g) => g.grupoTareasId));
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
            Sin puestos configurados en este grupo.
          </p>
        ) : (
          <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {g.tareas.map((t) => {
              const hayCupo =
                t.cupoMaximo === null || t.ocupados < t.cupoMaximo;
              return (
                <li
                  key={t.tareaPlantillaId ?? `puntual-${t.nombre}`}
                  className="space-y-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {t.nombre}
                      </span>
                      {t.cupoMaximo !== null && t.cupoMaximo > 1 ? (
                        <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {t.ocupados}/{t.cupoMaximo}
                        </span>
                      ) : t.cupoMaximo === null ? (
                        <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {t.ocupados} asign.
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
                            <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : a.estado === "RECHAZADO" ? (
                            <XCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{a.nombreCompleto}</span>
                          {g.puedeEditarEsteGrupo &&
                          detalle.reunionAgendaId &&
                          !a.id.startsWith("temp-") ? (
                            <button
                              type="button"
                              onClick={() =>
                                quitarMut.mutate({
                                  reunionId: detalle.reunionAgendaId!,
                                  turnoId: a.id
                                })
                              }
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
        <Link
          href="/agenda"
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Agenda</span>
        </Link>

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

      {errorMsg ? (
        <p className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 py-2.5 text-sm text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {errorMsg}
        </p>
      ) : null}
      {feedback ? (
        <p className="flex items-center gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-4 py-2.5 text-sm font-medium text-[#004657] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </p>
      ) : null}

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
                asignarMut.mutate({
                  persona: c.persona,
                  rolTurno: asignandoTarget?.rolTurno || rolPuntualInput || "Turno",
                  grupoTareasId: asignandoTarget?.grupoTareasId || detalle.grupos[0]?.grupoTareasId || "",
                  tareaPlantillaId: asignandoTarget?.tareaPlantillaId ?? null,
                  notas: notaTurnoInput.trim() || null,
                  ignorarConflictoHorario: true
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

  return (
    <div className="pb-10">
      <SwipeableTabPager
        ariaLabel="Secciones de la reunión"
        activeTabId={tab}
        onTabChange={(id) => setTab(id as "turnos" | "notas" | "horario")}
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

      {/* Bottom Sheet para asignar servidor */}
      <BottomSheet
        open={Boolean(asignandoTarget)}
        title={
          asignandoTarget?.esPuntual
            ? `Agregar tarea puntual · ${asignandoTarget.grupoNombre}`
            : `Asignar · ${asignandoTarget?.rolTurno ?? ""}`
        }
        subtitle={asignandoTarget?.grupoNombre}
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
                personasFiltradas.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={
                        asignandoTarget.esPuntual &&
                        rolPuntualInput.trim().length < 2
                      }
                      onClick={() =>
                        asignarMut.mutate({
                          persona: p,
                          rolTurno: asignandoTarget.esPuntual
                            ? rolPuntualInput.trim()
                            : asignandoTarget.rolTurno,
                          grupoTareasId: asignandoTarget.grupoTareasId,
                          tareaPlantillaId: asignandoTarget.tareaPlantillaId,
                          notas: notaTurnoInput.trim() || null,
                          ignorarConflictoHorario: false
                        })
                      }
                      className="flex min-h-[46px] w-full items-center justify-between gap-2 px-3.5 text-left text-sm transition hover:bg-[#F7F5F0] disabled:opacity-40 dark:hover:bg-[#242725]"
                    >
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {p.nombreCompleto}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                        Asignar
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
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
    </div>
  );
}
