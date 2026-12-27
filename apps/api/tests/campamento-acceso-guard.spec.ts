import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolEquipoCampamentoDto, RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import { CampamentoAccesoGuard } from "../src/infrastructure/auth/campamento-acceso.guard";

function createCtx(params: {
  user?: Record<string, unknown>;
  campamentoId?: string;
}): {
  ctx: ExecutionContext;
  req: Record<string, unknown>;
} {
  const req: Record<string, unknown> = {
    user: params.user,
    params: params.campamentoId ? { campamentoId: params.campamentoId } : {}
  };
  return {
    req,
    ctx: {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => req
      })
    } as unknown as ExecutionContext
  };
}

function makePrisma(options: {
  campamento?: { id: string; iglesiaId: string } | null;
  miembro?: { activo: boolean; rolCampamento: RolEquipoCampamentoDto } | null;
}) {
  return {
    campamento: {
      findUnique: vi.fn().mockResolvedValue(options.campamento ?? null)
    },
    equipoCampamento: {
      findUnique: vi.fn().mockResolvedValue(options.miembro ?? null)
    }
  };
}

describe("CampamentoAccesoGuard (anti-IDOR y roles de campamento)", () => {
  it("permite acceso a ADMIN_PASTOR de la iglesia dueña del campamento", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(["TESORERO"])
    } as unknown as Reflector;
    const prisma = makePrisma({
      campamento: { id: "camp-1", iglesiaId: "ig-1" }
    });
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);
    const { ctx, req } = createCtx({
      campamentoId: "camp-1",
      user: {
        userId: "u-admin",
        email: "pastor@rdv.org",
        rol: RolSistema.ADMIN_PASTOR,
        iglesiaId: "ig-1",
        estadoVinculacion: "ACTIVO_EN_IGLESIA",
        esSuperAdmin: false
      }
    });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req["campamentoAcceso"]).toMatchObject({
      campamentoId: "camp-1",
      esAdminIglesia: true,
      rolCampamento: "ADMIN_CAMPAMENTO"
    });
  });

  it("permite acceso a usuario SOLO_CAMPAMENTO con rol requerido en el campamento", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(["TESORERO", "ADMIN_CAMPAMENTO"])
    } as unknown as Reflector;
    const prisma = makePrisma({
      campamento: { id: "camp-1", iglesiaId: "ig-1" },
      miembro: { activo: true, rolCampamento: "TESORERO" }
    });
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);
    const { ctx, req } = createCtx({
      campamentoId: "camp-1",
      user: {
        userId: "u-teso",
        email: "tesorero@externo.com",
        rol: RolSistema.SERVIDOR,
        iglesiaId: null,
        estadoVinculacion: "SOLO_CAMPAMENTO",
        esSuperAdmin: false
      }
    });

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req["campamentoAcceso"]).toMatchObject({
      campamentoId: "camp-1",
      esAdminIglesia: false,
      rolCampamento: "TESORERO"
    });
  });

  it("bloquea con 403 intento IDOR sobre otro campamento donde el usuario no tiene equipo", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(["COCINA"])
    } as unknown as Reflector;
    const prisma = makePrisma({
      campamento: { id: "camp-ajeno", iglesiaId: "ig-1" },
      miembro: null
    });
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);
    const { ctx } = createCtx({
      campamentoId: "camp-ajeno",
      user: {
        userId: "u-cocina",
        email: "cocina@externo.com",
        rol: RolSistema.SERVIDOR,
        iglesiaId: null,
        estadoVinculacion: "SOLO_CAMPAMENTO",
        esSuperAdmin: false
      }
    });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });

  it("bloquea con 403 cuando el rol del campamento es insuficiente (ej. COCINA en ruta TESORERO)", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(["TESORERO"])
    } as unknown as Reflector;
    const prisma = makePrisma({
      campamento: { id: "camp-1", iglesiaId: "ig-1" },
      miembro: { activo: true, rolCampamento: "COCINA" }
    });
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);
    const { ctx } = createCtx({
      campamentoId: "camp-1",
      user: {
        userId: "u-cocina",
        email: "cocina@externo.com",
        rol: RolSistema.SERVIDOR,
        iglesiaId: null,
        estadoVinculacion: "SOLO_CAMPAMENTO",
        esSuperAdmin: false
      }
    });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });

  it("bloquea con 403 cuando el ADMIN_PASTOR pertenece a otra iglesia distinta", async () => {
    const reflector = {
      getAllAndOverride: vi.fn().mockReturnValue(["ADMIN_CAMPAMENTO"])
    } as unknown as Reflector;
    const prisma = makePrisma({
      campamento: { id: "camp-1", iglesiaId: "ig-1" },
      miembro: null
    });
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);
    const { ctx } = createCtx({
      campamentoId: "camp-1",
      user: {
        userId: "u-otro-admin",
        email: "pastor@otra-iglesia.org",
        rol: RolSistema.ADMIN_PASTOR,
        iglesiaId: "ig-2",
        estadoVinculacion: "ACTIVO_EN_IGLESIA",
        esSuperAdmin: false
      }
    });

    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(
      ForbiddenException
    );
  });
});
