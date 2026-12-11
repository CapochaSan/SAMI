import { Inject, Injectable } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ITokenService, ParTokens, TokenPayload } from "@sami/application";
import { JwtPayload } from "@sami/contracts";
import { CredencialesInvalidasError } from "@sami/domain";

const DEFAULT_ACCESS_EXPIRES_IN_SECONDS = 900; // 15 minutos
const DEFAULT_REFRESH_EXPIRES_IN_SECONDS = 604800; // 7 días

@Injectable()
export class NestJwtTokenService implements ITokenService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresInSeconds: number;
  private readonly refreshExpiresInSeconds: number;

  constructor(@Inject(JwtService) private readonly jwtService: JwtService) {
    this.accessSecret =
      process.env["JWT_SECRET"] ?? "sami-dev-jwt-secret-cambiar-en-produccion";
    this.refreshSecret =
      process.env["JWT_REFRESH_SECRET"] ??
      "sami-dev-refresh-secret-cambiar-en-produccion";

    const accessEnv = Number(process.env["JWT_ACCESS_EXPIRES_IN_SECONDS"]);
    const refreshEnv = Number(process.env["JWT_REFRESH_EXPIRES_IN_SECONDS"]);

    this.accessExpiresInSeconds =
      Number.isFinite(accessEnv) && accessEnv > 0
        ? accessEnv
        : DEFAULT_ACCESS_EXPIRES_IN_SECONDS;
    this.refreshExpiresInSeconds =
      Number.isFinite(refreshEnv) && refreshEnv > 0
        ? refreshEnv
        : DEFAULT_REFRESH_EXPIRES_IN_SECONDS;
  }

  public async generarTokens(payload: TokenPayload): Promise<ParTokens> {
    const iglesiaId = payload.iglesiaId ?? null;
    const estadoVinculacion =
      payload.estadoVinculacion ??
      (iglesiaId ? "ACTIVO_EN_IGLESIA" : "SIN_IGLESIA");

    const accessPayload: JwtPayload = {
      sub: payload.sub,
      email: payload.email,
      rol: payload.rol,
      personaId: payload.personaId,
      iglesiaId,
      estadoVinculacion,
      tipo: "access"
    };

    const refreshPayload: JwtPayload = {
      sub: payload.sub,
      email: payload.email,
      rol: payload.rol,
      personaId: payload.personaId,
      iglesiaId,
      estadoVinculacion,
      tipo: "refresh"
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload, {
        secret: this.accessSecret,
        expiresIn: this.accessExpiresInSeconds
      }),
      this.jwtService.signAsync(refreshPayload, {
        secret: this.refreshSecret,
        expiresIn: this.refreshExpiresInSeconds
      })
    ]);

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessExpiresInSeconds
    };
  }

  public async verificarAccessToken(token: string): Promise<TokenPayload> {
    try {
      const decodificado = await this.jwtService.verifyAsync<JwtPayload>(
        token,
        {
          secret: this.accessSecret
        }
      );

      if (decodificado.tipo !== "access") {
        throw new CredencialesInvalidasError(
          "El token provisto no corresponde a una sesión válida."
        );
      }

      return {
        sub: decodificado.sub,
        email: decodificado.email,
        rol: decodificado.rol,
        personaId: decodificado.personaId,
        iglesiaId: decodificado.iglesiaId ?? null,
        estadoVinculacion: decodificado.estadoVinculacion
      };
    } catch {
      throw new CredencialesInvalidasError(
        "Tu sesión venció o no es válida. Por favor, volvé a iniciar sesión."
      );
    }
  }
}
