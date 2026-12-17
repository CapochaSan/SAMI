import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PushNotificationService } from "../infrastructure/notifications/push-notification.service";

interface SuscribirPushBody {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown } | null;
  userAgent?: unknown;
}

@ApiTags("Notificaciones Push")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("notificaciones/push")
export class NotificacionesController {
  constructor(
    @Inject(PushNotificationService)
    private readonly pushService: PushNotificationService
  ) {}

  @Get("public-key")
  @ApiOperation({ summary: "Obtener llave pública VAPID para suscripción Web Push" })
  public obtenerPublicKey() {
    return this.pushService.obtenerPublicKey();
  }

  @Post("suscribir")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Registrar suscripción Web Push del dispositivo actual" })
  public async suscribir(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: SuscribirPushBody
  ) {
    const endpoint =
      typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
    const p256dh =
      typeof body?.keys?.p256dh === "string" ? body.keys.p256dh.trim() : "";
    const auth =
      typeof body?.keys?.auth === "string" ? body.keys.auth.trim() : "";
    const userAgent =
      typeof body?.userAgent === "string"
        ? body.userAgent.slice(0, 500)
        : null;

    if (!endpoint.startsWith("http") || !p256dh || !auth) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Suscripción Web Push inválida."
      });
    }
    return this.pushService.suscribir({
      usuarioId: usuario.userId,
      endpoint,
      p256dh,
      auth,
      userAgent
    });
  }

  @Delete("desuscribir")
  @ApiOperation({ summary: "Eliminar suscripción Web Push del dispositivo actual" })
  public async desuscribir(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body?: { endpoint?: string },
    @Query("endpoint") endpointQuery?: string
  ) {
    const endpoint = (body?.endpoint ?? endpointQuery ?? "").trim();
    if (!endpoint) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Indicá el endpoint a desuscribir."
      });
    }
    return this.pushService.desuscribir({
      usuarioId: usuario.userId,
      endpoint
    });
  }
}
