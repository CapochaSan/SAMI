import { InvalidValueObjectError } from "../../errors/domain-errors";

const HORA_HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function parsearHoraAMinutos(hhmm: string, etiqueta: string): number {
  const limpio = (hhmm ?? "").trim();
  const match = HORA_HHMM_RE.exec(limpio);
  if (!match || !match[1] || !match[2]) {
    throw new InvalidValueObjectError(
      "RANGO_HORARIO_INVALIDO",
      `La ${etiqueta} debe tener formato HH:MM (entre 00:00 y 23:59).`
    );
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Value Object inmutable para rangos horarios diarios ("HH:MM").
 * Garantiza que la hora de fin sea estrictamente posterior a la hora de inicio.
 */
export class RangoHorario {
  public readonly horaInicio: string;
  public readonly horaFin: string;
  public readonly inicioMinutos: number;
  public readonly finMinutos: number;

  private constructor(
    horaInicio: string,
    horaFin: string,
    inicioMinutos: number,
    finMinutos: number
  ) {
    this.horaInicio = horaInicio;
    this.horaFin = horaFin;
    this.inicioMinutos = inicioMinutos;
    this.finMinutos = finMinutos;
  }

  public static crear(horaInicio: string, horaFin: string): RangoHorario {
    const inicioLimpio = (horaInicio ?? "").trim();
    const finLimpio = (horaFin ?? "").trim();
    const inicioMin = parsearHoraAMinutos(inicioLimpio, "hora de inicio");
    const finMin = parsearHoraAMinutos(finLimpio, "hora de fin");

    if (finMin <= inicioMin) {
      throw new InvalidValueObjectError(
        "RANGO_HORARIO_INVALIDO",
        "La hora de fin debe ser posterior a la hora de inicio."
      );
    }

    return new RangoHorario(inicioLimpio, finLimpio, inicioMin, finMin);
  }

  public seSolapaCon(otro: RangoHorario): boolean {
    return (
      this.inicioMinutos < otro.finMinutos &&
      this.finMinutos > otro.inicioMinutos
    );
  }

  public duracionMinutos(): number {
    return this.finMinutos - this.inicioMinutos;
  }

  public formatear(): string {
    return `${this.horaInicio} – ${this.horaFin}`;
  }
}
