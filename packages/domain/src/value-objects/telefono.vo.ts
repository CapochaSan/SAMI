import { InvalidValueObjectError } from "../errors/domain-errors";

const CARACTERES_PERMITIDOS_TELEFONO = /^\+?[\d\s\-().]+$/;
const MIN_DIGITOS = 7;
const MAX_DIGITOS = 15;

export class Telefono {
  public readonly valor: string;
  public readonly soloDigitos: string;
  public readonly esInternacional: boolean;

  private constructor(
    valorNormalizado: string,
    soloDigitos: string,
    esInternacional: boolean
  ) {
    this.valor = valorNormalizado;
    this.soloDigitos = soloDigitos;
    this.esInternacional = esInternacional;
  }

  public static crear(valorCrudo: string): Telefono {
    if (typeof valorCrudo !== "string" || valorCrudo.trim().length === 0) {
      throw new InvalidValueObjectError(
        "TELEFONO_INVALIDO",
        "Por favor, ingresá un número de teléfono."
      );
    }

    const limpio = valorCrudo.trim();

    // Verificar primero que el signo '+' aparezca únicamente al inicio
    if (limpio.indexOf("+", 1) !== -1) {
      throw new InvalidValueObjectError(
        "TELEFONO_INVALIDO",
        "El signo '+' en el teléfono solo puede ubicarse al comienzo del número.",
        { valorRecibido: valorCrudo }
      );
    }

    if (!CARACTERES_PERMITIDOS_TELEFONO.test(limpio)) {
      throw new InvalidValueObjectError(
        "TELEFONO_INVALIDO",
        "El número de teléfono solo puede contener dígitos y símbolos de formato como +, espacios, guiones o paréntesis.",
        { valorRecibido: valorCrudo }
      );
    }

    const esInternacional = limpio.startsWith("+");
    const soloDigitos = limpio.replace(/\D/g, "");

    if (soloDigitos.length < MIN_DIGITOS || soloDigitos.length > MAX_DIGITOS) {
      throw new InvalidValueObjectError(
        "TELEFONO_INVALIDO",
        `El número de teléfono debe tener entre ${MIN_DIGITOS} y ${MAX_DIGITOS} dígitos.`,
        { cantidadDigitos: soloDigitos.length }
      );
    }

    // Rechazar secuencias compuestas únicamente por ceros (ej. "0000000")
    if (/^0+$/.test(soloDigitos)) {
      throw new InvalidValueObjectError(
        "TELEFONO_INVALIDO",
        "El número de teléfono ingresado no es válido."
      );
    }

    const valorNormalizado = esInternacional
      ? `+${soloDigitos}`
      : soloDigitos;

    return new Telefono(valorNormalizado, soloDigitos, esInternacional);
  }

  public static crearOpcional(valorCrudo?: string | null): Telefono | null {
    if (valorCrudo === undefined || valorCrudo === null) {
      return null;
    }
    if (typeof valorCrudo === "string" && valorCrudo.trim().length === 0) {
      return null;
    }
    return Telefono.crear(valorCrudo);
  }

  public equals(otro: Telefono): boolean {
    return this.valor === otro.valor;
  }

  public toString(): string {
    return this.valor;
  }
}
