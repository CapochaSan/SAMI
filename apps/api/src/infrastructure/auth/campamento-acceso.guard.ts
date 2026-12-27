import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { RolEquipoCampamentoDto, RolSistema } from "@sami/contracts";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./jwt.strategy";

export const ROLES_CAMPAMENTO_KEY = "sami_roles_campamento";

export const RolesCampamento = (...roles: RolEquipoCampamentoDto[]) =>
  SetMetadata(ROLES_CAMPAMENTO_KEY, roles);

export interface ContextoAccesoCampamento {
  campamentoId: string;
  iglesiaId: string;
  esAdminIglesia: boolean;
  rolCampamento: RolEquipoCampamentoDto | null;
}

interface RequestCampamento {
  user?: AuthenticatedUser;
  params?: Record<string, string | undefined>;
  campamentoAcceso?: ContextoAccesoCampamento;
}

/**
 * Guardia de autorización granular para el Bounded Context `campamentos` (anti-IDOR).
 * Permite el acceso si el usuario es:
 *  1. `ADMIN_PASTOR` o `esSuperAdmin` activo perteneciente a la iglesia dueña del campamento.
 *  2. Integrante activo de `EquipoCampamento` para ese `:campamentoId` con un rol permitido
 *     por el decorador `@RolesCampamento(...)`.
 */
@Injectable()
export class CampamentoAccesoGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestCampamento>();
    const user = request.user;

    if (!user || !user.userId) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "No tenés permisos para acceder a este campamento.",
        detail: "Iniciá sesión con una cuenta autorizada para continuar."
      });
    }

    const campamentoId =
      request.params?.["campamentoId"]?.trim() ||
      request.params?.["id"]?.trim() ||
      "";

    if (!campamentoId) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "No se pudo verificar el permiso sobre el campamento.",
        detail: "Falta el identificador del campamento en la solicitud."
      });
    }

    const campamento = await this.prisma.campamento.findUnique({
      where: { id: campamentoId },
      select: { id: true, iglesiaId: true }
    });

    if (!campamento) {
      // Respuesta neutra 403 para evitar enumeración / IDOR de campamentos ajenos.
      throw new ForbiddenException({
        statusCode: 403,
        message: "No tenés permisos para acceder a este campamento.",
        detail:
          "Verificá que el campamento exista y que tu usuario pertenezca al equipo autorizado."
      });
    }

    const esAdminDeIglesiaDuena =
      user.estadoVinculacion === "ACTIVO_EN_IGLESIA" &&
      user.iglesiaId === campamento.iglesiaId &&
      (user.rol === RolSistema.ADMIN_PASTOR || user.esSuperAdmin === true);

    if (esAdminDeIglesiaDuena) {
      request.campamentoAcceso = {
        campamentoId: campamento.id,
        iglesiaId: campamento.iglesiaId,
        esAdminIglesia: true,
        rolCampamento: "ADMIN_CAMPAMENTO"
      };
      return true;
    }

    const miembro = await this.prisma.equipoCampamento.findUnique({
      where: {
        campamentoId_usuarioId: {
          campamentoId: campamento.id,
          usuarioId: user.userId
        }
      },
      select: { activo: true, rolCampamento: true }
    });

    if (!miembro || !miembro.activo) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "No tenés permisos para acceder a este campamento.",
        detail:
          "Tu cuenta no forma parte del equipo activo de este campamento."
      });
    }

    const rolesRequeridos = this.reflector.getAllAndOverride<
      RolEquipoCampamentoDto[] | undefined
    >(ROLES_CAMPAMENTO_KEY, [context.getHandler(), context.getClass()]);

    const rolMiembro = miembro.rolCampamento as RolEquipoCampamentoDto;

    if (
      rolesRequeridos &&
      rolesRequeridos.length > 0 &&
      !rolesRequeridos.includes(rolMiembro)
    ) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Tu rol en el campamento no permite realizar esta acción.",
        detail:
          "Si necesitás permisos adicionales en este campamento, pedile actualización al administrador."
      });
    }

    request.campamentoAcceso = {
      campamentoId: campamento.id,
      iglesiaId: campamento.iglesiaId,
      esAdminIglesia: false,
      rolCampamento: rolMiembro
    };

    return true;
  }
}
