import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toJpeg } from "html-to-image";
import { jsPDF } from "jspdf";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  Coffee,
  Compass,
  Download,
  FileImage,
  Flame,
  Gamepad2,
  Heart,
  LayoutList,
  MapPin,
  MoreHorizontal,
  Music,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Tent,
  Trash2,
  Trophy,
  User,
  Users,
  Utensils,
  type LucideIcon
} from "lucide-react";
import {
  buildCampDayRange,
  formatDayTabLabel,
  formatScheduleTime,
  groupActivitiesIntoClusters
} from "@/adapters/campamentos-view.adapter";
import {
  CRONOGRAMA_HITOS,
  SchedulePosterView
} from "@/components/schedule/SchedulePosterView";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Card } from "@/components/ui/Card";
import {
  useCronogramaActividadesQuery,
  useCronogramaCategoriasQuery
} from "@/hooks/useCampamentosQueries";
import {
  CRONOGRAMA_HITOS_CATALOG,
  normalizeDayHitosConfig,
  type NormalizedDayHitosConfig
} from "@/lib/cronograma-hitos-catalog";
import { formatDateAR } from "@/lib/format";
import { runDebouncedOptimisticMutation } from "@/lib/optimistic-queue";
import { campPermisos, canEditCampamentoContent } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import type {
  ActividadCronogramaCampamentoDto,
  CampamentoListItem
} from "@/types/campamentos";

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  Users,
  BookOpen,
  Gamepad2,
  Trophy,
  Utensils,
  Coffee,
  Music,
  Flame,
  Compass,
  Heart,
  Tent,
  Clock
};

const CATEGORY_ICON_OPTIONS = Object.keys(CATEGORY_ICON_MAP);

function resolveCategoryIcon(cat?: { nombre?: string | null; icono?: string | null }): LucideIcon {
  if (cat?.icono && CATEGORY_ICON_MAP[cat.icono]) {
    return CATEGORY_ICON_MAP[cat.icono]!;
  }
  const norm = (cat?.nombre ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (norm.includes("reunion") || norm.includes("plenaria") || norm.includes("culto")) return Users;
  if (norm.includes("devocional") || norm.includes("biblia") || norm.includes("palabra") || norm.includes("estudio")) return BookOpen;
  if (norm.includes("juego") || norm.includes("recreac")) return Gamepad2;
  if (norm.includes("deport") || norm.includes("torneo") || norm.includes("olimp")) return Trophy;
  if (norm.includes("comida") || norm.includes("almuerzo") || norm.includes("cena")) return Utensils;
  if (norm.includes("desayuno") || norm.includes("merienda") || norm.includes("libre") || norm.includes("descanso")) return Coffee;
  if (norm.includes("music") || norm.includes("adorac") || norm.includes("alabanza")) return Music;
  if (norm.includes("fogon") || norm.includes("noche")) return Flame;
  if (norm.includes("caminata") || norm.includes("excursion")) return Compass;
  if (norm.includes("campa") || norm.includes("carpa")) return Tent;
  return Tag;
}

const CAT_COLORS = [
  "#2D6A4F",
  "#1B4332",
  "#B45309",
  "#C85A32",
  "#3B82F6",
  "#7C3AED",
  "#0F766E",
  "#64748B"
];

export function SchedulePage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();
  const exportPosterRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const editable = canEditCampamentoContent(activeCampamento.estado);
  const canEdit = campPermisos.editarCronograma(rol, accesoTotal) && editable;
  const canConfig = campPermisos.configurarCronograma(rol, accesoTotal) && editable;

  const { data: categories = [] } = useCronogramaCategoriasQuery(
    activeCampamento.id
  );
  const { data: activities = [], isLoading } = useCronogramaActividadesQuery(
    activeCampamento.id
  );

  const days = useMemo(
    () => buildCampDayRange(activeCampamento.fechaInicio, activeCampamento.fechaFin),
    [activeCampamento.fechaFin, activeCampamento.fechaInicio]
  );
  const [selectedDay, setSelectedDay] = useState(
    days[0] ?? activeCampamento.fechaInicio
  );
  const currentDayIso = days.includes(selectedDay) ? selectedDay : days[0]!;
  const dayIndex = Math.max(0, days.indexOf(currentDayIso));

  const [viewMode, setViewMode] = useState<"timeline" | "poster">("timeline");
  const [timeFormat, setTimeFormat] = useState<"24h" | "12h">("24h");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [menuOpen, setMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen && !exportMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [exportMenuOpen, menuOpen]);

  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const dayActivitiesAll = useMemo(
    () =>
      activities
        .filter((a) => a.fecha === currentDayIso)
        .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio)),
    [activities, currentDayIso]
  );

  const dayActivitiesFiltered = useMemo(() => {
    if (categoryFilter === "ALL") return dayActivitiesAll;
    return dayActivitiesAll.filter((a) => a.categoriaId === categoryFilter);
  }, [categoryFilter, dayActivitiesAll]);

  const clusters = useMemo(
    () => groupActivitiesIntoClusters(dayActivitiesFiltered),
    [dayActivitiesFiltered]
  );

  const currentHitosConfig = useMemo(
    () =>
      normalizeDayHitosConfig(
        activeCampamento.hitosCronogramaPorDia,
        currentDayIso
      ),
    [activeCampamento.hitosCronogramaPorDia, currentDayIso]
  );
  const currentHitos = currentHitosConfig.hitos;

  // Activity modal
  const [actOpen, setActOpen] = useState(false);
  const [editingAct, setEditingAct] =
    useState<ActividadCronogramaCampamentoDto | null>(null);
  const [aTitulo, setATitulo] = useState("");
  const [aCatId, setACatId] = useState("");
  const [aFecha, setAFecha] = useState(currentDayIso);
  const [aInicio, setAInicio] = useState("09:00");
  const [aFin, setAFin] = useState("10:00");
  const [aLugar, setALugar] = useState("");
  const [aResp, setAResp] = useState("");
  const [aDesc, setADesc] = useState("");
  const [savingAct, setSavingAct] = useState(false);
  const [actError, setActError] = useState<string | null>(null);

  // Categories modal
  const [catOpen, setCatOpen] = useState(false);
  const [catNombre, setCatNombre] = useState("");
  const [catColor, setCatColor] = useState(CAT_COLORS[0]!);
  const [catIcono, setCatIcono] = useState("Users");

  // Hitos modal
  const [hitosOpen, setHitosOpen] = useState(false);

  // Exporting state (hides inline edit buttons during capture)
  const [isExporting, setIsExporting] = useState(false);

  const openCreateAct = () => {
    setEditingAct(null);
    setATitulo("");
    setACatId(categories[0]?.id ?? "");
    setAFecha(currentDayIso);
    setAInicio("09:00");
    setAFin("10:00");
    setALugar("");
    setAResp("");
    setADesc("");
    setActError(null);
    setActOpen(true);
  };

  const openEditAct = (a: ActividadCronogramaCampamentoDto) => {
    setEditingAct(a);
    setATitulo(a.titulo);
    setACatId(a.categoriaId ?? "");
    setAFecha(a.fecha);
    setAInicio(a.horaInicio);
    setAFin(a.horaFin);
    setALugar(a.lugar);
    setAResp(a.responsable ?? "");
    setADesc(a.descripcion);
    setActError(null);
    setActOpen(true);
  };

  const handleSaveAct = async (e: FormEvent) => {
    e.preventDefault();
    setActError(null);
    if (
      aFecha < activeCampamento.fechaInicio ||
      aFecha > activeCampamento.fechaFin
    ) {
      setActError(
        `La fecha debe estar entre ${formatDateAR(activeCampamento.fechaInicio)} y ${formatDateAR(activeCampamento.fechaFin)}.`
      );
      return;
    }
    if (aFin <= aInicio) {
      setActError("La hora de fin debe ser posterior a la hora de inicio.");
      return;
    }
    setSavingAct(true);
    try {
      const payload = {
        titulo: aTitulo.trim(),
        categoriaId: aCatId || null,
        fecha: aFecha,
        horaInicio: aInicio,
        horaFin: aFin,
        lugar: aLugar.trim(),
        responsable: aResp.trim() || null,
        descripcion: aDesc.trim()
      };
      if (editingAct) {
        await campamentosAdapter.actualizarActividadCronograma(
          activeCampamento.id,
          editingAct.id,
          payload
        );
      } else {
        await campamentosAdapter.crearActividadCronograma(
          activeCampamento.id,
          payload
        );
      }
      await queryClient.invalidateQueries({
        queryKey: ["actividades", activeCampamento.id]
      });
      setSelectedDay(aFecha);
      setActOpen(false);
      showSnackbar({
        message: editingAct ? "Actividad actualizada." : "Actividad agregada.",
        tone: "success"
      });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg =
        err instanceof Error ? err.message : "No se pudo guardar la actividad.";
      if (status === 409) {
        setActError(
          msg ||
            "Este horario se superpone con otra actividad y el solapamiento está bloqueado."
        );
      } else {
        setActError(msg);
      }
    } finally {
      setSavingAct(false);
    }
  };

  const handleDeleteAct = async (a: ActividadCronogramaCampamentoDto) => {
    if (!window.confirm(`¿Eliminar "${a.titulo}"?`)) return;
    try {
      await campamentosAdapter.eliminarActividadCronograma(
        activeCampamento.id,
        a.id
      );
      await queryClient.invalidateQueries({
        queryKey: ["actividades", activeCampamento.id]
      });
      showSnackbar({ message: "Actividad eliminada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const handleToggleOverlap = async () => {
    setMenuOpen(false);
    try {
      await campamentosAdapter.actualizarConfigCronograma(activeCampamento.id, {
        permitirSolapamientoCronograma:
          !activeCampamento.permitirSolapamientoCronograma
      });
      await queryClient.invalidateQueries({ queryKey: ["campamentos"] });
      showSnackbar({
        message: activeCampamento.permitirSolapamientoCronograma
          ? "Solapamiento bloqueado."
          : "Solapamiento permitido.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo actualizar.",
        tone: "error"
      });
    }
  };

  const persistDayHitosOptimistic = (nextConfig: NormalizedDayHitosConfig) => {
    const nextMap: Record<string, unknown> = {
      ...(activeCampamento.hitosCronogramaPorDia ?? {}),
      [currentDayIso]: {
        ocultarEtiquetas: nextConfig.ocultarEtiquetas,
        hitos: nextConfig.hitos.map((h) => ({
          id: h.id,
          icono: h.icono,
          etiqueta: h.etiqueta
        }))
      }
    };

    runDebouncedOptimisticMutation<CampamentoListItem[]>({
      queryClient,
      queryKey: ["campamentos"],
      debounceMs: 300,
      updater: (prev) =>
        prev.map((c) =>
          c.id === activeCampamento.id
            ? { ...c, hitosCronogramaPorDia: nextMap }
            : c
        ),
      mutationFn: () =>
        campamentosAdapter.actualizarConfigCronograma(activeCampamento.id, {
          hitosCronogramaPorDia: nextMap as NonNullable<
            Parameters<typeof campamentosAdapter.actualizarConfigCronograma>[1]["hitosCronogramaPorDia"]
          >
        }),
      onError: (err) => {
        showSnackbar({
          message:
            err instanceof Error
              ? err.message
              : "No se pudieron guardar los hitos.",
          tone: "error"
        });
      }
    });
  };

  const handleToggleHito = (hitoIconId: string) => {
    const existingIdx = currentHitos.findIndex((h) => h.icono === hitoIconId);
    if (existingIdx >= 0) {
      persistDayHitosOptimistic({
        ocultarEtiquetas: currentHitosConfig.ocultarEtiquetas,
        hitos: currentHitos.filter((h) => h.icono !== hitoIconId)
      });
      return;
    }
    if (currentHitos.length >= 4) {
      showSnackbar({
        message: "Podés asignar hasta 4 hitos por día.",
        tone: "warning"
      });
      return;
    }
    const def = CRONOGRAMA_HITOS_CATALOG.find((c) => c.id === hitoIconId);
    persistDayHitosOptimistic({
      ocultarEtiquetas: currentHitosConfig.ocultarEtiquetas,
      hitos: [
        ...currentHitos,
        {
          id: `${hitoIconId}-${Date.now()}`,
          icono: hitoIconId,
          etiqueta: def?.label ?? hitoIconId
        }
      ]
    });
  };

  const handleRenameHito = (hitoId: string, nextLabel: string) => {
    persistDayHitosOptimistic({
      ocultarEtiquetas: currentHitosConfig.ocultarEtiquetas,
      hitos: currentHitos.map((h) =>
        h.id === hitoId ? { ...h, etiqueta: nextLabel.slice(0, 40) } : h
      )
    });
  };

  const handleToggleOcultarEtiquetas = () => {
    persistDayHitosOptimistic({
      ocultarEtiquetas: !currentHitosConfig.ocultarEtiquetas,
      hitos: currentHitos
    });
  };

  const handleCreateCat = async (e: FormEvent) => {
    e.preventDefault();
    if (!catNombre.trim()) return;
    try {
      await campamentosAdapter.crearCategoriaCronograma(activeCampamento.id, {
        nombre: catNombre.trim(),
        color: catColor,
        icono: catIcono,
        orden: categories.length
      });
      setCatNombre("");
      await queryClient.invalidateQueries({
        queryKey: ["cronograma-categorias", activeCampamento.id]
      });
      showSnackbar({ message: "Categoría creada.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo crear.",
        tone: "error"
      });
    }
  };

  const handleDeleteCat = async (catId: string) => {
    if (!window.confirm("¿Eliminar esta categoría?")) return;
    try {
      await campamentosAdapter.eliminarCategoriaCronograma(
        activeCampamento.id,
        catId
      );
      if (categoryFilter === catId) setCategoryFilter("ALL");
      await queryClient.invalidateQueries({
        queryKey: ["cronograma-categorias", activeCampamento.id]
      });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar.",
        tone: "error"
      });
    }
  };

  const waitNextFrame = () =>
    new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

  const handleExport = async (format: "jpeg" | "pdf") => {
    if (isExporting) return;
    setExportMenuOpen(false);
    setExportSheetOpen(false);
    setIsExporting(true);
    try {
      await waitNextFrame();
      if (!exportPosterRef.current) {
        throw new Error("No se encontró el contenedor del póster.");
      }
      const dataUrl = await toJpeg(exportPosterRef.current, {
        quality: 0.95,
        pixelRatio: 2,
        backgroundColor: "#FDFBF7"
      });
      const fileBase = `cronograma-${currentDayIso}`;
      if (format === "jpeg") {
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `${fileBase}.jpg`;
        a.click();
      } else {
        const pdf = new jsPDF({
          orientation: "portrait",
          unit: "mm",
          format: "a4"
        });
        const imgProps = pdf.getImageProperties(dataUrl);
        const pageW = pdf.internal.pageSize.getWidth() - 16;
        const imgH = (imgProps.height * pageW) / imgProps.width;
        pdf.addImage(dataUrl, "JPEG", 8, 8, pageW, imgH);
        pdf.save(`${fileBase}.pdf`);
      }
      showSnackbar({
        message: `Cronograma exportado en ${format.toUpperCase()}.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo exportar el cronograma.",
        tone: "error"
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header principal */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
            <CalendarClock className="h-5 w-5 text-[var(--primary)]" />
            <span>Cronograma de Actividades</span>
          </h1>
          <p className="text-[13px] tabular-nums text-[var(--text-muted)]">
            {formatDateAR(activeCampamento.fechaInicio)} al{" "}
            {formatDateAR(activeCampamento.fechaFin)} ·{" "}
            {activeCampamento.permitirSolapamientoCronograma
              ? "Solapamiento permitido"
              : "Solapamiento bloqueado"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={openCreateAct}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Nueva Actividad</span>
            </button>
          )}

          {canConfig && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Más opciones del cronograma"
                className="inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
              >
                <MoreHorizontal className="h-5 w-5" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-64 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-1.5 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setCatOpen(true);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-[var(--bg)]"
                  >
                    <Tag className="h-4 w-4 text-[var(--primary)]" />
                    <span>Gestionar categorías</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleOverlap}
                    className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3.5 text-left text-[13px] font-medium hover:bg-[var(--bg)]"
                  >
                    <span className="flex items-center gap-2.5">
                      <AlertTriangle className="h-4 w-4 text-amber-600" />
                      <span>
                        {activeCampamento.permitirSolapamientoCronograma
                          ? "Bloquear solapamiento"
                          : "Permitir solapamiento"}
                      </span>
                    </span>
                    {activeCampamento.permitirSolapamientoCronograma && (
                      <Check className="h-4 w-4 text-[var(--primary)]" />
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sub-toolbar: Línea de tiempo / Vista Póster · 24h / AM/PM · Exportar */}
      <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        {/* Fila 1 (mobile): segmented toggle vista + formato horario */}
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start">
          <div className="flex min-w-0 flex-1 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5 sm:flex-none">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold sm:flex-none sm:px-3 ${
                viewMode === "timeline"
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <LayoutList className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Lista</span>
              <span className="hidden sm:inline">Línea de tiempo</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("poster")}
              className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12px] font-semibold sm:flex-none sm:px-3 ${
                viewMode === "poster"
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Póster</span>
              <span className="hidden sm:inline">Vista Póster</span>
            </button>
          </div>

          <div className="flex shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
            {(["24h", "12h"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setTimeFormat(fmt)}
                className={`min-h-[38px] rounded-lg px-2 text-[12px] font-semibold sm:px-2.5 ${
                  timeFormat === fmt
                    ? "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)]"
                    : "text-[var(--text-muted)]"
                }`}
              >
                {fmt === "24h" ? "24h" : "AM/PM"}
              </button>
            ))}
          </div>
        </div>

        {/* Fila 2 (mobile): Exportar abre BottomSheet; Desktop: popover anclado a right-0 */}
        <div className="flex sm:hidden">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => setExportSheetOpen(true)}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[13px] font-semibold text-[var(--text)] disabled:opacity-50"
          >
            <Download className="h-4 w-4 text-[var(--primary)]" />
            <span>{isExporting ? "Exportando..." : "Exportar cronograma"}</span>
          </button>
        </div>

        <div className="relative hidden sm:block" ref={exportMenuRef}>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => setExportMenuOpen((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[12px] font-semibold text-[var(--text)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExporting ? "Exportando..." : "Exportar"}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-70" />
          </button>
          {exportMenuOpen && (
            <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-60 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] py-1.5 shadow-lg">
              <button
                type="button"
                onClick={() => void handleExport("jpeg")}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-[var(--bg)]"
              >
                <FileImage className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>Exportar imagen JPEG</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExport("pdf")}
                className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-[13px] font-medium hover:bg-[var(--bg)]"
              >
                <Download className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                <span>Exportar documento PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* BottomSheet Exportar (mobile) */}
      <BottomSheet
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        title="Exportar cronograma"
        subtitle={`Día ${dayIndex + 1} · ${formatDateAR(currentDayIso)}`}
      >
        <div className="space-y-2.5 pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport("jpeg")}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-left text-[14.5px] font-semibold text-[var(--text)] active:bg-black/[0.03] disabled:opacity-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <FileImage className="h-4 w-4" />
            </span>
            <span className="flex-1">Exportar imagen JPEG (para WhatsApp)</span>
          </button>
          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExport("pdf")}
            className="flex min-h-[52px] w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-left text-[14.5px] font-semibold text-[var(--text)] active:bg-black/[0.03] disabled:opacity-50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-soft)] text-[var(--primary)]">
              <Download className="h-4 w-4" />
            </span>
            <span className="flex-1">Exportar documento PDF</span>
          </button>
        </div>
      </BottomSheet>

      {/* Chips de filtro por categoría */}
      {categories.length > 0 && (
        <div
          data-horizontal-scroll="true"
          className="no-scrollbar flex touch-pan-x gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold ${
              categoryFilter === "ALL"
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
            }`}
          >
            <span>Todas</span>
            <span className="tabular-nums opacity-80">
              {dayActivitiesAll.length}
            </span>
          </button>
          {categories.map((cat) => {
            const count = dayActivitiesAll.filter(
              (a) => a.categoriaId === cat.id
            ).length;
            const active = categoryFilter === cat.id;
            const CatIcon = resolveCategoryIcon(cat);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold ${
                  active
                    ? "border-transparent text-white"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
                style={active ? { backgroundColor: cat.color } : undefined}
              >
                <CatIcon
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={1.75}
                  style={{ color: active ? "#FFFFFF" : cat.color }}
                />
                <span>{cat.nombre}</span>
                <span className="tabular-nums opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Pestañas de días */}
      <div
        data-horizontal-scroll="true"
        className="no-scrollbar flex touch-pan-x gap-1 overflow-x-auto border-b border-[var(--border)]"
      >
        {days.map((dIso, idx) => {
          const label = formatDayTabLabel(dIso, idx);
          const active = dIso === currentDayIso;
          return (
            <button
              key={dIso}
              type="button"
              onClick={() => setSelectedDay(dIso)}
              className={`min-h-[46px] shrink-0 border-b-2 px-4 text-left transition-colors ${
                active
                  ? "border-[var(--primary)] text-[var(--primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <span className="block text-[13px] font-bold">{label.short}</span>
              <span className="block text-[11px] tabular-nums opacity-80">
                {label.dateLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Contenido principal */}
      {isLoading ? (
        <Card className="p-10 text-center text-[14px] text-[var(--text-muted)] shadow-none">
          Cargando actividades del cronograma...
        </Card>
      ) : viewMode === "poster" ? (
        <SchedulePosterView
          campName={activeCampamento.nombre}
          dayIso={currentDayIso}
          dayIndex={dayIndex}
          activities={dayActivitiesFiltered}
          categories={categories}
          hitos={currentHitos}
          ocultarEtiquetasHitos={currentHitosConfig.ocultarEtiquetas}
          timeFormat={timeFormat}
          canEdit={canEdit}
          exportMode={false}
          onEditActivity={openEditAct}
          onOpenHitosEditor={() => setHitosOpen(true)}
        />
      ) : clusters.length === 0 ? (
        <Card className="flex flex-col items-center gap-2 border-dashed p-10 text-center shadow-none">
          <Clock className="h-7 w-7 text-[var(--text-muted)]" />
          <p className="text-[15px] font-semibold">
            Sin actividades programadas para este día
          </p>
          <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
            {categoryFilter !== "ALL"
              ? "Probá quitando el filtro de categoría para ver todas las actividades."
              : "Agregá la primera actividad del día con el botón superior."}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {clusters.map((cluster) => {
            const isParallel = cluster.items.length > 1;
            return (
              <div key={cluster.id} className="space-y-1.5">
                {isParallel && (
                  <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                    <Clock className="h-3 w-3" />
                    <span>
                      En paralelo ·{" "}
                      {formatScheduleTime(cluster.horaInicio, timeFormat)} –{" "}
                      {formatScheduleTime(cluster.horaFin, timeFormat)}
                    </span>
                  </p>
                )}
                <div
                  className={`grid grid-cols-1 gap-2.5 ${
                    isParallel ? "md:grid-cols-2" : ""
                  }`}
                >
                  {cluster.items.map((act) => {
                    const cat = act.categoriaId
                      ? catMap.get(act.categoriaId)
                      : undefined;
                    const color = cat?.color || "#2D6A4F";

                    return (
                      <div
                        key={act.id}
                        className="flex items-stretch overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]"
                      >
                        <div
                          className="w-1.5 shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <div className="flex flex-1 flex-wrap items-start justify-between gap-3 p-3.5 sm:p-4">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="rounded-lg px-2 py-0.5 text-[12px] font-bold tabular-nums text-white"
                                style={{ backgroundColor: color }}
                              >
                                {formatScheduleTime(act.horaInicio, timeFormat)} –{" "}
                                {formatScheduleTime(act.horaFin, timeFormat)}
                              </span>
                              {cat && (
                                <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                                  {cat.nombre}
                                </span>
                              )}
                            </div>

                            <h3 className="text-[15px] font-bold text-[var(--text)]">
                              {act.titulo}
                            </h3>

                            {(act.lugar || act.responsable) && (
                              <div className="flex flex-wrap items-center gap-3 text-[12px] text-[var(--text-muted)]">
                                {act.lugar && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5" />
                                    {act.lugar}
                                  </span>
                                )}
                                {act.responsable && (
                                  <span className="inline-flex items-center gap-1">
                                    <User className="h-3.5 w-3.5" />
                                    {act.responsable}
                                  </span>
                                )}
                              </div>
                            )}

                            {act.descripcion && (
                              <p className="text-[13px] text-[var(--text-muted)]">
                                {act.descripcion}
                              </p>
                            )}
                          </div>

                          {canEdit && (
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditAct(act)}
                                aria-label={`Editar ${act.titulo}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                              >
                                <Pencil className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAct(act)}
                                aria-label={`Eliminar ${act.titulo}`}
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Crear / Editar Actividad */}
      <BottomSheet
        open={actOpen}
        onClose={() => setActOpen(false)}
        title={editingAct ? "Editar Actividad" : "Nueva Actividad"}
      >
        <form onSubmit={handleSaveAct} className="space-y-4">
          {actError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{actError}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Título</label>
            <input
              type="text"
              required
              value={aTitulo}
              onChange={(e) => setATitulo(e.target.value)}
              placeholder="Ej. Plenaria de apertura"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Día</label>
              <select
                value={aFecha}
                onChange={(e) => setAFecha(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                {days.map((d, i) => (
                  <option key={d} value={d}>
                    {formatDayTabLabel(d, i).full}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Categoría</label>
              <select
                value={aCatId}
                onChange={(e) => setACatId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                <option value="">General</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Inicio</label>
              <input
                type="time"
                required
                value={aInicio}
                onChange={(e) => setAInicio(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Fin</label>
              <input
                type="time"
                required
                value={aFin}
                onChange={(e) => setAFin(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Lugar (opcional)</label>
              <input
                type="text"
                value={aLugar}
                onChange={(e) => setALugar(e.target.value)}
                placeholder="Ej. Salón principal"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">
                Responsable (opcional)
              </label>
              <input
                type="text"
                value={aResp}
                onChange={(e) => setAResp(e.target.value)}
                placeholder="Nombre del encargado"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">
              Descripción / notas (opcional)
            </label>
            <textarea
              rows={2}
              value={aDesc}
              onChange={(e) => setADesc(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingAct}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
          >
            {savingAct
              ? "Guardando..."
              : editingAct
                ? "Guardar cambios"
                : "Agregar actividad"}
          </button>
        </form>
      </BottomSheet>

      {/* Modal Gestionar Categorías */}
      <BottomSheet
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title="Categorías del Cronograma"
      >
        <div className="space-y-4">
          <form onSubmit={handleCreateCat} className="space-y-3">
            <input
              type="text"
              required
              value={catNombre}
              onChange={(e) => setCatNombre(e.target.value)}
              placeholder="Ej. Reunión General, Juego, Comida..."
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Ícono de la categoría
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_ICON_OPTIONS.map((iconName) => {
                  const IconComp = CATEGORY_ICON_MAP[iconName]!;
                  const selected = catIcono === iconName;
                  return (
                    <button
                      key={iconName}
                      type="button"
                      onClick={() => setCatIcono(iconName)}
                      aria-label={`Ícono ${iconName}`}
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                        selected
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                      }`}
                    >
                      <IconComp className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {CAT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setCatColor(hex)}
                    aria-label={`Color ${hex}`}
                    className={`h-8 w-8 rounded-full border-2 ${
                      catColor === hex
                        ? "scale-110 border-[var(--text)]"
                        : "border-transparent"
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
              >
                <Plus className="h-4 w-4" />
                <span>Crear</span>
              </button>
            </div>
          </form>

          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
            {categories.length === 0 ? (
              <p className="p-4 text-center text-[13px] text-[var(--text-muted)]">
                Todavía no hay categorías personalizadas.
              </p>
            ) : (
              categories.map((c) => {
                const CatIcon = resolveCategoryIcon(c);
                return (
                <div
                  key={c.id}
                  className="flex items-center justify-between px-3 py-2.5 text-[14px]"
                >
                  <div className="flex items-center gap-2">
                    <CatIcon
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                      style={{ color: c.color }}
                    />
                    <span className="font-medium">{c.nombre}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCat(c.id)}
                    aria-label={`Eliminar ${c.nombre}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                );
              })
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Modal Editar Hitos del Día (catálogo de 24 íconos + etiquetas editables) */}
      <BottomSheet
        open={hitosOpen}
        onClose={() => setHitosOpen(false)}
        title={`Hitos de ${formatDayTabLabel(currentDayIso, dayIndex).full}`}
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] text-[var(--text-muted)]">
              Elegí hasta 4 íconos para la cabecera del póster ({currentHitos.length}/4).
            </p>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={currentHitosConfig.ocultarEtiquetas}
                onChange={handleToggleOcultarEtiquetas}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
              />
              <span>Solo íconos (ocultar texto)</span>
            </label>
          </div>

          {currentHitos.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Seleccionados — editá la etiqueta
              </p>
              <div className="space-y-2">
                {currentHitos.map((h) => {
                  const def = CRONOGRAMA_HITOS.find((c) => c.id === h.icono);
                  const Icon = def?.Icon ?? Sparkles;
                  return (
                    <div key={h.id} className="flex items-center gap-2">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]">
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <input
                        type="text"
                        value={h.etiqueta}
                        maxLength={40}
                        onChange={(e) => handleRenameHito(h.id, e.target.value)}
                        placeholder={def?.label ?? "Etiqueta del hito"}
                        className="min-h-[40px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[15px] md:text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => handleToggleHito(h.icono)}
                        aria-label={`Quitar ${h.etiqueta}`}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:border-red-300 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid max-h-[340px] grid-cols-2 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3">
            {CRONOGRAMA_HITOS.map((h) => {
              const Icon = h.Icon;
              const active = currentHitos.some((x) => x.icono === h.id);
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleToggleHito(h.id)}
                  className={`flex min-h-[46px] items-center gap-2 rounded-xl border px-2.5 text-left text-[12px] font-semibold transition-colors ${
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span className="truncate">{h.label}</span>
                  {active && <Check className="ml-auto h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>

      {/* Póster offscreen (794px) para exportación nítida JPEG/PDF sin alterar la vista activa */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: "-99999px",
          top: 0,
          pointerEvents: "none",
          zIndex: -1
        }}
      >
        <div ref={exportPosterRef}>
          <SchedulePosterView
            campName={activeCampamento.nombre}
            dayIso={currentDayIso}
            dayIndex={dayIndex}
            activities={dayActivitiesFiltered}
            categories={categories}
            hitos={currentHitos}
            ocultarEtiquetasHitos={currentHitosConfig.ocultarEtiquetas}
            timeFormat={timeFormat}
            canEdit={false}
            exportMode={true}
          />
        </div>
      </div>
    </div>
  );
}
