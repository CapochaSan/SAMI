"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  FormatoReporteExportableDto,
  ReportesCongregacionalesResponseDto,
  TipoReporteExportableDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";

const COLORES_ETARIO = [
  "#005A70",
  "#33A1A6",
  "#F28C1B",
  "#64748B",
  "#0F766E",
  "#A8A29E"
];

const COLORES_EMBUDO: Record<string, string> = {
  VISITANTE_NUEVO: "#F28C1B",
  ASISTENTE_RECURRENTE: "#33A1A6",
  EN_DISCIPULADO: "#0284C7",
  MIEMBRO_BAUTIZADO: "#005A70",
  LIDER_ACTIVO: "#15803D",
  INACTIVO: "#64748B"
};

interface BotonExportConfig {
  id: string;
  label: string;
  tipo: TipoReporteExportableDto;
  formato: FormatoReporteExportableDto;
  icon: string;
  estilo: "primary" | "secondary";
}

const BOTONES_EXPORTACION: BotonExportConfig[] = [
  {
    id: "directorio-csv",
    label: "Directorio General (CSV)",
    tipo: "directorio",
    formato: "csv",
    icon: "📄",
    estilo: "secondary"
  },
  {
    id: "ministerios-pdf",
    label: "Nómina de Ministerios (PDF)",
    tipo: "ministerios",
    formato: "pdf",
    icon: "📑",
    estilo: "primary"
  },
  {
    id: "seguimiento-csv",
    label: "Seguimiento y Retención (CSV)",
    tipo: "seguimiento",
    formato: "csv",
    icon: "📈",
    estilo: "secondary"
  },
  {
    id: "cumpleanos-pdf",
    label: "Cumpleaños del Mes (PDF)",
    tipo: "cumpleanos",
    formato: "pdf",
    icon: "🎂",
    estilo: "primary"
  }
];

export function ReportesView() {
  const [reporte, setReporte] =
    useState<ReportesCongregacionalesResponseDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const [exportandoId, setExportandoId] = useState<string | null>(null);
  const [mensajeExportacion, setMensajeExportacion] = useState<string | null>(
    null
  );
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);

  const cargarReportes = useCallback(
    async (rango?: { desde?: string; hasta?: string }) => {
      setCargando(true);
      setError(null);
      try {
        const data = await samiWebApi.obtenerReportesResumen({
          desde: rango?.desde || undefined,
          hasta: rango?.hasta || undefined
        });
        setReporte(data);
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar las estadísticas en este momento."
        );
      } finally {
        setCargando(false);
      }
    },
    []
  );

  useEffect(() => {
    void cargarReportes();
  }, [cargarReportes]);

  function manejarAplicarPeriodo(e: FormEvent) {
    e.preventDefault();
    void cargarReportes({ desde, hasta });
  }

  function manejarLimpiarPeriodo() {
    setDesde("");
    setHasta("");
    void cargarReportes();
  }

  async function manejarExportar(btn: BotonExportConfig) {
    setExportandoId(btn.id);
    setMensajeExportacion(null);
    setErrorExportacion(null);

    try {
      const { blob, filename } = await samiWebApi.exportarReporte({
        tipo: btn.tipo,
        formato: btn.formato,
        desde: desde || undefined,
        hasta: hasta || undefined
      });

      const url = window.URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = filename;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      window.URL.revokeObjectURL(url);

      setMensajeExportacion(
        `¡Descarga lista! Se generó el archivo oficial "${filename}".`
      );
    } catch (err) {
      setErrorExportacion(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos generar la exportación solicitada."
      );
    } finally {
      setExportandoId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
            Indicadores Pastorales · RN-04 / RN-06
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
            Reportes Estadísticos
          </h1>
          <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
            Métricas agregadas y exportación oficial de Iglesia Río de Vida
            {reporte?.alcance === "MINISTERIOS_ASIGNADOS"
              ? " · Vista filtrada por tus ministerios asignados."
              : " · Vista congregacional completa."}
          </p>
        </div>

        {/* Filtro de período */}
        <form
          onSubmit={manejarAplicarPeriodo}
          className="flex flex-wrap items-end gap-2"
        >
          <div>
            <label
              htmlFor="rep-desde"
              className="mb-1 block text-xs font-bold uppercase text-[#57534E] dark:text-stone-400"
            >
              Desde
            </label>
            <input
              id="rep-desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="min-h-[46px] rounded-xl border border-[#E7E5E0] bg-white px-3 text-base text-[#18181B] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5]"
            />
          </div>
          <div>
            <label
              htmlFor="rep-hasta"
              className="mb-1 block text-xs font-bold uppercase text-[#57534E] dark:text-stone-400"
            >
              Hasta
            </label>
            <input
              id="rep-hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="min-h-[46px] rounded-xl border border-[#E7E5E0] bg-white px-3 text-base text-[#18181B] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[46px] rounded-xl bg-brand-petrol px-4 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
          >
            Aplicar
          </button>
          {desde || hasta ? (
            <button
              type="button"
              onClick={manejarLimpiarPeriodo}
              className="min-h-[46px] rounded-xl border border-[#E7E5E0] bg-white px-3.5 text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300"
            >
              ✕ Limpiar
            </button>
          ) : null}
        </form>
      </header>

      {/* Barra Superior: Centro de Exportación Oficial (1 clic) */}
      <BentoCard
        accent="petrol"
        title="Centro de Exportación Oficial (1 clic)"
        subtitle="Descargá nóminas limpias en Excel (CSV UTF-8) o informes listos para imprimir en PDF. Nunca incluye notas confidenciales (RN-06)."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {BOTONES_EXPORTACION.map((btn) => {
            const cargandoBtn = exportandoId === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={exportandoId !== null}
                onClick={() => void manejarExportar(btn)}
                className={`inline-flex min-h-[54px] items-center justify-center gap-2 rounded-xl px-4 text-base font-bold transition disabled:opacity-60 ${
                  btn.estilo === "primary"
                    ? "bg-brand-petrol text-white hover:bg-brand-petrol-dark"
                    : "border-[1.5px] border-brand-petrol bg-[#F9F7F3] text-brand-petrol hover:bg-brand-petrol/10 dark:border-brand-teal dark:bg-[#141615] dark:text-brand-teal"
                }`}
              >
                <span aria-hidden="true" className="text-lg">
                  {btn.icon}
                </span>
                <span>
                  {cargandoBtn
                    ? btn.formato === "pdf"
                      ? "Generando PDF..."
                      : "Generando CSV..."
                    : btn.label}
                </span>
              </button>
            );
          })}
        </div>

        {mensajeExportacion ? (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-500 bg-emerald-50 p-3.5 text-base font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            ✓ {mensajeExportacion}
          </div>
        ) : null}

        {errorExportacion ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            {errorExportacion}
          </div>
        ) : null}
      </BentoCard>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-6 text-lg font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      ) : cargando || !reporte ? (
        <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-lg font-semibold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300">
          Calculando indicadores congregacionales...
        </div>
      ) : (
        <>
          {/* Fila de 4 tarjetas KPI sólidas */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <BentoCard accent="petrol">
              <p className="text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                Membresía Activa
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#18181B] dark:text-[#F4F4F5]">
                {reporte.kpis.membresiaActivaTotal}
              </p>
              <p className="mt-2 text-sm font-semibold text-brand-petrol dark:text-brand-teal">
                {reporte.kpis.porcentajeMembresiaSobreActivos}% del total activo
                ({reporte.kpis.totalActivos})
              </p>
            </BentoCard>

            <BentoCard accent="amber">
              <p className="text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                Visitantes Nuevos
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#18181B] dark:text-[#F4F4F5]">
                {reporte.kpis.visitantesNuevosPeriodo}
              </p>
              <p
                className={`mt-2 text-sm font-semibold ${
                  reporte.kpis.variacionVisitantesPct >= 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-300"
                }`}
              >
                {reporte.kpis.variacionVisitantesPct >= 0 ? "+" : ""}
                {reporte.kpis.variacionVisitantesPct}% frente al período previo
              </p>
            </BentoCard>

            <BentoCard accent="teal">
              <p className="text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                Retención / Conversión
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#18181B] dark:text-[#F4F4F5]">
                {reporte.kpis.tasaRetencionRecurrentePct}%
              </p>
              <p className="mt-2 text-sm font-semibold text-[#57534E] dark:text-stone-300">
                Avanzaron a Asistente Recurrente o más
              </p>
            </BentoCard>

            <BentoCard accent="petrol">
              <p className="text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                Sirviendo en Ministerios
              </p>
              <p className="mt-2 text-4xl font-extrabold text-[#18181B] dark:text-[#F4F4F5]">
                {reporte.kpis.personasUnicasEnMinisterios}
              </p>
              <p className="mt-2 text-sm font-semibold text-brand-petrol dark:text-brand-teal">
                {reporte.kpis.porcentajeSirviendoPct}% de personas activas en
                servicio
              </p>
            </BentoCard>
          </div>

          {/* Grilla Bento de los 4 Gráficos Estadísticos */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Gráfico 1: Embudo Horizontal */}
            <BentoCard
              className="lg:col-span-6"
              title="1. Embudo Espiritual"
              subtitle="Cantidad de personas por etapa (con cifras exactas visibles)."
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reporte.embudo}
                    layout="vertical"
                    margin={{ top: 8, right: 24, left: 12, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis
                      type="category"
                      dataKey="etiqueta"
                      width={150}
                      tick={{ fontSize: 13 }}
                    />
                    <Tooltip
                      formatter={(value) => [`${String(value)} personas`, "Cantidad"]}
                    />
                    <Bar dataKey="cantidad" radius={[0, 8, 8, 0]}>
                      {reporte.embudo.map((entry) => (
                        <Cell
                          key={entry.estado}
                          fill={COLORES_EMBUDO[entry.estado] ?? "#005A70"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Leyenda con cifras exactas y % (sin depender de hover) */}
              <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[#E7E5E0] pt-4 sm:grid-cols-2 dark:border-[#2E3331]">
                {reporte.embudo.map((item) => (
                  <div
                    key={item.estado}
                    className="flex items-center justify-between rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]"
                  >
                    <span className="flex items-center gap-2 font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            COLORES_EMBUDO[item.estado] ?? "#005A70"
                        }}
                      />
                      {item.etiqueta}
                    </span>
                    <span className="font-bold text-brand-petrol dark:text-brand-teal">
                      {item.cantidad} ({item.porcentaje}%)
                    </span>
                  </div>
                ))}
              </div>
            </BentoCard>

            {/* Gráfico 2: Evolución Mensual (últimos 6 meses) */}
            <BentoCard
              className="lg:col-span-6"
              title="2. Evolución Mensual (6 meses)"
              subtitle="Altas de visitantes, bautismos/incorporaciones y pases a inactivo."
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reporte.evolucionMensual}
                    margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                    <XAxis dataKey="mesEtiqueta" tick={{ fontSize: 13 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar
                      dataKey="visitantesNuevos"
                      name="Visitantes nuevos"
                      fill="#F28C1B"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="bautismosIncorporaciones"
                      name="Bautismos / Incorporaciones"
                      fill="#005A70"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="pasesInactivo"
                      name="Pases a inactivo"
                      fill="#64748B"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Leyenda con totales del semestre */}
              <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[#E7E5E0] pt-4 sm:grid-cols-3 dark:border-[#2E3331]">
                <div className="rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]">
                  <p className="flex items-center gap-2 font-semibold text-[#57534E] dark:text-stone-300">
                    <span className="h-3 w-3 rounded-full bg-[#F28C1B]" />
                    Visitantes
                  </p>
                  <p className="mt-1 text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.visitantesNuevos,
                      0
                    )}
                  </p>
                </div>
                <div className="rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]">
                  <p className="flex items-center gap-2 font-semibold text-[#57534E] dark:text-stone-300">
                    <span className="h-3 w-3 rounded-full bg-[#005A70]" />
                    Bautismos
                  </p>
                  <p className="mt-1 text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.bautismosIncorporaciones,
                      0
                    )}
                  </p>
                </div>
                <div className="rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]">
                  <p className="flex items-center gap-2 font-semibold text-[#57534E] dark:text-stone-300">
                    <span className="h-3 w-3 rounded-full bg-[#64748B]" />
                    Inactivos
                  </p>
                  <p className="mt-1 text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.pasesInactivo,
                      0
                    )}
                  </p>
                </div>
              </div>
            </BentoCard>

            {/* Gráfico 3: Distribución Etaria (Dona) */}
            <BentoCard
              className="lg:col-span-6"
              title="3. Distribución Etaria"
              subtitle="Segmentación de personas activas por Rango Etario."
            >
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={reporte.distribucionEtaria.filter(
                          (d) => d.cantidad > 0
                        )}
                        dataKey="cantidad"
                        nameKey="etiqueta"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={88}
                        paddingAngle={2}
                      >
                        {reporte.distribucionEtaria
                          .filter((d) => d.cantidad > 0)
                          .map((entry, idx) => (
                            <Cell
                              key={entry.categoria}
                              fill={
                                COLORES_ETARIO[idx % COLORES_ETARIO.length]
                              }
                            />
                          ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => [
                          `${String(value)} personas`,
                          "Cantidad"
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Leyenda legible al lado con cifras y porcentajes */}
                <div className="space-y-2">
                  {reporte.distribucionEtaria.map((item, idx) => (
                    <div
                      key={item.categoria}
                      className="flex items-center justify-between rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]"
                    >
                      <span className="flex items-center gap-2 font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              COLORES_ETARIO[idx % COLORES_ETARIO.length]
                          }}
                        />
                        {item.etiqueta}
                      </span>
                      <span className="font-bold text-brand-petrol dark:text-brand-teal">
                        {item.cantidad} ({item.porcentaje}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </BentoCard>

            {/* Gráfico 4: Capacidad por Ministerio (Barras Apiladas) */}
            <BentoCard
              className="lg:col-span-6"
              title="4. Capacidad por Ministerio"
              subtitle="Distribución de Titulares/Líderes vs. Servidores de Equipo."
            >
              {reporte.capacidadMinisterios.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E7E5E0] p-6 text-center text-base text-[#57534E] dark:border-[#2E3331] dark:text-stone-300">
                  No hay ministerios activos en este alcance.
                </p>
              ) : (
                <>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reporte.capacidadMinisterios}
                        margin={{ top: 8, right: 16, left: 0, bottom: 8 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                        <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} />
                        <Tooltip />
                        <Bar
                          dataKey="titulares"
                          stackId="equipo"
                          name="Titulares / Líderes"
                          fill="#005A70"
                        />
                        <Bar
                          dataKey="servidores"
                          stackId="equipo"
                          name="Servidores de Equipo"
                          fill="#33A1A6"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Leyenda numérica visible por ministerio */}
                  <div className="mt-4 space-y-2 border-t border-[#E7E5E0] pt-4 dark:border-[#2E3331]">
                    {reporte.capacidadMinisterios.map((min) => (
                      <div
                        key={min.ministerioId}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F9F7F3] px-3 py-2 text-sm dark:bg-[#141615]"
                      >
                        <span className="font-bold text-[#18181B] dark:text-[#F4F4F5]">
                          {min.nombre}
                        </span>
                        <span className="font-semibold text-[#57534E] dark:text-stone-300">
                          <strong className="text-brand-petrol dark:text-brand-teal">
                            {min.titulares} titular(es)
                          </strong>{" "}
                          · {min.servidores} servidor(es) ·{" "}
                          <strong>Total: {min.total}</strong>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </BentoCard>
          </div>
        </>
      )}
    </div>
  );
}
