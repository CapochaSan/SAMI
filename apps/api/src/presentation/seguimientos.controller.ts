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
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiTags
} from "@nestjs/swagger";
import {
  ListarBandejaSeguimientoUseCase,
  RegistrarContactoOperativoUseCase
} from "@sami/application";
import {
  ListarBandejaSeguimientoOutput,
  ListarBandejaSeguimientoSchema,
  RegistrarContactoOperativoOutput,
  RegistrarContactoOperativoSchema,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { RegistrarContactoSwaggerDto } from "./swagger.dtos";

@ApiTags("Seguimiento Pastoral Operativo (RN-04)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("seguimientos")
export class SeguimientosController {
  constructor(
    @Inject(ListarBandejaSeguimientoUseCase)
    private readonly listarBandejaUseCase: ListarBandejaSeguimientoUseCase,
    @Inject(RegistrarContactoOperativoUseCase)
    private readonly registrarContactoUseCase: RegistrarContactoOperativoUseCase
  ) {}

  @Get("bandeja")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Listar bandeja de seguimientos pendientes",
    description:
      "Devuelve los seguimientos operativos en estado PENDIENTE ordenados por antigüedad de fecha de visita."
  })
  @ApiQuery({ name: "ministerioId", required: false, type: String })
  public async bandeja(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<ListarBandejaSeguimientoOutput> {
    const datos = validarConZod(ListarBandejaSeguimientoSchema, {
      actorUsuarioId: usuario.userId,
      ...(ministerioId ? { ministerioId } : {})
    });
    return this.listarBandejaUseCase.ejecutar(datos);
  }

  @Post("contacto")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Registrar contacto operativo y cerrar tarea pendiente (RN-04)",
    description:
      "Registra llamada, mensaje o visita, cierra el seguimiento pendiente, puede crear un próximo paso y promover de VISITANTE_NUEVO a ASISTENTE_RECURRENTE."
  })
  @ApiBody({ type: RegistrarContactoSwaggerDto })
  public async registrarContacto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<RegistrarContactoOperativoOutput> {
    const datos = validarConZod(RegistrarContactoOperativoSchema, {
      ...body,
      actorUsuarioId: usuario.userId
    });
    return this.registrarContactoUseCase.ejecutar(datos);
  }
}
