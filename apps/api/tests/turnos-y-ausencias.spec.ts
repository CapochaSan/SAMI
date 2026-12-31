import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException
} from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import { AlertasAusenciasService } from "../src/infrastructure/acompanamiento/alertas-ausencias.service";
import { PlantillasTurnosService } from "../src/infrastructure/agenda/plantillas-turnos.service";
import { TurnosReunionService } from "../src/infrastructure/agenda/turnos-reunion.service";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import type { PermisosMinisterioService } from "../src/infrastructure/auth/permisos-ministerio.service";
import type { PushNotificationService } from "../src/infrastructure/notifications/push-notification.service";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";

const ADMIN_USER: AuthenticatedUser = {
  userId: "usr-admin",
  email: "pastor@rdv.org",
  rol: RolSistema.ADMIN_PASTOR,
  personaId: "per-admin",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const SERVIDOR_A: AuthenticatedUser = {
  userId: "usr-a",
  email: "a@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "per-a",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const SERVIDOR_B: AuthenticatedUser = {
  userId: "usr-b",
  email: "b@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "per-b",
  iglesiaId: "igl-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

function makePlantillasStub(overrides?: {
  esAdminPastor?: boolean;
  esAdminPastoral?: boolean;
  actorEliminado?: boolean;
  actorEnDisciplina?: boolean;
  ministeriosGestionIds?: string[];
  ministeriosDelegadosTurnosIds?: string[];
}): PlantillasTurnosService {
  return {
    obtenerContextoPermisosTurnos: vi.fn().mockResolvedValue({
      esAdminPastor: overrides?.esAdminPastor ?? true,
      esAdminPastoral: overrides?.esAdminPastoral ?? true,
      actorEliminado: overrides?.actorEliminado ?? false,
      actorEnDisciplina: overrides?.actorEnDisciplina ?? false,
      ministeriosGestionIds: overrides?.ministeriosGestionIds ?? [],
      ministeriosDelegadosTurnosIds:
        overrides?.ministeriosDelegadosTurnosIds ?? []
    })
  } as unknown as PlantillasTurnosService;
}

function makePermisosStub(ids: string[] = []): PermisosMinisterioService {
  return {
    resolverAlcanceUsuario: vi.fn().mockResolvedValue({
      esAdminGlobal: false,
      verTodosMinisterios: false,
      puedeModificarPersonas: false,
      verTodasCelulas: false,
      celulasEncargadoIds: [],
      puedeAccederCelulas: false,
      nivelesPorMinisterio: new Map(ids.map((id) => [id, "GESTION"])),
      idsPermitidos: ids,
      puedeVer: (id: string) => ids.includes(id),
      puedeGestionar: (id: string) => ids.includes(id),
      puedeVerCelula: () => false,
      puedeGestionarCelula: () => false,
      puedeVerEncuentrosCelula: () => false,
      puedeGestionarIntegrantesCelula: () => false
    })
  } as unknown as PermisosMinisterioService;
}

describe("Fase 15 — Turnos de Servidores, Alertas por Ausencias e IglesiaActivaGuard", () => {
  it("detecta solapamiento horario (409 CONFLICTO_HORARIO_TURNO) y permite confirmar con ignorarConflictoHorario: true", async () => {
    const inicio = new Date("2026-12-20T19:00:00-03:00");
    const fin = new Date("2026-12-20T21:00:00-03:00");

    const prisma = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-2",
          iglesiaId: "igl-1",
          ministerioId: "min-1",
          titulo: "Culto Noche",
          fechaInicio: inicio,
          fechaFin: fin
        })
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "per-a",
          nombre: "Ana",
          apellido: "López",
          telefonoNormalizado: "5493511112222",
          eliminado: false,
          enDisciplina: false,
          usuario: { id: "usr-a", avatarUrl: null }
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "tur-1",
            reunionAgendaId: "reu-1",
            rolTurno: "Sonido",
            estado: "CONFIRMADO",
            reunionAgenda: {
              id: "reu-1",
              titulo: "Ensayo Alabanza",
              fechaInicio: new Date("2026-12-20T18:30:00-03:00"),
              fechaFin: new Date("2026-12-20T20:00:00-03:00")
            }
          }
        ]),
        create: vi.fn().mockResolvedValue({
          id: "tur-2",
          reunionAgendaId: "reu-2",
          personaId: "per-a",
          rolTurno: "Multimedia",
          estado: "PENDIENTE",
          notas: null,
          motivoRechazo: null,
          confirmadoEn: null,
          persona: {
            nombre: "Ana",
            apellido: "López",
            telefonoNormalizado: "5493511112222",
            usuario: { avatarUrl: null }
          },
          asignadoPorUsuario: {
            email: "pastor@rdv.org",
            persona: { nombre: "Pastor", apellido: "RDV" }
          }
        })
      }
    } as unknown as PrismaService;

    const push = {
      enviarAUsuario: vi.fn().mockResolvedValue(undefined)
    } as unknown as PushNotificationService;

    const service = new TurnosReunionService(prisma, makePlantillasStub(), push);

    let captured: unknown = null;
    try {
      await service.crearTurno(ADMIN_USER, "reu-2", {
        personaId: "per-a",
        rolTurno: "Multimedia",
        ignorarConflictoHorario: false
      });
    } catch (err) {
      captured = err;
    }

    expect(captured).toBeInstanceOf(ConflictException);
    const body = (captured as ConflictException).getResponse() as {
      code?: string;
      conflictos?: unknown[];
    };
    expect(body.code).toBe("CONFLICTO_HORARIO_TURNO");
    expect(body.conflictos?.length).toBe(1);

    const creado = await service.crearTurno(ADMIN_USER, "reu-2", {
      personaId: "per-a",
      rolTurno: "Multimedia",
      ignorarConflictoHorario: true
    });
    expect(creado.id).toBe("tur-2");
    expect(creado.rolTurno).toBe("Multimedia");
    expect(push.enviarAUsuario).toHaveBeenCalledTimes(1);
  });

  it("excluye silenciosamente personas enDisciplina en turnos y alertas (mensaje neutro sin mencionar disciplina)", async () => {
    const prismaTurnos = {
      reunionAgendaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "reu-1",
          iglesiaId: "igl-1",
          ministerioId: "min-1",
          titulo: "Reunión",
          fechaInicio: new Date("2026-12-21T20:00:00-03:00"),
          fechaFin: new Date("2026-12-21T21:30:00-03:00")
        })
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "per-disc",
          nombre: "Carlos",
          apellido: "Ruiz",
          telefonoNormalizado: null,
          eliminado: false,
          enDisciplina: true,
          usuario: null
        })
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "tur-visible",
            reunionAgendaId: "reu-1",
            personaId: "per-ok",
            rolTurno: "Recepción",
            estado: "PENDIENTE",
            notas: null,
            motivoRechazo: null,
            confirmadoEn: null,
            persona: {
              nombre: "Lucía",
              apellido: "Gómez",
              telefonoNormalizado: null,
              eliminado: false,
              enDisciplina: false,
              usuario: null
            },
            asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
          },
          {
            id: "tur-oculto",
            reunionAgendaId: "reu-1",
            personaId: "per-disc",
            rolTurno: "Sonido",
            estado: "PENDIENTE",
            notas: null,
            motivoRechazo: null,
            confirmadoEn: null,
            persona: {
              nombre: "Carlos",
              apellido: "Ruiz",
              telefonoNormalizado: null,
              eliminado: false,
              enDisciplina: true,
              usuario: null
            },
            asignadoPorUsuario: { email: "admin@rdv.org", persona: null }
          }
        ])
      }
    } as unknown as PrismaService;

    const turnosSvc = new TurnosReunionService(prismaTurnos, makePlantillasStub());

    let manualErr: unknown = null;
    try {
      await turnosSvc.crearTurno(ADMIN_USER, "reu-1", {
        personaId: "per-disc",
        rolTurno: "Sonido",
        ignorarConflictoHorario: false
      });
    } catch (err) {
      manualErr = err;
    }
    expect(manualErr).toBeInstanceOf(BadRequestException);
    expect((manualErr as BadRequestException).message.toLowerCase()).not.toContain(
      "disciplina"
    );

    const listaTurnos = await turnosSvc.listarTurnosReunion(ADMIN_USER, "reu-1");
    expect(listaTurnos).toHaveLength(1);
    expect(listaTurnos[0]?.personaId).toBe("per-ok");

    // Alertas también excluyen silenciosamente personas enDisciplina
    const fechaIngreso = new Date("2026-01-01T12:00:00Z");
    const prismaAlertas = {
      iglesiaRecord: {
        findUnique: vi.fn().mockResolvedValue({ umbralAusenciasConsecutivas: 2 })
      },
      alertaAusenciaGestionRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      celulaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "cel-1",
            nombre: "Célula Centro",
            ministerioId: null,
            colorAcento: "#005A70",
            umbralAusenciasConsecutivas: null,
            integrantes: [
              { personaId: "per-disc", fechaIngreso },
              { personaId: "per-ok", fechaIngreso }
            ],
            encuentros: [
              {
                id: "enc-2",
                fecha: new Date("2026-12-15T20:00:00Z"),
                asistencias: [
                  { personaId: "per-disc", presente: false },
                  { personaId: "per-ok", presente: false }
                ]
              },
              {
                id: "enc-1",
                fecha: new Date("2026-12-08T20:00:00Z"),
                asistencias: [
                  { personaId: "per-disc", presente: false },
                  { personaId: "per-ok", presente: false }
                ]
              }
            ]
          }
        ])
      },
      subgrupoMinisterioRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "per-disc",
            nombre: "Carlos",
            apellido: "Ruiz",
            telefonoNormalizado: null,
            eliminado: false,
            enDisciplina: true,
            estado: "MIEMBRO_BAUTIZADO"
          },
          {
            id: "per-ok",
            nombre: "Lucía",
            apellido: "Gómez",
            telefonoNormalizado: "5493515556666",
            eliminado: false,
            enDisciplina: false,
            estado: "ASISTENTE_RECURRENTE"
          }
        ])
      }
    } as unknown as PrismaService;

    const alertasSvc = new AlertasAusenciasService(
      prismaAlertas,
      makePermisosStub()
    );
    const resAlertas = await alertasSvc.listarAlertas(ADMIN_USER);
    expect(resAlertas.alertas).toHaveLength(1);
    expect(resAlertas.alertas[0]?.personaId).toBe("per-ok");
  });

  it("aplica anti-IDOR en responderMiTurno (403 si no es el titular) y notifica push al líder al rechazar", async () => {
    const prisma = {
      asignacionTurnoReunionRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "tur-1",
          iglesiaId: "igl-1",
          reunionAgendaId: "reu-1",
          personaId: "per-a",
          rolTurno: "Alabanza",
          estado: "PENDIENTE",
          asignadoPorUsuarioId: "usr-admin",
          persona: { id: "per-a", nombre: "Ana", apellido: "López" },
          reunionAgenda: {
            id: "reu-1",
            titulo: "Culto Domingo",
            fechaInicio: new Date("2026-12-27T10:00:00-03:00"),
            fechaFin: new Date("2026-12-27T12:00:00-03:00"),
            lugar: "Templo",
            ministerioId: "min-1",
            ministerio: { nombre: "Alabanza", colorAcento: "#005A70" }
          }
        }),
        update: vi.fn().mockResolvedValue({
          id: "tur-1",
          rolTurno: "Alabanza",
          estado: "RECHAZADO",
          notas: null,
          motivoRechazo: "Viaje familiar",
          confirmadoEn: new Date("2026-12-25T15:00:00Z")
        })
      }
    } as unknown as PrismaService;

    const push = {
      enviarAUsuario: vi.fn().mockResolvedValue(undefined)
    } as unknown as PushNotificationService;

    const service = new TurnosReunionService(prisma, makePlantillasStub(), push);

    await expect(
      service.responderMiTurno(SERVIDOR_B, "tur-1", { estado: "CONFIRMADO" })
    ).rejects.toThrow(ForbiddenException);

    const res = await service.responderMiTurno(SERVIDOR_A, "tur-1", {
      estado: "RECHAZADO",
      motivoRechazo: "Viaje familiar"
    });
    expect(res.estado).toBe("RECHAZADO");
    expect(res.motivoRechazo).toBe("Viaje familiar");
    expect(push.enviarAUsuario).toHaveBeenCalledWith(
      "usr-admin",
      expect.objectContaining({ title: "Turno necesita reemplazo" })
    );
  });

  it("respeta herencia de umbralAusenciasConsecutivas y crea SeguimientoOperativo RN-04 en transacción atómica", async () => {
    const fechaIngreso = new Date("2026-01-01T12:00:00Z");
    const upsertSpy = vi.fn().mockResolvedValue({});
    const segCreateSpy = vi.fn().mockResolvedValue({ id: "seg-123" });

    const prisma = {
      iglesiaRecord: {
        findUnique: vi.fn().mockResolvedValue({ umbralAusenciasConsecutivas: 4 })
      },
      alertaAusenciaGestionRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      celulaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "cel-override",
          iglesiaId: "igl-1",
          ministerioId: null,
          nombre: "Célula Norte"
        }),
        findMany: vi.fn().mockResolvedValue([
          {
            id: "cel-default",
            nombre: "Célula Default",
            ministerioId: null,
            colorAcento: "#005A70",
            umbralAusenciasConsecutivas: null, // hereda 4 -> racha de 2 NO alerta
            integrantes: [{ personaId: "per-a", fechaIngreso }],
            encuentros: [
              {
                id: "e2",
                fecha: new Date("2026-12-15T20:00:00Z"),
                asistencias: [{ personaId: "per-a", presente: false }]
              },
              {
                id: "e1",
                fecha: new Date("2026-12-08T20:00:00Z"),
                asistencias: [{ personaId: "per-a", presente: false }]
              }
            ]
          },
          {
            id: "cel-override",
            nombre: "Célula Norte",
            ministerioId: null,
            colorAcento: "#147A7D",
            umbralAusenciasConsecutivas: 2, // override 2 -> racha de 2 SÍ alerta
            integrantes: [{ personaId: "per-b", fechaIngreso }],
            encuentros: [
              {
                id: "o2",
                fecha: new Date("2026-12-15T20:00:00Z"),
                asistencias: [{ personaId: "per-b", presente: false }]
              },
              {
                id: "o1",
                fecha: new Date("2026-12-08T20:00:00Z"),
                asistencias: [{ personaId: "per-b", presente: false }]
              }
            ]
          }
        ])
      },
      subgrupoMinisterioRecord: {
        findMany: vi.fn().mockResolvedValue([])
      },
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "per-a",
            nombre: "Ana",
            apellido: "López",
            telefonoNormalizado: null,
            eliminado: false,
            enDisciplina: false,
            estado: "ASISTENTE_RECURRENTE"
          },
          {
            id: "per-b",
            nombre: "Bruno",
            apellido: "Díaz",
            telefonoNormalizado: "5493510009999",
            eliminado: false,
            enDisciplina: false,
            estado: "MIEMBRO_BAUTIZADO"
          }
        ])
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          alertaAusenciaGestionRecord: { upsert: upsertSpy },
          seguimientoOperativo: { create: segCreateSpy }
        })
      )
    } as unknown as PrismaService;

    const service = new AlertasAusenciasService(prisma, makePermisosStub());
    const listado = await service.listarAlertas(ADMIN_USER);

    expect(listado.umbralDefaultIglesia).toBe(4);
    expect(listado.alertas).toHaveLength(1);
    expect(listado.alertas[0]?.ambitoId).toBe("cel-override");
    expect(listado.alertas[0]?.umbralAplicado).toBe(2);

    const res = await service.gestionarAlerta(ADMIN_USER, {
      ambito: "CELULA",
      ambitoId: "cel-override",
      personaId: "per-b",
      ultimoEncuentroEvaluadoId: "o2",
      accion: "SEGUIMIENTO_RN04",
      notaBreve: "Se le escribió para saber cómo está.",
      registrarSeguimientoRn04: true
    });

    expect(res.ok).toBe(true);
    expect(res.seguimientoId).toBe("seg-123");
    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(segCreateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          personaId: "per-b",
          tipo: "CONTACTO_PASTORAL",
          estadoTarea: "COMPLETADA"
        })
      })
    );
  });

  it("bloquea con 403 a cuentas SOLO_CAMPAMENTO mediante IglesiaActivaGuard", () => {
    const guard = new IglesiaActivaGuard();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            userId: "usr-ext",
            email: "ext@camp.org",
            rol: RolSistema.SERVIDOR,
            personaId: null,
            iglesiaId: null,
            estadoVinculacion: "SOLO_CAMPAMENTO",
            esSuperAdmin: false
          } satisfies AuthenticatedUser
        })
      })
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
