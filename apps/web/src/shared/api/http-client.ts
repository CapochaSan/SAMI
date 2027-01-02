import { UsuarioPerfilDto } from "../contracts";

export const MENSAJE_SESION_VENCIDA =
  "Tu sesión venció. Por favor, volvé a ingresar.";

const STORAGE_KEY = "sami_web_session_v1";
const COOKIE_NAME = "sami_access_token";

export interface WebSession {
  accessToken: string;
  refreshToken: string;
  usuario: UsuarioPerfilDto;
}

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly detail: string;
  public readonly payload?: unknown;

  constructor(
    statusCode: number,
    message: string,
    detail = "",
    payload?: unknown
  ) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.detail = detail;
    this.payload = payload;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

type SessionExpiredHandler = (mensaje: string) => void;
let onSessionExpiredHandler: SessionExpiredHandler | null = null;

export function registerWebSessionExpiredHandler(
  handler: SessionExpiredHandler | null
): void {
  onSessionExpiredHandler = handler;
}

export function guardarSesionWeb(session: WebSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(session.accessToken)}; path=/; SameSite=Lax`;
}

export function obtenerSesionWeb(): WebSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WebSession>;
    if (!parsed.accessToken || !parsed.usuario?.id || !parsed.usuario?.rol) {
      return null;
    }
    return parsed as WebSession;
  } catch {
    return null;
  }
}

const GET_CACHE_TTL_MS = 25_000;

interface CacheEntry {
  data: unknown;
  expiresAt: number;
}

const getResponseCache = new Map<string, CacheEntry>();
const inFlightGetRequests = new Map<string, Promise<unknown>>();

function esRutaConfidencialONoCacheable(path: string): boolean {
  return (
    path.startsWith("/notas-confidenciales") ||
    path.startsWith("/acompanamiento-pastoral") ||
    path.startsWith("/portal/acompanamiento") ||
    path.startsWith("/auth/") ||
    path.startsWith("/busqueda")
  );
}

export function invalidarCacheLecturaWeb(): void {
  getResponseCache.clear();
  inFlightGetRequests.clear();
}

export async function limpiarCacheYAlmacenamientoDemo(): Promise<void> {
  getResponseCache.clear();
  inFlightGetRequests.clear();
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem("sami_pending_join_code");
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith("sami_demo_"))
      .forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignorar errores de storage
  }
  if ("caches" in window) {
    try {
      const names = await window.caches.keys();
      await Promise.all(
        names
          .filter((n) => !n.includes("next-static"))
          .map((n) => window.caches.delete(n))
      );
    } catch {
      // Ignorar si caches no está disponible
    }
  }
}

export function limpiarSesionWeb(): void {
  if (typeof window === "undefined") return;
  getResponseCache.clear();
  inFlightGetRequests.clear();
  window.localStorage.removeItem(STORAGE_KEY);
  document.cookie = `${COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
}

function getApiBaseUrl(): string {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, "");
  }
  return "http://localhost:3001/api/v1";
}

export interface WebRequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  requireAuth?: boolean;
  signal?: AbortSignal;
  bypassCache?: boolean;
}

export async function webApiRequest<TResponse>(
  path: string,
  options: WebRequestOptions = {}
): Promise<TResponse> {
  const {
    method = "GET",
    body,
    requireAuth = true,
    signal,
    bypassCache = false
  } = options;

  const session = requireAuth ? obtenerSesionWeb() : null;
  const cacheable =
    method === "GET" &&
    !bypassCache &&
    !signal &&
    !esRutaConfidencialONoCacheable(path);
  const cacheKey = cacheable
    ? `${session?.usuario.id ?? "anon"}:${path}`
    : null;

  if (cacheKey) {
    const cached = getResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as TResponse;
    }
    const existing = inFlightGetRequests.get(cacheKey);
    if (existing) {
      return existing as Promise<TResponse>;
    }
  } else if (method !== "GET") {
    // Cualquier mutación limpia el caché GET para reflejar cambios al instante
    getResponseCache.clear();
  }

  const ejecutarFetch = async (): Promise<TResponse> => {
    const headers: Record<string, string> = {
      Accept: "application/json"
    };

    const esFormData = typeof FormData !== "undefined" && body instanceof FormData;
    if (body !== undefined && !esFormData) {
      headers["Content-Type"] = "application/json";
    }

    if (requireAuth && session?.accessToken) {
      headers["Authorization"] = `Bearer ${session.accessToken}`;
    }

    let response: Response;
    try {
      const esNoCacheable = esRutaConfidencialONoCacheable(path);
      response = await fetch(`${getApiBaseUrl()}${path}`, {
        method,
        headers,
        body:
          body !== undefined
            ? esFormData
              ? (body as FormData)
              : JSON.stringify(body)
            : undefined,
        signal,
        ...(esNoCacheable || bypassCache || requireAuth
          ? { cache: "no-store" as RequestCache }
          : {})
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "name" in error &&
        (error as { name?: string }).name === "AbortError"
      ) {
        throw error;
      }
      throw new ApiClientError(
        0,
        "No pudimos conectarnos con el servidor de SAMI.",
        "Verificá que la API esté activa o revisá tu conexión a internet."
      );
    }

    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const payload = (parsed ?? {}) as {
        statusCode?: number;
        message?: string;
        detail?: string;
      };
      const statusCode = payload.statusCode ?? response.status;
      const message =
        typeof payload.message === "string" && payload.message.trim().length > 0
          ? payload.message
          : "Ocurrió un inconveniente al completar la operación.";
      const detail = typeof payload.detail === "string" ? payload.detail : "";

      if (statusCode === 401 && requireAuth) {
        limpiarSesionWeb();
        onSessionExpiredHandler?.(MENSAJE_SESION_VENCIDA);
        throw new ApiClientError(401, MENSAJE_SESION_VENCIDA, detail);
      }

      throw new ApiClientError(statusCode, message, detail, payload);
    }

    if (cacheKey) {
      getResponseCache.set(cacheKey, {
        data: parsed,
        expiresAt: Date.now() + GET_CACHE_TTL_MS
      });
    }

    return parsed as TResponse;
  };

  if (cacheKey) {
    const promise = ejecutarFetch().finally(() => {
      inFlightGetRequests.delete(cacheKey);
    });
    inFlightGetRequests.set(cacheKey, promise);
    return promise;
  }

  return ejecutarFetch();
}

export async function webApiDownload(
  path: string,
  options?: { method?: "GET" | "POST"; body?: unknown }
): Promise<{ blob: Blob; filename: string }> {
  const headers: Record<string, string> = {};
  const session = obtenerSesionWeb();
  if (session?.accessToken) {
    headers["Authorization"] = `Bearer ${session.accessToken}`;
  }
  const method = options?.method ?? "GET";
  if (options?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers,
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined
    });
  } catch {
    throw new ApiClientError(
      0,
      "No pudimos conectarnos con el servidor de SAMI para descargar el archivo."
    );
  }

  if (!response.ok) {
    let payload: { statusCode?: number; message?: string; detail?: string } = {};
    try {
      payload = (await response.json()) as typeof payload;
    } catch {
      payload = {};
    }
    const statusCode = payload.statusCode ?? response.status;
    if (statusCode === 401) {
      limpiarSesionWeb();
      onSessionExpiredHandler?.(MENSAJE_SESION_VENCIDA);
      throw new ApiClientError(401, MENSAJE_SESION_VENCIDA);
    }
    throw new ApiClientError(
      statusCode,
      payload.message ?? "No pudimos generar el reporte solicitado.",
      payload.detail ?? ""
    );
  }

  const disposition = response.headers.get("content-disposition") ?? "";
  const match = /filename="?([^"]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? "SAMI-Reporte";
  const blob = await response.blob();
  return { blob, filename };
}
