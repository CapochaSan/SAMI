import { describe, expect, it } from "vitest";
import {
  buildAsignacionesPorInscripcion,
  buildMiembrosPorGrupoMap,
  detectarConflictosEnTramo,
  estaEnVehiculoParaTramo,
  filterParticipantesTransporte
} from "../src/lib/transporte-filters";
import type {
  GrupoConIntegrantes,
  InscripcionDetalle,
  VehiculoConPasajeros
} from "../src/types/campamentos";

const vehiculos: VehiculoConPasajeros[] = [
  {
    id: "v-bus",
    campamentoId: "c1",
    nombre: "Colectivo Principal",
    tipo: "COLECTIVO",
    capacidadAsientos: 45,
    patente: null,
    tramo: "AMBOS",
    responsableNombre: null,
    responsableTelefono: null,
    observaciones: null,
    legacySaacId: null,
    pasajeros: [
      {
        inscripcionId: "i1",
        viajaIda: true,
        viajaVuelta: false,
        presenteIda: false,
        presenteVuelta: false
      }
    ]
  },
  {
    id: "v-auto",
    campamentoId: "c1",
    nombre: "Auto Gabi",
    tipo: "AUTO",
    capacidadAsientos: 4,
    patente: null,
    tramo: "VUELTA",
    responsableNombre: null,
    responsableTelefono: null,
    observaciones: null,
    legacySaacId: null,
    pasajeros: [
      {
        inscripcionId: "i1",
        viajaIda: false,
        viajaVuelta: true,
        presenteIda: false,
        presenteVuelta: false
      },
      {
        inscripcionId: "i2",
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
    id: "i1",
    apellido: "Gomez",
    nombre: "Ana",
    dni: "40111222",
    rol: "ACAMPANTE",
    asiste: true,
    sexo: "F",
    fechaNacimiento: "2010-03-10"
  },
  {
    id: "i2",
    apellido: "Perez",
    nombre: "Luis",
    dni: "38111222",
    rol: "PROFE",
    asiste: true,
    sexo: "M",
    fechaNacimiento: "1998-03-10"
  },
  {
    id: "i3",
    apellido: "Diaz",
    nombre: "Sofia",
    dni: "42111222",
    rol: "ACAMPANTE",
    asiste: true,
    sexo: "F",
    fechaNacimiento: "2012-03-10"
  }
] as unknown as InscripcionDetalle[];

const grupos = [
  {
    id: "g-rojo",
    nombre: "Equipo Rojo",
    integrantesIds: ["i1", "i3"]
  }
] as unknown as GrupoConIntegrantes[];

describe("transporte-filters", () => {
  it("detecta conflictos por tramo solo cuando el otro vehículo ocupa el tramo solicitado", () => {
    const asigs = buildAsignacionesPorInscripcion(vehiculos);

    // i1 tiene IDA en Colectivo y VUELTA en Auto Gabi
    expect(detectarConflictosEnTramo(asigs, "v-bus", "i1", "IDA")).toEqual([]);
    expect(detectarConflictosEnTramo(asigs, "v-bus", "i1", "VUELTA")).toEqual([
      {
        inscripcionId: "i1",
        tramo: "VUELTA",
        vehiculoActualId: "v-auto",
        vehiculoActualNombre: "Auto Gabi"
      }
    ]);
    expect(detectarConflictosEnTramo(asigs, "v-bus", "i1", "AMBOS")).toHaveLength(1);
    expect(detectarConflictosEnTramo(asigs, "v-bus", "i3", "AMBOS")).toEqual([]);
  });

  it("evalua correctamente presencia en vehículo según tramo", () => {
    const entry = vehiculos[0]!.pasajeros[0]!;
    expect(estaEnVehiculoParaTramo(entry, "IDA")).toBe(true);
    expect(estaEnVehiculoParaTramo(entry, "VUELTA")).toBe(false);
    expect(estaEnVehiculoParaTramo(entry, "AMBOS")).toBe(false);
  });

  it("filtra por estado, rol, sexo, edad y equipo", () => {
    const asigs = buildAsignacionesPorInscripcion(vehiculos);
    const activePassMap = new Map(
      vehiculos[0]!.pasajeros.map((p) => [p.inscripcionId, p])
    );
    const miembrosPorGrupo = buildMiembrosPorGrupoMap(grupos);

    const sinVuelta = filterParticipantesTransporte({
      inscripciones,
      vehiculoActivoId: "v-bus",
      activeVehPassMap: activePassMap,
      asignaciones: asigs,
      miembrosPorGrupo,
      filtros: {
        query: "",
        estado: "SIN_VUELTA",
        rol: "ALL",
        sexo: "ALL",
        edadMin: "",
        edadMax: "",
        equipoId: ""
      }
    });
    expect(sinVuelta.map((i) => i.id)).toEqual(["i3"]);

    const otroVeh = filterParticipantesTransporte({
      inscripciones,
      vehiculoActivoId: "v-bus",
      activeVehPassMap: activePassMap,
      asignaciones: asigs,
      miembrosPorGrupo,
      filtros: {
        query: "",
        estado: "OTRO_VEHICULO",
        rol: "ALL",
        sexo: "F",
        edadMin: "14",
        edadMax: "19",
        equipoId: "g-rojo"
      }
    });
    expect(otroVeh.map((i) => i.id)).toEqual(["i1"]);
  });
});
