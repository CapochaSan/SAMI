import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * Redirección forzada a HTTPS en producción (cuando corre detrás de proxy inverso).
 */
export function middleware(request: NextRequest) {
  const esProd =
    process.env.NODE_ENV === "production" ||
    process.env.FORCE_HTTPS === "true";

  if (esProd) {
    const proto = request.headers.get("x-forwarded-proto");
    const host = request.headers.get("host") ?? "";
    if (
      proto === "http" &&
      host &&
      !host.startsWith("localhost") &&
      !host.startsWith("127.0.0.1")
    ) {
      const httpsUrl = request.nextUrl.clone();
      httpsUrl.protocol = "https:";
      return NextResponse.redirect(httpsUrl, 301);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|images/).*)"]
};
