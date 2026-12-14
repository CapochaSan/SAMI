import { CategoriaNotaConfidencialDto } from "../../shared/contracts";

export interface ConfigCategoriaConsejeria {
  valor: CategoriaNotaConfidencialDto;
  etiqueta: string;
  claseBadge: string;
}

export const CATEGORIAS_CONSEJERIA: readonly ConfigCategoriaConsejeria[] = [
  {
    valor: "ACOMPANAMIENTO",
    etiqueta: "Acompañamiento",
    claseBadge:
      "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
  },
  {
    valor: "MATRIMONIAL_FAMILIAR",
    etiqueta: "Matrimonial / Familiar",
    claseBadge:
      "bg-[#EEF2FF] text-[#3730A3] dark:bg-indigo-950/60 dark:text-indigo-300"
  },
  {
    valor: "CRISIS_SALUD",
    etiqueta: "Crisis / Salud",
    claseBadge:
      "bg-[#FDECEC] text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
  },
  {
    valor: "DISCIPLINA",
    etiqueta: "Disciplina",
    claseBadge:
      "bg-[#FEF3E6] text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300"
  },
  {
    valor: "SEGUIMIENTO_PASTORAL",
    etiqueta: "Seguimiento pastoral",
    claseBadge:
      "bg-[#E7F4EC] text-[#166534] dark:bg-emerald-950/60 dark:text-emerald-300"
  }
];

export const MAPA_CATEGORIAS_CONSEJERIA: Record<
  string,
  ConfigCategoriaConsejeria
> = Object.fromEntries(CATEGORIAS_CONSEJERIA.map((c) => [c.valor, c]));

export function normalizarTextoConsejeria(txt: string): string {
  return txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
