"use client";

import { useDraggable } from "@dnd-kit/core";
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
      className={`rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-3.5 transition dark:border-[#2E3331] dark:bg-[#141615] ${
        isDragging ? "opacity-45 ring-2 ring-brand-petrol" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div
          {...listeners}
          {...attributes}
          className="min-w-0 flex-1 cursor-grab active:cursor-grabbing"
          title="Arrastrá hacia un ministerio"
        >
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="select-none text-base font-bold text-[#57534E] dark:text-stone-400"
            >
              ⋮⋮
            </span>
            <p className="truncate text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
              {persona.nombreCompleto}
            </p>
          </div>
          <p className="mt-0.5 pl-5 text-sm text-[#57534E] dark:text-stone-300">
            {persona.telefono}
          </p>
        </div>

        <EstadoBadge estado={persona.estado} />
      </div>

      {/* Alternativa accesible 1 clic (+30 años / móvil / tablet) */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E7E5E0] pt-2.5 dark:border-[#2E3331]">
        <span className="text-xs font-medium text-[#57534E] dark:text-stone-400">
          Arrastrá o usá el botón
        </span>
        <button
          type="button"
          onClick={() => onAsignarClick(persona)}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-brand-petrol bg-white px-3 text-sm font-bold text-brand-petrol transition hover:bg-brand-petrol hover:text-white dark:border-brand-teal dark:bg-[#1E2120] dark:text-brand-teal dark:hover:bg-brand-teal dark:hover:text-[#141615]"
        >
          <span aria-hidden="true">✚</span>
          <span>Asignar a...</span>
        </button>
      </div>
    </div>
  );
}
