import { InvalidValueObjectError } from "../errors/domain-errors";

const EMAIL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const MAX_EMAIL_LENGTH = 254;

export class Email {
  public readonly valor: string;
  public readonly dominio: string;

  private constructor(valorNormalizado: string) {
    this.valor = valorNormalizado;
    const partes = valorNormalizado.split("@");
    this.dominio = partes[1] ?? "";
  }

  public static crear(valorCrudo: string): Email {
    if (typeof valorCrudo !== "string" || valorCrudo.trim().length === 0) {
      throw new InvalidValueObjectError(
        "EMAIL_INVALIDO",
        "Por favor, ingresá un correo electrónico."
      );
    }

    const normalizado = valorCrudo.trim().toLowerCase();

    if (
      normalizado.length > MAX_EMAIL_LENGTH ||
      normalizado.includes("..") ||
      !EMAIL_REGEX.test(normalizado)
    ) {
      throw new InvalidValueObjectError(
        "EMAIL_INVALIDO",
        "El correo electrónico ingresado no tiene un formato válido. Verificá que incluya '@' y un dominio, por ejemplo nombre@ejemplo.com.",
        { valorRecibido: valorCrudo }
      );
    }

    const [parteLocal, dominio] = normalizado.split("@");
    const segmentosDominio = dominio ? dominio.split(".") : [];
    const tld = segmentosDominio[segmentosDominio.length - 1] ?? "";

    if (
      !parteLocal ||
      parteLocal.startsWith(".") ||
      parteLocal.endsWith(".") ||
      tld.length < 2
    ) {
      throw new InvalidValueObjectError(
        "EMAIL_INVALIDO",
        "El correo electrónico ingresado no tiene un formato válido. Verificá que incluya '@' y un dominio válido.",
        { valorRecibido: valorCrudo }
      );
    }

    return new Email(normalizado);
  }

  /**
   * Según RN-01, el correo electrónico es opcional al registrar un Visitante Nuevo.
   * Si el valor es nulo, indefinido o vacío, retorna null; si se provee, se valida estrictamente.
   */
  public static crearOpcional(valorCrudo?: string | null): Email | null {
    if (valorCrudo === null || valorCrudo === undefined) {
      return null;
    }

    if (typeof valorCrudo === "string" && valorCrudo.trim().length === 0) {
      return null;
    }

    return Email.crear(valorCrudo);
  }

  public equals(otro: Email): boolean {
    return this.valor === otro.valor;
  }

  public toString(): string {
    return this.valor;
  }
}
