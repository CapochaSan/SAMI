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
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags
} from "@nestjs/swagger";
import { MapaPredioCampamentoUseCases } from "@sami/application";
import {
  ActualizarPinMapaInputDto,
  ActualizarPinMapaSchema,
  CrearPinMapaInputDto,
  CrearPinMapaSchema,
  ActualizarLienzoMapaInputDto,
  ActualizarLienzoMapaSchema
} from "@sami/contracts";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { CurrentUser } from "../../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../../infrastructure/auth/jwt.strategy";
import {
  ArchivoMapaSubido,
  MAX_MAPA_IMAGEN_BYTES,
  validarArchivoImagenMapa
} from "../../infrastructure/campamentos/campamento-mapa-storage.adapter";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

@ApiTags("Campamentos — Mapa del Predio")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CampamentoAccesoGuard)
@Controller("campamentos/:campamentoId/mapa")
export class CampamentosMapaController {
  constructor(
    @Inject(MapaPredioCampamentoUseCases)
    private readonly useCases: MapaPredioCampamentoUseCases
  ) {}

  @Get()
  @ApiOperation({
    summary: "Obtener plano del predio (imagen o lienzo SVG) y pines con ocupación en vivo"
  })
  public obtener(@Param("campamentoId") campamentoId: string) {
    return this.useCases.obtenerMapa(campamentoId);
  }

  @Patch("lienzo")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({
    summary: "Guardar modo de mapa (IMAGEN/LIENZO), elementos SVG y configuración de grilla"
  })
  public actualizarLienzo(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarLienzoMapaSchema))
    body: ActualizarLienzoMapaInputDto
  ) {
    return this.useCases.actualizarLienzo({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Post("imagen")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @UseInterceptors(
    FileInterceptor("archivo", {
      limits: { fileSize: MAX_MAPA_IMAGEN_BYTES }
    })
  )
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        archivo: { type: "string", format: "binary" }
      },
      required: ["archivo"]
    }
  })
  @ApiOperation({
    summary: "Subir o reemplazar la imagen del plano del predio (PNG/JPG/WebP <= 8 MB)"
  })
  public subirImagen(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() archivo?: ArchivoMapaSubido
  ) {
    const validada = validarArchivoImagenMapa(archivo);
    return this.useCases.subirImagen({
      campamentoId,
      actorUsuarioId: user.userId,
      buffer: validada.buffer,
      contentType: validada.contentType,
      extension: validada.extension
    });
  }

  @Delete("imagen")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({
    summary: "Eliminar la imagen del mapa (opcionalmente también los pines)"
  })
  public eliminarImagen(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query("limpiarPines") limpiarPines?: string
  ) {
    return this.useCases.eliminarImagen({
      campamentoId,
      actorUsuarioId: user.userId,
      limpiarPines: limpiarPines === "true" || limpiarPines === "1"
    });
  }

  @Post("pines")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear un pin en el mapa del predio" })
  public crearPin(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearPinMapaSchema))
    body: CrearPinMapaInputDto
  ) {
    return this.useCases.crearPin({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("pines/:pinId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Editar o mover un pin en el mapa del predio" })
  public actualizarPin(
    @Param("campamentoId") campamentoId: string,
    @Param("pinId") pinId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarPinMapaSchema))
    body: ActualizarPinMapaInputDto
  ) {
    return this.useCases.actualizarPin({
      campamentoId,
      pinId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Delete("pines/:pinId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA")
  @ApiOperation({ summary: "Eliminar un pin del mapa del predio" })
  public eliminarPin(
    @Param("campamentoId") campamentoId: string,
    @Param("pinId") pinId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.useCases.eliminarPin({
      campamentoId,
      pinId,
      actorUsuarioId: user.userId
    });
  }
}
