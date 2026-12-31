import { describe, expect, it } from "vitest";
import {
  PermisoGestionTurnoPolicy,
  resolverTareasEfectivasParaRutina,
  validarCupoTareaTurno
} from "../../src/agenda/permiso-gestion-turno.policy";

describe("validarCupoTareaTurno", () => {
  it("cupoMaximo = 1: permite cuando está vacío, bloquea si está ocupado y habilita reemplazo si RECHAZADO", () => {
    expect(
      validarCupoTareaTurno({ cupoMaximo: 1, asignacionesEnTarea: [] })
    ).toEqual({
      permitido: true,
      ocupadosActivos: 0,
      cupoMaximo: 1,
      motivo: null
    });

    const lleno = validarCupoTareaTurno({
      cupoMaximo: 1,
      asignacionesEnTarea: [{ estado: "CONFIRMADO" }]
    });
    expect(lleno.permitido).toBe(false);
    expect(lleno.ocupadosActivos).toBe(1);
    expect(lleno.motivo).toContain("1");

    const reemplazo = validarCupoTareaTurno({
      cupoMaximo: 1,
      asignacionesEnTarea: [{ estado: "RECHAZADO" }]
    });
    expect(reemplazo.permitido).toBe(true);
    expect(reemplazo.ocupadosActivos).toBe(0);
    expect(reemplazo.motivo).toBeNull();
  });

  it("cupoMaximo > 1: ignora RECHAZADO y bloquea al completar los cupos activos", () => {
    const conRechazo = validarCupoTareaTurno({
      cupoMaximo: 3,
      asignacionesEnTarea: [
        { estado: "CONFIRMADO" },
        { estado: "PENDIENTE" },
        { estado: "RECHAZADO" }
      ]
    });
    expect(conRechazo.permitido).toBe(true);
    expect(conRechazo.ocupadosActivos).toBe(2);

    const completo = validarCupoTareaTurno({
      cupoMaximo: 3,
      asignacionesEnTarea: [
        { estado: "CONFIRMADO" },
        { estado: "PENDIENTE" },
        { estado: "CONFIRMADO" }
      ]
    });
    expect(completo.permitido).toBe(false);
    expect(completo.ocupadosActivos).toBe(3);
  });

  it("cupoMaximo = null: siempre permite múltiples asignaciones", () => {
    const res = validarCupoTareaTurno({
      cupoMaximo: null,
      asignacionesEnTarea: [
        { estado: "CONFIRMADO" },
        { estado: "PENDIENTE" },
        { estado: "CONFIRMADO" },
        { estado: "RECHAZADO" }
      ]
    });
    expect(res.permitido).toBe(true);
    expect(res.ocupadosActivos).toBe(3);
    expect(res.cupoMaximo).toBeNull();
  });
});

describe("PermisoGestionTurnoPolicy", () => {
  it("ADMIN_PASTOR puede gestionar cualquier grupo incluso sin ministerioId", () => {
    expect(
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: true,
        grupoMinisterioId: null,
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: []
      })
    ).toBe(true);
  });

  it("líder y siervo delegado del ministerio pueden gestionar turnos de ese grupo, pero no de otro ministerio", () => {
    expect(
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: false,
        grupoMinisterioId: "min-alabanza",
        ministeriosGestionIds: ["min-alabanza"],
        ministeriosDelegadosTurnosIds: []
      })
    ).toBe(true);

    expect(
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: false,
        grupoMinisterioId: "min-alabanza",
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: ["min-alabanza"]
      })
    ).toBe(true);

    expect(
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: false,
        grupoMinisterioId: "min-multimedia",
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: ["min-alabanza"]
      })
    ).toBe(false);
  });

  it("rechaza si el actor está en disciplina o eliminado (no admin)", () => {
    expect(
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: false,
        actorEnDisciplina: true,
        grupoMinisterioId: "min-alabanza",
        ministeriosGestionIds: ["min-alabanza"],
        ministeriosDelegadosTurnosIds: ["min-alabanza"]
      })
    ).toBe(false);

    expect(
      PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: false,
        actorEliminado: true,
        grupoMinisterioId: "min-alabanza",
        ministeriosGestionIds: ["min-alabanza"]
      })
    ).toBe(false);
  });

  it("siervo delegado NO puede editar plantillas ni delegar permisos a terceros", () => {
    expect(
      PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: false,
        grupoMinisterioId: "min-alabanza",
        ministeriosGestionIds: []
      })
    ).toBe(false);

    expect(
      PermisoGestionTurnoPolicy.puedeDelegarGestionTurnos({
        esAdminPastoral: false,
        ministerioId: "min-alabanza",
        ministeriosGestionIds: []
      })
    ).toBe(false);

    expect(
      PermisoGestionTurnoPolicy.puedeAdministrarGruposYSuscripciones({
        esAdminPastor: false
      })
    ).toBe(false);
  });
});

describe("resolverTareasEfectivasParaRutina", () => {
  const tareasBase = [
    { id: "t1", nombre: "Compu 1", cupoMaximo: 1, orden: 0, activa: true },
    { id: "t2", nombre: "Compu 2", cupoMaximo: 1, orden: 1, activa: true },
    { id: "t3", nombre: "Cámara", cupoMaximo: 2, orden: 2, activa: true },
    { id: "t4", nombre: "Voces", cupoMaximo: null, orden: 3, activa: true },
    { id: "t5", nombre: "Inactiva", cupoMaximo: 1, orden: 4, activa: false }
  ];

  it("sin overrides hereda todas las tareas activas con su cupo base en orden", () => {
    const res = resolverTareasEfectivasParaRutina(tareasBase, []);
    expect(res.map((t) => t.id)).toEqual(["t1", "t2", "t3", "t4"]);
    expect(res.every((t) => t.cupoModificado === false)).toBe(true);
  });

  it("habilitada: false excluye únicamente esa tarea", () => {
    const res = resolverTareasEfectivasParaRutina(tareasBase, [
      { tareaPlantillaId: "t2", habilitada: false, cupoMaximoOverride: null },
      { tareaPlantillaId: "t3", habilitada: false, cupoMaximoOverride: null }
    ]);
    expect(res.map((t) => t.nombre)).toEqual(["Compu 1", "Voces"]);
  });

  it("cupoMaximoOverride sobrescribe el cupo base (incluido null -> 2 y 2 -> 1)", () => {
    const res = resolverTareasEfectivasParaRutina(tareasBase, [
      { tareaPlantillaId: "t3", habilitada: true, cupoMaximoOverride: 1 },
      { tareaPlantillaId: "t4", habilitada: true, cupoMaximoOverride: 2 }
    ]);
    const cam = res.find((t) => t.id === "t3");
    const voc = res.find((t) => t.id === "t4");
    expect(cam).toMatchObject({
      cupoMaximo: 1,
      cupoMaximoBase: 2,
      cupoModificado: true
    });
    expect(voc).toMatchObject({
      cupoMaximo: 2,
      cupoMaximoBase: null,
      cupoModificado: true
    });
  });

  it("una tarea nueva agregada al grupo maestro aparece habilitada automáticamente", () => {
    const conNueva = [
      ...tareasBase,
      { id: "t6", nombre: "Transmisión", cupoMaximo: 1, orden: 5, activa: true }
    ];
    const res = resolverTareasEfectivasParaRutina(conNueva, [
      { tareaPlantillaId: "t3", habilitada: false, cupoMaximoOverride: null }
    ]);
    expect(res.some((t) => t.id === "t6" && t.cupoMaximo === 1)).toBe(true);
    expect(res.some((t) => t.id === "t3")).toBe(false);
  });
});
