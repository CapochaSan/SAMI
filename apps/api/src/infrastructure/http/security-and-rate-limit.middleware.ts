const esProduccion = process.env.NODE_ENV === "production";

interface HttpRequestLike {
  method: string;
  originalUrl: string;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}

interface HttpResponseLike {
  removeHeader(name: string): void;
  setHeader(name: string, value: string): void;
  redirect(status: number, url: string): void;
  status(code: number): { json(body: unknown): void };
}

type NextFunctionLike = () => void;

interface ReglaRateLimit {
  prefijo: string;
  ventanaMs: number;
  maxSolicitudes: number;
  mensaje: string;
}

const REGLAS_AUTH_RATE_LIMIT: ReglaRateLimit[] = [
  {
    prefijo: "/api/v1/auth/codigo/verificar",
    ventanaMs: 15 * 60 * 1000,
    maxSolicitudes: 10,
    mensaje:
      "Demasiados intentos de verificación de código. Esperá unos minutos antes de volver a intentar."
  },
  {
    prefijo: "/api/v1/auth/codigo/solicitar",
    ventanaMs: 15 * 60 * 1000,
    maxSolicitudes: 8,
    mensaje:
      "Alcanzaste el límite de solicitudes de código desde esta conexión. Esperá unos minutos."
  },
  {
    
    prefijo: "/api/v1/auth/login",
    ventanaMs: 15 * 60 * 1000,
    maxSolicitudes: esProduccion ? 15 : 500,
    mensaje:
      "Demasiados intentos de inicio de sesión. Por seguridad, esperá unos minutos antes de intentar nuevamente."
  },
  {
    prefijo: "/api/v1/auth/google",
    ventanaMs: 15 * 60 * 1000,
    maxSolicitudes: 20,
    mensaje:
      "Demasiados intentos de acceso con Google. Esperá unos minutos."
  },
  {
    prefijo: "/api/v1/auth/sso-exchange",
    ventanaMs: 15 * 60 * 1000,
    maxSolicitudes: esProduccion ? 20 : 500,
    mensaje:
      "Demasiados intentos de intercambio de acceso SSO. Esperá unos minutos."
  }
];

const buckets = new Map<string, { conteo: number; expiraEn: number }>();

function obtenerIpCliente(req: HttpRequestLike): string {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim().length > 0) {
    return fwd.split(",")[0]?.trim() || req.ip || "desconocida";
  }
  return req.ip || req.socket?.remoteAddress || "desconocida";
}

/**
 * Cabeceras HTTP de seguridad (OWASP) + Redirección forzada a HTTPS en producción.
 */
export function securityHeadersAndHttpsMiddleware(
  req: HttpRequestLike,
  res: HttpResponseLike,
  next: NextFunctionLike
): void {
  const esProd = process.env["NODE_ENV"] === "production";
  const forzarHttps = esProd || process.env["FORCE_HTTPS"] === "true";

  // Ocultar tecnología de servidor
  res.removeHeader("X-Powered-By");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );

  if (forzarHttps) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );

    const proto = String(req.headers["x-forwarded-proto"] ?? "");
    const hostRaw = req.headers["host"];
    const host = typeof hostRaw === "string" ? hostRaw : "";
    if (
      proto === "http" &&
      host &&
      !host.startsWith("localhost") &&
      !host.startsWith("127.0.0.1")
    ) {
      res.redirect(301, `https://${host}${req.originalUrl}`);
      return;
    }
  }

  next();
}

/**
 * Protección contra ataques de fuerza bruta por IP en endpoints de autenticación y OTP.
 */
export function authRateLimitMiddleware(
  req: HttpRequestLike,
  res: HttpResponseLike,
  next: NextFunctionLike
): void {
  if (req.method !== "POST") {
    next();
    return;
  }

  const regla = REGLAS_AUTH_RATE_LIMIT.find((r) =>
    req.originalUrl.startsWith(r.prefijo)
  );
  if (!regla) {
    next();
    return;
  }

  const ahora = Date.now();
  const clave = `${regla.prefijo}:${obtenerIpCliente(req)}`;
  const actual = buckets.get(clave);

  // Limpieza periódica defensiva para evitar crecimiento ilimitado en memoria
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.expiraEn <= ahora) buckets.delete(k);
    }
  }

  if (!actual || actual.expiraEn <= ahora) {
    buckets.set(clave, { conteo: 1, expiraEn: ahora + regla.ventanaMs });
    next();
    return;
  }

  if (actual.conteo >= regla.maxSolicitudes) {
    const segundosRestantes = Math.max(
      1,
      Math.ceil((actual.expiraEn - ahora) / 1000)
    );
    res.setHeader("Retry-After", String(segundosRestantes));
    res.status(429).json({
      statusCode: 429,
      error: "Too Many Requests",
      message: regla.mensaje
    });
    return;
  }

  actual.conteo += 1;
  next();
}
