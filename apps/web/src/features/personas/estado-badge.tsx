import { EstadoPersonaDto } from "../../shared/contracts";

export const ETIQUETA_ESTADO_PERSONA: Record<EstadoPersonaDto, string> = {
  VISITANTE_NUEVO: "Visitante Nuevo",
  ASISTENTE_RECURRENTE: "Asistente Recurrente",
  EN_DISCIPULADO: "En Discipulado",
  MIEMBRO_BAUTIZADO: "Miembro Bautizado",
  LIDER_ACTIVO: "Líder Activo",
  INACTIVO: "Inactivo"
};

/**
 * Micro-badges pastel sobrios estilo SAAC (píldoras suaves, texto oscuro legible).
 */
const ESTILO_ESTADO: Record<EstadoPersonaDto, string> = {
  VISITANTE_NUEVO:
    "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300",
  ASISTENTE_RECURRENTE:
    "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#D6D3CD]",
  EN_DISCIPULADO:
    "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]",
  MIEMBRO_BAUTIZADO:
    "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#67C6D4]",
  LIDER_ACTIVO:
    "bg-[#E7F4EC] text-[#166534] dark:bg-emerald-950/60 dark:text-emerald-300",
  INACTIVO:
    "bg-[#F2EFE9] text-[#78746C] dark:bg-[#242725] dark:text-[#9E9B93]"
};

export function EstadoBadge({ estado }: { estado: EstadoPersonaDto }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${ESTILO_ESTADO[estado]}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current opacity-75"
      />
      <span>{ETIQUETA_ESTADO_PERSONA[estado]}</span>
    </span>
  );
}
