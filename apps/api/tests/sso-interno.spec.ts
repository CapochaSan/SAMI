import { UnauthorizedException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { RolSistema } from "@sami/contracts";
import { AuthController } from "../src/infrastructure/auth/auth.controller";
import { SsoTicketService } from "../src/infrastructure/auth/sso-ticket.service";

function makeController(opts?: {
  usuario?: {
    id: string;
    email: { valor: string };
    rol: RolSistema;
    activo: boolean;
    esAncianoOPastor: boolean;
    esSuperAdmin: boolean;
    personaId: string | null;
    iglesiaId: string | null;
    proveedorAuth: "LOCAL" | "GOOGLE";
    estadoVinculacion: "ACTIVO_EN_IGLESIA" | "SOLO_CAMPAMENTO" | "SIN_IGLESIA";
    avatarUrl: string | null;
  } | null;
  ttlMs?: number;
}) {
  const ssoTicketService = new SsoTicketService(opts?.ttlMs ?? 60_000);
  const usuarioRepo = {
    buscarPorId: vi.fn(async () =>
      opts && "usuario" in opts
        ? opts.usuario
        : {
            id: "u-1",
            email: { valor: "santy@rdv.org" },
            rol: RolSistema.ADMIN_PASTOR,
            activo: true,
            esAncianoOPastor: true,
            esSuperAdmin: true,
            personaId: null,
            iglesiaId: "iglesia-1",
            proveedorAuth: "LOCAL" as const,
            estadoVinculacion: "ACTIVO_EN_IGLESIA" as const,
            avatarUrl: null
          }
    )
  };
  const tokenService = {
    generarTokens: vi.fn(async () => ({
      accessToken: "jwt-access-sso",
      refreshToken: "jwt-refresh-sso",
      expiresIn: 604800
    }))
  };
  const prisma = {
    equipoCampamento: {
      findMany: vi.fn(async () => [
        {
          campamentoId: "camp-2",
          rolCampamento: "ADMIN_CAMPAMENTO",
          campamento: {
            nombre: "Campa Ados 2026",
            fechaInicio: new Date("2026-01-10T00:00:00.000Z"),
            estado: "ACTIVO"
          }
        }
      ])
    }
  };

  const controller = new AuthController(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    usuarioRepo as never,
    undefined,
    undefined,
    prisma as never,
    ssoTicketService,
    tokenService as never
  );

  return { controller, ssoTicketService, tokenService };
}

describe("SSO interno (auth/sso-ticket & auth/sso-exchange)", () => {
  it("emite ticket de 60s y lo canjea por AuthResponseDto con campamentosAsignados", async () => {
    const { controller } = makeController();
    const { ticket, expiresInSeconds } = controller.emitirSsoTicket({
      userId: "u-1",
      email: "santy@rdv.org",
      rol: RolSistema.ADMIN_PASTOR
    } as never);

    expect(ticket).toHaveLength(64);
    expect(expiresInSeconds).toBe(60);

    const res = await controller.canjearSsoTicket({ ticket });
    expect(res.accessToken).toBe("jwt-access-sso");
    expect(res.refreshToken).toBe("jwt-refresh-sso");
    expect(res.usuario.email).toBe("santy@rdv.org");
    expect(res.usuario.accesoTotalCampamentos).toBe(true);
    expect(res.usuario.campamentosAsignados).toHaveLength(1);
    expect(res.usuario.campamentosAsignados?.[0]?.campamentoId).toBe("camp-2");
  });

  it("consume el ticket una sola vez y rechaza reutilización con 401", async () => {
    const { controller } = makeController();
    const { ticket } = controller.emitirSsoTicket({ userId: "u-1" } as never);

    await controller.canjearSsoTicket({ ticket });
    await expect(controller.canjearSsoTicket({ ticket })).rejects.toThrow(
      UnauthorizedException
    );
  });

  it("rechaza tickets expirados tras 60s", () => {
    const service = new SsoTicketService(60_000);
    const { ticket } = service.emitir("u-1", 1_000_000);
    expect(() => service.consumir(ticket, 1_060_000)).toThrow(
      UnauthorizedException
    );
  });

  it("rechaza el canje si el usuario está inactivo o no existe", async () => {
    const { controller } = makeController({
      usuario: {
        id: "u-inactivo",
        email: { valor: "baja@rdv.org" },
        rol: RolSistema.MIEMBRO,
        activo: false,
        esAncianoOPastor: false,
        esSuperAdmin: false,
        personaId: null,
        iglesiaId: "iglesia-1",
        proveedorAuth: "LOCAL",
        estadoVinculacion: "SOLO_CAMPAMENTO",
        avatarUrl: null
      }
    });
    const { ticket } = controller.emitirSsoTicket({
      userId: "u-inactivo"
    } as never);
    await expect(controller.canjearSsoTicket({ ticket })).rejects.toThrow(
      UnauthorizedException
    );
  });
});
