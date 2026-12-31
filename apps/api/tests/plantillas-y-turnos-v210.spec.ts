import { ForbiddenException } from "@nestjs/common";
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

const SIERVO_DELEGADO_ALABANZA: AuthenticatedUser = {
  userId: "usr-del-alab",
  email: "alab@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "per-alab",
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

describe("Fase 16 (v2.10.0) — Lazy Materialization, Permisos por Ministerio, Delegación y Copia Filtrada", () => {
  it("(a) leer ocurrencia fija devuelve grupos suscriptos SIN escribir en BD; el primer turno materializa idempotente con soloTurnos: true", async () => {
    const createReunionSpy = vi.fn().mockResolvedValue({ id: "reu-mat-1" });
    const createManyGruposSpy = vi.fn().mockResolvedValue({ count: 1 });

    const prisma = {
      cronogramaActividadRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "cron-dom",
          iglesiaId: "igl-1",
          ministerioId: null,
          titulo: "Reunión General",
          descripcion: "",
          frecuencia: "SEMANAL",
          diaSemana: 0,
          semanaDelMes: null,
          semanasExcluidas: "",
          horaInicio: "10:00",
          horaFin: "12:00",
          duracionMinutos: 120,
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
                tareas: [
                  {
                    id: "tar-consola",
                    nombre: "Consola",
                    cupoMaximo: 1,
                    orden: 0,
                    activa: true
                  }
                ]
              }
            }
          ]
        })
      },
      reunionAgendaRecord: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-mat-1",
          iglesiaId: "igl-1",
          ministerioId: null,
          titulo: "Reunión General",
          fechaInicio: new Date("2027-01-03T10:00:00-03:00"),
          fechaFin: new Date("2027-01-03T12:00:00-03:00")
        })
      },
      tareaTurnoPlantillaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tar-consola",
          grupoTareasId: "grp-mm",
          nombre: "Consola",
          cupoMaximo: 1,
          activa: true,
          grupoTareas: { iglesiaId: "igl-1", ministerioId: "min-mm" }
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
          id: "tur-new",
          reunionAgendaId: "reu-mat-1",
          personaId: "per-1",
          grupoTareasId: "grp-mm",
          tareaPlantillaId: "tar-consola",
          rolTurno: "Consola",
          estado: "PENDIENTE",
          notas: null,
          motivoRechazo: null,
          confirmadoEn: null,
          persona: {
            nombre: "Juan",
            apellido: "Pérez",
            telefonoNormalizado: null,
            usuario: null
          },
          asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
        })
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "per-1",
          nombre: "Juan",
          apellido: "Pérez",
          telefonoNormalizado: null,
          eliminado: false,
          enDisciplina: false,
          usuario: null
        })
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          reunionAgendaRecord: { create: createReunionSpy },
          reunionGrupoTareasRecord: { createMany: createManyGruposSpy }
        })
      )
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

    // Lectura pura -> 0 escrituras
    const vista = await svc.obtenerDetalleOcurrencia(
      ADMIN,
      "cron-dom",
      "2027-01-03"
    );
    expect(vista.reunionAgendaId).toBeNull();
    expect(vista.grupos).toHaveLength(1);
    expect(vista.grupos[0]?.nombre).toBe("Multimedia");
    expect(createReunionSpy).not.toHaveBeenCalled();

    // Primer turno -> materializa con soloTurnos: true
    const turno = await svc.crearTurnoEnOcurrencia(ADMIN, {
      cronogramaId: "cron-dom",
      fecha: "2027-01-03",
      personaId: "per-1",
      grupoTareasId: "grp-mm",
      tareaPlantillaId: "tar-consola",
      rolTurno: "Consola",
      ignorarConflictoHorario: false
    });
    expect(turno.id).toBe("tur-new");
    expect(createReunionSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cronogramaOrigenId: "cron-dom",
          soloTurnos: true
        })
      })
    );
    expect(createManyGruposSpy).toHaveBeenCalledTimes(1);
  });

  it("(b) líder de Multimedia puede asignar en Multimedia pero recibe 403 al intentar editar Alabanza", async () => {
    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-1",
          iglesiaId: "igl-1",
          ministerioId: null,
          titulo: "Reunión General",
          fechaInicio: new Date("2027-01-03T10:00:00-03:00"),
          fechaFin: new Date("2027-01-03T12:00:00-03:00")
        })
      },
      grupoTareasTurnoRecord: {
        findUnique: vi.fn().mockImplementation(({ where }: { where: { id: string } }) =>
          Promise.resolve(
            where.id === "grp-mm"
              ? { id: "grp-mm", iglesiaId: "igl-1", ministerioId: "min-mm", activo: true }
              : { id: "grp-alab", iglesiaId: "igl-1", ministerioId: "min-alab", activo: true }
          )
        )
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "per-1",
          nombre: "Eva",
          apellido: "Soto",
          telefonoNormalizado: null,
          eliminado: false,
          enDisciplina: false,
          usuario: null
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
          id: "tur-mm",
          reunionAgendaId: "reu-1",
          personaId: "per-1",
          grupoTareasId: "grp-mm",
          tareaPlantillaId: null,
          rolTurno: "Proyector",
          estado: "PENDIENTE",
          notas: null,
          motivoRechazo: null,
          confirmadoEn: null,
          persona: {
            nombre: "Eva",
            apellido: "Soto",
            telefonoNormalizado: null,
            usuario: null
          },
          asignadoPorUsuario: { email: "mm@rdv.org", persona: null }
        })
      }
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

    const ok = await svc.crearTurno(LIDER_MULTIMEDIA, "reu-1", {
      personaId: "per-1",
      grupoTareasId: "grp-mm",
      rolTurno: "Proyector",
      ignorarConflictoHorario: false
    });
    expect(ok.id).toBe("tur-mm");

    await expect(
      svc.crearTurno(LIDER_MULTIMEDIA, "reu-1", {
        personaId: "per-1",
        grupoTareasId: "grp-alab",
        rolTurno: "Voces",
        ignorarConflictoHorario: false
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it("(c) siervo con puedeGestionarTurnos en Alabanza puede asignar en Alabanza pero recibe 403 al editar plantillas de tareas", async () => {
    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-1",
          iglesiaId: "igl-1",
          ministerioId: null,
          titulo: "Reunión General",
          fechaInicio: new Date("2027-01-03T10:00:00-03:00"),
          fechaFin: new Date("2027-01-03T12:00:00-03:00")
        })
      },
      grupoTareasTurnoRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "grp-alab",
          iglesiaId: "igl-1",
          ministerioId: "min-alab",
          activo: true
        })
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "per-v",
          nombre: "Lucas",
          apellido: "Mena",
          telefonoNormalizado: null,
          eliminado: false,
          enDisciplina: false,
          usuario: null
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({
          id: "tur-alab",
          reunionAgendaId: "reu-1",
          personaId: "per-v",
          grupoTareasId: "grp-alab",
          tareaPlantillaId: null,
          rolTurno: "Guitarra",
          estado: "PENDIENTE",
          notas: null,
          motivoRechazo: null,
          confirmadoEn: null,
          persona: {
            nombre: "Lucas",
            apellido: "Mena",
            telefonoNormalizado: null,
            usuario: null
          },
          asignadoPorUsuario: { email: "alab@rdv.org", persona: null }
        })
      }
    } as unknown as PrismaService;

    const plantillasSvc = new PlantillasTurnosService(
      {
        ...prisma,
        asignacionMinisterioRecord: {
          findMany: vi.fn().mockResolvedValue([{ ministerioId: "min-alab" }])
        }
      } as unknown as PrismaService,
      {
        resolverAlcanceUsuario: vi.fn().mockResolvedValue({
          idsPermitidos: [],
          puedeGestionar: () => false
        })
      } as unknown as PermisosMinisterioService
    );

    const turnosSvc = new TurnosReunionService(prisma, plantillasSvc);

    const creado = await turnosSvc.crearTurno(SIERVO_DELEGADO_ALABANZA, "reu-1", {
      personaId: "per-v",
      grupoTareasId: "grp-alab",
      rolTurno: "Guitarra",
      ignorarConflictoHorario: false
    });
    expect(creado.id).toBe("tur-alab");

    await expect(
      plantillasSvc.crearTarea(SIERVO_DELEGADO_ALABANZA, "grp-alab", {
        nombre: "Batería",
        cupoMaximo: 1
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it("(d) copiarTurnosDeAnterior con grupoTareasId copia únicamente ese grupo sin tocar otros ministerios", async () => {
    const createSpy = vi.fn().mockResolvedValue({});
    const findFirstSpy = vi.fn().mockResolvedValue({
      id: "reu-prev",
      titulo: "Domingo anterior",
      asignacionesTurno: [
        {
          personaId: "per-mm-1",
          grupoTareasId: "grp-mm",
          tareaPlantillaId: "tar-c1",
          rolTurno: "Consola",
          notas: null,
          persona: { id: "per-mm-1", eliminado: false, enDisciplina: false }
        }
      ]
    });

    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-actual",
          iglesiaId: "igl-1",
          ministerioId: null,
          cronogramaOrigenId: "cron-dom",
          titulo: "Reunión General",
          fechaInicio: new Date("2027-01-10T10:00:00-03:00"),
          fechaFin: new Date("2027-01-10T12:00:00-03:00")
        }),
        findFirst: findFirstSpy
      },
      grupoTareasTurnoRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "grp-mm",
          iglesiaId: "igl-1",
          ministerioId: "min-mm"
        })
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
      "reu-actual",
      "grp-mm"
    );
    expect(res.copiados).toBe(1);
    expect(findFirstSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          asignacionesTurno: expect.objectContaining({
            where: { grupoTareasId: "grp-mm" }
          })
        })
      })
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          grupoTareasId: "grp-mm",
          personaId: "per-mm-1"
        })
      })
    );
  });
});
