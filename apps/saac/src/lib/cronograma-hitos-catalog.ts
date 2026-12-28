import {
  BookOpen,
  Bus,
  Camera,
  Coffee,
  Compass,
  Droplets,
  Flame,
  Flashlight,
  Footprints,
  Heart,
  MapPin,
  Mic,
  Moon,
  Mountain,
  Music,
  Shirt,
  Sparkles,
  Sun,
  Tent,
  Trophy,
  Users,
  Utensils,
  Waves,
  Star,
  type LucideIcon
} from "lucide-react";

export interface HitoCatalogItem {
  id: string;
  label: string;
  categoria: "ESPIRITUAL" | "JUEGOS" | "LOGISTICA" | "COMIDAS" | "NATURALEZA";
  Icon: LucideIcon;
}

/**
 * Catálogo curado de 24 íconos Lucide para hitos diarios del Póster de Cronograma.
 */
export const CRONOGRAMA_HITOS_CATALOG: HitoCatalogItem[] = [
  // Espiritual & Reuniones
  { id: "BookOpen", label: "Palabra", categoria: "ESPIRITUAL", Icon: BookOpen },
  { id: "Music", label: "Adoración", categoria: "ESPIRITUAL", Icon: Music },
  { id: "Mic", label: "Plenaria", categoria: "ESPIRITUAL", Icon: Mic },
  { id: "Heart", label: "Oración", categoria: "ESPIRITUAL", Icon: Heart },
  { id: "Sparkles", label: "Especial", categoria: "ESPIRITUAL", Icon: Sparkles },
  { id: "Star", label: "Noche Gala", categoria: "ESPIRITUAL", Icon: Star },
  // Juegos & Deportes
  { id: "Trophy", label: "Deportes", categoria: "JUEGOS", Icon: Trophy },
  { id: "Flashlight", label: "Nocturno", categoria: "JUEGOS", Icon: Flashlight },
  { id: "Waves", label: "Pileta / Agua", categoria: "JUEGOS", Icon: Waves },
  { id: "Droplets", label: "Guerra Agua", categoria: "JUEGOS", Icon: Droplets },
  { id: "Shirt", label: "Remera / Color", categoria: "JUEGOS", Icon: Shirt },
  { id: "Camera", label: "Foto Grupal", categoria: "JUEGOS", Icon: Camera },
  // Naturaleza & Aventura
  { id: "Flame", label: "Fogón", categoria: "NATURALEZA", Icon: Flame },
  { id: "Tent", label: "Campamento", categoria: "NATURALEZA", Icon: Tent },
  { id: "Mountain", label: "Caminata", categoria: "NATURALEZA", Icon: Mountain },
  { id: "Compass", label: "Búsqueda", categoria: "NATURALEZA", Icon: Compass },
  { id: "Footprints", label: "Sendero", categoria: "NATURALEZA", Icon: Footprints },
  { id: "Sun", label: "Amanecer", categoria: "NATURALEZA", Icon: Sun },
  { id: "Moon", label: "Vigilia", categoria: "NATURALEZA", Icon: Moon },
  // Comidas & Logística
  { id: "Utensils", label: "Comida Especial", categoria: "COMIDAS", Icon: Utensils },
  { id: "Coffee", label: "Merienda", categoria: "COMIDAS", Icon: Coffee },
  { id: "Bus", label: "Viaje", categoria: "LOGISTICA", Icon: Bus },
  { id: "MapPin", label: "Salida", categoria: "LOGISTICA", Icon: MapPin },
  { id: "Users", label: "Grupos", categoria: "LOGISTICA", Icon: Users }
];

export const CRONOGRAMA_HITOS_MAP = new Map(
  CRONOGRAMA_HITOS_CATALOG.map((item) => [item.id, item])
);

export interface NormalizedHitoItem {
  id: string;
  icono: string;
  etiqueta: string;
}

export interface NormalizedDayHitosConfig {
  ocultarEtiquetas: boolean;
  hitos: NormalizedHitoItem[];
}

/**
 * Normaliza de forma retrocompatible los hitos de un día desde el JSON del campamento:
 * - Nuevo formato: `{ ocultarEtiquetas: boolean, hitos: [{ id, icono, etiqueta }] }`
 * - Legacy array de objetos: `[{ icono, titulo? }]`
 * - Legacy array de strings: `["Flame", "Music"]`
 */
export function normalizeDayHitosConfig(
  raw: Record<string, unknown> | null | undefined,
  dayIso: string
): NormalizedDayHitosConfig {
  if (!raw) return { ocultarEtiquetas: false, hitos: [] };
  const entry = raw[dayIso];
  if (!entry) return { ocultarEtiquetas: false, hitos: [] };

  const normalizeItem = (item: unknown, idx: number): NormalizedHitoItem | null => {
    if (typeof item === "string") {
      const icono = item.trim();
      if (!icono) return null;
      const def = CRONOGRAMA_HITOS_MAP.get(icono);
      return {
        id: `${icono}-${idx}`,
        icono,
        etiqueta: def?.label ?? icono
      };
    }
    if (item && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const icono = typeof obj.icono === "string" ? obj.icono.trim() : "";
      if (!icono) return null;
      const def = CRONOGRAMA_HITOS_MAP.get(icono);
      const rawLabel =
        typeof obj.etiqueta === "string"
          ? obj.etiqueta
          : typeof obj.titulo === "string"
            ? obj.titulo
            : "";
      const etiqueta = rawLabel.trim() || def?.label || icono;
      const id =
        typeof obj.id === "string" && obj.id.trim()
          ? obj.id.trim()
          : `${icono}-${idx}`;
      return { id, icono, etiqueta };
    }
    return null;
  };

  if (Array.isArray(entry)) {
    return {
      ocultarEtiquetas: false,
      hitos: entry
        .map(normalizeItem)
        .filter((x): x is NormalizedHitoItem => Boolean(x))
        .slice(0, 4)
    };
  }

  if (typeof entry === "object") {
    const obj = entry as Record<string, unknown>;
    const ocultarEtiquetas = Boolean(obj.ocultarEtiquetas);
    const list = Array.isArray(obj.hitos) ? obj.hitos : [];
    return {
      ocultarEtiquetas,
      hitos: list
        .map(normalizeItem)
        .filter((x): x is NormalizedHitoItem => Boolean(x))
        .slice(0, 4)
    };
  }

  return { ocultarEtiquetas: false, hitos: [] };
}
