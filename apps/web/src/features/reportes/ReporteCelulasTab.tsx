"use client";

import {
  AlertTriangle,
  BookOpen,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Search,
  Square,
  X
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
  CelulaResumenDto,
  MinisterioWebItemDto,
  ReporteCelulasResponseDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";
import { coincideTextoNormalizado } from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";

export interface ReporteCelulasTabProps {
  ministerios: MinisterioWebItemDto[];
  desde: string;
  hasta: string;
}

export function ReporteCelulasTab({
  ministerios,
  desde,
  hasta
}: ReporteCelulasTabProps) {
  const [celulasDisponibles, setCelulasDisponibles] = useState<
    CelulaResumenDto[]
  >([]);
  const [filtroMinisterio, setFiltroMinisterio] = useState<string>("TODOS");
  const [busquedaCelula, setBusquedaCelula] = useState("");
  const [celulasSeleccionadas, setCelulasSeleccionadas] = useState<string[]>(
    []
  );

  const [reporte, setReporte] = useState<ReporteCelulasResponseDto | null>(
    null
  );
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState<string | null>(null);

  // Sub-vista de detalle dentro de Células
  const [tablaActiva, setTablaActiva] = useState<
    "celulas" | "miembros" | "temas"
  >("celulas");
  const [busquedaDetalle, setBusquedaDetalle] = useState("");
  const [soloBajaAsistencia, setSoloBajaAsistencia] = useState(false);
  const [pageDetalle, setPageDetalle] = useState(1);
  const [pageSizeDetalle, setPageSizeDetalle] = useState(15);

  useEffect(() => {
    samiWebApi
      .listarCelulas()
      .then((res) => setCelulasDisponibles(res.items))
      .catch(() => setCelulasDisponibles([]));
  }, []);

  const celulasVisiblesSelector = useMemo(() => {
    const q = busquedaCelula.trim();
    return celulasDisponibles.filter((c) => {
      if (filtroMinisterio === "SIN_MINISTERIO" && c.ministerioId !== null) {
        return false;
      }
      if (
        filtroMinisterio !== "TODOS" &&
        filtroMinisterio !== "SIN_MINISTERIO" &&
        c.ministerioId !== filtroMinisterio
      ) {
        return false;
      }
      if (!q) return true;
      return (
        coincideTextoNormalizado(c.nombre, q) ||
        (c.ministerioNombre &&
          coincideTextoNormalizado(c.ministerioNombre, q)) ||
        c.encargados.some((e) => coincideTextoNormalizado(e.nombreCompleto, q))
      );
    });
  }, [celulasDisponibles, filtroMinisterio, busquedaCelula]);

  const cargarReporte = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await samiWebApi.obtenerReportesCelulas({
        celulaIds:
          celulasSeleccionadas.length > 0 ? celulasSeleccionadas : undefined,
        ministerioId:
          celulasSeleccionadas.length === 0 && filtroMinisterio !== "TODOS"
            ? filtroMinisterio
            : undefined,
        desde: desde || undefined,
        hasta: hasta || undefined
      });
      setReporte(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el reporte de células."
      );
    } finally {
      setCargando(false);
    }
  }, [celulasSeleccionadas, filtroMinisterio, desde, hasta]);

  useEffect(() => {
    void cargarReporte();
  }, [cargarReporte]);

  useEffect(() => {
    setPageDetalle(1);
  }, [tablaActiva, busquedaDetalle, soloBajaAsistencia]);

  function toggleCelula(id: string) {
    setCelulasSeleccionadas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function seleccionarVisibles() {
    setCelulasSeleccionadas(celulasVisiblesSelector.map((c) => c.id));
  }

  const miembrosFiltrados = useMemo(() => {
    const base = reporte?.asistenciaPorMiembro ?? [];
    const q = busquedaDetalle.trim();
    return base.filter((m) => {
      if (
        soloBajaAsistencia &&
        !(m.encuentrosTotales > 0 && m.porcentajeAsistencia < 50)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        coincideTextoNormalizado(m.nombreCompleto, q) ||
        coincideTextoNormalizado(m.celulaNombre, q)
      );
    });
  }, [reporte, busquedaDetalle, soloBajaAsistencia]);

  const temasFiltrados = useMemo(() => {
    const base = reporte?.temasHablados ?? [];
    const q = busquedaDetalle.trim();
    if (!q) return base;
    return base.filter(
      (t) =>
        coincideTextoNormalizado(t.tema, q) ||
        coincideTextoNormalizado(t.celulaNombre, q) ||
        coincideTextoNormalizado(t.lugar, q)
    );
  }, [reporte, busquedaDetalle]);

  async function exportarReporte(
    tipo: "resumen_celulas" | "asistencia_miembros" | "temas_celulas",
    formato: "pdf" | "csv"
  ) {
    if (!reporte) return;
    const key = `${tipo}-${formato}`;
    setExportando(key);
    setError(null);
    try {
      const subPeriodo =
        desde || hasta
          ? `Período ${desde || "Inicio"} a ${hasta || "Hoy"}`
          : "Período completo";

      if (tipo === "resumen_celulas") {
        const res = await samiWebApi.exportarTablaFiltrada({
          formato,
          titulo: "Reporte de Asistencia por Célula",
          subtitulo: `${subPeriodo} · ${reporte.kpis.totalCelulasAnalizadas} célula(s) analizada(s)`,
          nombreArchivoBase: `SAMI-Asistencia-Celulas-${new Date().toISOString().slice(0, 10)}`,
          resumen: [
            `Células incluidas: ${reporte.kpis.totalCelulasAnalizadas}`,
            `Encuentros registrados: ${reporte.kpis.totalEncuentros}`,
            `Asistencia promedio general: ${reporte.kpis.porcentajeAsistenciaPromedio}%`
          ],
          kpiCards: [
            {
              etiqueta: "Células",
              valor: String(reporte.kpis.totalCelulasAnalizadas),
              color: "#005A70"
            },
            {
              etiqueta: "Encuentros",
              valor: String(reporte.kpis.totalEncuentros),
              color: "#0F766E"
            },
            {
              etiqueta: "Asistencia prom.",
              valor: `${reporte.kpis.porcentajeAsistenciaPromedio}%`,
              color: "#005A70"
            },
            {
              etiqueta: "Baja asistencia",
              valor: String(reporte.kpis.miembrosConBajaAsistencia),
              detalle: "Miembros < 50%",
              color: "#B45309"
            }
          ],
          graficos:
            reporte.asistenciaPorCelula.length > 0
              ? [
                  {
                    titulo: "Porcentaje de asistencia por célula",
                    subtitulo: "Comparativa de asistencia promedio en encuentros",
                    maxValor: 100,
                    unidad: "%",
                    barras: reporte.asistenciaPorCelula.map((c) => ({
                      etiqueta: c.nombre,
                      valor: c.porcentajeAsistencia,
                      etiquetaValor: `${c.porcentajeAsistencia}%`,
                      color: c.colorAcento
                    }))
                  }
                ]
              : undefined,
          columnas: [
            "Célula",
            "Ministerio",
            "Integrantes",
            "Encuentros",
            "Prom. Pres.",
            "% Asistencia"
          ],
          proporcionesColumnas: [25, 22, 12, 13, 14, 14],
          filas: reporte.asistenciaPorCelula.map((c) => [
            c.nombre,
            c.ministerioNombre || "Independiente",
            String(c.totalIntegrantes),
            String(c.totalEncuentros),
            String(c.promedioPresentes),
            `${c.porcentajeAsistencia}%`
          ])
        });
        descargarBlobArchivo(res.blob, res.filename);
      } else if (tipo === "asistencia_miembros") {
        const res = await samiWebApi.exportarTablaFiltrada({
          formato,
          titulo: "Porcentaje de Asistencia por Miembro de Célula",
          subtitulo: `${subPeriodo} · ${miembrosFiltrados.length} integrante(s)${soloBajaAsistencia ? " (solo baja asistencia < 50%)" : ""}`,
          nombreArchivoBase: `SAMI-Asistencia-Miembros-Celula-${new Date().toISOString().slice(0, 10)}`,
          resumen: [
            `Integrantes listados: ${miembrosFiltrados.length}`,
            `Miembros con baja asistencia (< 50%): ${reporte.kpis.miembrosConBajaAsistencia}`
          ],
          kpiCards: [
            {
              etiqueta: "Integrantes",
              valor: String(miembrosFiltrados.length),
              color: "#005A70"
            },
            {
              etiqueta: "Asistencia prom.",
              valor: `${reporte.kpis.porcentajeAsistenciaPromedio}%`,
              color: "#0F766E"
            },
            {
              etiqueta: "Requieren cuidado",
              valor: String(reporte.kpis.miembrosConBajaAsistencia),
              detalle: "< 50% asistencia",
              color: "#B45309"
            }
          ],
          graficos:
            miembrosFiltrados.length > 0
              ? [
                  {
                    titulo: "Participación por integrante (primeros 12 del listado)",
                    maxValor: 100,
                    unidad: "%",
                    barras: miembrosFiltrados.slice(0, 12).map((m) => ({
                      etiqueta: m.nombreCompleto,
                      valor: m.porcentajeAsistencia,
                      etiquetaValor: `${m.porcentajeAsistencia}%`,
                      color:
                        m.porcentajeAsistencia < 50 ? "#B45309" : "#005A70"
                    }))
                  }
                ]
              : undefined,
          columnas: [
            "Miembro",
            "Célula",
            "Rol",
            "Presente",
            "% Asistencia",
            "Última vez"
          ],
          proporcionesColumnas: [27, 23, 13, 12, 13, 12],
          filas: miembrosFiltrados.map((m) => [
            m.nombreCompleto,
            m.celulaNombre,
            m.rolEnCelula === "ENCARGADO" ? "Encargado" : "Asistente",
            `${m.encuentrosPresente}/${m.encuentrosTotales}`,
            `${m.porcentajeAsistencia}%`,
            m.ultimaAsistencia || "—"
          ])
        });
        descargarBlobArchivo(res.blob, res.filename);
      } else {
        const res = await samiWebApi.exportarTablaFiltrada({
          formato,
          titulo: "Reporte de Temas Hablados en Células",
          subtitulo: `${subPeriodo} · ${temasFiltrados.length} encuentro(s)`,
          nombreArchivoBase: `SAMI-Temas-Celulas-${new Date().toISOString().slice(0, 10)}`,
          resumen: [
            `Temas registrados en el período: ${temasFiltrados.length}`,
            `Células analizadas: ${reporte.kpis.totalCelulasAnalizadas}`
          ],
          kpiCards: [
            {
              etiqueta: "Encuentros",
              valor: String(temasFiltrados.length),
              color: "#005A70"
            },
            {
              etiqueta: "Asistencia prom.",
              valor: `${reporte.kpis.porcentajeAsistenciaPromedio}%`,
              color: "#0F766E"
            }
          ],
          columnas: ["Fecha", "Célula", "Tema hablado", "Lugar", "Asistencia"],
          proporcionesColumnas: [14, 22, 34, 16, 14],
          filas: temasFiltrados.map((t) => [
            t.fecha,
            t.celulaNombre,
            t.tema,
            t.lugar || "—",
            `${t.totalPresentes}/${t.totalIntegrantes} (${t.porcentajeAsistencia}%)`
          ])
        });
        descargarBlobArchivo(res.blob, res.filename);
      }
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

  return (
    <div className="space-y-5">
      {/* Selector flexible de Células (por ministerio + búsqueda + multiselección) */}
      <BentoCard className="print:hidden">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Seleccionar células a analizar
              </h2>
              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Filtrá por ministerio o elegí manualmente las células que
                necesités comparar hoy.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {celulasVisiblesSelector.length > 0 ? (
                <button
                  type="button"
                  onClick={seleccionarVisibles}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#005A70] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#7DD3DF]"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>Seleccionar visibles ({celulasVisiblesSelector.length})</span>
                </button>
              ) : null}
              {celulasSeleccionadas.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setCelulasSeleccionadas([])}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar ({celulasSeleccionadas.length})</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <input
                type="text"
                value={busquedaCelula}
                onChange={(e) => setBusquedaCelula(e.target.value)}
                placeholder="Buscar célula o encargado..."
                className="min-h-[38px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-xs text-[#1C1B18] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            {ministerios.length > 0 ? (
              <select
                aria-label="Filtrar células por ministerio"
                value={filtroMinisterio}
                onChange={(e) => {
                  setFiltroMinisterio(e.target.value);
                  setCelulasSeleccionadas([]);
                }}
                className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="TODOS">Todos los ministerios</option>
                <option value="SIN_MINISTERIO">Independientes</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {celulasVisiblesSelector.length > 0 ? (
            <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pt-1">
              {celulasVisiblesSelector.map((c) => {
                const sel = celulasSeleccionadas.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggleCelula(c.id)}
                    style={
                      sel
                        ? {
                            backgroundColor: c.colorAcento || "#005A70",
                            borderColor: c.colorAcento || "#005A70",
                            color: "#FFFFFF"
                          }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold transition ${
                      sel
                        ? ""
                        : "border-[#E6E3DC] bg-[#F7F5F0] text-[#1C1B18] hover:border-[#005A70]/50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    }`}
                  >
                    {sel ? (
                      <CheckSquare className="h-3.5 w-3.5" />
                    ) : (
                      <Square className="h-3.5 w-3.5 opacity-60" />
                    )}
                    <span>{c.nombre}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[#6E6B63]">
              No hay células visibles con ese filtro.
            </p>
          )}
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

      {cargando || !reporte ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center text-sm text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Calculando indicadores de células...
        </div>
      ) : (
        <>
          {/* 4 KPIs de decisión */}
          <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <BentoCard>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                Células analizadas
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {reporte.kpis.totalCelulasAnalizadas}
              </p>
            </BentoCard>

            <BentoCard>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                Encuentros registrados
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {reporte.kpis.totalEncuentros}
              </p>
              <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Prom. {reporte.kpis.promedioPresentesPorEncuentro} pers./encuentro
              </p>
            </BentoCard>

            <BentoCard>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                Asistencia promedio
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
                {reporte.kpis.porcentajeAsistenciaPromedio}%
              </p>
            </BentoCard>

            <BentoCard>
              <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#B45309]">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Baja asistencia</span>
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums text-[#B45309]">
                {reporte.kpis.miembrosConBajaAsistencia}
              </p>
              <p className="mt-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Integrantes por debajo del 50%
              </p>
            </BentoCard>
          </section>

          {/* 2 Gráficos limpios */}
          {reporte.asistenciaPorCelula.length > 0 ? (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <BentoCard>
                <h3 className="mb-1 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  % de Asistencia por Célula
                </h3>
                <p className="mb-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Comparativa del porcentaje promedio de asistencia.
                </p>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={reporte.asistenciaPorCelula.slice(0, 10)}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6E3DC" />
                      <XAxis
                        type="number"
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 11 }}
                      />
                      <YAxis
                        dataKey="nombre"
                        type="category"
                        width={110}
                        tick={{ fontSize: 11 }}
                      />
                      <Tooltip
                        formatter={(val) => [`${val}%`, "Asistencia"]}
                      />
                      <Bar dataKey="porcentajeAsistencia" radius={[0, 6, 6, 0]}>
                        {reporte.asistenciaPorCelula
                          .slice(0, 10)
                          .map((entry) => (
                            <Cell
                              key={entry.celulaId}
                              fill={entry.colorAcento || "#005A70"}
                            />
                          ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </BentoCard>

              <BentoCard>
                <h3 className="mb-1 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Evolución de Asistencia
                </h3>
                <p className="mb-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                  Porcentaje promedio registrado por fecha de encuentro.
                </p>
                {reporte.evolucionAsistencia.length === 0 ? (
                  <p className="py-16 text-center text-sm text-[#6E6B63]">
                    Todavía no hay suficientes encuentros para graficar la
                    evolución.
                  </p>
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reporte.evolucionAsistencia}
                        margin={{ top: 4, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E6E3DC" />
                        <XAxis dataKey="etiqueta" tick={{ fontSize: 11 }} />
                        <YAxis
                          domain={[0, 100]}
                          tickFormatter={(v) => `${v}%`}
                          tick={{ fontSize: 11 }}
                        />
                        <Tooltip
                          formatter={(val) => [`${val}%`, "Asistencia prom."]}
                        />
                        <Bar
                          dataKey="porcentajePromedio"
                          fill="#005A70"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </BentoCard>
            </section>
          ) : null}

          {/* Tablas detalladas + Exportación PDF (con gráficos) y Excel */}
          <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#EFECE6] p-4 dark:border-[#2B2E2C]">
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F7F5F0] p-1 dark:bg-[#242725]">
                {(
                  [
                    {
                      id: "celulas",
                      label: `Por célula (${reporte.asistenciaPorCelula.length})`
                    },
                    {
                      id: "miembros",
                      label: `Por miembro (${reporte.asistenciaPorMiembro.length})`
                    },
                    {
                      id: "temas",
                      label: `Temas hablados (${reporte.temasHablados.length})`
                    }
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTablaActiva(t.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      tablaActiva === t.id
                        ? "bg-[#005A70] text-white"
                        : "text-[#6E6B63] hover:text-[#1C1B18] dark:text-[#9E9B93]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 print:hidden">
                {(() => {
                  const tipoExp =
                    tablaActiva === "celulas"
                      ? "resumen_celulas"
                      : tablaActiva === "miembros"
                        ? "asistencia_miembros"
                        : "temas_celulas";
                  return (
                    <>
                      <button
                        type="button"
                        disabled={Boolean(exportando)}
                        onClick={() => void exportarReporte(tipoExp, "pdf")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>
                          {exportando === `${tipoExp}-pdf`
                            ? "Generando..."
                            : "Descargar PDF"}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(exportando)}
                        onClick={() => void exportarReporte(tipoExp, "csv")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3 text-xs font-semibold text-[#1C1B18] hover:bg-[#F5F3EE] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5 text-[#0F766E]" />
                        <span>Excel</span>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {tablaActiva !== "celulas" ? (
              <div className="flex flex-wrap items-center gap-2 border-b border-[#EFECE6] px-4 py-3 dark:border-[#2B2E2C]">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]" />
                  <input
                    type="text"
                    value={busquedaDetalle}
                    onChange={(e) => setBusquedaDetalle(e.target.value)}
                    placeholder={
                      tablaActiva === "miembros"
                        ? "Buscar miembro o célula..."
                        : "Buscar por tema, célula o lugar..."
                    }
                    className="h-9 w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-xs text-[#1C1B18] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>
                {tablaActiva === "miembros" ? (
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E6E3DC] px-3 py-1.5 text-xs font-semibold text-[#1C1B18] dark:border-[#2B2E2C] dark:text-[#F3F2EE]">
                    <input
                      type="checkbox"
                      checked={soloBajaAsistencia}
                      onChange={(e) => setSoloBajaAsistencia(e.target.checked)}
                      className="h-4 w-4 accent-[#B45309]"
                    />
                    <span>Solo baja asistencia (&lt; 50%)</span>
                  </label>
                ) : null}
              </div>
            ) : null}

            {/* Tabla 1: Por Célula */}
            {tablaActiva === "celulas" ? (
              reporte.asistenciaPorCelula.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#6E6B63]">
                  No hay células para mostrar con estos filtros.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                        <th className="px-4 py-3">Célula</th>
                        <th className="px-4 py-3">Ministerio</th>
                        <th className="px-4 py-3 text-right">Integrantes</th>
                        <th className="px-4 py-3 text-right">Encuentros</th>
                        <th className="px-4 py-3 text-right">Prom. Pres.</th>
                        <th className="px-4 py-3 text-right">% Asistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {reporte.asistenciaPorCelula.map((c) => (
                        <tr key={c.celulaId}>
                          <td className="px-4 py-3 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: c.colorAcento }}
                              />
                              <span>{c.nombre}</span>
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                            {c.ministerioNombre || "Independiente"}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {c.totalIntegrantes}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {c.totalEncuentros}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">
                            {c.promedioPresentes}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                                c.porcentajeAsistencia >= 70
                                  ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                  : c.porcentajeAsistencia >= 50
                                    ? "bg-[#FEF3E6] text-[#B45309]"
                                    : "bg-[#FDECEC] text-[#B91C1C]"
                              }`}
                            >
                              {c.porcentajeAsistencia}%
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : tablaActiva === "miembros" ? (
              miembrosFiltrados.length === 0 ? (
                <p className="p-8 text-center text-sm text-[#6E6B63]">
                  Sin integrantes para ese filtro.
                </p>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                          <th className="px-4 py-3">Miembro</th>
                          <th className="px-4 py-3">Célula</th>
                          <th className="px-4 py-3 text-right">Asistencias</th>
                          <th className="px-4 py-3 text-right">% Asistencia</th>
                          <th className="px-4 py-3 text-right">Última vez</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                        {miembrosFiltrados
                          .slice(
                            (pageDetalle - 1) * pageSizeDetalle,
                            pageDetalle * pageSizeDetalle
                          )
                          .map((m) => (
                            <tr key={`${m.celulaId}-${m.personaId}`}>
                              <td className="px-4 py-3 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                                {m.nombreCompleto}
                              </td>
                              <td className="px-4 py-3 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                                {m.celulaNombre}
                              </td>
                              <td className="px-4 py-3 text-right text-xs tabular-nums">
                                {m.encuentrosPresente} / {m.encuentrosTotales}
                              </td>
                              <td className="px-4 py-3 text-right">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                                    m.porcentajeAsistencia >= 70
                                      ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                                      : m.porcentajeAsistencia >= 50
                                        ? "bg-[#FEF3E6] text-[#B45309]"
                                        : "bg-[#FDECEC] text-[#B91C1C]"
                                  }`}
                                >
                                  {m.porcentajeAsistencia}%
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right text-xs tabular-nums text-[#6E6B63]">
                                {m.ultimaAsistencia || "—"}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                  <PaginationBar
                    totalItems={miembrosFiltrados.length}
                    page={pageDetalle}
                    pageSize={pageSizeDetalle}
                    pageSizeOptions={[15, 30, 50]}
                    itemLabel="miembros"
                    onPageChange={setPageDetalle}
                    onPageSizeChange={setPageSizeDetalle}
                  />
                </>
              )
            ) : temasFiltrados.length === 0 ? (
              <div className="p-8 text-center">
                <BookOpen className="mx-auto h-7 w-7 text-[#78746C]" />
                <p className="mt-2 text-sm text-[#6E6B63]">
                  No hay temas registrados en el período seleccionado.
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                        <th className="px-4 py-3">Fecha</th>
                        <th className="px-4 py-3">Célula</th>
                        <th className="px-4 py-3">Tema hablado</th>
                        <th className="px-4 py-3">Lugar</th>
                        <th className="px-4 py-3 text-right">Asistencia</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                      {temasFiltrados
                        .slice(
                          (pageDetalle - 1) * pageSizeDetalle,
                          pageDetalle * pageSizeDetalle
                        )
                        .map((t) => (
                          <tr key={t.encuentroId}>
                            <td className="px-4 py-3 text-xs font-semibold tabular-nums text-[#6E6B63]">
                              {t.fecha}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                style={{
                                  backgroundColor: `${t.celulaColor}1A`,
                                  color: t.celulaColor
                                }}
                                className="rounded-full px-2 py-0.5 text-xs font-semibold"
                              >
                                {t.celulaNombre}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {t.tema}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#6E6B63]">
                              {t.lugar || "—"}
                            </td>
                            <td className="px-4 py-3 text-right text-xs font-semibold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                              {t.totalPresentes}/{t.totalIntegrantes} (
                              {t.porcentajeAsistencia}%)
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <PaginationBar
                  totalItems={temasFiltrados.length}
                  page={pageDetalle}
                  pageSize={pageSizeDetalle}
                  pageSizeOptions={[15, 30, 50]}
                  itemLabel="temas"
                  onPageChange={setPageDetalle}
                  onPageSizeChange={setPageSizeDetalle}
                />
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}
