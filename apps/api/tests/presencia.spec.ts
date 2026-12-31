import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import { HeartbeatSchema, RolSistema } from "@sami/contracts";
import {
  DB_PERSIST_THROTTLE_MS,
  ONLINE_THRESHOLD_MS,
  PresenciaRegistryService
} from "../src/infrastructure/auth/presencia-registry.service";
import {
  SOLO_SUPER_ADMIN_KEY,
  SuperAdminGuard
} from "../src/infrastructure/auth/super-admin.guard";
import { AdminController } from "../src/presentation/admin.controller";

function makeCtx(
  req: Record<string, unknown>,
  handler: unknown,
  cls: unknown
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler,
    getClass: () => cls
  } as unknown as ExecutionContext;
}

describe("Fase 14 — Presencia en tiempo real (Super-Admin) y blindaje RN-06", () => {
  it("HeartbeatSchema acepta SAMI/SAAC y rechaza campos extra como pathname o url (RN-06)", () => {
    expect(HeartbeatSchema.parse({})).toEqual({ app: "SAMI" });
    expect(HeartbeatSchema.parse({ app: "SAAC" })).toEqual({ app: "SAAC" });
    expect(
      HeartbeatSchema.safeParse({ app: "SAMI", pathname: "/consejeria/123" })
        .success
    ).toBe(false);
    expect(
      HeartbeatSchema.safeParse({ app: "SAMI", url: "https://sami/consejeria" })
        .success
    ).toBe(false);
  });

  it("PresenciaRegistryService marca en línea <= 90s, saca fuera de umbral y hace throttle de BD cada 180s", async () => {
    const updateSpy = vi.fn(async () => ({}));
    const findManySpy = vi.fn(async () => [
      {
        id: "u1",
        email: "pastor@rdv.org",
        rol: RolSistema.ADMIN_PASTOR,
        persona: { nombre: "Santiago", apellido: "Vagnich" }
      }
    ]);
    const service = new PresenciaRegistryService({
      usuarioRecord: {
        update: updateSpy,
        findMany: findManySpy
      }
    } as never);

    const t0 = 1_700_000_000_000;

    // 1er heartbeat: escribe en BD y queda en línea
    const r1 = await service.registrarHeartbeat({
      usuarioId: "u1",
      iglesiaId: "ig-1",
      app: "SAMI",
      nowMs: t0
    });
    expect(r1.persistioEnBd).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // 2do heartbeat a los 45s: actualiza memoria pero NO escribe en BD (throttle 180s)
    const r2 = await service.registrarHeartbeat({
      usuarioId: "u1",
      iglesiaId: "ig-1",
      app: "SAAC",
      nowMs: t0 + 45_000
    });
    expect(r2.persistioEnBd).toBe(false);
    expect(updateSpy).toHaveBeenCalledTimes(1);

    // Dentro de los 90s: en línea en SAAC, sin ninguna ruta/URL
    const activos = await service.listarActivosPorIglesia("ig-1", t0 + 45_000 + 30_000);
    expect(activos.cantidadEnLinea).toBe(1);
    expect(activos.umbralSegundos).toBe(90);
    expect(activos.usuariosEnLinea[0]).toMatchObject({
      usuarioId: "u1",
      nombreCompleto: "Santiago Vagnich",
      email: "pastor@rdv.org",
      app: "SAAC"
    });
    expect("pathname" in activos.usuariosEnLinea[0]!).toBe(false);
    expect("url" in activos.usuariosEnLinea[0]!).toBe(false);

    // Fuera del umbral (> 90s): ya NO está en línea
    const fuera = await service.listarActivosPorIglesia(
      "ig-1",
      t0 + 45_000 + ONLINE_THRESHOLD_MS + 1_000
    );
    expect(fuera.cantidadEnLinea).toBe(0);
    expect(
      service.obtenerEstadoUsuario("u1", null, t0 + 45_000 + ONLINE_THRESHOLD_MS + 1_000)
        .enLinea
    ).toBe(false);

    // Pasados 180s desde t0: vuelve a persistir en BD
    const r3 = await service.registrarHeartbeat({
      usuarioId: "u1",
      iglesiaId: "ig-1",
      app: "SAMI",
      nowMs: t0 + DB_PERSIST_THROTTLE_MS
    });
    expect(r3.persistioEnBd).toBe(true);
    expect(updateSpy).toHaveBeenCalledTimes(2);
  });

  it("GET /api/v1/admin/presencia/activos exige SuperAdminGuard (403 no Super-Admin, 200 Super-Admin)", async () => {
    const reflector = new Reflector();
    const guard = new SuperAdminGuard(reflector);
    const handler = AdminController.prototype.obtenerPresenciaActivos;

    expect(reflector.get<boolean>(SOLO_SUPER_ADMIN_KEY, handler)).toBe(true);

    // Usuario común / ADMIN_PASTOR sin esSuperAdmin => 403
    await expect(
      guard.canActivate(
        makeCtx(
          {
            user: {
              userId: "u-normal",
              rol: RolSistema.ADMIN_PASTOR,
              esSuperAdmin: false
            }
          },
          handler,
          AdminController
        )
      )
    ).rejects.toThrow(ForbiddenException);

    // Super-Admin => permitido
    await expect(
      guard.canActivate(
        makeCtx(
          {
            user: {
              userId: "u-super",
              rol: RolSistema.ADMIN_PASTOR,
              esSuperAdmin: true
            }
          },
          handler,
          AdminController
        )
      )
    ).resolves.toBe(true);

    const presencia = new PresenciaRegistryService();
    const controller = new AdminController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      presencia
    );
    const res = await controller.obtenerPresenciaActivos({
      userId: "u-super",
      email: "super@rdv.org",
      rol: RolSistema.ADMIN_PASTOR,
      iglesiaId: "ig-1",
      esSuperAdmin: true
    } as never);
    expect(res).toMatchObject({
      cantidadEnLinea: 0,
      umbralSegundos: 90,
      usuariosEnLinea: []
    });
  });
});
