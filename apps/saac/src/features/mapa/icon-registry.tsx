import {
  AlertTriangle,
  Apple,
  Bath,
  BedDouble,
  Bell,
  Bike,
  Building2,
  Bus,
  Camera,
  Car,
  ChefHat,
  CircleDot,
  Coffee,
  Compass,
  Droplets,
  Dumbbell,
  Flag,
  Flame,
  HeartPulse,
  Home,
  KeyRound,
  MapPin,
  Music,
  Package,
  ShieldAlert,
  Tent,
  Trash2,
  Trees,
  Trophy,
  Utensils,
  Waves,
  Wifi,
  Zap,
  type LucideIcon
} from "lucide-react";
import type { IconoPinMapaDto, TipoPinMapaPredioDto } from "@/types/campamentos";

/**
 * Registro explícito de íconos Lucide permitidos (nunca `import *`).
 * Sincronizado con `ICONOS_PIN_MAPA_PERMITIDOS` en `@sami/contracts`.
 */
export const ICON_REGISTRY: Record<IconoPinMapaDto, LucideIcon> = {
  BedDouble,
  Home,
  Tent,
  Building2,
  KeyRound,
  Utensils,
  Coffee,
  Flame,
  ChefHat,
  Apple,
  Trophy,
  Waves,
  CircleDot,
  Dumbbell,
  Bike,
  AlertTriangle,
  ShieldAlert,
  HeartPulse,
  Flag,
  Bell,
  Bath,
  Droplets,
  Zap,
  Wifi,
  Trash2,
  Bus,
  Car,
  Package,
  Music,
  Camera,
  MapPin,
  Compass,
  Trees
};

export interface IconCategoryGroup {
  id: string;
  label: string;
  icons: IconoPinMapaDto[];
}

export const ICON_CATEGORIES: IconCategoryGroup[] = [
  {
    id: "alojamiento",
    label: "Alojamiento",
    icons: ["BedDouble", "Home", "Tent", "Building2", "KeyRound"]
  },
  {
    id: "comida",
    label: "Comida",
    icons: ["Utensils", "Coffee", "Flame", "ChefHat", "Apple"]
  },
  {
    id: "deportes",
    label: "Deportes",
    icons: ["Trophy", "Waves", "CircleDot", "Dumbbell", "Bike"]
  },
  {
    id: "seguridad",
    label: "Seguridad",
    icons: ["AlertTriangle", "ShieldAlert", "HeartPulse", "Flag", "Bell"]
  },
  {
    id: "servicios",
    label: "Servicios",
    icons: ["Bath", "Droplets", "Zap", "Wifi", "Trash2"]
  },
  {
    id: "logistica",
    label: "Logística",
    icons: ["Bus", "Car", "Package", "Music", "Camera", "MapPin", "Compass", "Trees"]
  }
];

export const SAAC_MAP_PALETTE = [
  { label: "Verde Bosque", hex: "#1B4D3E" },
  { label: "Salvia", hex: "#4A7C59" },
  { label: "Terracota", hex: "#C86D51" },
  { label: "Ámbar", hex: "#B45309" },
  { label: "Carmesí", hex: "#9B2C2C" },
  { label: "Petróleo", hex: "#0E5A6D" },
  { label: "Azul Pizarra", hex: "#3B6E8C" },
  { label: "Ciruela", hex: "#6B3F5E" },
  { label: "Oliva", hex: "#5F6F3A" },
  { label: "Ocre", hex: "#A16207" },
  { label: "Carbón", hex: "#334155" },
  { label: "Piedra", hex: "#57534E" }
] as const;

export interface PresetPinMeta {
  tipo: TipoPinMapaPredioDto;
  label: string;
  shortLabel: string;
  defaultIcon: IconoPinMapaDto;
  defaultColor: string;
  defaultTitle: string;
}

export const PRESET_PIN_META: Record<TipoPinMapaPredioDto, PresetPinMeta> = {
  HABITACION: {
    tipo: "HABITACION",
    label: "Habitación / Cabaña",
    shortLabel: "Habitación",
    defaultIcon: "BedDouble",
    defaultColor: "#1B4D3E",
    defaultTitle: ""
  },
  COMEDOR: {
    tipo: "COMEDOR",
    label: "Comedor / Cocina",
    shortLabel: "Comedor",
    defaultIcon: "Utensils",
    defaultColor: "#B45309",
    defaultTitle: "Comedor"
  },
  SUM: {
    tipo: "SUM",
    label: "Salón / SUM",
    shortLabel: "SUM",
    defaultIcon: "Building2",
    defaultColor: "#6B3F5E",
    defaultTitle: "Salón SUM"
  },
  PILETA: {
    tipo: "PILETA",
    label: "Pileta",
    shortLabel: "Pileta",
    defaultIcon: "Waves",
    defaultColor: "#0E5A6D",
    defaultTitle: "Pileta"
  },
  CANCHA: {
    tipo: "CANCHA",
    label: "Cancha",
    shortLabel: "Cancha",
    defaultIcon: "Trophy",
    defaultColor: "#3B6E8C",
    defaultTitle: "Cancha"
  },
  BANOS: {
    tipo: "BANOS",
    label: "Baños / Duchas",
    shortLabel: "Baños",
    defaultIcon: "Bath",
    defaultColor: "#4A7C59",
    defaultTitle: "Baños"
  },
  BOTIQUIN: {
    tipo: "BOTIQUIN",
    label: "Botiquín / Enfermería",
    shortLabel: "Botiquín",
    defaultIcon: "HeartPulse",
    defaultColor: "#9B2C2C",
    defaultTitle: "Botiquín"
  },
  RESTRINGIDA: {
    tipo: "RESTRINGIDA",
    label: "Alerta / Zona restringida",
    shortLabel: "Alerta",
    defaultIcon: "AlertTriangle",
    defaultColor: "#9B2C2C",
    defaultTitle: "Zona restringida"
  },
  PUNTO_ENCUENTRO: {
    tipo: "PUNTO_ENCUENTRO",
    label: "Punto de encuentro",
    shortLabel: "Encuentro",
    defaultIcon: "Flag",
    defaultColor: "#3B6E8C",
    defaultTitle: "Punto de encuentro"
  },
  DEPORTES: {
    tipo: "DEPORTES",
    label: "Deportes / Recreación",
    shortLabel: "Deportes",
    defaultIcon: "Trophy",
    defaultColor: "#3B6E8C",
    defaultTitle: "Área deportes"
  },
  ACTIVIDAD: {
    tipo: "ACTIVIDAD",
    label: "Actividad",
    shortLabel: "Actividad",
    defaultIcon: "Flame",
    defaultColor: "#C86D51",
    defaultTitle: "Actividad"
  },
  PERSONALIZADO: {
    tipo: "PERSONALIZADO",
    label: "Personalizado",
    shortLabel: "Personalizado",
    defaultIcon: "MapPin",
    defaultColor: "#1B4D3E",
    defaultTitle: ""
  },
  OTRO: {
    tipo: "OTRO",
    label: "Otro punto",
    shortLabel: "Otro",
    defaultIcon: "MapPin",
    defaultColor: "#57534E",
    defaultTitle: ""
  }
};

export const QUICK_PRESET_TYPES: TipoPinMapaPredioDto[] = [
  "HABITACION",
  "COMEDOR",
  "SUM",
  "PILETA",
  "CANCHA",
  "BANOS",
  "BOTIQUIN",
  "RESTRINGIDA",
  "PUNTO_ENCUENTRO"
];

export function resolvePinVisual(pin: {
  tipo: TipoPinMapaPredioDto;
  iconoPersonalizado?: IconoPinMapaDto | null;
  colorHex?: string | null;
}): { Icon: LucideIcon; color: string; meta: PresetPinMeta } {
  const meta = PRESET_PIN_META[pin.tipo] ?? PRESET_PIN_META.OTRO;
  const iconKey =
    pin.iconoPersonalizado && ICON_REGISTRY[pin.iconoPersonalizado]
      ? pin.iconoPersonalizado
      : meta.defaultIcon;
  const color =
    pin.colorHex && /^#[0-9A-Fa-f]{6}$/.test(pin.colorHex)
      ? pin.colorHex
      : meta.defaultColor;
  return { Icon: ICON_REGISTRY[iconKey], color, meta };
}
