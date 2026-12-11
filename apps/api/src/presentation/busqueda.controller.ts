import { Controller, Get, Inject, Query, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import { BuscarGlobalUseCase } from "@sami/application";
import {
  BusquedaGlobalQuerySchema,
  BusquedaGlobalResponseDto,
  EstadoPersonaSchema,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Búsqueda Global")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("busqueda")
export class BusquedaController {
  constructor(
    @Inject(BuscarGlobalUseCase)
    private readonly buscarGlobalUseCase: BuscarGlobalUseCase
  ) {}

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Búsqueda global difusa (Personas y Ministerios)",
    description:
      "Busca personas y ministerios tolerando acentos, mayúsculas, errores tipográficos leves y teléfonos con espacios o guiones (PostgreSQL unaccent + pg_trgm). Nunca indexa ni devuelve notas confidenciales (RN-06)."
  })
  @ApiQuery({
    name: "q",
    required: true,
    type: String,
    description: "Texto a buscar (mínimo 2 caracteres).",
    example: "Jose"
  })
  @ApiQuery({
    name: "limite",
    required: false,
    type: Number,
    description: "Máximo de resultados por grupo (1 a 20).",
    example: 10
  })
  @ApiQuery({
    name: "estado",
    required: false,
    enum: EstadoPersonaSchema.options,
    description: "Filtro opcional por estado espiritual de persona."
  })
  @ApiResponse({
    status: 200,
    description:
      "Resultados agrupados en personas y ministerios ordenados por relevancia."
  })
  public async buscar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("q") q?: string,
    @Query("limite") limite?: string,
    @Query("estado") estado?: string
  ): Promise<BusquedaGlobalResponseDto> {
    const queryValidada = validarConZod(BusquedaGlobalQuerySchema, {
      q,
      limite: limite !== undefined && limite !== "" ? limite : undefined,
      estado: estado && estado.trim().length > 0 ? estado.trim() : undefined
    });

    return this.buscarGlobalUseCase.ejecutar({
      q: queryValidada.q,
      limite: queryValidada.limite,
      estado: queryValidada.estado,
      actorUsuarioId: usuario.userId,
      actorRol: usuario.rol
    });
  }
}
