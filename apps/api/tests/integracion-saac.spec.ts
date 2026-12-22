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
  it("exporta personas normalizando DNI, contando omitidosSinDni y sin exponer RN-06", async () => {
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
    expect(res.total).toBe(1);
    expect(res.omitidosSinDni).toBe(1);
    expect(res.items[0]).toEqual({
      samiPersonaId: "p1",
      dni: "51018253",
      nombreCompleto: "Acosta Máximo Enrique",
      fechaNacimiento: "2011-05-14",
      sexo: "M",
      telefono: "+5493572110001",
      email: null,
      tutorNombre: null,
      tutorTelefono: null,
      estadoEclesiastico: "DISCIPULADO"
    });
  });

  it("importarVisitantes es idempotente por DNI y no pisa existentes", async () => {
    const createMock = vi.fn().mockResolvedValue({ id: "uuid-nuevo" });
    const prismaMock = {
      personaRecord: {
        findFirst: vi
          .fn()
          .mockResolvedValueOnce({
            id: "uuid-existente",
            estado: EstadoPersonaDb.MIEMBRO_BAUTIZADO
          })
          .mockResolvedValueOnce(null),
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
          dni: "51.451.244",
          nombreCompleto: "Aguirre Fatala, Bianca Martina",
          fechaNacimiento: "2011-08-20",
          sexo: "F",
          telefono: "3572123456"
        }
      ]
    });

    expect(res.yaExistianPorDni).toBe(1);
    expect(res.creadosComoVisitante).toBe(1);
    expect(res.omitidos).toBe(0);
    expect(res.detalle).toEqual([
      { dni: "51018253", accion: "EXISTENTE", samiPersonaId: "uuid-existente" },
      { dni: "51451244", accion: "CREADO", samiPersonaId: "uuid-nuevo" }
    ]);
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});
