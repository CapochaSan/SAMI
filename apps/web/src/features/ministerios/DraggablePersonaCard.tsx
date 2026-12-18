"use client";

import { useDraggable } from "@dnd-kit/core";
import { GripVertical, Plus } from "lucide-react";
import { PersonaListaItemDto } from "../../shared/contracts";

export interface DraggablePersonaCardProps {
  persona: PersonaListaItemDto;
  onAsignarClick: (persona: PersonaListaItemDto) => void;
}

function microEstado(estado: string): { label: string; clase: string } {
  switch (estado) {
    case "MIEMBRO_BAUTIZADO":
      return {
        label: "Baut.",
        clase:
          "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
      };
    case "EN_DISCIPULADO":
      return {
        label: "Disc.",
        clase:
          "bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#5B21B6]/25 dark:text-[#DDD6FE]"
      };
    case "ASISTENTE_RECURRENTE":
      return {
        label: "Asist.",
        clase:
          "bg-[#EFECE6] text-[#57534E] dark:bg-[#2E312F] dark:text-[#C8C4BC]"
      };
    case "VISITANTE_NUEVO":
      return {
        label: "Visit.",
        clase:
          "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]"
      };
    default:
      return {
        label: estado.slice(0, 5),
        clase:
          "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#2E312F] dark:text-[#9E9B93]"
      };
  }
}

export function DraggablePersonaCard({
  persona,
  onAsignarClick
}: DraggablePersonaCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `persona:${persona.id}`,
    data: { persona }
  });
  const badge = microEstado(persona.estado);
  const tooltipPersona = `${persona.nombreCompleto}${persona.telefono ? ` · ${persona.telefono}` : ""}`;

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-2.5 py-2 transition dark:border-[#2B2E2C] dark:bg-[#242725] ${
        isDragging ? "opacity-35 ring-2 ring-[#005A70]" : ""
      }`}
    >
      <div
        {...listeners}
        {...attributes}
        className="flex min-w-0 flex-1 cursor-grab touch-none items-center gap-1.5 active:cursor-grabbing"
        title={`Arrastrá hacia un ministerio · ${tooltipPersona}`}
      >
        <GripVertical
          aria-hidden="true"
          className="h-4 w-4 shrink-0 text-[#78746C]"
        />
        <span
          title={tooltipPersona}
          className="truncate text-[14px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
        >
          {persona.nombreCompleto}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${badge.clase}`}
        >
          {badge.label}
        </span>
        <button
          type="button"
          aria-label={`Asignar a ${persona.nombreCompleto}`}
          title={`Asignar a ${persona.nombreCompleto}`}
          onClick={() => onAsignarClick(persona)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white text-[#1C1B18] transition hover:border-[#005A70] hover:text-[#005A70] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
