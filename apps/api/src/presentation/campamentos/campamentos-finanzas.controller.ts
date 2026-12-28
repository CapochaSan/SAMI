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
import { FinanzasCampamentoUseCases } from "@sami/application";
import {
  ActualizarPlanCuotasCampamentoInputDto,
  ActualizarPlanCuotasCampamentoSchema,
  ActualizarTarifaDiferenciadaInputDto,
  ActualizarTarifaDiferenciadaSchema,
  ActualizarTarifaInscripcionInputDto,
  ActualizarTarifaInscripcionSchema,
  AnularPagoCampamentoInputDto,
  AnularPagoCampamentoSchema,
  AsignarPlanCuotasMasivoInputDto,
  AsignarPlanCuotasMasivoSchema,
  AsignarTarifaMasivaInputDto,
  AsignarTarifaMasivaSchema,
  CrearMovimientoCajaExtendidoInputDto,
  CrearMovimientoCajaExtendidoSchema,
  CrearPagoCampamentoInputDto,
  CrearPagoCampamentoSchema,
  CrearPlanCuotasCampamentoInputDto,
  CrearPlanCuotasCampamentoSchema,
  CrearTarifaDiferenciadaInputDto,
  CrearTarifaDiferenciadaSchema
} from "@sami/contracts";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { CurrentUser } from "../../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

@ApiTags("Campamentos — Finanzas")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CampamentoAccesoGuard)
@Controller("campamentos/:campamentoId")
export class CampamentosFinanzasController {
  constructor(
    @Inject(FinanzasCampamentoUseCases)
    private readonly useCases: FinanzasCampamentoUseCases
  ) {}

  @Get("finanzas/resumen")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Obtener resumen financiero exacto y estados de cuenta" })
  public obtenerResumen(@Param("campamentoId") campamentoId: string) {
    return this.useCases.obtenerResumen(campamentoId);
  }

  @Get("pagos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Listar pagos registrados" })
  public listarPagos(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarPagos(campamentoId);
  }

  @Post("pagos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Registrar pago individual imputado a una inscripción" })
  public registrarPago(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearPagoCampamentoSchema))
    body: CrearPagoCampamentoInputDto
  ) {
    return this.useCases.registrarPago({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Delete("pagos/:pagoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Anular un pago con motivo auditable" })
  public anularPago(
    @Param("campamentoId") campamentoId: string,
    @Param("pagoId") pagoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(AnularPagoCampamentoSchema))
    body: AnularPagoCampamentoInputDto
  ) {
    return this.useCases.anularPago({
      campamentoId,
      pagoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Get("movimientos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Listar movimientos de caja (ventas, ofrendas, egresos, subsidios)" })
  public listarMovimientos(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarMovimientos(campamentoId);
  }

  @Post("movimientos")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Registrar movimiento de caja o subsidio de ofrendas" })
  public registrarMovimiento(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearMovimientoCajaExtendidoSchema))
    body: CrearMovimientoCajaExtendidoInputDto
  ) {
    return this.useCases.registrarMovimiento({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Delete("movimientos/:movimientoId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Eliminar un movimiento de caja" })
  public eliminarMovimiento(
    @Param("campamentoId") campamentoId: string,
    @Param("movimientoId") movimientoId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.useCases.eliminarMovimiento({
      campamentoId,
      movimientoId,
      actorUsuarioId: user.userId
    });
  }

  @Get("planes-cuotas")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Listar planes de cuotas del campamento" })
  public listarPlanes(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarPlanesCuotas(campamentoId);
  }

  @Post("planes-cuotas")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear plantilla de plan de cuotas" })
  public crearPlan(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearPlanCuotasCampamentoSchema))
    body: CrearPlanCuotasCampamentoInputDto
  ) {
    return this.useCases.crearPlanCuotas(campamentoId, body);
  }

  @Patch("planes-cuotas/:planId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Actualizar un plan de cuotas" })
  public actualizarPlan(
    @Param("campamentoId") campamentoId: string,
    @Param("planId") planId: string,
    @Body(new ZodValidationPipe(ActualizarPlanCuotasCampamentoSchema))
    body: ActualizarPlanCuotasCampamentoInputDto
  ) {
    return this.useCases.actualizarPlanCuotas(campamentoId, planId, body);
  }

  @Delete("planes-cuotas/:planId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Eliminar un plan de cuotas" })
  public eliminarPlan(
    @Param("campamentoId") campamentoId: string,
    @Param("planId") planId: string
  ) {
    return this.useCases.eliminarPlanCuotas(campamentoId, planId);
  }

  @Post("planes-cuotas/asignar")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Asignar o quitar un plan de cuotas en lote" })
  public asignarPlan(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(AsignarPlanCuotasMasivoSchema))
    body: AsignarPlanCuotasMasivoInputDto
  ) {
    return this.useCases.asignarPlanCuotas(campamentoId, body);
  }

  // --- Tarifas Diferenciadas ---

  @Get("tarifas")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO", "SOLO_LECTURA")
  @ApiOperation({ summary: "Listar catálogo de tarifas diferenciadas" })
  public listarTarifas(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listarTarifas(campamentoId);
  }

  @Post("tarifas")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear tarifa diferenciada reutilizable" })
  public crearTarifa(
    @Param("campamentoId") campamentoId: string,
    @Body(new ZodValidationPipe(CrearTarifaDiferenciadaSchema))
    body: CrearTarifaDiferenciadaInputDto
  ) {
    return this.useCases.crearTarifa(campamentoId, body);
  }

  @Patch("tarifas/:tarifaId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Actualizar o activar/desactivar tarifa diferenciada" })
  public actualizarTarifa(
    @Param("campamentoId") campamentoId: string,
    @Param("tarifaId") tarifaId: string,
    @Body(new ZodValidationPipe(ActualizarTarifaDiferenciadaSchema))
    body: ActualizarTarifaDiferenciadaInputDto
  ) {
    return this.useCases.actualizarTarifa(campamentoId, tarifaId, body);
  }

  @Delete("tarifas/:tarifaId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Eliminar tarifa diferenciada sin inscripciones en uso" })
  public eliminarTarifa(
    @Param("campamentoId") campamentoId: string,
    @Param("tarifaId") tarifaId: string
  ) {
    return this.useCases.eliminarTarifa(campamentoId, tarifaId);
  }

  // Nota: declarar ruta estática `tarifa-masiva` antes de `:inscripcionId/tarifa`
  @Patch("inscripciones/tarifa-masiva")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({ summary: "Asignar tarifa de catálogo (o volver a base) en lote" })
  public asignarTarifaMasiva(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(AsignarTarifaMasivaSchema))
    body: AsignarTarifaMasivaInputDto
  ) {
    return this.useCases.asignarTarifaMasiva({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("inscripciones/:inscripcionId/tarifa")
  @RolesCampamento("ADMIN_CAMPAMENTO", "TESORERO")
  @ApiOperation({
    summary: "Asignar tarifa base, de catálogo o manual (motivo obligatorio)"
  })
  public actualizarTarifaInscripcion(
    @Param("campamentoId") campamentoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarTarifaInscripcionSchema))
    body: ActualizarTarifaInscripcionInputDto
  ) {
    return this.useCases.actualizarTarifaInscripcion({
      campamentoId,
      inscripcionId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }
}
