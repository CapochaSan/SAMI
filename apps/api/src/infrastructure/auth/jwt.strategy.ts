import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { EstadoVinculacionDto, JwtPayload, RolSistema } from "@sami/contracts";
import { ExtractJwt, Strategy } from "passport-jwt";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  rol: RolSistema;
  personaId: string | null;
  iglesiaId: string | null;
  estadoVinculacion: EstadoVinculacionDto;
  esSuperAdmin: boolean;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, "jwt") {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey:
        process.env["JWT_SECRET"] ?? "sami-dev-jwt-secret-cambiar-en-produccion"
    });
  }

  public validate(payload: JwtPayload): AuthenticatedUser {
    if (!payload.sub || payload.tipo === "refresh") {
      throw new UnauthorizedException({
        codigo: "SESION_INVALIDA",
        mensaje:
          "Tu sesión no es válida. Por favor, volvé a iniciar sesión."
      });
    }

    const iglesiaId = payload.iglesiaId ?? null;
    const estadoVinculacion: EstadoVinculacionDto =
      payload.estadoVinculacion ??
      (iglesiaId ? "ACTIVO_EN_IGLESIA" : "SIN_IGLESIA");

    return {
      userId: payload.sub,
      email: payload.email,
      rol: payload.rol,
      personaId: payload.personaId ?? null,
      iglesiaId,
      estadoVinculacion,
      esSuperAdmin: Boolean(payload.esSuperAdmin)
    };
  }
}
