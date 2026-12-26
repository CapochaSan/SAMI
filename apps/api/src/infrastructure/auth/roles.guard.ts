import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolSistema } from "@sami/contracts";
import { AuthenticatedUser } from "./jwt.strategy";
import { ROLES_KEY } from "./roles.decorator";

interface RequestConUsuario {
  user?: AuthenticatedUser;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  public canActivate(context: ExecutionContext): boolean {
    const rolesRequeridos = this.reflector.getAllAndOverride<RolSistema[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (!rolesRequeridos || rolesRequeridos.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestConUsuario>();
    const usuario = request.user;

    if (
      !usuario ||
      (usuario.esSuperAdmin !== true && !rolesRequeridos.includes(usuario.rol))
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Tu usuario no tiene permisos para realizar esta acción.",
        detail:
          "Esta operación está reservada para un rol con mayores permisos dentro de la iglesia."
      });
    }

    return true;
  }
}
