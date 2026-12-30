import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Bus,
  HeartPulse,
  Map as MapIcon,
  Plus,
  Users,
  Utensils,
  Wallet
} from "lucide-react";
import { toDashboardBentoVM } from "@/adapters/campamentos-view.adapter";
import { CompactStatRow } from "@/components/mobile/CompactStatRow";
import { BentoItem } from "@/components/ui/BentoItem";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  useGruposQuery,
  useInscripcionesQuery,
  useMapaPredioQuery,
  useResumenFinancieroQuery,
  useVehiculosQuery
} from "@/hooks/useCampamentosQueries";
import { formatARS, formatPercent, toNumber } from "@/lib/format";
import { campPermisos, puedeCrearCampamento } from "@/lib/permissions";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import type { CampamentoListItem, EstadoCuentaInscripcionDto } from "@/types/campamentos";

interface DonutSegment {
  key: EstadoCuentaInscripcionDto["estadoPago"];
  label: string;
  count: number;
  color: string;
}

function InteractivePaymentDonut({
  distribution
}: {
  distribution: Record<EstadoCuentaInscripcionDto["estadoPago"], number>;
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const segments: DonutSegment[] = [
    {
      key: "COMPLETAMENTE_PAGO",
      label: "Completamente Pago",
      count: distribution.COMPLETAMENTE_PAGO ?? 0,
      color: "#1F5E4B"
    },
    {
      key: "PARCIALMENTE_PAGO",
      label: "Parcialmente Pago",
      count: distribution.PARCIALMENTE_PAGO ?? 0,
      color: "#D97706"
    },
    {
      key: "SIN_SALDO_A_FAVOR",
      label: "Sin Saldo a Favor",
      count: distribution.SIN_SALDO_A_FAVOR ?? 0,
      color: "#DC2626"
    }
  ];

  const total = segments.reduce((sum, s) => sum + s.count, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  const activeSeg = segments.find((s) => s.key === hoveredKey);

  return (
    <div className="flex flex-col items-center gap-4 md:flex-row">
      <div className="relative h-[148px] w-[148px] shrink-0 md:h-32 md:w-32">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            strokeWidth="14"
            className="stroke-stone-100 dark:stroke-stone-800"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null;
              const fraction = seg.count / total;
              const dash = fraction * circumference;
              const offset = -accumulated * circumference;
              accumulated += fraction;
              const isHovered = hoveredKey === seg.key;
              return (
                <circle
                  key={seg.key}
                  cx="55"
                  cy="55"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={isHovered ? 17 : 14}
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                  onMouseEnter={() => setHoveredKey(seg.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() =>
                    setHoveredKey((prev) => (prev === seg.key ? null : seg.key))
                  }
                  className="cursor-pointer transition-all duration-200"
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-lg font-semibold tabular-nums text-[var(--text)]">
            {activeSeg ? activeSeg.count : total}
          </span>
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            {activeSeg ? "pers." : "total"}
          </span>
        </div>
      </div>

      <div className="w-full divide-y divide-[var(--border)] md:divide-y-0 md:space-y-1.5">
        {segments.map((seg) => {
          const pct = total > 0 ? ((seg.count / total) * 100).toFixed(1) : "0.0";
          return (
            <button
              key={seg.key}
              type="button"
              onMouseEnter={() => setHoveredKey(seg.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onClick={() =>
                setHoveredKey((prev) => (prev === seg.key ? null : seg.key))
              }
              className="flex min-h-[40px] w-full items-center justify-between gap-3 px-1 py-1.5 text-left text-[13px] transition hover:bg-[var(--surface-subtle)] md:min-h-0 md:rounded-lg md:px-2.5 md:text-xs"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--text)]">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="break-words">{seg.label}</span>
              </span>
              <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[var(--text)]">
                {seg.count}{" "}
                <span className="font-normal text-[var(--text-muted)]">
                  · {pct}%
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DashboardPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem | null;
}) {
  const user = useAuthStore((s) => s.user);
  const { setActiveSection, setCreateEventOpen } = useAppStore();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento?.rolCampamento ?? null;
  const showFinance = campPermisos.verFinanzas(rol, accesoTotal);
  const showHealth = campPermisos.verSalud(rol, accesoTotal);
  const showLogistics = campPermisos.verTransporte(rol, accesoTotal);
  const showGroups = campPermisos.verGrupos(rol, accesoTotal);
  const showMapa = campPermisos.verMapaPredio(rol, accesoTotal);

  const { data: inscripciones = [] } = useInscripcionesQuery(
    activeCampamento?.id ?? null
  );
  const { data: resumen } = useResumenFinancieroQuery(
    activeCampamento?.id ?? null,
    Boolean(activeCampamento && showFinance)
  );
  const { data: grupos = [] } = useGruposQuery(
    activeCampamento?.id ?? null,
    Boolean(activeCampamento && showGroups)
  );
  const { data: vehiculos = [] } = useVehiculosQuery(
    activeCampamento?.id ?? null,
    Boolean(activeCampamento && showLogistics)
  );
  const { data: mapaPredio } = useMapaPredioQuery(
    activeCampamento?.id ?? null,
    Boolean(activeCampamento && showMapa)
  );

  const mapaHabitacionesCount = useMemo(
    () => (mapaPredio?.pines ?? []).filter((p) => p.tipo === "HABITACION").length,
    [mapaPredio?.pines]
  );
  const mapaOperativosCount = useMemo(
    () => (mapaPredio?.pines ?? []).filter((p) => p.tipo !== "HABITACION").length,
    [mapaPredio?.pines]
  );
  const mapaConfigurado = Boolean(
    mapaPredio?.mapaPredioUrl ||
      (mapaPredio?.mapaElementos?.length ?? 0) > 0 ||
      (mapaPredio?.pines?.length ?? 0) > 0
  );

  const bento = useMemo(
    () =>
      toDashboardBentoVM({
        inscripciones,
        resumen,
        grupos,
        vehiculos
      }),
    [grupos, inscripciones, resumen, vehiculos]
  );

  if (!activeCampamento) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
        <BrandLogo variant="empty" />
        <p className="text-sm font-semibold text-[var(--text)]">
          No hay un campamento activo seleccionado. Creá o seleccioná un
          campamento en el selector superior.
        </p>
        {puedeCrearCampamento(user) && (
          <button
            type="button"
            onClick={() => setCreateEventOpen(true)}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-pine-600 px-5 text-sm font-semibold text-white transition hover:bg-pine-700"
          >
            <Plus className="h-4 w-4" />
            <span>Crear campamento</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <div className="hidden flex-wrap items-end justify-between gap-2 md:flex">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
            Tablero del Campamento
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Resumen general de {activeCampamento.nombre} en tiempo real
          </p>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 md:gap-4 lg:grid-cols-4">
        {/* 1. Balance del campamento */}
        {showFinance && (
          <BentoItem
            colSpan={2}
            accent="pine"
            title="Balance del campamento"
            subtitle={
              bento.balance
                ? `Presupuesto total: ${formatARS(bento.balance.presupuestoTotal)}`
                : "Cargando métricas..."
            }
            icon={<Wallet className="h-4 w-4" strokeWidth={1.75} />}
            action={
              <button
                type="button"
                onClick={() => setActiveSection("finance")}
                className="inline-flex min-h-[36px] items-center gap-1 whitespace-nowrap text-xs font-semibold text-pine-700 hover:underline dark:text-pine-200"
              >
                Ver cuentas <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            }
          >
            {bento.balance ? (
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                      Recaudado Imputado
                    </p>
                    <p className="mt-1 text-[24px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--text)]">
                      {formatARS(bento.balance.recaudadoImputado)}
                    </p>
                  </div>
                  <span className="text-[13px] font-semibold tabular-nums text-pine-700 dark:text-pine-200">
                    {formatPercent(bento.balance.porcentajeEjecucion)}
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                  <div
                    style={{
                      width: `${Math.min(100, bento.balance.porcentajeEjecucion)}%`
                    }}
                    className="h-full rounded-full bg-pine-600 transition-all duration-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--border)] xl:grid-cols-4">
                  <div className="min-w-0 bg-[var(--surface-subtle)]/50 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      Efectivo
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--text)] md:text-xs">
                      {formatARS(bento.balance.efectivo)}
                    </p>
                  </div>
                  <div className="min-w-0 bg-[var(--surface-subtle)]/50 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      Transferencias
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--text)] md:text-xs">
                      {formatARS(bento.balance.transferencias)}
                    </p>
                  </div>
                  <div className="min-w-0 bg-[var(--surface-subtle)]/50 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      Ventas
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--text)] md:text-xs">
                      {formatARS(bento.balance.ventas)}
                    </p>
                  </div>
                  <div className="min-w-0 bg-[var(--surface-subtle)]/50 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                      Ofrendas Asig.
                    </p>
                    <p className="mt-0.5 whitespace-nowrap text-[13px] font-semibold tabular-nums text-[var(--text)] md:text-xs">
                      {formatARS(bento.balance.ofrendasAsignadas)}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Cargando balance...</p>
            )}
          </BentoItem>
        )}

        {/* Mobile Operational KPIs */}
        <CompactStatRow
          className="md:hidden"
          items={[
            {
              id: "kpi-enrolled",
              label: "Inscriptos",
              value: bento.inscripcionesStats.total,
              subtitle: `${bento.inscripcionesStats.completas} completas`
            },
            showFinance
              ? {
                  id: "kpi-unpaid",
                  label: "Faltan pagar",
                  value: bento.unpaidCount,
                  tone: bento.unpaidCount > 0 ? "terracotta" : "emerald",
                  subtitle: "Parcial o sin saldo"
                }
              : {
                  id: "kpi-bus",
                  label: "Transporte IDA",
                  value: `${bento.transporte.viajaIda} / ${bento.transporte.totalCapacidad}`,
                  subtitle: `${bento.transporte.ocupacionPct}% ocupado`
                },
            showFinance
              ? {
                  id: "kpi-cash",
                  label: "Saldo en caja",
                  value: formatARS(bento.balance?.saldoCaja ?? 0),
                  tone:
                    toNumber(bento.balance?.saldoCaja ?? 0) < 0 ? "danger" : "pine"
                }
              : {
                  id: "kpi-teams",
                  label: "Equipos",
                  value: bento.gruposStats.totalEquipos,
                  subtitle: `${bento.gruposStats.asignadosEquipos} asignados`
                },
            {
              id: "kpi-med",
              label: "Alertas cocina",
              value: bento.cocina.totalAlertas,
              tone: bento.cocina.totalAlertas > 0 ? "danger" : "default",
              subtitle: "Menú / alergias"
            }
          ]}
        />

        {/* 2. Estados de Pago (Donut) */}
        {showFinance && (
          <BentoItem
            colSpan={2}
            title="Estados de Pago"
            subtitle="Distribución de pagos confirmados y pendientes"
            icon={<Wallet className="h-4 w-4" strokeWidth={1.75} />}
          >
            {bento.balance ? (
              <InteractivePaymentDonut distribution={bento.distribucionPagos} />
            ) : (
              <p className="text-xs text-[var(--text-muted)]">Cargando gráfico...</p>
            )}
          </BentoItem>
        )}

        {/* 3. Resumen de Cocina y Alertas Alimenticias */}
        {showHealth && (
          <BentoItem
            colSpan={2}
            accent={bento.cocina.totalAlertas > 0 ? "alert" : "none"}
            title="Resumen de Cocina y Alertas Alimenticias"
            subtitle="Menús especiales, celiaquía y alergias"
            icon={<Utensils className="h-4 w-4 text-red-600" strokeWidth={1.75} />}
            action={
              <button
                type="button"
                onClick={() => setActiveSection("health")}
                className="inline-flex items-center gap-1 text-xs font-bold text-terracotta-600 hover:underline dark:text-orange-300"
              >
                Abrir Cocina <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 dark:border-red-900/70 dark:bg-red-950/40">
                <div className="flex items-center gap-2 text-red-800 dark:text-red-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-bold">
                    Participantes con Menú Especial / Alergia
                  </span>
                </div>
                <span className="text-lg font-semibold tabular-nums text-red-700 dark:text-red-300">
                  {bento.cocina.totalAlertas}
                </span>
              </div>

              {Object.keys(bento.cocina.resumenPorCategoria).length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(bento.cocina.resumenPorCategoria).map(
                    ([cat, count]) => (
                      <StatusBadge
                        key={cat}
                        label={`${cat}: ${count}`}
                        variant={
                          cat.toLowerCase().includes("celia") ||
                          cat.toLowerCase().includes("alergia")
                            ? "danger"
                            : "terracotta"
                        }
                      />
                    )
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  Sin alertas alimentarias registradas todavía.
                </p>
              )}
            </div>
          </BentoItem>
        )}

        {/* 4. Colectivo e Inscripciones */}
        <BentoItem
          colSpan={2}
          title="Colectivo e Inscripciones"
          subtitle="Progreso operativo de traslados y fichas completas"
          icon={<Bus className="h-4 w-4" strokeWidth={1.75} />}
          action={
            showLogistics && (
              <button
                type="button"
                onClick={() => setActiveSection("transport")}
                className="inline-flex items-center gap-1 text-xs font-bold text-pine-700 hover:underline dark:text-pine-300"
              >
                Pase de lista <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )
          }
        >
          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold tabular-nums text-[var(--text)]">
                  Cupo Transporte IDA ({bento.transporte.viajaIda} /{" "}
                  {bento.transporte.totalCapacidad} plazas)
                </span>
                <span className="font-semibold tabular-nums text-pine-700 dark:text-pine-300">
                  {bento.transporte.ocupacionPct}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  style={{ width: `${bento.transporte.ocupacionPct}%` }}
                  className="h-full rounded-full bg-pine-600 transition-all"
                />
              </div>
              <p className="mt-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                Viajan VUELTA: <strong>{bento.transporte.viajaVuelta}</strong> ·
                Check-in IDA: <strong>{bento.transporte.checkInIda}</strong> ·
                Vehículos: <strong>{bento.transporte.vehiculosCount}</strong>
              </p>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold tabular-nums text-[var(--text)]">
                  Inscripciones Completadas ({bento.inscripcionesStats.completas} /{" "}
                  {bento.inscripcionesStats.total})
                </span>
                <span className="font-semibold tabular-nums text-terracotta-600 dark:text-orange-300">
                  {bento.inscripcionesStats.pctCompletas}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  style={{ width: `${bento.inscripcionesStats.pctCompletas}%` }}
                  className="h-full rounded-full bg-terracotta-500 transition-all"
                />
              </div>
            </div>
          </div>
        </BentoItem>

        {/* 5. Grupos y Habitaciones */}
        {showGroups && (
          <BentoItem
            colSpan={2}
            title="Grupos y Habitaciones"
            subtitle="Organización de equipos y dormitorios"
            icon={<Users className="h-4 w-4" strokeWidth={1.75} />}
            action={
              <button
                type="button"
                onClick={() => setActiveSection("subgroups")}
                className="inline-flex items-center gap-1 text-xs font-bold text-pine-700 hover:underline dark:text-pine-300"
              >
                Organizar <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Equipos y Grupos
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                  {bento.gruposStats.totalEquipos}
                </p>
                <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                  {bento.gruposStats.asignadosEquipos} asignados
                </p>
              </div>
              <div className="rounded-xl bg-[var(--surface-subtle)] p-3">
                <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                  Habitaciones Activas
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--text)]">
                  {bento.gruposStats.totalHabitaciones}
                </p>
                <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                  {bento.gruposStats.camasOcupadas} camas ocupadas
                </p>
              </div>
            </div>
          </BentoItem>
        )}

        {/* 6. Cobertura y Salud */}
        {showHealth && (
          <BentoItem
            colSpan={2}
            title="Cobertura y Salud"
            subtitle="Fichas médicas disponibles incluso sin señal"
            icon={<HeartPulse className="h-4 w-4" strokeWidth={1.75} />}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-2xl font-semibold tabular-nums text-[var(--text)]">
                  {bento.inscripcionesStats.asisten}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Participantes bajo seguimiento médico
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection("health")}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition hover:border-pine-500"
              >
                Consultar Fichas
              </button>
            </div>
          </BentoItem>
        )}

        {/* 7. Mapa del Predio */}
        {showMapa && (
          <BentoItem
            colSpan={2}
            title="Mapa del Predio"
            subtitle={
              mapaConfigurado
                ? mapaPredio?.mapaModo === "LIENZO"
                  ? "Plano diseñado en lienzo 2D"
                  : "Plano sobre imagen del predio"
                : "Configurar plano del predio"
            }
            icon={<MapIcon className="h-4 w-4" strokeWidth={1.75} />}
            action={
              <button
                type="button"
                onClick={() => setActiveSection("mapa")}
                className="inline-flex items-center gap-1 text-xs font-bold text-pine-700 hover:underline dark:text-pine-300"
              >
                Abrir mapa <ArrowRight className="h-3.5 w-3.5" />
              </button>
            }
          >
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                {mapaConfigurado ? (
                  <p className="text-[13px] font-medium tabular-nums text-[var(--text)]">
                    <strong>{mapaHabitacionesCount}</strong> habitaciones ubicadas ·{" "}
                    <strong>{mapaOperativosCount}</strong> puntos operativos
                  </p>
                ) : (
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Subí una foto o diseñá el predio con bloques 2D para ubicar cabañas y botiquín.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveSection("mapa")}
                className="min-h-[40px] shrink-0 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--text)] transition hover:border-pine-500"
              >
                {mapaConfigurado ? "Ver mapa" : "Configurar"}
              </button>
            </div>
          </BentoItem>
        )}
      </div>
    </div>
  );
}
