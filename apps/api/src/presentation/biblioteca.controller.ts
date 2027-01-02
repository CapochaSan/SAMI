import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  AsignarMaterialMinisterioSchema,
  CambiarVisibilidadBibliotecaSchema,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import {
  BibliotecaListResponse,
  BibliotecaService
} from "../infrastructure/biblioteca/biblioteca.service";

@ApiTags("Biblioteca General de la Iglesia")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("biblioteca")
export class BibliotecaController {
  constructor(
    @Inject(BibliotecaService)
    private readonly bibliotecaService: BibliotecaService
  ) {}

  @Get()
  @ApiOperation({
    summary:
      "Listar materiales y series visibles de la Biblioteca General + ministerios del usuario"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("alcance") alcance?: string,
    @Query("ministerioId") ministerioId?: string,
    @Query("categoria") categoria?: string,
    @Query("serieId") serieId?: string,
    @Query("q") q?: string
  ): Promise<BibliotecaListResponse> {
    return this.bibliotecaService.listarBiblioteca({
      usuario,
      alcance,
      ministerioId,
      categoria,
      serieId,
      q
    });
  }

  @Get("materiales")
  @ApiOperation({
    summary:
      "Alias de GET /biblioteca con alcance forzado a materiales públicos para el rol MIEMBRO"
  })
  public async listarMaterialesAlias(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("alcance") alcance?: string,
    @Query("ministerioId") ministerioId?: string,
    @Query("categoria") categoria?: string,
    @Query("serieId") serieId?: string,
    @Query("q") q?: string
  ): Promise<BibliotecaListResponse> {
    return this.bibliotecaService.listarBiblioteca({
      usuario,
      alcance,
      ministerioId,
      categoria,
      serieId,
      q
    });
  }

  @Post(":id/ministerios")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({
    summary: "Asignar un material (público o privado) a un ministerio sin duplicar archivo"
  })
  public async asignarMinisterio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") materialId: string,
    @Body() body: unknown
  ) {
    const parsed = AsignarMaterialMinisterioSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: parsed.error.issues[0]?.message ?? "Ministerio inválido."
      });
    }
    return this.bibliotecaService.asignarAMinisterio({
      usuario,
      materialId,
      ministerioId: parsed.data.ministerioId
    });
  }

  @Delete(":id/ministerios/:ministerioId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Quitar un material de un ministerio" })
  public async quitarMinisterio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") materialId: string,
    @Param("ministerioId") ministerioId: string
  ) {
    return this.bibliotecaService.quitarDeMinisterio({
      usuario,
      materialId,
      ministerioId
    });
  }

  @Patch(":id/visibilidad")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({
    summary: "Publicar material en Biblioteca General o devolver a privado ministerial"
  })
  public async cambiarVisibilidad(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") materialId: string,
    @Body() body: unknown
  ) {
    const parsed = CambiarVisibilidadBibliotecaSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: parsed.error.issues[0]?.message ?? "Datos de visibilidad inválidos."
      });
    }
    return this.bibliotecaService.cambiarVisibilidad({
      usuario,
      materialId,
      esPublicoIglesia: parsed.data.esPublicoIglesia,
      soloLideres: parsed.data.soloLideres
    });
  }
}
