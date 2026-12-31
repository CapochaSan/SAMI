import { apiRequest } from "@/services/api-client";
import type { AuthResponseDto, UsuarioPerfilDto } from "@/types/campamentos";

const inFlightSsoExchanges = new Map<string, Promise<AuthResponseDto>>();
const SSO_ERROR_TTL_MS = 2_000;

export function clearInFlightSsoExchanges(): void {
  inFlightSsoExchanges.clear();
}

export const authService = {
  login(email: string, password: string): Promise<AuthResponseDto> {
    return apiRequest<AuthResponseDto>("/auth/login", {
      method: "POST",
      body: { email: email.trim().toLowerCase(), password },
      requireAuth: false
    });
  },

  loginGoogle(idToken: string): Promise<AuthResponseDto> {
    return apiRequest<AuthResponseDto>("/auth/google", {
      method: "POST",
      body: { idToken },
      requireAuth: false
    });
  },

  solicitarCodigo(email: string): Promise<{
    email: string;
    expiraEnMinutos: number;
    mensaje: string;
  }> {
    return apiRequest("/auth/codigo/solicitar", {
      method: "POST",
      body: { email: email.trim().toLowerCase() },
      requireAuth: false
    });
  },

  verificarCodigo(payload: {
    email: string;
    codigo: string;
    password: string;
  }): Promise<AuthResponseDto> {
    return apiRequest<AuthResponseDto>("/auth/codigo/verificar", {
      method: "POST",
      body: {
        email: payload.email.trim().toLowerCase(),
        codigo: payload.codigo.trim(),
        password: payload.password
      },
      requireAuth: false
    });
  },

  exchangeSsoTicket(ticket: string): Promise<AuthResponseDto> {
    const normalizedTicket = ticket.trim();
    if (!normalizedTicket) {
      return apiRequest<AuthResponseDto>("/auth/sso-exchange", {
        method: "POST",
        body: { ticket: normalizedTicket },
        requireAuth: false
      });
    }

    const existing = inFlightSsoExchanges.get(normalizedTicket);
    if (existing) {
      return existing;
    }

    const requestPromise = apiRequest<AuthResponseDto>("/auth/sso-exchange", {
      method: "POST",
      body: { ticket: normalizedTicket },
      requireAuth: false
    });

    inFlightSsoExchanges.set(normalizedTicket, requestPromise);

    // Limpieza sin generar UnhandledPromiseRejection
    requestPromise.then(
      () => {
        if (inFlightSsoExchanges.get(normalizedTicket) === requestPromise) {
          inFlightSsoExchanges.delete(normalizedTicket);
        }
      },
      () => {
        const timer = setTimeout(() => {
          if (inFlightSsoExchanges.get(normalizedTicket) === requestPromise) {
            inFlightSsoExchanges.delete(normalizedTicket);
          }
        }, SSO_ERROR_TTL_MS);
        (timer as { unref?: () => void }).unref?.();
      }
    );

    return requestPromise;
  },

  me(): Promise<UsuarioPerfilDto> {
    return apiRequest<UsuarioPerfilDto>("/auth/me", {
      method: "GET",
      silentForbidden: true
    });
  },

  sendHeartbeat(): Promise<void> {
    return apiRequest<void>("/auth/heartbeat", {
      method: "POST",
      body: { app: "SAAC" },
      silentForbidden: true
    });
  }
};
