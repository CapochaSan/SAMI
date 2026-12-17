import { InvalidValueObjectError } from "../errors/domain-errors";
import { obtenerFechaHoyArgentina } from "../shared/fecha-argentina";

export const CategoriaEtaria = {
  NINO: "NINO",
  ADOLESCENTE: "ADOLESCENTE",
  JOVEN: "JOVEN",
  ADULTO_JOVEN: "ADULTO_JOVEN",
  ADULTO: "ADULTO",
  ADULTO_MAYOR: "ADULTO_MAYOR"
} as const;

export type CategoriaEtaria =
  (typeof CategoriaEtaria)[keyof typeof CategoriaEtaria];

const ETIQUETAS_CATEGORIA: Record<CategoriaEtaria, string> = {
  [CategoriaEtaria.NINO]: "Niño/a (0 a 11 años)",
  [CategoriaEtaria.ADOLESCENTE]: "Adolescente (12 a 17 años)",
  [CategoriaEtaria.JOVEN]: "Joven (18 a 29 años)",
  [CategoriaEtaria.ADULTO_JOVEN]: "Adulto joven (30 a 44 años)",
  [CategoriaEtaria.ADULTO]: "Adulto (45 a 64 años)",
  [CategoriaEtaria.ADULTO_MAYOR]: "Adulto mayor (65 años o más)"
};

const EDAD_MAXIMA_PERMITIDA = 130;

function esFechaValida(fecha: Date): boolean {
  return fecha instanceof Date && !Number.isNaN(fecha.getTime());
}

function compararSoloFechaUtc(a: Date, b: Date): number {
  const anioDiff = a.getUTCFullYear() - b.getUTCFullYear();
  if (anioDiff !== 0) return anioDiff;
  const mesDiff = a.getUTCMonth() - b.getUTCMonth();
  if (mesDiff !== 0) return mesDiff;
  return a.getUTCDate() - b.getUTCDate();
}

function calcularEdadUtc(fechaNacimiento: Date, fechaReferencia: Date): number {
  let edad =
    fechaReferencia.getUTCFullYear() - fechaNacimiento.getUTCFullYear();
  const diferenciaMes =
    fechaReferencia.getUTCMonth() - fechaNacimiento.getUTCMonth();

  if (
    diferenciaMes < 0 ||
    (diferenciaMes === 0 &&
      fechaReferencia.getUTCDate() < fechaNacimiento.getUTCDate())
  ) {
    edad -= 1;
  }

  return edad;
}

function categorizarEdad(edad: number): CategoriaEtaria {
  if (edad <= 11) return CategoriaEtaria.NINO;
  if (edad <= 17) return CategoriaEtaria.ADOLESCENTE;
  if (edad <= 29) return CategoriaEtaria.JOVEN;
  if (edad <= 44) return CategoriaEtaria.ADULTO_JOVEN;
  if (edad <= 64) return CategoriaEtaria.ADULTO;
  return CategoriaEtaria.ADULTO_MAYOR;
}

export class RangoEtario {
  public readonly edad: number;
  public readonly categoria: CategoriaEtaria;
  public readonly etiqueta: string;
  public readonly fechaNacimiento: Date;

  private constructor(
    edad: number,
    categoria: CategoriaEtaria,
    fechaNacimiento: Date
  ) {
    this.edad = edad;
    this.categoria = categoria;
    this.etiqueta = ETIQUETAS_CATEGORIA[categoria];
    this.fechaNacimiento = new Date(fechaNacimiento.getTime());
  }

  public static desdeFechaNacimiento(
    fechaNacimiento: Date,
    fechaReferencia?: Date
  ): RangoEtario {
    const fechaRefEfectiva =
      fechaReferencia ??
      (() => {
        const hoyAr = obtenerFechaHoyArgentina();
        return new Date(Date.UTC(hoyAr.anio, hoyAr.mesIndice, hoyAr.dia));
      })();

    if (!esFechaValida(fechaNacimiento)) {
      throw new InvalidValueObjectError(
        "RANGO_ETARIO_INVALIDO",
        "La fecha de nacimiento ingresada no es válida."
      );
    }

    if (!esFechaValida(fechaRefEfectiva)) {
      throw new InvalidValueObjectError(
        "RANGO_ETARIO_INVALIDO",
        "La fecha de referencia para calcular la edad no es válida."
      );
    }

    if (compararSoloFechaUtc(fechaNacimiento, fechaRefEfectiva) > 0) {
      throw new InvalidValueObjectError(
        "RANGO_ETARIO_INVALIDO",
        "La fecha de nacimiento no puede ser posterior a la fecha actual."
      );
    }

    const edad = calcularEdadUtc(fechaNacimiento, fechaRefEfectiva);

    if (edad > EDAD_MAXIMA_PERMITIDA) {
      throw new InvalidValueObjectError(
        "RANGO_ETARIO_INVALIDO",
        "La fecha de nacimiento ingresada supera la edad máxima razonable. Por favor, verificá el año.",
        { edadCalculada: edad }
      );
    }

    const categoria = categorizarEdad(edad);
    return new RangoEtario(edad, categoria, fechaNacimiento);
  }

  public equals(otro: RangoEtario): boolean {
    return this.edad === otro.edad && this.categoria === otro.categoria;
  }

  public toString(): string {
    return `${this.etiqueta} (${this.edad} años)`;
  }
}
