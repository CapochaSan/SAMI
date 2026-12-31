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
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CopiarTurnosResultadoDto,
  CrearAsignacionTurnoDto,
  CrearAsignacionTurnoSchema,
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
      "Asignar un servidor por rol a una reunión (detecta conflictos horarios)"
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
      "Copiar los turnos de la reunión previa del mismo ámbito en estado PENDIENTE"
  })
  public async copiarTurnosAnterior(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("reunionId") reunionId: string
  ): Promise<CopiarTurnosResultadoDto> {
    return this.turnosService.copiarTurnosDeAnterior(usuario, reunionId);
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
}
