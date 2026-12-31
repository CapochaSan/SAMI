import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  BandejaNotificacionesDto,
  EnviarNotificacionPastoralDto,
  EnviarNotificacionPastoralResponseDto,
  EnviarNotificacionPastoralSchema,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { NotificacionesUsuarioService } from "../infrastructure/notifications/bandeja/notificaciones-usuario.service";

@ApiTags("Notificaciones")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("notificaciones")
export class NotificacionesUsuarioController {
  constructor(
    @Inject(NotificacionesUsuarioService)
    private readonly notificacionesService: NotificacionesUsuarioService
  ) {}

  @Get("bandeja")
  @ApiOperation({
    summary:
      "Obtener bandeja híbrida de pendientes en vivo y avisos persistidos del usuario actual"
  })
  public obtenerBandeja(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<BandejaNotificacionesDto> {
    return this.notificacionesService.obtenerBandeja(usuario);
  }

  @Post("leer-todas")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Marcar todas las notificaciones del usuario actual como leídas"
  })
  public marcarTodasLeidas(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ actualizadas: number }> {
    return this.notificacionesService.marcarTodasLeidas(usuario);
  }

  @Post("enviar")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Enviar aviso pastoral a usuarios específicos, un ministerio o toda la iglesia (exclusivo ADMIN_PASTOR)"
  })
  public enviar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(EnviarNotificacionPastoralSchema))
    body: EnviarNotificacionPastoralDto
  ): Promise<EnviarNotificacionPastoralResponseDto> {
    return this.notificacionesService.enviarMensajePastoral(usuario, body);
  }

  @Patch(":id/leer")
  @ApiOperation({ summary: "Marcar una notificación propia como leída" })
  public marcarLeida(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ ok: true }> {
    return this.notificacionesService.marcarLeida(usuario, id);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Archivar (soft-delete) una notificación propia" })
  public archivar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ ok: true }> {
    return this.notificacionesService.archivar(usuario, id);
  }
}
