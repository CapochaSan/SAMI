import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { RolSistema } from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { SoloSuperAdmin, SuperAdminGuard } from "../infrastructure/auth/super-admin.guard";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import {
  AdminNotificacionesService,
  PreferenciasNotifAdminDto
} from "../infrastructure/notifications/admin-notificaciones.service";
import { DigestSemanalService } from "../infrastructure/notifications/digest-semanal.service";

@ApiTags("Administración y Auditoría")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
@Controller("admin")
export class AdminController {
  constructor(
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService: AuditoriaSistemaService,
    @Inject(DigestSemanalService)
    private readonly digestService: DigestSemanalService
  ) {}

  @Get("auditoria")
  @ApiOperation({
    summary:
      "Consultar registro operativo de auditoría del sistema (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async listarAuditoria(
    @Query("usuarioId") usuarioId?: string,
    @Query("accion") accion?: string,
    @Query("entidad") entidad?: string,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("q") q?: string,
    @Query("page") pageRaw?: string,
    @Query("limit") limitRaw?: string
  ) {
    const page = pageRaw ? Number(pageRaw) : 1;
    const limit = limitRaw ? Number(limitRaw) : 20;
    return this.auditoriaService.consultar({
      usuarioId,
      accion,
      entidad,
      desde,
      hasta,
      q,
      page: Number.isFinite(page) ? page : 1,
      limit: Number.isFinite(limit) ? limit : 20
    });
  }

  @Post("digest-semanal/enviar-prueba")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Enviar digest semanal de prueba exclusivamente al correo del administrador solicitante"
  })
  public async enviarDigestPrueba(@CurrentUser() usuario: AuthenticatedUser) {
    return this.digestService.enviarDigestPruebaAdmin(usuario.userId);
  }
}

@ApiTags("Alertas Exclusivas de Super Administrador")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, SuperAdminGuard)
@SoloSuperAdmin()
@Controller("admin/notificaciones")
export class AdminNotificacionesController {
  constructor(
    @Inject(AdminNotificacionesService)
    private readonly adminNotifService: AdminNotificacionesService
  ) {}

  @Get("preferencias")
  @ApiOperation({
    summary:
      "Obtener preferencias de alertas de Super Administrador (solo esSuperAdmin)"
  })
  public async obtenerPreferencias(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PreferenciasNotifAdminDto> {
    return this.adminNotifService.obtenerPreferencias(usuario.userId);
  }

  @Patch("preferencias")
  @ApiOperation({
    summary:
      "Actualizar preferencias de alertas de Super Administrador (solo ADMIN_SISTEMA)"
  })
  public async actualizarPreferencias(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Partial<PreferenciasNotifAdminDto>
  ): Promise<PreferenciasNotifAdminDto> {
    return this.adminNotifService.actualizarPreferencias(usuario.userId, body);
  }
}
