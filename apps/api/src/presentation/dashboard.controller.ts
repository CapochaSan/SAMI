import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ObtenerResumenDashboardUseCase,
  ProcesarRecordatoriosCumpleanosUseCase
} from "@sami/application";
import {
  DashboardResumenOutput,
  ProcesarRecordatoriosCumpleanosOutput,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";

@ApiTags("Tablero Pastoral")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(
    @Inject(ObtenerResumenDashboardUseCase)
    private readonly obtenerResumenUseCase: ObtenerResumenDashboardUseCase,
    @Inject(ProcesarRecordatoriosCumpleanosUseCase)
    private readonly procesarCumpleanosUseCase: ProcesarRecordatoriosCumpleanosUseCase
  ) {}

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen del tablero pastoral (KPIs del embudo y cumpleaños del mes)",
    description:
      "Devuelve contadores por estado espiritual, total de seguimientos operativos pendientes y los cumpleaños del mes actual."
  })
  public async resumen(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<DashboardResumenOutput> {
    return this.obtenerResumenUseCase.ejecutar({
      actorUsuarioId: usuario.userId
    });
  }

  @Post("cumpleanos/notificar-ahora")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Disparar manualmente el envío de recordatorios de cumpleaños de hoy",
    description:
      "Ejecuta el mismo proceso que el cron diario de las 08:00 AM usando INotificationStrategy (SMTP o modo preview en consola si SMTP_HOST no está configurado)."
  })
  public async notificarCumpleanosAhora(): Promise<ProcesarRecordatoriosCumpleanosOutput> {
    return this.procesarCumpleanosUseCase.ejecutar();
  }
}
