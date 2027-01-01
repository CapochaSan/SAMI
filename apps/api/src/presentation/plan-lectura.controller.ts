import {
  Body,
  Controller,
  Get,
  Inject,
  Patch,
  Put,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarPreferenciaLecturaDto,
  ActualizarPreferenciaLecturaSchema,
  ActualizarProgresoLecturaDto,
  ActualizarProgresoLecturaResponseDto,
  ActualizarProgresoLecturaSchema,
  PlanLecturaMesResponseDto,
  PlanLecturaPreferenciaDto,
  PlanLecturaResumenResponseDto
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { PlanLecturaService } from "../infrastructure/lectura-biblica/plan-lectura.service";

@ApiTags("Plan de Lectura")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("plan-lectura")
export class PlanLecturaController {
  constructor(
    @Inject(PlanLecturaService)
    private readonly planLecturaService: PlanLecturaService
  ) {}

  @Get("resumen")
  @ApiOperation({
    summary:
      "Obtener lectura de hoy, estadísticas, racha, atrasos y progreso anual personal"
  })
  public obtenerResumen(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("anio") anio?: string
  ): Promise<PlanLecturaResumenResponseDto> {
    return this.planLecturaService.obtenerResumen(
      usuario,
      anio ? Number(anio) : undefined
    );
  }

  @Get("mes")
  @ApiOperation({
    summary: "Obtener lecturas y estado parcial por pasaje de un mes específico"
  })
  public obtenerMes(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("mes") mes: string,
    @Query("anio") anio?: string
  ): Promise<PlanLecturaMesResponseDto> {
    return this.planLecturaService.obtenerMes(
      usuario,
      Number(mes),
      anio ? Number(anio) : undefined
    );
  }

  @Put("progreso")
  @ApiOperation({
    summary:
      "Actualizar de forma idempotente el estado booleano de los 3 pasajes de un día"
  })
  public actualizarProgreso(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarProgresoLecturaSchema))
    body: ActualizarProgresoLecturaDto
  ): Promise<ActualizarProgresoLecturaResponseDto> {
    return this.planLecturaService.actualizarProgreso(usuario, body);
  }

  @Patch("preferencias")
  @ApiOperation({
    summary:
      "Activar/desactivar y elegir la hora del recordatorio push diario de lectura"
  })
  public actualizarPreferencias(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarPreferenciaLecturaSchema))
    body: ActualizarPreferenciaLecturaDto
  ): Promise<PlanLecturaPreferenciaDto> {
    return this.planLecturaService.actualizarPreferencias(usuario, body);
  }
}
