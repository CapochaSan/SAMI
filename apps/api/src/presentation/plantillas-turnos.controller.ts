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
  Put,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarGrupoTareasTurnoDto,
  ActualizarGrupoTareasTurnoSchema,
  ActualizarTareaTurnoPlantillaDto,
  ActualizarTareaTurnoPlantillaSchema,
  ConfigurarTareasRutinaDto,
  ConfigurarTareasRutinaSchema,
  CrearGrupoTareasTurnoDto,
  CrearGrupoTareasTurnoSchema,
  CrearTareaTurnoPlantillaDto,
  CrearTareaTurnoPlantillaSchema,
  GrupoTareasTurnoDto,
  SuscribirGruposCronogramaDto,
  SuscribirGruposCronogramaSchema,
  TareaTurnoPlantillaDto
} from "@sami/contracts";
import { PlantillasTurnosService } from "../infrastructure/agenda/plantillas-turnos.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ROLES_INTERNOS_SAMI } from "../infrastructure/auth/roles-internos";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Agenda — Plantillas de Turnos")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Roles(...ROLES_INTERNOS_SAMI)
@Controller("agenda")
export class PlantillasTurnosController {
  constructor(
    @Inject(PlantillasTurnosService)
    private readonly plantillasService: PlantillasTurnosService
  ) {}

  @Get("plantillas-turnos")
  @ApiOperation({
    summary:
      "Listar grupos de tareas repetitivas de turnos y permisos del usuario actual"
  })
  public async listarPlantillas(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<GrupoTareasTurnoDto[]> {
    return this.plantillasService.listarPlantillas(usuario);
  }

  @Post("plantillas-turnos/grupos")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Crear un grupo de tareas de turnos (solo ADMIN_PASTOR)"
  })
  public async crearGrupo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearGrupoTareasTurnoSchema))
    body: CrearGrupoTareasTurnoDto
  ): Promise<GrupoTareasTurnoDto> {
    return this.plantillasService.crearGrupo(usuario, body);
  }

  @Patch("plantillas-turnos/grupos/:grupoId")
  @ApiOperation({ summary: "Actualizar un grupo de tareas de turnos" })
  public async actualizarGrupo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("grupoId") grupoId: string,
    @Body(new ZodValidationPipe(ActualizarGrupoTareasTurnoSchema))
    body: ActualizarGrupoTareasTurnoDto
  ): Promise<GrupoTareasTurnoDto> {
    return this.plantillasService.actualizarGrupo(usuario, grupoId, body);
  }

  @Delete("plantillas-turnos/grupos/:grupoId")
  @ApiOperation({
    summary: "Desactivar un grupo de tareas de turnos (solo ADMIN_PASTOR)"
  })
  public async eliminarGrupo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("grupoId") grupoId: string
  ): Promise<{ ok: true }> {
    return this.plantillasService.eliminarGrupo(usuario, grupoId);
  }

  @Post("plantillas-turnos/grupos/:grupoId/tareas")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Agregar tarea repetitiva a un grupo (ADMIN_PASTOR o líder del ministerio dueño)"
  })
  public async crearTarea(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("grupoId") grupoId: string,
    @Body(new ZodValidationPipe(CrearTareaTurnoPlantillaSchema))
    body: CrearTareaTurnoPlantillaDto
  ): Promise<TareaTurnoPlantillaDto> {
    return this.plantillasService.crearTarea(usuario, grupoId, body);
  }

  @Patch("plantillas-turnos/grupos/:grupoId/tareas/:tareaId")
  @ApiOperation({ summary: "Editar nombre, cupo u orden de una tarea" })
  public async actualizarTarea(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("grupoId") grupoId: string,
    @Param("tareaId") tareaId: string,
    @Body(new ZodValidationPipe(ActualizarTareaTurnoPlantillaSchema))
    body: ActualizarTareaTurnoPlantillaDto
  ): Promise<TareaTurnoPlantillaDto> {
    return this.plantillasService.actualizarTarea(
      usuario,
      grupoId,
      tareaId,
      body
    );
  }

  @Delete("plantillas-turnos/grupos/:grupoId/tareas/:tareaId")
  @ApiOperation({ summary: "Desactivar lógicamente una tarea repetitiva" })
  public async eliminarTarea(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("grupoId") grupoId: string,
    @Param("tareaId") tareaId: string
  ): Promise<{ ok: true }> {
    return this.plantillasService.eliminarTarea(usuario, grupoId, tareaId);
  }

  @Put("cronogramas/:cronogramaId/grupos-turnos")
  @ApiOperation({
    summary:
      "Suscribir atómicamente grupos de tareas por defecto a una rutina fija (ADMIN_PASTOR)"
  })
  public async suscribirGruposCronograma(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("cronogramaId") cronogramaId: string,
    @Body(new ZodValidationPipe(SuscribirGruposCronogramaSchema))
    body: SuscribirGruposCronogramaDto
  ): Promise<{ cronogramaId: string; grupoTareasIds: string[] }> {
    return this.plantillasService.suscribirGruposCronograma(
      usuario,
      cronogramaId,
      body.grupoTareasIds
    );
  }

  @Put("cronogramas/:cronogramaId/grupos-turnos/:grupoId/tareas-config")
  @ApiOperation({
    summary:
      "Personalizar qué tareas y cupos aplican a un grupo dentro de una rutina fija (ADMIN_PASTOR o líder del ministerio dueño)"
  })
  public async configurarTareasRutina(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("cronogramaId") cronogramaId: string,
    @Param("grupoId") grupoId: string,
    @Body(new ZodValidationPipe(ConfigurarTareasRutinaSchema))
    body: ConfigurarTareasRutinaDto
  ) {
    return this.plantillasService.configurarTareasRutina(
      usuario,
      cronogramaId,
      grupoId,
      body
    );
  }
}
