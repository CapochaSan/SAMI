import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import { PlantillasTurnosService } from "../src/infrastructure/agenda/plantillas-turnos.service";
import { TurnosReunionService } from "../src/infrastructure/agenda/turnos-reunion.service";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import type { PermisosMinisterioService } from "../src/infrastructure/auth/permisos-ministerio.service";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";

const ADMIN: AuthenticatedUser = {
  userId: "usr-admin",
  email: "admin@rdv.org",
  rol: RolSistema.ADMIN_PASTOR,
  personaId: "per-admin",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: true
};

const LIDER_MULTIMEDIA: AuthenticatedUser = {
  userId: "usr-lider-mm",
  email: "mm@rdv.org",
  rol: RolSistema.LIDER_MINISTERIO,
  personaId: "per-mm",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const LIDER_ALABANZA: AuthenticatedUser = {
  userId: "usr-lider-alab",
  email: "alab@rdv.org",
  rol: RolSistema.LIDER_MINISTERIO,
  personaId: "per-alab",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const SIERVO_DELEGADO_MM: AuthenticatedUser = {
  userId: "usr-del-mm",
  email: "del@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "per-del-mm",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

function makePlantillasMock(ctx: {
  esAdminPastor: boolean;
  esAdminPastoral: boolean;
  ministeriosGestionIds: string[];
  ministeriosDelegadosTurnosIds: string[];
}) {
  return {
    obtenerContextoPermisosTurnos: vi.fn().mockResolvedValue({
      ...ctx,
      actorEliminado: false,
      actorEnDisciplina: false
    })
  } as unknown as PlantillasTurnosService;
}

describe("Fase 16B (v2.10.1) — Configuración esparcida de tareas y cupos por rutina", () => {
  it("(a) configurarTareasRutina persiste exclusiones + cupoMaximoOverride (borrando defaults), permite líder dueño, bloquea otro ministerio/delegado (403) y aplica anti-IDOR (400)", async () => {
    const upsertSpy = vi.fn().mockResolvedValue({});
    const deleteManySpy = vi.fn().mockResolvedValue({ count: 1 });

    const prisma = {
      cronogramaGrupoTareasRecord: {
        findFirst: vi.fn().mockResolvedValue({
          id: "sub-mie-mm",
          cronogramaActividad: {
            id: "cron-mie",
            iglesiaId: "igl-1",
            titulo: "Reunión de estudio y oración"
          },
          grupoTareas: {
            id: "grp-mm",
            iglesiaId: "igl-1",
            ministerioId: "min-mm",
            nombre: "Multimedia",
            tareas: [
              { id: "tar-compu1" },
              { id: "tar-consola" },
              { id: "tar-camara" }
            ]
          }
        })
      },
      personaRecord: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ eliminado: false, enDisciplina: false })
      },
      asignacionMinisterioRecord: {
        findMany: vi.fn().mockImplementation(({ where }: { where: { personaId: string } }) =>
          Promise.resolve(
            where.personaId === "per-del-mm" ? [{ ministerioId: "min-mm" }] : []
          )
        )
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          cronogramaGrupoTareaConfigRecord: {
            upsert: upsertSpy,
            deleteMany: deleteManySpy
          }
        })
      )
    } as unknown as PrismaService;

    const permisos = {
      resolverAlcanceUsuario: vi
        .fn()
        .mockImplementation((usuario: AuthenticatedUser) => {
          if (usuario.userId === "usr-lider-mm") {
            return Promise.resolve({
              idsPermitidos: ["min-mm"],
              puedeGestionar: (id: string) => id === "min-mm"
            });
          }
          if (usuario.userId === "usr-lider-alab") {
            return Promise.resolve({
              idsPermitidos: ["min-alab"],
              puedeGestionar: (id: string) => id === "min-alab"
            });
          }
          return Promise.resolve({
            idsPermitidos: [],
            puedeGestionar: () => false
          });
        })
    } as unknown as PermisosMinisterioService;

    const svc = new PlantillasTurnosService(prisma, permisos);

    // 1. Líder dueño (Multimedia) puede guardar exclusiones, override y volver a default
    const res = await svc.configurarTareasRutina(
      LIDER_MULTIMEDIA,
      "cron-mie",
      "grp-mm",
      {
        tareas: [
          {
            tareaPlantillaId: "tar-camara",
            habilitada: false,
            cupoMaximoOverride: null
          },
          {
            tareaPlantillaId: "tar-consola",
            habilitada: true,
            cupoMaximoOverride: 2
          },
          {
            tareaPlantillaId: "tar-compu1",
            habilitada: true,
            cupoMaximoOverride: null
          }
        ]
      }
    );

    expect(res.cronogramaId).toBe("cron-mie");
    expect(res.grupoTareasId).toBe("grp-mm");
    expect(upsertSpy).toHaveBeenCalledTimes(2);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          cronogramaGrupoTareasId: "sub-mie-mm",
          tareaPlantillaId: "tar-camara",
          habilitada: false,
          cupoMaximoOverride: null
        }
      })
    );
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        create: {
          cronogramaGrupoTareasId: "sub-mie-mm",
          tareaPlantillaId: "tar-consola",
          habilitada: true,
          cupoMaximoOverride: 2
        }
      })
    );
    expect(deleteManySpy).toHaveBeenCalledWith({
      where: {
        cronogramaGrupoTareasId: "sub-mie-mm",
        tareaPlantillaId: "tar-compu1"
      }
    });

    // 2. Líder de otro ministerio recibe 403 Forbidden
    await expect(
      svc.configurarTareasRutina(LIDER_ALABANZA, "cron-mie", "grp-mm", {
        tareas: [
          {
            tareaPlantillaId: "tar-camara",
            habilitada: false,
            cupoMaximoOverride: null
          }
        ]
      })
    ).rejects.toThrow(ForbiddenException);

    // 3. Siervo delegado (puedeGestionarTurnos = true) recibe 403 Forbidden
    await expect(
      svc.configurarTareasRutina(SIERVO_DELEGADO_MM, "cron-mie", "grp-mm", {
        tareas: [
          {
            tareaPlantillaId: "tar-camara",
            habilitada: false,
            cupoMaximoOverride: null
          }
        ]
      })
    ).rejects.toThrow(ForbiddenException);

    // 4. Anti-IDOR: tareaPlantillaId que no pertenece al grupo recibe 400 BadRequest
    await expect(
      svc.configurarTareasRutina(ADMIN, "cron-mie", "grp-mm", {
        tareas: [
          {
            tareaPlantillaId: "tar-ajena-otro-grupo",
            habilitada: false,
            cupoMaximoOverride: null
          }
        ]
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("(b) obtenerDetalleOcurrencia omite Cámara en Miércoles (habilitada: false) y la incluye en Domingo", async () => {
    const tareasBase = [
      { id: "tar-compu1", nombre: "Compu 1", cupoMaximo: 1, orden: 0, activa: true },
      { id: "tar-consola", nombre: "Consola", cupoMaximo: 1, orden: 1, activa: true },
      { id: "tar-camara", nombre: "Cámara", cupoMaximo: 1, orden: 2, activa: true }
    ];

    const prisma = {
      cronogramaActividadRecord: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { id: string } }) => {
          const esMiercoles = where.id === "cron-mie";
          return Promise.resolve({
            id: where.id,
            iglesiaId: "igl-1",
            ministerioId: null,
            titulo: esMiercoles ? "Reunión de estudio y oración" : "Reunión General",
            descripcion: "",
            frecuencia: "SEMANAL",
            diaSemana: esMiercoles ? 3 : 0,
            semanaDelMes: null,
            semanasExcluidas: "",
            horaInicio: esMiercoles ? "20:00" : "10:00",
            horaFin: esMiercoles ? "21:30" : "12:00",
            duracionMinutos: 90,
            lugar: "Templo",
            espacioComunId: null,
            lugarLibre: "",
            visibilidad: "PUBLICO_CONGREGACION",
            ministerio: null,
            espacioComun: null,
            gruposTareas: [
              {
                orden: 0,
                grupoTareasId: "grp-mm",
                tareasConfig: esMiercoles
                  ? [
                      {
                        tareaPlantillaId: "tar-camara",
                        habilitada: false,
                        cupoMaximoOverride: null
                      },
                      {
                        tareaPlantillaId: "tar-consola",
                        habilitada: true,
                        cupoMaximoOverride: 2
                      }
                    ]
                  : [],
                grupoTareas: {
                  id: "grp-mm",
                  nombre: "Multimedia",
                  descripcion: null,
                  colorHex: "#005A70",
                  orden: 0,
                  activo: true,
                  ministerioId: "min-mm",
                  ministerio: {
                    id: "min-mm",
                    nombre: "Multimedia",
                    colorAcento: "#005A70"
                  },
                  tareas: tareasBase
                }
              }
            ]
          });
        })
      },
      reunionAgendaRecord: {
        findFirst: vi.fn().mockResolvedValue(null)
      }
    } as unknown as PrismaService;

    const svc = new TurnosReunionService(
      prisma,
      makePlantillasMock({
        esAdminPastor: true,
        esAdminPastoral: true,
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: []
      })
    );

    const mie = await svc.obtenerDetalleOcurrencia(ADMIN, "cron-mie", "2027-01-06");
    const dom = await svc.obtenerDetalleOcurrencia(ADMIN, "cron-dom", "2027-01-03");

    const mieTareas = mie.grupos[0]?.tareas ?? [];
    expect(mieTareas.map((t) => t.tareaPlantillaId)).toEqual([
      "tar-compu1",
      "tar-consola"
    ]);
    expect(
      mieTareas.find((t) => t.tareaPlantillaId === "tar-consola")?.cupoMaximo
    ).toBe(2);
    expect(
      mieTareas.find((t) => t.tareaPlantillaId === "tar-consola")?.cupoModificado
    ).toBe(true);
    expect(mie.grupos[0]?.cupoTotal).toBe(3);

    const domTareas = dom.grupos[0]?.tareas ?? [];
    expect(domTareas.map((t) => t.tareaPlantillaId)).toEqual([
      "tar-compu1",
      "tar-consola",
      "tar-camara"
    ]);
    expect(dom.grupos[0]?.cupoTotal).toBe(3);
  });

  it("(c) copiarTurnosDeAnterior omite asignaciones de tareas deshabilitadas para la rutina destino e incrementa omitidos", async () => {
    const createSpy = vi.fn().mockResolvedValue({});

    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-mie-actual",
          iglesiaId: "igl-1",
          ministerioId: null,
          cronogramaOrigenId: "cron-mie",
          titulo: "Reunión de estudio y oración",
          fechaInicio: new Date("2027-01-13T20:00:00-03:00"),
          fechaFin: new Date("2027-01-13T21:30:00-03:00")
        }),
        findFirst: vi.fn().mockResolvedValue({
          id: "reu-mie-prev",
          titulo: "Miércoles anterior",
          asignacionesTurno: [
            {
              personaId: "per-1",
              grupoTareasId: "grp-mm",
              tareaPlantillaId: "tar-consola",
              rolTurno: "Consola",
              notas: null,
              persona: { id: "per-1", eliminado: false, enDisciplina: false }
            },
            {
              personaId: "per-2",
              grupoTareasId: "grp-mm",
              tareaPlantillaId: "tar-camara",
              rolTurno: "Cámara",
              notas: null,
              persona: { id: "per-2", eliminado: false, enDisciplina: false }
            }
          ]
        })
      },
      grupoTareasTurnoRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "grp-mm",
          iglesiaId: "igl-1",
          ministerioId: "min-mm"
        })
      },
      cronogramaGrupoTareasRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            tareasConfig: [
              {
                tareaPlantillaId: "tar-camara",
                habilitada: false,
                cupoMaximoOverride: null
              }
            ],
            grupoTareas: {
              tareas: [
                { id: "tar-consola", cupoMaximo: 1, activa: true },
                { id: "tar-camara", cupoMaximo: 1, activa: true }
              ]
            }
          }
        ])
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          asignacionTurnoReunionRecord: { create: createSpy }
        })
      )
    } as unknown as PrismaService;

    const svc = new TurnosReunionService(
      prisma,
      makePlantillasMock({
        esAdminPastor: false,
        esAdminPastoral: false,
        ministeriosGestionIds: ["min-mm"],
        ministeriosDelegadosTurnosIds: []
      })
    );

    const res = await svc.copiarTurnosDeAnterior(
      LIDER_MULTIMEDIA,
      "reu-mie-actual",
      "grp-mm"
    );

    expect(res.copiados).toBe(1);
    expect(res.omitidos).toBe(1);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tareaPlantillaId: "tar-consola",
          personaId: "per-1"
        })
      })
    );
  });

  it("(d) asignaciones históricas en tareas deshabilitadas posteriormente siguen visibles en obtenerDetalleReunion con fueraDeRutinaActual: true y cupoMaximo: 0", async () => {
    const tareasBase = [
      { id: "tar-consola", nombre: "Consola", cupoMaximo: 1, orden: 0, activa: true },
      { id: "tar-camara", nombre: "Cámara", cupoMaximo: 1, orden: 1, activa: true }
    ];

    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-mie-hist",
          iglesiaId: "igl-1",
          ministerioId: null,
          cronogramaOrigenId: "cron-mie",
          fechaOcurrenciaOriginal: new Date("2026-12-30T00:00:00.000Z"),
          titulo: "Reunión de estudio y oración",
          descripcion: "",
          fechaInicio: new Date("2026-12-30T20:00:00-03:00"),
          fechaFin: new Date("2026-12-30T21:30:00-03:00"),
          lugar: "Templo",
          espacioComunId: null,
          espacioComun: null,
          lugarLibre: "",
          tipo: "ACTIVIDAD_ESPECIAL",
          estado: "PROGRAMADA",
          soloTurnos: true,
          motivoCambio: null,
          ministerio: null,
          notas: [],
          cronogramaOrigen: {
            diaSemana: 3,
            frecuencia: "SEMANAL",
            semanaDelMes: null,
            semanasExcluidas: "",
            gruposTareas: [
              {
                orden: 0,
                grupoTareasId: "grp-mm",
                tareasConfig: [
                  {
                    tareaPlantillaId: "tar-camara",
                    habilitada: false,
                    cupoMaximoOverride: null
                  }
                ],
                grupoTareas: {
                  id: "grp-mm",
                  nombre: "Multimedia",
                  descripcion: null,
                  colorHex: "#005A70",
                  orden: 0,
                  activo: true,
                  ministerioId: "min-mm",
                  ministerio: {
                    id: "min-mm",
                    nombre: "Multimedia",
                    colorAcento: "#005A70"
                  },
                  tareas: tareasBase
                }
              }
            ]
          },
          gruposTareas: [
            {
              orden: 0,
              grupoTareas: {
                id: "grp-mm",
                nombre: "Multimedia",
                descripcion: null,
                colorHex: "#005A70",
                orden: 0,
                activo: true,
                ministerioId: "min-mm",
                ministerio: {
                  id: "min-mm",
                  nombre: "Multimedia",
                  colorAcento: "#005A70"
                },
                tareas: tareasBase
              }
            }
          ]
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "tur-hist-camara",
            reunionAgendaId: "reu-mie-hist",
            personaId: "per-hist",
            grupoTareasId: "grp-mm",
            tareaPlantillaId: "tar-camara",
            rolTurno: "Cámara",
            estado: "CONFIRMADO",
            notas: null,
            motivoRechazo: null,
            confirmadoEn: new Date("2026-12-29T18:00:00-03:00"),
            persona: {
              nombre: "Sofía",
              apellido: "Linares",
              telefonoNormalizado: null,
              eliminado: false,
              enDisciplina: false,
              usuario: null
            },
            asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
          }
        ])
      }
    } as unknown as PrismaService;

    const svc = new TurnosReunionService(
      prisma,
      makePlantillasMock({
        esAdminPastor: true,
        esAdminPastoral: true,
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: []
      })
    );

    const detalle = await svc.obtenerDetalleReunion(ADMIN, "reu-mie-hist");
    const tareas = detalle.grupos[0]?.tareas ?? [];

    const consola = tareas.find((t) => t.tareaPlantillaId === "tar-consola");
    const camara = tareas.find((t) => t.tareaPlantillaId === "tar-camara");

    expect(consola).toBeDefined();
    expect(consola?.fueraDeRutinaActual).toBe(false);
    expect(consola?.cupoMaximo).toBe(1);

    expect(camara).toBeDefined();
    expect(camara?.fueraDeRutinaActual).toBe(true);
    expect(camara?.cupoMaximo).toBe(0);
    expect(camara?.asignaciones).toHaveLength(1);
    expect(camara?.asignaciones[0]?.nombreCompleto).toBe("Sofía Linares");
  });
});
