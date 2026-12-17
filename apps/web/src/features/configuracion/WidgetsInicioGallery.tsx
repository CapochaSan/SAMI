"use client";

import { CheckCircle2, Eye, EyeOff, Pin } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ConfiguracionDashboardDto,
  MinisterioWebItemDto,
  RolSistema,
  WidgetDashboardIdDto
} from "../../shared/contracts";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import { useAuth } from "../auth/AuthContext";

interface WidgetCatalogMeta {
  id: WidgetDashboardIdDto;
  titulo: string;
  descripcion: string;
  defaultVisible: boolean;
}

const CATALOGO_WIDGETS: WidgetCatalogMeta[] = [
  {
    id: "EMBUDO",
    titulo: "Recorrido Congregacional",
    descripcion: "Contadores de visitantes, recurrentes, discipulado y miembros.",
    defaultVisible: true
  },
  {
    id: "SEGUIMIENTOS",
    titulo: "Mis Seguimientos",
    descripcion: "Personas suscriptas a tu acompañamiento pendiente.",
    defaultVisible: true
  },
  {
    id: "CUMPLEANOS",
    titulo: "Cumpleaños del Mes",
    descripcion: "Próximos cumpleaños activos con saludo rápido por WhatsApp.",
    defaultVisible: true
  },
  {
    id: "MINISTERIOS_FIJADOS",
    titulo: "Ministerios Fijados",
    descripcion: "Acceso directo en 1 toque a tus áreas frecuentes.",
    defaultVisible: true
  },
  {
    id: "PROXIMA_AGENDA",
    titulo: "Próxima Agenda",
    descripcion: "Reuniones y actividades de los próximos 14 días.",
    defaultVisible: true
  },
  {
    id: "MIS_TAREAS",
    titulo: "Mis Tareas Pendientes",
    descripcion: "Hasta 5 tareas asignadas con completado en 1 clic.",
    defaultVisible: true
  },
  {
    id: "ACCESOS_RAPIDOS",
    titulo: "Accesos Rápidos",
    descripcion: "Botonera compacta de 4 atajos frecuentes según rol.",
    defaultVisible: true
  },
  {
    id: "ASISTENCIA_CELULAS",
    titulo: "Asistencia de Células",
    descripcion: "Resumen semanal de células al día vs. pendientes.",
    defaultVisible: true
  },
  {
    id: "ESCUELA_BIBLICA",
    titulo: "Escuela Bíblica / Clases",
    descripcion: "Último tema bíblico dictado por cada clase activa.",
    defaultVisible: true
  },
  {
    id: "ALERTAS_RECESOS",
    titulo: "Alertas de Recesos",
    descripcion: "Avisos visibles cuando hay recesos o suspensiones activas.",
    defaultVisible: true
  },
  {
    id: "SIN_SERVICIO",
    titulo: "Miembros Sin Servicio",
    descripcion: "Miembros bautizados activos sin asignación de servicio.",
    defaultVisible: true
  },
  {
    id: "NUEVOS_VISITANTES_SEMANA",
    titulo: "Nuevos Visitantes (7 días)",
    descripcion: "Últimos 5 visitantes registrados en la semana.",
    defaultVisible: false
  },
  {
    id: "BAUTISMOS_RECIENTES",
    titulo: "Bautismos Recientes",
    descripcion: "Conteo y últimos bautizados en los últimos 90 días.",
    defaultVisible: false
  },
  {
    id: "PROXIMOS_CUMPLEANOS_MINISTERIO",
    titulo: "Cumpleaños de Mis Ministerios",
    descripcion: "Cumpleaños en los próximos 14 días de tus áreas.",
    defaultVisible: false
  },
  {
    id: "CELULAS_SIN_ENCARGADO",
    titulo: "Células Sin Encargado",
    descripcion: "Células activas que requieren líder asignado.",
    defaultVisible: false
  },
  {
    id: "ESPACIOS_RESERVADOS_HOY",
    titulo: "Espacios Reservados Hoy",
    descripcion: "Salones y aulas con horario activo en el día.",
    defaultVisible: false
  },
  {
    id: "DISCIPULADO_EN_CURSO",
    titulo: "Discipulado en Curso",
    descripcion: "Total de personas en etapa de discipulado.",
    defaultVisible: false
  },
  {
    id: "MIS_CLASES_ESCUELA_BIBLICA",
    titulo: "Mis Clases (Escuela Bíblica)",
    descripcion: "Tus aulas asignadas con acceso para pasar asistencia.",
    defaultVisible: false
  },
  {
    id: "RESUMEN_FAMILIAS",
    titulo: "Resumen de Familias",
    descripcion: "Total de grupos familiares y personas sin vincular.",
    defaultVisible: false
  },
  {
    id: "EQUIPOS_CON_VACANTES",
    titulo: "Equipos con Vacantes",
    descripcion: "Ministerios activos con menos de 3 siervos.",
    defaultVisible: false
  },
  {
    id: "RECORDATORIOS_ACTAS_PENDIENTES",
    titulo: "Actas Pendientes (Agenda)",
    descripcion: "Reuniones recientes sin nota general cargada.",
    defaultVisible: false
  }
];

function WidgetWireframe({ id }: { id: WidgetDashboardIdDto }) {
  if (id === "EMBUDO" || id === "ASISTENCIA_CELULAS" || id === "RESUMEN_FAMILIAS") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="h-1.5 w-3/4 rounded-full bg-[#005A70]/70" />
        <div className="grid grid-cols-4 gap-1">
          <div className="h-5 rounded bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded bg-white dark:bg-[#1C1E1D]" />
          <div className="h-5 rounded bg-white dark:bg-[#1C1E1D]" />
        </div>
      </div>
    );
  }
  if (id === "ACCESOS_RAPIDOS") {
    return (
      <div aria-hidden="true" className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        <div className="h-4 rounded bg-[#005A70]/75" />
        <div className="h-4 rounded bg-white dark:bg-[#1C1E1D]" />
        <div className="h-4 rounded bg-white dark:bg-[#1C1E1D]" />
        <div className="h-4 rounded bg-white dark:bg-[#1C1E1D]" />
      </div>
    );
  }
  if (id === "CUMPLEANOS" || id === "PROXIMOS_CUMPLEANOS_MINISTERIO") {
    return (
      <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
        {[0, 1].map((i) => (
          <div key={i} className="flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 shrink-0 rounded-full bg-[#3BA3A8]/60" />
            <span className="h-2 flex-1 rounded bg-white dark:bg-[#1C1E1D]" />
            <span className="h-2.5 w-6 rounded-full bg-[#005A70]/30" />
          </div>
        ))}
      </div>
    );
  }
  if (id === "SIN_SERVICIO" || id === "DISCIPULADO_EN_CURSO") {
    return (
      <div aria-hidden="true" className="flex items-center justify-between rounded-lg bg-[#F7F5F0] p-2.5 dark:bg-[#242725]">
        <span className="h-5 w-10 rounded bg-[#005A70]/60" />
        <span className="h-2 w-20 rounded bg-white dark:bg-[#1C1E1D]" />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="space-y-1.5 rounded-lg bg-[#F7F5F0] p-2 dark:bg-[#242725]">
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded bg-[#005A70]/60" />
        <span className="h-2 flex-1 rounded bg-white dark:bg-[#1C1E1D]" />
      </div>
      <div className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded bg-[#3BA3A8]/60" />
        <span className="h-2 w-4/5 rounded bg-white dark:bg-[#1C1E1D]" />
      </div>
    </div>
  );
}

export function WidgetsInicioGallery() {
  const { usuario } = useAuth();

  const [widgets, setWidgets] = useState<
    Array<{ id: WidgetDashboardIdDto; visible: boolean; compacto?: boolean }>
  >([]);
  const [fijadosIds, setFijadosIds] = useState<string[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [alcanceGlobal, setAlcanceGlobal] = useState(true);
  const [mostrarSeguimientos, setMostrarSeguimientos] = useState(false);

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resumen, mins] = await Promise.all([
        samiWebApi.obtenerResumenDashboard(),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] }))
      ]);
      setMinisterios(mins.items);
      setAlcanceGlobal(resumen.alcance !== "MINISTERIOS_ASIGNADOS");
      setMostrarSeguimientos(Boolean(resumen.mostrarSeguimientos));

      const existentes = resumen.configuracionDashboard?.widgets ?? [];
      const normalizados = [
        ...existentes.filter((w) =>
          CATALOGO_WIDGETS.some((c) => c.id === w.id)
        ),
        ...CATALOGO_WIDGETS.filter(
          (c) => !existentes.some((w) => w.id === c.id)
        ).map((c) => ({
          id: c.id,
          visible: c.defaultVisible,
          compacto: true
        }))
      ];
      setWidgets(normalizados);
      setFijadosIds(resumen.configuracionDashboard?.ministeriosFijadosIds ?? []);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar tu configuración de Inicio."
      );
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const esPastoralOAdmin =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.ADMIN_SISTEMA ||
    usuario?.rol === RolSistema.PASTOR_ANCIANO;

  const autorizado = (id: WidgetDashboardIdDto): boolean => {
    if (id === "EMBUDO") return alcanceGlobal;
    if (id === "SEGUIMIENTOS") return mostrarSeguimientos;
    if (id === "SIN_SERVICIO" || id === "CELULAS_SIN_ENCARGADO") {
      return esPastoralOAdmin;
    }
    if (id === "EQUIPOS_CON_VACANTES") {
      return esPastoralOAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;
    }
    if (id === "ESCUELA_BIBLICA") {
      return ministerios.some((m) => m.admiteSubgrupos);
    }
    return true;
  };

  async function manejarGuardar(e: FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    setConfirmacion(null);
    try {
      const payload: ConfiguracionDashboardDto = {
        widgets,
        ministeriosFijadosIds: fijadosIds
      };
      await samiWebApi.guardarConfiguracionDashboard(payload);
      setConfirmacion("Preferencias de Inicio guardadas correctamente.");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar las preferencias."
      );
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
        <SkeletonCard lines={2} />
      </div>
    );
  }

  const widgetsVisiblesEnGaleria = widgets.filter((w) => autorizado(w.id));

  return (
    <form onSubmit={(e) => void manejarGuardar(e)} className="space-y-5">
      {error ? (
        <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      {confirmacion ? (
        <p className="flex items-center gap-2 rounded-xl bg-[#E6F2F4] p-3 text-sm font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{confirmacion}</span>
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {widgetsVisiblesEnGaleria.map((w, idx, arr) => {
          const meta = CATALOGO_WIDGETS.find((c) => c.id === w.id);
          if (!meta) return null;
          const esCompacto = w.compacto ?? true;
          return (
            <div
              key={w.id}
              className={`flex flex-col justify-between gap-3 rounded-2xl border p-3.5 transition ${
                w.visible
                  ? "border-[#005A70]/40 bg-white shadow-sm dark:border-[#67C6D4]/40 dark:bg-[#1C1E1D]"
                  : "border-[#E6E3DC] bg-[#F7F5F0]/60 opacity-75 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
              }`}
            >
              <div className="space-y-2">
                <WidgetWireframe id={w.id} />
                <div>
                  <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    {meta.titulo}
                  </p>
                  <p className="line-clamp-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    {meta.descripcion}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setWidgets((prev) =>
                        prev.map((item) =>
                          item.id === w.id
                            ? { ...item, visible: !item.visible }
                            : item
                        )
                      )
                    }
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                      w.visible
                        ? "bg-[#005A70] text-white"
                        : "bg-[#EFECE6] text-[#57534E] dark:bg-[#2B2E2C] dark:text-[#C8C4BC]"
                    }`}
                  >
                    {w.visible ? (
                      <Eye className="h-3 w-3" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>{w.visible ? "Visible" : "Oculto"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setWidgets((prev) =>
                        prev.map((item) =>
                          item.id === w.id
                            ? { ...item, compacto: !esCompacto }
                            : item
                        )
                      )
                    }
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      esCompacto
                        ? "border-[#005A70]/30 bg-[#E6F2F4] text-[#005A70] dark:border-[#67C6D4]/30 dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
                        : "border-[#E6E3DC] bg-white text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                    }`}
                  >
                    {esCompacto ? "Compacto" : "Expandido"}
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const prevItem = arr[idx - 1];
                      if (!prevItem) return;
                      setWidgets((prev) => {
                        const next = [...prev];
                        const a = next.findIndex((x) => x.id === w.id);
                        const b = next.findIndex((x) => x.id === prevItem.id);
                        if (a >= 0 && b >= 0) {
                          const tmp = next[a]!;
                          next[a] = next[b]!;
                          next[b] = tmp;
                        }
                        return next;
                      });
                    }}
                    aria-label={`Subir ${meta.titulo}`}
                    className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={idx === arr.length - 1}
                    onClick={() => {
                      const nextItem = arr[idx + 1];
                      if (!nextItem) return;
                      setWidgets((prev) => {
                        const next = [...prev];
                        const a = next.findIndex((x) => x.id === w.id);
                        const b = next.findIndex((x) => x.id === nextItem.id);
                        if (a >= 0 && b >= 0) {
                          const tmp = next[a]!;
                          next[a] = next[b]!;
                          next[b] = tmp;
                        }
                        return next;
                      });
                    }}
                    aria-label={`Bajar ${meta.titulo}`}
                    className="rounded-lg border border-[#E6E3DC] px-2 py-1 text-xs font-bold disabled:opacity-30 dark:border-[#2B2E2C]"
                  >
                    ↓
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {ministerios.length > 0 ? (
        <div className="space-y-2 rounded-2xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            <Pin className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
            <span>Ministerios Fijados ({fijadosIds.length})</span>
          </p>
          <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            Elegí qué áreas aparecen en acceso rápido dentro de la tarjeta «Ministerios Fijados».
          </p>
          <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-2 lg:grid-cols-3">
            {ministerios.map((m) => {
              const marcado = fijadosIds.includes(m.id);
              return (
                <label
                  key={m.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3 py-2 text-sm dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setFijadosIds((prev) => [...prev, m.id]);
                      } else {
                        setFijadosIds((prev) => prev.filter((id) => id !== m.id));
                      }
                    }}
                    className="h-4 w-4 accent-[#005A70]"
                  />
                  <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                    {m.nombre}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={guardando}
          className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
        >
          {guardando ? "Guardando..." : "Guardar preferencias"}
        </button>
      </div>
    </form>
  );
}
