import { describe, expect, it } from "vitest";
import {
  detectarConflictosTramoPasajeros,
  obtenerTramosOperativosVehiculo,
  validarCupoVehiculoPorTramo
} from "../../src/campamentos/entities/transporte-campamento.rules";
import { DomainError } from "../../src/errors/domain-errors";

describe("transporte-campamento.rules", () => {
  const vehiculos = [
    {
      id: "v-cole",
      nombre: "Colectivo Principal",
      tramo: "AMBOS" as const,
      capacidadAsientos: 2,
      pasajeros: [
        { inscripcionId: "i-1", viajaIda: true, viajaVuelta: true },
        { inscripcionId: "i-2", viajaIda: true, viajaVuelta: false }
      ]
    },
    {
      id: "v-auto",
      nombre: "Auto Gabi",
      tramo: "VUELTA" as const,
      capacidadAsientos: 4,
      pasajeros: [{ inscripcionId: "i-3", viajaIda: false, viajaVuelta: true }]
    }
  ];

  const nombres = new Map([
    ["i-1", "Pérez Juan"],
    ["i-2", "Gómez Ana"],
    ["i-3", "Kosar Gabriel"]
  ]);

  it("resuelve los tramos operativos correctamente", () => {
    expect(obtenerTramosOperativosVehiculo("IDA")).toEqual(["IDA"]);
    expect(obtenerTramosOperativosVehiculo("VUELTA")).toEqual(["VUELTA"]);
    expect(obtenerTramosOperativosVehiculo("AMBOS")).toEqual(["IDA", "VUELTA"]);
  });

  it("detecta conflictos por tramo solo cuando el participante está en OTRO vehículo", () => {
    const conflictos = detectarConflictosTramoPasajeros({
      vehiculos,
      vehiculoDestinoId: "v-cole",
      inscripcionIds: ["i-1", "i-3"],
      tramos: ["IDA", "VUELTA"],
      nombresPorInscripcion: nombres
    });

    expect(conflictos).toEqual([
      {
        inscripcionId: "i-3",
        nombreCompleto: "Kosar Gabriel",
        tramo: "VUELTA",
        vehiculoActualId: "v-auto",
        vehiculoActualNombre: "Auto Gabi"
      }
    ]);
  });

  it("no cuenta doble a un pasajero que ya está asignado en ese tramo en el vehículo destino", () => {
    const res = validarCupoVehiculoPorTramo({
      vehiculoDestino: vehiculos[0]!,
      inscripcionIds: ["i-1", "i-2"],
      tramos: ["IDA", "VUELTA"]
    });
    expect(res.nuevosIda).toBe(0);
    expect(res.nuevosVuelta).toBe(1);
    expect(res.disponiblesIda).toBe(0);
    expect(res.disponiblesVuelta).toBe(1);
  });

  it("lanza CUPO_VEHICULO_EXCEDIDO si faltan plazas en el tramo solicitado", () => {
    expect(() =>
      validarCupoVehiculoPorTramo({
        vehiculoDestino: vehiculos[0]!,
        inscripcionIds: ["i-3"],
        tramos: ["IDA"]
      })
    ).toThrowError(DomainError);
  });
});
