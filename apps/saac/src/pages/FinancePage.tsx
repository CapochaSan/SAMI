import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Gift,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
  Wallet
} from "lucide-react";
import {
  normalizeSearchText,
  toFinanceSummaryVM
} from "@/adapters/campamentos-view.adapter";
import { CompactStatRow } from "@/components/mobile/CompactStatRow";
import {
  FilterBottomSheet,
  FilterTriggerButton
} from "@/components/mobile/FilterBottomSheet";
import { MobilePageHeader } from "@/components/mobile/MobilePageHeader";
import { ResponsiveDataList } from "@/components/mobile/ResponsiveDataList";
import { SwipeableTabPager } from "@/components/mobile/SwipeableTabPager";
import {
  RegistrarMovimientoModal,
  type MovimientoModalTab
} from "@/components/modals/RegistrarMovimientoModal";
import { TarifaInscripcionModal } from "@/components/modals/TarifaInscripcionModal";
import { TicketPreviewModal } from "@/components/modals/TicketPreviewModal";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { PageListSkeleton } from "@/components/ui/Skeleton";
import {
  PaymentStatusBadge,
  PaymentStatusDot,
  StatusBadge
} from "@/components/ui/StatusBadge";
import {
  useInscripcionesQuery,
  useMovimientosQuery,
  usePagosQuery,
  usePlanesCuotasQuery,
  useResumenFinancieroQuery
} from "@/hooks/useCampamentosQueries";
import {
  formatARS,
  formatDateAR,
  formatDNI,
  formatPercent,
  toNumber
} from "@/lib/format";
import {
  countActiveBulkPlanFilters,
  filterBulkPlanAccounts
} from "@/lib/finance-bulk-filters";
import { campPermisos } from "@/lib/permissions";
import {
  downloadPaymentReceiptPdf,
  formatMedioPagoLabel,
  formatReceiptWhatsAppText,
  normalizeMoneyString,
  type PaymentReceiptData
} from "@/lib/receipt-generator";
import { cn, useDebounce } from "@/lib/utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type EstadoCuentaInscripcionDto
} from "@/types/campamentos";

type FinanceTab = "resumen" | "cuentas" | "cuotas" | "movimientos";
type MovSubTab = "todos" | "pagos" | "ventas" | "pozo" | "egresos";

const EGRESO_CATEGORIAS = [
  "Transporte",
  "Alimentación",
  "Predio",
  "Materiales",
  "Otros"
] as const;

function parseCents(raw: string | number | null | undefined): number {
  const s = normalizeMoneyString(raw);
  const [w, f] = s.replace("-", "").split(".");
  const abs = Number(w ?? "0") * 100 + Number(((f ?? "") + "00").slice(0, 2));
  return s.startsWith("-") ? -abs : abs;
}

function centsToStr(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  return `${neg ? "-" : ""}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

export function FinancePage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const { openCamperProfile, financeQuickAction, setFinanceQuickAction } =
    useAppStore();
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isArchived = activeCampamento.estado === "ARCHIVADO";
  const canOperate =
    campPermisos.operarFinanzas(rol, accesoTotal) && !isArchived;

  const [tab, setTab] = useState<FinanceTab>("resumen");
  const [movSubTab, setMovSubTab] = useState<MovSubTab>("todos");

  // Filters & pagination for Cuentas
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 220);
  const [estadoFiltro, setEstadoFiltro] = useState("ALL");
  const [rolFiltro, setRolFiltro] = useState("ALL");
  const [deudaFiltro, setDeudaFiltro] = useState<
    "ALL" | "CON_DEUDA" | "SIN_DEUDA"
  >("ALL");
  const [accountsPageSize, setAccountsPageSize] = useState(10);
  const [accountsPage, setAccountsPage] = useState(1);

  // Filters & pagination for Movimientos y Caja
  const [movSearch, setMovSearch] = useState("");
  const [movMedioFiltro, setMovMedioFiltro] = useState("ALL");
  const [movFechaDesde, setMovFechaDesde] = useState("");
  const [movFechaHasta, setMovFechaHasta] = useState("");
  const [egresoCatFiltro, setEgresoCatFiltro] = useState("ALL");
  const [movPageSize, setMovPageSize] = useState(10);
  const [movPage, setMovPage] = useState(1);

  // Receipt dropdown menu + in-app TicketPreviewModal (prevents iOS PWA blob reload)
  const [openReceiptId, setOpenReceiptId] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<PaymentReceiptData | null>(null);
  const [movFilterSheetOpen, setMovFilterSheetOpen] = useState(false);
  const [bulkFilterSheetOpen, setBulkFilterSheetOpen] = useState(false);
  const receiptContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openReceiptId) return;
    const onDoc = (e: MouseEvent) => {
      if (
        receiptContainerRef.current &&
        !receiptContainerRef.current.contains(e.target as Node)
      ) {
        setOpenReceiptId(null);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [openReceiptId]);

  const { data: resumen, isLoading } = useResumenFinancieroQuery(
    activeCampamento.id,
    true
  );
  const { data: pagos = [] } = usePagosQuery(activeCampamento.id, true);
  const { data: movimientos = [] } = useMovimientosQuery(
    activeCampamento.id,
    true
  );
  const { data: planes = [] } = usePlanesCuotasQuery(
    activeCampamento.id,
    tab === "cuotas" || tab === "cuentas" || tab === "resumen"
  );
  const { data: inscripciones = [] } = useInscripcionesQuery(activeCampamento.id);
  const inscById = useMemo(
    () => new Map(inscripciones.map((i) => [i.id, i])),
    [inscripciones]
  );

  const financeVM = useMemo(
    () => (resumen ? toFinanceSummaryVM(resumen, pagos, movimientos) : null),
    [movimientos, pagos, resumen]
  );

  // Reusable modal: Registrar Movimiento Financiero (Cobro / Ventas / Beca de Ofrenda)
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [regModalTab, setRegModalTab] = useState<MovimientoModalTab>("cobro");
  const [regModalInscId, setRegModalInscId] = useState<string | undefined>(
    undefined
  );

  const openRegistrarModal = (
    defaultTab: MovimientoModalTab,
    inscripcionId?: string
  ) => {
    setRegModalTab(defaultTab);
    setRegModalInscId(inscripcionId);
    setRegModalOpen(true);
  };

  // Modal simple para Caja del Campamento: Ingreso al Pozo o Egreso
  const [cajaModalOpen, setCajaModalOpen] = useState(false);
  const [cajaTipo, setCajaTipo] = useState<"OFRENDA" | "EGRESO">("EGRESO");
  const [cajaMonto, setCajaMonto] = useState("");
  const [cajaFecha, setCajaFecha] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [cajaMedio, setCajaMedio] = useState("EFECTIVO");
  const [cajaCategoria, setCajaCategoria] = useState<string>("Alimentación");
  const [cajaDesc, setCajaDesc] = useState("");
  const [savingCaja, setSavingCaja] = useState(false);

  const openCajaModal = (tipo: "OFRENDA" | "EGRESO") => {
    setCajaTipo(tipo);
    setCajaMonto("");
    setCajaFecha(new Date().toISOString().slice(0, 10));
    setCajaMedio("EFECTIVO");
    setCajaCategoria(tipo === "EGRESO" ? "Alimentación" : "POZO_OFRENDAS");
    setCajaDesc(tipo === "OFRENDA" ? "Ofrenda Iglesia Central" : "");
    setCajaModalOpen(true);
  };

  // Modal: Tarifa diferenciada rápida desde Cuentas
  const [tariffAccount, setTariffAccount] =
    useState<EstadoCuentaInscripcionDto | null>(null);

  // Plan de cuotas form
  const [tplNombre, setTplNombre] = useState("");
  const [tplDesc, setTplDesc] = useState("");
  const [genMode, setGenMode] = useState<"fixed" | "percent">("fixed");
  const [genCount, setGenCount] = useState("3");
  const [genFixedAmount, setGenFixedAmount] = useState("");
  const [genBaseTotal, setGenBaseTotal] = useState(
    String(activeCampamento.costoBase)
  );
  const [genPercent, setGenPercent] = useState("0");
  const [genFirstDate, setGenFirstDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [tplCuotas, setTplCuotas] = useState<
    Array<{
      numero: number;
      descripcion: string;
      monto: string;
      vencimiento: string;
    }>
  >([
    {
      numero: 1,
      descripcion: "Cuota 1",
      monto: "",
      vencimiento: new Date().toISOString().slice(0, 10)
    }
  ]);
  const [savingPlan, setSavingPlan] = useState(false);

  // Bulk assignment filters (60–400 personas)
  const [bulkSearch, setBulkSearch] = useState("");
  const debouncedBulkSearch = useDebounce(bulkSearch, 200);
  const [bulkOnlyWithoutPlan, setBulkOnlyWithoutPlan] = useState(true);
  const [bulkRolFilter, setBulkRolFilter] = useState("ALL");
  const [bulkPaymentFilter, setBulkPaymentFilter] = useState<
    "ALL" | "CON_DEUDA" | "PARCIALMENTE_PAGO" | "SIN_SALDO_A_FAVOR"
  >("ALL");
  const [selectedInscIds, setSelectedInscIds] = useState<string[]>([]);
  const [assignPlanId, setAssignPlanId] = useState("");
  const [assigning, setAssigning] = useState(false);

  // React to quick action from FAB / BottomTabBar
  useEffect(() => {
    if (!financeQuickAction || !canOperate) return;
    if (financeQuickAction === "pago") {
      openRegistrarModal("cobro");
    } else if (financeQuickAction === "egreso") {
      openCajaModal("EGRESO");
    } else if (financeQuickAction === "ofrenda") {
      openCajaModal("OFRENDA");
    }
    setFinanceQuickAction(null);
  }, [canOperate, financeQuickAction, setFinanceQuickAction]);

  const invalidateFinanzas = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["finanzas-resumen", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["pagos", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["movimientos", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["planes-cuotas", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      }),
      queryClient.invalidateQueries({
        queryKey: ["reporte-financiero", activeCampamento.id]
      })
    ]);
  };

  const cuentaByInscId = useMemo(() => {
    const map = new Map<string, EstadoCuentaInscripcionDto>();
    resumen?.estadosCuenta.forEach((c) => map.set(c.inscripcionId, c));
    return map;
  }, [resumen]);

  const planNameById = useMemo(() => {
    const map = new Map<string, string>();
    planes.forEach((pl) => map.set(pl.id, pl.nombre));
    return map;
  }, [planes]);

  const cuentasFiltradas = useMemo(() => {
    const list = resumen?.estadosCuenta ?? [];
    const q = normalizeSearchText(debouncedSearch);
    return list.filter((c) => {
      if (estadoFiltro !== "ALL" && c.estadoPago !== estadoFiltro) return false;
      if (rolFiltro !== "ALL" && c.rol !== rolFiltro) return false;
      if (deudaFiltro === "CON_DEUDA" && toNumber(c.saldoPendiente) <= 0) {
        return false;
      }
      if (deudaFiltro === "SIN_DEUDA" && toNumber(c.saldoPendiente) > 0) {
        return false;
      }
      if (!q) return true;
      const hay = normalizeSearchText(`${c.nombreCompleto} ${c.dni ?? ""}`);
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
  }, [debouncedSearch, deudaFiltro, estadoFiltro, resumen, rolFiltro]);

  useEffect(() => {
    setAccountsPage(1);
  }, [debouncedSearch, estadoFiltro, rolFiltro, deudaFiltro, accountsPageSize]);

  const accountsTotalPages = Math.max(
    1,
    Math.ceil(cuentasFiltradas.length / accountsPageSize)
  );
  const safeAccountsPage = Math.min(accountsPage, accountsTotalPages);
  const accountsStart =
    cuentasFiltradas.length === 0 ? 0 : (safeAccountsPage - 1) * accountsPageSize;
  const paginatedCuentas = cuentasFiltradas.slice(
    accountsStart,
    accountsStart + accountsPageSize
  );

  // Unified ledger entries with clean Spanish labels
  type UnifiedEntry = {
    id: string;
    key: string;
    kind: "PAGO" | "MOV";
    subType: "PAGO" | "VENTA" | "OFRENDA_POZO" | "BECA_OFRENDA" | "EGRESO";
    label: string;
    descripcion: string;
    categoria: string;
    medioPago: string;
    monto: number;
    fecha: string;
    inscripcionId: string | null;
    comprobante: string | null;
    cuotaNumero: number | null;
  };

  const allEntries = useMemo<UnifiedEntry[]>(() => {
    const items: UnifiedEntry[] = [];

    for (const p of pagos) {
      const nombre =
        cuentaByInscId.get(p.inscripcionId)?.nombreCompleto ?? "Participante";
      items.push({
        id: p.id,
        key: `PAGO-${p.id}`,
        kind: "PAGO",
        subType: "PAGO",
        label: "Pago directo",
        descripcion: `${nombre}${p.concepto ? ` — ${p.concepto}` : ""}`,
        categoria: p.cuotaNumero ? `Cuota ${p.cuotaNumero}` : "Pago directo",
        medioPago: p.medioPago ?? "EFECTIVO",
        monto: p.monto,
        fecha: p.fecha,
        inscripcionId: p.inscripcionId,
        comprobante: p.comprobante ?? null,
        cuotaNumero: p.cuotaNumero ?? null
      });
    }

    for (const m of movimientos) {
      const isBeca = m.tipo === "AJUSTE" && m.categoria === "SUBSIDIO_OFRENDA";
      const isPozo = m.tipo === "OFRENDA";
      const isVenta = m.tipo === "VENTA";
      const inscNombre = m.inscripcionId
        ? cuentaByInscId.get(m.inscripcionId)?.nombreCompleto ?? null
        : null;

      items.push({
        id: m.id,
        key: `MOV-${m.id}`,
        kind: "MOV",
        subType: isBeca
          ? "BECA_OFRENDA"
          : isPozo
            ? "OFRENDA_POZO"
            : isVenta
              ? "VENTA"
              : "EGRESO",
        label: isBeca
          ? "Beca de Ofrenda"
          : isPozo
            ? "Ingreso al Pozo"
            : isVenta
              ? "Venta"
              : "Egreso",
        descripcion: inscNombre
          ? `${inscNombre} — ${m.descripcion}`
          : m.descripcion,
        categoria: isBeca
          ? "Beca desde Pozo"
          : isPozo
            ? "Pozo de Ofrendas"
            : isVenta
              ? "Autogestión"
              : m.categoria?.trim() || "Otros",
        medioPago: m.medioPago ?? "EFECTIVO",
        monto: m.monto,
        fecha: m.fecha,
        inscripcionId: m.inscripcionId ?? null,
        comprobante: null,
        cuotaNumero: null
      });
    }

    return items.sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [cuentaByInscId, movimientos, pagos]);

  const subTabCounts = useMemo(() => {
    let pagosC = 0;
    let pagosS = 0;
    let ventasC = 0;
    let ventasS = 0;
    let pozoC = 0;
    let pozoInS = 0;
    let becaOutS = 0;
    let egresosC = 0;
    let egresosS = 0;
    for (const e of allEntries) {
      const c = parseCents(e.monto);
      if (e.subType === "PAGO") {
        pagosC += 1;
        pagosS += c;
      } else if (e.subType === "VENTA") {
        ventasC += 1;
        ventasS += c;
      } else if (e.subType === "OFRENDA_POZO") {
        pozoC += 1;
        pozoInS += c;
      } else if (e.subType === "BECA_OFRENDA") {
        pozoC += 1;
        becaOutS += c;
      } else if (e.subType === "EGRESO") {
        egresosC += 1;
        egresosS += c;
      }
    }
    return {
      todos: { count: allEntries.length },
      pagos: { count: pagosC, total: centsToStr(pagosS) },
      ventas: { count: ventasC, total: centsToStr(ventasS) },
      pozo: {
        count: pozoC,
        ingresos: centsToStr(pozoInS),
        becas: centsToStr(becaOutS)
      },
      egresos: { count: egresosC, total: centsToStr(egresosS) }
    };
  }, [allEntries]);

  const egresosPorCategoria = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of allEntries) {
      if (e.subType !== "EGRESO") continue;
      map.set(e.categoria, (map.get(e.categoria) ?? 0) + parseCents(e.monto));
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([categoria, cents]) => ({ categoria, total: centsToStr(cents) }));
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = normalizeSearchText(movSearch);
    return allEntries.filter((e) => {
      if (movSubTab === "pagos" && e.subType !== "PAGO") return false;
      if (movSubTab === "ventas" && e.subType !== "VENTA") return false;
      if (
        movSubTab === "pozo" &&
        e.subType !== "OFRENDA_POZO" &&
        e.subType !== "BECA_OFRENDA"
      ) {
        return false;
      }
      if (movSubTab === "egresos") {
        if (e.subType !== "EGRESO") return false;
        if (egresoCatFiltro !== "ALL" && e.categoria !== egresoCatFiltro) {
          return false;
        }
      }
      if (movMedioFiltro !== "ALL") {
        const med = e.medioPago.toUpperCase();
        if (movMedioFiltro === "EFECTIVO" && med.includes("TRANSF")) {
          return false;
        }
        if (movMedioFiltro === "TRANSFERENCIA" && !med.includes("TRANSF")) {
          return false;
        }
      }
      if (movFechaDesde && e.fecha < movFechaDesde) return false;
      if (movFechaHasta && e.fecha > movFechaHasta) return false;
      if (!q) return true;
      return normalizeSearchText(
        `${e.descripcion} ${e.categoria} ${e.label} ${e.medioPago}`
      ).includes(q);
    });
  }, [
    allEntries,
    egresoCatFiltro,
    movFechaDesde,
    movFechaHasta,
    movMedioFiltro,
    movSearch,
    movSubTab
  ]);

  useEffect(() => {
    setMovPage(1);
  }, [
    movSearch,
    movSubTab,
    movMedioFiltro,
    movFechaDesde,
    movFechaHasta,
    egresoCatFiltro,
    movPageSize
  ]);

  const movTotalPages = Math.max(
    1,
    Math.ceil(filteredEntries.length / movPageSize)
  );
  const safeMovPage = Math.min(movPage, movTotalPages);
  const movStart =
    filteredEntries.length === 0 ? 0 : (safeMovPage - 1) * movPageSize;
  const paginatedEntries = filteredEntries.slice(
    movStart,
    movStart + movPageSize
  );

  // Bulk assignment filtered accounts
  const bulkFilteredAccounts = useMemo(
    () =>
      filterBulkPlanAccounts(resumen?.estadosCuenta ?? [], {
        search: debouncedBulkSearch,
        onlyWithoutPlan: bulkOnlyWithoutPlan,
        rol: bulkRolFilter,
        paymentFilter: bulkPaymentFilter
      }),
    [
      bulkOnlyWithoutPlan,
      bulkPaymentFilter,
      bulkRolFilter,
      debouncedBulkSearch,
      resumen?.estadosCuenta
    ]
  );

  const selectedPlanName = assignPlanId
    ? planNameById.get(assignPlanId) ?? "Plan seleccionado"
    : null;

  const handleAnularPago = async (pagoId: string) => {
    const motivo = window.prompt(
      "Ingresá el motivo de la anulación (mínimo 3 caracteres):"
    );
    if (!motivo || motivo.trim().length < 3) return;
    try {
      await campamentosAdapter.anularPago(activeCampamento.id, pagoId, {
        motivo: motivo.trim()
      });
      await invalidateFinanzas();
      showSnackbar({ message: "Pago anulado y auditado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo anular el pago.",
        tone: "error"
      });
    }
  };

  const handleEliminarMov = async (movId: string) => {
    if (!window.confirm("¿Eliminar este movimiento de caja?")) return;
    try {
      await campamentosAdapter.eliminarMovimiento(activeCampamento.id, movId);
      await invalidateFinanzas();
      showSnackbar({ message: "Movimiento eliminado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const handleGuardarCaja = async (e: FormEvent) => {
    e.preventDefault();
    const montoNum = Number(normalizeMoneyString(cajaMonto));
    if (!Number.isFinite(montoNum) || montoNum <= 0 || !cajaDesc.trim()) return;
    setSavingCaja(true);
    try {
      await campamentosAdapter.registrarMovimiento(activeCampamento.id, {
        tipo: cajaTipo,
        categoria:
          cajaTipo === "EGRESO"
            ? cajaCategoria.trim() || "Otros"
            : "POZO_OFRENDAS",
        descripcion: cajaDesc.trim(),
        monto: montoNum,
        fecha: cajaFecha,
        medioPago: cajaMedio,
        esSubsidioOfrenda: false
      });
      await invalidateFinanzas();
      setCajaModalOpen(false);
      showSnackbar({
        message:
          cajaTipo === "OFRENDA"
            ? "Ingreso al Pozo de Ofrendas registrado."
            : "Egreso cargado en caja.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo registrar el movimiento.",
        tone: "error"
      });
    } finally {
      setSavingCaja(false);
    }
  };

  const handleGenerarCuotasRapido = () => {
    const count = Math.max(1, Math.min(24, Math.floor(Number(genCount) || 1)));
    let perInstallment = 0;
    if (genMode === "fixed") {
      perInstallment = Number(genFixedAmount) || 0;
    } else {
      const base = Number(genBaseTotal) || 0;
      const pct = Number(genPercent) || 0;
      const totalWithPct = base * (1 + pct / 100);
      perInstallment = Math.round((totalWithPct / count) * 100) / 100;
    }
    if (perInstallment <= 0) {
      showSnackbar({
        message: "Ingresá un monto válido para generar las cuotas.",
        tone: "warning"
      });
      return;
    }
    const start = genFirstDate ? new Date(`${genFirstDate}T00:00:00`) : new Date();
    const rows = Array.from({ length: count }, (_, idx) => {
      const d = new Date(start);
      d.setMonth(d.getMonth() + idx);
      return {
        numero: idx + 1,
        descripcion: `Cuota ${idx + 1}`,
        monto: String(perInstallment),
        vencimiento: d.toISOString().slice(0, 10)
      };
    });
    setTplCuotas(rows);
  };

  const handleCrearPlan = async (e: FormEvent) => {
    e.preventDefault();
    const validCuotas = tplCuotas.filter(
      (c) => c.descripcion.trim() && Number(c.monto) > 0 && c.vencimiento
    );
    if (!tplNombre.trim() || validCuotas.length === 0) {
      showSnackbar({
        message: "Ingresá nombre del plan y al menos una cuota válida.",
        tone: "warning"
      });
      return;
    }
    const montoTotal = validCuotas.reduce((acc, c) => acc + Number(c.monto), 0);
    setSavingPlan(true);
    try {
      await campamentosAdapter.crearPlanCuotas(activeCampamento.id, {
        nombre: tplNombre.trim(),
        descripcion: tplDesc.trim(),
        cantidadCuotas: validCuotas.length,
        montoTotal: Number(montoTotal.toFixed(2)),
        detalleCuotas: validCuotas.map((c, idx) => ({
          numero: idx + 1,
          descripcion: c.descripcion.trim(),
          monto: Number(Number(c.monto).toFixed(2)),
          vencimiento: c.vencimiento
        })),
        activo: true
      });
      await invalidateFinanzas();
      setTplNombre("");
      setTplDesc("");
      setTplCuotas([
        {
          numero: 1,
          descripcion: "Cuota 1",
          monto: "",
          vencimiento: new Date().toISOString().slice(0, 10)
        }
      ]);
      showSnackbar({ message: "Plan de cuotas creado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo crear el plan.",
        tone: "error"
      });
    } finally {
      setSavingPlan(false);
    }
  };

  const handleEliminarPlan = async (planId: string) => {
    if (!window.confirm("¿Eliminar este plan de cuotas?")) return;
    try {
      await campamentosAdapter.eliminarPlanCuotas(activeCampamento.id, planId);
      await invalidateFinanzas();
      showSnackbar({ message: "Plan eliminado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const handleAsignarPlanMasivo = async () => {
    if (selectedInscIds.length === 0) {
      showSnackbar({
        message: "Seleccioná al menos una persona.",
        tone: "warning"
      });
      return;
    }
    setAssigning(true);
    try {
      const res = await campamentosAdapter.asignarPlanCuotas(activeCampamento.id, {
        inscripcionIds: selectedInscIds,
        planCuotasId: assignPlanId || null
      });
      await invalidateFinanzas();
      setSelectedInscIds([]);
      showSnackbar({
        message: selectedPlanName
          ? `Se aplicó "${selectedPlanName}" a ${res.actualizadas} participantes.`
          : `Se quitó el plan de cuotas a ${res.actualizadas} participantes.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo asignar el plan.",
        tone: "error"
      });
    } finally {
      setAssigning(false);
    }
  };

  const toggleSelectInsc = (id: string) => {
    setSelectedInscIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const selectAllBulkFiltered = () => {
    const next = new Set(selectedInscIds);
    for (const c of bulkFilteredAccounts) next.add(c.inscripcionId);
    setSelectedInscIds(Array.from(next));
  };

  const deselectAllBulk = () => setSelectedInscIds([]);

  const buildReceiptFromEntry = (e: UnifiedEntry): PaymentReceiptData => {
    const acct = e.inscripcionId ? cuentaByInscId.get(e.inscripcionId) : null;
    return {
      pagoId: e.id,
      comprobante: e.comprobante,
      fecha: e.fecha,
      campamentoNombre: activeCampamento.nombre,
      participanteNombre: acct?.nombreCompleto ?? e.descripcion,
      participanteDni: acct?.dni ?? null,
      concepto: e.descripcion,
      cuotaNumero: e.cuotaNumero,
      medioPago: e.medioPago,
      montoAbonado: e.monto,
      saldoPendienteActualizado: acct?.saldoPendiente ?? "0.00"
    };
  };

  const handleCopyEntryWhatsApp = async (e: UnifiedEntry) => {
    setOpenReceiptId(null);
    try {
      await navigator.clipboard.writeText(
        formatReceiptWhatsAppText(buildReceiptFromEntry(e))
      );
      showSnackbar({
        message: "Comprobante copiado para WhatsApp.",
        tone: "success"
      });
    } catch {
      showSnackbar({
        message: "No se pudo copiar al portapapeles.",
        tone: "error"
      });
    }
  };

  return (
    <div>
      <SwipeableTabPager
        ariaLabel="Secciones de Finanzas"
        activeTabId={tab}
        onTabChange={setTab}
        headerSlot={
          <div className="space-y-2 pb-2 md:space-y-0 md:pb-0">
            <MobilePageHeader
              title="Finanzas"
              primaryAction={
                canOperate
                  ? {
                      label: "Imputar",
                      icon: Plus,
                      onClick: () => openRegistrarModal("cobro")
                    }
                  : undefined
              }
              overflowTitle="Acciones financieras"
              overflowActions={
                canOperate
                  ? [
                      {
                        id: "fin-ofrenda",
                        label: "Ingresar al Pozo de Ofrendas",
                        description: "Aporte al fondo común de becas",
                        icon: Gift,
                        tone: "pine",
                        onClick: () => openCajaModal("OFRENDA")
                      },
                      {
                        id: "fin-egreso",
                        label: "Cargar Egreso",
                        description: "Registrar gasto o salida de caja",
                        icon: ArrowUpRight,
                        tone: "terracotta",
                        onClick: () => openCajaModal("EGRESO")
                      }
                    ]
                  : []
              }
            />

            <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-[var(--text)]">
                  <Wallet
                    className="h-5 w-5 text-pine-600 dark:text-pine-400"
                    strokeWidth={1.75}
                  />
                  Finanzas y Cuentas Corrientes
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeCampamento.nombre} · Cálculos exactos al centavo
                </p>
              </div>

              {canOperate && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCajaModal("OFRENDA")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:border-pine-500/60 hover:bg-[var(--surface-subtle)]"
                  >
                    <Gift
                      className="h-4 w-4 text-pine-600 dark:text-pine-400"
                      strokeWidth={1.75}
                    />
                    Pozo de Ofrendas
                  </button>
                  <button
                    type="button"
                    onClick={() => openCajaModal("EGRESO")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-terracotta-100 bg-terracotta-50 px-3.5 text-xs font-bold text-terracotta-600 transition hover:bg-terracotta-100 dark:border-orange-900/60 dark:bg-orange-950/40 dark:text-orange-300"
                  >
                    <ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
                    Cargar Egreso
                  </button>
                  <button
                    type="button"
                    onClick={() => openRegistrarModal("cobro")}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-pine-600 px-4 text-xs font-bold text-white transition hover:bg-pine-700"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    Imputar Movimiento
                  </button>
                </div>
              )}
            </div>
          </div>
        }
        tabs={[
          {
            id: "resumen",
            label: "Resumen",
            icon: <Wallet className="h-3.5 w-3.5" strokeWidth={1.75} />,
            render: () =>
              isLoading || !financeVM ? (
                <PageListSkeleton rows={4} withStats />
              ) : (
                <div className="space-y-4">
                  {/* Mobile compact flat KPIs */}
                  <div className="space-y-3 md:hidden">
                    <CompactStatRow
                      hero={{
                        label: "Balance Neto en Caja",
                        value: formatARS(financeVM.balanceNetoCaja),
                        subtitle:
                          "Pagos + Ventas + Pozo Ofrendas − Egresos",
                        tone:
                          toNumber(financeVM.balanceNetoCaja) < 0
                            ? "danger"
                            : "pine",
                        badge: (
                          <span className="text-[12px] font-semibold tabular-nums text-pine-700 dark:text-pine-200">
                            {formatPercent(financeVM.ejecucionGlobalPct)}
                          </span>
                        ),
                        progressPct: Math.min(100, financeVM.ejecucionGlobalPct)
                      }}
                      items={[
                        {
                          id: "m-ingresos",
                          label: "Total Ingresos",
                          value: formatARS(financeVM.totalIngresos),
                          tone: "emerald"
                        },
                        {
                          id: "m-egresos",
                          label: "Total Egresos",
                          value: formatARS(financeVM.totalEgresos),
                          tone: "terracotta"
                        },
                        {
                          id: "m-efectivo",
                          label: "Cobros Efectivo",
                          value: formatARS(financeVM.cobrosEfectivo)
                        },
                        {
                          id: "m-transf",
                          label: "Transferencias",
                          value: formatARS(financeVM.cobrosTransferencias)
                        },
                        {
                          id: "m-ventas",
                          label: "Crédito Ventas",
                          value: formatARS(financeVM.creditoVentas),
                          tone: "pine"
                        },
                        {
                          id: "m-ofrendas",
                          label: "Becas (Asig. / Disp.)",
                          value: formatARS(financeVM.ofrendasAsignadas),
                          subtitle: `Disp: ${formatARS(financeVM.ofrendasDisponibles)}`
                        }
                      ]}
                    />

                    <CompactStatRow
                      items={[
                        {
                          id: "m-c-aldia",
                          label: "Al día",
                          value: financeVM.cuotasResumen.alDia,
                          tone: "emerald"
                        },
                        {
                          id: "m-c-parcial",
                          label: "Parciales",
                          value: financeVM.cuotasResumen.conPagosParciales,
                          tone: "terracotta"
                        },
                        {
                          id: "m-c-venc",
                          label: "Vencidas",
                          value: financeVM.cuotasResumen.conCuotasVencidas,
                          tone: "danger"
                        },
                        {
                          id: "m-c-sinplan",
                          label: "Sin plan",
                          value: financeVM.cuotasResumen.sinPlanAsignado
                        }
                      ]}
                    />
                  </div>

                  {/* Desktop KPI rows */}
                  <div className="hidden space-y-3 md:block">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Card className="border-emerald-200/80 dark:border-emerald-900/60">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Total Ingresos
                          </p>
                          <ArrowDownLeft
                            className="h-4 w-4 text-emerald-600"
                            strokeWidth={1.75}
                          />
                        </div>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatARS(financeVM.totalIngresos)}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                          Pagos ({formatARS(financeVM.pagosDirectos)}) + Ventas + Pozo
                          Ofrendas
                        </p>
                      </Card>

                      <Card className="border-terracotta-100 dark:border-orange-900/60">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Total Egresos
                          </p>
                          <ArrowUpRight
                            className="h-4 w-4 text-terracotta-500"
                            strokeWidth={1.75}
                          />
                        </div>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-terracotta-600 dark:text-orange-400">
                          {formatARS(financeVM.totalEgresos)}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                          Efectivo: {formatARS(financeVM.egresosEfectivo)} · Transf.:{" "}
                          {formatARS(financeVM.egresosTransferencia)}
                        </p>
                      </Card>

                      <Card className="border-pine-200/90 dark:border-pine-800/80">
                        <div className="flex items-center justify-between">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                            Balance Neto en Caja
                          </p>
                          <Wallet
                            className="h-4 w-4 text-pine-600 dark:text-pine-400"
                            strokeWidth={1.75}
                          />
                        </div>
                        <p
                          data-testid="saldo-caja-value"
                          className={cn(
                            "mt-1 text-xl font-extrabold tabular-nums",
                            toNumber(financeVM.balanceNetoCaja) < 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-pine-700 dark:text-pine-300"
                          )}
                        >
                          {formatARS(financeVM.balanceNetoCaja)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          Pagos + Ventas + Pozo Ofrendas − Egresos
                        </p>
                      </Card>
                    </div>

                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                      <Card>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Cobros Efectivo
                        </p>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text)]">
                          {formatARS(financeVM.cobrosEfectivo)}
                        </p>
                      </Card>
                      <Card>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Transferencias
                        </p>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text)]">
                          {formatARS(financeVM.cobrosTransferencias)}
                        </p>
                      </Card>
                      <Card>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Crédito Ventas
                        </p>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-pine-700 dark:text-pine-300">
                          {formatARS(financeVM.creditoVentas)}
                        </p>
                      </Card>
                      <Card>
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Becas de Ofrenda (Asig. / Disp.)
                        </p>
                        <p className="mt-1 text-sm font-extrabold tabular-nums text-[var(--text)]">
                          {formatARS(financeVM.ofrendasAsignadas)}{" "}
                          <span className="text-xs font-semibold text-[var(--text-muted)]">
                            / {formatARS(financeVM.ofrendasDisponibles)}
                          </span>
                        </p>
                      </Card>
                      <Card className="col-span-2 lg:col-span-1">
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Ejecución Global
                        </p>
                        <p className="mt-1 text-base font-extrabold tabular-nums text-pine-700 dark:text-pine-300">
                          {formatPercent(financeVM.ejecucionGlobalPct)}
                        </p>
                      </Card>
                    </div>
                  </div>

                  <Card className="hidden p-4 md:block">
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      <Calendar
                        className="h-4 w-4 text-pine-600 dark:text-pine-400"
                        strokeWidth={1.75}
                      />
                      Estado de Cuotas del Campamento
                    </h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Al día
                        </p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-800 dark:text-emerald-200">
                          {financeVM.cuotasResumen.alDia}
                        </p>
                      </div>
                      <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                        <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                          Con pagos parciales
                        </p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-amber-800 dark:text-amber-200">
                          {financeVM.cuotasResumen.conPagosParciales}
                        </p>
                      </div>
                      <div className="rounded-xl border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/60 dark:bg-red-950/20">
                        <p className="text-[11px] font-semibold text-red-700 dark:text-red-300">
                          Con cuotas vencidas
                        </p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-red-800 dark:text-red-200">
                          {financeVM.cuotasResumen.conCuotasVencidas}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/60 p-3">
                        <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Sin plan asignado
                        </p>
                        <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text)]">
                          {financeVM.cuotasResumen.sinPlanAsignado}
                        </p>
                      </div>
                    </div>
                  </Card>
                </div>
              )
          },
          {
            id: "cuentas",
            label: "Cuentas",
            count: resumen?.estadosCuenta.length ?? 0,
            render: () => (
              <div className="space-y-3">
                <Card className="p-3.5 md:p-4">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar nombre o DNI..."
                        className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] pl-9 pr-3 text-[16px] text-[var(--text)] outline-none focus:border-pine-500 focus:bg-[var(--surface)] md:h-10 md:min-h-0 md:text-xs"
                      />
                    </div>
                    <select
                      value={estadoFiltro}
                      onChange={(e) => setEstadoFiltro(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] md:h-10 md:min-h-0 md:text-xs"
                    >
                      <option value="ALL">Pago: Todos</option>
                      <option value="COMPLETAMENTE_PAGO">
                        Completamente Pago
                      </option>
                      <option value="PARCIALMENTE_PAGO">
                        Parcialmente Pago
                      </option>
                      <option value="SIN_SALDO_A_FAVOR">
                        Sin Saldo a Favor
                      </option>
                    </select>
                    <select
                      value={rolFiltro}
                      onChange={(e) => setRolFiltro(e.target.value)}
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] md:h-10 md:min-h-0 md:text-xs"
                    >
                      <option value="ALL">Rol: Todos</option>
                      <option value="ACAMPANTE">Acampante</option>
                      <option value="PROFE">Profe</option>
                      <option value="COCINA">Cocina</option>
                      <option value="ORGANIZADOR">Organizador</option>
                      <option value="INVITADO">Invitado</option>
                    </select>
                    <select
                      value={deudaFiltro}
                      onChange={(e) =>
                        setDeudaFiltro(
                          e.target.value as "ALL" | "CON_DEUDA" | "SIN_DEUDA"
                        )
                      }
                      className="min-h-[44px] rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[16px] md:h-10 md:min-h-0 md:text-xs"
                    >
                      <option value="ALL">Deuda: Todas</option>
                      <option value="CON_DEUDA">Con saldo pendiente</option>
                      <option value="SIN_DEUDA">Sin deuda</option>
                    </select>
                  </div>
                </Card>

                <ResponsiveDataList
                  items={paginatedCuentas}
                  keyExtractor={(c) => c.inscripcionId}
                  emptyState={
                    <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
                      No hay cuentas que coincidan con el filtro.
                    </Card>
                  }
                  renderMobileRow={(c) => ({
                    title: c.nombreCompleto,
                    badge: ROL_PARTICIPANTE_LABELS[c.rol],
                    subtitle: `Tarifa ${formatARS(c.tarifaAplicable)} · Abonado ${formatARS(c.totalCreditos)}`,
                    right: (
                      <div className="flex flex-col items-end gap-1.5">
                        <PaymentStatusDot
                          status={c.estadoPago}
                          debtAmount={c.saldoPendiente}
                        />
                        {canOperate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRegistrarModal("cobro", c.inscripcionId);
                            }}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-pine-600 px-2.5 text-[11px] font-semibold text-white"
                          >
                            <Plus className="h-3 w-3" />
                            Imputar
                          </button>
                        )}
                      </div>
                    ),
                    onClick: () => openCamperProfile(c.inscripcionId, "cuenta")
                  })}
                  renderDesktop={() => (
                    <Card className="overflow-hidden p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/70 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                            <tr>
                              <th className="px-4 py-3 font-semibold">
                                Participante
                              </th>
                              <th className="px-3 py-3 font-semibold">Tarifa</th>
                              <th className="px-3 py-3 font-semibold">Pagado</th>
                              <th className="px-3 py-3 font-semibold">
                                Ventas / Beca
                              </th>
                              <th className="px-3 py-3 font-semibold">
                                Saldo pend.
                              </th>
                              <th className="px-3 py-3 font-semibold">Estado</th>
                              {canOperate && (
                                <th className="px-4 py-3 text-right font-semibold">
                                  Acciones
                                </th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {paginatedCuentas.map((c) => (
                              <tr
                                key={c.inscripcionId}
                                onClick={() =>
                                  openCamperProfile(c.inscripcionId, "cuenta")
                                }
                                className="cursor-pointer transition hover:bg-[var(--surface-subtle)]/60"
                              >
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-[var(--text)]">
                                    {c.nombreCompleto}
                                  </p>
                                  <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                    DNI {formatDNI(c.dni)} ·{" "}
                                    {ROL_PARTICIPANTE_LABELS[c.rol]}
                                  </p>
                                </td>
                                <td className="px-3 py-3 tabular-nums">
                                  <div className="flex flex-col">
                                    <span>{formatARS(c.tarifaAplicable)}</span>
                                    {(c.origenTarifa === "CATALOGO" ||
                                      c.origenTarifa === "MANUAL") && (
                                      <span
                                        title={
                                          c.origenTarifa === "MANUAL"
                                            ? c.motivoCostoPersonalizado || "Tarifa manual"
                                            : c.tarifaDiferenciadaNombre || "Tarifa de catálogo"
                                        }
                                        className="mt-0.5 inline-flex w-fit max-w-[140px] truncate rounded bg-[var(--primary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--primary)]"
                                      >
                                        {c.origenTarifa === "MANUAL"
                                          ? "Manual"
                                          : c.tarifaDiferenciadaNombre || "Catálogo"}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-3 py-3 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {formatARS(c.pagosDirectos)}
                                </td>
                                <td className="px-3 py-3 tabular-nums text-[var(--text-muted)]">
                                  {formatARS(c.ventasAsignadas)} /{" "}
                                  {formatARS(c.subsidiosOfrendaAsignados)}
                                </td>
                                <td className="px-3 py-3 font-bold tabular-nums text-[var(--text)]">
                                  {formatARS(c.saldoPendiente)}
                                </td>
                                <td className="px-3 py-3">
                                  <PaymentStatusBadge status={c.estadoPago} />
                                </td>
                                {canOperate && (
                                  <td
                                    className="px-4 py-3 text-right"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setTariffAccount(c);
                                        }}
                                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] font-semibold text-[var(--text)] hover:border-pine-500/60"
                                        title="Definir tarifa diferenciada"
                                      >
                                        <Pencil className="h-3 w-3" />
                                        Tarifa
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openRegistrarModal(
                                            "cobro",
                                            c.inscripcionId
                                          )
                                        }
                                        className="inline-flex h-8 items-center gap-1 rounded-lg bg-pine-600 px-2.5 text-[11px] font-semibold text-white hover:bg-pine-700"
                                      >
                                        <Plus className="h-3 w-3" />
                                        Imputar
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-[var(--text-muted)]">
                    <span className="tabular-nums">
                      Mostrando{" "}
                      <strong>
                        {cuentasFiltradas.length === 0 ? 0 : accountsStart + 1}
                      </strong>
                      –
                      <strong>
                        {Math.min(
                          cuentasFiltradas.length,
                          accountsStart + accountsPageSize
                        )}
                      </strong>{" "}
                      de <strong>{cuentasFiltradas.length}</strong>
                    </span>
                    <select
                      value={accountsPageSize}
                      onChange={(e) =>
                        setAccountsPageSize(Number(e.target.value))
                      }
                      className="hidden h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs sm:inline-flex"
                    >
                      {[10, 25, 50].map((s) => (
                        <option key={s} value={s}>
                          {s} / pág
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeAccountsPage <= 1}
                      onClick={() => setAccountsPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {safeAccountsPage} / {accountsTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeAccountsPage >= accountsTotalPages}
                      onClick={() =>
                        setAccountsPage((p) =>
                          Math.min(accountsTotalPages, p + 1)
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
                    >
                      Siguiente
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )
          },
          {
            id: "cuotas",
            label: "Planes",
            count: planes.length,
            render: () => (
              <div className="space-y-4">
                <Card className="space-y-4 p-5">
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--text)]">
                      Plantillas de Planes de Cuotas
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      Creá planes estándar (Contado, 3 cuotas, 6 cuotas...) para
                      asignar luego a cada participante.
                    </p>
                  </div>

                  {planes.length > 0 && (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {planes.map((pl) => (
                        <div
                          key={pl.id}
                          className="rounded-2xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-[var(--text)]">
                                {pl.nombre}
                              </h4>
                              <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                {pl.cantidadCuotas} cuotas · Total{" "}
                                {formatARS(pl.montoTotal)}
                              </p>
                            </div>
                            {canOperate && (
                              <button
                                type="button"
                                onClick={() => void handleEliminarPlan(pl.id)}
                                className="text-[var(--text-muted)] hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                          {pl.detalleCuotas && pl.detalleCuotas.length > 0 && (
                            <ul className="mt-2.5 space-y-1 text-xs">
                              {pl.detalleCuotas.map((c) => (
                                <li
                                  key={c.numero}
                                  className="flex justify-between text-[var(--text)]"
                                >
                                  <span>
                                    {c.descripcion} (vence{" "}
                                    {formatDateAR(c.vencimiento)})
                                  </span>
                                  <span className="font-bold tabular-nums">
                                    {formatARS(c.monto)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {canOperate && (
                    <form
                      onSubmit={handleCrearPlan}
                      className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]"
                    >
                      <div className="space-y-2.5 p-4">
                        <h4 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                          Nueva Plantilla
                        </h4>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            value={tplNombre}
                            onChange={(e) => setTplNombre(e.target.value)}
                            placeholder="Nombre (ej. Plan 3 Cuotas)"
                            className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[16px] md:h-10 md:min-h-0 md:text-sm"
                          />
                          <input
                            type="text"
                            value={tplDesc}
                            onChange={(e) => setTplDesc(e.target.value)}
                            placeholder="Descripción opcional"
                            className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[16px] md:h-10 md:min-h-0 md:text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-3 bg-[var(--surface-subtle)]/50 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                            Generador rápido de cuotas
                          </span>
                          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-semibold">
                            <button
                              type="button"
                              onClick={() => setGenMode("fixed")}
                              className={cn(
                                "rounded-md px-2.5 py-1",
                                genMode === "fixed"
                                  ? "bg-pine-600 text-white"
                                  : "text-[var(--text-muted)]"
                              )}
                            >
                              Monto fijo
                            </button>
                            <button
                              type="button"
                              onClick={() => setGenMode("percent")}
                              className={cn(
                                "rounded-md px-2.5 py-1",
                                genMode === "percent"
                                  ? "bg-pine-600 text-white"
                                  : "text-[var(--text-muted)]"
                              )}
                            >
                              Total + %
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                          <input
                            type="number"
                            min={1}
                            max={24}
                            value={genCount}
                            onChange={(e) => setGenCount(e.target.value)}
                            placeholder="Cant."
                            className="min-h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                          />
                          {genMode === "fixed" ? (
                            <input
                              type="number"
                              min={1}
                              step="0.01"
                              value={genFixedAmount}
                              onChange={(e) => setGenFixedAmount(e.target.value)}
                              placeholder="Monto por cuota"
                              className="col-span-1 min-h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums sm:col-span-2 md:h-9 md:min-h-0 md:text-xs"
                            />
                          ) : (
                            <>
                              <input
                                type="number"
                                min={1}
                                step="0.01"
                                value={genBaseTotal}
                                onChange={(e) => setGenBaseTotal(e.target.value)}
                                placeholder="Base ARS"
                                className="min-h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                              />
                              <input
                                type="number"
                                step="0.5"
                                value={genPercent}
                                onChange={(e) => setGenPercent(e.target.value)}
                                placeholder="%"
                                className="min-h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                              />
                            </>
                          )}
                          <input
                            type="date"
                            value={genFirstDate}
                            onChange={(e) => setGenFirstDate(e.target.value)}
                            className="min-h-[42px] rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleGenerarCuotasRapido}
                            className="col-span-2 min-h-[42px] rounded-lg bg-pine-600 px-3 text-xs font-semibold text-white hover:bg-pine-700 sm:col-span-1 md:h-9 md:min-h-0"
                          >
                            Generar cuotas
                          </button>
                        </div>
                      </div>

                      <div className="divide-y divide-[var(--border)]">
                        {tplCuotas.map((c, idx) => (
                          <div
                            key={idx}
                            className="grid grid-cols-1 gap-2 p-3 sm:grid-cols-[1fr_140px_150px_40px]"
                          >
                            <input
                              type="text"
                              required
                              value={c.descripcion}
                              onChange={(e) =>
                                setTplCuotas((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, descripcion: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="min-h-[42px] rounded-lg border border-[var(--border)] px-2.5 text-[16px] md:h-9 md:min-h-0 md:text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              step="0.01"
                              required
                              value={c.monto}
                              onChange={(e) =>
                                setTplCuotas((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, monto: e.target.value }
                                      : row
                                  )
                                )
                              }
                              placeholder="Monto ARS"
                              className="min-h-[42px] rounded-lg border border-[var(--border)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                            />
                            <input
                              type="date"
                              required
                              value={c.vencimiento}
                              onChange={(e) =>
                                setTplCuotas((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, vencimiento: e.target.value }
                                      : row
                                  )
                                )
                              }
                              className="min-h-[42px] rounded-lg border border-[var(--border)] px-2.5 text-[16px] tabular-nums md:h-9 md:min-h-0 md:text-xs"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setTplCuotas((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-red-600 md:h-9 md:w-9"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                        <button
                          type="button"
                          onClick={() =>
                            setTplCuotas((prev) => [
                              ...prev,
                              {
                                numero: prev.length + 1,
                                descripcion: `Cuota ${prev.length + 1}`,
                                monto: "",
                                vencimiento: new Date()
                                  .toISOString()
                                  .slice(0, 10)
                              }
                            ])
                          }
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[var(--border)] px-3 text-xs font-semibold"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Agregar cuota
                        </button>
                        <button
                          type="submit"
                          disabled={savingPlan}
                          className="inline-flex min-h-[44px] items-center rounded-xl bg-pine-600 px-5 text-xs font-bold text-white disabled:opacity-60"
                        >
                          {savingPlan ? "Guardando..." : "Guardar plantilla"}
                        </button>
                      </div>
                    </form>
                  )}
                </Card>

                {/* Asignación masiva filtrable (60–400 personas) */}
                {canOperate && resumen && resumen.estadosCuenta.length > 0 && (() => {
                  const activeBulkFilterCount = countActiveBulkPlanFilters({
                    search: bulkSearch,
                    rol: bulkRolFilter,
                    paymentFilter: bulkPaymentFilter,
                    onlyWithoutPlan: bulkOnlyWithoutPlan
                  });
                  const allFilteredSelected =
                    bulkFilteredAccounts.length > 0 &&
                    bulkFilteredAccounts.every((c) =>
                      selectedInscIds.includes(c.inscripcionId)
                    );
                  return (
                  <Card className={cn("space-y-3.5 p-4 sm:p-5", selectedInscIds.length > 0 && "max-md:pb-24")}>
                    {/* Desktop header */}
                    <div className="hidden flex-wrap items-start justify-between gap-3 md:flex">
                      <div>
                        <h3 className="text-sm font-extrabold text-[var(--text)]">
                          Asignación masiva de plan
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          Filtrá por rol, estado de pago o personas sin plan para
                          asignar en bloque.
                        </p>
                      </div>
                      <select
                        value={assignPlanId}
                        onChange={(e) => setAssignPlanId(e.target.value)}
                        className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                      >
                        <option value="">Quitar plan (Sin plan)</option>
                        {planes.map((pl) => (
                          <option key={pl.id} value={pl.id}>
                            {pl.nombre}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Mobile 2-line compact header */}
                    <div className="space-y-2 md:hidden">
                      <h3 className="text-[15px] font-bold text-[var(--text)]">
                        Asignación masiva de plan
                      </h3>
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Plan a asignar"
                          value={assignPlanId}
                          onChange={(e) => setAssignPlanId(e.target.value)}
                          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
                        >
                          <option value="">Quitar plan (Sin plan)</option>
                          {planes.map((pl) => (
                            <option key={pl.id} value={pl.id}>
                              {pl.nombre}
                            </option>
                          ))}
                        </select>
                        <FilterTriggerButton
                          activeCount={activeBulkFilterCount}
                          onClick={() => setBulkFilterSheetOpen(true)}
                        />
                      </div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={bulkSearch}
                          onChange={(e) => setBulkSearch(e.target.value)}
                          placeholder="Buscar nombre o DNI..."
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px]"
                        />
                      </div>
                    </div>

                    {/* Filtros combinables (Desktop) */}
                    <div className="hidden grid-cols-2 gap-2.5 md:grid lg:grid-cols-4">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={bulkSearch}
                          onChange={(e) => setBulkSearch(e.target.value)}
                          placeholder="Buscar nombre o DNI..."
                          className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-xs"
                        />
                      </div>

                      <select
                        value={bulkRolFilter}
                        onChange={(e) => setBulkRolFilter(e.target.value)}
                        className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                      >
                        <option value="ALL">Rol: Todos</option>
                        <option value="ACAMPANTE">Acampante</option>
                        <option value="PROFE">Profe</option>
                        <option value="COCINA">Cocina</option>
                        <option value="ORGANIZADOR">Organizador</option>
                        <option value="INVITADO">Invitado</option>
                      </select>

                      <select
                        value={bulkPaymentFilter}
                        onChange={(e) =>
                          setBulkPaymentFilter(
                            e.target.value as
                              | "ALL"
                              | "CON_DEUDA"
                              | "PARCIALMENTE_PAGO"
                              | "SIN_SALDO_A_FAVOR"
                          )
                        }
                        className="h-10 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs"
                      >
                        <option value="ALL">Estado pago: Todos</option>
                        <option value="CON_DEUDA">Con saldo pendiente</option>
                        <option value="PARCIALMENTE_PAGO">
                          Parcialmente pago
                        </option>
                        <option value="SIN_SALDO_A_FAVOR">
                          Sin saldo a favor
                        </option>
                      </select>

                      <label className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={bulkOnlyWithoutPlan}
                          onChange={(e) =>
                            setBulkOnlyWithoutPlan(e.target.checked)
                          }
                          className="h-4 w-4 accent-[var(--primary)]"
                        />
                        <span>Solo sin plan asignado</span>
                      </label>
                    </div>

                    {/* Acciones de selección (1 sola fila compacta) */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate tabular-nums text-[var(--text-muted)]">
                        <strong className="text-[var(--text)]">
                          {bulkFilteredAccounts.length}
                        </strong>{" "}
                        personas ·{" "}
                        <strong className="text-[var(--primary)]">
                          {selectedInscIds.length}
                        </strong>{" "}
                        selec.
                      </span>
                      <button
                        type="button"
                        onClick={
                          allFilteredSelected || selectedInscIds.length > 0
                            ? deselectAllBulk
                            : selectAllBulkFiltered
                        }
                        className="min-h-[38px] shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-semibold text-[var(--text)] md:hidden"
                      >
                        {allFilteredSelected || selectedInscIds.length > 0
                          ? "Limpiar"
                          : "Seleccionar todos"}
                      </button>
                      <div className="hidden flex-wrap items-center gap-2 md:flex">
                        <button
                          type="button"
                          onClick={selectAllBulkFiltered}
                          className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-semibold"
                        >
                          Seleccionar todos (filtrados)
                        </button>
                        <button
                          type="button"
                          onClick={deselectAllBulk}
                          className="min-h-[36px] rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 font-semibold text-[var(--text-muted)]"
                        >
                          Deseleccionar todos
                        </button>
                      </div>
                    </div>

                    {/* BottomSheet de filtros para asignación masiva (mobile) */}
                    <FilterBottomSheet
                      open={bulkFilterSheetOpen}
                      onClose={() => setBulkFilterSheetOpen(false)}
                      title="Filtrar participantes"
                      resultCount={bulkFilteredAccounts.length}
                      onClear={() => {
                        setBulkRolFilter("ALL");
                        setBulkPaymentFilter("ALL");
                        setBulkOnlyWithoutPlan(false);
                      }}
                    >
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[var(--text)]">
                            Rol
                          </label>
                          <select
                            value={bulkRolFilter}
                            onChange={(e) => setBulkRolFilter(e.target.value)}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
                          >
                            <option value="ALL">Todos</option>
                            <option value="ACAMPANTE">Acampante</option>
                            <option value="PROFE">Profe</option>
                            <option value="COCINA">Cocina</option>
                            <option value="ORGANIZADOR">Organizador</option>
                            <option value="INVITADO">Invitado</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[var(--text)]">
                            Estado de pago
                          </label>
                          <select
                            value={bulkPaymentFilter}
                            onChange={(e) =>
                              setBulkPaymentFilter(
                                e.target.value as
                                  | "ALL"
                                  | "CON_DEUDA"
                                  | "PARCIALMENTE_PAGO"
                                  | "SIN_SALDO_A_FAVOR"
                              )
                            }
                            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
                          >
                            <option value="ALL">Todos</option>
                            <option value="CON_DEUDA">Con saldo pendiente</option>
                            <option value="PARCIALMENTE_PAGO">
                              Parcialmente pago
                            </option>
                            <option value="SIN_SALDO_A_FAVOR">
                              Sin saldo a favor
                            </option>
                          </select>
                        </div>
                        <label className="flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[14px] font-semibold">
                          <input
                            type="checkbox"
                            checked={bulkOnlyWithoutPlan}
                            onChange={(e) =>
                              setBulkOnlyWithoutPlan(e.target.checked)
                            }
                            className="h-5 w-5 accent-[var(--primary)]"
                          />
                          <span>Solo sin plan asignado</span>
                        </label>
                      </div>
                    </FilterBottomSheet>

                    {/* Grilla de participantes */}
                    {bulkFilteredAccounts.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--text-muted)]">
                        No hay participantes que coincidan con estos filtros.
                      </p>
                    ) : (
                      <div className="grid max-h-[26rem] grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                        {bulkFilteredAccounts.map((c) => {
                          const checked = selectedInscIds.includes(
                            c.inscripcionId
                          );
                          const planLabel = c.planCuotasId
                            ? planNameById.get(c.planCuotasId) ?? "Con plan"
                            : "Sin plan";
                          return (
                            <label
                              key={c.inscripcionId}
                              className={cn(
                                "flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition",
                                checked
                                  ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                                  : "border-[var(--border)] bg-[var(--bg)]/40"
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  toggleSelectInsc(c.inscripcionId)
                                }
                                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="truncate font-semibold text-[var(--text)]">
                                  {c.nombreCompleto}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums text-[var(--text-muted)]">
                                  <span>{ROL_PARTICIPANTE_LABELS[c.rol]}</span>
                                  <span>·</span>
                                  <span>
                                    Saldo {formatARS(c.saldoPendiente)}
                                  </span>
                                </div>
                                <span
                                  className={cn(
                                    "inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                    c.planCuotasId
                                      ? "border-[var(--primary)]/30 bg-[var(--primary-soft)] text-[var(--primary)]"
                                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]"
                                  )}
                                >
                                  {planLabel}
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {/* Barra de confirmación sticky (mobile arriba de BottomTabBar, inline en desktop) */}
                    {selectedInscIds.length > 0 && (
                      <>
                        <div className="hidden flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary-soft)] p-3.5 text-xs md:flex">
                          <p className="font-semibold text-[var(--text)]">
                            {selectedPlanName
                              ? `Se aplicará "${selectedPlanName}" a ${selectedInscIds.length} participante${selectedInscIds.length === 1 ? "" : "s"} seleccionado${selectedInscIds.length === 1 ? "" : "s"}.`
                              : `Se quitará el plan de cuotas a ${selectedInscIds.length} participante${selectedInscIds.length === 1 ? "" : "s"} seleccionado${selectedInscIds.length === 1 ? "" : "s"}.`}
                          </p>
                          <button
                            type="button"
                            disabled={assigning}
                            onClick={() => void handleAsignarPlanMasivo()}
                            className="min-h-[42px] rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white disabled:opacity-50"
                          >
                            {assigning ? "Aplicando..." : "Confirmar asignación"}
                          </button>
                        </div>

                        <div className="fixed bottom-[calc(64px+env(safe-area-inset-bottom)+8px)] left-3 right-3 z-40 rounded-2xl border border-[var(--primary)]/40 bg-[var(--surface)] p-2.5 shadow-lg md:hidden">
                          <button
                            type="button"
                            disabled={assigning}
                            onClick={() => void handleAsignarPlanMasivo()}
                            className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-[13.5px] font-bold text-white disabled:opacity-50"
                          >
                            {assigning
                              ? "Aplicando..."
                              : `Aplicar ${selectedPlanName ? `"${selectedPlanName}"` : "Quitar plan"} a ${selectedInscIds.length} seleccionado${selectedInscIds.length === 1 ? "" : "s"}`}
                          </button>
                        </div>
                      </>
                    )}
                  </Card>
                  );
                })()}
              </div>
            )
          },
          {
            id: "movimientos",
            label: "Movimientos y Caja",
            count: allEntries.length,
            render: () => (
              <div className="space-y-3" ref={receiptContainerRef}>
                {/* 5 sub-tabs con contador y total */}
                <div
                  data-horizontal-scroll="true"
                  className="no-scrollbar flex touch-pan-x gap-1.5 overflow-x-auto pb-1"
                >
                  {(
                    [
                      {
                        id: "todos",
                        label: "Todos",
                        meta: `${subTabCounts.todos.count}`
                      },
                      {
                        id: "pagos",
                        label: "Ingresos (Pagos)",
                        meta: `${subTabCounts.pagos.count} · ${formatARS(subTabCounts.pagos.total)}`
                      },
                      {
                        id: "ventas",
                        label: "Ventas",
                        meta: `${subTabCounts.ventas.count} · ${formatARS(subTabCounts.ventas.total)}`
                      },
                      {
                        id: "pozo",
                        label: "Pozo de Ofrendas y Becas",
                        meta: `${subTabCounts.pozo.count} · Disp. ${formatARS(financeVM?.ofrendasDisponibles ?? "0")}`
                      },
                      {
                        id: "egresos",
                        label: "Egresos (Gastos)",
                        meta: `${subTabCounts.egresos.count} · ${formatARS(subTabCounts.egresos.total)}`
                      }
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setMovSubTab(st.id)}
                      className={cn(
                        "flex min-h-[44px] shrink-0 flex-col items-start justify-center rounded-xl border px-3.5 py-1.5 text-left transition",
                        movSubTab === st.id
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--primary)]/40"
                      )}
                    >
                      <span className="text-[12px] font-bold">{st.label}</span>
                      <span className="text-[10px] font-semibold tabular-nums opacity-80">
                        {st.meta}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Banner didáctico en Pozo de Ofrendas y Becas */}
                {movSubTab === "pozo" && (
                  <Card className="space-y-4 border-[var(--primary)]/30 bg-[var(--primary-soft)]/50 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)]">
                          Saldo Disponible en el Pozo
                        </p>
                        <p className="mt-0.5 text-[28px] font-extrabold tabular-nums text-[var(--text)]">
                          {formatARS(financeVM?.ofrendasDisponibles ?? "0.00")}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-[var(--text-muted)]">
                          Ingresado al pozo:{" "}
                          <strong>
                            {formatARS(subTabCounts.pozo.ingresos)}
                          </strong>{" "}
                          · Becas de Ofrenda asignadas:{" "}
                          <strong>{formatARS(subTabCounts.pozo.becas)}</strong>
                        </p>
                      </div>

                      {canOperate && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openCajaModal("OFRENDA")}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--primary)] bg-[var(--surface)] px-4 text-xs font-bold text-[var(--primary)]"
                          >
                            <Plus className="h-4 w-4" />
                            <span>Ingresar Ofrenda al Pozo</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openRegistrarModal("beca")}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white"
                          >
                            <Gift className="h-4 w-4" />
                            <span>Asignar Beca a Participante</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </Card>
                )}

                {/* Resumen por categoría en Egresos */}
                {movSubTab === "egresos" && (
                  <Card className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setEgresoCatFiltro("ALL")}
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-xs font-semibold",
                            egresoCatFiltro === "ALL"
                              ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                              : "border-[var(--border)] bg-[var(--bg)]"
                          )}
                        >
                          Todas ({subTabCounts.egresos.count})
                        </button>
                        {egresosPorCategoria.map((item) => (
                          <button
                            key={item.categoria}
                            type="button"
                            onClick={() => setEgresoCatFiltro(item.categoria)}
                            className={cn(
                              "rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums",
                              egresoCatFiltro === item.categoria
                                ? "border-terracotta-500 bg-terracotta-500 text-white"
                                : "border-[var(--border)] bg-[var(--bg)]"
                            )}
                          >
                            {item.categoria}: {formatARS(item.total)}
                          </button>
                        ))}
                      </div>

                      {canOperate && (
                        <button
                          type="button"
                          onClick={() => openCajaModal("EGRESO")}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-terracotta-500 px-4 text-xs font-bold text-white"
                        >
                          <Plus className="h-4 w-4" />
                          <span>Cargar Egreso</span>
                        </button>
                      )}
                    </div>
                  </Card>
                )}

                {/* Barra de búsqueda y filtros */}
                <Card className="p-3.5 md:p-4">
                  {(() => {
                    const movFilterCount =
                      (movMedioFiltro !== "ALL" ? 1 : 0) +
                      (movSubTab === "todos" && movFechaDesde ? 1 : 0) +
                      (movSubTab === "todos" && movFechaHasta ? 1 : 0);
                    return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {/* Mobile compact search + FilterBottomSheet */}
                    <div className="flex w-full items-center gap-2 md:hidden">
                      <div className="relative min-w-0 flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={movSearch}
                          onChange={(e) => setMovSearch(e.target.value)}
                          placeholder="Buscar descripción o persona..."
                          className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] pl-9 pr-3 text-[16px] outline-none focus:border-pine-500 focus:bg-[var(--surface)]"
                        />
                      </div>
                      <FilterTriggerButton
                        activeCount={movFilterCount}
                        onClick={() => setMovFilterSheetOpen(true)}
                      />
                    </div>

                    <FilterBottomSheet
                      open={movFilterSheetOpen}
                      onClose={() => setMovFilterSheetOpen(false)}
                      title="Filtrar movimientos"
                      resultCount={filteredEntries.length}
                      onClear={() => {
                        setMovMedioFiltro("ALL");
                        setMovFechaDesde("");
                        setMovFechaHasta("");
                      }}
                    >
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[12.5px] font-semibold text-[var(--text)]">
                            Medio de pago
                          </label>
                          <select
                            value={movMedioFiltro}
                            onChange={(e) => setMovMedioFiltro(e.target.value)}
                            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
                          >
                            <option value="ALL">Todos</option>
                            <option value="EFECTIVO">Efectivo</option>
                            <option value="TRANSFERENCIA">Transferencia</option>
                          </select>
                        </div>

                        {movSubTab === "todos" && (
                          <div className="grid grid-cols-2 gap-2.5">
                            <div className="min-w-0 space-y-1">
                              <label className="block text-[12.5px] font-semibold text-[var(--text)]">
                                Desde
                              </label>
                              <input
                                type="date"
                                value={movFechaDesde}
                                onChange={(e) => setMovFechaDesde(e.target.value)}
                                className="box-border block min-h-[44px] w-full min-w-0 max-w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] tabular-nums"
                              />
                            </div>
                            <div className="min-w-0 space-y-1">
                              <label className="block text-[12.5px] font-semibold text-[var(--text)]">
                                Hasta
                              </label>
                              <input
                                type="date"
                                value={movFechaHasta}
                                onChange={(e) => setMovFechaHasta(e.target.value)}
                                className="box-border block min-h-[44px] w-full min-w-0 max-w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </FilterBottomSheet>

                    {/* Desktop inline filters */}
                    <div className="hidden flex-1 flex-wrap items-center gap-2 md:flex">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={movSearch}
                          onChange={(e) => setMovSearch(e.target.value)}
                          placeholder="Buscar descripción, participante o categoría..."
                          className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] pl-9 pr-3 text-xs outline-none focus:border-pine-500 focus:bg-[var(--surface)]"
                        />
                      </div>

                      <select
                        value={movMedioFiltro}
                        onChange={(e) => setMovMedioFiltro(e.target.value)}
                        className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                      >
                        <option value="ALL">Medio: Todos</option>
                        <option value="EFECTIVO">Efectivo</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                      </select>

                      {movSubTab === "todos" && (
                        <>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                            <span>Desde</span>
                            <input
                              type="date"
                              value={movFechaDesde}
                              onChange={(e) => setMovFechaDesde(e.target.value)}
                              aria-label="Fecha desde"
                              className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs tabular-nums text-[var(--text)]"
                            />
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                            <span>Hasta</span>
                            <input
                              type="date"
                              value={movFechaHasta}
                              onChange={(e) => setMovFechaHasta(e.target.value)}
                              aria-label="Fecha hasta"
                              className="h-10 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs tabular-nums text-[var(--text)]"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    {canOperate && movSubTab === "pagos" && (
                      <button
                        type="button"
                        onClick={() => openRegistrarModal("cobro")}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Registrar Cobro</span>
                      </button>
                    )}

                    {canOperate && movSubTab === "ventas" && (
                      <button
                        type="button"
                        onClick={() => openRegistrarModal("ventas")}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-bold text-white"
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span>Registrar Venta</span>
                      </button>
                    )}
                  </div>
                    );
                  })()}
                </Card>

                {/* Listado responsive */}
                <ResponsiveDataList
                  items={paginatedEntries}
                  keyExtractor={(m) => m.key}
                  emptyState={
                    <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
                      No hay movimientos registrados con este filtro.
                    </Card>
                  }
                  renderMobileRow={(m) => ({
                    title: m.descripcion,
                    badge: m.label,
                    subtitle: `${formatDateAR(m.fecha)} · ${m.categoria} · ${formatMedioPagoLabel(m.medioPago)}`,
                    right: (
                      <div className="flex flex-col items-end gap-1.5">
                        <span
                          className={cn(
                            "text-xs font-bold tabular-nums",
                            m.subType === "EGRESO"
                              ? "text-terracotta-600 dark:text-orange-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          )}
                        >
                          {m.subType === "EGRESO" ? "−" : "+"}
                          {formatARS(m.monto)}
                        </span>
                        {m.subType === "PAGO" && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewReceipt(buildReceiptFromEntry(m))
                            }
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[11.5px] font-semibold active:bg-black/[0.04]"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Ticket
                          </button>
                        )}
                      </div>
                    )
                  })}
                  renderDesktop={() => (
                    <Card className="overflow-visible p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/70 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                            <tr>
                              <th className="px-4 py-3 font-semibold">Fecha</th>
                              <th className="px-3 py-3 font-semibold">Tipo</th>
                              <th className="px-3 py-3 font-semibold">
                                Descripción
                              </th>
                              <th className="px-3 py-3 font-semibold">Medio</th>
                              <th className="px-3 py-3 text-right font-semibold">
                                Monto
                              </th>
                              <th className="px-4 py-3 text-right font-semibold">
                                Acciones
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {paginatedEntries.map((m) => {
                              const menuOpen = openReceiptId === m.key;
                              return (
                                <tr key={m.key}>
                                  <td className="px-4 py-3 tabular-nums text-[var(--text-muted)]">
                                    {formatDateAR(m.fecha)}
                                  </td>
                                  <td className="px-3 py-3">
                                    <StatusBadge
                                      label={m.label}
                                      variant={
                                        m.subType === "EGRESO"
                                          ? "terracotta"
                                          : m.subType === "PAGO"
                                            ? "success"
                                            : m.subType === "BECA_OFRENDA"
                                              ? "pine"
                                              : "neutral"
                                      }
                                    />
                                  </td>
                                  <td className="px-3 py-3">
                                    <p className="font-medium text-[var(--text)]">
                                      {m.descripcion}
                                    </p>
                                    <p className="text-[11px] text-[var(--text-muted)]">
                                      {m.categoria}
                                      {m.comprobante
                                        ? ` · Comp. ${m.comprobante}`
                                        : ""}
                                    </p>
                                  </td>
                                  <td className="px-3 py-3 text-[var(--text-muted)]">
                                    {formatMedioPagoLabel(m.medioPago)}
                                  </td>
                                  <td
                                    className={cn(
                                      "px-3 py-3 text-right font-bold tabular-nums",
                                      m.subType === "EGRESO"
                                        ? "text-terracotta-600 dark:text-orange-400"
                                        : "text-emerald-700 dark:text-emerald-400"
                                    )}
                                  >
                                    {m.subType === "EGRESO" ? "−" : "+"}
                                    {formatARS(m.monto)}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <div className="inline-flex items-center gap-1.5">
                                      {m.subType === "PAGO" && (
                                        <div className="relative">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setPreviewReceipt(
                                                buildReceiptFromEntry(m)
                                              )
                                            }
                                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] font-semibold hover:border-[var(--primary)]/50"
                                          >
                                            <Printer className="h-3 w-3" />
                                            Ticket
                                          </button>
                                          {menuOpen && (
                                            <div className="absolute right-0 top-[calc(100%+4px)] z-30 w-48 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1 text-left shadow-lg">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenReceiptId(null);
                                                  void downloadPaymentReceiptPdf(
                                                    buildReceiptFromEntry(m),
                                                    "a4"
                                                  );
                                                }}
                                                className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-semibold hover:bg-[var(--bg)]"
                                              >
                                                <FileText className="h-3.5 w-3.5 text-red-600" />
                                                PDF (A4)
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setOpenReceiptId(null);
                                                  void downloadPaymentReceiptPdf(
                                                    buildReceiptFromEntry(m),
                                                    "80mm"
                                                  );
                                                }}
                                                className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-semibold hover:bg-[var(--bg)]"
                                              >
                                                <Receipt className="h-3.5 w-3.5 text-[var(--primary)]" />
                                                Ticket 80mm
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void handleCopyEntryWhatsApp(
                                                    m
                                                  )
                                                }
                                                className="flex min-h-[38px] w-full items-center gap-2 rounded-lg px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                                              >
                                                <Copy className="h-3.5 w-3.5" />
                                                Copiar WhatsApp
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      )}

                                      {canOperate && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            m.kind === "PAGO"
                                              ? void handleAnularPago(m.id)
                                              : void handleEliminarMov(m.id)
                                          }
                                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:border-red-400 hover:text-red-600"
                                          title={
                                            m.kind === "PAGO"
                                              ? "Anular pago"
                                              : "Eliminar movimiento"
                                          }
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  )}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-[var(--text-muted)]">
                    <span className="tabular-nums">
                      Mostrando{" "}
                      <strong>
                        {filteredEntries.length === 0 ? 0 : movStart + 1}
                      </strong>
                      –
                      <strong>
                        {Math.min(
                          filteredEntries.length,
                          movStart + movPageSize
                        )}
                      </strong>{" "}
                      de <strong>{filteredEntries.length}</strong>
                    </span>
                    <select
                      value={movPageSize}
                      onChange={(e) => setMovPageSize(Number(e.target.value))}
                      className="hidden h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs sm:inline-flex"
                    >
                      {[10, 25, 50].map((s) => (
                        <option key={s} value={s}>
                          {s} / pág
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safeMovPage <= 1}
                      onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Anterior
                    </button>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {safeMovPage} / {movTotalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safeMovPage >= movTotalPages}
                      onClick={() =>
                        setMovPage((p) => Math.min(movTotalPages, p + 1))
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
                    >
                      Siguiente
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )
          }
        ]}
      />

      {/* Modal completo: Registrar Movimiento Financiero */}
      <RegistrarMovimientoModal
        open={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        campamento={activeCampamento}
        defaultTab={regModalTab}
        preselectedInscripcionId={regModalInscId}
      />

      {/* Modal de caja del campamento: Ofrenda al Pozo o Egreso */}
      <BottomSheet
        open={cajaModalOpen}
        onClose={() => setCajaModalOpen(false)}
        title={
          cajaTipo === "OFRENDA"
            ? "Ingresar Ofrenda al Pozo"
            : "Cargar Egreso (Gasto)"
        }
        subtitle={
          cajaTipo === "OFRENDA"
            ? "Aporte general al fondo común para Becas de Ofrenda"
            : "Salida de dinero de la caja del campamento"
        }
      >
        <form onSubmit={handleGuardarCaja} className="space-y-3.5">
          {cajaTipo === "EGRESO" && (
            <div className="space-y-1.5">
              <label className="block text-[13px] font-semibold">
                Categoría
              </label>
              <div className="flex flex-wrap gap-1.5">
                {EGRESO_CATEGORIAS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCajaCategoria(cat)}
                    className={cn(
                      "min-h-[36px] rounded-full border px-3 text-xs font-semibold",
                      cajaCategoria === cat
                        ? "border-terracotta-500 bg-terracotta-500 text-white"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Descripción
            </label>
            <input
              type="text"
              required
              value={cajaDesc}
              onChange={(e) => setCajaDesc(e.target.value)}
              placeholder={
                cajaTipo === "OFRENDA"
                  ? "Ej. Ofrenda Iglesia Central"
                  : "Ej. Compra de verduras"
              }
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Monto (ARS)
              </label>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={cajaMonto}
                onChange={(e) => setCajaMonto(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Fecha
              </label>
              <input
                type="date"
                required
                value={cajaFecha}
                onChange={(e) => setCajaFecha(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-[13px] font-semibold">
                Medio
              </label>
              <select
                value={cajaMedio}
                onChange={(e) => setCajaMedio(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                <option value="EFECTIVO">Efectivo (Caja)</option>
                <option value="TRANSFERENCIA">Transferencia</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingCaja}
            className={cn(
              "min-h-[46px] w-full rounded-xl text-[14px] font-bold text-white disabled:opacity-60",
              cajaTipo === "EGRESO" ? "bg-terracotta-500" : "bg-[var(--primary)]"
            )}
          >
            {savingCaja
              ? "Guardando..."
              : cajaTipo === "OFRENDA"
                ? "Confirmar ingreso al Pozo"
                : "Guardar egreso"}
          </button>
        </form>
      </BottomSheet>

      {/* Modal: Tarifa diferenciada (Base / Catálogo / Manual con motivo obligatorio) */}
      <TarifaInscripcionModal
        open={Boolean(tariffAccount)}
        onClose={() => setTariffAccount(null)}
        campamento={activeCampamento}
        inscripcion={
          tariffAccount
            ? inscById.get(tariffAccount.inscripcionId) ?? null
            : null
        }
      />
      {/* Modal: Vista previa in-app de Ticket / Recibo (evita recargas iOS PWA) */}
      <TicketPreviewModal
        receipt={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />
    </div>
  );
}
