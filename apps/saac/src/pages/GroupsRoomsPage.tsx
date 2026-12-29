import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  BedDouble,
  BookOpen,
  Crown,
  Download,
  FileSpreadsheet,
  HandHelping,
  LayoutGrid,
  List,
  MapPin,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  UsersRound
} from "lucide-react";
import {
  calcAgeFromIso,
  filterUnassignedForGroups,
  getGroupLeaderLabel,
  type GroupUnassignedSort
} from "@/adapters/campamentos-view.adapter";
import { SwipeableTabPager } from "@/components/mobile/SwipeableTabPager";
import { CampamentoMapaPredioView } from "@/components/subgroups/CampamentoMapaPredioView";
import { DragDropBoard } from "@/components/subgroups/DragDropBoard";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useGruposQuery, useInscripcionesQuery } from "@/hooks/useCampamentosQueries";
import {
  buildGruposExcelReport,
  exportGruposEditorialPdf,
  exportReportToExcel,
  type GrupoCardPdfItem
} from "@/lib/exporters";
import { normalizeSearch } from "@/lib/format";
import { campPermisos, canEditCampamentoContent } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type GrupoConIntegrantes,
  type InscripcionDetalle,
  type RolParticipanteCampamentoDto,
  type TipoGrupoCampamentoDto
} from "@/types/campamentos";

type TabTipo = "EQUIPO" | "HABITACION" | "DEVOCIONAL" | "SERVICIO" | "MAPA";

const TAB_CONFIG: Array<{
  id: TabTipo;
  label: string;
  singular: string;
  Icon: typeof UsersRound;
}> = [
  { id: "EQUIPO", label: "Equipos", singular: "Equipo", Icon: UsersRound },
  { id: "HABITACION", label: "Habitaciones", singular: "Habitación", Icon: BedDouble },
  { id: "DEVOCIONAL", label: "Devocionales", singular: "Devocional", Icon: BookOpen },
  { id: "SERVICIO", label: "Servicio", singular: "Grupo de Servicio", Icon: HandHelping },
  { id: "MAPA", label: "Mapa del Predio", singular: "Pin", Icon: MapPin }
];

const COLOR_SWATCHES = [
  "#2D6A4F",
  "#1B4332",
  "#B45309",
  "#C85A32",
  "#3B82F6",
  "#7C3AED",
  "#0F766E",
  "#64748B"
];

function normSexoShort(sexo: string | null | undefined): "M" | "F" | null {
  const s = (sexo ?? "").trim().toUpperCase();
  if (s === "M" || s === "MASCULINO") return "M";
  if (s === "F" || s === "FEMENINO") return "F";
  return null;
}

export function GroupsRoomsPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const groupsInitialTab = useAppStore((s) => s.groupsInitialTab);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const isPiezasOnly = rol === "PIEZAS" && !accesoTotal;
  const editable = canEditCampamentoContent(activeCampamento.estado);
  const canManageGroupsBase =
    campPermisos.gestionarGrupos(rol, accesoTotal) && editable;
  const canDeleteGroupsBase =
    campPermisos.eliminarGrupo(rol, accesoTotal) && editable;

  const { data: grupos = [], isLoading: loadingGrupos } = useGruposQuery(
    activeCampamento.id
  );
  const { data: inscripciones = [], isLoading: loadingInsc } =
    useInscripcionesQuery(activeCampamento.id);

  const [activeTab, setActiveTab] = useState<TabTipo>(
    isPiezasOnly ? "HABITACION" : groupsInitialTab
  );

  useEffect(() => {
    if (!isPiezasOnly) {
      setActiveTab(groupsInitialTab);
    }
  }, [groupsInitialTab, isPiezasOnly]);
  const [sexoFilter, setSexoFilter] = useState<"ALL" | "F" | "M">("ALL");
  const [rolFilter, setRolFilter] = useState<"ALL" | RolParticipanteCampamentoDto>("ALL");
  const [edadMin, setEdadMin] = useState("");
  const [edadMax, setEdadMax] = useState("");
  const [soloAsisten, setSoloAsisten] = useState(true);
  const [sortBy, setSortBy] = useState<GroupUnassignedSort>("az");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [participantSearch, setParticipantSearch] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [focusGroupId, setFocusGroupId] = useState<string>("ALL");
  const [compact, setCompact] = useState(true);
  const [busyAssign, setBusyAssign] = useState(false);

  // Create / Edit Group sheet
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<GrupoConIntegrantes | null>(null);
  const [gNombre, setGNombre] = useState("");
  const [gTipo, setGTipo] = useState<TipoGrupoCampamentoDto>("EQUIPO");
  const [gCapacidad, setGCapacidad] = useState("");
  const [gSexo, setGSexo] = useState<"MIXTO" | "F" | "M">("MIXTO");
  const [gColor, setGColor] = useState(COLOR_SWATCHES[0]!);
  const [gDesc, setGDesc] = useState("");
  const [savingGroup, setSavingGroup] = useState(false);

  // Manage Group members sheet
  const [manageGroupId, setManageGroupId] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState("");

  useEffect(() => {
    setFocusGroupId("ALL");
  }, [activeTab]);

  const canEditActiveTab =
    activeTab === "MAPA"
      ? false
      : isPiezasOnly
        ? activeTab === "HABITACION" && editable
        : canManageGroupsBase;
  const canEditMapaPredio =
    campPermisos.editarMapaPredio(rol, accesoTotal) && editable;
  const canDeleteActiveTab = isPiezasOnly
    ? activeTab === "HABITACION" && editable
    : canDeleteGroupsBase;

  const activeTabMeta = TAB_CONFIG.find((t) => t.id === activeTab) ?? TAB_CONFIG[0]!;

  const inscById = useMemo(
    () => new Map(inscripciones.map((i) => [i.id, i])),
    [inscripciones]
  );

  const gruposDelTab = useMemo(
    () =>
      grupos
        .filter((g) => g.tipo === activeTab)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [activeTab, grupos]
  );

  const asignadosEnTab = useMemo(() => {
    const set = new Set<string>();
    for (const g of gruposDelTab) {
      for (const id of g.integrantesIds) set.add(id);
    }
    return set;
  }, [gruposDelTab]);

  const asistentes = useMemo(
    () => inscripciones.filter((i) => i.asiste),
    [inscripciones]
  );

  // Semántica N:M real: "SIN ASIGNAR" aplica únicamente al tipo de la pestaña activa.
  const unassignedFiltrados = useMemo(
    () =>
      filterUnassignedForGroups(inscripciones, asignadosEnTab, {
        query: participantSearch,
        sexo: sexoFilter,
        rol: rolFilter,
        edadMin,
        edadMax,
        soloAsisten,
        sortBy
      }),
    [
      asignadosEnTab,
      edadMax,
      edadMin,
      inscripciones,
      participantSearch,
      rolFilter,
      sexoFilter,
      soloAsisten,
      sortBy
    ]
  );

  const activeAdvancedCount =
    (rolFilter !== "ALL" ? 1 : 0) +
    (edadMin.trim() ? 1 : 0) +
    (edadMax.trim() ? 1 : 0) +
    (!soloAsisten ? 1 : 0) +
    (sortBy !== "az" ? 1 : 0);

  const clearAdvancedFilters = () => {
    setRolFilter("ALL");
    setEdadMin("");
    setEdadMax("");
    setSoloAsisten(true);
    setSortBy("az");
  };

  const gruposFiltrados = useMemo(() => {
    const gq = normalizeSearch(groupSearch);
    const pq = normalizeSearch(participantSearch);
    return gruposDelTab.filter((g) => {
      if (focusGroupId !== "ALL" && g.id !== focusGroupId) return false;
      if (sexoFilter !== "ALL") {
        const r = (g.restriccionSexo ?? "MIXTO").toUpperCase();
        if (r !== "MIXTO" && r !== sexoFilter) return false;
      }
      if (gq && !normalizeSearch(g.nombre).includes(gq)) return false;
      if (pq) {
        const matchMember = g.integrantesIds.some((id) => {
          const m = inscById.get(id);
          if (!m) return false;
          return normalizeSearch(`${m.apellido} ${m.nombre} ${m.dni ?? ""}`).includes(pq);
        });
        const matchName = normalizeSearch(g.nombre).includes(pq);
        if (!matchMember && !matchName) return false;
      }
      return true;
    });
  }, [focusGroupId, groupSearch, gruposDelTab, inscById, participantSearch, sexoFilter]);

  const manageGroup = useMemo(
    () => (manageGroupId ? grupos.find((g) => g.id === manageGroupId) ?? null : null),
    [grupos, manageGroupId]
  );

  const manageCandidates = useMemo(() => {
    if (!manageGroup) return [];
    const currentSet = new Set(manageGroup.integrantesIds);
    const q = normalizeSearch(memberSearch);
    const rule = (manageGroup.restriccionSexo ?? "MIXTO").toUpperCase();

    return asistentes
      .filter((i) => {
        if (currentSet.has(i.id)) return false;
        if (rule === "F" || rule === "M") {
          const sx = normSexoShort(i.sexo);
          if (sx && sx !== rule) return false;
        }
        if (!q) return true;
        return normalizeSearch(`${i.apellido} ${i.nombre} ${i.dni ?? ""}`).includes(q);
      })
      .sort((a, b) =>
        `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
      )
      .slice(0, 30);
  }, [asistentes, manageGroup, memberSearch]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["grupos", activeCampamento.id] });

  const openCreateGroup = () => {
    setEditingGroup(null);
    setGNombre("");
    setGTipo(activeTab === "MAPA" ? "HABITACION" : activeTab);
    setGCapacidad(activeTab === "HABITACION" ? "8" : "");
    setGSexo("MIXTO");
    setGColor(COLOR_SWATCHES[gruposDelTab.length % COLOR_SWATCHES.length]!);
    setGDesc("");
    setGroupSheetOpen(true);
  };

  const openEditGroup = (g: GrupoConIntegrantes) => {
    setEditingGroup(g);
    setGNombre(g.nombre);
    setGTipo(g.tipo);
    setGCapacidad(g.capacidad ? String(g.capacidad) : "");
    const sx = (g.restriccionSexo ?? "MIXTO").toUpperCase();
    setGSexo(sx === "F" ? "F" : sx === "M" ? "M" : "MIXTO");
    setGColor(g.color || COLOR_SWATCHES[0]!);
    setGDesc(g.descripcion ?? "");
    setGroupSheetOpen(true);
  };

  const handleSaveGroup = async (e: FormEvent) => {
    e.preventDefault();
    if (!gNombre.trim()) return;
    setSavingGroup(true);
    try {
      const capNum = gCapacidad.trim() ? Number(gCapacidad) : null;
      if (capNum !== null && (!Number.isFinite(capNum) || capNum < 1)) {
        showSnackbar({
          message: "La capacidad debe ser un número mayor a 0.",
          tone: "error"
        });
        setSavingGroup(false);
        return;
      }

      if (editingGroup) {
        await campamentosAdapter.actualizarGrupo(
          activeCampamento.id,
          editingGroup.id,
          {
            nombre: gNombre.trim(),
            tipo: gTipo,
            capacidad: capNum,
            restriccionSexo: gSexo,
            color: gColor,
            descripcion: gDesc.trim()
          }
        );
        showSnackbar({ message: "Grupo actualizado.", tone: "success" });
      } else {
        await campamentosAdapter.crearGrupo(activeCampamento.id, {
          nombre: gNombre.trim(),
          tipo: gTipo,
          capacidad: capNum,
          restriccionSexo: gSexo,
          color: gColor,
          descripcion: gDesc.trim()
        });
        showSnackbar({ message: "Grupo creado.", tone: "success" });
      }
      await invalidate();
      setGroupSheetOpen(false);
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo guardar el grupo.",
        tone: "error"
      });
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (g: GrupoConIntegrantes) => {
    if (
      !window.confirm(
        `¿Eliminar "${g.nombre}"? Sus integrantes no se borran del campamento.`
      )
    ) {
      return;
    }
    try {
      await campamentosAdapter.eliminarGrupo(activeCampamento.id, g.id);
      if (manageGroupId === g.id) setManageGroupId(null);
      await invalidate();
      showSnackbar({ message: `"${g.nombre}" eliminado.`, tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo eliminar el grupo.",
        tone: "error"
      });
    }
  };

  const handleAssignMembers = async (
    targetGroup: GrupoConIntegrantes,
    memberIds: string[]
  ) => {
    if (!canEditActiveTab || memberIds.length === 0) return;

    const currentSet = new Set(targetGroup.integrantesIds);
    const toAdd: InscripcionDetalle[] = [];
    const rule = (targetGroup.restriccionSexo ?? "MIXTO").toUpperCase();
    let skippedSex = 0;

    for (const id of memberIds) {
      if (currentSet.has(id)) continue;
      const person = inscById.get(id);
      if (!person) continue;
      if (rule === "F" || rule === "M") {
        const sx = normSexoShort(person.sexo);
        if (sx && sx !== rule) {
          skippedSex += 1;
          continue;
        }
      }
      toAdd.push(person);
    }

    if (toAdd.length === 0) {
      showSnackbar({
        message:
          skippedSex > 0
            ? `No se pudo asignar: "${targetGroup.nombre}" admite solo ${rule === "F" ? "mujeres" : "varones"}.`
            : "Las personas seleccionadas ya pertenecen a este grupo.",
        tone: "warning"
      });
      return;
    }

    if (
      targetGroup.capacidad &&
      targetGroup.capacidad > 0 &&
      targetGroup.integrantesIds.length + toAdd.length > targetGroup.capacidad
    ) {
      const free = Math.max(0, targetGroup.capacidad - targetGroup.integrantesIds.length);
      showSnackbar({
        message: `Cupo insuficiente en "${targetGroup.nombre}" (quedan ${free} lugar${free === 1 ? "" : "es"} libre${free === 1 ? "" : "s"}).`,
        tone: "warning"
      });
      return;
    }

    setBusyAssign(true);
    try {
      let okCount = 0;
      for (const p of toAdd) {
        await campamentosAdapter.asignarGrupo(activeCampamento.id, {
          grupoId: targetGroup.id,
          inscripcionId: p.id,
          esCapitan: false
        });
        okCount += 1;
      }
      await invalidate();
      const suffix =
        skippedSex > 0 ? ` (${skippedSex} omitido${skippedSex === 1 ? "" : "s"} por sexo)` : "";
      showSnackbar({
        message: `${okCount} asignado${okCount === 1 ? "" : "s"} a "${targetGroup.nombre}"${suffix}.`,
        tone: "success"
      });
    } catch (err) {
      await invalidate();
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo asignar.",
        tone: "error"
      });
    } finally {
      setBusyAssign(false);
    }
  };

  const handleRemoveMember = async (
    group: GrupoConIntegrantes,
    inscripcionId: string
  ) => {
    try {
      await campamentosAdapter.quitarDeGrupo(
        activeCampamento.id,
        group.id,
        inscripcionId
      );
      await invalidate();
      showSnackbar({ message: "Integrante quitado del grupo.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message: err instanceof Error ? err.message : "No se pudo quitar.",
        tone: "error"
      });
    }
  };

  const handleToggleLeader = async (
    group: GrupoConIntegrantes,
    inscripcionId: string,
    nextVal: boolean
  ) => {
    if (!canEditActiveTab) return;
    const meta = getGroupLeaderLabel(group.tipo);
    try {
      await campamentosAdapter.asignarGrupo(activeCampamento.id, {
        grupoId: group.id,
        inscripcionId,
        esCapitan: nextVal
      });
      await invalidate();
      showSnackbar({
        message: nextVal
          ? `Designado como ${meta.singular.toLowerCase()}.`
          : `Se quitó el rol de ${meta.singular.toLowerCase()}.`,
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo actualizar el rol en el grupo.",
        tone: "error"
      });
    }
  };

  const handleExportPdf = () => {
    const slug = `${activeTabMeta.label.toLowerCase()}-${activeCampamento.nombre
      .toLowerCase()
      .replace(/\s+/g, "-")}`;
    const cards: GrupoCardPdfItem[] = gruposFiltrados.map((g) => {
      const capSet = new Set(g.capitanesIds ?? []);
      const members = g.integrantesIds
        .map((id) => inscById.get(id))
        .filter((m): m is InscripcionDetalle => Boolean(m))
        .sort((a, b) =>
          `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
        );
      let hombres = 0;
      let mujeres = 0;
      const edades: number[] = [];
      for (const m of members) {
        const s = normSexoShort(m.sexo);
        if (s === "M") hombres += 1;
        else if (s === "F") mujeres += 1;
        const age = calcAgeFromIso(m.fechaNacimiento);
        if (age !== null) edades.push(age);
      }
      const demoParts: string[] = [];
      if (mujeres > 0 || hombres > 0) demoParts.push(`${mujeres} F · ${hombres} M`);
      if (edades.length > 0) {
        const avg = (edades.reduce((a, b) => a + b, 0) / edades.length).toFixed(1);
        demoParts.push(`Edad prom. ${avg}`);
      }
      return {
        nombre: g.nombre,
        colorHex: g.color ?? "#1B4D3E",
        reglaSexo:
          g.restriccionSexo === "M"
            ? "Solo M"
            : g.restriccionSexo === "F"
              ? "Solo F"
              : "Mixto",
        capacidad: g.capacidad,
        referentes: members
          .filter((m) => capSet.has(m.id))
          .map((m) => `${m.apellido} ${m.nombre}`),
        resumenDemografico: demoParts.length > 0 ? demoParts.join(" · ") : undefined,
        integrantes: members.map((m) => ({
          nombreCompleto: `${m.apellido} ${m.nombre}`,
          rolLabel: ROL_PARTICIPANTE_LABELS[m.rol],
          edad: calcAgeFromIso(m.fechaNacimiento),
          esReferente: capSet.has(m.id),
          alertaMedica: Boolean(
            m.alergias?.trim() || m.medicacion?.trim() || m.restriccionesAlimentarias?.trim()
          )
        }))
      };
    });
    const sinAsignar = asistentes
      .filter((i) => !asignadosEnTab.has(i.id))
      .sort((a, b) => `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`))
      .map((u) => ({
        nombreCompleto: `${u.apellido} ${u.nombre}`,
        rolLabel: ROL_PARTICIPANTE_LABELS[u.rol]
      }));

    exportGruposEditorialPdf({
      fileNameBase: slug,
      title: activeTabMeta.label,
      subtitle: `${gruposFiltrados.length} ${activeTabMeta.label.toLowerCase()} · ${asignadosEnTab.size} asignados · ${sinAsignar.length} sin asignar`,
      campamentoNombre: activeCampamento.nombre,
      badge: activeTabMeta.label.toUpperCase(),
      cards,
      sinAsignar
    });
  };

  const handleExportExcel = async () => {
    const slug = `${activeTabMeta.label.toLowerCase()}-${activeCampamento.nombre
      .toLowerCase()
      .replace(/\s+/g, "-")}`;
    const doc = buildGruposExcelReport({
      fileNameBase: slug,
      title: `${activeTabMeta.label} — ${activeCampamento.nombre}`,
      campamentoNombre: activeCampamento.nombre,
      grupos: gruposFiltrados.map((g) => {
        const capSet = new Set(g.capitanesIds ?? []);
        const members = g.integrantesIds
          .map((id) => inscById.get(id))
          .filter((m): m is InscripcionDetalle => Boolean(m))
          .sort((a, b) =>
            `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`)
          );
        return {
          nombre: g.nombre,
          reglaSexo:
            g.restriccionSexo === "M"
              ? "Solo M"
              : g.restriccionSexo === "F"
                ? "Solo F"
                : "Mixto",
          capacidad: g.capacidad,
          integrantes: members.map((m) => ({
            apellido: m.apellido,
            nombre: m.nombre,
            dni: m.dni,
            rol: ROL_PARTICIPANTE_LABELS[m.rol],
            esReferente: capSet.has(m.id)
          }))
        };
      })
    });
    await exportReportToExcel(doc);
  };

  const unassignedCountTotal = useMemo(
    () => asistentes.filter((i) => !asignadosEnTab.has(i.id)).length,
    [asignadosEnTab, asistentes]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[var(--text)]">
            Grupos y Habitaciones
          </h1>
          <p className="text-[13px] tabular-nums text-[var(--text-muted)]">
            {gruposDelTab.length} {activeTabMeta.label.toLowerCase()} ·{" "}
            {asignadosEnTab.size} asignados · {unassignedCountTotal} sin asignar
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab !== "MAPA" && (
            <>
              <button
                type="button"
                onClick={() => void handleExportExcel()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                <span>Exportar Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
              >
                <Download className="h-4 w-4" />
                <span>Exportar PDF</span>
              </button>
            </>
          )}
          {canEditActiveTab && (
            <button
              type="button"
              onClick={openCreateGroup}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-[13px] font-semibold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Nuevo {activeTabMeta.singular}</span>
            </button>
          )}
        </div>
      </div>

      {/* 5 Tabs con arrastre 1:1 en mobile */}
      <SwipeableTabPager
        ariaLabel="Secciones de grupos y habitaciones"
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        disableViewportLock
        tabs={TAB_CONFIG.map((t) => {
          const isMapa = t.id === "MAPA";
          const count = isMapa
            ? undefined
            : grupos.filter((g) => g.tipo === t.id).length;
          const Icon = t.Icon;
          return {
            id: t.id,
            label: t.label,
            icon: <Icon className="h-4 w-4" />,
            count,
            render: () => {
              if (isMapa) {
                return (
                  <CampamentoMapaPredioView
                    campamentoId={activeCampamento.id}
                    gruposHabitacion={grupos.filter((g) => g.tipo === "HABITACION")}
                    canEdit={canEditMapaPredio}
                    onManageRoom={(grupoId) => setManageGroupId(grupoId)}
                  />
                );
              }
              if (t.id !== activeTab) {
                return (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--text-muted)]">
                    {count} {t.label.toLowerCase()}
                  </div>
                );
              }
              return (
                <div className="space-y-4">
      {isPiezasOnly && activeTab !== "HABITACION" && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
          Tu rol de Habitaciones permite consultar esta vista en modo solo lectura y editar únicamente la pestaña <strong>Habitaciones</strong>.
        </div>
      )}

      {/* Barra de filtros */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          {/* Sexo */}
          <div className="flex shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
            {(
              [
                { id: "ALL", label: "Todos" },
                { id: "F", label: "F" },
                { id: "M", label: "M" }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSexoFilter(opt.id)}
                className={`min-h-[36px] rounded-lg px-3 text-[13px] font-semibold transition-colors ${
                  sexoFilter === opt.id
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Buscador participantes */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={participantSearch}
              onChange={(e) => setParticipantSearch(e.target.value)}
              placeholder="Buscar participante o DNI..."
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px] text-[var(--text)] md:text-[13px]"
            />
          </div>

          {/* Buscador grupos */}
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={groupSearch}
              onChange={(e) => setGroupSearch(e.target.value)}
              placeholder={`Buscar ${activeTabMeta.singular.toLowerCase()}...`}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px] text-[var(--text)] md:text-[13px]"
            />
          </div>

          {/* Selector rápido de grupo */}
          <select
            value={focusGroupId}
            onChange={(e) => setFocusGroupId(e.target.value)}
            aria-label="Filtrar por grupo específico"
            className="min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)] md:text-[13px]"
          >
            <option value="ALL">Todos ({gruposDelTab.length})</option>
            {gruposDelTab.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nombre} ({g.integrantesIds.length})
              </option>
            ))}
          </select>

          {/* Toggle Filtros Avanzados */}
          <button
            type="button"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition-colors ${
              showAdvancedFilters || activeAdvancedCount > 0
                ? "border-[var(--primary)]/50 bg-[var(--primary-soft)] text-[var(--primary)]"
                : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filtros</span>
            {activeAdvancedCount > 0 && (
              <span className="rounded-full bg-[var(--primary)] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white">
                {activeAdvancedCount}
              </span>
            )}
          </button>

          {/* Toggle Compacta / Expandida */}
          <div className="flex shrink-0 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              onClick={() => setCompact(true)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold ${
                compact
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Compacta</span>
            </button>
            <button
              type="button"
              onClick={() => setCompact(false)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-semibold ${
                !compact
                  ? "bg-[var(--primary)] text-white"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span>Expandida</span>
            </button>
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Rol
                </label>
                <select
                  value={rolFilter}
                  onChange={(e) =>
                    setRolFilter(
                      e.target.value as "ALL" | RolParticipanteCampamentoDto
                    )
                  }
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] text-[var(--text)] md:text-[13px]"
                >
                  <option value="ALL">Todos los roles</option>
                  {(Object.keys(ROL_PARTICIPANTE_LABELS) as RolParticipanteCampamentoDto[]).map(
                    (r) => (
                      <option key={r} value={r}>
                        {ROL_PARTICIPANTE_LABELS[r]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Edad (mín. / máx.)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={edadMin}
                    onChange={(e) => setEdadMin(e.target.value)}
                    placeholder="Mín."
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] tabular-nums md:text-[13px]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={edadMax}
                    onChange={(e) => setEdadMax(e.target.value)}
                    placeholder="Máx."
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] tabular-nums md:text-[13px]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Ordenar sin asignar
                </label>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as GroupUnassignedSort)}
                  className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[16px] text-[var(--text)] md:text-[13px]"
                >
                  <option value="az">Alfabético (A–Z)</option>
                  <option value="age_asc">Edad (menor a mayor)</option>
                  <option value="age_desc">Edad (mayor a menor)</option>
                </select>
              </div>

              <div className="flex flex-col justify-end gap-2">
                <label className="flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-medium text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={soloAsisten}
                    onChange={(e) => setSoloAsisten(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border)] accent-[var(--primary)]"
                  />
                  <span>Solo los que asisten</span>
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Rangos rápidos:
                </span>
                {(
                  [
                    { label: "0–12", min: "0", max: "12" },
                    { label: "13–17", min: "13", max: "17" },
                    { label: "18–29", min: "18", max: "29" },
                    { label: "30+", min: "30", max: "" }
                  ] as const
                ).map((preset) => {
                  const active =
                    edadMin === preset.min && edadMax === preset.max;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setEdadMin("");
                          setEdadMax("");
                        } else {
                          setEdadMin(preset.min);
                          setEdadMax(preset.max);
                        }
                      }}
                      className={`min-h-[32px] rounded-lg border px-2.5 text-[12px] font-semibold tabular-nums transition-colors ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--primary)]/50"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {activeAdvancedCount > 0 && (
                <button
                  type="button"
                  onClick={clearAdvancedFilters}
                  className="text-[12px] font-semibold text-[var(--primary)] hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {loadingGrupos || loadingInsc ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-12 text-center text-[14px] text-[var(--text-muted)]">
          Cargando grupos e integrantes...
        </div>
      ) : (
        <DragDropBoard
          unassigned={unassignedFiltrados}
          groups={gruposFiltrados}
          inscById={inscById}
          compact={compact}
          canEdit={canEditActiveTab}
          canDelete={canDeleteActiveTab}
          showLegacyRoomHint={activeTab === "HABITACION"}
          busyAssign={busyAssign}
          onAssignBulk={handleAssignMembers}
          onManageGroup={(g) => {
            setMemberSearch("");
            setManageGroupId(g.id);
          }}
          onEditGroup={openEditGroup}
          onDeleteGroup={handleDeleteGroup}
          onRemoveMember={handleRemoveMember}
          onToggleLeader={handleToggleLeader}
        />
      )}
                </div>
              );
            }
          };
        })}
      />

      {/* Modal Crear / Editar Grupo */}
      <BottomSheet
        open={groupSheetOpen}
        onClose={() => setGroupSheetOpen(false)}
        title={
          editingGroup
            ? `Editar ${activeTabMeta.singular}`
            : `Nuevo ${activeTabMeta.singular}`
        }
      >
        <form onSubmit={handleSaveGroup} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Nombre</label>
            <input
              type="text"
              required
              value={gNombre}
              onChange={(e) => setGNombre(e.target.value)}
              placeholder={`Ej. ${activeTab === "HABITACION" ? "Pieza 1" : "Equipo Verde"}`}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">Tipo</label>
              <select
                value={gTipo}
                onChange={(e) => setGTipo(e.target.value as TipoGrupoCampamentoDto)}
                disabled={isPiezasOnly}
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
              >
                {TAB_CONFIG.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.singular}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[13px] font-semibold">
                Capacidad máxima (opcional)
              </label>
              <input
                type="number"
                min={1}
                value={gCapacidad}
                onChange={(e) => setGCapacidad(e.target.value)}
                placeholder="Sin tope"
                className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Regla de sexo</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "MIXTO", label: "Mixto" },
                  { id: "F", label: "Solo F" },
                  { id: "M", label: "Solo M" }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGSexo(opt.id)}
                  className={`min-h-[44px] rounded-xl border text-[14px] font-semibold ${
                    gSexo === opt.id
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Color identificador</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setGColor(hex)}
                  aria-label={`Color ${hex}`}
                  className={`h-9 w-9 rounded-full border-2 transition ${
                    gColor === hex
                      ? "scale-110 border-[var(--text)]"
                      : "border-transparent"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[13px] font-semibold">Descripción (opcional)</label>
            <textarea
              rows={2}
              value={gDesc}
              onChange={(e) => setGDesc(e.target.value)}
              placeholder="Ubicación, referente o notas útiles..."
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingGroup}
            className="min-h-[46px] w-full rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
          >
            {savingGroup
              ? "Guardando..."
              : editingGroup
                ? "Guardar cambios"
                : `Crear ${activeTabMeta.singular}`}
          </button>
        </form>
      </BottomSheet>

      {/* Modal Gestionar Integrantes */}
      <BottomSheet
        open={Boolean(manageGroup)}
        onClose={() => setManageGroupId(null)}
        title={manageGroup ? `Gestionar: ${manageGroup.nombre}` : "Gestionar grupo"}
      >
        {manageGroup && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-[13px]">
              <span className="font-semibold tabular-nums">
                {manageGroup.capacidad
                  ? `${manageGroup.integrantesIds.length} / ${manageGroup.capacidad} lugares ocupados`
                  : `${manageGroup.integrantesIds.length} integrantes`}
              </span>
              <div className="flex items-center gap-2">
                {canEditActiveTab && (
                  <button
                    type="button"
                    onClick={() => openEditGroup(manageGroup)}
                    className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-semibold"
                  >
                    Editar datos
                  </button>
                )}
                {canDeleteActiveTab && (
                  <button
                    type="button"
                    onClick={() => handleDeleteGroup(manageGroup)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-[12px] font-semibold text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Eliminar</span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Integrantes actuales ({manageGroup.integrantesIds.length})
              </h3>
              {manageGroup.integrantesIds.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-[13px] text-[var(--text-muted)]">
                  Todavía no hay personas en este grupo.
                </p>
              ) : (
                <div className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
                  {(() => {
                    const leaderMeta = getGroupLeaderLabel(manageGroup.tipo);
                    const LeaderIcon =
                      manageGroup.tipo === "EQUIPO" ? Crown : Star;
                    const leaderSet = new Set(manageGroup.capitanesIds ?? []);
                    return manageGroup.integrantesIds
                      .map((id) => inscById.get(id))
                      .filter((m): m is InscripcionDetalle => Boolean(m))
                      .sort((a, b) => {
                        const aLead = leaderSet.has(a.id) ? 0 : 1;
                        const bLead = leaderSet.has(b.id) ? 0 : 1;
                        if (aLead !== bLead) return aLead - bLead;
                        return `${a.apellido} ${a.nombre}`.localeCompare(
                          `${b.apellido} ${b.nombre}`
                        );
                      })
                      .map((m) => {
                        const isLead = leaderSet.has(m.id);
                        const age = calcAgeFromIso(m.fechaNacimiento);
                        return (
                          <div
                            key={m.id}
                            className={`flex items-center justify-between gap-2 px-3 py-2 text-[13px] ${
                              isLead
                                ? "bg-amber-50/70 dark:bg-amber-950/20"
                                : ""
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="flex items-center gap-1.5 truncate font-medium">
                                {isLead && (
                                  <LeaderIcon className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                                )}
                                <span className="truncate">
                                  {m.apellido} {m.nombre}
                                </span>
                                {isLead && (
                                  <span className="shrink-0 rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
                                    {leaderMeta.singular}
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] tabular-nums text-[var(--text-muted)]">
                                {ROL_PARTICIPANTE_LABELS[m.rol]}
                                {age !== null ? ` · ${age} años` : ""}
                              </p>
                            </div>
                            {canEditActiveTab && (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleLeader(manageGroup, m.id, !isLead)
                                  }
                                  title={
                                    isLead
                                      ? leaderMeta.actionRemove
                                      : leaderMeta.actionAdd
                                  }
                                  aria-label={
                                    isLead
                                      ? leaderMeta.actionRemove
                                      : leaderMeta.actionAdd
                                  }
                                  className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                                    isLead
                                      ? "border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                                      : "border-transparent text-[var(--text-muted)] hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/30"
                                  }`}
                                >
                                  <LeaderIcon className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveMember(manageGroup, m.id)
                                  }
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                                  aria-label={`Quitar a ${m.apellido} ${m.nombre}`}
                                >
                                  <UserMinus className="h-4 w-4" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      });
                  })()}
                </div>
              )}
            </div>

            {canEditActiveTab && (
              <div>
                <h3 className="mb-2 text-[12px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Sumar integrante
                </h3>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Buscar por nombre o DNI..."
                    className="min-h-[42px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-9 pr-3 text-[16px]"
                  />
                </div>
                <div className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-xl border border-[var(--border)]">
                  {manageCandidates.length === 0 ? (
                    <p className="p-4 text-center text-[13px] text-[var(--text-muted)]">
                      No hay candidatos disponibles con estos criterios.
                    </p>
                  ) : (
                    manageCandidates.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">
                            {c.apellido} {c.nombre}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {ROL_PARTICIPANTE_LABELS[c.rol]}
                            {c.sexo ? ` · ${normSexoShort(c.sexo) ?? c.sexo}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAssign}
                          onClick={() => handleAssignMembers(manageGroup, [c.id])}
                          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[var(--primary)] px-2.5 text-[12px] font-semibold text-white disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Agregar</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
