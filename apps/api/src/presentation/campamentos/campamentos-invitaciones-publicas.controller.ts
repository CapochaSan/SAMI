import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { EquipoInvitacionesCampamentoUseCases } from "@sami/application";
import {
  AceptarInvitacionExternaCampamentoInputDto,
  AceptarInvitacionExternaCampamentoSchema,
  AuthResponseDto,
  InvitacionExternaPublicaDto
} from "@sami/contracts";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

/**
 * Endpoints públicos de invitación externa a campamentos.
 * IMPORTANTE: debe registrarse ANTES de `CampamentosController` en `CampamentosModule`
 * para que NestJS/Express resuelva `/campamentos/invitaciones/:token` antes de `/campamentos/:campamentoId`.
 */
@ApiTags("Campamentos — Invitaciones Externas Públicas")
@Controller("campamentos/invitaciones")
export class CampamentosInvitacionesPublicasController {
  constructor(
    @Inject(EquipoInvitacionesCampamentoUseCases)
    private readonly equipoUseCases: EquipoInvitacionesCampamentoUseCases
  ) {}

  @Get(":token")
  @ApiOperation({ summary: "Consultar información pública de una invitación externa" })
  public obtenerPorToken(
    @Param("token") token: string
  ): Promise<InvitacionExternaPublicaDto> {
    return this.equipoUseCases.obtenerInvitacionPublica(token);
  }

  @Post(":token/aceptar")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Aceptar invitación externa y crear/vincular cuenta SOLO_CAMPAMENTO"
  })
  public aceptar(
    @Param("token") token: string,
    @Body(new ZodValidationPipe(AceptarInvitacionExternaCampamentoSchema.omit({ token: true })))
    body: Omit<AceptarInvitacionExternaCampamentoInputDto, "token">
  ): Promise<AuthResponseDto> {
    return this.equipoUseCases.aceptarInvitacion({
      token,
      datos: { ...body, token }
    });
  }
}
