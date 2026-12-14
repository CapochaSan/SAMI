import { ApiHttpErrorPayload } from "../contracts";
import { obtenerSesionSegura } from "./secure-storage";

export const MENSAJE_SESION_VENCIDA =
  "Tu sesión venció. Por favor, volvé a ingresar.";

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly detail: string;

  constructor(statusCode: number, message: string, detail = "") {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.detail = detail;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type SessionExpiredListener = (mensaje: string) => void;

let sessionExpiredListener: SessionExpiredListener | null = null;
let cachedToken: string | null = null;

export function setAuthTokenCache(token: string | null): void {
  cachedToken = token;
}

export function registerSessionExpiredListener(
  listener: SessionExpiredListener | null
): void {
  sessionExpiredListener = listener;
}

function getBaseUrl(): string {
  const envUrl = process.env["EXPO_PUBLIC_API_URL"];
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, "");
  }
  return "http://localhost:3000/api/v1";
}

export interface HttpRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  requireAuth?: boolean;
  noCache?: boolean;
}

export async function apiRequest<TResponse>(
  path: string,
  options: HttpRequestOptions = {}
): Promise<TResponse> {
  const { method = "GET", body, requireAuth = true, noCache = false } = options;
  const esConfidencial = noCache || path.startsWith("/notas-confidenciales");
  const headers: Record<string, string> = {
    Accept: "application/json"
  };

  if (esConfidencial) {
    headers["Cache-Control"] = "no-store";
    headers["Pragma"] = "no-cache";
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (requireAuth) {
    let token = cachedToken;
    if (!token) {
      const stored = await obtenerSesionSegura();
      token = stored?.accessToken ?? null;
      cachedToken = token;
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, {
      method,
      headers,
      cache: esConfidencial ? "no-store" : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiClientError(
      0,
      "No pudimos conectarnos con el servidor.",
      "Verificá tu conexión a internet e intentá nuevamente."
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (!response.ok) {
    const payload = (parsedBody ?? {}) as Partial<ApiHttpErrorPayload>;
    const statusCode = payload.statusCode ?? response.status;
    const message =
      typeof payload.message === "string" && payload.message.trim().length > 0
        ? payload.message
        : "Ocurrió un inconveniente al procesar tu solicitud.";
    const detail = typeof payload.detail === "string" ? payload.detail : "";

    if (statusCode === 401 && requireAuth) {
      cachedToken = null;
      sessionExpiredListener?.(MENSAJE_SESION_VENCIDA);
      throw new ApiClientError(401, MENSAJE_SESION_VENCIDA, detail);
    }

    throw new ApiClientError(statusCode, message, detail);
  }

  return parsedBody as TResponse;
}
