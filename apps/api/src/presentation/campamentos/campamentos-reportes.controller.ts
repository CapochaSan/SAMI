import { Controller, Get, Inject, Param, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ReportesCampamentoUseCases } from "@sami/application";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";

@ApiTags("Campamentos — Reportes")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CampamentoAccesoGuard)
@Controller("campamentos/:campamentoId/reportes")
export class CampamentosReportesController {
  constructor(
    @Inject(ReportesCampamentoUseCases)
    private readonly useCases: ReportesCampamentoUseCases
  ) {}

  @Get("seguro")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "SOLO_LECTURA")
  @ApiOperation({ summary: "Reporte estructurado para seguro de asistentes" })
  public seguro(@Param("campamentoId") campamentoId: string) {
    return this.useCases.seguro(campamentoId);
  }

  @Get("medico")
  @RolesCampamento("ADMIN_CAMPAMENTO", "MEDICO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Reporte médico de asistentes" })
  public medico(@Param("campamentoId") campamentoId: string) {
    return this.useCases.medico(campamentoId);
  }

  @Get("cocina")
  @RolesCampamento("ADMIN_CAMPAMENTO", "COCINA", "SOLO_LECTURA")
  @ApiOperation({ summary: "Reporte de cocina y restricciones alimentarias" })
  public cocina(@Param("campamentoId") campamentoId: string) {
    return this.useCases.cocina(campamentoId);
  }

  @Get("financiero")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Reporte financiero completo del campamento" })
  public financiero(@Param("campamentoId") campamentoId: string) {
    return this.useCases.financiero(campamentoId);
  }

  @Get("habitaciones")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PIEZAS", "LOGISTICA", "PROFE", "SOLO_LECTURA")
  @ApiOperation({ summary: "Reporte de distribución de habitaciones" })
  public habitaciones(@Param("campamentoId") campamentoId: string) {
    return this.useCases.habitaciones(campamentoId);
  }
}
