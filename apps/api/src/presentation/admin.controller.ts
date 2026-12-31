import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarPreferenciasAlertasAuditoriaDto,
  ActualizarPreferenciasAlertasAuditoriaSchema,
  EliminarArchivoHuerfanoInputDto,
  EliminarArchivoHuerfanoSchema,
  PreferenciasAlertasAuditoriaDto,
  PresenciaActivaResponseDto,
  RevertirAuditoriaDto,
  RevertirAuditoriaSchema,
  RolSistema,
  StorageMonitorResponseDto
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PresenciaRegistryService } from "../infrastructure/auth/presencia-registry.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { SoloSuperAdmin, SuperAdminGuard } from "../infrastructure/auth/super-admin.guard";
import { AuditoriaAlertasService } from "../infrastructure/audit/auditoria-alertas.service";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import { RevertirAuditoriaService } from "../infrastructure/audit/revertir-auditoria.service";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import {
  AdminNotificacionesService,
  PreferenciasNotifAdminDto
} from "../infrastructure/notifications/admin-notificaciones.service";
import { DigestSemanalService } from "../infrastructure/notifications/digest-semanal.service";
import { StorageMonitorService } from "../infrastructure/storage/storage-monitor.service";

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
    private readonly digestService: DigestSemanalService,
    @Inject(RevertirAuditoriaService)
    private readonly revertirAuditoriaService: RevertirAuditoriaService,
    @Inject(AuditoriaAlertasService)
    private readonly auditoriaAlertasService: AuditoriaAlertasService,
    @Inject(StorageMonitorService)
    private readonly storageMonitorService: StorageMonitorService,
    @Optional()
    @Inject(PresenciaRegistryService)
    private readonly presenciaService?: PresenciaRegistryService
  ) {}

  @Get("presencia/activos")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, SuperAdminGuard)
  @SoloSuperAdmin()
  @ApiOperation({
    summary:
      "Listar usuarios conectados en tiempo real en la iglesia activa (exclusivo Super Admin, sin rutas RN-06)"
  })
  public async obtenerPresenciaActivos(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PresenciaActivaResponseDto> {
    if (!this.presenciaService || !usuario.iglesiaId) {
      return {
        cantidadEnLinea: 0,
        umbralSegundos: 90,
        medidoEn: new Date().toISOString(),
        usuariosEnLinea: []
      };
    }
    return this.presenciaService.listarActivosPorIglesia(usuario.iglesiaId);
  }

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

  @Get("auditoria/alertas-preferencias")
  @ApiOperation({
    summary:
      "Obtener preferencias de alertas de eventos críticos de auditoría del administrador"
  })
  public async obtenerPreferenciasAlertasAuditoria(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PreferenciasAlertasAuditoriaDto> {
    return this.auditoriaAlertasService.obtenerPreferencias(usuario.userId);
  }

  @Patch("auditoria/alertas-preferencias")
  @ApiOperation({
    summary:
      "Actualizar modo de entrega (Inmediata / Digest / Desactivada) por categoría de auditoría"
  })
  public async actualizarPreferenciasAlertasAuditoria(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarPreferenciasAlertasAuditoriaSchema))
    body: ActualizarPreferenciasAlertasAuditoriaDto
  ): Promise<PreferenciasAlertasAuditoriaDto> {
    return this.auditoriaAlertasService.actualizarPreferencias(
      usuario.userId,
      body
    );
  }

  @Get("auditoria/storage")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, SuperAdminGuard)
  @SoloSuperAdmin()
  @ApiOperation({
    summary:
      "Monitor de uso de espacio de Supabase Storage (exclusivo Super Admin)"
  })
  public async obtenerMetricasStorage(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("refresh") refresh?: string
  ): Promise<StorageMonitorResponseDto> {
    return this.storageMonitorService.obtenerMetricas({
      iglesiaId: usuario.iglesiaId!,
      forceRefresh: refresh === "true" || refresh === "1"
    });
  }

  @Delete("auditoria/storage/archivo")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, SuperAdminGuard)
  @SoloSuperAdmin()
  @ApiOperation({
    summary:
      "Eliminar archivo huérfano no referenciado en Storage (exclusivo Super Admin)"
  })
  public async eliminarArchivoHuerfanoStorage(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(EliminarArchivoHuerfanoSchema))
    body: EliminarArchivoHuerfanoInputDto
  ) {
    return this.storageMonitorService.eliminarArchivoHuerfano(usuario, body);
  }

  @Post("auditoria/:id/revertir")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, SuperAdminGuard)
  @SoloSuperAdmin()
  @ApiOperation({
    summary:
      "Revertir de forma atómica un evento de auditoría reversible (exclusivo Super Admin)"
  })
  public async revertirAuditoria(
    @Param("id") eventoId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(RevertirAuditoriaSchema))
    body: RevertirAuditoriaDto
  ) {
    return this.revertirAuditoriaService.revertir({
      eventoId,
      actorUsuarioId: usuario.userId,
      actorEmail: usuario.email,
      actorIglesiaId: usuario.iglesiaId,
      motivo: body.motivo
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
