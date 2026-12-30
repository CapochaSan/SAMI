import type { MapaPredioPinDto, TipoPinMapaPredioDto } from "@/types/campamentos";

export type FiltroMapaPredio = "ALL" | "HABITACION" | "OPERATIVO";

export interface PinMapaTipoMeta {
  tipo: TipoPinMapaPredioDto;
  label: string;
  shortLabel: string;
  badgeClass: string;
  defaultTitle: string;
}

export const PIN_MAPA_TIPOS_META: Record<TipoPinMapaPredioDto, PinMapaTipoMeta> = {
  HABITACION: {
    tipo: "HABITACION",
    label: "Habitación / Cabaña",
    shortLabel: "Habitación",
    badgeClass:
      "border-white/90 bg-[#2D6A4F] text-white dark:border-[#101412] dark:bg-[#3A8463]",
    defaultTitle: ""
  },
  COMEDOR: {
    tipo: "COMEDOR",
    label: "Comedor / Cocina",
    shortLabel: "Comedor",
    badgeClass:
      "border-white/90 bg-[#B45309] text-white dark:border-[#101412] dark:bg-[#D97706]",
    defaultTitle: "Comedor"
  },
  SUM: {
    tipo: "SUM",
    label: "Salón / SUM",
    shortLabel: "SUM",
    badgeClass:
      "border-white/90 bg-[#6B3F5E] text-white dark:border-[#101412] dark:bg-[#7E4A6F]",
    defaultTitle: "Salón SUM"
  },
  PILETA: {
    tipo: "PILETA",
    label: "Pileta",
    shortLabel: "Pileta",
    badgeClass:
      "border-white/90 bg-[#0E5A6D] text-white dark:border-[#101412] dark:bg-[#14748D]",
    defaultTitle: "Pileta"
  },
  CANCHA: {
    tipo: "CANCHA",
    label: "Cancha",
    shortLabel: "Cancha",
    badgeClass:
      "border-white/90 bg-[#3B6E8C] text-white dark:border-[#101412] dark:bg-[#4985A8]",
    defaultTitle: "Cancha"
  },
  BOTIQUIN: {
    tipo: "BOTIQUIN",
    label: "Botiquín / Enfermería",
    shortLabel: "Botiquín",
    badgeClass:
      "border-white/90 bg-[#B91C1C] text-white dark:border-[#101412] dark:bg-[#DC2626]",
    defaultTitle: "Botiquín"
  },
  BANOS: {
    tipo: "BANOS",
    label: "Baños / Duchas",
    shortLabel: "Baños",
    badgeClass:
      "border-white/90 bg-[#0F766E] text-white dark:border-[#101412] dark:bg-[#0D9488]",
    defaultTitle: "Baños"
  },
  PUNTO_ENCUENTRO: {
    tipo: "PUNTO_ENCUENTRO",
    label: "Punto de encuentro",
    shortLabel: "Encuentro",
    badgeClass:
      "border-white/90 bg-[#1D4ED8] text-white dark:border-[#101412] dark:bg-[#2563EB]",
    defaultTitle: "Punto de encuentro"
  },
  DEPORTES: {
    tipo: "DEPORTES",
    label: "Cancha / Deportes",
    shortLabel: "Deportes",
    badgeClass:
      "border-white/90 bg-[#4338CA] text-white dark:border-[#101412] dark:bg-[#4F46E5]",
    defaultTitle: "Cancha"
  },
  ACTIVIDAD: {
    tipo: "ACTIVIDAD",
    label: "Salón / Actividad",
    shortLabel: "Actividad",
    badgeClass:
      "border-white/90 bg-[#6D28D9] text-white dark:border-[#101412] dark:bg-[#7C3AED]",
    defaultTitle: "Salón principal"
  },
  RESTRINGIDA: {
    tipo: "RESTRINGIDA",
    label: "Zona restringida",
    shortLabel: "Restringida",
    badgeClass:
      "border-white/90 bg-[#991B1B] text-white dark:border-[#101412] dark:bg-[#B91C1C]",
    defaultTitle: "Zona restringida"
  },
  PERSONALIZADO: {
    tipo: "PERSONALIZADO",
    label: "Personalizado",
    shortLabel: "Personalizado",
    badgeClass:
      "border-white/90 bg-[#1B4D3E] text-white dark:border-[#101412] dark:bg-[#2D6A4F]",
    defaultTitle: ""
  },
  OTRO: {
    tipo: "OTRO",
    label: "Otro punto de interés",
    shortLabel: "Otro",
    badgeClass:
      "border-white/90 bg-[#475569] text-white dark:border-[#101412] dark:bg-[#64748B]",
    defaultTitle: ""
  }
};

export const PIN_MAPA_TIPOS_LIST: PinMapaTipoMeta[] = Object.values(
  PIN_MAPA_TIPOS_META
);

export function calcularPorcentajeDesdeRect(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "top" | "width" | "height">
): { xPct: number; yPct: number } {
  if (!rect.width || !rect.height) {
    return { xPct: 50, yPct: 50 };
  }
  const rawX = ((clientX - rect.left) / rect.width) * 100;
  const rawY = ((clientY - rect.top) / rect.height) * 100;
  const clampedX = Math.max(0, Math.min(100, rawX));
  const clampedY = Math.max(0, Math.min(100, rawY));
  return {
    xPct: Math.round(clampedX * 100) / 100,
    yPct: Math.round(clampedY * 100) / 100
  };
}

export function filtrarPinesMapa(
  pines: ReadonlyArray<MapaPredioPinDto>,
  filtro: FiltroMapaPredio
): MapaPredioPinDto[] {
  if (filtro === "ALL") return [...pines];
  if (filtro === "HABITACION") {
    return pines.filter((p) => p.tipo === "HABITACION");
  }
  return pines.filter((p) => p.tipo !== "HABITACION");
}

export function formatResumenClonado(resumen: {
  gruposClonados: number;
  pinesClonados: number;
  tarifasClonadas: number;
  categoriasClonadas: number;
  actividadesClonadas: number;
  staffClonado: number;
}): string {
  const parts: string[] = [];
  if (resumen.gruposClonados > 0) parts.push(`${resumen.gruposClonados} grupos`);
  if (resumen.pinesClonados > 0) parts.push(`${resumen.pinesClonados} pines`);
  if (resumen.tarifasClonadas > 0) parts.push(`${resumen.tarifasClonadas} tarifas`);
  if (resumen.categoriasClonadas > 0) {
    parts.push(`${resumen.categoriasClonadas} categorías`);
  }
  if (resumen.actividadesClonadas > 0) {
    parts.push(`${resumen.actividadesClonadas} actividades`);
  }
  if (resumen.staffClonado > 0) parts.push(`${resumen.staffClonado} staff`);
  return parts.length > 0
    ? `Clonado: ${parts.join(", ")}.`
    : "Estructura base creada sin elementos previos.";
}
