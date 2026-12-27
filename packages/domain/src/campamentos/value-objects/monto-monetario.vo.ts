import { InvalidValueObjectError } from "../../errors/domain-errors";

export interface OpcionesMontoMonetario {
  permitirNegativo?: boolean;
}

/**
 * Value Object inmutable para montos monetarios.
 * Almacena internamente enteros en centavos para eliminar errores de punto flotante.
 */
export class MontoMonetario {
  private readonly _centavos: number;

  private constructor(centavos: number) {
    this._centavos = centavos;
  }

  public static cero(): MontoMonetario {
    return new MontoMonetario(0);
  }

  public static desdeCentavos(
    centavos: number,
    opciones?: OpcionesMontoMonetario
  ): MontoMonetario {
    if (!Number.isFinite(centavos) || !Number.isSafeInteger(centavos)) {
      throw new InvalidValueObjectError(
        "MONTO_INVALIDO",
        "El monto ingresado no es un valor numérico entero válido en centavos."
      );
    }
    if (!opciones?.permitirNegativo && centavos < 0) {
      throw new InvalidValueObjectError(
        "MONTO_INVALIDO",
        "El monto no puede ser negativo."
      );
    }
    return new MontoMonetario(centavos === 0 ? 0 : centavos);
  }

  public static desdeDecimal(
    valor: number,
    opciones?: OpcionesMontoMonetario
  ): MontoMonetario {
    if (typeof valor !== "number" || !Number.isFinite(valor)) {
      throw new InvalidValueObjectError(
        "MONTO_INVALIDO",
        "Ingresá un monto numérico válido."
      );
    }

    const escalado = valor * 100;
    const centavos = Math.round(escalado);
    if (Math.abs(escalado - centavos) > 1e-6) {
      throw new InvalidValueObjectError(
        "MONTO_INVALIDO",
        "El monto no puede tener más de 2 decimales."
      );
    }

    return MontoMonetario.desdeCentavos(centavos, opciones);
  }

  public get centavos(): number {
    return this._centavos;
  }

  public sumar(otro: MontoMonetario): MontoMonetario {
    return MontoMonetario.desdeCentavos(this._centavos + otro._centavos, {
      permitirNegativo: true
    });
  }

  public restar(otro: MontoMonetario): MontoMonetario {
    return MontoMonetario.desdeCentavos(this._centavos - otro._centavos, {
      permitirNegativo: true
    });
  }

  public esNegativo(): boolean {
    return this._centavos < 0;
  }

  public esCero(): boolean {
    return this._centavos === 0;
  }

  public esMayorQueCero(): boolean {
    return this._centavos > 0;
  }

  public esIgualA(otro: MontoMonetario): boolean {
    return this._centavos === otro._centavos;
  }

  public aDecimal(): number {
    return this._centavos / 100;
  }

  public toString(): string {
    return this.aDecimal().toFixed(2);
  }
}
