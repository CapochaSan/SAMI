import { describe, expect, it } from "vitest";
import {
  ICampamentosBackendUnitOfWork,
  ICampamentosStorePort,
  LogisticaCronogramaUseCases
} from "@sami/application";
import { DomainError } from "@sami/domain";

function createInMemoryStore() {
  const vehiculos: Array<{
    id: string;
    campamentoId: string;
    nombre: string;
    tipo: "COLECTIVO" | "AUTO";
    capacidadAsientos: number;
    patente: string | null;
    tramo: "IDA" | "VUELTA" | "AMBOS";
    responsableInscripcionId: string | null;
    responsableNombre: string | null;
    responsableTelefono: string | null;
    observaciones: string | null;
    legacySaacId: number | null;
    pasajeros: Array<{
      inscripcionId: string;
      viajaIda: boolean;
      viajaVuelta: boolean;
      presenteIda: boolean;
      presenteVuelta: boolean;
    }>;
  }> = [
    {
      id: "v-cole",
      campamentoId: "c-1",
      nombre: "Colectivo Principal",
      tipo: "COLECTIVO",
      capacidadAsientos: 45,
      patente: null,
      tramo: "AMBOS",
      responsableInscripcionId: null,
      responsableNombre: null,
      responsableTelefono: null,
      observaciones: null,
      legacySaacId: null,
      pasajeros: [
        {
          inscripcionId: "i-gabi",
          viajaIda: true,
          viajaVuelta: true,
          presenteIda: false,
          presenteVuelta: false
        }
      ]
    }
  ];

  const inscripciones = [
    {
      id: "i-gabi",
      campamentoId: "c-1",
      personaId: "p-1",
      nombre: "Gabriel",
      apellido: "Kosar"
    }
  ];

  const store = {
    listarVehiculos: async () =>
      vehiculos.map((v) => ({ ...v, pasajeros: [...v.pasajeros.map((p) => ({ ...p }))] })),
    listarInscripcionesDetalle: async () => inscripciones,
    crearVehiculo: async (_campId: string, datos: Record<string, unknown>) => {
      const nuevo = {
        id: "v-auto",
        campamentoId: "c-1",
        nombre: String(datos.nombre),
        tipo: (datos.tipo as "AUTO") ?? "AUTO",
        capacidadAsientos: Number(datos.capacidadAsientos),
        patente: null,
        tramo: (datos.tramo as "IDA" | "VUELTA" | "AMBOS") ?? "AMBOS",
        responsableInscripcionId: (datos.responsableInscripcionId as string) ?? null,
        responsableNombre: (datos.responsableNombre as string) ?? null,
        responsableTelefono: null,
        observaciones: null,
        legacySaacId: null,
        pasajeros: []
      };
      vehiculos.push(nuevo);
      return nuevo;
    },
    quitarPasajeroVehiculo: async (
      _campId: string,
      vehiculoId: string,
      inscripcionId: string,
      tramo?: "IDA" | "VUELTA" | "AMBOS"
    ) => {
      const veh = vehiculos.find((v) => v.id === vehiculoId);
      if (!veh) return;
      const idx = veh.pasajeros.findIndex((p) => p.inscripcionId === inscripcionId);
      if (idx < 0) return;
      if (!tramo || tramo === "AMBOS") {
        veh.pasajeros.splice(idx, 1);
        return;
      }
      const p = veh.pasajeros[idx]!;
      if (tramo === "IDA") p.viajaIda = false;
      if (tramo === "VUELTA") p.viajaVuelta = false;
      if (!p.viajaIda && !p.viajaVuelta) veh.pasajeros.splice(idx, 1);
    },
    asignarPasajeroVehiculo: async (
      _campId: string,
      datos: {
        vehiculoId: string;
        inscripcionId: string;
        viajaIda: boolean;
        viajaVuelta: boolean;
      }
    ) => {
      const veh = vehiculos.find((v) => v.id === datos.vehiculoId)!;
      const existing = veh.pasajeros.find(
        (p) => p.inscripcionId === datos.inscripcionId
      );
      if (existing) {
        existing.viajaIda = existing.viajaIda || datos.viajaIda;
        existing.viajaVuelta = existing.viajaVuelta || datos.viajaVuelta;
      } else {
        veh.pasajeros.push({
          inscripcionId: datos.inscripcionId,
          viajaIda: datos.viajaIda,
          viajaVuelta: datos.viajaVuelta,
          presenteIda: false,
          presenteVuelta: false
        });
      }
    }
  } as unknown as ICampamentosStorePort;

  const uow: ICampamentosBackendUnitOfWork = {
    ejecutarEnTransaccion: (fn) => fn({ store, auditoria: {} as never, agendaSync: {} as never })
  };

  return { vehiculos, useCases: new LogisticaCronogramaUseCases(uow) };
}

describe("Transporte — Auto-asignación responsable y conflictos por tramo", () => {
  it("auto-asigna al responsable y lo quita del vehículo anterior en el mismo tramo con aviso", async () => {
    const { vehiculos, useCases } = createInMemoryStore();
    const res = await useCases.crearVehiculo("c-1", {
      nombre: "Auto Edgar - Eli",
      tipo: "AUTO",
      capacidadAsientos: 4,
      tramo: "IDA",
      responsableInscripcionId: "i-gabi",
      responsableNombre: "Kosar Gabriel"
    });

    expect(res.avisosAutoAsignacion?.length).toBeGreaterThan(0);
    expect(res.avisosAutoAsignacion?.[0]).toContain("Auto Edgar - Eli");
    const cole = vehiculos.find((v) => v.id === "v-cole")!;
    const auto = vehiculos.find((v) => v.id === "v-auto")!;
    expect(cole.pasajeros[0]?.viajaIda).toBe(false);
    expect(cole.pasajeros[0]?.viajaVuelta).toBe(true);
    expect(auto.pasajeros[0]).toMatchObject({
      inscripcionId: "i-gabi",
      viajaIda: true,
      viajaVuelta: false
    });
  });

  it("rechaza con CONFLICTO_TRAMO_VEHICULO y traslada al reintentar con reemplazarExistente=true", async () => {
    const { vehiculos, useCases } = createInMemoryStore();
    await useCases.crearVehiculo("c-1", {
      nombre: "Auto Gabi",
      tipo: "AUTO",
      capacidadAsientos: 4,
      tramo: "VUELTA"
    });

    try {
      await useCases.asignarPasajero("c-1", {
        vehiculoId: "v-auto",
        inscripcionId: "i-gabi",
        viajaIda: false,
        viajaVuelta: true,
        presenteIda: false,
        presenteVuelta: false,
        reemplazarExistente: false
      });
      expect.fail("Debió lanzar CONFLICTO_TRAMO_VEHICULO");
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).codigo).toBe("CONFLICTO_TRAMO_VEHICULO");
      expect((err as DomainError).detalles?.conflictos).toHaveLength(1);
    }

    await useCases.asignarPasajerosLote("c-1", "v-auto", {
      inscripcionIds: ["i-gabi"],
      tramo: "VUELTA",
      reemplazarExistente: true
    });

    const cole = vehiculos.find((v) => v.id === "v-cole")!;
    const auto = vehiculos.find((v) => v.id === "v-auto")!;
    expect(cole.pasajeros[0]?.viajaVuelta).toBe(false);
    expect(cole.pasajeros[0]?.viajaIda).toBe(true);
    expect(auto.pasajeros[0]?.viajaVuelta).toBe(true);
  });
});
