import {
  ExecutionContext,
  ForbiddenException,
  NotFoundException
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import { RolSistema } from "@sami/contracts";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import { RolesGuard } from "../src/infrastructure/auth/roles.guard";
import { AsistenciaCelulaLiderStrategy } from "../src/infrastructure/notifications/bandeja/asistencia-celula-lider.strategy";
import { NotificacionesUsuarioService } from "../src/infrastructure/notifications/bandeja/notificaciones-usuario.service";
import { ReunionesProximasStrategy } from "../src/infrastructure/notifications/bandeja/reuniones-proximas.strategy";
import { TurnosUsuarioPendientesStrategy } from "../src/infrastructure/notifications/bandeja/turnos-usuario-pendientes.strategy";
import { TurnosReunionService } from "../src/infrastructure/agenda/turnos-reunion.service";
import { NotificacionesUsuarioController } from "../src/presentation/notificaciones-usuario.controller";

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    userId: "u-1",
    email: "user@rdv.org",
    rol: RolSistema.SERVIDOR,
    iglesiaId: "ig-1",
    personaId: "p-1",
    esAncianoOPastor: false,
    esSuperAdmin: false,
    estadoVinculacion: "ACTIVO_EN_IGLESIA",
    verTodosMinisterios: false,
    puedeModificarPersonas: false,
    verTodasCelulas: false,
    ...overrides
  };
}

function makeCtx(user: AuthenticatedUser, handler: unknown, cls: unknown) {
  return {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
    getHandler: () => handler,
    getClass: () => cls
  } as unknown as ExecutionContext;
}

describe("Fase 19 (v2.14.0) — Centro de Notificaciones Híbrido", () => {
  it("(a) bandeja combina avisos persistidos + turnos pendientes + célula sin asistencia (y omite en receso o con asistencia cargada)", async () => {
    const ahora = new Date("2027-01-06T15:00:00-03:00"); // Miércoles
    const manana = new Date("2027-01-07T20:00:00-03:00");

    const prismaMock = {
      personaRecord: {
        findUnique: vi.fn(async () => ({ eliminado: false, enDisciplina: false }))
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn(async () => [
          {
            id: "t-1",
            reunionAgendaId: "r-1",
            rolTurno: "Consola",
            estado: "PENDIENTE",
            grupoTareas: { nombre: "Multimedia" },
            reunionAgenda: { titulo: "Reunión General", fechaInicio: manana }
          }
        ])
      },
      integranteCelulaRecord: {
        findMany: vi.fn(async () => [
          {
            celula: {
              id: "cel-pend",
              nombre: "Célula Centro",
              ministerioId: "m-1",
              diaSemana: 1, // Lunes (ya pasó esta semana)
              creadoEn: new Date("2026-01-01T00:00:00Z"),
              encuentros: []
            }
          },
          {
            celula: {
              id: "cel-receso",
              nombre: "Célula Norte",
              ministerioId: "m-receso",
              diaSemana: 1,
              creadoEn: new Date("2026-01-01T00:00:00Z"),
              encuentros: []
            }
          },
          {
            celula: {
              id: "cel-ok",
              nombre: "Célula Sur",
              ministerioId: "m-1",
              diaSemana: 2,
              creadoEn: new Date("2026-01-01T00:00:00Z"),
              encuentros: [
                {
                  id: "enc-1",
                  fecha: new Date("2027-01-05T20:00:00-03:00"),
                  _count: { asistencias: 6 }
                }
              ]
            }
          }
        ])
      },
      periodoRecesoRecord: {
        findMany: vi.fn(async ({ where }: { where: Record<string, unknown> }) => {
          // Solo m-receso está en receso
          if ("celulaId" in where) return [];
          return [{ ministerioId: "m-receso", celulaId: null }];
        })
      },
      asignacionMinisterioRecord: {
        findMany: vi.fn(async () => [])
      },
      reunionAgendaRecord: {
        findMany: vi.fn(async () => [])
      },
      cronogramaActividadRecord: {
        findMany: vi.fn(async () => [])
      },
      notificacionUsuarioRecord: {
        findMany: vi.fn(async () => [
          {
            id: "n-1",
            tipo: "MENSAJE_PASTORAL",
            titulo: "Ensayo especial",
            cuerpo: "Nos encontramos a las 19:30.",
            enlaceRuta: "/agenda",
            leidaEn: null,
            createdAt: ahora,
            emisor: {
              email: "pastor@rdv.org",
              persona: { nombre: "Santiago", apellido: "Vagnich" }
            }
          }
        ]),
        count: vi.fn(async () => 1)
      }
    };

    const service = new NotificacionesUsuarioService(
      prismaMock as never,
      new TurnosUsuarioPendientesStrategy(prismaMock as never),
      new AsistenciaCelulaLiderStrategy(prismaMock as never),
      new ReunionesProximasStrategy(prismaMock as never)
    );

    vi.useFakeTimers();
    vi.setSystemTime(ahora);
    try {
      const bandeja = await service.obtenerBandeja(makeUser());
      expect(bandeja.contadores).toEqual({
        pendientesAccion: 2,
        turnosPorConfirmar: 1,
        celulasSinAsistencia: 1,
        avisosNoLeidos: 1
      });
      expect(bandeja.pendientes.turnosPorConfirmar[0]?.turnoId).toBe("t-1");
      expect(
        bandeja.pendientes.celulasPendientesAsistencia.map((c) => c.celulaId)
      ).toEqual(["cel-pend"]);
      expect(bandeja.avisos.persistidos[0]?.emisorNombre).toBe(
        "Santiago Vagnich"
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("(b) anti-IDOR impide marcar/archivar notificaciones ajenas y bloquea SOLO_CAMPAMENTO con 403", async () => {
    const updateMany = vi.fn(async () => ({ count: 0 }));
    const service = new NotificacionesUsuarioService(
      { notificacionUsuarioRecord: { updateMany } } as never,
      {} as never,
      {} as never,
      {} as never
    );

    await expect(
      service.marcarLeida(makeUser({ userId: "u-atacante" }), "n-de-otro")
    ).rejects.toThrow(NotFoundException);
    await expect(
      service.archivar(makeUser({ userId: "u-atacante" }), "n-de-otro")
    ).rejects.toThrow(NotFoundException);

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "n-de-otro",
          destinatarioUsuarioId: "u-atacante",
          iglesiaId: "ig-1"
        })
      })
    );

    const iglesiaGuard = new IglesiaActivaGuard();
    expect(() =>
      iglesiaGuard.canActivate(
        makeCtx(
          makeUser({
            iglesiaId: "ig-1",
            estadoVinculacion: "SOLO_CAMPAMENTO"
          }),
          NotificacionesUsuarioController.prototype.obtenerBandeja,
          NotificacionesUsuarioController
        )
      )
    ).toThrow(ForbiddenException);
  });

  it("(c) POST /notificaciones/enviar permite ADMIN_PASTOR con auditoría y rechaza con 403 a LIDER_MINISTERIO y SERVIDOR", async () => {
    const reflector = new Reflector();
    const rolesGuard = new RolesGuard(reflector);

    expect(
      rolesGuard.canActivate(
        makeCtx(
          makeUser({ rol: RolSistema.ADMIN_PASTOR }),
          NotificacionesUsuarioController.prototype.enviar,
          NotificacionesUsuarioController
        )
      )
    ).toBe(true);

    expect(() =>
      rolesGuard.canActivate(
        makeCtx(
          makeUser({ rol: RolSistema.LIDER_MINISTERIO }),
          NotificacionesUsuarioController.prototype.enviar,
          NotificacionesUsuarioController
        )
      )
    ).toThrow(ForbiddenException);

    expect(() =>
      rolesGuard.canActivate(
        makeCtx(
          makeUser({ rol: RolSistema.SERVIDOR }),
          NotificacionesUsuarioController.prototype.enviar,
          NotificacionesUsuarioController
        )
      )
    ).toThrow(ForbiddenException);

    const createMany = vi.fn(async () => ({ count: 2 }));
    const audRegistrar = vi.fn(async () => "aud-1");
    const service = new NotificacionesUsuarioService(
      {
        usuarioRecord: {
          findMany: vi.fn(async () => [{ id: "u-2" }, { id: "u-3" }])
        },
        notificacionUsuarioRecord: { createMany }
      } as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      { registrar: audRegistrar } as never
    );

    const res = await service.enviarMensajePastoral(
      makeUser({ userId: "pastor-1", rol: RolSistema.ADMIN_PASTOR }),
      {
        alcance: "TODA_IGLESIA",
        titulo: "Aviso general",
        cuerpo: "Recordatorio del domingo a las 10:00.",
        enlaceRuta: "/agenda",
        enviarPush: false
      }
    );
    expect(res).toEqual({ enviados: 2 });
    expect(createMany).toHaveBeenCalledTimes(1);
    expect(audRegistrar).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: "NOTIFICACION_PASTORAL_ENVIADA",
        entidad: "NotificacionUsuario"
      })
    );
  });

  it("(d) TurnosReunionService notifica TURNO_ASIGNADO al asignar y TURNO_RECHAZADO al asignador", async () => {
    const fecha = new Date("2027-01-10T10:00:00-03:00");
    const notifService = {
      notificarTurnoAsignado: vi.fn(async () => undefined),
      notificarTurnoRechazado: vi.fn(async () => undefined)
    };

    const prismaMock = {
      reunionAgendaRecord: {
        findUnique: vi.fn(async () => ({
          id: "r-1",
          iglesiaId: "ig-1",
          ministerioId: "m-1",
          titulo: "Culto Domingo",
          fechaInicio: fecha,
          fechaFin: new Date("2027-01-10T12:00:00-03:00"),
          estado: "PROGRAMADA"
        }))
      },
      personaRecord: {
        findUnique: vi.fn(async () => ({
          id: "p-2",
          nombre: "Lucas",
          apellido: "Gómez",
          eliminado: false,
          enDisciplina: false,
          usuario: { id: "u-lucas" }
        }))
      },
      asignacionTurnoReunionRecord: {
        findMany: vi.fn(async () => []),
        create: vi.fn(async () => ({
          id: "turno-99",
          reunionAgendaId: "r-1",
          personaId: "p-2",
          grupoTareasId: null,
          tareaPlantillaId: null,
          rolTurno: "Sonido",
          estado: "PENDIENTE",
          notas: null,
          motivoRechazo: null,
          asignadoPorUsuarioId: "u-lider",
          confirmadoEn: null,
          createdAt: fecha,
          persona: {
            nombre: "Lucas",
            apellido: "Gómez",
            telefonoNormalizado: null,
            usuario: { avatarUrl: null }
          },
          asignadoPorUsuario: {
            email: "lider@rdv.org",
            persona: { nombre: "Ana", apellido: "Líder" }
          }
        })),
        findUnique: vi.fn(async () => ({
          id: "turno-99",
          iglesiaId: "ig-1",
          reunionAgendaId: "r-1",
          personaId: "p-2",
          rolTurno: "Sonido",
          estado: "PENDIENTE",
          asignadoPorUsuarioId: "u-lider",
          persona: { id: "p-2", nombre: "Lucas", apellido: "Gómez" },
          reunionAgenda: {
            id: "r-1",
            titulo: "Culto Domingo",
            fechaInicio: fecha,
            fechaFin: null,
            lugar: "Templo",
            ministerioId: "m-1",
            ministerio: { nombre: "Multimedia", colorAcento: "#005A70" }
          }
        })),
        update: vi.fn(async () => ({
          id: "turno-99",
          rolTurno: "Sonido",
          estado: "RECHAZADO",
          notas: null,
          motivoRechazo: "Viaje",
          confirmadoEn: fecha
        }))
      }
    };

    const plantillasMock = {
      obtenerContextoPermisosTurnos: vi.fn(async () => ({
        esAdminPastoral: true,
        actorEliminado: false,
        actorEnDisciplina: false,
        ministeriosGestionIds: new Set(["m-1"]),
        ministeriosDelegadosTurnosIds: new Set()
      }))
    };

    const turnosService = new TurnosReunionService(
      prismaMock as never,
      plantillasMock as never,
      undefined,
      undefined,
      undefined,
      notifService as never
    );

    await turnosService.crearTurno(
      makeUser({ userId: "u-lider", rol: RolSistema.ADMIN_PASTOR }),
      "r-1",
      {
        personaId: "p-2",
        rolTurno: "Sonido",
        ignorarConflictoHorario: false
      }
    );

    expect(notifService.notificarTurnoAsignado).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatarioUsuarioId: "u-lucas",
        rolTurno: "Sonido",
        reunionAgendaId: "r-1",
        turnoId: "turno-99"
      })
    );

    await turnosService.responderMiTurno(
      makeUser({ userId: "u-lucas", personaId: "p-2" }),
      "turno-99",
      { estado: "RECHAZADO", motivoRechazo: "Viaje" }
    );

    expect(notifService.notificarTurnoRechazado).toHaveBeenCalledWith(
      expect.objectContaining({
        destinatarioUsuarioId: "u-lider",
        personaNombre: "Lucas Gómez",
        motivoRechazo: "Viaje"
      })
    );
  });
});
