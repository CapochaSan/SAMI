import { Controller, Get, Inject, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ObtenerResumenDashboardUseCase } from "@sami/application";
import { DashboardResumenOutput, RolSistema } from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";

@ApiTags("Tablero Pastoral")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(
    @Inject(ObtenerResumenDashboardUseCase)
    private readonly obtenerResumenUseCase: ObtenerResumenDashboardUseCase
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
}
