import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { EstadoPersonaDb, SexoDb } from "@prisma/client";
import { RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import { IntegracionSaacGuard } from "../src/integracion-saac/integracion-saac.guard";
import {
  IntegracionSaacService,
  normalizarDni,
  normalizarSexoSaac,
  normalizarTelefono,
  separarNombreCompleto
} from "../src/integracion-saac/integracion-saac.service";

describe("IntegracionSaac helpers", () => {
  it("normaliza DNI quitando puntos y espacios", () => {
    expect(normalizarDni("51.018.253")).toBe("51018253");
    expect(normalizarDni("  51 451 244 ")).toBe("51451244");
    expect(normalizarDni("")).toBeNull();
    expect(normalizarDni(null)).toBeNull();
  });

  it("normaliza sexo a M/F", () => {
    expect(normalizarSexoSaac(SexoDb.MASCULINO)).toBe("M");
    expect(normalizarSexoSaac(SexoDb.FEMENINO)).toBe("F");
    expect(normalizarSexoSaac("f")).toBe("F");
    expect(normalizarSexoSaac(null)).toBeNull();
  });

  it("normaliza telefono y separa nombreCompleto", () => {
    expect(normalizarTelefono("3572123456")).toBe("+5493572123456");
    expect(normalizarTelefono("+5493572110001")).toBe("+5493572110001");
    expect(separarNombreCompleto("Aguirre Fatala, Bianca Martina")).toEqual({
      apellido: "Aguirre Fatala",
      nombre: "Bianca Martina"
    });
    expect(separarNombreCompleto("Juan Perez")).toEqual({
      nombre: "Juan",
      apellido: "Perez"
    });
  });
});

describe("IntegracionSaacGuard", () => {
  function crearContexto(headers: Record<string, string>) {
    const req: { headers: Record<string, string>; user?: unknown } = { headers };
    return {
      req,
      context: {
        switchToHttp: () => ({
          getRequest: () => req
        })
      } as unknown as Parameters<IntegracionSaacGuard["canActivate"]>[0]
    };
  }

  it("acepta X-Ecosistema-Key valido y rechaza uno invalido", async () => {
    process.env["ECOSISTEMA_API_KEY"] = "secret-test-key";
    const guard = new IntegracionSaacGuard(new JwtService());

    const ok = crearContexto({ "x-ecosistema-key": "secret-test-key" });
    await expect(guard.canActivate(ok.context)).resolves.toBe(true);

    const bad = crearContexto({ "x-ecosistema-key": "wrong" });
    await expect(guard.canActivate(bad.context)).rejects.toThrow(
      UnauthorizedException
    );
  });

  it("permite ADMIN_PASTOR o esSuperAdmin por Bearer y rechaza SERVIDOR", async () => {
    const jwt = new JwtService();
    const secret = "test-jwt-secret";
    process.env["JWT_SECRET"] = secret;
    const guard = new IntegracionSaacGuard(jwt);

    const tokenPastor = await jwt.signAsync(
      { sub: "u1", email: "p@sami.org", rol: RolSistema.ADMIN_PASTOR },
      { secret }
    );
    const pastorCtx = crearContexto({ authorization: `Bearer ${tokenPastor}` });
    await expect(guard.canActivate(pastorCtx.context)).resolves.toBe(true);

    const tokenSuper = await jwt.signAsync(
      {
        sub: "u2",
        email: "s@sami.org",
        rol: RolSistema.MIEMBRO,
        esSuperAdmin: true
      },
      { secret }
    );
    const superCtx = crearContexto({ authorization: `Bearer ${tokenSuper}` });
    await expect(guard.canActivate(superCtx.context)).resolves.toBe(true);

    const tokenServidor = await jwt.signAsync(
      { sub: "u3", email: "srv@sami.org", rol: RolSistema.SERVIDOR },
      { secret }
    );
    const srvCtx = crearContexto({ authorization: `Bearer ${tokenServidor}` });
    await expect(guard.canActivate(srvCtx.context)).rejects.toThrow(
      ForbiddenException
    );
  });
});

describe("IntegracionSaacService", () => {
  it("exporta todas las personas incluyendo dni null y sin exponer RN-06", async () => {
    const prismaMock = {
      iglesiaRecord: {
        findFirst: vi.fn().mockResolvedValue({ id: "iglesia-1" })
      },
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
      {
        id: "p1",
        dni: "51.018.253",
        nombre: "Máximo Enrique",
        apellido: "Acosta",
        fechaNacimiento: new Date("2011-05-14T00:00:00.000Z"),
        sexo: SexoDb.MASCULINO,
        telefonoNormalizado: "+5493572110001",
        email: null,
        domicilio: "Av. San Martín 456",
        tutorNombre: "Estefanía Mor",
        telefonoEmergencia: "+5493572555000",
        estado: EstadoPersonaDb.EN_DISCIPULADO,
        integrantesFamilia: []
      },
          {
            id: "p2",
            dni: null,
            nombre: "Sin",
            apellido: "Dni",
            fechaNacimiento: null,
            sexo: SexoDb.FEMENINO,
            telefonoNormalizado: null,
            email: null,
            estado: EstadoPersonaDb.VISITANTE_NUEVO,
            integrantesFamilia: []
          }
        ])
      }
    };

    const service = new IntegracionSaacService(prismaMock as never);
    const res = await service.exportarPersonas({});

    expect(res.iglesiaId).toBe("iglesia-1");
    expect(res.total).toBe(2);
    expect(res.omitidosSinDni).toBe(0);
    expect(res.items[0]).toMatchObject({
      samiPersonaId: "p1",
      dni: "51018253",
      tieneDni: true,
      nombre: "Máximo Enrique",
      apellido: "Acosta",
      nombreCompleto: "Acosta Máximo Enrique",
      fechaNacimiento: "2011-05-14",
      sexo: "M",
      telefono: "+5493572110001",
      email: null,
      domicilio: "Av. San Martín 456",
      tutorNombre: "Estefanía Mor",
      telefonoEmergencia: "+5493572555000",
      tutorTelefono: "+5493572555000",
      estadoEclesiastico: "DISCIPULADO",
      ministerios: [],
      celula: null
    });
    expect(res.items[1]?.dni).toBeNull();
    expect(res.items[1]?.tieneDni).toBe(false);
    expect(res.filtrosDisponibles.estados).toContain("DISCIPULADO");
  });

  it("importarVisitantes realiza matching en cascada y completa DNI al vincular", async () => {
    const createMock = vi.fn().mockResolvedValue({ id: "uuid-nuevo" });
    const updateMock = vi.fn().mockResolvedValue({ id: "uuid-sin-dni" });
    const prismaMock = {
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "uuid-existente",
            dni: "51018253",
            nombre: "Máximo",
            apellido: "Acosta",
            fechaNacimiento: null,
            sexo: null,
            telefonoNormalizado: null,
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          },
          {
            id: "uuid-sin-dni",
            dni: null,
            nombre: "Lucia",
            apellido: "Gomez",
            fechaNacimiento: null,
            sexo: null,
            telefonoNormalizado: null,
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          }
        ]),
        update: updateMock,
        create: createMock
      }
    };

    const service = new IntegracionSaacService(prismaMock as never);
    const res = await service.importarVisitantes({
      eventId: "camp-1",
      eventName: "Campa ADOS 2026",
      personas: [
        { dni: "51.018.253", nombreCompleto: "Acosta Máximo" },
        {
          samiPersonaId: "uuid-sin-dni",
          accion: "VINCULAR",
          dni: "44.111.222",
          nombreCompleto: "Gómez, Lucía",
          fechaNacimiento: "2005-02-10",
          sexo: "F"
        },
        {
          dni: "51.451.244",
          nombreCompleto: "Aguirre Fatala, Bianca Martina",
          fechaNacimiento: "2011-08-20",
          sexo: "F",
          telefono: "3572123456"
        }
      ]
    });

    expect(res.yaExistianPorDni).toBe(1);
    expect(res.vinculados).toBe(1);
    expect(res.creadosComoVisitante).toBe(1);
    expect(res.omitidos).toBe(0);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it("registrarParticipaciones es idempotente y completa telefono/fechaNacimiento solo si estaban vacíos", async () => {
    const updateMock = vi.fn().mockResolvedValue({});
    const createSegMock = vi.fn().mockResolvedValue({});

    const prismaMock = {
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "p-nuevo",
            telefonoNormalizado: null,
            fechaNacimiento: null
          },
          {
            id: "p-existente",
            telefonoNormalizado: "+5493572999999",
            fechaNacimiento: new Date("2000-05-05")
          }
        ]),
        update: updateMock
      },
      seguimientoOperativo: {
        findMany: vi.fn().mockResolvedValue([{ personaId: "p-existente" }]),
        create: createSegMock
      }
    };

    const service = new IntegracionSaacService(prismaMock as never);
    const res = await service.registrarParticipaciones({
      eventoNombre: "Campa ADOS RDV 2026",
      fechaInicio: "2026-01-10",
      fechaFin: "2026-01-14",
      participantes: [
        {
          samiPersonaId: "p-nuevo",
          rolEnEvento: "ACAMPANTE",
          telefono: "3572111222",
          fechaNacimiento: "2008-03-15"
        },
        {
          samiPersonaId: "p-existente",
          rolEnEvento: "PROFE",
          telefono: "3572000000",
          fechaNacimiento: "1990-01-01"
        },
        {
          samiPersonaId: "p-faltante",
          rolEnEvento: "ACAMPANTE"
        }
      ]
    });

    expect(res.registrados).toBe(1);
    expect(res.yaRegistrados).toBe(1);
    expect(res.noEncontrados).toBe(1);
    expect(res.datosCompletados).toBe(1);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: "p-nuevo" },
      data: {
        telefonoNormalizado: "+5493572111222",
        fechaNacimiento: new Date("2008-03-15T00:00:00.000Z")
      }
    });
    expect(createSegMock).toHaveBeenCalledTimes(1);
  });

  it("generarSsoTicket y validarSsoTicket emiten un ticket de un solo uso", async () => {
    const prismaMock = {
      personaRecord: {
        findUnique: vi.fn().mockResolvedValue({
          nombre: "Santiago",
          apellido: "Perez"
        })
      }
    };
    const service = new IntegracionSaacService(prismaMock as never);
    const { ticket, expiresInSeconds } = await service.generarSsoTicket({
      id: "usr-1",
      email: "santi@rdv.org",
      rol: "ADMIN_PASTOR" as never,
      esAncianoOPastor: true,
      esSuperAdmin: false,
      personaId: "p-1",
      iglesiaId: "iglesia-1"
    });

    expect(ticket).toBeTruthy();
    expect(expiresInSeconds).toBe(60);

    const validated = service.validarSsoTicket(ticket);
    expect(validated.valid).toBe(true);
    expect(validated.email).toBe("santi@rdv.org");
    expect(validated.nombre).toBe("Santiago Perez");
    expect(validated.samiPersonaId).toBe("p-1");

    expect(() => service.validarSsoTicket(ticket)).toThrow();
  });

  it("importarVisitantes respeta política no destructiva para domicilio/tutor/emergencia", async () => {
    const updateMock = vi.fn().mockResolvedValue({ id: "p-parcial" });
    const createMock = vi.fn().mockResolvedValue({ id: "p-nueva" });
    const prismaMock = {
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "p-parcial",
            dni: "30111222",
            nombre: "Ana",
            apellido: "López",
            fechaNacimiento: null,
            sexo: SexoDb.FEMENINO,
            telefonoNormalizado: "+5493572000111",
            domicilio: "Domicilio Existente 123",
            tutorNombre: null,
            telefonoEmergencia: null,
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          }
        ]),
        update: updateMock,
        create: createMock
      }
    };
    const service = new IntegracionSaacService(prismaMock as never);
    const res = await service.importarVisitantes({
      eventId: "camp-2",
      eventName: "Campa 2026",
      personas: [
        {
          dni: "30111222",
          nombreCompleto: "López Ana",
          domicilio: "Nuevo Domicilio Que No Debe Pisar",
          tutorNombre: "Marta López",
          telefonoEmergencia: "3572444555"
        },
        {
          dni: "52999888",
          nombre: "Tomás",
          apellido: "de la Horra",
          nombreCompleto: "de la Horra Tomás",
          domicilio: "Mitre 88",
          tutorNombre: "Pedro de la Horra",
          telefonoEmergencia: "3572666777"
        }
      ]
    });

    expect(res.vinculados).toBe(1);
    expect(res.creadosComoVisitante).toBe(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: "p-parcial" },
      data: {
        tutorNombre: "Marta López",
        telefonoEmergencia: "3572444555"
      }
    });
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nombre: "Tomás",
          apellido: "de la Horra",
          domicilio: "Mitre 88",
          tutorNombre: "Pedro de la Horra",
          telefonoEmergencia: "3572666777",
          estado: EstadoPersonaDb.VISITANTE_NUEVO
        })
      })
    );
  });

  it("verificarUsuarioPorEmail devuelve solo campos seguros sin passwordHash ni RN-06", async () => {
    const findFirstMock = vi
      .fn()
      .mockResolvedValueOnce({
        id: "u-1",
        email: "lider@rdv.org",
        activo: true,
        avatarUrl: "https://cdn.example/avatar.png",
        persona: { nombre: "Lucas", apellido: "Pérez" }
      })
      .mockResolvedValueOnce(null);

    const prismaMock = {
      usuarioRecord: {
        findFirst: findFirstMock
      }
    };
    const service = new IntegracionSaacService(prismaMock as never);

    const found = await service.verificarUsuarioPorEmail("Lider@RDV.org ");
    expect(found).toEqual({
      exists: true,
      usuario: {
        id: "u-1",
        email: "lider@rdv.org",
        nombre: "Lucas Pérez",
        avatarUrl: "https://cdn.example/avatar.png",
        activo: true
      }
    });
    expect("passwordHash" in (found.usuario ?? {})).toBe(false);
    const selectArg = findFirstMock.mock.calls[0]?.[0]?.select;
    expect(selectArg).not.toHaveProperty("passwordHash");

    const notFound = await service.verificarUsuarioPorEmail("nadie@rdv.org");
    expect(notFound).toEqual({ exists: false });
  });

  it("sincronizarAgendaEvento hace upsert idempotente por saacEventId y eliminarAgendaEvento limpia", async () => {
    const upsertMock = vi
      .fn()
      .mockResolvedValueOnce({
        id: "reu-saac-1",
        ministerioId: "min-ado",
        actualizadoEn: new Date("2026-12-26T15:00:00.000Z")
      })
      .mockResolvedValueOnce({
        id: "reu-saac-1",
        ministerioId: null,
        actualizadoEn: new Date("2026-12-26T15:05:00.000Z")
      });
    const deleteManyMock = vi.fn().mockResolvedValue({ count: 1 });

    const prismaMock = {
      iglesiaRecord: {
        findUnique: vi.fn().mockResolvedValue({ id: "iglesia-rio-de-vida-rio-ii" }),
        findFirst: vi.fn()
      },
      ministerioRecord: {
        findFirst: vi.fn().mockResolvedValue({ id: "min-ado" })
      },
      reunionAgendaRecord: {
        upsert: upsertMock,
        deleteMany: deleteManyMock
      }
    };

    const service = new IntegracionSaacService(prismaMock as never);

    // 1. Alta ministerial
    const res1 = await service.sincronizarAgendaEvento({
      saacEventId: "4",
      titulo: "Campa ADOS RDV 2026",
      fechaInicio: "2026-12-05",
      horaInicio: "09:00",
      fechaFin: "2026-12-08",
      horaFin: "18:00",
      ubicacion: "Predio Río II",
      esGeneralIglesia: false,
      ministerioId: "min-ado",
      descripcion: "Campamento anual"
    });
    expect(res1.samiAgendaEventId).toBe("reu-saac-1");
    expect(res1.ministerioId).toBe("min-ado");

    // 2. Actualización idempotente pasando a Iglesia General
    const res2 = await service.sincronizarAgendaEvento({
      saacEventId: "4",
      titulo: "Campa ADOS RDV 2026 (Actualizado)",
      fechaInicio: "2026-12-06",
      horaInicio: "08:30",
      fechaFin: "2026-12-09",
      horaFin: "19:00",
      ubicacion: "Predio Nuevo",
      esGeneralIglesia: true,
      ministerioId: null
    });
    expect(res2.samiAgendaEventId).toBe("reu-saac-1");
    expect(res2.ministerioId).toBeNull();
    expect(upsertMock).toHaveBeenCalledTimes(2);
    expect(upsertMock.mock.calls[0]?.[0]?.where).toEqual({ saacEventId: "4" });
    expect(upsertMock.mock.calls[1]?.[0]?.where).toEqual({ saacEventId: "4" });

    // 3. Eliminación idempotente
    const delRes = await service.eliminarAgendaEvento("4");
    expect(delRes).toEqual({ eliminado: true, saacEventId: "4" });
    expect(deleteManyMock).toHaveBeenCalledWith({
      where: { saacEventId: "4" }
    });
  });

  it("importarVisitantes respeta fieldsToSync y allowOverwrite y audita cambios", async () => {
    const updateMock = vi.fn().mockResolvedValue({ id: "p-ov-1" });
    const auditCreateMock = vi.fn().mockResolvedValue({ id: "aud-1" });
    const prismaMock = {
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "p-ov-1",
            dni: "40111222",
            nombre: "Juan",
            apellido: "Pérez",
            fechaNacimiento: null,
            sexo: null,
            telefonoNormalizado: "3511111111",
            domicilio: "Vieja 123",
            tutorNombre: null,
            telefonoEmergencia: null,
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          }
        ]),
        update: updateMock
      },
      auditoriaSistemaRecord: {
        create: auditCreateMock
      }
    };
    const service = new IntegracionSaacService(prismaMock as never);

    // 1. allowOverwrite=false: no debe pisar telefono ni domicilio
    await service.importarVisitantes({
      eventId: "camp-ov",
      eventName: "Campa 2026",
      fieldsToSync: ["telefono", "domicilio"],
      allowOverwrite: false,
      personas: [
        {
          dni: "40111222",
          nombreCompleto: "Pérez Juan",
          telefono: "3514595252.0",
          domicilio: "Nueva 456"
        }
      ]
    });
    expect(updateMock).not.toHaveBeenCalled();

    // 2. allowOverwrite=true + solo telefono: sobrescribe telefono saneado y audita
    const res = await service.importarVisitantes({
      eventId: "camp-ov",
      eventName: "Campa 2026",
      fieldsToSync: ["telefono"],
      allowOverwrite: true,
      personas: [
        {
          dni: "40111222",
          nombreCompleto: "Pérez Juan",
          telefono: "3514595252.0",
          domicilio: "Nueva 456"
        }
      ]
    });
    expect(res.vinculados).toBe(1);
    expect(updateMock).toHaveBeenCalledWith({
      where: { id: "p-ov-1" },
      data: { telefonoNormalizado: "+5493514595252" }
    });
    expect(auditCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accion: "PERSONA_ACTUALIZADA",
          entidad: "Persona",
          entidadId: "p-ov-1",
          reversible: true
        })
      })
    );
  });

  it("importarVisitantes ignora telefono vacío o equivalente canónico aun con allowOverwrite=true", async () => {
    const updateMock = vi.fn().mockResolvedValue({ id: "p-tapia" });
    const auditCreateMock = vi.fn().mockResolvedValue({ id: "aud-tapia" });
    const prismaMock = {
      personaRecord: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "p-tapia",
            dni: "30555666",
            nombre: "Ana Luisa",
            apellido: "Tapia",
            fechaNacimiento: null,
            sexo: SexoDb.FEMENINO,
            telefonoNormalizado: "+5493572541892",
            domicilio: null,
            tutorNombre: null,
            telefonoEmergencia: "+5493572683346",
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          }
        ]),
        update: updateMock
      },
      auditoriaSistemaRecord: {
        create: auditCreateMock
      }
    };
    const service = new IntegracionSaacService(prismaMock as never);

    // 1. teléfono nulo o vacío: jamás borra ni audita
    await service.importarVisitantes({
      eventId: "camp-tapia",
      eventName: "Campa 2026",
      fieldsToSync: ["telefono", "telefonoEmergencia"],
      allowOverwrite: true,
      personas: [
        {
          samiPersonaId: "p-tapia",
          nombreCompleto: "Tapia Ana Luisa",
          telefono: "",
          telefonoEmergencia: null
        }
      ]
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(auditCreateMock).not.toHaveBeenCalled();

    // 2. formato local equivalente ("3572541892" vs "+5493572541892"): sin conflicto ni escritura
    await service.importarVisitantes({
      eventId: "camp-tapia",
      eventName: "Campa 2026",
      fieldsToSync: ["telefono", "telefonoEmergencia"],
      allowOverwrite: true,
      personas: [
        {
          samiPersonaId: "p-tapia",
          nombreCompleto: "Tapia Ana Luisa",
          telefono: "3572541892",
          telefonoEmergencia: "3572683346"
        }
      ]
    });
    expect(updateMock).not.toHaveBeenCalled();
    expect(auditCreateMock).not.toHaveBeenCalled();
  });
});
