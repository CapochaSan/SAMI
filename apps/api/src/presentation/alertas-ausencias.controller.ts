import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  AlertasAusenciasResponseDto,
  AmbitoAlertaAusenciaDto,
  GestionarAlertaAusenciaDto,
  GestionarAlertaAusenciaSchema
} from "@sami/contracts";
import { AlertasAusenciasService } from "../infrastructure/acompanamiento/alertas-ausencias.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ROLES_INTERNOS_SAMI } from "../infrastructure/auth/roles-internos";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Acompañamiento — Alertas por Ausencias")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Roles(...ROLES_INTERNOS_SAMI)
@Controller("alertas-ausencias")
export class AlertasAusenciasController {
  constructor(
    @Inject(AlertasAusenciasService)
    private readonly alertasService: AlertasAusenciasService
  ) {}

  @Get()
  @ApiOperation({
    summary:
      "Listar alertas activas por ausencias consecutivas en células y clases (alcance por liderazgo)"
  })
  public async listarAlertas(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ambito") ambito?: string,
    @Query("ambitoId") ambitoId?: string
  ): Promise<AlertasAusenciasResponseDto> {
    const ambitoValido: AmbitoAlertaAusenciaDto | undefined =
      ambito === "CELULA" || ambito === "SUBGRUPO" ? ambito : undefined;
    return this.alertasService.listarAlertas(usuario, {
      ambito: ambitoValido,
      ambitoId: ambitoId?.trim() || undefined
    });
  }

  @Post("gestionar")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Marcar alerta de ausencia como atendida / contactada y opcionalmente registrar seguimiento RN-04"
  })
  public async gestionarAlerta(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(GestionarAlertaAusenciaSchema))
    body: GestionarAlertaAusenciaDto
  ): Promise<{ ok: true; seguimientoId: string | null }> {
    return this.alertasService.gestionarAlerta(usuario, body);
  }
}
