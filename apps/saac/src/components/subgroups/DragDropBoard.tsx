import { useEffect, useMemo, useState, type DragEvent } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Plus,
  Users
} from "lucide-react";
import { calcAgeFromIso } from "@/adapters/campamentos-view.adapter";
import { TeamCard } from "@/components/subgroups/TeamCard";
import {
  ROL_PARTICIPANTE_LABELS,
  type GrupoConIntegrantes,
  type InscripcionDetalle
} from "@/types/campamentos";

interface DragDropBoardProps {
  unassigned: InscripcionDetalle[];
  groups: GrupoConIntegrantes[];
  inscById: Map<string, InscripcionDetalle>;
  compact: boolean;
  canEdit: boolean;
  canDelete: boolean;
  showLegacyRoomHint?: boolean;
  busyAssign: boolean;
  onAssignBulk: (targetGroup: GrupoConIntegrantes, memberIds: string[]) => void;
  onManageGroup: (group: GrupoConIntegrantes) => void;
  onEditGroup: (group: GrupoConIntegrantes) => void;
  onDeleteGroup: (group: GrupoConIntegrantes) => void;
  onRemoveMember: (group: GrupoConIntegrantes, inscripcionId: string) => void;
  onToggleLeader?: (
    group: GrupoConIntegrantes,
    inscripcionId: string,
    nextVal: boolean
  ) => void;
}

const PAGE_SIZE = 10;

function formatSexoShort(sexo: string | null | undefined): string {
  const s = (sexo ?? "").trim().toUpperCase();
  if (s === "M" || s === "MASCULINO") return "M";
  if (s === "F" || s === "FEMENINO") return "F";
  return "";
}

export function DragDropBoard({
  unassigned,
  groups,
  inscById,
  compact,
  canEdit,
  canDelete,
  showLegacyRoomHint = false,
  busyAssign,
  onAssignBulk,
  onManageGroup,
  onEditGroup,
  onDeleteGroup,
  onRemoveMember,
  onToggleLeader
}: DragDropBoardProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetGroupId, setTargetGroupId] = useState<string>(groups[0]?.id ?? "");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const valid = new Set(unassigned.map((u) => u.id));
    setSelectedIds((prev) => prev.filter((id) => valid.has(id)));
  }, [unassigned]);

  useEffect(() => {
    if (groups.length === 0) {
      setTargetGroupId("");
      return;
    }
    if (!groups.some((g) => g.id === targetGroupId)) {
      setTargetGroupId(groups[0]!.id);
    }
  }, [groups, targetGroupId]);

  const totalPages = Math.max(1, Math.ceil(unassigned.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageSlice = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return unassigned.slice(start, start + PAGE_SIZE);
  }, [safePage, unassigned]);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allVisibleSelected =
    pageSlice.length > 0 && pageSlice.every((u) => selectedSet.has(u.id));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleIds = new Set(pageSlice.map((u) => u.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.has(id)));
    } else {
      const next = new Set(selectedIds);
      for (const u of pageSlice) next.add(u.id);
      setSelectedIds(Array.from(next));
    }
  };

  const selectedTarget = useMemo(
    () => groups.find((g) => g.id === targetGroupId) ?? null,
    [groups, targetGroupId]
  );
  const exceedsCapacity = Boolean(
    selectedTarget &&
      selectedTarget.capacidad &&
      selectedTarget.capacidad > 0 &&
      selectedTarget.integrantesIds.length + selectedIds.length >
        selectedTarget.capacidad
  );
  const remainingSpots =
    selectedTarget && selectedTarget.capacidad && selectedTarget.capacidad > 0
      ? Math.max(
          0,
          selectedTarget.capacidad - selectedTarget.integrantesIds.length
        )
      : null;

  const selectAllFiltered = () => {
    setSelectedIds(unassigned.map((u) => u.id));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const handleBulkSubmit = () => {
    if (!canEdit || selectedIds.length === 0) return;
    const target = groups.find((g) => g.id === targetGroupId);
    if (!target) return;
    onAssignBulk(target, selectedIds);
    setSelectedIds([]);
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, memberId: string) => {
    if (!canEdit) return;
    const ids = selectedSet.has(memberId) ? selectedIds : [memberId];
    e.dataTransfer.setData("application/x-saac-members", JSON.stringify(ids));
    e.dataTransfer.effectAllowed = "move";
  };

  const startIdx = unassigned.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = Math.min(unassigned.length, safePage * PAGE_SIZE);

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[320px_1fr]">
      {/* Columna izquierda: SIN ASIGNAR */}
      <aside className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="border-b border-[var(--border)] p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Sin asignar
            </h2>
            <span className="rounded-full bg-[var(--primary-soft)] px-2.5 py-0.5 text-[12px] font-bold tabular-nums text-[var(--primary)]">
              {unassigned.length}
            </span>
          </div>

          {canEdit && unassigned.length > 0 && (
            <div className="mt-2.5 space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="inline-flex min-h-[32px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50"
                >
                  {allVisibleSelected ? "Quitar página" : "Selec. página"}
                </button>
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="inline-flex min-h-[32px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-semibold tabular-nums text-[var(--primary)] hover:border-[var(--primary)]/50"
                >
                  Selec. todos los filtrados ({unassigned.length})
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={clearSelection}
                    className="inline-flex min-h-[32px] items-center rounded-lg px-2 text-[12px] font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
                  >
                    Limpiar
                  </button>
                )}
              </div>
            </div>
          )}

          {canEdit && selectedIds.length > 0 && groups.length > 0 && (
            <div className="mt-2.5 space-y-2 rounded-xl border border-[var(--primary)]/30 bg-[var(--primary-soft)]/50 p-2.5">
              <select
                value={targetGroupId}
                onChange={(e) => setTargetGroupId(e.target.value)}
                aria-label="Seleccionar grupo destino"
                className="min-h-[40px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[16px] text-[var(--text)] md:text-[13px]"
              >
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nombre}
                    {g.capacidad && g.capacidad > 0
                      ? ` (${g.integrantesIds.length}/${g.capacidad})`
                      : ` (${g.integrantesIds.length})`}
                  </option>
                ))}
              </select>
              {exceedsCapacity && selectedTarget && remainingSpots !== null && (
                <div className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 text-[12px] text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span className="tabular-nums">
                    Seleccionaste {selectedIds.length} personas, pero en{" "}
                    <strong>{selectedTarget.nombre}</strong> quedan{" "}
                    {remainingSpots} lugar{remainingSpots === 1 ? "" : "es"}.
                  </span>
                </div>
              )}
              <button
                type="button"
                disabled={busyAssign}
                onClick={handleBulkSubmit}
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[13px] font-semibold text-white disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>
                  {busyAssign
                    ? "Asignando..."
                    : `Asignar (${selectedIds.length})`}
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="divide-y divide-[var(--border)]">
          {pageSlice.length === 0 ? (
            <div className="px-4 py-8 text-center text-[13px] text-[var(--text-muted)]">
              Todos los asistentes visibles ya están asignados en esta pestaña.
            </div>
          ) : (
            pageSlice.map((u) => {
              const checked = selectedSet.has(u.id);
              const age = calcAgeFromIso(u.fechaNacimiento);
              const sx = formatSexoShort(u.sexo);
              const quickTarget = groups.find((g) => g.id === targetGroupId) ?? groups[0];

              return (
                <div
                  key={u.id}
                  draggable={canEdit}
                  onDragStart={(e) => handleDragStart(e, u.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 transition-colors ${
                    checked ? "bg-[var(--primary-soft)]/50" : "hover:bg-[var(--bg)]/60"
                  } ${canEdit ? "cursor-grab active:cursor-grabbing" : ""}`}
                >
                  {canEdit && (
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(u.id)}
                      aria-label={`Seleccionar a ${u.apellido} ${u.nombre}`}
                      className="h-4 w-4 shrink-0 rounded border-[var(--border)] accent-[var(--primary)]"
                    />
                  )}
                  {canEdit && (
                    <GripVertical className="hidden h-4 w-4 shrink-0 text-[var(--text-muted)]/60 lg:block" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-[var(--text)]">
                      {u.apellido} {u.nombre}
                    </p>
                    <p className="truncate text-[11px] tabular-nums text-[var(--text-muted)]">
                      {ROL_PARTICIPANTE_LABELS[u.rol]}
                      {age !== null ? ` · ${age} años` : ""}
                      {sx ? ` · ${sx}` : ""}
                    </p>
                    {showLegacyRoomHint && u.habitacion?.trim() && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--primary)]">
                        Nota previa: {u.habitacion}
                      </p>
                    )}
                  </div>
                  {canEdit && quickTarget && (
                    <button
                      type="button"
                      disabled={busyAssign}
                      onClick={() => onAssignBulk(quickTarget, [u.id])}
                      title={`Asignar a ${quickTarget.nombre}`}
                      aria-label={`Asignar a ${u.apellido} ${u.nombre} a ${quickTarget.nombre}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--primary)] hover:bg-[var(--primary-soft)] disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>

        {unassigned.length > 0 && (
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-3 py-2.5 text-[12px] tabular-nums text-[var(--text-muted)]">
            <span>
              Mostrando {startIdx}–{endIdx} de {unassigned.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Página anterior"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Página siguiente"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Columna derecha: Grilla de grupos */}
      <div>
        {groups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-14 text-center">
            <Users className="h-7 w-7 text-[var(--text-muted)]" />
            <p className="text-[15px] font-semibold text-[var(--text)]">
              No hay grupos para mostrar
            </p>
            <p className="max-w-sm text-[13px] text-[var(--text-muted)]">
              Creá el primero con el botón superior o ajustá los filtros de búsqueda.
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 items-start gap-3 ${
              compact ? "md:grid-cols-2 xl:grid-cols-3" : "md:grid-cols-2"
            }`}
          >
            {groups.map((group) => {
              const members = group.integrantesIds
                .map((id) => inscById.get(id))
                .filter((m): m is InscripcionDetalle => Boolean(m))
                .sort((a, b) =>
                  `${a.apellido} ${a.nombre}`.localeCompare(
                    `${b.apellido} ${b.nombre}`
                  )
                );

              return (
                <TeamCard
                  key={group.id}
                  group={group}
                  members={members}
                  compact={compact}
                  canEdit={canEdit}
                  canDelete={canDelete}
                  onManage={onManageGroup}
                  onEdit={onEditGroup}
                  onDelete={onDeleteGroup}
                  onDropMembers={onAssignBulk}
                  onRemoveMember={onRemoveMember}
                  onToggleLeader={onToggleLeader}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
