"use client";

import { CheckSquare, Download, FileSpreadsheet, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  MinisterioWebItemDto,
  ReportesCongregacionalesResponseDto,
  ReporteTareasMinisterioResponseDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";

export interface ReporteMinisteriosTabProps {
  ministerios: MinisterioWebItemDto[];
  esAdmin: boolean;
  desde: string;
  hasta: string;
}

export function ReporteMinisteriosTab({
  ministerios,
  esAdmin,
  desde,
  hasta
}: ReporteMinisteriosTabProps) {
  const [ministerioId, setMinisterioId] = useState<string>(
    !esAdmin && ministerios.length === 1 ? (ministerios[0]?.id ?? "") : ""
  );
  const [resumen, setResumen] =
    useState<ReportesCongregacionalesResponseDto | null>(null);
  const [tareas, setTareas] =
    useState<ReporteTareasMinisterioResponseDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resMin, resTar] = await Promise.all([
        samiWebApi.obtenerReportesResumen({
          ministerioId: ministerioId || undefined,
          desde: desde || undefined,
          hasta: hasta || undefined
        }),
        samiWebApi
          .obtenerReporteTareasMinisterio({
            ministerioId: ministerioId || undefined,
            desde: desde || undefined,
            hasta: hasta || undefined
          })
          .catch(() => null)
      ]);
      setResumen(resMin);
      setTareas(resTar);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el reporte de ministerios."
      );
    } finally {
      setCargando(false);
    }
  }, [ministerioId, desde, hasta]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function exportarCapacidad(formato: "pdf" | "csv") {
    if (!resumen) return;
    setExportando(`cap-${formato}`);
    setError(null);
    try {
      const minActual = ministerios.find((m) => m.id === ministerioId);
      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: minActual
          ? `Reporte de Equipo · ${minActual.nombre}`
          : "Reporte de Equipos y Cobertura Ministerial",
        subtitulo:
          desde || hasta
            ? `Período ${desde || "Inicio"} a ${hasta || "Hoy"}`
            : "Distribución de líderes, colaboradores y asistentes",
        nombreArchivoBase: `SAMI-Equipos-Ministerios-${new Date().toISOString().slice(0, 10)}`,
        resumen: [
          `Ministerios analizados: ${resumen.capacidadMinisterios.length}`,
          `Personas únicas sirviendo: ${resumen.kpis.personasUnicasEnMinisterios}`
        ],
        kpiCards: [
          {
            etiqueta: "Ministerios",
            valor: String(resumen.capacidadMinisterios.length),
            color: "#005A70"
          },
          {
            etiqueta: "Sirviendo",
            valor: String(resumen.kpis.personasUnicasEnMinisterios),
            color: "#0F766E"
          },
          {
            etiqueta: "Total asignaciones",
            valor: String(
              resumen.capacidadMinisterios.reduce((a, m) => a + m.total, 0)
            ),
            color: "#B45309"
          }
        ],
        graficos:
          resumen.capacidadMinisterios.length > 0
            ? [
                {
                  titulo: "Integrantes por Ministerio",
                  barras: resumen.capacidadMinisterios.map((m) => ({
                    etiqueta: m.nombre,
                    valor: m.total,
                    etiquetaValor: `${m.total} (${m.equipoServidor} eq. / ${m.asistentes} as.)`,
                    color: "#005A70"
                  }))
                }
              ]
            : undefined,
        columnas: [
          "Ministerio",
          "Titulares",
          "Colaboradores",
          "Asistentes",
          "Ratio Asist./Líder",
          "Total"
        ],
        proporcionesColumnas: [30, 13, 16, 14, 15, 12],
        filas: resumen.capacidadMinisterios.map((m) => [
          m.nombre,
          String(m.titulares),
          String(m.servidores),
          String(m.asistentes),
          m.ratioAsistentesPorLider !== null
            ? `1 : ${m.ratioAsistentesPorLider}`
            : "—",
          String(m.total)
        ])
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar el reporte."
      );
    } finally {
      setExportando(null);
    }
  }

  async function exportarTareas(formato: "pdf" | "csv") {
    if (!tareas) return;
    setExportando(`tar-${formato}`);
    setError(null);
    try {
      const res = await samiWebApi.exportarTablaFiltrada({
        formato,
        titulo: `Reporte de Tareas · ${tareas.ministerioNombre}`,
        subtitulo:
          desde || hasta
            ? `Período ${desde || "Inicio"} a ${hasta || "Hoy"}`
            : "Distribución de servicio y carga por integrante",
        nombreArchivoBase: `SAMI-Tareas-Ministerio-${new Date().toISOString().slice(0, 10)}`,
        resumen: [
          `Alcance: ${tareas.ministerioNombre}`,
          `Total asignaciones: ${tareas.kpis.totalAsignaciones} (${tareas.kpis.tasaCumplimientoPct}% completadas)`
        ],
        kpiCards: [
          {
            etiqueta: "Asignaciones",
            valor: String(tareas.kpis.totalAsignaciones),
            color: "#005A70"
          },
          {
            etiqueta: "Completadas",
            valor: String(tareas.kpis.completadas),
            detalle: `${tareas.kpis.tasaCumplimientoPct}%`,
            color: "#0F766E"
          },
          {
            etiqueta: "Pendientes",
            valor: String(tareas.kpis.pendientes),
            color: "#B45309"
          },
          {
            etiqueta: "Participantes",
            valor: String(tareas.kpis.personasParticipantes),
            color: "#334155"
          }
        ],
        graficos:
          tareas.porTipoTarea.length > 0
            ? [
                {
                  titulo: "Asignaciones por tipo de tarea",
                  barras: tareas.porTipoTarea.map((t) => ({
                    etiqueta: t.nombre,
                    valor: t.totalAsignaciones,
                    etiquetaValor: `${t.totalAsignaciones} (${t.porcentajeDelTotal}%)`,
                    color: t.color
                  }))
                }
              ]
            : undefined,
        columnas: [
          "Integrante",
          "Total tareas",
          "Completadas",
          "Tareas principales"
        ],
        proporcionesColumnas: [30, 15, 15, 40],
        filas: tareas.porPersona.map((p) => [
          p.nombreCompleto,
          String(p.totalAsignaciones),
          String(p.completadas),
          p.tiposPrincipales.join(", ") || "—"
        ])
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar el reporte de tareas."
      );
    } finally {
      setExportando(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Selector de Ministerio */}
      <BentoCard className="print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="rep-tab-min"
              className="text-xs font-semibold uppercase tracking-wider text-[#78746C]"
            >
              Ministerio:
            </label>
            <select
              id="rep-tab-min"
              value={ministerioId}
              onChange={(e) => setMinisterioId(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-sm font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">
                {esAdmin ? "Todos los ministerios" : "Todos mis ministerios"}
              </option>
              {ministerios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={Boolean(exportando) || !resumen}
              onClick={() => void exportarCapacidad("pdf")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Equipos PDF</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportando) || !resumen}
              onClick={() => void exportarCapacidad("csv")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
              <span>Equipos Excel</span>
            </button>
          </div>
        </div>
      </BentoCard>

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {cargando || !resumen ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Cargando estadísticas de ministerios...
        </div>
      ) : (
        <>
          {/* Cobertura: Líderes+Colaboradores vs Asistentes */}
          <BentoCard>
            <div className="mb-3 flex items-center gap-2">
              <Users className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
              <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Cobertura por Ministerio (Líderes + Colaboradores vs Asistentes)
              </h3>
            </div>

            {resumen.capacidadMinisterios.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#6E6B63]">
                No hay ministerios disponibles en tu alcance.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={resumen.capacidadMinisterios}
                      margin={{ top: 8, right: 16, left: -12, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6E3DC" />
                      <XAxis dataKey="nombre" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="equipoServidor"
                        name="Líderes + Colaboradores"
                        fill="#005A70"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="asistentes"
                        name="Asistentes"
                        fill="#5499A8"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {resumen.capacidadMinisterios.map((m) => (
                    <div
                      key={m.ministerioId}
                      className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
                    >
                      <p className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {m.nombre}
                      </p>
                      <p className="mt-1 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {m.titulares} tit. · {m.servidores} colab. ·{" "}
                        {m.asistentes} asist.
                      </p>
                      <p className="mt-1.5 text-xs font-semibold text-[#005A70] dark:text-[#7DD3DF]">
                        {m.ratioAsistentesPorLider !== null
                          ? `1 líder/colab. abarca ${m.ratioAsistentesPorLider} asistentes`
                          : "Sin asistentes registrados"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </BentoCard>

          {/* Reporte de Tareas del Ministerio */}
          {tareas ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  <CheckSquare className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Tareas de Equipo · {tareas.ministerioNombre}</span>
                </h3>
                <div className="flex gap-1.5 print:hidden">
                  <button
                    type="button"
                    disabled={Boolean(exportando)}
                    onClick={() => void exportarTareas("pdf")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Tareas PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(exportando)}
                    onClick={() => void exportarTareas("csv")}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
                    <span>Tareas Excel</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <BentoCard>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    Asignaciones
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                    {tareas.kpis.totalAsignaciones}
                  </p>
                </BentoCard>
                <BentoCard>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    Cumplimiento
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                    {tareas.kpis.tasaCumplimientoPct}%
                  </p>
                  <p className="mt-1 text-xs text-[#6E6B63]">
                    {tareas.kpis.completadas} completadas
                  </p>
                </BentoCard>
                <BentoCard>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    Pendientes
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#B45309]">
                    {tareas.kpis.pendientes}
                  </p>
                </BentoCard>
                <BentoCard>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    Personas sirviendo
                  </p>
                  <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                    {tareas.kpis.personasParticipantes}
                  </p>
                </BentoCard>
              </div>

              {tareas.porTipoTarea.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <BentoCard>
                    <h4 className="mb-3 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Distribución por tipo de tarea
                    </h4>
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={tareas.porTipoTarea.slice(0, 10)}
                          layout="vertical"
                          margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            stroke="#E6E3DC"
                          />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis
                            dataKey="nombre"
                            type="category"
                            width={110}
                            tick={{ fontSize: 11 }}
                          />
                          <Tooltip />
                          <Bar
                            dataKey="totalAsignaciones"
                            name="Asignaciones"
                            radius={[0, 6, 6, 0]}
                          >
                            {tareas.porTipoTarea.slice(0, 10).map((entry) => (
                              <Cell
                                key={entry.tipoTareaId}
                                fill={entry.color || "#005A70"}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </BentoCard>

                  <BentoCard>
                    <h4 className="mb-3 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Carga de servicio por integrante
                    </h4>
                    <div className="max-h-56 divide-y divide-[#EFECE6] overflow-y-auto dark:divide-[#2B2E2C]">
                      {tareas.porPersona.map((p) => (
                        <div
                          key={p.personaId}
                          className="flex items-center justify-between gap-2 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {p.nombreCompleto}
                            </p>
                            <p className="truncate text-xs text-[#6E6B63]">
                              {p.tiposPrincipales.join(", ")}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                            {p.totalAsignaciones} tarea
                            {p.totalAsignaciones === 1 ? "" : "s"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </BentoCard>
                </div>
              ) : (
                <BentoCard>
                  <p className="py-4 text-center text-sm text-[#6E6B63]">
                    Todavía no hay tareas asignadas en este período. Crealas
                    desde la subsección &ldquo;Tareas&rdquo; dentro del portal
                    del ministerio.
                  </p>
                </BentoCard>
              )}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}
