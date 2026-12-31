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
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CopiarTurnosInputSchema,
  CopiarTurnosResultadoDto,
  CrearAsignacionTurnoDto,
  CrearAsignacionTurnoSchema,
  CrearTurnoOcurrenciaDto,
  CrearTurnoOcurrenciaSchema,
  DetalleTurnosReunionDto,
  FechaYmdSchema,
  MaterializarOcurrenciaDto,
  MaterializarOcurrenciaSchema,
  MiProximoTurnoItemDto,
  ResponderTurnoDto,
  ResponderTurnoSchema,
  TurnoReunionItemDto
} from "@sami/contracts";
import { TurnosReunionService } from "../infrastructure/agenda/turnos-reunion.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Agenda — Turnos de Servidores")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("agenda")
export class TurnosAgendaController {
  constructor(
    @Inject(TurnosReunionService)
    private readonly turnosService: TurnosReunionService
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
}
