import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  AuditoriaAlertasService,
  esContenidoRn06,
  mapearAccionACategoriaAlerta
} from "../src/infrastructure/audit/auditoria-alertas.service";
import {
  AuditoriaSistemaService,
  sanitizarSnapshotAuditoria
} from "../src/infrastructure/audit/auditoria-sistema.service";
import {
  RevertirAuditoriaService,
  evaluarPuedeRevertirse
} from "../src/infrastructure/audit/revertir-auditoria.service";
import { SuperAdminBootstrapService } from "../src/infrastructure/auth/super-admin-bootstrap.service";
import { SuperAdminGuard } from "../src/infrastructure/auth/super-admin.guard";

describe("SuperAdminGuard (Rollback exclusivamente Super-Admin)", () => {
  function crearContexto(user?: Record<string, unknown>) {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user })
      })
    } as unknown as Parameters<SuperAdminGuard["canActivate"]>[0];
  }

  it("permite esSuperAdmin=true y rechaza con 403 a ADMIN_PASTOR y ADMIN_SISTEMA sin flag", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(true)
    } as unknown as Reflector;
    const prismaMock = {
      $queryRaw: vi.fn().mockResolvedValue([{ es_super_admin: false, activo: true }])
    };
    const guard = new SuperAdminGuard(reflector, prismaMock as never);

    await expect(
      guard.canActivate(
        crearContexto({
          userId: "u-pastor",
          email: "pastor@rdv.org",
          rol: RolSistema.ADMIN_PASTOR,
          esSuperAdmin: false
        })
      )
    ).rejects.toThrow(ForbiddenException);

    await expect(
      guard.canActivate(
        crearContexto({
          userId: "u-sys",
          email: "sys@rdv.org",
          rol: RolSistema.ADMIN_SISTEMA,
          esSuperAdmin: false
        })
      )
    ).rejects.toThrow(ForbiddenException);

    await expect(
      guard.canActivate(
        crearContexto({
          userId: "u-super",
          email: "super@rdv.org",
          rol: RolSistema.ADMIN_PASTOR,
          esSuperAdmin: true
        })
      )
    ).resolves.toBe(true);
  });
});

describe("AuditoriaSistemaService & aislamiento RN-06", () => {
  it("detecta contenido RN-06 y limpia claves sensibles de snapshots", () => {
    expect(esContenidoRn06("NotaPastoralConfidencial")).toBe(true);
    expect(esContenidoRn06("DISCIPLINA_ACTUALIZADA")).toBe(true);
    expect(esContenidoRn06("Persona")).toBe(false);

    const limpio = sanitizarSnapshotAuditoria({
      nombre: "Lucas",
      passwordHash: "secret",
      enDisciplina: true,
      motivoDisciplina: "reservado",
      contenidoCifrado: "cipher",
      telefonoNormalizado: "+5493572000111"
    });
    expect(limpio).toEqual({
      nombre: "Lucas",
      telefonoNormalizado: "+5493572000111"
    });
  });

  it("descarta eventos RN-06 y registra eventos operativos disparando alertas", async () => {
    const create = vi.fn().mockResolvedValue({
      id: "aud-1",
      createdAt: new Date("2026-12-24T12:00:00.000Z")
    });
    const despacharEnSegundoPlano = vi.fn();
    const service = new AuditoriaSistemaService(
      { auditoriaSistemaRecord: { create } } as never,
      { despacharEnSegundoPlano } as never
    );

    const resRn06 = await service.registrar({
      usuarioId: "u1",
      entidad: "NotaPastoralConfidencial",
      accion: "NOTA_CREADA",
      resumen: "No debe guardarse"
    });
    expect(resRn06).toBeNull();
    expect(create).not.toHaveBeenCalled();

    const resOk = await service.registrar({
      usuarioId: "u1",
      modulo: "Personas",
      entidad: "Persona",
      entidadId: "p1",
      accion: "PERSONA_ELIMINADA_LOGICA",
      resumen: "Baja lógica de prueba",
      reversible: true,
      snapshotAntes: { eliminado: false, passwordHash: "no-debe-ir" },
      snapshotDespues: { eliminado: true }
    });
    expect(resOk).toBe("aud-1");
    expect(create).toHaveBeenCalledTimes(1);
    const meta = create.mock.calls[0][0].data.metadata;
    expect(meta.snapshotAntes).toEqual({ eliminado: false });
    expect(despacharEnSegundoPlano).toHaveBeenCalledTimes(1);
  });
});

describe("RevertirAuditoriaService (Rollback atomico)", () => {
  function crearPrismaTx(overrides: Record<string, unknown>) {
    const tx = {
      auditoriaSistemaRecord: {
        findUnique: vi.fn(),
        create: vi.fn().mockResolvedValue({
          id: "aud-rev-1",
          resumen: "Reversión aplicada",
          createdAt: new Date("2026-12-24T15:00:00.000Z")
        }),
        update: vi.fn().mockResolvedValue({})
      },
      personaRecord: {
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn()
      },
      usuarioRecord: {
        findUnique: vi.fn(),
        count: vi.fn(),
        update: vi.fn()
      },
      ministerioRecord: {
        findUnique: vi.fn(),
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn()
      },
      cronogramaActividadRecord: {
        findUnique: vi.fn(),
        update: vi.fn()
      },
      celulaRecord: {
        findUnique: vi.fn(),
        update: vi.fn()
      },
      ...overrides
    };
    const prisma = {
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx)
      )
    };
    return { prisma, tx };
  }

  it("rechaza motivo corto, evento no reversible, ya revertido, sin snapshot y RN-06", async () => {
    const { prisma, tx } = crearPrismaTx({});
    const service = new RevertirAuditoriaService(prisma as never);

    await expect(
      service.revertir({
        eventoId: "e1",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "abc"
      })
    ).rejects.toThrow(BadRequestException);

    // RN-06
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-rn06",
      entidad: "NotaPastoralConfidencial",
      accion: "PERSONA_ACTUALIZADA",
      reversible: true,
      revertido: false,
      entidadId: "p1",
      metadata: { snapshotAntes: { nombre: "A" } }
    });
    await expect(
      service.revertir({
        eventoId: "e-rn06",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Motivo valido"
      })
    ).rejects.toThrow(BadRequestException);

    // No reversible
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-norev",
      entidad: "Persona",
      accion: "PERSONA_CREADA",
      reversible: false,
      revertido: false,
      entidadId: "p1",
      metadata: { snapshotAntes: { nombre: "A" } }
    });
    await expect(
      service.revertir({
        eventoId: "e-norev",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Motivo valido"
      })
    ).rejects.toThrow(BadRequestException);

    // Ya revertido
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-done",
      entidad: "Persona",
      accion: "PERSONA_ACTUALIZADA",
      reversible: true,
      revertido: true,
      entidadId: "p1",
      metadata: { snapshotAntes: { nombre: "A" } }
    });
    await expect(
      service.revertir({
        eventoId: "e-done",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Motivo valido"
      })
    ).rejects.toThrow(BadRequestException);

    // Sin snapshotAntes
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-nosnap",
      entidad: "Persona",
      accion: "PERSONA_ACTUALIZADA",
      reversible: true,
      revertido: false,
      entidadId: "p1",
      metadata: {}
    });
    await expect(
      service.revertir({
        eventoId: "e-nosnap",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Motivo valido"
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("protege la invariante del ultimo administrador activo en rol y estado", async () => {
    const { prisma, tx } = crearPrismaTx({});
    const service = new RevertirAuditoriaService(prisma as never);

    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-rol",
      entidad: "Usuario",
      accion: "USUARIO_ROL_ACTUALIZADO",
      reversible: true,
      revertido: false,
      entidadId: "u-admin",
      metadata: { snapshotAntes: { rol: "SERVIDOR", esAncianoOPastor: false } }
    });
    tx.usuarioRecord.findUnique.mockResolvedValueOnce({
      id: "u-admin",
      rol: "ADMIN_PASTOR",
      esSuperAdmin: false,
      activo: true,
      iglesiaId: "ig-1"
    });
    tx.usuarioRecord.count.mockResolvedValueOnce(0);

    await expect(
      service.revertir({
        eventoId: "e-rol",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Revertir ascenso"
      })
    ).rejects.toThrow(BadRequestException);

    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "e-est",
      entidad: "Usuario",
      accion: "USUARIO_ESTADO_ACTUALIZADO",
      reversible: true,
      revertido: false,
      entidadId: "u-admin",
      metadata: { snapshotAntes: { activo: false } }
    });
    tx.usuarioRecord.findUnique.mockResolvedValueOnce({
      id: "u-admin",
      rol: "ADMIN_PASTOR",
      esSuperAdmin: false,
      activo: true,
      iglesiaId: "ig-1"
    });
    tx.usuarioRecord.count.mockResolvedValueOnce(0);

    await expect(
      service.revertir({
        eventoId: "e-est",
        actorUsuarioId: "super-1",
        actorEmail: "super@rdv.org",
        motivo: "Revertir activacion"
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("restaura snapshotAntes de forma atomica, marca revertido=true y crea EVENTO_REVERTIDO", async () => {
    const { prisma, tx } = crearPrismaTx({});
    const despacharEnSegundoPlano = vi.fn();
    const service = new RevertirAuditoriaService(prisma as never, {
      despacharEnSegundoPlano
    } as never);

    // 1. PERSONA_ACTUALIZADA
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-p1",
      entidad: "Persona",
      accion: "PERSONA_ACTUALIZADA",
      reversible: true,
      revertido: false,
      entidadId: "p-1",
      metadata: {
        snapshotAntes: {
          nombre: "Matías",
          apellido: "Rivara",
          dni: "49999448"
        }
      }
    });
    tx.personaRecord.findUnique.mockResolvedValueOnce({
      id: "p-1",
      nombre: "Matías",
      apellido: "Rivara",
      dni: "39999448"
    });
    tx.personaRecord.update.mockResolvedValueOnce({
      id: "p-1",
      nombre: "Matías",
      apellido: "Rivara",
      dni: "49999448"
    });

    const resPersona = await service.revertir({
      eventoId: "ev-p1",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "DNI corregido por error"
    });
    expect(resPersona.eventoReversionId).toBe("aud-rev-1");
    expect(tx.personaRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "p-1" },
        data: expect.objectContaining({ dni: "49999448" })
      })
    );
    expect(tx.auditoriaSistemaRecord.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ accion: "EVENTO_REVERTIDO" })
      })
    );
    expect(tx.auditoriaSistemaRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "ev-p1" },
        data: expect.objectContaining({
          revertido: true,
          eventoReversionId: "aud-rev-1"
        })
      })
    );
    expect(despacharEnSegundoPlano).toHaveBeenCalledTimes(1);

    // 2. PERSONA_ESTADO_CAMBIADO
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-p2",
      entidad: "Persona",
      accion: "PERSONA_ESTADO_CAMBIADO",
      reversible: true,
      revertido: false,
      entidadId: "p-2",
      metadata: { snapshotAntes: { estado: "RECURRENTE" } }
    });
    tx.personaRecord.findUnique.mockResolvedValueOnce({
      id: "p-2",
      estado: "INACTIVO"
    });
    tx.personaRecord.update.mockResolvedValueOnce({
      id: "p-2",
      estado: "RECURRENTE"
    });
    await service.revertir({
      eventoId: "ev-p2",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "Estado restaurado"
    });
    expect(tx.personaRecord.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "p-2" },
        data: expect.objectContaining({ estado: "RECURRENTE" })
      })
    );

    // 3. PERSONA_ELIMINADA_LOGICA
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-p3",
      entidad: "Persona",
      accion: "PERSONA_ELIMINADA_LOGICA",
      reversible: true,
      revertido: false,
      entidadId: "p-3",
      metadata: { snapshotAntes: { eliminado: false } }
    });
    tx.personaRecord.findUnique.mockResolvedValueOnce({
      id: "p-3",
      eliminado: true,
      motivoEliminacion: "Duplicado"
    });
    await service.revertir({
      eventoId: "ev-p3",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "No era duplicado"
    });
    expect(tx.personaRecord.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: "p-3" },
        data: expect.objectContaining({ eliminado: false })
      })
    );

    // 4. MINISTERIO_ACTUALIZADO
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-m1",
      entidad: "Ministerio",
      accion: "MINISTERIO_ACTUALIZADO",
      reversible: true,
      revertido: false,
      entidadId: "m-1",
      metadata: { snapshotAntes: { nombre: "Adoración" } }
    });
    tx.ministerioRecord.findUnique.mockResolvedValueOnce({
      id: "m-1",
      nombre: "Alabanza"
    });
    tx.ministerioRecord.update.mockResolvedValueOnce({
      id: "m-1",
      nombre: "Adoración"
    });
    await service.revertir({
      eventoId: "ev-m1",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "Nombre anterior"
    });
    expect(tx.ministerioRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "m-1" },
        data: expect.objectContaining({ nombre: "Adoración" })
      })
    );

    // 5. HORARIO_MINISTERIO_ELIMINADO
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-h1",
      entidad: "CronogramaActividad",
      accion: "HORARIO_MINISTERIO_ELIMINADO",
      reversible: true,
      revertido: false,
      entidadId: "h-1",
      metadata: { snapshotAntes: { activo: true, titulo: "Ensayo" } }
    });
    tx.cronogramaActividadRecord.findUnique.mockResolvedValueOnce({
      id: "h-1",
      activo: false,
      titulo: "Ensayo"
    });
    tx.cronogramaActividadRecord.update.mockResolvedValueOnce({
      id: "h-1",
      activo: true,
      titulo: "Ensayo"
    });
    await service.revertir({
      eventoId: "ev-h1",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "Reactivar horario"
    });
    expect(tx.cronogramaActividadRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "h-1" },
        data: expect.objectContaining({ activo: true })
      })
    );

    // 6. CELULA_ACTUALIZADA
    tx.auditoriaSistemaRecord.findUnique.mockResolvedValueOnce({
      id: "ev-c1",
      entidad: "Celula",
      accion: "CELULA_ACTUALIZADA",
      reversible: true,
      revertido: false,
      entidadId: "c-1",
      metadata: { snapshotAntes: { horario: "20:00" } }
    });
    tx.celulaRecord.findUnique.mockResolvedValueOnce({
      id: "c-1",
      horario: "21:00"
    });
    tx.celulaRecord.update.mockResolvedValueOnce({
      id: "c-1",
      horario: "20:00"
    });
    await service.revertir({
      eventoId: "ev-c1",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "Volver horario anterior"
    });
    expect(tx.celulaRecord.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "c-1" },
        data: expect.objectContaining({ horario: "20:00" })
      })
    );
  });
});

describe("AuditoriaAlertasService (INMEDIATA / DIGEST / DESACTIVADA)", () => {
  it("despacha email+push solo para INMEDIATA, omite DESACTIVADA y nunca mapea RN-06", async () => {
    expect(
      mapearAccionACategoriaAlerta("NOTA_CREADA", "NotaPastoralConfidencial")
    ).toBeNull();

    const enviarAlertaAuditoria = vi.fn().mockResolvedValue(undefined);
    const enviarAUsuario = vi.fn().mockResolvedValue(undefined);
    const prismaMock = {
      usuarioRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "a-inm",
            email: "inm@rdv.org",
            preferenciaNotificacionAdmin: {
              reglasAuditoria: {
                canalEmail: true,
                canalPush: true,
                categorias: { cambiosRolPermisos: "INMEDIATA" }
              }
            }
          },
          {
            id: "a-dig",
            email: "dig@rdv.org",
            preferenciaNotificacionAdmin: {
              reglasAuditoria: {
                canalEmail: true,
                canalPush: true,
                categorias: { cambiosRolPermisos: "DIGEST" }
              }
            }
          },
          {
            id: "a-off",
            email: "off@rdv.org",
            preferenciaNotificacionAdmin: {
              reglasAuditoria: {
                canalEmail: true,
                canalPush: true,
                categorias: { cambiosRolPermisos: "DESACTIVADA" }
              }
            }
          }
        ])
      },
      preferenciaNotificacionAdmin: {
        findUnique: vi.fn().mockResolvedValue({
          reglasAuditoria: {
            canalEmail: true,
            canalPush: true,
            categorias: {
              cambiosRolPermisos: "DIGEST",
              eliminacionPersonas: "DESACTIVADA",
              reversionesAuditoria: "INMEDIATA",
              cambiosMinisteriosAgenda: "DIGEST",
              cambiosCelulasConfig: "DESACTIVADA"
            }
          }
        })
      },
      auditoriaSistemaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "ev-1",
            accion: "USUARIO_ROL_ACTUALIZADO",
            entidad: "Usuario",
            resumen: "Cambio de rol",
            createdAt: new Date("2026-12-23T10:00:00.000Z")
          },
          {
            id: "ev-2",
            accion: "PERSONA_ELIMINADA_LOGICA",
            entidad: "Persona",
            resumen: "Baja lógica",
            createdAt: new Date("2026-12-23T11:00:00.000Z")
          },
          {
            id: "ev-3",
            accion: "EVENTO_REVERTIDO",
            entidad: "Persona",
            resumen: "Rollback",
            createdAt: new Date("2026-12-23T12:00:00.000Z")
          }
        ])
      }
    };

    const service = new AuditoriaAlertasService(
      prismaMock as never,
      { enviarAlertaAuditoria } as never,
      { enviarAUsuario } as never
    );

    const despacho = await service.ejecutarDespacho({
      id: "ev-rol",
      accion: "USUARIO_ROL_ACTUALIZADO",
      entidad: "Usuario",
      resumen: "Cambio de rol a líder"
    });
    expect(despacho).toEqual({ emailsEnviados: 1, pushEnviados: 1 });
    expect(enviarAlertaAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({ emailDestino: "inm@rdv.org" })
    );
    expect(enviarAUsuario).toHaveBeenCalledWith(
      "a-inm",
      expect.objectContaining({ url: "/admin/auditoria" })
    );

    const digest = await service.obtenerEventosParaDigest(
      "a-dig",
      new Date("2026-12-20T00:00:00.000Z")
    );
    expect(digest.map((e) => e.id)).toEqual(["ev-1"]);
  });

  it("revierte PERSONA_ACTUALIZADA restaurando domicilio, tutorNombre y telefonoEmergencia", async () => {
    const updateMock = vi.fn().mockResolvedValue({
      id: "p-1",
      nombre: "Ana",
      apellido: "Gómez",
      dni: null,
      telefonoNormalizado: null,
      email: null,
      fechaNacimiento: null,
      fechaVisita: null,
      fechaBautismo: null,
      sexo: null,
      estadoCivil: null,
      barrioZona: "Centro",
      domicilio: "Belgrano 100",
      tutorNombre: "Laura Gómez",
      telefonoEmergencia: "3572111000",
      iglesiaOrigen: null
    });
    const tx = {
      auditoriaSistemaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "aud-pers-1",
          entidad: "Persona",
          entidadId: "p-1",
          accion: "PERSONA_ACTUALIZADA",
          reversible: true,
          revertido: false,
          metadata: {
            snapshotAntes: {
              domicilio: "Belgrano 100",
              tutorNombre: "Laura Gómez",
              telefonoEmergencia: "3572111000"
            }
          }
        }),
        create: vi.fn().mockResolvedValue({
          id: "aud-rev-pers-1",
          resumen: "Reversión",
          createdAt: new Date("2026-12-26T12:00:00.000Z")
        }),
        update: vi.fn().mockResolvedValue({})
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "p-1",
          nombre: "Ana",
          apellido: "Gómez",
          dni: null,
          telefonoNormalizado: null,
          email: null,
          fechaNacimiento: null,
          fechaVisita: null,
          fechaBautismo: null,
          sexo: null,
          estadoCivil: null,
          barrioZona: "Centro",
          domicilio: "Calle Falsa 999",
          tutorNombre: "Otro",
          telefonoEmergencia: "3572999999",
          iglesiaOrigen: null
        }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: updateMock
      }
    };
    const prisma = {
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx)
      )
    };
    const service = new RevertirAuditoriaService(prisma as never);
    const res = await service.revertir({
      eventoId: "aud-pers-1",
      actorUsuarioId: "super-1",
      actorEmail: "super@rdv.org",
      motivo: "Restaurar contacto de emergencia"
    });
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: "p-1" },
      data: {
        domicilio: "Belgrano 100",
        tutorNombre: "Laura Gómez",
        telefonoEmergencia: "3572111000"
      }
    });
    expect(res.cambiosRestaurados).toEqual([
      { campo: "Domicilio", antes: "Calle Falsa 999", despues: "Belgrano 100" },
      { campo: "Padre / Madre / Tutor", antes: "Otro", despues: "Laura Gómez" },
      {
        campo: "Teléfono de emergencia",
        antes: "3572999999",
        despues: "3572111000"
      }
    ]);
  });

  it("permite revertir evento histórico PERSONA_ACTUALIZADA desde metadata.cambios (sin snapshotAntes) y registra EVENTO_REVERTIDO", async () => {
    const metadataHistorica = {
      cambios: [
        { campo: "Barrio / Zona", antes: "Centro", despues: "Norte" },
        { campo: "Domicilio", antes: "San Martín 120", despues: "Mitre 450" }
      ]
    };
    expect(
      evaluarPuedeRevertirse({
        accion: "PERSONA_ACTUALIZADA",
        entidad: "Persona",
        entidadId: "p-hist-1",
        revertido: false,
        metadata: metadataHistorica
      })
    ).toBe(true);
    expect(
      evaluarPuedeRevertirse({
        accion: "PERSONA_ACTUALIZADA",
        entidad: "Persona",
        entidadId: "p-hist-1",
        revertido: true,
        metadata: metadataHistorica
      })
    ).toBe(false);

    const updatePersona = vi.fn().mockResolvedValue({
      id: "p-hist-1",
      nombre: "Ana",
      apellido: "Ruiz",
      dni: null,
      telefonoNormalizado: null,
      email: null,
      fechaNacimiento: null,
      fechaVisita: null,
      fechaBautismo: null,
      sexo: null,
      estadoCivil: null,
      barrioZona: "Centro",
      domicilio: "San Martín 120",
      tutorNombre: null,
      telefonoEmergencia: null,
      iglesiaOrigen: null
    });
    const createAuditoria = vi.fn().mockResolvedValue({
      id: "aud-rev-hist",
      resumen: "Revertido",
      createdAt: new Date("2026-12-26T12:00:00.000Z")
    });
    const updateAuditoria = vi.fn().mockResolvedValue({});
    const tx = {
      auditoriaSistemaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "aud-hist-1",
          accion: "PERSONA_ACTUALIZADA",
          entidad: "Persona",
          entidadId: "p-hist-1",
          reversible: false,
          revertido: false,
          metadata: metadataHistorica
        }),
        create: createAuditoria,
        update: updateAuditoria
      },
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          id: "p-hist-1",
          nombre: "Ana",
          apellido: "Ruiz",
          dni: null,
          telefonoNormalizado: null,
          email: null,
          fechaNacimiento: null,
          fechaVisita: null,
          fechaBautismo: null,
          sexo: null,
          estadoCivil: null,
          barrioZona: "Norte",
          domicilio: "Mitre 450",
          tutorNombre: null,
          telefonoEmergencia: null,
          iglesiaOrigen: null
        }),
        findFirst: vi.fn().mockResolvedValue(null),
        update: updatePersona
      }
    };
    const prisma = {
      $transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx)
      )
    };
    const service = new RevertirAuditoriaService(prisma as never);
    const res = await service.revertir({
      eventoId: "aud-hist-1",
      actorUsuarioId: "super-1",
      actorEmail: "santyvagnich@gmail.com",
      motivo: "Error de carga detectado"
    });
    expect(updatePersona).toHaveBeenCalledWith({
      where: { id: "p-hist-1" },
      data: {
        barrioZona: "Centro",
        domicilio: "San Martín 120"
      }
    });
    expect(createAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accion: "EVENTO_REVERTIDO",
          metadata: expect.objectContaining({
            eventoOriginalId: "aud-hist-1",
            motivo: "Error de carga detectado"
          })
        })
      })
    );
    expect(updateAuditoria).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "aud-hist-1" },
        data: expect.objectContaining({
          revertido: true,
          eventoReversionId: "aud-rev-hist"
        })
      })
    );
    expect(res.eventoOriginalId).toBe("aud-hist-1");
  });
});

describe("SuperAdminBootstrapService (santyvagnich@gmail.com)", () => {
  it("garantiza esSuperAdmin, ADMIN_PASTOR, esAncianoOPastor y vinculación activa de forma idempotente", async () => {
    const updateUsuario = vi.fn().mockResolvedValue({});
    const prismaMock = {
      usuarioRecord: {
        findFirst: vi.fn().mockResolvedValue({
          id: "u-santy",
          rol: "ADMIN_PASTOR",
          esSuperAdmin: false,
          esAncianoOPastor: false,
          activo: false,
          iglesiaId: null,
          estadoVinculacion: "SIN_IGLESIA"
        }),
        update: updateUsuario
      },
      iglesiaRecord: {
        findUnique: vi.fn().mockResolvedValue({ id: "iglesia-rio-de-vida-rio-ii" }),
        findFirst: vi.fn()
      }
    };
    const bootstrap = new SuperAdminBootstrapService(prismaMock as never);
    const ok = await bootstrap.asegurarPrivilegiosSuperAdmin();
    expect(ok).toBe(true);
    expect(updateUsuario).toHaveBeenCalledWith({
      where: { id: "u-santy" },
      data: {
        rol: "ADMIN_PASTOR",
        esSuperAdmin: true,
        esAncianoOPastor: true,
        activo: true,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: "ACTIVO_EN_IGLESIA"
      }
    });
  });
});
