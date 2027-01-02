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
  Res,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarCancionDto,
  ActualizarCancionSchema,
  CancionDetalleDto,
  CrearCancionDto,
  CrearCancionSchema,
  ImportarCancionesLoteDto,
  ImportarCancionesLoteResponseDto,
  ImportarCancionesLoteSchema,
  ListarCancionesResponseDto,
  ModoExportacionPdfSchema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { CancioneroService } from "../infrastructure/cancionero/cancionero.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ROLES_INTERNOS_SAMI } from "../infrastructure/auth/roles-internos";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Cancionero Congregacional")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("canciones")
export class CancionesController {
  constructor(
    @Inject(CancioneroService)
    private readonly cancioneroService: CancioneroService
  ) {}

  @Get()
  @ApiOperation({
    summary:
      "Listar y buscar canciones del repertorio congregacional (unaccent + pg_trgm)"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("q") q?: string,
    @Query("etiqueta") etiqueta?: string,
    @Query("tonalidad") tonalidad?: string,
    @Query("conAcordes") conAcordes?: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string
  ): Promise<ListarCancionesResponseDto> {
    return this.cancioneroService.listarCanciones(usuario, {
      q,
      etiqueta,
      tonalidad,
      conAcordes: conAcordes === "true" || conAcordes === "1",
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined
    });
  }

  // Rutas estáticas antes de :id para evitar colisión
  @Get("exportar-pdf")
  @ApiOperation({
    summary:
      "Exportar el cancionero completo o filtrado en PDF con portada e índice opcional"
  })
  public async exportarCancioneroPdf(
    @CurrentUser() usuario: AuthenticatedUser,
    @Res() res: {
      setHeader(name: string, value: string): unknown;
      send(body: Buffer): unknown;
    },
    @Query("modo") modoRaw?: string,
    @Query("q") q?: string,
    @Query("etiqueta") etiqueta?: string,
    @Query("tonalidad") tonalidad?: string,
    @Query("conAcordes") conAcordes?: string,
    @Query("incluirIndice") incluirIndice?: string,
    @Query("incluirNotas") incluirNotas?: string,
    @Query("logoId") logoId?: string,
    @Query("tipografia") tipografia?: string,
    @Query("tamanoFuente") tamanoFuente?: string,
    @Query("ajustarUnaPagina") ajustarUnaPagina?: string
  ): Promise<void> {
    const modoParsed = ModoExportacionPdfSchema.safeParse(
      (modoRaw ?? "ACORDES").toUpperCase()
    );
    const modo = modoParsed.success ? modoParsed.data : "ACORDES";

    const { buffer, filename } =
      await this.cancioneroService.exportarCancioneroPdf(usuario, {
        modo,
        q,
        etiqueta,
        tonalidad,
        conAcordes: conAcordes === "true" || conAcordes === "1",
        incluirIndice: incluirIndice !== "false" && incluirIndice !== "0",
        incluirNotas: incluirNotas !== "false" && incluirNotas !== "0",
        logoId,
        tipografia,
        tamanoFuente,
        ajustarUnaPagina:
          ajustarUnaPagina !== "false" && ajustarUnaPagina !== "0"
      });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/"/g, "")}"`
    );
    res.send(buffer);
  }

  @Post("importar-lote")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Importar canciones por lote (máx. 100) sin pisar acordes ni tonalidades existentes"
  })
  public async importarLote(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ImportarCancionesLoteSchema))
    body: ImportarCancionesLoteDto
  ): Promise<ImportarCancionesLoteResponseDto> {
    return this.cancioneroService.importarLote(usuario, body);
  }

  @Get(":id/exportar-pdf")
  @ApiOperation({
    summary:
      "Descargar PDF individual de una canción (con transposición opcional)"
  })
  public async exportarCancionPdf(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Res() res: {
      setHeader(name: string, value: string): unknown;
      send(body: Buffer): unknown;
    },
    @Query("modo") modoRaw?: string,
    @Query("tonalidadDestino") tonalidadDestino?: string,
    @Query("incluirNotas") incluirNotas?: string,
    @Query("logoId") logoId?: string,
    @Query("tipografia") tipografia?: string,
    @Query("tamanoFuente") tamanoFuente?: string,
    @Query("ajustarUnaPagina") ajustarUnaPagina?: string
  ): Promise<void> {
    const modoParsed = ModoExportacionPdfSchema.safeParse(
      (modoRaw ?? "ACORDES").toUpperCase()
    );
    const modo = modoParsed.success ? modoParsed.data : "ACORDES";

    const { buffer, filename } =
      await this.cancioneroService.exportarCancionIndividualPdf(usuario, id, {
        modo,
        tonalidadDestino,
        incluirNotas: incluirNotas !== "false" && incluirNotas !== "0",
        logoId,
        tipografia,
        tamanoFuente,
        ajustarUnaPagina:
          ajustarUnaPagina !== "false" && ajustarUnaPagina !== "0"
      });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/"/g, "")}"`
    );
    res.send(buffer);
  }

  @Get(":id")
  @ApiOperation({ summary: "Obtener detalle completo de una canción" })
  public async obtenerDetalle(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<CancionDetalleDto> {
    return this.cancioneroService.obtenerDetalle(usuario, id);
  }

  @Post()
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear una canción en el cancionero" })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearCancionSchema)) body: CrearCancionDto
  ): Promise<CancionDetalleDto> {
    return this.cancioneroService.crear(usuario, body);
  }

  @Patch(":id")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({ summary: "Actualizar datos, letra o acordes de una canción" })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarCancionSchema))
    body: ActualizarCancionDto
  ): Promise<CancionDetalleDto> {
    return this.cancioneroService.actualizar(usuario, id, body);
  }

  @Delete(":id")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({ summary: "Eliminar lógicamente una canción del repertorio" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ ok: true }> {
    return this.cancioneroService.eliminarLogico(usuario, id);
  }
}
