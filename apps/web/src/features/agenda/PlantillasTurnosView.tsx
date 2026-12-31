"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Plus,
  Trash2,
  Users
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CronogramaActividadDto,
  GrupoTareasTurnoDto,
  MinisterioWebItemDto,
  RolSistema
} from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { useAuth } from "../auth/AuthContext";

const DIAS_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export function PlantillasTurnosView() {
  const { usuario } = useAuth();
  const queryClient = useQueryClient();
  const esAdminPastor =
    usuario?.rol === RolSistema.ADMIN_PASTOR || usuario?.esSuperAdmin === true;

  const [mensaje, setMensaje] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form crear grupo
  const [nuevoGrupoNombre, setNuevoGrupoNombre] = useState("");
  const [nuevoGrupoMinId, setNuevoGrupoMinId] = useState("");
  const [nuevoGrupoDesc, setNuevoGrupoDesc] = useState("");

  // Form nueva tarea por grupo
  const [nuevaTareaNombre, setNuevaTareaNombre] = useState<Record<string, string>>({});
  const [nuevaTareaModoCupo, setNuevaTareaModoCupo] = useState<
    Record<string, "1" | "MAX" | "ILIMITADO">
  >({});
  const [nuevaTareaCupoMax, setNuevaTareaCupoMax] = useState<Record<string, string>>({});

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

  const notificarError = (err: unknown, fallback: string) => {
    setMensaje(null);
    setErrorMsg(err instanceof ApiClientError ? err.message : fallback);
  };

  const crearGrupoMut = useMutation({
    mutationFn: () =>
      samiWebApi.crearGrupoTareasTurno({
        nombre: nuevoGrupoNombre.trim(),
        descripcion: nuevoGrupoDesc.trim() || null,
        ministerioId: nuevoGrupoMinId || null
      }),
    onSuccess: (creado) => {
      setNuevoGrupoNombre("");
      setNuevoGrupoMinId("");
      setNuevoGrupoDesc("");
      setErrorMsg(null);
      setMensaje(`Grupo «${creado.nombre}» creado correctamente.`);
      void queryClient.invalidateQueries({
        queryKey: samiQueryKeys.plantillasTurnos()
      });
    },
    onError: (err) => notificarError(err, "No pudimos crear el grupo.")
  });

  const eliminarGrupoMut = useMutation({
    mutationFn: (grupoId: string) => samiWebApi.eliminarGrupoTareasTurno(grupoId),
    onMutate: async (grupoId) => {
      await queryClient.cancelQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
        samiQueryKeys.plantillasTurnos()
      );
      queryClient.setQueryData<GrupoTareasTurnoDto[]>(
        samiQueryKeys.plantillasTurnos(),
        (old = []) => old.filter((g) => g.id !== grupoId)
      );
      return { prev };
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), ctx.prev);
      notificarError(err, "No pudimos eliminar el grupo.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
    }
  });

  const crearTareaMut = useMutation({
    mutationFn: (p: { grupoId: string; nombre: string; cupoMaximo: number | null }) =>
      samiWebApi.crearTareaTurnoPlantilla(p.grupoId, {
        nombre: p.nombre,
        cupoMaximo: p.cupoMaximo
      }),
    onSuccess: (_t, vars) => {
      setNuevaTareaNombre((prev) => ({ ...prev, [vars.grupoId]: "" }));
      setErrorMsg(null);
      setMensaje("Tarea agregada a la plantilla.");
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.detalleTurnosRoot() });
    },
    onError: (err) => notificarError(err, "No pudimos agregar la tarea.")
  });

  const actualizarTareaMut = useMutation({
    mutationFn: (p: {
      grupoId: string;
      tareaId: string;
      orden?: number;
      cupoMaximo?: number | null;
      nombre?: string;
    }) =>
      samiWebApi.actualizarTareaTurnoPlantilla(p.grupoId, p.tareaId, {
        orden: p.orden,
        cupoMaximo: p.cupoMaximo,
        nombre: p.nombre
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.detalleTurnosRoot() });
    },
    onError: (err) => notificarError(err, "No pudimos actualizar la tarea.")
  });

  const eliminarTareaMut = useMutation({
    mutationFn: (p: { grupoId: string; tareaId: string }) =>
      samiWebApi.eliminarTareaTurnoPlantilla(p.grupoId, p.tareaId),
    onMutate: async ({ grupoId, tareaId }) => {
      await queryClient.cancelQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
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
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), ctx.prev);
      notificarError(err, "No pudimos quitar la tarea.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.detalleTurnosRoot() });
    }
  });

  const suscribirMut = useMutation({
    mutationFn: (p: { cronogramaId: string; grupoTareasIds: string[] }) =>
      samiWebApi.suscribirGruposCronograma(p.cronogramaId, p.grupoTareasIds),
    onMutate: async ({ cronogramaId, grupoTareasIds }) => {
      await queryClient.cancelQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      const prev = queryClient.getQueryData<GrupoTareasTurnoDto[]>(
        samiQueryKeys.plantillasTurnos()
      );
      const setIds = new Set(grupoTareasIds);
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
      return { prev };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(samiQueryKeys.plantillasTurnos(), ctx.prev);
      notificarError(err, "No pudimos actualizar la suscripción de la rutina.");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.plantillasTurnos() });
      void queryClient.invalidateQueries({ queryKey: samiQueryKeys.detalleTurnosRoot() });
    }
  });

  function handleCrearGrupo(e: FormEvent) {
    e.preventDefault();
    if (nuevoGrupoNombre.trim().length < 2) {
      setErrorMsg("Ingresá un nombre válido para el grupo (mín. 2 caracteres).");
      return;
    }
    crearGrupoMut.mutate();
  }

  function handleAgregarTarea(e: FormEvent, grupoId: string) {
    e.preventDefault();
    const nombre = (nuevaTareaNombre[grupoId] ?? "").trim();
    if (nombre.length < 2) {
      setErrorMsg("Indicá el nombre de la tarea.");
      return;
    }
    const modo = nuevaTareaModoCupo[grupoId] ?? "1";
    const cupoMaximo =
      modo === "1"
        ? 1
        : modo === "ILIMITADO"
          ? null
          : Math.max(1, Math.min(30, Number(nuevaTareaCupoMax[grupoId] || 2)));
    crearTareaMut.mutate({ grupoId, nombre, cupoMaximo });
  }

  function moverOrden(grupo: GrupoTareasTurnoDto, idx: number, dir: -1 | 1) {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= grupo.tareas.length) return;
    const actual = grupo.tareas[idx]!;
    const vecino = grupo.tareas[targetIdx]!;
    actualizarTareaMut.mutate({
      grupoId: grupo.id,
      tareaId: actual.id,
      orden: targetIdx
    });
    actualizarTareaMut.mutate({
      grupoId: grupo.id,
      tareaId: vecino.id,
      orden: idx
    });
  }

  function toggleSuscripcion(cronogramaId: string, grupoId: string) {
    const actuales = grupos
      .filter((g) => g.cronogramasSuscriptosIds.includes(cronogramaId))
      .map((g) => g.id);
    const next = actuales.includes(grupoId)
      ? actuales.filter((id) => id !== grupoId)
      : [...actuales, grupoId];
    suscribirMut.mutate({ cronogramaId, grupoTareasIds: next });
  }

  return (
    <div className="space-y-6 pb-8">
      <header className="space-y-2">
        <Link
          href="/agenda"
          className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Agenda</span>
        </Link>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#1C1B18] sm:text-2xl dark:text-[#F3F2EE]">
            Plantillas de Turnos
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Configurá los grupos de tareas repetitivas por ministerio y elegí qué
            rutinas fijas los cargan automáticamente en cada fecha.
          </p>
        </div>
      </header>

      {errorMsg ? (
        <p className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-4 py-2.5 text-sm text-[#991B1B] dark:border-[#5E2A2A] dark:bg-[#2E1616] dark:text-[#FCA5A5]">
          {errorMsg}
        </p>
      ) : null}
      {mensaje ? (
        <p className="flex items-center gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-4 py-2.5 text-sm font-medium text-[#004657] dark:border-[#1E4F59] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{mensaje}</span>
        </p>
      ) : null}

      {/* Crear grupo (solo ADMIN_PASTOR) */}
      {esAdminPastor ? (
        <form
          onSubmit={handleCrearGrupo}
          className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
        >
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            <Plus className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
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
              disabled={crearGrupoMut.isPending}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{crearGrupoMut.isPending ? "Creando..." : "Crear grupo"}</span>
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {grupos.map((g) => {
            const acento = g.colorHex || g.ministerio?.colorHex || "#005A70";
            const modoCupo = nuevaTareaModoCupo[g.id] ?? "1";
            return (
              <section
                key={g.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: acento }}
                          aria-hidden="true"
                        />
                        <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {g.nombre}
                        </h3>
                        {g.ministerio ? (
                          <span className="rounded-md bg-[#F2EFE9] px-2 py-0.5 text-[11px] font-medium text-[#4E4B45] dark:bg-[#2B2E2C] dark:text-[#D1CEC7]">
                            {g.ministerio.nombre}
                          </span>
                        ) : null}
                      </div>
                      {g.descripcion ? (
                        <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {g.descripcion}
                        </p>
                      ) : null}
                    </div>
                    {esAdminPastor ? (
                      <button
                        type="button"
                        onClick={() => eliminarGrupoMut.mutate(g.id)}
                        aria-label={`Eliminar grupo ${g.nombre}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] hover:border-[#F4C2C2] hover:bg-[#FDECEC] hover:text-[#A82020] dark:border-[#3A3E3C] dark:hover:bg-[#2E1616] dark:hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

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
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === g.tareas.length - 1}
                                onClick={() => moverOrden(g, idx, 1)}
                                aria-label={`Bajar ${t.nombre}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] disabled:opacity-30 dark:border-[#3A3E3C]"
                              >
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  eliminarTareaMut.mutate({
                                    grupoId: g.id,
                                    tareaId: t.id
                                  })
                                }
                                aria-label={`Quitar ${t.nombre}`}
                                className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-[#E6E3DC] text-[#6E6B63] hover:bg-[#FDECEC] hover:text-[#A82020] dark:border-[#3A3E3C]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Alta rápida de tarea */}
                {g.puedeEditarPlantilla ? (
                  <form
                    onSubmit={(e) => handleAgregarTarea(e, g.id)}
                    className="space-y-2 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]"
                  >
                    <input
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
                        <option value="ILIMITADO">Cupo: múltiple (sin límite)</option>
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
                        disabled={crearTareaMut.isPending}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </form>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {/* Suscripción de grupos a rutinas fijas (ADMIN_PASTOR) */}
      {esAdminPastor && rutinasFijas.length > 0 && grupos.length > 0 ? (
        <section className="space-y-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 sm:p-5 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="flex items-center gap-2">
            <CalendarClock
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Grupos suscriptos a rutinas fijas
            </h2>
          </div>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Marcá qué grupos de tareas aparecen automáticamente cada vez que se
            abre una fecha de cada rutina del calendario.
          </p>

          <div className="divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
            {rutinasFijas.map((c) => (
              <div key={c.id} className="space-y-2 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {c.titulo}
                  </p>
                  <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                    {DIAS_CORTO[c.diaSemana] ?? ""} {c.horaInicio} hs
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {grupos.map((g) => {
                    const marcado = g.cronogramasSuscriptosIds.includes(c.id);
                    return (
                      <label
                        key={g.id}
                        className={`inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-medium transition ${
                          marcado
                            ? "border-[#005A70] bg-[#E6F2F4] text-[#004657] dark:border-[#67C6D4] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                            : "border-[#E6E3DC] bg-[#F7F5F0] text-[#4E4B45] dark:border-[#3A3E3C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => toggleSuscripcion(c.id, g.id)}
                          className="h-4 w-4 accent-[#005A70]"
                        />
                        <span>{g.nombre}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
