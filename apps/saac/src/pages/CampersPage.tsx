import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Filter,
  LayoutGrid,
  List,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X
} from "lucide-react";
import * as XLSX from "xlsx";
import {
  filterCamperRows,
  toCamperRowVM,
  type CamperFiltersInput,
  type CamperRowVM
} from "@/adapters/campamentos-view.adapter";
import {
  ActiveFilterChips,
  FilterBottomSheet,
  FilterTriggerButton,
  type ActiveFilterChip
} from "@/components/mobile/FilterBottomSheet";
import { MobilePageHeader } from "@/components/mobile/MobilePageHeader";
import { ResponsiveDataList } from "@/components/mobile/ResponsiveDataList";
import { InscribirPersonaSheet } from "@/components/modals/InscribirPersonaSheet";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { PageListSkeleton } from "@/components/ui/Skeleton";
import {
  PaymentStatusBadge,
  PaymentStatusDot,
  StatusBadge,
  StatusDot
} from "@/components/ui/StatusBadge";
import {
  useInscripcionesQuery,
  useResumenFinancieroQuery
} from "@/hooks/useCampamentosQueries";
import { formatARS, formatDNI } from "@/lib/format";
import { campPermisos } from "@/lib/permissions";
import { cn, useDebounce } from "@/lib/utils";
import { CamperProfilePage } from "@/pages/CamperProfilePage";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type RolParticipanteCampamentoDto
} from "@/types/campamentos";

type ViewMode = "compact" | "cards";
type AttendanceFilter = CamperFiltersInput["asistencia"];
type PaymentFilter = CamperFiltersInput["pago"];
type DocMedicalFilter = CamperFiltersInput["docMedical"];

const ROLE_OPTIONS: RolParticipanteCampamentoDto[] = [
  "ACAMPANTE",
  "PROFE",
  "COCINA",
  "ORGANIZADOR",
  "INVITADO"
];

function parseRolImport(raw: unknown): RolParticipanteCampamentoDto {
  const s = String(raw ?? "").trim().toUpperCase();
  if (s.includes("PROF")) return "PROFE";
  if (s.includes("COCI")) return "COCINA";
  if (s.includes("ORG")) return "ORGANIZADOR";
  if (s.includes("INV")) return "INVITADO";
  return "ACAMPANTE";
}

export function CampersPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const {
    activeInscripcionId,
    setActiveInscripcionId,
    openCamperProfile,
    quickEnrollRequested
  } = useAppStore();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isArchived = activeCampamento.estado === "ARCHIVADO";
  const canInscribir =
    campPermisos.inscribirPersonas(rol, accesoTotal) && !isArchived;
  const canImportar =
    campPermisos.importarLote(rol, accesoTotal) && !isArchived;
  const canEdit = campPermisos.editarIdentidad(rol, accesoTotal) && !isArchived;
  const canFinanzas = campPermisos.verFinanzas(rol, accesoTotal);

  const { data: inscripciones = [], isLoading } = useInscripcionesQuery(
    activeCampamento.id
  );
  const { data: resumen } = useResumenFinancieroQuery(
    activeCampamento.id,
    canFinanzas
  );

  // Filters & view state
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 250);
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [attendanceFilter, setAttendanceFilter] =
    useState<AttendanceFilter>("ALL");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("ALL");
  const [sexoFilter, setSexoFilter] = useState<"" | "M" | "F">("");
  const [edadMin, setEdadMin] = useState("");
  const [edadMax, setEdadMax] = useState("");
  const [docMedicalFilter, setDocMedicalFilter] =
    useState<DocMedicalFilter>("ALL");
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>("compact");
  const [pageSize, setPageSize] = useState<number>(10);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Modals
  const [inscribirOpen, setInscribirOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importPreview, setImportPreview] = useState<
    Array<{
      nombre: string;
      apellido: string;
      dni: string | null;
      rol: RolParticipanteCampamentoDto;
      telefono: string | null;
      tutorNombre: string | null;
      telefonoEmergencia: string | null;
    }>
  >([]);

  const [toggleTarget, setToggleTarget] = useState<CamperRowVM | null>(null);
  const [toggling, setToggling] = useState(false);

  // Open InscribirPersonaSheet when triggered from FAB / BottomTabBar
  const lastEnrollTriggerRef = useRef(quickEnrollRequested);
  useEffect(() => {
    if (
      quickEnrollRequested > 0 &&
      quickEnrollRequested !== lastEnrollTriggerRef.current &&
      canInscribir
    ) {
      lastEnrollTriggerRef.current = quickEnrollRequested;
      setInscribirOpen(true);
    }
  }, [canInscribir, quickEnrollRequested]);

  const cuentaByInsc = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<typeof resumen>["estadosCuenta"][number]
    >();
    resumen?.estadosCuenta.forEach((e) => map.set(e.inscripcionId, e));
    return map;
  }, [resumen]);

  const allRows = useMemo(
    () =>
      inscripciones.map((i) => toCamperRowVM(i, cuentaByInsc.get(i.id))),
    [cuentaByInsc, inscripciones]
  );

  const filtered = useMemo(
    () =>
      filterCamperRows(allRows, {
        search: debouncedSearch,
        rol: roleFilter,
        asistencia: attendanceFilter,
        pago: paymentFilter,
        sexo: sexoFilter,
        edadMin,
        edadMax,
        docMedical: docMedicalFilter
      }),
    [
      allRows,
      attendanceFilter,
      debouncedSearch,
      docMedicalFilter,
      edadMax,
      edadMin,
      paymentFilter,
      roleFilter,
      sexoFilter
    ]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [
    debouncedSearch,
    roleFilter,
    attendanceFilter,
    paymentFilter,
    sexoFilter,
    edadMin,
    edadMax,
    docMedicalFilter,
    pageSize
  ]);

  const totalActive = useMemo(
    () => allRows.filter((r) => r.asiste).length,
    [allRows]
  );
  const totalAbsent = allRows.length - totalActive;

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * pageSize;
  const endIdx = Math.min(filtered.length, startIdx + pageSize);
  const paginatedItems = filtered.slice(startIdx, endIdx);

  const clearFilters = () => {
    setRoleFilter("ALL");
    setAttendanceFilter("ALL");
    setPaymentFilter("ALL");
    setSexoFilter("");
    setEdadMin("");
    setEdadMax("");
    setDocMedicalFilter("ALL");
  };

  const hasActiveFilters =
    roleFilter !== "ALL" ||
    attendanceFilter !== "ALL" ||
    paymentFilter !== "ALL" ||
    Boolean(sexoFilter) ||
    Boolean(edadMin.trim()) ||
    Boolean(edadMax.trim()) ||
    docMedicalFilter !== "ALL";

  const activeFilterChips: ActiveFilterChip[] = [
    ...(roleFilter !== "ALL"
      ? [
          {
            id: "role",
            label: `Rol: ${ROL_PARTICIPANTE_LABELS[roleFilter as RolParticipanteCampamentoDto] ?? roleFilter}`,
            onRemove: () => setRoleFilter("ALL")
          }
        ]
      : []),
    ...(attendanceFilter !== "ALL"
      ? [
          {
            id: "att",
            label: attendanceFilter === "ASISTEN" ? "Asisten" : "No asisten",
            onRemove: () => setAttendanceFilter("ALL")
          }
        ]
      : []),
    ...(paymentFilter !== "ALL"
      ? [
          {
            id: "pay",
            label:
              paymentFilter === "PAGO"
                ? "Pago: Completo"
                : paymentFilter === "PARCIAL"
                  ? "Pago: Parcial"
                  : "Pago: Pendiente",
            onRemove: () => setPaymentFilter("ALL")
          }
        ]
      : []),
    ...(sexoFilter
      ? [
          {
            id: "sex",
            label: `Sexo: ${sexoFilter}`,
            onRemove: () => setSexoFilter("")
          }
        ]
      : []),
    ...(edadMin.trim()
      ? [{ id: "emin", label: `Edad ≥ ${edadMin}`, onRemove: () => setEdadMin("") }]
      : []),
    ...(edadMax.trim()
      ? [{ id: "emax", label: `Edad ≤ ${edadMax}`, onRemove: () => setEdadMax("") }]
      : []),
    ...(docMedicalFilter !== "ALL"
      ? [
          {
            id: "doc",
            label:
              docMedicalFilter === "CON_DNI"
                ? "Con DNI"
                : docMedicalFilter === "SIN_DNI"
                  ? "Sin DNI"
                  : "Médica pendiente",
            onRemove: () => setDocMedicalFilter("ALL")
          }
        ]
      : [])
  ];

  const handleConfirmToggleAttendance = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextAsiste = !toggleTarget.asiste;
      await campamentosAdapter.actualizarInscripcion(
        activeCampamento.id,
        toggleTarget.id,
        { asiste: nextAsiste }
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["inscripciones", activeCampamento.id]
        }),
        queryClient.invalidateQueries({
          queryKey: ["finanzas-resumen", activeCampamento.id]
        })
      ]);
      showSnackbar({
        message: nextAsiste
          ? `${toggleTarget.nombreCompleto} fue reactivado/a en el campamento.`
          : `${toggleTarget.nombreCompleto} fue marcado/a como baja (no asiste).`,
        tone: "success"
      });
      setToggleTarget(null);
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la asistencia.",
        tone: "error"
      });
    } finally {
      setToggling(false);
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]!];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: ""
      });
      const parsed = rows
        .map((r) => {
          const getCol = (...keys: string[]) => {
            for (const k of Object.keys(r)) {
              const nk = k.trim().toLowerCase();
              if (keys.some((target) => nk.includes(target))) {
                const v = String(r[k] ?? "").trim();
                if (v) return v;
              }
            }
            return "";
          };
          const fullName = getCol("nombre completo", "nombre y apellido");
          let apellido = getCol("apellido");
          let nombre = getCol("nombre");
          if ((!apellido || !nombre) && fullName) {
            const parts = fullName.split(/[,\s]+/).filter(Boolean);
            if (!apellido && parts.length >= 2) apellido = parts[0]!;
            if (!nombre && parts.length >= 2) nombre = parts.slice(1).join(" ");
          }
          if (!nombre && !apellido) return null;
          return {
            apellido: apellido || "-",
            nombre: nombre || apellido,
            dni: getCol("dni", "documento") || null,
            rol: parseRolImport(getCol("rol", "tipo")),
            telefono: getCol("teléfono", "telefono", "celular") || null,
            tutorNombre: getCol("tutor", "emergencia nombre") || null,
            telefonoEmergencia: getCol("emergencia", "tel tutor") || null
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      setImportPreview(parsed);
      if (parsed.length === 0) {
        showSnackbar({
          message:
            "No se detectaron filas válidas. Usá columnas Apellido, Nombre, DNI, Rol.",
          tone: "warning"
        });
      }
    } catch {
      showSnackbar({
        message: "No se pudo leer la planilla seleccionada.",
        tone: "error"
      });
    }
  };

  const handleConfirmImport = async () => {
    if (importPreview.length === 0) return;
    setImporting(true);
    try {
      const res = await campamentosAdapter.importarLote(activeCampamento.id, {
        filas: importPreview
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["inscripciones", activeCampamento.id]
        }),
        queryClient.invalidateQueries({
          queryKey: ["finanzas-resumen", activeCampamento.id]
        })
      ]);
      setImportPreview([]);
      setImportOpen(false);
      showSnackbar({
        message: `Importación finalizada: ${res.creadas} nuevas, ${res.yaInscriptas} ya inscriptas${res.errores.length ? `, ${res.errores.length} errores` : ""}.`,
        tone: res.errores.length > 0 ? "warning" : "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "Error importando planilla.",
        tone: "error"
      });
    } finally {
      setImporting(false);
    }
  };

  const activeInsc = inscripciones.find((i) => i.id === activeInscripcionId);
  if (activeInsc) {
    return (
      <CamperProfilePage
        activeCampamento={activeCampamento}
        inscripcion={activeInsc}
        onBack={() => setActiveInscripcionId(null)}
      />
    );
  }

  return (
    <div className="space-y-4 md:space-y-5">
      <MobilePageHeader
        title="Campamentistas"
        count={allRows.length}
        primaryAction={
          canInscribir
            ? {
                label: "Inscribir",
                icon: UserPlus,
                onClick: () => setInscribirOpen(true)
              }
            : undefined
        }
        overflowTitle="Acciones de padrón"
        overflowActions={
          canImportar
            ? [
                {
                  id: "import-sheet",
                  label: "Importar planilla",
                  description: "Cargar archivo Excel (.xlsx) o CSV",
                  icon: FileSpreadsheet,
                  tone: "pine",
                  onClick: () => setImportOpen(true)
                }
              ]
            : []
        }
      />

      {/* Desktop Header */}
      <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight text-[var(--text)]">
            <Users
              className="h-5 w-5 text-pine-600 dark:text-pine-400"
              strokeWidth={1.75}
            />
            Campamentistas
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Padrón operativo del campamento con búsqueda directa sobre SAMI,
            filtros y paginación
          </p>
        </div>

        {(canInscribir || canImportar) && (
          <div className="flex flex-wrap items-center gap-2">
            {canImportar && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
              >
                <FileSpreadsheet
                  className="h-4 w-4 text-pine-600 dark:text-pine-400"
                  strokeWidth={1.75}
                />
                Importar planilla
              </button>
            )}
            {canInscribir && (
              <button
                type="button"
                onClick={() => setInscribirOpen(true)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-pine-600 px-4 text-xs font-bold text-white transition hover:bg-pine-700"
              >
                <UserPlus className="h-4 w-4" strokeWidth={1.75} />
                Inscribir Persona
              </button>
            )}
          </div>
        )}
      </div>

      {/* Desktop 4 KPI Cards */}
      <div className="hidden grid-cols-2 gap-3 sm:grid-cols-4 md:grid">
        <Card>
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">
            Total Registrados
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-[var(--text)]">
            {allRows.length}
          </p>
        </Card>
        <Card className="border-emerald-200/80 dark:border-emerald-900/60">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">
            Asisten
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
            {totalActive}
          </p>
        </Card>
        <Card className="border-red-200/80 dark:border-red-900/60">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">
            No asisten
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-red-600 dark:text-red-400">
            {totalAbsent}
          </p>
        </Card>
        <Card className="border-pine-200/80 dark:border-pine-900/60">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">
            Filtro actual
          </p>
          <p className="mt-1 text-xl font-extrabold tabular-nums text-pine-700 dark:text-pine-400">
            {filtered.length}
          </p>
        </Card>
      </div>

      {/* Mobile Search + FilterBottomSheet */}
      <div className="space-y-2 md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nombre, DNI o teléfono..."
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[16px] text-[var(--text)] outline-none focus:border-pine-500"
            />
          </div>
          <FilterTriggerButton
            activeCount={activeFilterChips.length}
            onClick={() => setMobileFiltersOpen(true)}
          />
        </div>

        <ActiveFilterChips chips={activeFilterChips} onClearAll={clearFilters} />

        <FilterBottomSheet
          open={mobileFiltersOpen}
          onClose={() => setMobileFiltersOpen(false)}
          title="Filtrar campamentistas"
          resultCount={filtered.length}
          onClear={clearFilters}
        >
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Rol
            </label>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            >
              <option value="ALL">Todos</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {ROL_PARTICIPANTE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Asistencia
            </label>
            <select
              value={attendanceFilter}
              onChange={(e) =>
                setAttendanceFilter(e.target.value as AttendanceFilter)
              }
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            >
              <option value="ALL">Todas</option>
              <option value="ASISTEN">Asisten</option>
              <option value="NO_ASISTEN">No asisten</option>
            </select>
          </div>
          {canFinanzas && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Estado de pago
              </label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
                className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
              >
                <option value="ALL">Todos</option>
                <option value="PAGO">Completamente Pago</option>
                <option value="PARCIAL">Parcialmente Pago</option>
                <option value="PENDIENTE">Pendiente / Sin pagos</option>
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Sexo
            </label>
            <select
              value={sexoFilter}
              onChange={(e) => setSexoFilter(e.target.value as "" | "M" | "F")}
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            >
              <option value="">Todos</option>
              <option value="F">Femenino (F)</option>
              <option value="M">Masculino (M)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              min={0}
              max={120}
              value={edadMin}
              onChange={(e) => setEdadMin(e.target.value)}
              placeholder="Edad mín."
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px] tabular-nums"
            />
            <input
              type="number"
              min={0}
              max={120}
              value={edadMax}
              onChange={(e) => setEdadMax(e.target.value)}
              placeholder="Edad máx."
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px] tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              DNI / Ficha médica
            </label>
            <select
              value={docMedicalFilter}
              onChange={(e) =>
                setDocMedicalFilter(e.target.value as DocMedicalFilter)
              }
              className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
            >
              <option value="ALL">Todos</option>
              <option value="CON_DNI">Con DNI</option>
              <option value="SIN_DNI">Sin DNI</option>
              <option value="MEDICA_PENDIENTE">Ficha médica pendiente</option>
            </select>
          </div>
        </FilterBottomSheet>
      </div>

      {/* Desktop Search, 7 Filters & View Switcher */}
      <Card className="hidden space-y-3 p-4 md:block">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, DNI o teléfono (sin tildes)..."
              className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] pl-9 pr-3 text-xs text-[var(--text)] outline-none transition focus:border-pine-500 focus:bg-[var(--surface)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition",
                filtersOpen
                  ? "border-pine-500 bg-pine-50 text-pine-800 dark:border-pine-700 dark:bg-pine-950/40 dark:text-stone-100"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
              )}
            >
              <Filter className="h-3.5 w-3.5" />
              Filtros
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-10 items-center gap-1 rounded-xl border border-[var(--border)] px-3 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--text)]"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}

            <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
              <button
                type="button"
                onClick={() => setViewMode("compact")}
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition",
                  viewMode === "compact"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <List className="h-3.5 w-3.5" />
                Lista
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition",
                  viewMode === "cards"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Tarjetas
              </button>
            </div>
          </div>
        </div>

        {filtersOpen && (
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3 sm:grid-cols-4 lg:grid-cols-7">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filtrar por rol"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-pine-500"
            >
              <option value="ALL">Rol: Todos</option>
              {ROLE_OPTIONS.map((r) => (
                <option key={r} value={r}>
                  {ROL_PARTICIPANTE_LABELS[r]}
                </option>
              ))}
            </select>

            <select
              value={attendanceFilter}
              onChange={(e) =>
                setAttendanceFilter(e.target.value as AttendanceFilter)
              }
              aria-label="Filtrar por asistencia"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-pine-500"
            >
              <option value="ALL">Asistencia: Todas</option>
              <option value="ASISTEN">Asisten</option>
              <option value="NO_ASISTEN">No asisten</option>
            </select>

            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as PaymentFilter)}
              aria-label="Filtrar por estado de pago"
              disabled={!canFinanzas}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-pine-500 disabled:opacity-50"
            >
              <option value="ALL">Pago: Todos</option>
              <option value="PAGO">Completamente Pago</option>
              <option value="PARCIAL">Parcialmente Pago</option>
              <option value="PENDIENTE">Pendiente / Sin pagos</option>
            </select>

            <select
              value={sexoFilter}
              onChange={(e) => setSexoFilter(e.target.value as "" | "M" | "F")}
              aria-label="Filtrar por sexo"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-pine-500"
            >
              <option value="">Sexo: Todos</option>
              <option value="F">Femenino (F)</option>
              <option value="M">Masculino (M)</option>
            </select>

            <input
              type="number"
              min={0}
              max={120}
              value={edadMin}
              onChange={(e) => setEdadMin(e.target.value)}
              placeholder="Edad mín."
              aria-label="Edad mínima"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs tabular-nums text-[var(--text)] outline-none focus:border-pine-500"
            />

            <input
              type="number"
              min={0}
              max={120}
              value={edadMax}
              onChange={(e) => setEdadMax(e.target.value)}
              placeholder="Edad máx."
              aria-label="Edad máxima"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs tabular-nums text-[var(--text)] outline-none focus:border-pine-500"
            />

            <select
              value={docMedicalFilter}
              onChange={(e) =>
                setDocMedicalFilter(e.target.value as DocMedicalFilter)
              }
              aria-label="Filtrar por DNI o ficha médica"
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] outline-none focus:border-pine-500"
            >
              <option value="ALL">DNI / Médica: Todos</option>
              <option value="CON_DNI">Con DNI</option>
              <option value="SIN_DNI">Sin DNI</option>
              <option value="MEDICA_PENDIENTE">Ficha médica pendiente</option>
            </select>
          </div>
        )}
      </Card>

      {/* Roster */}
      {isLoading ? (
        <PageListSkeleton rows={8} withStats={false} />
      ) : (
        <>
          <ResponsiveDataList
            items={paginatedItems}
            keyExtractor={(row) => row.id}
            emptyState={
              <Card className="p-8 text-center">
                <Users className="mx-auto mb-2 h-8 w-8 text-[var(--text-muted)]" />
                <p className="text-sm font-semibold text-[var(--text)]">
                  No se encontraron campamentistas
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Probá ajustando los filtros o inscribí una nueva persona.
                </p>
              </Card>
            }
            renderMobileRow={(row) => ({
              title: row.nombreCompleto,
              badge: row.asiste ? ROL_PARTICIPANTE_LABELS[row.rol] : "No asiste",
              subtitle: `DNI ${formatDNI(row.dni)}${row.edad !== null ? ` · ${row.edad} años` : ""}${row.telefonoPersonal ? ` · ${row.telefonoPersonal}` : ""}`,
              right: canFinanzas ? (
                <PaymentStatusDot
                  status={row.estadoPago}
                  debtAmount={row.saldoPendiente}
                />
              ) : (
                <StatusDot
                  label={row.asiste ? "Asiste" : "Baja"}
                  tone={row.asiste ? "emerald" : "danger"}
                />
              ),
              onClick: () => openCamperProfile(row.id, "datos")
            })}
            renderDesktop={() =>
              viewMode === "compact" ? (
                <Card className="overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/70 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Persona</th>
                          <th className="px-3 py-3 font-semibold">DNI / Edad</th>
                          <th className="px-3 py-3 font-semibold">Rol</th>
                          <th className="px-3 py-3 font-semibold">Tel. personal</th>
                          <th className="px-3 py-3 font-semibold">
                            Tutor / Emergencia
                          </th>
                          {canFinanzas && (
                            <th className="px-3 py-3 font-semibold">
                              Pago / Saldo pend.
                            </th>
                          )}
                          <th className="px-4 py-3 text-right font-semibold">
                            Acciones
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {paginatedItems.map((row) => (
                          <tr
                            key={row.id}
                            onClick={() => openCamperProfile(row.id, "datos")}
                            className="cursor-pointer transition hover:bg-[var(--surface-subtle)]/60"
                          >
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-[var(--text)]">
                                  {row.nombreCompleto}
                                </span>
                                {!row.asiste && (
                                  <StatusBadge label="No asiste" variant="danger" />
                                )}
                              </div>
                              {row.habitacion && (
                                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  Hab.: {row.habitacion}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-3 tabular-nums text-[var(--text-muted)]">
                              <p className="font-medium text-[var(--text)]">
                                {formatDNI(row.dni)}
                              </p>
                              <p className="text-[11px]">
                                {row.edad !== null ? `${row.edad} años` : "—"}
                                {row.sexo ? ` · ${row.sexo}` : ""}
                              </p>
                            </td>
                            <td className="px-3 py-3">
                              <StatusBadge
                                label={ROL_PARTICIPANTE_LABELS[row.rol]}
                                variant="pine"
                              />
                            </td>
                            <td className="px-3 py-3 tabular-nums text-[var(--text-muted)]">
                              {row.telefonoPersonal || "—"}
                            </td>
                            <td className="px-3 py-3 tabular-nums text-[var(--text-muted)]">
                              {row.tutorNombre || row.telefonoEmergencia ? (
                                <div>
                                  <p className="text-[var(--text)]">
                                    {row.tutorNombre || "Sin nombre"}
                                  </p>
                                  <p className="text-[11px]">
                                    {row.telefonoEmergencia || "Sin tel."}
                                  </p>
                                </div>
                              ) : (
                                "—"
                              )}
                            </td>
                            {canFinanzas && (
                              <td className="px-3 py-3">
                                <PaymentStatusDot
                                  status={row.estadoPago}
                                  debtAmount={row.saldoPendiente}
                                />
                              </td>
                            )}
                            <td
                              className="px-4 py-3 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openCamperProfile(row.id, "datos")}
                                  title="Editar / Ver ficha"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] transition hover:border-pine-500 hover:text-[var(--text)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {canFinanzas && (
                                  <button
                                    type="button"
                                    onClick={() => openCamperProfile(row.id, "cuenta")}
                                    title="Ver cuenta y pagos"
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-pine-700 transition hover:border-pine-500 dark:text-pine-300"
                                  >
                                    <Wallet className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => setToggleTarget(row)}
                                    title={
                                      row.asiste
                                        ? "Dar de baja (no asiste)"
                                        : "Reactivar asistencia"
                                    }
                                    className={cn(
                                      "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] transition",
                                      row.asiste
                                        ? "text-[var(--text-muted)] hover:border-red-400 hover:text-red-600"
                                        : "text-emerald-700 hover:border-emerald-400"
                                    )}
                                  >
                                    {row.asiste ? (
                                      <Trash2 className="h-3.5 w-3.5" />
                                    ) : (
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {paginatedItems.map((row) => (
                    <Card
                      key={row.id}
                      interactive
                      onClick={() => openCamperProfile(row.id, "datos")}
                      className="flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[var(--text)]">
                              {row.nombreCompleto}
                            </p>
                            <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                              DNI {formatDNI(row.dni)}
                              {row.edad !== null ? ` · ${row.edad} años` : ""}
                              {row.sexo ? ` · ${row.sexo}` : ""}
                            </p>
                          </div>
                          <StatusBadge
                            label={ROL_PARTICIPANTE_LABELS[row.rol]}
                            variant={row.asiste ? "pine" : "danger"}
                          />
                        </div>

                        <div className="space-y-1 text-xs text-[var(--text-muted)]">
                          <p>
                            <strong>Tel.:</strong>{" "}
                            <span className="tabular-nums">
                              {row.telefonoPersonal || "—"}
                            </span>
                          </p>
                          <p>
                            <strong>Tutor:</strong> {row.tutorNombre || "—"}{" "}
                            {row.telefonoEmergencia ? (
                              <span className="tabular-nums">
                                ({row.telefonoEmergencia})
                              </span>
                            ) : null}
                          </p>
                        </div>

                        {canFinanzas && (
                          <div className="flex items-center justify-between border-t border-[var(--border)] pt-2">
                            <PaymentStatusBadge status={row.estadoPago} />
                            <span className="text-xs font-bold tabular-nums text-[var(--text)]">
                              {row.saldoPendiente !== null
                                ? formatARS(row.saldoPendiente)
                                : "—"}
                            </span>
                          </div>
                        )}
                      </div>

                      <div
                        className="flex items-center justify-end gap-1.5 border-t border-[var(--border)] pt-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openCamperProfile(row.id, "datos")}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[11px] font-semibold text-[var(--text)] hover:border-pine-500"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>
                        {canFinanzas && (
                          <button
                            type="button"
                            onClick={() => openCamperProfile(row.id, "cuenta")}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[11px] font-semibold text-pine-700 hover:border-pine-500 dark:text-pine-300"
                          >
                            <Wallet className="h-3 w-3" />
                            Cuenta
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setToggleTarget(row)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[11px] font-semibold text-red-600 hover:border-red-400"
                          >
                            {row.asiste ? (
                              <>
                                <Trash2 className="h-3 w-3" />
                                Baja
                              </>
                            ) : (
                              <>
                                <RotateCcw className="h-3 w-3" />
                                Activar
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              )
            }
          />

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs md:rounded-2xl md:px-4 md:py-3">
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <span className="tabular-nums">
                Mostrando <strong>{filtered.length === 0 ? 0 : startIdx + 1}</strong>
                –<strong>{endIdx}</strong> de <strong>{filtered.length}</strong>
              </span>
              <select
                aria-label="Ítems por página"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="hidden h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-semibold text-[var(--text)] sm:inline-flex"
              >
                {[10, 25, 50, 100].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} / pág
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[var(--border)] px-3 font-semibold text-[var(--text)] disabled:opacity-40 md:min-h-0 md:h-8 md:px-2.5"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Anterior
              </button>
              <span className="tabular-nums text-[var(--text-muted)]">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-[var(--border)] px-3 font-semibold text-[var(--text)] disabled:opacity-40 md:min-h-0 md:h-8 md:px-2.5"
              >
                Siguiente
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Inscribir Persona (native direct search over SAMI.Persona) */}
      <InscribirPersonaSheet
        open={inscribirOpen}
        campamentoId={activeCampamento.id}
        onClose={() => setInscribirOpen(false)}
      />

      {/* Importar planilla Excel/CSV */}
      <BottomSheet
        open={importOpen}
        onClose={() => {
          setImportOpen(false);
          setImportPreview([]);
        }}
        title="Importar planilla al campamento"
        subtitle="Cargá un archivo Excel (.xlsx) o CSV. El backend hace matching idempotente por DNI y nombre."
      >
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={(e) => void handleFileChange(e.target.files?.[0] ?? null)}
            className="block w-full text-sm text-[var(--text-muted)] file:mr-3 file:rounded-xl file:border-0 file:bg-pine-600 file:px-4 file:py-2.5 file:text-xs file:font-semibold file:text-white"
          />

          {importPreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--text)]">
                Vista previa: {importPreview.length} filas listas para importar
              </p>
              <div className="max-h-52 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
                {importPreview.slice(0, 20).map((f, idx) => (
                  <div key={idx} className="px-3 py-2 text-xs">
                    <span className="font-semibold">
                      {f.apellido} {f.nombre}
                    </span>{" "}
                    <span className="text-[var(--text-muted)]">
                      · {f.dni ?? "Sin DNI"} · {ROL_PARTICIPANTE_LABELS[f.rol]}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="min-h-[44px] w-full rounded-xl bg-pine-600 px-4 text-sm font-semibold text-white disabled:opacity-60"
              >
                {importing
                  ? "Importando..."
                  : `Importar ${importPreview.length} personas`}
              </button>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Confirmación baja/reactivación */}
      <BottomSheet
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={
          toggleTarget?.asiste
            ? "Dar de baja del campamento"
            : "Reactivar asistencia"
        }
        subtitle={
          toggleTarget?.asiste
            ? `¿Confirmás marcar a ${toggleTarget.nombreCompleto} como "No asiste"? No se perderá su historial de pagos ni su ficha médica.`
            : `¿Confirmás reactivar a ${toggleTarget?.nombreCompleto ?? ""} en el campamento?`
        }
      >
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setToggleTarget(null)}
            className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] text-sm font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={toggling}
            onClick={() => void handleConfirmToggleAttendance()}
            className={cn(
              "min-h-[44px] flex-1 rounded-xl text-sm font-semibold text-white disabled:opacity-60",
              toggleTarget?.asiste
                ? "bg-red-600 hover:bg-red-700"
                : "bg-pine-600 hover:bg-pine-700"
            )}
          >
            {toggling
              ? "Guardando..."
              : toggleTarget?.asiste
                ? "Confirmar baja"
                : "Confirmar reactivación"}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
