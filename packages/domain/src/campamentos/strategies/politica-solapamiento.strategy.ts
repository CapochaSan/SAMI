import { DomainError } from "../../errors/domain-errors";
import { RangoHorario } from "../value-objects/rango-horario.vo";

export interface ItemHorarioCronograma {
  id: string;
  titulo: string;
  fecha: string;
  rango: RangoHorario;
}

export interface IPoliticaSolapamientoStrategy {
  readonly permiteSolapamiento: boolean;
  validar(
    nueva: ItemHorarioCronograma,
    existentes: ReadonlyArray<ItemHorarioCronograma>
  ): void;
}

export class SolapamientoPermitidoStrategy
  implements IPoliticaSolapamientoStrategy
{
  public readonly permiteSolapamiento = true;

  public validar(
    _nueva: ItemHorarioCronograma,
    _existentes: ReadonlyArray<ItemHorarioCronograma>
  ): void {
    // El campamento permite actividades superpuestas en el mismo horario.
  }
}

export class SolapamientoEstrictoStrategy
  implements IPoliticaSolapamientoStrategy
{
  public readonly permiteSolapamiento = false;

  public validar(
    nueva: ItemHorarioCronograma,
    existentes: ReadonlyArray<ItemHorarioCronograma>
  ): void {
    for (const existente of existentes) {
      if (existente.id === nueva.id) continue;
      if (existente.fecha !== nueva.fecha) continue;
      if (nueva.rango.seSolapaCon(existente.rango)) {
        throw new DomainError(
          "SOLAPAMIENTO_CRONOGRAMA",
          `La actividad "${nueva.titulo}" (${nueva.rango.formatear()}) se superpone con "${existente.titulo}" (${existente.rango.formatear()}) el día ${nueva.fecha}.`,
          {
            fecha: nueva.fecha,
            actividadEnConflictoId: existente.id,
            actividadEnConflictoTitulo: existente.titulo
          }
        );
      }
    }
  }
}

export function obtenerPoliticaSolapamiento(
  permitirSolapamiento: boolean
): IPoliticaSolapamientoStrategy {
  return permitirSolapamiento
    ? new SolapamientoPermitidoStrategy()
    : new SolapamientoEstrictoStrategy();
}
