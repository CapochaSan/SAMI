import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable
} from "@nestjs/common";
import { AuthenticatedUser } from "./jwt.strategy";

/**
 * Guardia de frontera multi-contexto (Bloque 4D):
 * Bloquea con 403 Forbidden cualquier petición operativa cuyo JWT corresponda a una cuenta
 * sin iglesia vinculada (estadoVinculacion === 'SIN_IGLESIA'), garantizando aislamiento
 * absoluto entre usuarios nuevos/tutorial y datos reales de la congregación.
 */
@Injectable()
export class IglesiaActivaGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    if (
      !user ||
      user.estadoVinculacion !== "ACTIVO_EN_IGLESIA" ||
      !user.iglesiaId
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Tu cuenta aún no está vinculada a una iglesia.",
        detail:
          "Aceptá una invitación emitida por un Pastor/Administrador o registrá tu congregación para operar con datos reales."
      });
    }

    return true;
  }
}
