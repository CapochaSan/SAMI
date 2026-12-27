import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthResponseDto } from "@/types/campamentos";

vi.mock("@/services/api-client", () => ({
  apiRequest: vi.fn()
}));

import { apiRequest } from "@/services/api-client";
import {
  authService,
  clearInFlightSsoExchanges
} from "@/services/auth.service";

const mockedApiRequest = vi.mocked(apiRequest);

function buildAuthResponse(email = "santy@rdv.org"): AuthResponseDto {
  return {
    accessToken: `access-${email}`,
    refreshToken: `refresh-${email}`,
    expiresIn: 604800,
    usuario: {
      id: `user-${email}`,
      email,
      rol: "ADMIN_PASTOR",
      activo: true,
      esAncianoOPastor: true,
      esSuperAdmin: true,
      personaId: null,
      iglesiaId: "iglesia-1",
      proveedorAuth: "LOCAL",
      estadoVinculacion: "ACTIVO_EN_IGLESIA",
      avatarUrl: null,
      accesoTotalCampamentos: true,
      campamentosAsignados: []
    }
  } as AuthResponseDto;
}

describe("authService.exchangeSsoTicket (deduplicación en vuelo)", () => {
  beforeEach(() => {
    clearInFlightSsoExchanges();
    mockedApiRequest.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ejecuta un único POST HTTP al invocar en paralelo con el mismo ticket (incluyendo espacios)", async () => {
    const session = buildAuthResponse();
    let resolveRequest!: (value: AuthResponseDto) => void;
    mockedApiRequest.mockImplementationOnce(
      () =>
        new Promise<AuthResponseDto>((resolve) => {
          resolveRequest = resolve;
        })
    );

    const p1 = authService.exchangeSsoTicket("ticket-123");
    const p2 = authService.exchangeSsoTicket("  ticket-123  ");

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);
    expect(mockedApiRequest).toHaveBeenCalledWith("/auth/sso-exchange", {
      method: "POST",
      body: { ticket: "ticket-123" },
      requireAuth: false
    });

    resolveRequest(session);
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(session);
    expect(r2).toBe(session);
  });

  it("dispara llamadas independientes para tickets distintos en paralelo", async () => {
    const sessionA = buildAuthResponse("a@rdv.org");
    const sessionB = buildAuthResponse("b@rdv.org");

    mockedApiRequest
      .mockResolvedValueOnce(sessionA)
      .mockResolvedValueOnce(sessionB);

    const [rA, rB] = await Promise.all([
      authService.exchangeSsoTicket("ticket-a"),
      authService.exchangeSsoTicket("ticket-b")
    ]);

    expect(mockedApiRequest).toHaveBeenCalledTimes(2);
    expect(rA).toBe(sessionA);
    expect(rB).toBe(sessionB);
  });

  it("limpia la entrada del Map tras resolver exitosamente", async () => {
    const first = buildAuthResponse("first@rdv.org");
    const second = buildAuthResponse("second@rdv.org");

    mockedApiRequest.mockResolvedValueOnce(first).mockResolvedValueOnce(second);

    const r1 = await authService.exchangeSsoTicket("ticket-seq");
    const r2 = await authService.exchangeSsoTicket("ticket-seq");

    expect(mockedApiRequest).toHaveBeenCalledTimes(2);
    expect(r1).toBe(first);
    expect(r2).toBe(second);
  });

  it("comparte la promesa rechazada ante error 401 y limpia la entrada tras el TTL de 2000ms", async () => {
    vi.useFakeTimers();
    const error401 = new Error("El enlace de acceso expiró o ya fue utilizado.");
    let rejectRequest!: (reason: unknown) => void;

    mockedApiRequest
      .mockImplementationOnce(
        () =>
          new Promise<AuthResponseDto>((_resolve, reject) => {
            rejectRequest = reject;
          })
      )
      .mockResolvedValueOnce(buildAuthResponse("retry@rdv.org"));

    const p1 = authService.exchangeSsoTicket("ticket-fail");
    const p2 = authService.exchangeSsoTicket("ticket-fail");

    expect(mockedApiRequest).toHaveBeenCalledTimes(1);

    rejectRequest(error401);
    const [r1, r2] = await Promise.allSettled([p1, p2]);
    expect(r1.status).toBe("rejected");
    expect(r2.status).toBe("rejected");
    if (r1.status === "rejected" && r2.status === "rejected") {
      expect(r1.reason).toBe(error401);
      expect(r2.reason).toBe(error401);
    }

    // Antes de cumplir el TTL de 2000ms sigue devolviendo la promesa en caché
    const duringTtl = authService.exchangeSsoTicket("ticket-fail");
    await expect(duringTtl).rejects.toBe(error401);
    expect(mockedApiRequest).toHaveBeenCalledTimes(1);

    // Al avanzar 2000ms se limpia del Map y un nuevo intento dispara otro request
    vi.advanceTimersByTime(2_000);
    const retried = await authService.exchangeSsoTicket("ticket-fail");
    expect(mockedApiRequest).toHaveBeenCalledTimes(2);
    expect(retried.usuario.email).toBe("retry@rdv.org");
  });
});
