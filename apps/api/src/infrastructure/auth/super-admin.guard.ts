import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  SetMetadata
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./jwt.strategy";

export const SOLO_SUPER_ADMIN_KEY = "solo_super_admin";
export const SoloSuperAdmin = () => SetMetadata(SOLO_SUPER_ADMIN_KEY, true);

interface RequestConUsuario {
  user?: AuthenticatedUser;
}

@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiereSuperAdmin = this.reflector.getAllAndOverride<boolean>(
      SOLO_SUPER_ADMIN_KEY,
      [context.getHandler(), context.getClass()]
    );

    if (!requiereSuperAdmin) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestConUsuario>();
    const usuario = request.user;

    if (!usuario) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Tu usuario no tiene permisos para realizar esta acción.",
        detail: "Esta operación está reservada para el Super Administrador."
      });
    }

    if (usuario.esSuperAdmin === true) {
      return true;
    }

    if (this.prisma && usuario.userId) {
      const rows = await this.prisma.$queryRaw<
        Array<{ es_super_admin: boolean; activo: boolean }>
      >`
        SELECT es_super_admin, activo
        FROM usuarios
        WHERE id = ${usuario.userId}
        LIMIT 1
      `;
      if (rows[0]?.activo && rows[0]?.es_super_admin === true) {
        return true;
      }
    }

    throw new ForbiddenException({
      statusCode: 403,
      message: "Tu usuario no tiene permisos para realizar esta acción.",
      detail: "Esta operación está reservada para el Super Administrador."
    });
  }
}
