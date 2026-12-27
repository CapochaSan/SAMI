import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable
} from "@nestjs/common";
import { AuthenticatedUser } from "./jwt.strategy";

/**
 * Guardia de frontera multi-contexto (Bloque 4D + Convergencia v2.0.0):
 * Bloquea con 403 Forbidden cualquier petición operativa sobre SAMI Core cuyo JWT
 * corresponda a una cuenta sin iglesia vinculada ('SIN_IGLESIA', 'PENDIENTE_APROBACION')
 * o a un colaborador externo exclusivo de campamentos ('SOLO_CAMPAMENTO').
 */
@Injectable()
export class IglesiaActivaGuard implements CanActivate {
  public canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    if (user?.estadoVinculacion === "SOLO_CAMPAMENTO") {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Esta cuenta tiene acceso exclusivo al módulo de Campamentos.",
        detail:
          "No podés acceder a los datos congregacionales de SAMI desde una cuenta de colaborador externo de campamento."
      });
    }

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
