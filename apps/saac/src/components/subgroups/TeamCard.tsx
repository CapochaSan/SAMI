import { useState, type DragEvent } from "react";
import { Crown, Pencil, Settings2, Star, Trash2, Users, X } from "lucide-react";
import {
  calcAgeFromIso,
  getGroupLeaderLabel
} from "@/adapters/campamentos-view.adapter";
import {
  RoomBedsIllustration,
  RoomKeyTag,
  TeamPennantIllustration
} from "@/components/ui/EditorialIllustrations";
import {
  ROL_PARTICIPANTE_LABELS,
  type GrupoConIntegrantes,
  type InscripcionDetalle
} from "@/types/campamentos";

export interface TeamCardProps {
  group: GrupoConIntegrantes;
  members: InscripcionDetalle[];
  compact: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onManage: (group: GrupoConIntegrantes) => void;
  onEdit: (group: GrupoConIntegrantes) => void;
  onDelete: (group: GrupoConIntegrantes) => void;
  onDropMembers: (group: GrupoConIntegrantes, memberIds: string[]) => void;
  onRemoveMember: (group: GrupoConIntegrantes, inscripcionId: string) => void;
  onToggleLeader?: (
    group: GrupoConIntegrantes,
    inscripcionId: string,
    nextVal: boolean
  ) => void;
}

function formatSexoBadge(restriccion: string | null | undefined): {
  label: string;
  className: string;
} {
  const norm = (restriccion ?? "MIXTO").toUpperCase();
  if (norm === "F") {
    return {
      label: "Solo F",
      className:
        "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/60"
    };
  }
  if (norm === "M") {
    return {
      label: "Solo M",
      className:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/60"
    };
  }
  return {
    label: "Mixto",
    className:
      "bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border)]"
  };
}

function formatSexoShort(sexo: string | null | undefined): string {
  const s = (sexo ?? "").trim().toUpperCase();
  if (s === "M" || s === "MASCULINO") return "M";
  if (s === "F" || s === "FEMENINO") return "F";
  return "";
}

export function TeamCard({
  group,
  members,
  compact,
  canEdit,
  canDelete,
  onManage,
  onEdit,
  onDelete,
  onDropMembers,
  onRemoveMember,
  onToggleLeader
}: TeamCardProps) {
  const [isDragOver, setIsDragOver] = useState(false);

  const color = group.color?.trim() || "#2D6A4F";
  const count = members.length;
  const cap = group.capacidad && group.capacidad > 0 ? group.capacidad : null;
  const occupancyPct = cap ? Math.min(100, Math.round((count / cap) * 100)) : 0;
  const isFull = cap !== null && count >= cap;
  const sexoBadge = formatSexoBadge(group.restriccionSexo);
  const leaderMeta = getGroupLeaderLabel(group.tipo);
  const LeaderIcon = group.tipo === "EQUIPO" ? Crown : Star;
  const leaderSet = new Set(group.capitanesIds ?? []);
  const sortedMembers = [...members].sort((a, b) => {
    const aLead = leaderSet.has(a.id) ? 0 : 1;
    const bLead = leaderSet.has(b.id) ? 0 : 1;
    if (aLead !== bLead) return aLead - bLead;
    return `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`);
  });
  const leaders = sortedMembers.filter((m) => leaderSet.has(m.id));

  const composition = (() => {
    let acamp = 0;
    let prof = 0;
    let cocina = 0;
    let otros = 0;
    for (const m of members) {
      if (m.rol === "ACAMPANTE") acamp += 1;
      else if (m.rol === "PROFE") prof += 1;
      else if (m.rol === "COCINA") cocina += 1;
      else otros += 1;
    }
    const parts: string[] = [];
    if (acamp > 0) parts.push(`${acamp} Acamp.`);
    if (prof > 0) parts.push(`${prof} Prof.`);
    if (cocina > 0) parts.push(`${cocina} Cocina`);
    if (otros > 0) parts.push(`${otros} Otro${otros > 1 ? "s" : ""}`);
    return parts.join(" · ");
  })();

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!canEdit) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = () => {
    if (isDragOver) setIsDragOver(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!canEdit) return;
    e.preventDefault();
    setIsDragOver(false);
    const raw = e.dataTransfer.getData("application/x-saac-members");
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        onDropMembers(
          group,
          parsed.filter((id): id is string => typeof id === "string")
        );
      }
    } catch {
      // Ignorar payload inválido de drag and drop externo.
    }
  };

  if (compact) {
    const preview = sortedMembers.slice(0, 4);
    const remaining = Math.max(0, count - preview.length);

    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`h-auto rounded-2xl border bg-[var(--surface)] transition-colors ${
          isDragOver
            ? "border-[var(--primary)] bg-[var(--primary-soft)]/50 ring-2 ring-[var(--primary)]/20"
            : "border-[var(--border)]"
        }`}
      >
        <div
          className="h-1 w-full rounded-t-2xl"
          style={{ backgroundColor: color }}
        />
        <div className="space-y-2.5 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              {group.tipo === "HABITACION" ? (
                <RoomKeyTag color={color} />
              ) : group.tipo === "EQUIPO" ? (
                <TeamPennantIllustration color={color} />
              ) : (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
              )}
              <h3 className="truncate text-[15px] font-bold text-[var(--text)]">
                {group.nombre}
              </h3>
            </div>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sexoBadge.className}`}
            >
              {sexoBadge.label}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[12px] tabular-nums">
              <span className="font-semibold text-[var(--text)]">
                {cap
                  ? `${count} / ${cap} lugares`
                  : `${count} integrante${count === 1 ? "" : "s"}`}
              </span>
              {isFull && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  Lleno
                </span>
              )}
            </div>
            {cap && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${occupancyPct}%`,
                    backgroundColor: isFull ? "#D97706" : color
                  }}
                />
              </div>
            )}
            {group.tipo === "HABITACION" && (
              <div className="pt-1">
                <RoomBedsIllustration occupied={count} capacity={cap} compact />
              </div>
            )}
          </div>

          {leaders.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1 text-[12px] font-semibold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
              <LeaderIcon className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">
                {leaderMeta.shortPrefix}{" "}
                {leaders
                  .map((l) => `${l.apellido} ${l.nombre.split(" ")[0]}`)
                  .join(", ")}
              </span>
            </div>
          )}

          {composition && (
            <p className="text-[12px] tabular-nums text-[var(--text-muted)]">
              {composition}
            </p>
          )}

          {preview.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {preview.map((m) => {
                const isLead = leaderSet.has(m.id);
                return (
                  <span
                    key={m.id}
                    className={`inline-flex max-w-full items-center gap-1 truncate rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                      isLead
                        ? "border-amber-300 bg-amber-50 font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                    }`}
                  >
                    {isLead && <LeaderIcon className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />}
                    <span className="truncate">
                      {m.apellido} {m.nombre.split(" ")[0]}
                    </span>
                  </span>
                );
              })}
              {remaining > 0 && (
                <span className="inline-flex items-center rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                  + {remaining} más
                </span>
              )}
            </div>
          ) : (
            <p className="text-[12px] italic text-[var(--text-muted)]">
              Sin integrantes asignados todavía.
            </p>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5">
            <button
              type="button"
              onClick={() => onManage(group)}
              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Gestionar</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(group)}
                aria-label={`Editar ${group.nombre}`}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`h-auto rounded-2xl border bg-[var(--surface)] transition-colors ${
        isDragOver
          ? "border-[var(--primary)] bg-[var(--primary-soft)]/50 ring-2 ring-[var(--primary)]/20"
          : "border-[var(--border)]"
      }`}
    >
      <div
        className="h-1.5 w-full rounded-t-2xl"
        style={{ backgroundColor: color }}
      />
      <div className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {group.tipo === "HABITACION" ? (
                <RoomKeyTag color={color} />
              ) : group.tipo === "EQUIPO" ? (
                <TeamPennantIllustration color={color} />
              ) : (
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: color }}
                />
              )}
              <h3 className="truncate text-[16px] font-bold text-[var(--text)]">
                {group.nombre}
              </h3>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sexoBadge.className}`}
              >
                {sexoBadge.label}
              </span>
              {isFull && (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  Cupo lleno
                </span>
              )}
            </div>
            {group.descripcion && (
              <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                {group.descripcion}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {canEdit && (
              <button
                type="button"
                onClick={() => onEdit(group)}
                aria-label={`Editar ${group.nombre}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <Pencil className="h-4 w-4" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDelete(group)}
                aria-label={`Eliminar ${group.nombre}`}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[12px] tabular-nums">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
              <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              {cap
                ? `${count} / ${cap} lugares`
                : `${count} integrante${count === 1 ? "" : "s"}`}
            </span>
            {composition && (
              <span className="text-[var(--text-muted)]">{composition}</span>
            )}
          </div>
          {cap && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${occupancyPct}%`,
                  backgroundColor: isFull ? "#D97706" : color
                }}
              />
            </div>
          )}
          {group.tipo === "HABITACION" && (
            <div className="pt-1">
              <RoomBedsIllustration occupied={count} capacity={cap} />
            </div>
          )}
        </div>

        {leaders.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-[12px] font-semibold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
            <LeaderIcon className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span className="truncate">
              {leaderMeta.shortPrefix}{" "}
              {leaders.map((l) => `${l.apellido} ${l.nombre}`).join(", ")}
            </span>
          </div>
        )}

        {sortedMembers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] px-3 py-5 text-center text-[13px] text-[var(--text-muted)]">
            {canEdit
              ? "Arrastrá integrantes aquí o usá Gestionar."
              : "Sin integrantes asignados."}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] overflow-hidden rounded-xl border border-[var(--border)]">
            {sortedMembers.map((m) => {
              const age = calcAgeFromIso(m.fechaNacimiento);
              const sx = formatSexoShort(m.sexo);
              const isLead = leaderSet.has(m.id);
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 text-[13px] ${
                    isLead
                      ? "bg-amber-50/70 dark:bg-amber-950/20"
                      : "bg-[var(--bg)]/40"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate font-semibold text-[var(--text)]">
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
                      {sx ? ` · ${sx}` : ""}
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1">
                      {onToggleLeader && (
                        <button
                          type="button"
                          onClick={() => onToggleLeader(group, m.id, !isLead)}
                          title={isLead ? leaderMeta.actionRemove : leaderMeta.actionAdd}
                          aria-label={isLead ? leaderMeta.actionRemove : leaderMeta.actionAdd}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                            isLead
                              ? "border-amber-300 bg-amber-100 text-amber-700 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                              : "border-transparent text-[var(--text-muted)] hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/30"
                          }`}
                        >
                          <LeaderIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveMember(group, m.id)}
                        aria-label={`Quitar a ${m.apellido} ${m.nombre}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => onManage(group)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
          >
            <Settings2 className="h-4 w-4" />
            <span>Gestionar integrantes</span>
          </button>
        </div>
      </div>
    </div>
  );
}
