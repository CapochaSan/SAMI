import {
  Controller,
  Get,
  Inject,
  Query,
  Res,
  UseGuards
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  ExportarReporteUseCase,
  ObtenerReportesCongregacionalesUseCase
} from "@sami/application";
import {
  ExportarReporteQuerySchema,
  ReportesCongregacionalesQuerySchema,
  ReportesCongregacionalesResponseDto,
  RolSistema
} from "@sami/contracts";

interface HttpDownloadResponse {
  setHeader(name: string, value: string): unknown;
  send(body: Buffer): unknown;
}
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Reportes y Exportación")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("reportes")
export class ReportesController {
  constructor(
    @Inject(ObtenerReportesCongregacionalesUseCase)
    private readonly obtenerReportesUseCase: ObtenerReportesCongregacionalesUseCase,
    @Inject(ExportarReporteUseCase)
    private readonly exportarReporteUseCase: ExportarReporteUseCase,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService
  ) {}

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen estadístico congregacional o por ministerio",
    description:
      "Devuelve KPIs, etapas de la congregación, evolución de los últimos 6 meses, distribución etaria y capacidad ministerial. Filtra automáticamente según el rol/permisos y permite acotar por ministerioId."
  })
  @ApiQuery({ name: "desde", required: false, type: String })
  @ApiQuery({ name: "hasta", required: false, type: String })
  @ApiQuery({ name: "ministerioId", required: false, type: String })
  @ApiResponse({
    status: 200,
    description: "Métricas agregadas generadas correctamente."
  })
  public async obtenerResumen(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("ministerioId") ministerioId?: string
  ): Promise<ReportesCongregacionalesResponseDto> {
    const query = validarConZod(ReportesCongregacionalesQuerySchema, {
      desde: desde && desde.trim().length > 0 ? desde.trim() : undefined,
      hasta: hasta && hasta.trim().length > 0 ? hasta.trim() : undefined,
      ministerioId:
        ministerioId && ministerioId.trim().length > 0
          ? ministerioId.trim()
          : undefined
    });

    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    return this.obtenerReportesUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      desde: query.desde,
      hasta: query.hasta,
      ministerioId: query.ministerioId,
      ministeriosAutorizadosIds: alcance.esAdminGlobal
        ? undefined
        : alcance.idsPermitidos,
      verTodosMinisterios: alcance.verTodosMinisterios
    });
  }

  @Get("exportar")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Exportar reporte oficial en CSV o PDF",
    description:
      "Genera descarga binaria en formato CSV (con BOM UTF-8 para Excel) o PDF institucional de Iglesia Río de Vida. Nunca incluye datos confidenciales (RN-06)."
  })
  @ApiQuery({
    name: "tipo",
    required: true,
    enum: ["directorio", "ministerios", "seguimiento", "cumpleanos"]
  })
  @ApiQuery({
    name: "formato",
    required: true,
    enum: ["csv", "pdf"]
  })
  @ApiQuery({ name: "desde", required: false, type: String })
  @ApiQuery({ name: "hasta", required: false, type: String })
  public async exportar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Res() res: HttpDownloadResponse,
    @Query("tipo") tipo?: string,
    @Query("formato") formato?: string,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string
  ): Promise<void> {
    const query = validarConZod(ExportarReporteQuerySchema, {
      tipo,
      formato,
      desde: desde && desde.trim().length > 0 ? desde.trim() : undefined,
      hasta: hasta && hasta.trim().length > 0 ? hasta.trim() : undefined
    });

    const archivo = await this.exportarReporteUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      tipo: query.tipo,
      formato: query.formato,
      desde: query.desde,
      hasta: query.hasta
    });

    res.setHeader("Content-Type", archivo.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${archivo.filename}"`
    );
    res.send(Buffer.from(archivo.buffer));
  }
}
