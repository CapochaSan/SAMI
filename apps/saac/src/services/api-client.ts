import { trackRequestEnd, trackRequestStart } from "@/lib/networkActivity";
import { OFFLINE_SESSION_TOKEN, useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";

const API_BASE = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api/v1"
).replace(/\/$/, "");

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly data?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    data?: Record<string, unknown>,
    code?: string
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.code = code;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  requireAuth?: boolean;
  silentForbidden?: boolean;
}

function extractMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const obj = body as Record<string, unknown>;
    if (Array.isArray(obj.errores) && typeof obj.errores[0] === "string") {
      return obj.errores[0];
    }
    if (typeof obj.message === "string" && obj.message.trim()) {
      return obj.message;
    }
    if (Array.isArray(obj.message) && typeof obj.message[0] === "string") {
      return obj.message[0];
    }
    if (typeof obj.detail === "string" && obj.detail.trim()) {
      return obj.detail;
    }
  }
  if (status === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
  if (status === 403)
    return "Tu rol en este campamento no permite realizar esta acción.";
  return `Error inesperado (${status}).`;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, requireAuth = true, silentForbidden = false, ...rest } = options;
  const authState = useAuthStore.getState();
  const token = authState.accessToken;

  if (requireAuth && token === OFFLINE_SESSION_TOKEN) {
    throw new TypeError("Offline session active");
  }

  const headers = new Headers(rest.headers);
  if (body !== undefined && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (requireAuth && token && token !== OFFLINE_SESSION_TOKEN) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  trackRequestStart();
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      headers,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body)
    });

    if (response.status === 401 && requireAuth) {
      if (typeof navigator !== "undefined" && !navigator.onLine && authState.user) {
        authState.markSessionExpiredOffline();
        useSnackbarStore.getState().show({
          message:
            "Tu sesión venció mientras estabas sin conexión. Volvé a ingresar al recuperar señal.",
          tone: "warning"
        });
      } else {
        authState.logout();
      }
    }

    if (!response.ok) {
      let parsed: Record<string, unknown> | undefined;
      try {
        const json = await response.json();
        if (json && typeof json === "object") {
          parsed = json as Record<string, unknown>;
        }
      } catch {
        // non-JSON error
      }
      const message = extractMessage(parsed, response.status);
      const code =
        typeof parsed?.code === "string"
          ? parsed.code
          : typeof parsed?.codigo === "string"
            ? parsed.codigo
            : undefined;

      if (response.status === 403 && requireAuth && !silentForbidden) {
        useSnackbarStore.getState().show({
          message,
          tone: "warning"
        });
      }

      throw new ApiError(response.status, message, parsed, code);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  } finally {
    trackRequestEnd();
  }
}
