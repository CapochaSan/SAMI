import { useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  FileBarChart,
  FileSpreadsheet,
  HeartPulse,
  Plus,
  Search
} from "lucide-react";
import {
  buildAnalyticsSummaryCsvRows,
  calcAgeFromIso,
  canCollectFromFinancialReport,
  toReportsAnalyticsVM
} from "@/adapters/campamentos-view.adapter";
import { SwipeableTabPager } from "@/components/mobile/SwipeableTabPager";
import { RegistrarMovimientoModal } from "@/components/modals/RegistrarMovimientoModal";
import { Card } from "@/components/ui/Card";
import { DonutChart } from "@/components/ui/DonutChart";
import {
  RoomBedsIllustration,
  RoomKeyTag
} from "@/components/ui/EditorialIllustrations";
import {
  useGruposQuery,
  useInscripcionesQuery,
  useMovimientosQuery,
  usePagosQuery,
  useResumenFinancieroQuery
} from "@/hooks/useCampamentosQueries";
import {
  buildCocinaReport,
  buildEstadisticasReport,
  buildFinancieroReport,
  buildHabitacionesReport,
  buildMedicoReport,
  buildSeguroReport,
  exportCocinaEditorialPdf,
  exportEstadisticasEditorialPdf,
  exportFinancieroEditorialPdf,
  exportGruposEditorialPdf,
  exportMedicoEditorialPdf,
  exportReportToExcel,
  exportSeguroEditorialPdf,
  type GrupoCardPdfItem
} from "@/lib/exporters";
import { formatARS, formatDateAR, formatDNI, normalizeSearch } from "@/lib/format";
import { campPermisos, getVisibleReportTabs, type ReportTabId } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type InscripcionDetalle
} from "@/types/campamentos";

type AllReportTab = "estadisticas" | ReportTabId;

const TAB_LABELS: Record<AllReportTab, string> = {
  estadisticas: "Estadísticas",
  seguro: "Seguro",
  medico: "Médico",
  cocina: "Cocina",
  financiero: "Saldos / Financiero",
  habitaciones: "Habitaciones"
};

const PAGE_SIZE = 15;

function downloadCsv(
  filename: string,
  rows: Array<Record<string, string | number>>
): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]!);
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [
    headers.join(";"),
    ...rows.map((r) => headers.map((h) => esc(r[h] ?? "")).join(";"))
  ].join("\n");
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const { openCamperProfile, openGroupsTab } = useAppStore();
  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;

  const canSeeFinance = campPermisos.verFinanzas(rol, accesoTotal);
  const canCollectFinance = canCollectFromFinancialReport({
    rol,
    accesoTotal,
    estadoCampamento: activeCampamento.estado
  });
  const opTabs = getVisibleReportTabs({ rol, accesoTotal });
  const visibleTabs: AllReportTab[] = ["estadisticas", ...opTabs];

  const [tab, setTab] = useState<AllReportTab>("estadisticas");
  const activeTab: AllReportTab = visibleTabs.includes(tab) ? tab : "estadisticas";
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [collectInscId, setCollectInscId] = useState<string | null>(null);
  const [showUnassignedRooms, setShowUnassignedRooms] = useState(true);
  const genderChartRef = useRef<HTMLDivElement | null>(null);
  const gastosChartRef = useRef<HTMLDivElement | null>(null);
  const ingresosChartRef = useRef<HTMLDivElement | null>(null);

  // Analytics & Rooms queries
  const { data: inscripciones = [] } = useInscripcionesQuery(activeCampamento.id);
  const { data: grupos = [] } = useGruposQuery(
    activeCampamento.id,
    activeTab === "habitaciones"
  );
  const { data: resumenFin } = useResumenFinancieroQuery(
    activeCampamento.id,
    activeTab === "estadisticas" && canSeeFinance
  );
  const { data: pagos = [] } = usePagosQuery(
    activeCampamento.id,
    activeTab === "estadisticas" && canSeeFinance
  );
  const { data: movimientos = [] } = useMovimientosQuery(
    activeCampamento.id,
    activeTab === "estadisticas" && canSeeFinance
  );

  const analyticsVM = useMemo(
    () =>
      toReportsAnalyticsVM({
        inscripciones,
        resumen: canSeeFinance ? resumenFin : undefined,
        pagos: canSeeFinance ? pagos : undefined,
        movimientos: canSeeFinance ? movimientos : undefined
      }),
    [canSeeFinance, inscripciones, movimientos, pagos, resumenFin]
  );

  // Operational report queries
  const seguroQ = useQuery({
    queryKey: ["reporte-seguro", activeCampamento.id],
    enabled: activeTab === "seguro",
    queryFn: () => campamentosAdapter.reporteSeguro(activeCampamento.id)
  });

  const medicoQ = useQuery({
    queryKey: ["reporte-medico", activeCampamento.id],
    enabled: activeTab === "medico",
    queryFn: () => campamentosAdapter.reporteMedico(activeCampamento.id)
  });

  const cocinaQ = useQuery({
    queryKey: ["reporte-cocina", activeCampamento.id],
    enabled: activeTab === "cocina",
    queryFn: () => campamentosAdapter.reporteCocina(activeCampamento.id)
  });

  const finQ = useQuery({
    queryKey: ["reporte-financiero", activeCampamento.id],
    enabled: activeTab === "financiero" && canSeeFinance,
    queryFn: () => campamentosAdapter.reporteFinanciero(activeCampamento.id)
  });

  const habQ = useQuery({
    queryKey: ["reporte-habitaciones", activeCampamento.id],
    enabled: activeTab === "habitaciones",
    queryFn: () => campamentosAdapter.reporteHabitaciones(activeCampamento.id)
  });

  const q = normalizeSearch(search);

  const seguroFiltered = useMemo(() => {
    const items = seguroQ.data?.items ?? [];
    if (!q) return items;
    return items.filter((i) =>
      normalizeSearch(`${i.apellido} ${i.nombre} ${i.dni ?? ""}`).includes(q)
    );
  }, [q, seguroQ.data]);

  const medicoFiltered = useMemo(() => {
    const items = medicoQ.data?.items ?? [];
    if (!q) return items;
    return items.filter((i) =>
      normalizeSearch(
        `${i.apellido} ${i.nombre} ${i.obraSocial ?? ""} ${i.alergias ?? ""} ${i.medicacion ?? ""}`
      ).includes(q)
    );
  }, [medicoQ.data, q]);

  const cocinaFiltered = useMemo(() => {
    const items = (cocinaQ.data?.items ?? []).filter(
      (i) => i.menuEspecial || i.restriccionesAlimentarias || i.alergias
    );
    if (!q) return items;
    return items.filter((i) =>
      normalizeSearch(
        `${i.apellido} ${i.nombre} ${i.menuEspecial ?? ""} ${i.restriccionesAlimentarias ?? ""} ${i.alergias ?? ""}`
      ).includes(q)
    );
  }, [cocinaQ.data, q]);

  const deudoresFiltered = useMemo(() => {
    const items = finQ.data?.deudores ?? [];
    if (!q) return items;
    return items.filter((d) =>
      normalizeSearch(`${d.nombreCompleto} ${d.dni ?? ""}`).includes(q)
    );
  }, [finQ.data, q]);

  const inscById = useMemo(
    () => new Map(inscripciones.map((i) => [i.id, i])),
    [inscripciones]
  );

  const structuredRoomsData = useMemo(() => {
    const habGrupos = grupos
      .filter((g) => g.tipo === "HABITACION")
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

    if (habGrupos.length > 0) {
      const assignedIds = new Set<string>();
      const rooms = habGrupos.map((g) => {
        const capSet = new Set(g.capitanesIds ?? []);
        const integrantes = g.integrantesIds
          .map((id) => inscById.get(id))
          .filter((i): i is InscripcionDetalle => Boolean(i))
          .sort((a, b) =>
            `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
          )
          .map((i) => {
            assignedIds.add(i.id);
            return {
              inscripcionId: i.id,
              apellido: i.apellido,
              nombre: i.nombre,
              edad: calcAgeFromIso(i.fechaNacimiento),
              rol: i.rol,
              esEncargado: capSet.has(i.id),
              tieneAlertaMedica: Boolean(
                i.alergias?.trim() ||
                  i.medicacion?.trim() ||
                  i.restriccionesAlimentarias?.trim() ||
                  i.menuEspecial?.trim()
              )
            };
          });
        const encargados = integrantes.filter((i) => i.esEncargado);
        return {
          id: g.id,
          nombre: g.nombre,
          restriccionSexo: (g.restriccionSexo ?? "MIXTO").toUpperCase(),
          capacidad: g.capacidad,
          cantidad: integrantes.length,
          encargados,
          integrantes
        };
      });

      const sinAsignar = inscripciones
        .filter((i) => i.asiste && !assignedIds.has(i.id))
        .sort((a, b) =>
          `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
        )
        .map((i) => ({
          inscripcionId: i.id,
          apellido: i.apellido,
          nombre: i.nombre,
          edad: calcAgeFromIso(i.fechaNacimiento),
          rol: i.rol,
          tieneAlertaMedica: Boolean(
            i.alergias?.trim() ||
              i.medicacion?.trim() ||
              i.restriccionesAlimentarias?.trim() ||
              i.menuEspecial?.trim()
          )
        }));

      const filteredRooms = q
        ? rooms.filter(
            (r) =>
              normalizeSearch(r.nombre).includes(q) ||
              r.integrantes.some((m) =>
                normalizeSearch(`${m.apellido} ${m.nombre}`).includes(q)
              )
          )
        : rooms;

      return { rooms: filteredRooms, sinAsignar };
    }

    // Fallback a habQ si no hay grupos de tipo HABITACION
    const rooms = (habQ.data?.habitaciones ?? [])
      .map((h) => ({
        id: h.habitacion,
        nombre: h.habitacion,
        restriccionSexo: "MIXTO",
        capacidad: null as number | null,
        cantidad: h.cantidad,
        encargados: [] as Array<{
          inscripcionId: string;
          apellido: string;
          nombre: string;
        }>,
        integrantes: h.integrantes.map((i) => {
          const full = inscById.get(i.inscripcionId);
          return {
            inscripcionId: i.inscripcionId,
            apellido: i.apellido,
            nombre: i.nombre,
            edad: calcAgeFromIso(full?.fechaNacimiento),
            rol: i.rol,
            esEncargado: false,
            tieneAlertaMedica: Boolean(
              full?.alergias?.trim() ||
                full?.medicacion?.trim() ||
                full?.restriccionesAlimentarias?.trim() ||
                full?.menuEspecial?.trim()
            )
          };
        })
      }))
      .filter((r) =>
        q
          ? normalizeSearch(r.nombre).includes(q) ||
            r.integrantes.some((m) =>
              normalizeSearch(`${m.apellido} ${m.nombre}`).includes(q)
            )
          : true
      );

    const sinAsignar = (habQ.data?.sinAsignar ?? []).map((i) => {
      const full = inscById.get(i.inscripcionId);
      return {
        inscripcionId: i.inscripcionId,
        apellido: i.apellido,
        nombre: i.nombre,
        edad: calcAgeFromIso(full?.fechaNacimiento),
        rol: i.rol,
        tieneAlertaMedica: Boolean(
          full?.alergias?.trim() ||
            full?.medicacion?.trim() ||
            full?.restriccionesAlimentarias?.trim() ||
            full?.menuEspecial?.trim()
        )
      };
    });

    return { rooms, sinAsignar };
  }, [grupos, habQ.data, inscById, inscripciones, q]);

  const handleDownloadCsvSummary = () => {
    const slug = activeCampamento.nombre.toLowerCase().replace(/\s+/g, "-");
    const rows = buildAnalyticsSummaryCsvRows(
      analyticsVM,
      activeCampamento.nombre,
      canSeeFinance && Boolean(analyticsVM.finanzas)
    );
    downloadCsv(`resumen-estadisticas-${slug}`, rows);
  };

  const handleExport = async (fmt: "pdf" | "xlsx") => {
    const campName = activeCampamento.nombre;

    if (activeTab === "estadisticas") {
      const kpis = [
        { label: "Total Inscriptos", value: String(inscripciones.length) },
        { label: "Asistentes", value: String(analyticsVM.totalAsistentes) },
        { label: "Adolescentes 13-17", value: String(analyticsVM.adolescentes13a17) }
      ];
      if (canSeeFinance && analyticsVM.finanzas) {
        kpis.push({
          label: "Balance Caja",
          value: formatARS(analyticsVM.finanzas.balanceNetoCaja)
        });
      }
      const breakdownRows = [
        ...analyticsVM.porRol.map((r) => ({
          grupo: `Rol · ${r.label}`,
          cantidad: r.count,
          detalle: `${r.pct}%`
        })),
        ...analyticsVM.porFranjaEtaria.map((f) => ({
          grupo: `Edad · ${f.label}`,
          cantidad: f.count,
          detalle: `${f.pct}%`
        }))
      ];
      if (fmt === "xlsx") {
        const doc = buildEstadisticasReport(campName, kpis, breakdownRows);
        await exportReportToExcel(doc);
      } else {
        exportEstadisticasEditorialPdf({
          campamentoNombre: campName,
          kpis,
          generoSlices: analyticsVM.genderSegments.map((s) => ({
            label: s.label,
            value: s.value,
            color: s.color
          })),
          generoTotalLabel: String(analyticsVM.totalAsistentes),
          ingresosBars: canSeeFinance
            ? analyticsVM.ingresosPorFuente.map((s) => ({
                label: s.label,
                value: s.value,
                color: s.color,
                formattedValue: formatARS(s.value)
              }))
            : undefined,
          gastosBars: canSeeFinance
            ? analyticsVM.gastosPorCategoria.map((s) => ({
                label: s.label,
                value: s.value,
                color: s.color,
                formattedValue: formatARS(s.value)
              }))
            : undefined,
          breakdownRows
        });
      }
      return;
    }

    if (fmt === "pdf") {
      if (activeTab === "seguro" && seguroQ.data) {
        exportSeguroEditorialPdf(campName, seguroQ.data);
      } else if (activeTab === "medico" && medicoQ.data) {
        exportMedicoEditorialPdf(campName, medicoQ.data);
      } else if (activeTab === "cocina" && cocinaQ.data) {
        exportCocinaEditorialPdf(campName, cocinaQ.data);
      } else if (activeTab === "financiero" && finQ.data) {
        const finChartsVM = toReportsAnalyticsVM({
          inscripciones,
          resumen: finQ.data.resumen,
          pagos: finQ.data.pagos,
          movimientos: finQ.data.movimientos
        });
        exportFinancieroEditorialPdf(
          campName,
          finQ.data,
          finChartsVM.ingresosPorFuente.map((s) => ({
            label: s.label,
            value: s.value,
            color: s.color,
            formattedValue: formatARS(s.value)
          })),
          finChartsVM.gastosPorCategoria.map((s) => ({
            label: s.label,
            value: s.value,
            color: s.color,
            formattedValue: formatARS(s.value)
          }))
        );
      } else if (activeTab === "habitaciones") {
        const cards: GrupoCardPdfItem[] = structuredRoomsData.rooms.map((r) => {
          const edades = r.integrantes
            .map((m) => m.edad)
            .filter((e): e is number => typeof e === "number");
          const avg =
            edades.length > 0
              ? (edades.reduce((a, b) => a + b, 0) / edades.length).toFixed(1)
              : null;
          return {
            nombre: r.nombre,
            colorHex: "#1B4D3E",
            reglaSexo:
              r.restriccionSexo === "M"
                ? "Solo M"
                : r.restriccionSexo === "F"
                  ? "Solo F"
                  : "Mixto",
            capacidad: r.capacidad,
            referentes: r.encargados.map((e) => `${e.apellido} ${e.nombre}`),
            resumenDemografico: avg ? `Edad prom. ${avg} años` : undefined,
            integrantes: r.integrantes.map((m) => ({
              nombreCompleto: `${m.apellido} ${m.nombre}`,
              rolLabel: ROL_PARTICIPANTE_LABELS[m.rol],
              edad: m.edad,
              esReferente: m.esEncargado,
              alertaMedica: m.tieneAlertaMedica
            }))
          };
        });
        exportGruposEditorialPdf({
          fileNameBase: "reporte-habitaciones",
          title: "Distribución de Habitaciones",
          subtitle: `${cards.length} habitaciones · ${structuredRoomsData.sinAsignar.length} sin asignar`,
          campamentoNombre: campName,
          badge: "HABITACIONES",
          cards,
          sinAsignar: structuredRoomsData.sinAsignar.map((u) => ({
            nombreCompleto: `${u.apellido} ${u.nombre}`,
            rolLabel: ROL_PARTICIPANTE_LABELS[u.rol]
          }))
        });
      }
      return;
    }

    let doc = null;
    if (activeTab === "seguro" && seguroQ.data) {
      doc = buildSeguroReport(campName, seguroQ.data);
    } else if (activeTab === "medico" && medicoQ.data) {
      doc = buildMedicoReport(campName, medicoQ.data);
    } else if (activeTab === "cocina" && cocinaQ.data) {
      doc = buildCocinaReport(campName, cocinaQ.data);
    } else if (activeTab === "financiero" && finQ.data) {
      doc = buildFinancieroReport(campName, finQ.data);
    } else if (activeTab === "habitaciones" && habQ.data) {
      doc = buildHabitacionesReport(campName, habQ.data);
    }

    if (!doc) return;
    await exportReportToExcel(doc);
  };

  const paginate = <T,>(arr: T[]) => {
    const totalPages = Math.max(1, Math.ceil(arr.length / PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const slice = arr.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
    return { totalPages, safePage, slice, totalItems: arr.length };
  };

  const switchTab = (next: AllReportTab) => {
    setTab(next);
    setSearch("");
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
            <FileBarChart className="h-5 w-5 text-[var(--primary)]" />
            <span>Reportes y Estadísticas</span>
          </h1>
          <p className="text-[13px] text-[var(--text-muted)]">
            Indicadores de decisión y nóminas operativas según tu rol
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {activeTab === "estadisticas" && (
            <button
              type="button"
              onClick={handleDownloadCsvSummary}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
            >
              <Download className="h-4 w-4 text-[var(--primary)]" />
              <span className="hidden sm:inline">CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExport("xlsx")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExport("pdf")}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[13px] font-semibold text-white"
          >
            <Download className="h-4 w-4" />
            <span>PDF</span>
          </button>
        </div>
      </div>

      {/* Tabs con arrastre 1:1 en mobile (dinámicos según rol) */}
      <SwipeableTabPager
        ariaLabel="Secciones de reportes"
        activeTabId={activeTab}
        onTabChange={switchTab}
        disableViewportLock
        tabs={visibleTabs.map((t) => ({
          id: t,
          label: TAB_LABELS[t],
          shortLabel: t === "financiero" ? "Saldos" : TAB_LABELS[t],
          icon: t === "estadisticas" ? <BarChart3 className="h-4 w-4" /> : undefined,
          render: () => {
            if (t !== activeTab) {
              return (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--text-muted)]">
                  {TAB_LABELS[t]}
                </div>
              );
            }
            return (
              <div className="space-y-4">
      {/* TAB: ESTADÍSTICAS */}
      {activeTab === "estadisticas" && (
        <div className="space-y-4">
          {/* 4 KPIs demográficos */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Promedio de edad
              </p>
              <p className="mt-1 text-[24px] font-extrabold tabular-nums text-[var(--text)]">
                {analyticsVM.promedioEdad !== null
                  ? `${analyticsVM.promedioEdad.toFixed(1).replace(".", ",")} años`
                  : "—"}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                Sobre {analyticsVM.totalAsistentes} asistentes
              </p>
            </Card>
            <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Mujeres / Hombres
              </p>
              <p className="mt-1 text-[24px] font-extrabold tabular-nums text-[var(--text)]">
                {analyticsVM.mujeres} / {analyticsVM.hombres}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {analyticsVM.sinSexo > 0
                  ? `${analyticsVM.sinSexo} sin especificar`
                  : "100% clasificado"}
              </p>
            </Card>
            <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Niños (0–12)
              </p>
              <p className="mt-1 text-[24px] font-extrabold tabular-nums text-[var(--primary)]">
                {analyticsVM.ninos0a12}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {analyticsVM.totalAsistentes > 0
                  ? `${Math.round((analyticsVM.ninos0a12 / analyticsVM.totalAsistentes) * 100)}% del total`
                  : "—"}
              </p>
            </Card>
            <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Adolescentes (13–17)
              </p>
              <p className="mt-1 text-[24px] font-extrabold tabular-nums text-[var(--primary)]">
                {analyticsVM.adolescentes13a17}
              </p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                {analyticsVM.totalAsistentes > 0
                  ? `${Math.round((analyticsVM.adolescentes13a17 / analyticsVM.totalAsistentes) * 100)}% del total`
                  : "—"}
              </p>
            </Card>
          </div>

          {/* Fila demográfica */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <div ref={genderChartRef}>
                <DonutChart
                  title="Hombres vs. Mujeres"
                  subtitle="Distribución de participantes asistentes"
                  segments={analyticsVM.genderSegments}
                  valueFormatter={(v) => `${v} pers.`}
                />
              </div>
            </Card>

            <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
              <div>
                <h3 className="text-[14px] font-extrabold text-[var(--text)]">
                  Participantes por Rol y Franja Etaria
                </h3>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Composición operativa del campamento
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Por rol
                </p>
                {analyticsVM.porRol.length === 0 ? (
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Sin participantes registrados.
                  </p>
                ) : (
                  analyticsVM.porRol.map((r) => (
                    <div key={r.rol} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px] tabular-nums">
                        <span className="font-medium text-[var(--text)]">{r.label}</span>
                        <span className="font-semibold text-[var(--text)]">
                          {r.count} ({r.pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--primary)]"
                          style={{ width: `${Math.min(100, r.pct)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2.5 border-t border-[var(--border)] pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Por franja etaria
                </p>
                {analyticsVM.porFranjaEtaria.map((f) => (
                  <div key={f.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[12px] tabular-nums">
                      <span className="font-medium text-[var(--text)]">{f.label}</span>
                      <span className="font-semibold text-[var(--text)]">
                        {f.count} ({f.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                      <div
                        className="h-full rounded-full bg-amber-600"
                        style={{ width: `${Math.min(100, f.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Bloque financiero — SOLO para roles con verFinanzas */}
          {canSeeFinance && analyticsVM.finanzas && (
            <div className="space-y-4">
              <Card className="space-y-4 border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-extrabold text-[var(--text)]">
                      Progreso Global de Recaudación
                    </h3>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      Valores exactos al centavo desde el resumen financiero v2
                    </p>
                  </div>
                  <span className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-[13px] font-extrabold tabular-nums text-[var(--primary)]">
                    {analyticsVM.finanzas.ejecucionGlobalPct}% ejecutado
                  </span>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    className="h-full rounded-full bg-[var(--primary)] transition-all"
                    style={{
                      width: `${Math.min(100, analyticsVM.finanzas.ejecucionGlobalPct)}%`
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] uppercase text-[var(--text-muted)]">
                      Presupuesto
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold tabular-nums">
                      {formatARS(analyticsVM.finanzas.totalPresupuesto)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] uppercase text-[var(--text-muted)]">
                      Recaudado imputado
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold tabular-nums text-[var(--primary)]">
                      {formatARS(analyticsVM.finanzas.totalRecaudadoImputado)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] uppercase text-[var(--text-muted)]">
                      Saldo pendiente
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold tabular-nums text-amber-700 dark:text-amber-300">
                      {formatARS(analyticsVM.finanzas.saldoPendienteGlobal)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3">
                    <p className="text-[11px] uppercase text-[var(--text-muted)]">
                      Total egresos
                    </p>
                    <p className="mt-0.5 text-[15px] font-bold tabular-nums text-red-600">
                      {formatARS(analyticsVM.finanzas.totalEgresos)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)]/50 p-3">
                    <p className="text-[11px] font-semibold uppercase text-[var(--primary)]">
                      Balance neto en caja
                    </p>
                    <p className="mt-0.5 text-[15px] font-extrabold tabular-nums text-[var(--primary)]">
                      {formatARS(analyticsVM.finanzas.balanceNetoCaja)}
                    </p>
                  </div>
                </div>
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card className="border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                  <div ref={gastosChartRef}>
                    <DonutChart
                      title="Gastos por Categoría"
                      subtitle="Distribución de egresos registrados"
                      segments={analyticsVM.gastosPorCategoria}
                      emptyText="Todavía no hay egresos registrados."
                    />
                  </div>
                </Card>
                <Card className="border-[var(--border)] bg-[var(--surface)] p-5 shadow-none">
                  <div ref={ingresosChartRef}>
                    <DonutChart
                      title="Ingresos por Fuente"
                      subtitle="Efectivo, transferencias, ventas y ofrendas"
                      segments={analyticsVM.ingresosPorFuente}
                      emptyText="Todavía no hay ingresos registrados."
                    />
                  </div>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Buscador compartido para pestañas operativas */}
      {activeTab !== "estadisticas" && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Filtrar resultados..."
            className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[16px] md:max-w-sm md:text-[13px]"
          />
        </div>
      )}

      {activeTab === "seguro" && seguroQ.data && (() => {
        const pg = paginate(seguroFiltered);
        return (
          <div className="space-y-3">
            <Card className="overflow-hidden border-[var(--border)] bg-[var(--surface)] shadow-none">
              <div className="border-b border-[var(--border)] px-4 py-3 text-[14px] font-semibold tabular-nums">
                Total asistentes para seguro: {seguroQ.data.totalAsistentes}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead className="bg-[var(--bg)] text-[11px] uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-2.5">Apellido y nombre</th>
                      <th className="px-4 py-2.5">DNI</th>
                      <th className="px-4 py-2.5">Nacimiento</th>
                      <th className="px-4 py-2.5">Edad</th>
                      <th className="px-4 py-2.5">Rol</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {pg.slice.map((i) => (
                      <tr key={i.inscripcionId}>
                        <td className="px-4 py-2.5 font-semibold">
                          {i.apellido} {i.nombre}
                        </td>
                        <td className="px-4 py-2.5">{formatDNI(i.dni)}</td>
                        <td className="px-4 py-2.5">{formatDateAR(i.fechaNacimiento)}</td>
                        <td className="px-4 py-2.5">{i.edad ?? "—"}</td>
                        <td className="px-4 py-2.5">{ROL_PARTICIPANTE_LABELS[i.rol]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <ReportPager
              page={pg.safePage}
              totalPages={pg.totalPages}
              totalItems={pg.totalItems}
              onChange={setPage}
            />
          </div>
        );
      })()}

      {activeTab === "medico" && medicoQ.data && (() => {
        const pg = paginate(medicoFiltered);
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {pg.slice.map((i) => {
                const alert = Boolean(i.alergias?.trim() || i.medicacion?.trim());
                return (
                  <Card
                    key={i.inscripcionId}
                    className={`p-4 shadow-none ${
                      alert
                        ? "border-amber-300 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/20"
                        : "border-[var(--border)] bg-[var(--surface)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[15px] font-bold">
                        {i.apellido} {i.nombre}
                      </p>
                      {alert && <HeartPulse className="h-4 w-4 text-amber-600" />}
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                      OS: {i.obraSocial ?? "—"} · GS: {i.grupoSanguineo ?? "—"}
                    </p>
                    {i.alergias && (
                      <p className="mt-1 text-[13px]">
                        <strong>Alergias:</strong> {i.alergias}
                      </p>
                    )}
                    {i.medicacion && (
                      <p className="text-[13px]">
                        <strong>Medicación:</strong> {i.medicacion}
                      </p>
                    )}
                    {(i.contactoEmergenciaNombre || i.contactoEmergenciaTelefono) && (
                      <p className="mt-1 text-[12px] tabular-nums text-[var(--text-muted)]">
                        Emergencia: {i.contactoEmergenciaNombre ?? ""}{" "}
                        {i.contactoEmergenciaTelefono ?? ""}
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
            <ReportPager
              page={pg.safePage}
              totalPages={pg.totalPages}
              totalItems={pg.totalItems}
              onChange={setPage}
            />
          </div>
        );
      })()}

      {activeTab === "cocina" && cocinaQ.data && (() => {
        const pg = paginate(cocinaFiltered);
        return (
          <div className="space-y-3">
            <Card className="border-[var(--border)] bg-[var(--surface)] p-4 shadow-none">
              <p className="text-[14px] font-bold tabular-nums">
                {cocinaQ.data.totalComensales} comensales ·{" "}
                {cocinaQ.data.totalConRestriccion} con restricción/alergia
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(cocinaQ.data.conteoPorMenuEspecial).map(([k, v]) => (
                  <span
                    key={k}
                    className="rounded-full bg-[var(--primary-soft)] px-3 py-1 text-[12px] font-semibold tabular-nums text-[var(--primary)]"
                  >
                    {k}: {v}
                  </span>
                ))}
              </div>
            </Card>
            <Card className="divide-y divide-[var(--border)] border-[var(--border)] bg-[var(--surface)] shadow-none">
              {pg.slice.map((i) => (
                <div key={i.inscripcionId} className="px-4 py-3 text-[14px]">
                  <p className="font-semibold">
                    {i.apellido} {i.nombre}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    {i.menuEspecial ? `Menú: ${i.menuEspecial}` : ""}
                    {i.restriccionesAlimentarias
                      ? ` · ${i.restriccionesAlimentarias}`
                      : ""}
                    {i.alergias ? ` · Alergia: ${i.alergias}` : ""}
                  </p>
                </div>
              ))}
            </Card>
            <ReportPager
              page={pg.safePage}
              totalPages={pg.totalPages}
              totalItems={pg.totalItems}
              onChange={setPage}
            />
          </div>
        );
      })()}

      {activeTab === "financiero" && canSeeFinance && finQ.data && (() => {
        const pg = paginate(deudoresFiltered);
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Card className="p-4 shadow-none">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">
                  Saldo Caja
                </p>
                <p className="mt-1 text-[20px] font-extrabold tabular-nums text-[var(--primary)]">
                  {formatARS(finQ.data.resumen.saldoCaja)}
                </p>
              </Card>
              <Card className="p-4 shadow-none">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">
                  Pagos
                </p>
                <p className="mt-1 text-[18px] font-bold tabular-nums">
                  {formatARS(finQ.data.resumen.totalPagos)}
                </p>
              </Card>
              <Card className="p-4 shadow-none">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">
                  Ventas + Pozo Ofrendas
                </p>
                <p className="mt-1 text-[18px] font-bold tabular-nums">
                  {formatARS(
                    Number(finQ.data.resumen.totalVentas) +
                      Number(finQ.data.resumen.totalOfrendasPozo)
                  )}
                </p>
              </Card>
              <Card className="p-4 shadow-none">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">
                  Egresos
                </p>
                <p className="mt-1 text-[18px] font-bold tabular-nums text-red-600">
                  {formatARS(finQ.data.resumen.totalEgresos)}
                </p>
              </Card>
            </div>

            {/* Mobile: tarjetas apiladas */}
            <div className="space-y-2 md:hidden">
              <p className="px-1 text-[13px] font-bold tabular-nums text-[var(--text)]">
                Deudores ({finQ.data.deudores.length})
              </p>
              {pg.slice.length === 0 ? (
                <Card className="p-6 text-center text-[13px] text-[var(--text-muted)] shadow-none">
                  Sin participantes con saldo pendiente.
                </Card>
              ) : (
                pg.slice.map((d) => (
                  <Card
                    key={d.inscripcionId}
                    className="space-y-2.5 border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-none"
                  >
                    <button
                      type="button"
                      onClick={() => openCamperProfile(d.inscripcionId, "cuenta")}
                      className="block w-full text-left"
                    >
                      <p className="text-[15px] font-bold text-[var(--text)]">
                        {d.nombreCompleto}
                      </p>
                      <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
                        {ROL_PARTICIPANTE_LABELS[d.rol]} · Tarifa{" "}
                        {formatARS(d.tarifaAplicable)} · Abonado{" "}
                        {formatARS(d.totalCreditos)}
                      </p>
                    </button>
                    <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                          Saldo pendiente
                        </p>
                        <p className="text-[16px] font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                          {formatARS(d.saldoPendiente)}
                        </p>
                      </div>
                      {canCollectFinance && (
                        <button
                          type="button"
                          onClick={() => setCollectInscId(d.inscripcionId)}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[12px] font-bold text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Cobrar / Imputar</span>
                        </button>
                      )}
                    </div>
                  </Card>
                ))
              )}
            </div>

            {/* Desktop: tabla enriquecida */}
            <Card className="hidden overflow-hidden border-[var(--border)] bg-[var(--surface)] p-0 shadow-none md:block">
              <div className="border-b border-[var(--border)] px-4 py-3 text-[13px] font-bold tabular-nums">
                Deudores ({finQ.data.deudores.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] tabular-nums">
                  <thead className="bg-[var(--bg)] text-[11px] uppercase text-[var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Participante</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Tarifa</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Abonado</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Saldo pendiente
                      </th>
                      {canCollectFinance && (
                        <th className="px-4 py-2.5 text-right font-semibold">
                          Acción
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {pg.slice.map((d) => (
                      <tr
                        key={d.inscripcionId}
                        className="hover:bg-[var(--surface-subtle)]/50"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              openCamperProfile(d.inscripcionId, "cuenta")
                            }
                            className="text-left font-semibold text-[var(--text)] hover:text-[var(--primary)] hover:underline"
                          >
                            {d.nombreCompleto}
                          </button>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {ROL_PARTICIPANTE_LABELS[d.rol]}
                            {d.dni && !d.dni.startsWith("SAMI-")
                              ? ` · DNI ${formatDNI(d.dni)}`
                              : ""}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right">
                          {formatARS(d.tarifaAplicable)}
                        </td>
                        <td className="px-3 py-3 text-right text-emerald-700 dark:text-emerald-400">
                          {formatARS(d.totalCreditos)}
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-amber-700 dark:text-amber-300">
                          {formatARS(d.saldoPendiente)}
                        </td>
                        {canCollectFinance && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setCollectInscId(d.inscripcionId)}
                              className="inline-flex h-9 items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-bold text-white"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>Cobrar / Imputar</span>
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
            <ReportPager
              page={pg.safePage}
              totalPages={pg.totalPages}
              totalItems={pg.totalItems}
              onChange={setPage}
            />
          </div>
        );
      })()}

      {activeTab === "habitaciones" && (() => {
        const { rooms, sinAsignar } = structuredRoomsData;
        return (
          <div className="space-y-4">
            {rooms.length === 0 ? (
              <Card className="p-8 text-center text-[14px] text-[var(--text-muted)] shadow-none">
                No hay habitaciones para mostrar con el filtro actual.
              </Card>
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
                {rooms.map((room) => {
                  const cap = room.capacidad && room.capacidad > 0 ? room.capacidad : null;
                  const pct = cap ? Math.min(100, Math.round((room.cantidad / cap) * 100)) : 0;
                  const sexoLabel =
                    room.restriccionSexo === "F"
                      ? "Solo F"
                      : room.restriccionSexo === "M"
                        ? "Solo M"
                        : "Mixto";
                  const sexoCls =
                    room.restriccionSexo === "F"
                      ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                      : room.restriccionSexo === "M"
                        ? "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300"
                        : "border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-muted)]";

                  return (
                    <Card
                      key={room.id}
                      className="space-y-3 border-[var(--border)] bg-[var(--surface)] p-4 shadow-none"
                    >
                      <div className="space-y-2 border-b border-[var(--border)] pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <RoomKeyTag />
                            <h3 className="truncate text-[16px] font-bold text-[var(--text)]">
                              {room.nombre}
                            </h3>
                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sexoCls}`}
                            >
                              {sexoLabel}
                            </span>
                          </div>
                          <span className="text-[13px] font-bold tabular-nums text-[var(--primary)]">
                            {cap ? `${room.cantidad} / ${cap}` : `${room.cantidad} pers.`}
                          </span>
                        </div>
                        {cap && (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor:
                                  room.cantidad >= cap ? "#D97706" : "var(--primary)"
                              }}
                            />
                          </div>
                        )}
                        <div className="pt-0.5">
                          <RoomBedsIllustration occupied={room.cantidad} capacity={cap} />
                        </div>
                      </div>

                      {room.encargados.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[12px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                          <Crown className="h-3.5 w-3.5 shrink-0" />
                          <span className="font-bold">Encargado/s:</span>
                          <span>
                            {room.encargados
                              .map((e) => `${e.apellido} ${e.nombre}`)
                              .join(", ")}
                          </span>
                        </div>
                      )}

                      {room.integrantes.length === 0 ? (
                        <p className="py-3 text-center text-[13px] text-[var(--text-muted)]">
                          Sin integrantes asignados.
                        </p>
                      ) : (
                        <ol className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
                          {room.integrantes.map((m, idx) => (
                            <li
                              key={m.inscripcionId}
                              className="flex items-center justify-between gap-2 bg-[var(--bg)]/40 px-3 py-2 text-[13px]"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openCamperProfile(m.inscripcionId, "datos")
                                }
                                className="flex min-w-0 flex-1 items-center gap-2 text-left hover:text-[var(--primary)]"
                              >
                                <span className="w-5 shrink-0 text-[11px] font-bold tabular-nums text-[var(--text-muted)]">
                                  {idx + 1}.
                                </span>
                                <span className="truncate font-semibold">
                                  {m.apellido} {m.nombre}
                                </span>
                                {m.esEncargado && (
                                  <Crown className="h-3 w-3 shrink-0 text-amber-600" />
                                )}
                              </button>
                              <div className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums text-[var(--text-muted)]">
                                {m.tieneAlertaMedica && (
                                  <span
                                    title="Tiene alerta médica o restricción alimentaria"
                                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                  >
                                    <HeartPulse className="h-3 w-3" />
                                  </span>
                                )}
                                <span>{m.edad !== null ? `${m.edad} a` : "—"}</span>
                                <span className="hidden sm:inline">
                                  {ROL_PARTICIPANTE_LABELS[m.rol]}
                                </span>
                              </div>
                            </li>
                          ))}
                        </ol>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Bloque Sin habitación asignada */}
            <Card className="overflow-hidden border-[var(--border)] bg-[var(--surface)] p-0 shadow-none">
              <button
                type="button"
                onClick={() => setShowUnassignedRooms((v) => !v)}
                className="flex min-h-[52px] w-full items-center justify-between gap-2 px-4 py-3 text-left"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-bold text-[var(--text)]">
                    Sin habitación asignada
                  </span>
                  <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-[var(--text-muted)]">
                    {sinAsignar.length}
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-[var(--text-muted)] transition-transform ${
                    showUnassignedRooms ? "rotate-180" : ""
                  }`}
                />
              </button>

              {showUnassignedRooms && (
                <div className="space-y-3 border-t border-[var(--border)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {sinAsignar.length === 0
                        ? "Todos los asistentes ya tienen habitación asignada."
                        : "Participantes asistentes que todavía no tienen pieza asignada."}
                    </p>
                    <button
                      type="button"
                      onClick={() => openGroupsTab("HABITACION")}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] px-3 text-[12px] font-bold text-[var(--primary)]"
                    >
                      <span>Ir a Grupos → Habitaciones</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {sinAsignar.length > 0 && (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {sinAsignar.map((u) => (
                        <button
                          key={u.inscripcionId}
                          type="button"
                          onClick={() =>
                            openCamperProfile(u.inscripcionId, "datos")
                          }
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left text-[13px] hover:border-[var(--primary)]/50"
                        >
                          <span className="truncate font-semibold">
                            {u.apellido} {u.nombre}
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                            {u.edad !== null ? `${u.edad} a · ` : ""}
                            {ROL_PARTICIPANTE_LABELS[u.rol]}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        );
      })()}
              </div>
            );
          }
        }))}
      />

      {/* Modal de cobro directo desde Reportes → Saldos / Financiero */}
      <RegistrarMovimientoModal
        open={Boolean(collectInscId)}
        onClose={() => setCollectInscId(null)}
        campamento={activeCampamento}
        defaultTab="cobro"
        preselectedInscripcionId={collectInscId ?? undefined}
      />
    </div>
  );
}

function ReportPager({
  page,
  totalPages,
  totalItems,
  onChange
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  onChange: (next: number) => void;
}) {
  if (totalItems <= PAGE_SIZE) return null;
  const start = (page - 1) * PAGE_SIZE + 1;
  const end = Math.min(totalItems, page * PAGE_SIZE);
  return (
    <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums text-[var(--text-muted)]">
      <span>
        Mostrando {start}–{end} de {totalItems}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(Math.max(1, page - 1))}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" />
          <span>Ant.</span>
        </button>
        <span className="px-1 font-semibold text-[var(--text)]">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(Math.min(totalPages, page + 1))}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 font-semibold disabled:opacity-40"
        >
          <span>Sig.</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
