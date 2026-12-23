"use client";

import {
  BarChart3,
  BookOpen,
  Cake,
  Calendar,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  Printer,
  TrendingUp,
  Users,
  UsersRound,
  X
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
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
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  FormatoReporteExportableDto,
  MinisterioWebItemDto,
  ReportesCongregacionalesResponseDto,
  RolSistema,
  TipoReporteExportableDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";
import { FilterBottomSheet } from "../../components/mobile/FilterBottomSheet";
import { SwipeableTabPager } from "../../components/mobile/SwipeableTabPager";
import { SkeletonCard, SkeletonTable } from "../../shared/ui/Skeleton";
import { useAuth } from "../auth/AuthContext";
import { ReporteCelulasTab } from "./ReporteCelulasTab";
import { ReporteMinisteriosTab } from "./ReporteMinisteriosTab";

type TabReporte = "general" | "ministerios" | "celulas";

// Paleta sobria SAAC derivada de #005A70 + neutros cálidos
const COLORES_ETARIO = [
  "#005A70",
  "#0E7490",
  "#5499A8",
  "#B45309",
  "#6E6B63",
  "#C5C1B8"
];

const COLORES_EMBUDO: Record<string, string> = {
  VISITANTE_NUEVO: "#B45309",
  ASISTENTE_RECURRENTE: "#5499A8",
  EN_DISCIPULADO: "#0E7490",
  MIEMBRO_BAUTIZADO: "#005A70",
  INACTIVO: "#A8A49B",
  TRASLADADO: "#4F46E5",
  FALLECIDO: "#78746C"
};

interface BotonExportConfig {
  id: string;
  label: string;
  tipo: TipoReporteExportableDto;
  formato: FormatoReporteExportableDto;
  estilo: "primary" | "secondary";
}

const BOTONES_EXPORTACION: BotonExportConfig[] = [
  {
    id: "ministerios-pdf",
    label: "Nómina de Ministerios (PDF)",
    tipo: "ministerios",
    formato: "pdf",
    estilo: "primary"
  },
  {
    id: "cumpleanos-pdf",
    label: "Cumpleaños del Mes (PDF)",
    tipo: "cumpleanos",
    formato: "pdf",
    estilo: "primary"
  },
  {
    id: "directorio-csv",
    label: "Directorio General (CSV)",
    tipo: "directorio",
    formato: "csv",
    estilo: "secondary"
  },
  {
    id: "seguimiento-csv",
    label: "Seguimiento y Retención (CSV)",
    tipo: "seguimiento",
    formato: "csv",
    estilo: "secondary"
  }
];

export function ReportesView() {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const esLider = usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [alcanceCargado, setAlcanceCargado] = useState(esAdmin);
  const [puedeVerMinisterios, setPuedeVerMinisterios] = useState(
    esAdmin || esLider
  );
  const [puedeVerCelulas, setPuedeVerCelulas] = useState(esAdmin);
  const [tabActiva, setTabActiva] = useState<TabReporte>(
    esAdmin ? "general" : esLider ? "ministerios" : "celulas"
  );

  const [reporte, setReporte] =
    useState<ReportesCongregacionalesResponseDto | null>(null);
  const [ministeriosDisponibles, setMinisteriosDisponibles] = useState<
    MinisterioWebItemDto[]
  >([]);
  const [cargando, setCargando] = useState(esAdmin);
  const [error, setError] = useState<string | null>(null);

  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [desdeAplicado, setDesdeAplicado] = useState("");
  const [hastaAplicado, setHastaAplicado] = useState("");

  const [exportandoId, setExportandoId] = useState<string | null>(null);
  const [periodSheetOpen, setPeriodSheetOpen] = useState(false);
  const [mensajeExportacion, setMensajeExportacion] = useState<string | null>(
    null
  );
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    async function cargarAlcance() {
      try {
        const alc = await samiWebApi.obtenerMiAlcance();
        if (!activo) return;
        const verMin =
          alc.esAdminGlobal ||
          esLider ||
          alc.verTodosMinisterios ||
          alc.permisosMinisterios.length > 0;
        const verCel = alc.esAdminGlobal || alc.puedeAccederCelulas;
        setPuedeVerMinisterios(verMin);
        setPuedeVerCelulas(verCel);
        if (!alc.esAdminGlobal) {
          setTabActiva((prev) => {
            if (prev === "general") {
              return verMin ? "ministerios" : "celulas";
            }
            return prev;
          });
        }
      } catch {
        // Mantener valores por rol
      } finally {
        if (activo) setAlcanceCargado(true);
      }
    }
    void cargarAlcance();
    samiWebApi
      .listarMinisterios()
      .then((res) => {
        if (activo) setMinisteriosDisponibles(res.items);
      })
      .catch(() => {
        if (activo) setMinisteriosDisponibles([]);
      });
    return () => {
      activo = false;
    };
  }, [esLider]);

  const cargarReportes = useCallback(
    async (rango?: { desde?: string; hasta?: string }) => {
      if (!esAdmin) {
        setCargando(false);
        return;
      }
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
    [esAdmin]
  );

  useEffect(() => {
    if (esAdmin && tabActiva === "general") {
      void cargarReportes({
        desde: desdeAplicado || undefined,
        hasta: hastaAplicado || undefined
      });
    }
  }, [esAdmin, tabActiva, desdeAplicado, hastaAplicado, cargarReportes]);

  const tabsDisponibles = useMemo(() => {
    const lista: Array<{
      id: TabReporte;
      label: string;
      Icon: typeof LayoutGrid;
    }> = [];
    if (esAdmin) {
      lista.push({ id: "general", label: "General", Icon: LayoutGrid });
    }
    if (puedeVerMinisterios) {
      lista.push({ id: "ministerios", label: "Ministerios", Icon: UsersRound });
    }
    if (puedeVerCelulas) {
      lista.push({ id: "celulas", label: "Células", Icon: BookOpen });
    }
    return lista;
  }, [esAdmin, puedeVerMinisterios, puedeVerCelulas]);

  function manejarAplicarPeriodo(e: FormEvent) {
    e.preventDefault();
    setDesdeAplicado(desde);
    setHastaAplicado(hasta);
  }

  function manejarLimpiarPeriodo() {
    setDesde("");
    setHasta("");
    setDesdeAplicado("");
    setHastaAplicado("");
  }

  function aplicarPresetPeriodo(preset: "todo" | "mes" | "30d" | "3m" | "anio") {
    const hoy = new Date();
    const toIso = (d: Date) => d.toISOString().slice(0, 10);
    if (preset === "todo") {
      setDesde("");
      setHasta("");
      return;
    }
    if (preset === "mes") {
      setDesde(toIso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)));
      setHasta(toIso(hoy));
      return;
    }
    if (preset === "30d") {
      const prev = new Date(hoy);
      prev.setDate(prev.getDate() - 30);
      setDesde(toIso(prev));
      setHasta(toIso(hoy));
      return;
    }
    if (preset === "3m") {
      const prev = new Date(hoy);
      prev.setMonth(prev.getMonth() - 3);
      setDesde(toIso(prev));
      setHasta(toIso(hoy));
      return;
    }
    if (preset === "anio") {
      setDesde(toIso(new Date(hoy.getFullYear(), 0, 1)));
      setHasta(toIso(hoy));
    }
  }

  const etiquetaPeriodo =
    desdeAplicado && hastaAplicado
      ? `${desdeAplicado.slice(5).replace("-", "/")} – ${hastaAplicado.slice(5).replace("-", "/")}`
      : desdeAplicado
        ? `Desde ${desdeAplicado}`
        : hastaAplicado
          ? `Hasta ${hastaAplicado}`
          : "Todo el histórico";

  async function manejarExportarEjecutivoPdf() {
    if (!reporte) return;
    setExportandoId("ejecutivo-pdf");
    setMensajeExportacion(null);
    setErrorExportacion(null);
    try {
      const res = await samiWebApi.exportarTablaFiltrada({
        formato: "pdf",
        titulo: "Informe Ejecutivo Congregacional",
        subtitulo:
          desdeAplicado || hastaAplicado
            ? `Período ${desdeAplicado || "Inicio"} a ${hastaAplicado || "Hoy"}`
            : "Resumen general y métricas de toma de decisiones",
        nombreArchivoBase: `SAMI-Informe-Ejecutivo-${new Date().toISOString().slice(0, 10)}`,
        resumen: [
          `Total personas activas: ${reporte.kpis.totalActivos}`,
          `Membresía bautizada o liderazgo: ${reporte.kpis.membresiaActivaTotal} (${reporte.kpis.porcentajeMembresiaSobreActivos}%)`,
          `Personas sirviendo en ministerios: ${reporte.kpis.personasUnicasEnMinisterios} (${reporte.kpis.porcentajeSirviendoPct}%)`
        ],
        kpiCards: [
          {
            etiqueta: "Activos",
            valor: String(reporte.kpis.totalActivos),
            color: "#005A70"
          },
          {
            etiqueta: "Membresía",
            valor: `${reporte.kpis.porcentajeMembresiaSobreActivos}%`,
            detalle: `${reporte.kpis.membresiaActivaTotal} miembros`,
            color: "#0F766E"
          },
          {
            etiqueta: "Visitantes",
            valor: String(reporte.kpis.visitantesNuevosPeriodo),
            detalle: `Retención ${reporte.kpis.tasaRetencionRecurrentePct}%`,
            color: "#B45309"
          },
          {
            etiqueta: "Sirviendo",
            valor: `${reporte.kpis.porcentajeSirviendoPct}%`,
            detalle: `${reporte.kpis.personasUnicasEnMinisterios} personas`,
            color: "#334155"
          }
        ],
        graficos: [
          {
            titulo: "Integración Congregacional por Etapa",
            maxValor: Math.max(1, ...reporte.embudo.map((e) => e.cantidad)),
            barras: reporte.embudo.map((e) => ({
              etiqueta: e.etiqueta,
              valor: e.cantidad,
              etiquetaValor: `${e.cantidad} (${e.porcentaje}%)`,
              color: COLORES_EMBUDO[e.estado] ?? "#005A70"
            }))
          },
          {
            titulo: "Distribución Etaria",
            maxValor: Math.max(
              1,
              ...reporte.distribucionEtaria.map((d) => d.cantidad)
            ),
            barras: reporte.distribucionEtaria.map((d, idx) => ({
              etiqueta: d.etiqueta,
              valor: d.cantidad,
              etiquetaValor: `${d.cantidad} (${d.porcentaje}%)`,
              color: COLORES_ETARIO[idx % COLORES_ETARIO.length] ?? "#005A70"
            }))
          }
        ],
        columnas: [
          "Ministerio",
          "Titulares",
          "Colaboradores",
          "Asistentes",
          "Cobertura",
          "Total"
        ],
        proporcionesColumnas: [30, 12, 16, 14, 16, 12],
        filas: reporte.capacidadMinisterios.map((m) => [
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
      setMensajeExportacion(`Descarga lista: "${res.filename}".`);
    } catch (err) {
      setErrorExportacion(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos generar el informe ejecutivo."
      );
    } finally {
      setExportandoId(null);
    }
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
        `Descarga lista: se generó el archivo "${filename}".`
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

  function manejarExportarVistaPdf() {
    window.print();
  }

  return (
    <div className="space-y-5">
      {/* Encabezado institucional exclusivo para impresión / PDF visual exacto */}
      <div className="hidden items-center justify-between border-b border-[#E6E3DC] pb-4 print:flex">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#005A70]">
            SAMI · IGLESIA RÍO DE VIDA (RÍO II)
          </p>
          <h1 className="mt-0.5 text-[22px] font-bold tracking-tight text-[#1C1B18]">
            Reporte Estadístico Congregacional
          </h1>
          <p className="text-sm text-[#6E6B63]">
            {desde || hasta
              ? `Período analizado: ${desde || "Inicio"} a ${hasta || "Hoy"}`
              : "Resumen general acumulado y evolución de últimos 6 meses"}
            {reporte?.alcance === "MINISTERIOS_ASIGNADOS"
              ? " · Alcance: Tus ministerios"
              : " · Alcance: Toda la congregación"}
          </p>
        </div>
        <div className="text-right text-xs text-[#6E6B63] tabular-nums">
          <p className="font-semibold text-[#1C1B18]">Documento oficial SAMI</p>
          <p>
            Emitido:{" "}
            {new Date().toLocaleDateString("es-AR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric"
            })}
          </p>
          <p>Datos confidenciales excluidos automáticamente</p>
        </div>
      </div>

      <header className="hidden flex-col justify-between gap-3 print:hidden md:flex sm:flex-row sm:items-end">
        <h1 className="hidden items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:flex">
          <BarChart3
            className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]"
            aria-hidden="true"
          />
          <span>Reportes</span>
        </h1>

        <form
          onSubmit={manejarAplicarPeriodo}
          className="flex flex-wrap items-end gap-2"
        >
          <div>
            <label
              htmlFor="rep-desde"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
            >
              Desde
            </label>
            <input
              id="rep-desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="ios-date-input h-9 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] sm:min-h-0 sm:h-10 sm:w-auto sm:text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="rep-hasta"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
            >
              Hasta
            </label>
            <input
              id="rep-hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="ios-date-input h-9 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] sm:min-h-0 sm:h-10 sm:w-auto sm:text-sm"
            />
          </div>
          <button
            type="submit"
            className="h-9 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657] sm:h-10 sm:px-4 sm:text-sm"
          >
            Aplicar
          </button>
          {desde || hasta ? (
            <button
              type="button"
              onClick={manejarLimpiarPeriodo}
              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE] sm:h-10 sm:text-sm"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </form>
      </header>

      {/* Subsecciones de Reportes según permisos del usuario */}
      {alcanceCargado && tabsDisponibles.length === 0 ? (
        <BentoCard>
          <p className="py-6 text-center text-sm text-[#6E6B63]">
            Tu usuario todavía no tiene ministerios ni células asignadas para
            consultar reportes.
          </p>
        </BentoCard>
      ) : (
        <div className="print:hidden">
          <SwipeableTabPager
            ariaLabel="Secciones de reportes"
            activeTabId={tabActiva}
            onTabChange={(id) => setTabActiva(id as TabReporte)}
            headerSlot={
              <div className="flex items-center justify-between gap-2 pb-1 md:hidden">
                <button
                  type="button"
                  onClick={() => setPeriodSheetOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13.5px] font-medium tabular-nums text-[var(--text)] active:scale-[0.98]"
                >
                  <Calendar className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
                  <span>Período: {etiquetaPeriodo}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                </button>
                {desdeAplicado || hastaAplicado ? (
                  <button
                    type="button"
                    onClick={manejarLimpiarPeriodo}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[12.5px] font-medium text-[var(--text)]"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Limpiar</span>
                  </button>
                ) : null}
              </div>
            }
            tabs={tabsDisponibles.map((t) => {
              const Icon = t.Icon;
              return {
                id: t.id,
                label: t.label,
                icon: <Icon className="h-4 w-4" strokeWidth={1.75} />,
                render: () => {
                  if (t.id === "ministerios" && puedeVerMinisterios) {
                    return (
                      <ReporteMinisteriosTab
                        ministerios={ministeriosDisponibles}
                        esAdmin={esAdmin}
                        desde={desdeAplicado}
                        hasta={hastaAplicado}
                      />
                    );
                  }
                  if (t.id === "celulas" && puedeVerCelulas) {
                    return (
                      <ReporteCelulasTab
                        ministerios={ministeriosDisponibles}
                        desde={desdeAplicado}
                        hasta={hastaAplicado}
                      />
                    );
                  }
                  if (t.id === "general" && esAdmin) {
                    return (
                      <div className="space-y-4">
      {/* Centro de Exportación Oficial — Lista compacta en mobile */}
      <div className="space-y-2 print:hidden md:hidden">
        <p className="px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Centro de exportación oficial
        </p>
        <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
          <button
            type="button"
            disabled={cargando || !reporte || exportandoId !== null}
            onClick={() => void manejarExportarEjecutivoPdf()}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.03] disabled:opacity-50"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <FileText className="h-[18px] w-[18px] shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate text-[14.5px] font-medium text-[var(--text)]">
                {exportandoId === "ejecutivo-pdf" ? "Generando PDF..." : "Informe Ejecutivo con Gráficos"}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--text-muted)]">
                PDF
              </span>
              <Download className="h-[15px] w-[15px] text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            disabled={cargando || !reporte}
            onClick={manejarExportarVistaPdf}
            className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.03] disabled:opacity-50"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Printer className="h-[18px] w-[18px] shrink-0 text-[#005A70] dark:text-[#67C6D4]" strokeWidth={1.75} aria-hidden="true" />
              <span className="truncate text-[14.5px] font-medium text-[var(--text)]">
                Imprimir Vista
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--text-muted)]">
                Imprimir
              </span>
              <Printer className="h-[15px] w-[15px] text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>

          {BOTONES_EXPORTACION.map((btn) => {
            const cargandoBtn = exportandoId === btn.id;
            const labelLimpio = btn.label.replace(/\s*\((PDF|CSV)\)\s*$/i, "");
            return (
              <button
                key={btn.id}
                type="button"
                disabled={exportandoId !== null}
                onClick={() => void manejarExportar(btn)}
                className="flex min-h-[48px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition active:bg-black/[0.03] disabled:opacity-50"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {btn.tipo === "cumpleanos" ? (
                    <Cake className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  ) : btn.formato === "pdf" ? (
                    <FileText className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <FileSpreadsheet className="h-[18px] w-[18px] shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span className="truncate text-[14.5px] font-medium text-[var(--text)]">
                    {cargandoBtn ? `Generando ${btn.formato.toUpperCase()}...` : labelLimpio}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className="rounded border border-[var(--border)] px-2 py-0.5 text-[11px] font-medium uppercase text-[var(--text-muted)]">
                    {btn.formato.toUpperCase()}
                  </span>
                  <Download className="h-[15px] w-[15px] text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>

        {mensajeExportacion ? (
          <div
            role="status"
            className="rounded-xl bg-[#E6F2F4] px-3.5 py-2.5 text-xs font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
          >
            {mensajeExportacion}
          </div>
        ) : null}

        {errorExportacion ? (
          <div
            role="alert"
            className="rounded-xl bg-[#FDECEC] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
          >
            {errorExportacion}
          </div>
        ) : null}
      </div>

      {/* Centro de Exportación Oficial (1 clic) - Desktop intacto */}
      <BentoCard className="hidden print:hidden md:block">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            CENTRO DE EXPORTACIÓN OFICIAL (1 CLIC)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={cargando || !reporte || exportandoId !== null}
              onClick={() => void manejarExportarEjecutivoPdf()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white transition hover:bg-[#004657] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {exportandoId === "ejecutivo-pdf"
                  ? "Generando PDF..."
                  : "Informe Ejecutivo con Gráficos (PDF)"}
              </span>
            </button>
            <button
              type="button"
              disabled={cargando || !reporte}
              onClick={manejarExportarVistaPdf}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#005A70] bg-[#E6F2F4] px-3.5 text-xs font-semibold text-[#005A70] transition hover:bg-[#005A70] hover:text-white disabled:opacity-50 dark:border-[#67C6D4] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Imprimir Vista</span>
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {BOTONES_EXPORTACION.map((btn) => {
            const cargandoBtn = exportandoId === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={exportandoId !== null}
                onClick={() => void manejarExportar(btn)}
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition disabled:opacity-60 ${
                  btn.estilo === "primary"
                    ? "bg-[#005A70] text-white hover:bg-[#004657]"
                    : "bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E312F]"
                }`}
              >
                {btn.tipo === "cumpleanos" ? (
                  <Cake className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : btn.formato === "pdf" ? (
                  <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">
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
            className="mt-3 rounded-xl bg-[#E6F2F4] px-4 py-2.5 text-sm font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
          >
            {mensajeExportacion}
          </div>
        ) : null}

        {errorExportacion ? (
          <div
            role="alert"
            className="mt-3 rounded-xl bg-[#FDECEC] px-4 py-2.5 text-sm font-medium text-[#B91C1C]"
          >
            {errorExportacion}
          </div>
        ) : null}
      </BentoCard>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECEC] p-6 text-base font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : cargando || !reporte ? (
        <div
          className="space-y-4"
          aria-label="Calculando indicadores congregacionales"
        >
          <SkeletonCard lines={2} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <SkeletonCard lines={5} />
            <SkeletonCard lines={5} />
          </div>
          <SkeletonTable rows={4} columns={4} />
        </div>
      ) : (
        <>
          {/* Franja de Progreso Global + 4 KPIs sólidos estilo SAAC */}
          <BentoCard className="sami-print-card">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>CONSOLIDACIÓN DE MEMBRESÍA Y SERVICIO</span>
                </p>
                <p className="mt-1 text-[28px] font-bold tracking-tight text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                  {reporte.kpis.membresiaActivaTotal}{" "}
                  <span className="text-[16px] font-normal text-[#78746C] dark:text-[#9E9B93]">
                    de {reporte.kpis.totalActivos} personas activas
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="text-[26px] font-bold text-[#005A70] tabular-nums dark:text-[#67C6D4]">
                  {reporte.kpis.porcentajeMembresiaSobreActivos}%
                </p>
                <p className="text-[12.5px] text-[#78746C] dark:text-[#9E9B93]">
                  membresía bautizada o liderazgo
                </p>
              </div>
            </div>

            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EAE6DE] dark:bg-[#242725]">
              <div
                className="h-full rounded-full bg-[#005A70]"
                style={{
                  width: `${Math.max(reporte.kpis.porcentajeMembresiaSobreActivos, 4)}%`
                }}
              />
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl bg-[#F5F3EE] p-3.5 dark:bg-[#242725]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Membresía Activa
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                  {reporte.kpis.membresiaActivaTotal}
                </p>
                <p className="text-[12.5px] text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                  {reporte.kpis.porcentajeMembresiaSobreActivos}% de activos
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F3EE] p-3.5 dark:bg-[#242725]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Visitantes Nuevos
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                  {reporte.kpis.visitantesNuevosPeriodo}
                </p>
                <p className="text-[12.5px] text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                  {reporte.kpis.variacionVisitantesPct >= 0 ? "+" : ""}
                  {reporte.kpis.variacionVisitantesPct}% vs período previo
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F3EE] p-3.5 dark:bg-[#242725]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Retención Recurrente
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                  {reporte.kpis.tasaRetencionRecurrentePct}%
                </p>
                <p className="text-[12.5px] text-[#6E6B63] dark:text-[#9E9B93]">
                  Asistentes recurrentes o más
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F3EE] p-3.5 dark:bg-[#242725]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                  Sirviendo en Equipos
                </p>
                <p className="mt-1 text-[24px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                  {reporte.kpis.personasUnicasEnMinisterios}
                </p>
                <p className="text-[12.5px] text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                  {reporte.kpis.porcentajeSirviendoPct}% de la congregación
                </p>
              </div>
            </div>
          </BentoCard>

          {/* Grilla Bento 2x2 de Gráficos limpios estilo SAAC */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* 1. Etapas de la Congregación */}
            <BentoCard
              className="sami-print-card lg:col-span-6"
              title="Etapas de la Congregación"
              subtitle="Cantidad y proporción de personas según su vínculo en la iglesia"
            >
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reporte.embudo}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12 }} />
                    <YAxis
                      type="category"
                      dataKey="etiqueta"
                      width={142}
                      tick={{ fontSize: 12.5 }}
                    />
                    <Tooltip
                      formatter={(value) => [`${String(value)} personas`, "Cantidad"]}
                    />
                    <Bar dataKey="cantidad" radius={[0, 6, 6, 0]}>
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

              <div className="mt-4 divide-y divide-[#EFECE6] border-t border-[#EFECE6] pt-2 dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                {reporte.embudo.map((item) => (
                  <div
                    key={item.estado}
                    className="flex items-center justify-between py-2 text-[13.5px]"
                  >
                    <span className="flex items-center gap-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{
                          backgroundColor:
                            COLORES_EMBUDO[item.estado] ?? "#005A70"
                        }}
                      />
                      {item.etiqueta}
                    </span>
                    <span className="font-semibold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                      {item.cantidad}{" "}
                      <span className="font-normal text-[#78746C] dark:text-[#9E9B93]">
                        ({item.porcentaje}%)
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </BentoCard>

            {/* 2. Distribución Etaria (Dona con Total al centro y leyenda lateral derecha estilo SAAC) */}
            <BentoCard
              className="sami-print-card lg:col-span-6"
              title="Distribución Etaria"
              subtitle="Segmentación de personas activas por rango de edad"
            >
              <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-12">
                <div className="relative h-56 w-full sm:col-span-5">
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
                        outerRadius={82}
                        paddingAngle={2}
                      >
                        {reporte.distribucionEtaria
                          .filter((d) => d.cantidad > 0)
                          .map((entry, idx) => (
                            <Cell
                              key={entry.categoria}
                              fill={COLORES_ETARIO[idx % COLORES_ETARIO.length]}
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
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[11px] font-semibold uppercase text-[#78746C]">
                      TOTAL
                    </span>
                    <span className="text-[22px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                      {reporte.kpis.totalActivos}
                    </span>
                  </div>
                </div>

                <div className="divide-y divide-[#EFECE6] sm:col-span-7 dark:divide-[#2B2E2C]">
                  {reporte.distribucionEtaria.map((item, idx) => (
                    <div
                      key={item.categoria}
                      className="flex items-center justify-between gap-2 py-2 text-[13.5px]"
                    >
                      <span className="flex items-center gap-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              COLORES_ETARIO[idx % COLORES_ETARIO.length]
                          }}
                        />
                        <span className="truncate">{item.etiqueta}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                        {item.cantidad}{" "}
                        <span className="font-normal text-[#78746C] dark:text-[#9E9B93]">
                          ({item.porcentaje}%)
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </BentoCard>

            {/* 3. Evolución Mensual (6 meses) */}
            <BentoCard
              className="sami-print-card lg:col-span-6"
              title="Evolución Mensual (6 meses)"
              subtitle="Altas de visitantes, bautismos/incorporaciones y pases a inactivo"
            >
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={reporte.evolucionMensual}
                    margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                    <XAxis dataKey="mesEtiqueta" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar
                      dataKey="visitantesNuevos"
                      name="Visitantes nuevos"
                      fill="#B45309"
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
                      fill="#A8A49B"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-[#EFECE6] pt-3 dark:border-[#2B2E2C]">
                <div className="rounded-xl bg-[#F5F3EE] p-3 dark:bg-[#242725]">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    <span className="h-2 w-2 rounded-full bg-[#B45309]" />
                    Visitantes
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.visitantesNuevos,
                      0
                    )}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F3EE] p-3 dark:bg-[#242725]">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    <span className="h-2 w-2 rounded-full bg-[#005A70]" />
                    Bautismos
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.bautismosIncorporaciones,
                      0
                    )}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F5F3EE] p-3 dark:bg-[#242725]">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C]">
                    <span className="h-2 w-2 rounded-full bg-[#A8A49B]" />
                    Inactivos
                  </p>
                  <p className="mt-1 text-[18px] font-bold text-[#1C1B18] tabular-nums dark:text-[#F3F2EE]">
                    {reporte.evolucionMensual.reduce(
                      (acc, m) => acc + m.pasesInactivo,
                      0
                    )}
                  </p>
                </div>
              </div>
            </BentoCard>

            {/* 4. Capacidad por Ministerio (Barras Apiladas) */}
            <BentoCard
              className="sami-print-card lg:col-span-6"
              title="Capacidad por Ministerio"
              subtitle="Titulares/Líderes frente a Servidores y Colaboradores"
            >
              {reporte.capacidadMinisterios.length === 0 ? (
                <p className="rounded-xl bg-[#F5F3EE] p-6 text-center text-sm text-[#6E6B63] dark:bg-[#242725]">
                  No hay ministerios activos en este alcance.
                </p>
              ) : (
                <>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reporte.capacidadMinisterios}
                        margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                        <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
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
                          fill="#5499A8"
                          radius={[5, 5, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="mt-4 divide-y divide-[#EFECE6] border-t border-[#EFECE6] pt-2 dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                    {reporte.capacidadMinisterios.map((min) => (
                      <div
                        key={min.ministerioId}
                        className="flex items-center justify-between gap-2 py-2 text-[13.5px]"
                      >
                        <span className="truncate font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {min.nombre}
                        </span>
                        <span className="shrink-0 text-[#6E6B63] tabular-nums dark:text-[#9E9B93]">
                          <strong className="text-[#005A70] dark:text-[#67C6D4]">
                            {min.titulares} tit.
                          </strong>{" "}
                          · {min.servidores} colab. · {min.asistentes} asist.
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </BentoCard>

            {/* 5. Cobertura por Ministerio: Líderes + Colaboradores vs. Asistentes */}
            <BentoCard
              className="sami-print-card lg:col-span-12"
              title="Cobertura por Ministerio: Equipo vs. Asistentes"
              subtitle="Comparativa entre Líderes + Colaboradores y las personas a las que acompañan en cada ministerio"
            >
              {reporte.capacidadMinisterios.length === 0 ? (
                <p className="rounded-xl bg-[#F5F3EE] p-6 text-center text-sm text-[#6E6B63] dark:bg-[#242725]">
                  No hay ministerios activos en este alcance.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={reporte.capacidadMinisterios}
                          margin={{ top: 8, right: 16, left: -8, bottom: 4 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#EFECE6" />
                          <XAxis dataKey="nombre" tick={{ fontSize: 12 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                          <Tooltip />
                          <Bar
                            dataKey="equipoServidor"
                            name="Líderes + Colaboradores"
                            fill="#005A70"
                            radius={[5, 5, 0, 0]}
                          />
                          <Bar
                            dataKey="asistentes"
                            name="Asistentes"
                            fill="#33A1A6"
                            radius={[5, 5, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[13px] text-[#6E6B63] dark:text-[#9E9B93]">
                      <span className="inline-flex items-center gap-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full bg-[#005A70]"
                        />
                        Líderes + Colaboradores (Equipo)
                      </span>
                      <span className="inline-flex items-center gap-2 font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full bg-[#33A1A6]"
                        />
                        Asistentes acompañados
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 lg:col-span-5">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>PROPORCIÓN PROMEDIO DE ACOMPAÑAMIENTO</span>
                    </p>
                    <div className="space-y-2.5">
                      {reporte.capacidadMinisterios.map((min) => (
                        <div
                          key={min.ministerioId}
                          className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                              {min.nombre}
                            </span>
                            <span className="shrink-0 text-xs font-semibold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                              {min.equipoServidor} equipo · {min.asistentes} asist.
                            </span>
                          </div>
                          <p className="mt-1.5 text-[13.5px] text-[#57534E] dark:text-[#C8C4BC]">
                            {min.equipoServidor > 0 ? (
                              <>
                                Un líder/colaborador abarca en promedio{" "}
                                <strong className="font-bold text-[#005A70] tabular-nums dark:text-[#67C6D4]">
                                  {min.ratioAsistentesPorLider ?? 0}
                                </strong>{" "}
                                asistente
                                {min.ratioAsistentesPorLider === 1 ? "" : "s"}.
                              </>
                            ) : min.asistentes > 0 ? (
                              <span className="font-semibold text-[#B45309] dark:text-[#FCD39D]">
                                Sin líderes asignados todavía ({min.asistentes}{" "}
                                asistentes registrados).
                              </span>
                            ) : (
                              <span>Todavía sin integrantes cargados.</span>
                            )}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </BentoCard>
          </div>
        </>
      )}
                      </div>
                    );
                  }
                  return null;
                }
              };
            })}
          />
        </div>
      )}

      <FilterBottomSheet
        open={periodSheetOpen}
        title="Período de análisis"
        applyLabel="Aplicar período"
        onClear={manejarLimpiarPeriodo}
        onApply={() => {
          setDesdeAplicado(desde);
          setHastaAplicado(hasta);
        }}
        onClose={() => setPeriodSheetOpen(false)}
      >
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Rangos rápidos
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "todo", label: "Todo" },
                { id: "mes", label: "Mes actual" },
                { id: "30d", label: "Últimos 30 días" },
                { id: "3m", label: "Últimos 3 meses" },
                { id: "anio", label: "Año actual" }
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => aplicarPresetPeriodo(p.id)}
                className="min-h-[38px] rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[13px] font-medium text-[var(--text)] active:scale-[0.98]"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label
              htmlFor="mob-rep-desde"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Desde
            </label>
            <input
              id="mob-rep-desde"
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="mob-rep-hasta"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Hasta
            </label>
            <input
              id="mob-rep-hasta"
              type="date"
              value={hasta}
              onChange={(e) => setHasta(e.target.value)}
              className="ios-date-input rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 text-[15px] text-[var(--text)]"
            />
          </div>
        </div>
      </FilterBottomSheet>
    </div>
  );
}
