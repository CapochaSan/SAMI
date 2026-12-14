import { describe, expect, it } from "vitest";
import {
  EstadoPersona,
  Ministerio,
  PersonaFactory,
  RolEnMinisterio,
  TipoIncorporacion,
  calcularEstaSirviendo
} from "../../src";

function crearBautizado() {
  return PersonaFactory.crearMiembroDirecto({
    nombre: "Ana",
    apellido: "Prueba",
    telefono: "+54 9 357 100-0001",
    tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
    fechaBautismo: new Date("2020-01-01"),
    aprobadorId: "usr-1",
    notaPastoral: "Alta de miembro existente"
  }).persona;
}

describe("calcularEstaSirviendo", () => {
  it("excluye a quien solo es Asistente en ministerio o célula", () => {
    expect(
      calcularEstaSirviendo(
        [{ rolEnMinisterio: "ASISTENTE_MINISTERIO", activa: true }],
        [{ rolEnCelula: "ASISTENTE", activa: true }]
      )
    ).toBe(false);
  });

  it("incluye Siervo, Encargado de ministerio y Encargado de célula", () => {
    expect(
      calcularEstaSirviendo(
        [{ rolEnMinisterio: "SERVIDOR_COLABORADOR", activa: true }],
        []
      )
    ).toBe(true);
    expect(
      calcularEstaSirviendo(
        [{ rolEnMinisterio: "TITULAR_LIDER", activa: true }],
        []
      )
    ).toBe(true);
    expect(calcularEstaSirviendo([], [{ rolEnCelula: "ENCARGADO" }])).toBe(true);
  });

  it("no cuenta asignaciones suspendidas o inactivas", () => {
    expect(
      calcularEstaSirviendo(
        [{ rolEnMinisterio: "SERVIDOR_COLABORADOR", activa: false }],
        []
      )
    ).toBe(false);
  });
});

describe("Disciplina pastoral (dominio)", () => {
  it("no permite disciplinar a quien no es Miembro Bautizado", () => {
    const visitante = PersonaFactory.crearVisitanteNuevo({
      nombre: "Luis",
      apellido: "Visita",
      telefono: "+54 9 357 100-0002",
      fechaVisita: new Date("2026-01-10T10:00:00.000Z")
    }).persona;
    expect(visitante.estado).toBe(EstadoPersona.VISITANTE_NUEVO);
    expect(() =>
      visitante.actualizarDisciplinaPastoral({
        enDisciplina: true,
        motivoDisciplina: "Motivo suficiente",
        autorId: "usr-1"
      })
    ).toThrow(/Miembro Bautizado/);
  });

  it("exige nota de levantamiento y la conserva al levantar", () => {
    const miembro = crearBautizado();
    miembro.actualizarDisciplinaPastoral({
      enDisciplina: true,
      motivoDisciplina: "Motivo suficiente",
      autorId: "usr-1"
    });
    expect(miembro.enDisciplina).toBe(true);
    expect(() =>
      miembro.actualizarDisciplinaPastoral({
        enDisciplina: false,
        autorId: "usr-1"
      })
    ).toThrow(/nota de restauraci/);
    miembro.actualizarDisciplinaPastoral({
      enDisciplina: false,
      notaLevantamiento: "Restauración acordada con el consejo",
      autorId: "usr-1"
    });
    expect(miembro.enDisciplina).toBe(false);
    expect(miembro.notaLevantamientoDisciplina).toContain("Restauración");
  });
});

describe("Ministerio: suspender / finalizar / restaurar servicio", () => {
  it("suspende solo servicio, respeta Asistente y restaura", () => {
    const base = {
      ministerioId: "m1",
      fechaAsignacion: new Date(),
      asignadoPorId: "a",
      esExcepcionAutorizada: false,
      autorizadoPorAdminId: null,
      justificacionExcepcion: null
    };
    const min = new Ministerio({
      id: "m1",
      nombre: "Ministerio X",
      integrantes: [
        {
          ...base,
          personaId: "p-servicio",
          rolEnMinisterio: RolEnMinisterio.SERVIDOR_COLABORADOR,
          activa: true
        },
        {
          ...base,
          personaId: "p-asistente",
          rolEnMinisterio: RolEnMinisterio.ASISTENTE_MINISTERIO,
          activa: true
        }
      ]
    });

    expect(min.suspenderServicioPorDisciplina("p-asistente")).toBe(false);
    expect(min.tieneIntegranteActivo("p-asistente")).toBe(true);

    expect(min.suspenderServicioPorDisciplina("p-servicio")).toBe(true);
    expect(min.tieneIntegranteActivo("p-servicio")).toBe(false);
    expect(min.tieneServicioSuspendido("p-servicio")).toBe(true);

    expect(min.restaurarServicioSuspendido("p-servicio")).toBe(true);
    expect(min.tieneServicioActivo("p-servicio")).toBe(true);
    expect(min.tieneServicioSuspendido("p-servicio")).toBe(false);
  });

  it("finalizar servicio da baja definitiva (no restaurable)", () => {
    const min = new Ministerio({
      id: "m2",
      nombre: "Ministerio Y",
      integrantes: [
        {
          personaId: "p1",
          ministerioId: "m2",
          rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
          fechaAsignacion: new Date(),
          asignadoPorId: "a",
          esExcepcionAutorizada: false,
          autorizadoPorAdminId: null,
          justificacionExcepcion: null,
          activa: true
        }
      ]
    });
    expect(min.finalizarServicioPorDisciplina("p1")).toBe(true);
    expect(min.restaurarServicioSuspendido("p1")).toBe(false);
  });
});
