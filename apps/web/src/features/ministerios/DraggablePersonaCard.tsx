"use client";

import { useDraggable } from "@dnd-kit/core";
import { GripVertical, Plus } from "lucide-react";
import { PersonaListaItemDto } from "../../shared/contracts";
import { EstadoBadge } from "../personas/estado-badge";

export interface DraggablePersonaCardProps {
  persona: PersonaListaItemDto;
  onAsignarClick: (persona: PersonaListaItemDto) => void;
}

export function DraggablePersonaCard({
  persona,
  onAsignarClick
}: DraggablePersonaCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `persona:${persona.id}`,
      data: { persona }
    });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 transition dark:border-[#2B2E2C] dark:bg-[#242725] ${
        isDragging ? "opacity-45 ring-2 ring-[#005A70]" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          {...listeners}
          {...attributes}
          className="flex min-w-0 flex-1 cursor-grab items-center gap-2 active:cursor-grabbing"
          title="Arrastrá hacia un ministerio"
        >
          <GripVertical
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[#78746C]"
          />
          <div className="min-w-0">
            <p className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              {persona.nombreCompleto}
            </p>
            <p className="text-[12.5px] text-[#78746C] tabular-nums dark:text-[#9E9B93]">
              {persona.telefono}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onAsignarClick(persona)}
          className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 text-[12.5px] font-semibold text-[#1C1B18] border border-[#E6E3DC] transition hover:border-[#005A70] hover:text-[#005A70] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Asignar</span>
        </button>
      </div>

      <div className="mt-2 pl-6">
        <EstadoBadge estado={persona.estado} />
      </div>
    </div>
  );
}
