import {
  BadRequestException,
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
  Put,
  Query,
  Res,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarCancionReunionDto,
  ActualizarCancionReunionSchema,
  AgregarCancionReunionDto,
  AgregarCancionReunionResponseDto,
  AgregarCancionReunionSchema,
  CopiarTurnosInputSchema,
  CopiarTurnosResultadoDto,
  CrearAsignacionTurnoDto,
  CrearAsignacionTurnoSchema,
  CrearTurnoOcurrenciaDto,
  CrearTurnoOcurrenciaSchema,
  DetalleTurnosReunionDto,
  FechaYmdSchema,
  FormatoExportacionSetlistSchema,
  MaterializarOcurrenciaDto,
  MaterializarOcurrenciaSchema,
  MiProximoTurnoItemDto,
  ModoExportacionPdfSchema,
  ReordenarSetlistDto,
  ReordenarSetlistSchema,
  ResponderTurnoDto,
  ResponderTurnoSchema,
  ReunionCancionItemDto,
  TurnoReunionItemDto
} from "@sami/contracts";
import { TurnosReunionService } from "../infrastructure/agenda/turnos-reunion.service";
import { CancioneroService } from "../infrastructure/cancionero/cancionero.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ROLES_INTERNOS_SAMI } from "../infrastructure/auth/roles-internos";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Agenda — Turnos de Servidores")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("agenda")
export class TurnosAgendaController {
  constructor(
    @Inject(TurnosReunionService)
    private readonly turnosService: TurnosReunionService,
    @Inject(CancioneroService)
    private readonly cancioneroService: CancioneroService
  ) {}

  // Rutas estáticas primero para evitar colisión con `:reunionId`
  @Get("mis-turnos")
  @ApiOperation({
    summary: "Listar próximos turnos asignados al usuario autenticado"
  })
  public async listarMisTurnos(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<MiProximoTurnoItemDto[]> {
    return this.turnosService.listarMisTurnos(usuario);
  }

  @Patch("mis-turnos/:turnoId/respuesta")
  @ApiOperation({
    summary:
      "Confirmar o informar imposibilidad de cubrir un turno propio (anti-IDOR)"
  })
  public async responderMiTurno(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("turnoId") turnoId: string,
    @Body(new ZodValidationPipe(ResponderTurnoSchema))
    body: ResponderTurnoDto
  ): Promise<MiProximoTurnoItemDto> {
    return this.turnosService.responderMiTurno(usuario, turnoId, body);
  }

  @Get("ocurrencia")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary:
      "Obtener vista completa de turnos de una ocurrencia fija (solo lectura, sin materializar)"
  })
  public async obtenerDetalleOcurrencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("cronogramaId") cronogramaId?: string,
    @Query("fecha") fecha?: string
  ): Promise<DetalleTurnosReunionDto> {
    if (!cronogramaId?.trim()) {
      throw new BadRequestException("Falta el parámetro cronogramaId.");
    }
    const fechaParsed = FechaYmdSchema.safeParse(fecha ?? "");
    if (!fechaParsed.success) {
      throw new BadRequestException(
        fechaParsed.error.issues[0]?.message ?? "Fecha inválida."
      );
    }
    return this.turnosService.obtenerDetalleOcurrencia(
      usuario,
      cronogramaId.trim(),
      fechaParsed.data
    );
  }

  @Post("ocurrencia/materializar")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Materializar de forma idempotente una ocurrencia fija con soloTurnos = true"
  })
  public async materializarOcurrencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(MaterializarOcurrenciaSchema))
    body: MaterializarOcurrenciaDto
  ): Promise<{ id: string; creada: boolean }> {
    return this.turnosService.materializarOcurrencia(
      usuario,
      body.cronogramaId,
      body.fecha
    );
  }

  @Post("ocurrencia/turnos")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Asignar un turno en una ocurrencia fija materializándola de forma transparente"
  })
  public async crearTurnoEnOcurrencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearTurnoOcurrenciaSchema))
    body: CrearTurnoOcurrenciaDto
  ): Promise<TurnoReunionItemDto> {
    return this.turnosService.crearTurnoEnOcurrencia(usuario, body);
  }

  @Get("reuniones/:reunionId/detalle-turnos")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary:
      "Obtener detalle completo de una reunión materializada o especial con grupos y cobertura"
  })
  public async obtenerDetalleReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string
  ): Promise<DetalleTurnosReunionDto> {
    return this.turnosService.obtenerDetalleReunion(usuario, reunionId);
  }

  @Get(":reunionId/turnos")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary: "Listar turnos de servidores asignados a una reunión"
  })
  public async listarTurnosReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string
  ): Promise<TurnoReunionItemDto[]> {
    return this.turnosService.listarTurnosReunion(usuario, reunionId);
  }

  @Post(":reunionId/turnos")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Asignar un servidor por rol o tarea de plantilla a una reunión (valida cupo, permisos y conflictos)"
  })
  public async crearTurno(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Body(new ZodValidationPipe(CrearAsignacionTurnoSchema))
    body: CrearAsignacionTurnoDto
  ): Promise<TurnoReunionItemDto> {
    return this.turnosService.crearTurno(usuario, reunionId, body);
  }

  @Post(":reunionId/turnos/copiar-anterior")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      "Copiar turnos de la reunión previa (opcionalmente filtrado por grupoTareasId)"
  })
  public async copiarTurnosAnterior(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Body() body?: unknown
  ): Promise<CopiarTurnosResultadoDto> {
    const parsed = CopiarTurnosInputSchema.safeParse(body ?? {});
    const grupoTareasId = parsed.success ? parsed.data.grupoTareasId : null;
    return this.turnosService.copiarTurnosDeAnterior(
      usuario,
      reunionId,
      grupoTareasId
    );
  }

  @Delete(":reunionId/turnos/:turnoId")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary: "Eliminar una asignación de turno de una reunión"
  })
  public async eliminarTurno(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("turnoId") turnoId: string
  ): Promise<{ ok: true }> {
    return this.turnosService.eliminarTurno(usuario, reunionId, turnoId);
  }

  @Post(":reunionId/grupos-turnos/:grupoId")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Sumar un grupo de tareas puntual a una reunión (ADMIN_PASTOR)"
  })
  public async agregarGrupoAReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("grupoId") grupoId: string
  ): Promise<{ ok: true }> {
    return this.turnosService.agregarGrupoAReunion(
      usuario,
      reunionId,
      grupoId
    );
  }

  @Delete(":reunionId/grupos-turnos/:grupoId")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary: "Quitar un grupo de tareas puntual de una reunión (ADMIN_PASTOR)"
  })
  public async quitarGrupoDeReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("grupoId") grupoId: string
  ): Promise<{ ok: true }> {
    return this.turnosService.quitarGrupoDeReunion(
      usuario,
      reunionId,
      grupoId
    );
  }

  // =========================================================================
  // Setlists (Canciones) por Reunión — Fase 17 (v2.12.0)
  // =========================================================================

  @Post("ocurrencia/canciones")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Agregar una canción a una ocurrencia fija (materialización perezosa soloTurnos = true)"
  })
  public async agregarCancionAOcurrencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(AgregarCancionReunionSchema))
    body: AgregarCancionReunionDto
  ): Promise<AgregarCancionReunionResponseDto> {
    return this.cancioneroService.agregarCancionAOcurrencia(usuario, body);
  }

  @Post("reuniones/:reunionId/canciones")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Agregar una canción al setlist de una reunión" })
  public async agregarCancionAReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Body(new ZodValidationPipe(AgregarCancionReunionSchema))
    body: AgregarCancionReunionDto
  ): Promise<AgregarCancionReunionResponseDto> {
    return this.cancioneroService.agregarCancionAReunion(
      usuario,
      reunionId,
      body
    );
  }

  @Put("reuniones/:reunionId/canciones/reordenar")
  @Roles(...ROLES_INTERNOS_SAMI)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reordenar las canciones del setlist de una reunión" })
  public async reordenarSetlist(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Body(new ZodValidationPipe(ReordenarSetlistSchema))
    body: ReordenarSetlistDto
  ): Promise<{ ok: true }> {
    return this.cancioneroService.reordenarSetlist(
      usuario,
      reunionId,
      body.itemIds
    );
  }

  @Patch("reuniones/:reunionId/canciones/:itemId")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary: "Actualizar tonalidad de la fecha o notas de una canción del setlist"
  })
  public async actualizarCancionReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("itemId") itemId: string,
    @Body(new ZodValidationPipe(ActualizarCancionReunionSchema))
    body: ActualizarCancionReunionDto
  ): Promise<ReunionCancionItemDto> {
    return this.cancioneroService.actualizarCancionReunion(
      usuario,
      reunionId,
      itemId,
      body
    );
  }

  @Get("reuniones/:reunionId/canciones/exportar-pdf")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary:
      "Exportar setlist de reunión en 1 PDF unido o en múltiples PDFs separados (.zip en streaming)"
  })
  public async exportarSetlist(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Res() res: {
      setHeader(name: string, value: string): unknown;
      send(body: Buffer): unknown;
    } & NodeJS.WritableStream,
    @Query("formato") formatoRaw?: string,
    @Query("modo") modoRaw?: string,
    @Query("incluirNotas") incluirNotas?: string,
    @Query("logoId") logoId?: string,
    @Query("tipografia") tipografia?: string,
    @Query("tamanoFuente") tamanoFuente?: string,
    @Query("ajustarUnaPagina") ajustarUnaPagina?: string
  ): Promise<void> {
    const formatoParsed = FormatoExportacionSetlistSchema.safeParse(
      (formatoRaw ?? "UNIDO").toUpperCase()
    );
    const formato = formatoParsed.success ? formatoParsed.data : "UNIDO";

    const modoParsed = ModoExportacionPdfSchema.safeParse(
      (modoRaw ?? "ACORDES").toUpperCase()
    );
    const modo = modoParsed.success ? modoParsed.data : "ACORDES";

    const resultado = await this.cancioneroService.exportarSetlist(
      usuario,
      reunionId,
      {
        formato,
        modo,
        incluirNotas: incluirNotas !== "false" && incluirNotas !== "0",
        logoId,
        tipografia,
        tamanoFuente,
        ajustarUnaPagina:
          ajustarUnaPagina !== "false" && ajustarUnaPagina !== "0"
      }
    );

    res.setHeader("Content-Type", resultado.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${resultado.filename.replace(/"/g, "")}"`
    );

    if ("buffer" in resultado) {
      res.send(resultado.buffer);
      return;
    }

    await new Promise<void>((resolvePromise, rejectPromise) => {
      resultado.stream.on("error", rejectPromise);
      res.on("error", rejectPromise);
      res.on("finish", () => resolvePromise());
      resultado.stream.pipe(res);
    });
  }

  @Get("reuniones/:reunionId/canciones/:itemId/exportar-pdf")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({
    summary:
      "Descargar PDF individual de una canción puntual del setlist en su tonalidad de la fecha"
  })
  public async exportarCancionSetlistPdf(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("itemId") itemId: string,
    @Res() res: {
      setHeader(name: string, value: string): unknown;
      send(body: Buffer): unknown;
    },
    @Query("modo") modoRaw?: string,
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
      await this.cancioneroService.exportarCancionSetlistPdf(
        usuario,
        reunionId,
        itemId,
        {
          modo,
          incluirNotas: incluirNotas !== "false" && incluirNotas !== "0",
          logoId,
          tipografia,
          tamanoFuente,
          ajustarUnaPagina:
            ajustarUnaPagina !== "false" && ajustarUnaPagina !== "0"
        }
      );

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${filename.replace(/"/g, "")}"`
    );
    res.send(buffer);
  }

  @Delete("reuniones/:reunionId/canciones/:itemId")
  @Roles(...ROLES_INTERNOS_SAMI)
  @ApiOperation({ summary: "Quitar una canción del setlist de una reunión" })
  public async quitarCancionReunion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string,
    @Param("itemId") itemId: string
  ): Promise<{ ok: true }> {
    return this.cancioneroService.quitarCancionReunion(
      usuario,
      reunionId,
      itemId
    );
  }
}
