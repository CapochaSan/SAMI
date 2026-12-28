import { DomainError } from "../../errors/domain-errors";
import type { TramoVehiculoCampamento } from "../enums/campamento.enums";

export type TramoSimpleVehiculo = "IDA" | "VUELTA";

export interface VehiculoConPasajerosRegla {
  id: string;
  nombre: string;
  tramo: TramoVehiculoCampamento;
  capacidadAsientos: number;
  pasajeros: ReadonlyArray<{
    inscripcionId: string;
    viajaIda: boolean;
    viajaVuelta: boolean;
  }>;
}

export interface ConflictoTramoPasajero {
  inscripcionId: string;
  nombreCompleto: string;
  tramo: TramoSimpleVehiculo;
  vehiculoActualId: string;
  vehiculoActualNombre: string;
}

/**
 * Devuelve los tramos operativos simples de un vehículo o solicitud de asignación.
 */
export function obtenerTramosOperativosVehiculo(
  tramo: TramoVehiculoCampamento
): TramoSimpleVehiculo[] {
  if (tramo === "IDA") return ["IDA"];
  if (tramo === "VUELTA") return ["VUELTA"];
  return ["IDA", "VUELTA"];
}

/**
 * Detecta si alguno de los participantes ya está asignado a OTRO vehículo
 * en alguno de los tramos solicitados.
 */
export function detectarConflictosTramoPasajeros(params: {
  vehiculos: ReadonlyArray<VehiculoConPasajerosRegla>;
  vehiculoDestinoId: string;
  inscripcionIds: ReadonlyArray<string>;
  tramos: ReadonlyArray<TramoSimpleVehiculo>;
  nombresPorInscripcion: ReadonlyMap<string, string>;
}): ConflictoTramoPasajero[] {
  const targetIds = new Set(params.inscripcionIds);
  const tramosSet = new Set(params.tramos);
  const conflictos: ConflictoTramoPasajero[] = [];

  for (const vehiculo of params.vehiculos) {
    if (vehiculo.id === params.vehiculoDestinoId) continue;

    for (const p of vehiculo.pasajeros) {
      if (!targetIds.has(p.inscripcionId)) continue;
      const nombreCompleto =
        params.nombresPorInscripcion.get(p.inscripcionId) ?? "Participante";

      if (tramosSet.has("IDA") && p.viajaIda) {
        conflictos.push({
          inscripcionId: p.inscripcionId,
          nombreCompleto,
          tramo: "IDA",
          vehiculoActualId: vehiculo.id,
          vehiculoActualNombre: vehiculo.nombre
        });
      }
      if (tramosSet.has("VUELTA") && p.viajaVuelta) {
        conflictos.push({
          inscripcionId: p.inscripcionId,
          nombreCompleto,
          tramo: "VUELTA",
          vehiculoActualId: vehiculo.id,
          vehiculoActualNombre: vehiculo.nombre
        });
      }
    }
  }

  return conflictos;
}

/**
 * Valida que el vehículo destino tenga cupo suficiente para las NUEVAS plazas
 * requeridas en cada tramo (sin contar doble a quienes ya ocupan lugar en él).
 */
export function validarCupoVehiculoPorTramo(params: {
  vehiculoDestino: VehiculoConPasajerosRegla;
  inscripcionIds: ReadonlyArray<string>;
  tramos: ReadonlyArray<TramoSimpleVehiculo>;
}): {
  disponiblesIda: number;
  disponiblesVuelta: number;
  nuevosIda: number;
  nuevosVuelta: number;
} {
  const unicos = Array.from(new Set(params.inscripcionIds));
  const yaEnDestino = new Map(
    params.vehiculoDestino.pasajeros.map((p) => [p.inscripcionId, p])
  );

  const ocupadosIda = params.vehiculoDestino.pasajeros.filter(
    (p) => p.viajaIda
  ).length;
  const ocupadosVuelta = params.vehiculoDestino.pasajeros.filter(
    (p) => p.viajaVuelta
  ).length;

  const nuevosIda = params.tramos.includes("IDA")
    ? unicos.filter((id) => !yaEnDestino.get(id)?.viajaIda).length
    : 0;
  const nuevosVuelta = params.tramos.includes("VUELTA")
    ? unicos.filter((id) => !yaEnDestino.get(id)?.viajaVuelta).length
    : 0;

  if (
    params.tramos.includes("IDA") &&
    ocupadosIda + nuevosIda > params.vehiculoDestino.capacidadAsientos
  ) {
    throw new DomainError(
      "CUPO_VEHICULO_EXCEDIDO",
      `El vehículo "${params.vehiculoDestino.nombre}" no tiene suficientes lugares en IDA (ocupados ${ocupadosIda}/${params.vehiculoDestino.capacidadAsientos}, nuevos ${nuevosIda}).`
    );
  }

  if (
    params.tramos.includes("VUELTA") &&
    ocupadosVuelta + nuevosVuelta > params.vehiculoDestino.capacidadAsientos
  ) {
    throw new DomainError(
      "CUPO_VEHICULO_EXCEDIDO",
      `El vehículo "${params.vehiculoDestino.nombre}" no tiene suficientes lugares en VUELTA (ocupados ${ocupadosVuelta}/${params.vehiculoDestino.capacidadAsientos}, nuevos ${nuevosVuelta}).`
    );
  }

  return {
    disponiblesIda: Math.max(
      0,
      params.vehiculoDestino.capacidadAsientos - ocupadosIda
    ),
    disponiblesVuelta: Math.max(
      0,
      params.vehiculoDestino.capacidadAsientos - ocupadosVuelta
    ),
    nuevosIda,
    nuevosVuelta
  };
}
