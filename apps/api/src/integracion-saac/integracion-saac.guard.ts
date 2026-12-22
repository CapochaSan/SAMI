import { timingSafeEqual } from "node:crypto";
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { EstadoVinculacionDto, JwtPayload, RolSistema } from "@sami/contracts";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface RequestIntegracion {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

function compararSecretoSeguro(recibido: string, esperado: string): boolean {
  const bufRecibido = Buffer.from(recibido, "utf8");
  const bufEsperado = Buffer.from(esperado, "utf8");
  if (bufRecibido.length !== bufEsperado.length) {
    return false;
  }
  return timingSafeEqual(bufRecibido, bufEsperado);
}

@Injectable()
export class IntegracionSaacGuard implements CanActivate {
  constructor(
    @Inject(JwtService) private readonly jwtService: JwtService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestIntegracion>();

    const headerKeyRaw = request.headers["x-ecosistema-key"];
    const headerKey = Array.isArray(headerKeyRaw)
      ? headerKeyRaw[0]
      : headerKeyRaw;

    if (typeof headerKey === "string" && headerKey.trim().length > 0) {
      const expectedKey = process.env["ECOSISTEMA_API_KEY"]?.trim() ?? "";
      if (!expectedKey || !compararSecretoSeguro(headerKey.trim(), expectedKey)) {
        throw new UnauthorizedException({
          codigo: "ECOSISTEMA_KEY_INVALIDA",
          mensaje: "La clave de integración X-Ecosistema-Key no es válida."
        });
      }
      return true;
    }

    const authHeaderRaw = request.headers["authorization"];
    const authHeader = Array.isArray(authHeaderRaw)
      ? authHeaderRaw[0]
      : authHeaderRaw;

    if (
      typeof authHeader === "string" &&
      authHeader.toLowerCase().startsWith("bearer ")
    ) {
      const token = authHeader.slice(7).trim();
      const secret =
        process.env["JWT_SECRET"] ?? "sami-dev-jwt-secret-cambiar-en-produccion";

      let payload: JwtPayload;
      try {
        payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
          secret
        });
      } catch {
        throw new UnauthorizedException({
          codigo: "SESION_INVALIDA",
          mensaje: "El token Bearer proporcionado no es válido o expiró."
        });
      }

      if (!payload.sub || payload.tipo === "refresh") {
        throw new UnauthorizedException({
          codigo: "SESION_INVALIDA",
          mensaje: "Tu sesión no es válida."
        });
      }

      let esSuperAdmin = Boolean(payload.esSuperAdmin);
      if (!esSuperAdmin && this.prisma) {
        const usr = await this.prisma.usuarioRecord.findUnique({
          where: { id: payload.sub },
          select: { esSuperAdmin: true, activo: true }
        });
        if (usr && !usr.activo) {
          throw new ForbiddenException({
            statusCode: 403,
            message: "Tu usuario se encuentra inactivo."
          });
        }
        esSuperAdmin = Boolean(usr?.esSuperAdmin);
      }

      const iglesiaId = payload.iglesiaId ?? null;
      const estadoVinculacion: EstadoVinculacionDto =
        payload.estadoVinculacion ??
        (iglesiaId ? "ACTIVO_EN_IGLESIA" : "SIN_IGLESIA");

      request.user = {
        userId: payload.sub,
        email: payload.email,
        rol: payload.rol,
        personaId: payload.personaId ?? null,
        iglesiaId,
        estadoVinculacion,
        esSuperAdmin
      };

      if (payload.rol === RolSistema.ADMIN_PASTOR || esSuperAdmin) {
        return true;
      }

      throw new ForbiddenException({
        statusCode: 403,
        message: "Tu usuario no tiene permisos para operar la integración SAAC.",
        detail: "Se requiere rol ADMIN_PASTOR, SuperAdmin o X-Ecosistema-Key."
      });
    }

    throw new UnauthorizedException({
      codigo: "AUTENTICACION_REQUERIDA",
      mensaje:
        "Se requiere header X-Ecosistema-Key o sesión Bearer ADMIN_PASTOR / SuperAdmin."
    });
  }
}
