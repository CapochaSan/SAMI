import type { TipoElementoMapaSvgDto } from "@/types/campamentos";

export type CategoriaElementoSvg =
  | "edificios"
  | "deporte"
  | "naturaleza"
  | "accesos";

export interface ElementoSvgMeta {
  tipo: TipoElementoMapaSvgDto;
  label: string;
  categoria: CategoriaElementoSvg;
  defaultWidthPct: number;
  defaultHeightPct: number;
  defaultEtiqueta: string;
  viewBox: string;
}

export const CATEGORIAS_ELEMENTO_SVG: Array<{
  id: CategoriaElementoSvg;
  label: string;
}> = [
  { id: "edificios", label: "Edificios y techos" },
  { id: "deporte", label: "Deporte y recreación" },
  { id: "naturaleza", label: "Naturaleza y terreno" },
  { id: "accesos", label: "Accesos" }
];

export const ELEMENTOS_SVG_CATALOG: ElementoSvgMeta[] = [
  // Edificios y techos
  {
    tipo: "salon_sum",
    label: "Salón / SUM",
    categoria: "edificios",
    defaultWidthPct: 22,
    defaultHeightPct: 16,
    defaultEtiqueta: "SUM",
    viewBox: "0 0 160 100"
  },
  {
    tipo: "pieza",
    label: "Pieza individual",
    categoria: "edificios",
    defaultWidthPct: 11,
    defaultHeightPct: 10,
    defaultEtiqueta: "Pieza",
    viewBox: "0 0 100 80"
  },
  {
    tipo: "cabana",
    label: "Cabaña",
    categoria: "edificios",
    defaultWidthPct: 14,
    defaultHeightPct: 12,
    defaultEtiqueta: "Cabaña",
    viewBox: "0 0 120 90"
  },
  {
    tipo: "pabellon",
    label: "Pabellón",
    categoria: "edificios",
    defaultWidthPct: 28,
    defaultHeightPct: 11,
    defaultEtiqueta: "Pabellón",
    viewBox: "0 0 220 80"
  },
  {
    tipo: "edificio_planta",
    label: "Edificio 1 planta",
    categoria: "edificios",
    defaultWidthPct: 24,
    defaultHeightPct: 18,
    defaultEtiqueta: "Edificio",
    viewBox: "0 0 180 120"
  },
  {
    tipo: "banos_pieza",
    label: "Baños internos",
    categoria: "edificios",
    defaultWidthPct: 9,
    defaultHeightPct: 9,
    defaultEtiqueta: "Baño int.",
    viewBox: "0 0 90 80"
  },
  {
    tipo: "bano_afuera",
    label: "Baño exterior",
    categoria: "edificios",
    defaultWidthPct: 12,
    defaultHeightPct: 10,
    defaultEtiqueta: "Baños",
    viewBox: "0 0 110 80"
  },
  // Deporte y recreación
  {
    tipo: "pileta",
    label: "Pileta",
    categoria: "deporte",
    defaultWidthPct: 20,
    defaultHeightPct: 13,
    defaultEtiqueta: "Pileta",
    viewBox: "0 0 160 100"
  },
  {
    tipo: "cancha_futbol",
    label: "Cancha fútbol",
    categoria: "deporte",
    defaultWidthPct: 26,
    defaultHeightPct: 18,
    defaultEtiqueta: "Cancha Fútbol",
    viewBox: "0 0 200 130"
  },
  {
    tipo: "cancha_voley",
    label: "Cancha vóley",
    categoria: "deporte",
    defaultWidthPct: 18,
    defaultHeightPct: 12,
    defaultEtiqueta: "Vóley",
    viewBox: "0 0 150 90"
  },
  {
    tipo: "fogon",
    label: "Fogón",
    categoria: "deporte",
    defaultWidthPct: 12,
    defaultHeightPct: 14,
    defaultEtiqueta: "Fogón",
    viewBox: "0 0 100 100"
  },
  {
    tipo: "gradas",
    label: "Gradas / Tribuna",
    categoria: "deporte",
    defaultWidthPct: 18,
    defaultHeightPct: 8,
    defaultEtiqueta: "Gradas",
    viewBox: "0 0 160 64"
  },
  // Naturaleza y terreno
  {
    tipo: "pino",
    label: "Pino",
    categoria: "naturaleza",
    defaultWidthPct: 7,
    defaultHeightPct: 9,
    defaultEtiqueta: "",
    viewBox: "0 0 64 72"
  },
  {
    tipo: "bosque_pinos",
    label: "Bosque de pinos",
    categoria: "naturaleza",
    defaultWidthPct: 18,
    defaultHeightPct: 14,
    defaultEtiqueta: "Bosque",
    viewBox: "0 0 160 110"
  },
  {
    tipo: "rio",
    label: "Río",
    categoria: "naturaleza",
    defaultWidthPct: 36,
    defaultHeightPct: 14,
    defaultEtiqueta: "Río",
    viewBox: "0 0 260 90"
  },
  {
    tipo: "lago",
    label: "Lago / Laguna",
    categoria: "naturaleza",
    defaultWidthPct: 24,
    defaultHeightPct: 16,
    defaultEtiqueta: "Laguna",
    viewBox: "0 0 180 110"
  },
  {
    tipo: "escalera",
    label: "Escalera",
    categoria: "naturaleza",
    defaultWidthPct: 10,
    defaultHeightPct: 10,
    defaultEtiqueta: "",
    viewBox: "0 0 90 80"
  },
  // Accesos
  {
    tipo: "entrada",
    label: "Entrada / Portón",
    categoria: "accesos",
    defaultWidthPct: 16,
    defaultHeightPct: 8,
    defaultEtiqueta: "Entrada",
    viewBox: "0 0 140 60"
  },
  {
    tipo: "estacionamiento",
    label: "Estacionamiento",
    categoria: "accesos",
    defaultWidthPct: 22,
    defaultHeightPct: 13,
    defaultEtiqueta: "Estacionamiento",
    viewBox: "0 0 180 100"
  }
];

export const ELEMENTOS_SVG_MAP: Record<TipoElementoMapaSvgDto, ElementoSvgMeta> =
  ELEMENTOS_SVG_CATALOG.reduce(
    (acc, item) => {
      acc[item.tipo] = item;
      return acc;
    },
    {} as Record<TipoElementoMapaSvgDto, ElementoSvgMeta>
  );
