import { EstadoPersonaDto } from "../../shared/contracts";

export const ETIQUETA_ESTADO_PERSONA: Record<EstadoPersonaDto, string> = {
  VISITANTE_NUEVO: "Visitante Nuevo",
  ASISTENTE_RECURRENTE: "Asistente Recurrente",
  EN_DISCIPULADO: "En Discipulado",
  MIEMBRO_BAUTIZADO: "Miembro Bautizado",
  LIDER_ACTIVO: "Líder Activo",
  INACTIVO: "Inactivo"
};

const ESTILOS_ESTADO: Record<EstadoPersonaDto, string> = {
  VISITANTE_NUEVO: "bg-amber-100 text-amber-900 border-amber-300",
  ASISTENTE_RECURRENTE: "bg-teal-100 text-teal-900 border-teal-300",
  EN_DISCIPULADO: "bg-sky-100 text-sky-900 border-sky-300",
  MIEMBRO_BAUTIZADO: "bg-brand-petrol/15 text-brand-petrol border-brand-petrol/40",
  LIDER_ACTIVO: "bg-emerald-100 text-emerald-900 border-emerald-300",
  INACTIVO: "bg-slate-200 text-slate-700 border-slate-300"
};

export function EstadoBadge({ estado }: { estado: EstadoPersonaDto }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3.5 py-1 text-sm font-bold ${ESTILOS_ESTADO[estado]}`}
    >
      {ETIQUETA_ESTADO_PERSONA[estado]}
    </span>
  );
}
