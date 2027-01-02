import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  Patch,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarEstadoSolicitudAcompanamientoDto,
  ActualizarEstadoSolicitudAcompanamientoSchema,
  EstadoSolicitudAcompanamientoDto,
  EstadoSolicitudAcompanamientoSchema,
  SolicitudAcompanamientoPastoralDto
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { AcompanamientoPastoralService } from "../infrastructure/portal/acompanamiento-pastoral.service";

@ApiTags("Acompañamiento Pastoral (RN-06)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("acompanamiento-pastoral")
export class AcompanamientoPastoralController {
  constructor(
    @Inject(AcompanamientoPastoralService)
    private readonly service: AcompanamientoPastoralService
  ) {}

  @Get()
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary:
      "Listar solicitudes confidenciales de acompañamiento pastoral (solo Pastores/Ancianos/Super-Admin)"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("estado") estadoRaw?: string
  ): Promise<SolicitudAcompanamientoPastoralDto[]> {
    const parsed = estadoRaw
      ? EstadoSolicitudAcompanamientoSchema.safeParse(estadoRaw.toUpperCase())
      : null;
    const estado: EstadoSolicitudAcompanamientoDto | undefined =
      parsed && parsed.success ? parsed.data : undefined;
    return this.service.listarSolicitudesPastorales(usuario, estado);
  }

  @Patch(":id/estado")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Actualizar estado de una solicitud de acompañamiento (RN-06)"
  })
  public async actualizarEstado(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarEstadoSolicitudAcompanamientoSchema))
    body: ActualizarEstadoSolicitudAcompanamientoDto
  ) {
    return this.service.actualizarEstadoSolicitud(usuario, id, body.estado);
  }
}
