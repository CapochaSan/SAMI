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

const SIN_ACCESO: AuthenticatedUser = {
  userId: "usr-otro",
  email: "otro@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "per-otro",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

function makePlantillasMock(esAdmin: boolean) {
  return {
    obtenerContextoPermisosTurnos: vi.fn().mockResolvedValue({
      esAdminPastor: esAdmin,
      esAdminPastoral: esAdmin,
      actorEliminado: false,
      actorEnDisciplina: false,
      ministeriosGestionIds: [],
      ministeriosDelegadosTurnosIds: []
    })
  } as unknown as PlantillasTurnosService;
}

describe("Fase 17 (v2.11.0) — GET /ministerios/:id/turnos-resumen", () => {
  it("proyecta Domingo vs. Miércoles con overrides, agrupa cargaPorPersona (incl. 0 turnos), omite enDisciplina y bloquea 403 sin acceso", async () => {
    const tareasBase = [
      { id: "tar-consola", nombre: "Consola", cupoMaximo: 1, orden: 0, activa: true },
      { id: "tar-camara", nombre: "Cámara", cupoMaximo: 1, orden: 1, activa: true }
    ];

    const cronDom = {
      id: "cron-dom",
      iglesiaId: "igl-1",
      ministerioId: null,
      titulo: "Reunión General",
      frecuencia: "SEMANAL",
      diaSemana: 0, // Domingo
      semanaDelMes: null,
      semanasExcluidas: "",
      horaInicio: "10:00",
      horaFin: "12:00",
      duracionMinutos: 120,
      lugar: "Templo",
      lugarLibre: "",
      espacioComun: { nombre: "Templo Principal" },
      activo: true
    };

    const cronMie = {
      id: "cron-mie",
      iglesiaId: "igl-1",
      ministerioId: null,
      titulo: "Estudio y Oración",
      frecuencia: "SEMANAL",
      diaSemana: 3, // Miércoles
      semanaDelMes: null,
      semanasExcluidas: "",
      horaInicio: "21:00",
      horaFin: "22:30",
      duracionMinutos: 90,
      lugar: "Templo",
      lugarLibre: "",
      espacioComun: null,
      activo: true
    };

    const prisma = {
      grupoTareasTurnoRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "grp-mm",
            nombre: "Multimedia",
            colorHex: "#005A70",
            orden: 0,
            activo: true,
            ministerioId: "min-mm",
            ministerio: { id: "min-mm", nombre: "Multimedia", colorAcento: "#005A70" },
            tareas: tareasBase,
            cronogramas: [
              {
                cronogramaActividadId: "cron-dom",
                tareasConfig: [],
                cronogramaActividad: cronDom
              },
              {
                cronogramaActividadId: "cron-mie",
                tareasConfig: [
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
                ],
                cronogramaActividad: cronMie
              }
            ]
          }
        ])
      },
      asignacionMinisterioRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            persona: {
              id: "per-ana",
              nombre: "Ana",
              apellido: "Gómez",
              eliminado: false,
              enDisciplina: false
            }
          },
          {
            persona: {
              id: "per-lucas",
              nombre: "Lucas",
              apellido: "Paz",
              eliminado: false,
              enDisciplina: false
            }
          },
          {
            persona: {
              id: "per-disc",
              nombre: "Oculto",
              apellido: "Disciplina",
              eliminado: false,
              enDisciplina: true
            }
          }
        ])
      },
      periodoRecesoRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      reunionAgendaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "reu-dom-3",
            iglesiaId: "igl-1",
            ministerioId: null,
            cronogramaOrigenId: "cron-dom",
            fechaOcurrenciaOriginal: new Date("2027-01-03T00:00:00.000Z"),
            tipo: "ACTIVIDAD_ESPECIAL",
            estado: "PROGRAMADA",
            titulo: "Reunión General",
            fechaInicio: new Date("2027-01-03T10:00:00-03:00"),
            fechaFin: new Date("2027-01-03T12:00:00-03:00"),
            lugar: "Templo",
            lugarLibre: "",
            espacioComun: { nombre: "Templo Principal" },
            soloTurnos: true,
            gruposTareas: [{ grupoTareasId: "grp-mm" }],
            asignacionesTurno: [
              {
                id: "t-1",
                reunionAgendaId: "reu-dom-3",
                personaId: "per-ana",
                grupoTareasId: "grp-mm",
                tareaPlantillaId: "tar-consola",
                rolTurno: "Consola",
                estado: "CONFIRMADO",
                notas: null,
                motivoRechazo: null,
                confirmadoEn: new Date("2027-01-02T10:00:00-03:00"),
                persona: {
                  id: "per-ana",
                  nombre: "Ana",
                  apellido: "Gómez",
                  telefonoNormalizado: null,
                  eliminado: false,
                  enDisciplina: false,
                  usuario: null
                },
                asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
              },
              {
                id: "t-disc",
                reunionAgendaId: "reu-dom-3",
                personaId: "per-disc",
                grupoTareasId: "grp-mm",
                tareaPlantillaId: "tar-camara",
                rolTurno: "Cámara",
                estado: "CONFIRMADO",
                notas: null,
                motivoRechazo: null,
                confirmadoEn: null,
                persona: {
                  id: "per-disc",
                  nombre: "Oculto",
                  apellido: "Disciplina",
                  telefonoNormalizado: null,
                  eliminado: false,
                  enDisciplina: true,
                  usuario: null
                },
                asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
              }
            ]
          }
        ])
      }
    } as unknown as PrismaService;

    const permisos = {
      resolverAlcanceUsuario: vi
        .fn()
        .mockImplementation((u: AuthenticatedUser) =>
          Promise.resolve({
            puedeVer: (minId: string) => u.userId === "usr-admin" && minId === "min-mm"
          })
        )
    } as unknown as PermisosMinisterioService;

    const svc = new TurnosReunionService(
      prisma,
      makePlantillasMock(true),
      undefined,
      undefined,
      permisos
    );

    // 1. Usuario autorizado recibe proyección entre Dom 2027-01-03 y Mié 2027-01-06
    const res = await svc.obtenerTurnosResumenMinisterio(ADMIN, "min-mm", {
      desde: "2027-01-03",
      hasta: "2027-01-06"
    });

    expect(res.puedeGestionarTurnos).toBe(true);
    expect(res.tieneGruposConfigurados).toBe(true);
    expect(res.eventos).toHaveLength(2);

    const evDom = res.eventos.find((e) => e.fecha === "2027-01-03")!;
    const evMie = res.eventos.find((e) => e.fecha === "2027-01-06")!;

    // Domingo incluye Consola (1) y Cámara (1) -> total 2, cubierto 1 (enDisciplina omitido)
    expect(evDom.reunionAgendaId).toBe("reu-dom-3");
    expect(evDom.grupos[0]?.tareasEfectivas.map((t) => t.tareaPlantillaId)).toEqual([
      "tar-consola",
      "tar-camara"
    ]);
    expect(evDom.puestosTotales).toBe(2);
    expect(evDom.puestosCubiertos).toBe(1);

    // Miércoles excluye Cámara y overridea Consola a cupo 2
    expect(evMie.reunionAgendaId).toBeNull();
    expect(evMie.grupos[0]?.tareasEfectivas.map((t) => t.tareaPlantillaId)).toEqual([
      "tar-consola"
    ]);
    expect(evMie.grupos[0]?.tareasEfectivas[0]?.cupoEfectivo).toBe(2);
    expect(evMie.grupos[0]?.tareasEfectivas[0]?.cupoModificado).toBe(true);
    expect(evMie.puestosTotales).toBe(2);

    // Carga por persona: Ana (1), Lucas (0), Oculto (excluido silenciosamente)
    expect(res.cargaPorPersona.map((p) => [p.personaId, p.totalTurnos])).toEqual([
      ["per-ana", 1],
      ["per-lucas", 0]
    ]);
    expect(res.cargaPorPersona[0]?.confirmados).toBe(1);
    expect(res.cargaPorPersona[0]?.detalle[0]?.rolTurno).toBe("Consola");

    // 2. Usuario sin acceso al ministerio recibe 403 Forbidden
    await expect(
      svc.obtenerTurnosResumenMinisterio(SIN_ACCESO, "min-mm", {
        desde: "2027-01-03",
        hasta: "2027-01-06"
      })
    ).rejects.toThrow(ForbiddenException);
  });
});
