import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HeartPulse,
  MapPin,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Utensils
} from "lucide-react";
import {
  normalizeSearchText,
  toKitchenAlertsVM,
  toMedicalRecordsVM,
  type MedicalRecordRowVM
} from "@/adapters/campamentos-view.adapter";
import {
  ActiveFilterChips,
  FilterBottomSheet,
  FilterTriggerButton,
  type ActiveFilterChip
} from "@/components/mobile/FilterBottomSheet";
import { MobilePageHeader } from "@/components/mobile/MobilePageHeader";
import { ResponsiveDataList } from "@/components/mobile/ResponsiveDataList";
import { SwipeableTabPager } from "@/components/mobile/SwipeableTabPager";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import { PageCardsSkeleton } from "@/components/ui/Skeleton";
import { StatusBadge } from "@/components/ui/StatusBadge";
import {
  useEmergenciaQuery,
  useInscripcionesQuery
} from "@/hooks/useCampamentosQueries";
import { formatDNI } from "@/lib/format";
import { campPermisos } from "@/lib/permissions";
import { exportRowsToExcel, exportRowsToPdf } from "@/lib/report-export";
import { useDebounce } from "@/lib/utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type EmergenciaInfo
} from "@/types/campamentos";

export function HealthKitchenPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isArchived = activeCampamento.estado === "ARCHIVADO";
  const canRead = campPermisos.verSalud(rol, accesoTotal);
  const canEditSalud =
    campPermisos.editarSalud(rol, accesoTotal) && !isArchived;
  const canEditEmergencia =
    campPermisos.editarEmergencia(rol, accesoTotal) && !isArchived;

  const [healthTab, setHealthTab] = useState<"cocina" | "fichas" | "emergencias">(
    "cocina"
  );
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 200);
  const [onlyDietary, setOnlyDietary] = useState(false);
  const [onlyMedicalAlert, setOnlyMedicalAlert] = useState(false);
  const [roleFilter, setRoleFilter] = useState("TODOS");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { data: inscripciones = [], isLoading } = useInscripcionesQuery(
    activeCampamento.id
  );
  const { data: emergenciaData } = useEmergenciaQuery(
    activeCampamento.id,
    canRead
  );

  const kitchenVM = useMemo(
    () => toKitchenAlertsVM(inscripciones),
    [inscripciones]
  );
  const medicalRows = useMemo(
    () => toMedicalRecordsVM(inscripciones),
    [inscripciones]
  );

  // Quick Medical Edit Sheet
  const [editingMed, setEditingMed] = useState<MedicalRecordRowVM | null>(null);
  const [medObraSocial, setMedObraSocial] = useState("");
  const [medGrupoSang, setMedGrupoSang] = useState("");
  const [medAlergias, setMedAlergias] = useState("");
  const [medMenu, setMedMenu] = useState("");
  const [medRestr, setMedRestr] = useState("");
  const [medMedicacion, setMedMedicacion] = useState("");
  const [medObs, setMedObs] = useState("");
  const [savingMed, setSavingMed] = useState(false);

  const openMedicalSheet = (row: MedicalRecordRowVM) => {
    setEditingMed(row);
    setMedObraSocial(row.obraSocial ?? "");
    setMedGrupoSang(row.grupoSanguineo ?? "");
    setMedAlergias(row.alergias ?? "");
    setMedMenu(row.menuEspecial ?? "");
    setMedRestr(row.restriccionesAlimentarias ?? "");
    setMedMedicacion(row.medicacion ?? "");
    setMedObs(row.observacionesMedicas ?? "");
  };

  const handleSaveMedical = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingMed) return;
    setSavingMed(true);
    try {
      await campamentosAdapter.actualizarSalud(
        activeCampamento.id,
        editingMed.inscripcionId,
        {
          obraSocial: medObraSocial.trim() || null,
          grupoSanguineo: medGrupoSang.trim() || null,
          alergias: medAlergias.trim() || null,
          menuEspecial: medMenu.trim() || null,
          restriccionesAlimentarias: medRestr.trim() || null,
          medicacion: medMedicacion.trim() || null,
          observacionesMedicas: medObs.trim() || null
        }
      );
      await queryClient.invalidateQueries({
        queryKey: ["inscripciones", activeCampamento.id]
      });
      setEditingMed(null);
      showSnackbar({ message: "Ficha médica actualizada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar la ficha médica.",
        tone: "error"
      });
    } finally {
      setSavingMed(false);
    }
  };

  // Emergency form state
  const [contactNombre, setContactNombre] = useState("");
  const [contactRol, setContactRol] = useState("");
  const [contactTel, setContactTel] = useState("");
  const [hospNombre, setHospNombre] = useState("");
  const [hospDir, setHospDir] = useState("");
  const [hospTel, setHospTel] = useState("");
  const [hospNotas, setHospNotas] = useState("");
  const [savingEmergency, setSavingEmergency] = useState(false);

  const saveEmergencia = async (next: EmergenciaInfo) => {
    setSavingEmergency(true);
    try {
      await campamentosAdapter.actualizarEmergencia(activeCampamento.id, {
        hospitalCercano: next.hospitalCercano ?? null,
        direccionPredio: next.direccionPredio ?? null,
        coordenadas: next.coordenadas ?? null,
        notas: next.notas ?? null,
        contactos: (next.contactos ?? []).map((c) => ({
          nombre: c.nombre,
          rol: c.rol ?? "",
          telefono: c.telefono ?? null
        })),
        hospitales: (next.hospitales ?? []).map((h) => ({
          nombre: h.nombre,
          direccion: h.direccion ?? "",
          telefono: h.telefono ?? null,
          coordenadas: h.coordenadas ?? null,
          notas: h.notas ?? ""
        }))
      });
      await queryClient.invalidateQueries({
        queryKey: ["emergencia", activeCampamento.id]
      });
      showSnackbar({
        message: "Información de emergencia actualizada.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo guardar la información de emergencia.",
        tone: "error"
      });
    } finally {
      setSavingEmergency(false);
    }
  };

  const handleAddContact = async (e: FormEvent) => {
    e.preventDefault();
    if (!contactNombre.trim() || !contactTel.trim()) return;
    const current = emergenciaData ?? {};
    await saveEmergencia({
      ...current,
      contactos: [
        ...(current.contactos ?? []),
        {
          nombre: contactNombre.trim(),
          rol: contactRol.trim(),
          telefono: contactTel.trim()
        }
      ]
    });
    setContactNombre("");
    setContactRol("");
    setContactTel("");
  };

  const handleAddHospital = async (e: FormEvent) => {
    e.preventDefault();
    if (!hospNombre.trim()) return;
    const current = emergenciaData ?? {};
    await saveEmergencia({
      ...current,
      hospitales: [
        ...(current.hospitales ?? []),
        {
          nombre: hospNombre.trim(),
          direccion: hospDir.trim(),
          telefono: hospTel.trim() || null,
          notas: hospNotas.trim()
        }
      ]
    });
    setHospNombre("");
    setHospDir("");
    setHospTel("");
    setHospNotas("");
  };

  // Filtered medical records
  const filteredRecords = useMemo(() => {
    const q = normalizeSearchText(debouncedSearch);
    return medicalRows.filter((row) => {
      if (roleFilter !== "TODOS" && row.rol !== roleFilter) return false;
      if (onlyDietary && !row.tieneRestriccionAlimentaria) return false;
      if (onlyMedicalAlert && !row.tieneCualquierAlerta) return false;
      if (!q) return true;
      return normalizeSearchText(
        `${row.nombreCompleto} ${row.dni ?? ""} ${row.alergias ?? ""} ${row.restriccionesAlimentarias ?? ""} ${row.menuEspecial ?? ""} ${row.obraSocial ?? ""}`
      ).includes(q);
    });
  }, [debouncedSearch, medicalRows, onlyDietary, onlyMedicalAlert, roleFilter]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, onlyDietary, onlyMedicalAlert, roleFilter, pageSize]);

  const totalItems = filteredRecords.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = totalItems === 0 ? 0 : (safePage - 1) * pageSize;
  const endIdx = Math.min(totalItems, startIdx + pageSize);
  const paginatedRecords = filteredRecords.slice(startIdx, endIdx);

  const handleExportKitchen = (format: "pdf" | "xlsx") => {
    const slug = normalizeSearchText(activeCampamento.nombre).replace(/\s+/g, "-");
    if (format === "xlsx") {
      exportRowsToExcel(
        `cocina-${slug}`,
        "Alertas Cocina",
        kitchenVM.participantes.map((p) => ({
          Participante: p.nombreCompleto,
          Rol: ROL_PARTICIPANTE_LABELS[p.rol],
          "Menú Especial": p.menuEspecial ?? "",
          Restricciones: p.restriccionesAlimentarias ?? "",
          Alergias: p.alergias ?? "",
          Tutor: p.tutorNombre ?? "",
          "Tel. Emergencia": p.telefonoEmergencia ?? ""
        }))
      );
      showSnackbar({ message: "Cocina Excel descargado.", tone: "success" });
    } else {
      exportRowsToPdf(
        `cocina-${slug}`,
        `Alertas Alimentarias y Cocina — ${activeCampamento.nombre}`,
        `${kitchenVM.totalAlertas} de ${kitchenVM.totalInscriptos} asistentes con dieta o alergia`,
        kitchenVM.participantes.map(
          (p) =>
            `${p.nombreCompleto} (${ROL_PARTICIPANTE_LABELS[p.rol]}) | Menú: ${p.menuEspecial ?? "-"} | Restricción: ${p.restriccionesAlimentarias ?? "-"} | Alergia: ${p.alergias ?? "-"} | Tel: ${p.telefonoEmergencia ?? "-"}`
        )
      );
      showSnackbar({ message: "Cocina PDF descargado.", tone: "success" });
    }
  };

  if (!canRead) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-bold text-[var(--text)]">Acceso restringido</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Solo los roles Admin, Profe, Cocina y Médico pueden consultar fichas
          médicas y restricciones alimentarias.
        </p>
      </Card>
    );
  }

  const clearFilters = () => {
    setRoleFilter("TODOS");
    setOnlyDietary(false);
    setOnlyMedicalAlert(false);
  };

  const healthFilterChips: ActiveFilterChip[] = [
    ...(roleFilter !== "TODOS"
      ? [
          {
            id: "rol",
            label: `Rol: ${roleFilter}`,
            onRemove: () => setRoleFilter("TODOS")
          }
        ]
      : []),
    ...(onlyDietary
      ? [
          {
            id: "diet",
            label: "Restricciones alimentarias",
            onRemove: () => setOnlyDietary(false)
          }
        ]
      : []),
    ...(onlyMedicalAlert
      ? [
          {
            id: "med",
            label: "Solo con alertas",
            onRemove: () => setOnlyMedicalAlert(false)
          }
        ]
      : [])
  ];

  return (
    <div>
      <SwipeableTabPager
        ariaLabel="Secciones de Salud y Cocina"
        activeTabId={healthTab}
        onTabChange={setHealthTab}
        headerSlot={
          <div className="space-y-2 pb-2 md:space-y-0 md:pb-0">
            <MobilePageHeader
              title="Salud y Cocina"
              overflowTitle="Exportar Salud y Cocina"
              overflowActions={[
                {
                  id: "hk-pdf",
                  label: "Exportar Cocina PDF",
                  description: "Planilla imprimible de dietas y alergias",
                  icon: FileText,
                  tone: "terracotta",
                  onClick: () => handleExportKitchen("pdf")
                },
                {
                  id: "hk-xlsx",
                  label: "Exportar Cocina Excel",
                  description: "Archivo .xlsx de restricciones alimentarias",
                  icon: FileSpreadsheet,
                  tone: "pine",
                  onClick: () => handleExportKitchen("xlsx")
                }
              ]}
            />

            <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-[var(--text)]">
                  Fichas Médicas y Cocina
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Fichas médicas y alertas alimentarias disponibles incluso sin
                  conexión
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportKitchen("pdf")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] transition hover:border-pine-500"
                >
                  <Download className="h-3.5 w-3.5 text-red-600" strokeWidth={1.75} />
                  Cocina PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleExportKitchen("xlsx")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-bold text-[var(--text)] transition hover:border-pine-500"
                >
                  <Download
                    className="h-3.5 w-3.5 text-emerald-700"
                    strokeWidth={1.75}
                  />
                  Cocina Excel
                </button>
              </div>
            </div>
          </div>
        }
        tabs={[
          {
            id: "cocina",
            label: "Cocina",
            count: kitchenVM.totalAlertas,
            icon: <Utensils className="h-3.5 w-3.5" strokeWidth={1.75} />,
            render: () => (
              <div className="space-y-4">
                {/* Mobile strip + list */}
                <div className="space-y-3 md:hidden">
                  <div
                    data-no-swipe="true"
                    className="no-scrollbar flex touch-pan-x items-center gap-2 overflow-x-auto pb-0.5"
                  >
                    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[12px] font-medium tabular-nums">
                      Total: <strong className="ml-1">{kitchenVM.totalAlertas}</strong>
                    </span>
                    {Object.entries(kitchenVM.resumenPorCategoria).map(
                      ([cat, count]) => (
                        <span
                          key={cat}
                          className="inline-flex shrink-0 items-center whitespace-nowrap rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[12px] font-medium tabular-nums"
                        >
                          {cat}: {count}
                        </span>
                      )
                    )}
                  </div>

                  {kitchenVM.participantes.length > 0 ? (
                    <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
                      {kitchenVM.participantes.map((p) => {
                        const medRow = medicalRows.find(
                          (r) => r.inscripcionId === p.inscripcionId
                        );
                        return (
                          <div
                            key={p.inscripcionId}
                            className="flex items-center justify-between gap-3 px-3.5 py-3"
                          >
                            <button
                              type="button"
                              onClick={() => medRow && openMedicalSheet(medRow)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[15px] font-medium text-[var(--text)]">
                                  {p.nombreCompleto}
                                </span>
                                {p.menuEspecial && (
                                  <span className="shrink-0 rounded-md bg-terracotta-50 px-1.5 py-0.5 text-[11px] font-medium text-terracotta-600 dark:bg-orange-950/50 dark:text-orange-300">
                                    {p.menuEspecial}
                                  </span>
                                )}
                              </div>
                              {(p.restriccionesAlimentarias || p.alergias) && (
                                <p className="mt-0.5 text-[13px] text-terracotta-600 dark:text-orange-400">
                                  {[p.restriccionesAlimentarias, p.alergias]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </p>
                              )}
                              {p.telefonoEmergencia && (
                                <p className="mt-0.5 text-[12px] tabular-nums text-[var(--text-muted)]">
                                  {p.tutorNombre ? `${p.tutorNombre}: ` : ""}
                                  {p.telefonoEmergencia}
                                </p>
                              )}
                            </button>
                            {p.telefonoEmergencia ? (
                              <a
                                href={`tel:${p.telefonoEmergencia}`}
                                aria-label={`Llamar al tutor de ${p.nombreCompleto}`}
                                title={`Llamar tutor (${p.telefonoEmergencia})`}
                                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-[12.5px] font-semibold text-pine-700 active:bg-black/[0.04] dark:text-pine-200"
                              >
                                <Phone className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                                <span>Llamar tutor</span>
                              </a>
                            ) : (
                              <span
                                aria-disabled="true"
                                title="Sin teléfono de tutor cargado"
                                className="inline-flex min-h-[44px] shrink-0 cursor-not-allowed items-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-medium text-[var(--text-muted)]"
                              >
                                <Phone className="h-3.5 w-3.5 shrink-0 opacity-50" strokeWidth={1.75} />
                                <span>Sin tel. tutor</span>
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <Card className="p-6 text-center text-[13px] text-[var(--text-muted)]">
                      No se registran menús especiales ni alergias alimenticias.
                    </Card>
                  )}
                </div>

                {/* Desktop highlighted panel */}
                <Card className="hidden border-red-200 dark:border-red-900/70 md:block">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300">
                        <Utensils className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div>
                        <h3 className="text-sm font-bold text-[var(--text)]">
                          Alertas Alimenticias y Menús Especiales
                        </h3>
                        <p className="text-xs tabular-nums text-[var(--text-muted)]">
                          {kitchenVM.totalAlertas} de {kitchenVM.totalInscriptos}{" "}
                          participantes requieren atención especial
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(kitchenVM.resumenPorCategoria).map(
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
                  </div>

                  {kitchenVM.participantes.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {kitchenVM.participantes.map((p) => {
                        const medRow = medicalRows.find(
                          (r) => r.inscripcionId === p.inscripcionId
                        );
                        return (
                          <button
                            key={p.inscripcionId}
                            type="button"
                            onClick={() => medRow && openMedicalSheet(medRow)}
                            className="flex flex-col items-start rounded-xl border border-orange-200 bg-orange-50/60 p-3 text-left transition hover:border-red-400 dark:border-orange-900/60 dark:bg-orange-950/30"
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="truncate text-xs font-bold text-[var(--text)]">
                                {p.nombreCompleto}
                              </span>
                              {p.menuEspecial && (
                                <StatusBadge label={p.menuEspecial} variant="danger" />
                              )}
                            </div>
                            {(p.restriccionesAlimentarias || p.alergias) && (
                              <p className="mt-1 text-xs font-medium text-red-800 dark:text-red-300">
                                {[p.restriccionesAlimentarias, p.alergias]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                            {p.telefonoEmergencia && (
                              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                                <Phone className="h-3 w-3" strokeWidth={1.75} />
                                {p.tutorNombre ? `${p.tutorNombre}: ` : ""}
                                {p.telefonoEmergencia}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--text-muted)]">
                      No se registran menús especiales ni alergias alimenticias en
                      este campamento.
                    </p>
                  )}
                </Card>
              </div>
            )
          },
          {
            id: "fichas",
            label: "Fichas",
            count: medicalRows.length,
            icon: <HeartPulse className="h-3.5 w-3.5" strokeWidth={1.75} />,
            render: () => (
              <div className="space-y-4">
                <div className="space-y-2 md:hidden">
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar nombre, DNI o alergia..."
                        className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3 text-[16px]"
                      />
                    </div>
                    <FilterTriggerButton
                      activeCount={healthFilterChips.length}
                      onClick={() => setMobileFiltersOpen(true)}
                    />
                  </div>
                  <ActiveFilterChips
                    chips={healthFilterChips}
                    onClearAll={clearFilters}
                  />
                  <FilterBottomSheet
                    open={mobileFiltersOpen}
                    onClose={() => setMobileFiltersOpen(false)}
                    title="Filtrar fichas médicas"
                    resultCount={totalItems}
                    onClear={clearFilters}
                  >
                    <select
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value)}
                      className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px]"
                    >
                      <option value="TODOS">Todos los roles</option>
                      <option value="ACAMPANTE">Acampantes</option>
                      <option value="PROFE">Profes</option>
                      <option value="COCINA">Cocina</option>
                    </select>
                    <label className="flex min-h-[44px] items-center gap-3 rounded-lg border border-[var(--border)] px-3 text-sm">
                      <input
                        type="checkbox"
                        checked={onlyDietary}
                        onChange={(e) => setOnlyDietary(e.target.checked)}
                        className="h-4 w-4 accent-pine-600"
                      />
                      Solo con restricciones alimentarias
                    </label>
                    <label className="flex min-h-[44px] items-center gap-3 rounded-lg border border-[var(--border)] px-3 text-sm">
                      <input
                        type="checkbox"
                        checked={onlyMedicalAlert}
                        onChange={(e) => setOnlyMedicalAlert(e.target.checked)}
                        className="h-4 w-4 accent-pine-600"
                      />
                      Solo con alertas
                    </label>
                  </FilterBottomSheet>
                </div>

                <Card className="hidden md:block">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative min-w-[240px] flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre, DNI, alergia o restricción..."
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] pl-9 pr-3 text-xs outline-none focus:border-pine-500 focus:bg-[var(--surface)]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={roleFilter}
                        onChange={(e) => setRoleFilter(e.target.value)}
                        className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-semibold"
                      >
                        <option value="TODOS">Todos los roles</option>
                        <option value="ACAMPANTE">Acampantes</option>
                        <option value="PROFE">Profes</option>
                        <option value="COCINA">Cocina</option>
                      </select>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={onlyDietary}
                          onChange={(e) => setOnlyDietary(e.target.checked)}
                          className="h-4 w-4 accent-pine-600"
                        />
                        Solo restricciones alimentarias
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={onlyMedicalAlert}
                          onChange={(e) => setOnlyMedicalAlert(e.target.checked)}
                          className="h-4 w-4 accent-pine-600"
                        />
                        Solo con alertas
                      </label>
                    </div>
                  </div>
                </Card>

                {isLoading ? (
                  <PageCardsSkeleton cards={6} />
                ) : (
                  <>
                    <ResponsiveDataList
                      items={paginatedRecords}
                      keyExtractor={(r) => r.inscripcionId}
                      emptyState={
                        <Card className="p-8 text-center text-xs text-[var(--text-muted)]">
                          No hay fichas médicas que coincidan con los filtros.
                        </Card>
                      }
                      renderMobileRow={(row) => ({
                        title: row.nombreCompleto,
                        badge: row.grupoSanguineo ?? undefined,
                        subtitle: `DNI ${formatDNI(row.dni)}${row.edad !== null ? ` · ${row.edad} años` : ""} · ${row.obraSocial ?? "Sin obra social"}`,
                        alertLine: row.tieneCualquierAlerta
                          ? [
                              row.menuEspecial,
                              row.restriccionesAlimentarias,
                              row.alergias,
                              row.medicacion
                            ]
                              .filter(Boolean)
                              .join(" · ")
                          : undefined,
                        right: (
                          <span className="text-[12px] font-medium text-pine-700 dark:text-pine-200">
                            {canEditSalud ? "Editar" : "Ver"}
                          </span>
                        ),
                        onClick: () => openMedicalSheet(row)
                      })}
                      renderDesktop={() => (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          {paginatedRecords.map((row) => (
                            <Card
                              key={row.inscripcionId}
                              interactive
                              onClick={() => openMedicalSheet(row)}
                              className="flex flex-col justify-between gap-3"
                            >
                              <div>
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-bold text-[var(--text)]">
                                      {row.nombreCompleto}
                                    </p>
                                    <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                      DNI {formatDNI(row.dni)}
                                      {row.edad !== null ? ` · ${row.edad} años` : ""} ·{" "}
                                      {ROL_PARTICIPANTE_LABELS[row.rol]}
                                    </p>
                                  </div>
                                  <StatusBadge
                                    label={row.grupoSanguineo ?? "S/D"}
                                    variant={row.grupoSanguineo ? "pine" : "neutral"}
                                    icon={<HeartPulse className="h-3 w-3" />}
                                  />
                                </div>
                                <div className="mt-2.5 space-y-1 text-xs">
                                  <p className="text-[var(--text-muted)]">
                                    <strong>Obra Social:</strong>{" "}
                                    {row.obraSocial ?? "Sin cargar"}
                                  </p>
                                  {row.tieneCualquierAlerta && (
                                    <div className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-800 dark:bg-red-950/50 dark:text-red-300">
                                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                      <span className="line-clamp-2">
                                        {[
                                          row.menuEspecial,
                                          row.restriccionesAlimentarias,
                                          row.alergias,
                                          row.medicacion
                                        ]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-muted)]">
                                <span className="truncate">
                                  Tutor: {row.tutorNombre ?? "-"}
                                </span>
                                <span className="font-semibold text-pine-700 dark:text-pine-300">
                                  {canEditSalud ? "Editar ficha →" : "Ver ficha →"}
                                </span>
                              </div>
                            </Card>
                          ))}
                        </div>
                      )}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2 text-[var(--text-muted)]">
                        <span className="tabular-nums">
                          Mostrando <strong>{totalItems === 0 ? 0 : startIdx + 1}</strong>
                          –<strong>{endIdx}</strong> de <strong>{totalItems}</strong>
                        </span>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className="hidden h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs sm:inline-flex"
                        >
                          {[10, 24, 48, 96].map((sz) => (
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
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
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
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 font-semibold disabled:opacity-40"
                        >
                          Siguiente
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )
          },
          {
            id: "emergencias",
            label: "Emergencias",
            icon: <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />,
            render: () => (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {/* Contactos de emergencia */}
                  <Card className="space-y-4 p-5">
                    <div className="flex items-center gap-2">
                      <Phone className="h-4 w-4 text-red-600" />
                      <div>
                        <h3 className="text-sm font-extrabold text-[var(--text)]">
                          Contactos de Emergencia de la Zona
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          Ambulancia, policía, bomberos y médico del predio
                        </p>
                      </div>
                    </div>

                    {(emergenciaData?.contactos ?? []).length > 0 ? (
                      <div className="space-y-2">
                        {(emergenciaData?.contactos ?? []).map((c, idx) => (
                          <div
                            key={`${c.nombre}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--text)]">
                                {c.nombre}
                                {c.rol ? (
                                  <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                                    · {c.rol}
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              {c.telefono && (
                                <a
                                  href={`tel:${c.telefono}`}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-pine-600 px-2.5 text-[11px] font-semibold tabular-nums text-white"
                                >
                                  <Phone className="h-3 w-3" />
                                  {c.telefono}
                                </a>
                              )}
                              {canEditEmergencia && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void saveEmergencia({
                                      ...(emergenciaData ?? {}),
                                      contactos: (
                                        emergenciaData?.contactos ?? []
                                      ).filter((_, i) => i !== idx)
                                    })
                                  }
                                  className="text-[var(--text-muted)] hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-[var(--border)] py-4 text-center text-xs text-[var(--text-muted)]">
                        Todavía no hay contactos de emergencia cargados.
                      </p>
                    )}

                    {canEditEmergencia && (
                      <form
                        onSubmit={handleAddContact}
                        className="space-y-2 border-t border-[var(--border)] pt-3"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <input
                            type="text"
                            required
                            value={contactNombre}
                            onChange={(e) => setContactNombre(e.target.value)}
                            placeholder="Nombre"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                          />
                          <input
                            type="text"
                            value={contactRol}
                            onChange={(e) => setContactRol(e.target.value)}
                            placeholder="Rol"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                          />
                          <input
                            type="tel"
                            required
                            value={contactTel}
                            onChange={(e) => setContactTel(e.target.value)}
                            placeholder="Teléfono"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs tabular-nums"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingEmergency}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-pine-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Agregar contacto
                        </button>
                      </form>
                    )}
                  </Card>

                  {/* Hospitales */}
                  <Card className="space-y-4 p-5">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-pine-600 dark:text-pine-400" />
                      <div>
                        <h3 className="text-sm font-extrabold text-[var(--text)]">
                          Hospitales y Centros de Salud Cercanos
                        </h3>
                        <p className="text-xs text-[var(--text-muted)]">
                          Guardia 24hs, dirección y acceso directo a Maps
                        </p>
                      </div>
                    </div>

                    {(emergenciaData?.hospitales ?? []).length > 0 ? (
                      <div className="space-y-2">
                        {(emergenciaData?.hospitales ?? []).map((h, idx) => {
                          const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                            h.coordenadas || `${h.nombre} ${h.direccion ?? ""}`
                          )}`;
                          return (
                            <div
                              key={`${h.nombre}-${idx}`}
                              className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="font-bold text-[var(--text)]">
                                    {h.nombre}
                                  </p>
                                  {h.direccion && (
                                    <p className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                                      <MapPin className="h-3 w-3 shrink-0" />
                                      {h.direccion}
                                    </p>
                                  )}
                                  {h.notas && (
                                    <p className="text-[11px] text-[var(--text-muted)]">
                                      {h.notas}
                                    </p>
                                  )}
                                </div>
                                {canEditEmergencia && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void saveEmergencia({
                                        ...(emergenciaData ?? {}),
                                        hospitales: (
                                          emergenciaData?.hospitales ?? []
                                        ).filter((_, i) => i !== idx)
                                      })
                                    }
                                    className="text-[var(--text-muted)] hover:text-red-600"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                {h.telefono && (
                                  <a
                                    href={`tel:${h.telefono}`}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[11px] font-semibold tabular-nums"
                                  >
                                    <Phone className="h-3 w-3" />
                                    {h.telefono}
                                  </a>
                                )}
                                <a
                                  href={mapsHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-pine-600 px-2.5 text-[11px] font-semibold text-white"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Abrir Maps
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-[var(--border)] py-4 text-center text-xs text-[var(--text-muted)]">
                        Todavía no hay hospitales cargados.
                      </p>
                    )}

                    {canEditEmergencia && (
                      <form
                        onSubmit={handleAddHospital}
                        className="space-y-2 border-t border-[var(--border)] pt-3"
                      >
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            required
                            value={hospNombre}
                            onChange={(e) => setHospNombre(e.target.value)}
                            placeholder="Nombre del hospital"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                          />
                          <input
                            type="text"
                            value={hospDir}
                            onChange={(e) => setHospDir(e.target.value)}
                            placeholder="Dirección"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                          />
                          <input
                            type="tel"
                            value={hospTel}
                            onChange={(e) => setHospTel(e.target.value)}
                            placeholder="Teléfono guardia"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs tabular-nums"
                          />
                          <input
                            type="text"
                            value={hospNotas}
                            onChange={(e) => setHospNotas(e.target.value)}
                            placeholder="Notas (ej. Guardia 24hs)"
                            className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={savingEmergency}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-pine-600 px-3.5 text-xs font-bold text-white disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Agregar hospital
                        </button>
                      </form>
                    )}
                  </Card>
                </div>
              </div>
            )
          }
        ]}
      />

      {/* Quick Medical Edit BottomSheet */}
      <BottomSheet
        open={Boolean(editingMed)}
        onClose={() => setEditingMed(null)}
        title={editingMed ? `Ficha médica · ${editingMed.nombreCompleto}` : "Ficha médica"}
        subtitle={
          canEditSalud
            ? "Actualizá obra social, grupo sanguíneo, alergias y menú especial"
            : "Modo solo lectura"
        }
      >
        {editingMed && (
          <form onSubmit={handleSaveMedical} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Obra Social
                </label>
                <input
                  type="text"
                  disabled={!canEditSalud}
                  value={medObraSocial}
                  onChange={(e) => setMedObraSocial(e.target.value)}
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                  Grupo sanguíneo
                </label>
                <input
                  type="text"
                  disabled={!canEditSalud}
                  value={medGrupoSang}
                  onChange={(e) => setMedGrupoSang(e.target.value)}
                  placeholder="Ej. O+"
                  className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Menú especial
              </label>
              <input
                type="text"
                disabled={!canEditSalud}
                value={medMenu}
                onChange={(e) => setMedMenu(e.target.value)}
                placeholder="Ej. Celíaco, Vegetariano..."
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Restricciones alimentarias
              </label>
              <input
                type="text"
                disabled={!canEditSalud}
                value={medRestr}
                onChange={(e) => setMedRestr(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Alergias
              </label>
              <input
                type="text"
                disabled={!canEditSalud}
                value={medAlergias}
                onChange={(e) => setMedAlergias(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Medicación
              </label>
              <input
                type="text"
                disabled={!canEditSalud}
                value={medMedicacion}
                onChange={(e) => setMedMedicacion(e.target.value)}
                className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm disabled:opacity-60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Observaciones médicas
              </label>
              <textarea
                rows={3}
                disabled={!canEditSalud}
                value={medObs}
                onChange={(e) => setMedObs(e.target.value)}
                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm disabled:opacity-60"
              />
            </div>
            {canEditSalud && (
              <button
                type="submit"
                disabled={savingMed}
                className="min-h-[44px] w-full rounded-xl bg-pine-600 text-sm font-bold text-white disabled:opacity-60"
              >
                {savingMed ? "Guardando..." : "Guardar cambios"}
              </button>
            )}
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
