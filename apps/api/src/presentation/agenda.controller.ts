import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
  ActualizarCronogramaDto,
  ActualizarCronogramaSchema,
  ActualizarNotaReunionDto,
  ActualizarNotaReunionSchema,
  ActualizarReunionAgendaDto,
  ActualizarReunionAgendaSchema,
  CrearCronogramaDto,
  CrearCronogramaSchema,
  CrearNotaReunionDto,
  CrearNotaReunionSchema,
  CrearReunionAgendaDto,
  CrearReunionAgendaSchema,
  RolSistema,
  SuscribirMinisterioCronogramaDto,
  SuscribirMinisterioCronogramaSchema
} from "@sami/contracts";
import { AgendaService } from "../infrastructure/agenda/agenda.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

@ApiTags("Agenda y Cronogramas")
@ApiBearerAuth()
@Controller("agenda")
@UseGuards(JwtAuthGuard, RolesGuard, IglesiaActivaGuard)
export class AgendaController {
  constructor(
    @Inject(AgendaService) private readonly agendaService: AgendaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService
  ) {}

  private async asegurarPermisoGestionMinisterio(
    user: AuthenticatedUser,
    ministerioId?: string | null
  ): Promise<void> {
    if (!ministerioId) return;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(user);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "No tenés permisos de gestión sobre el ministerio seleccionado."
      });
    }
  }

  private asegurarIglesia(user: AuthenticatedUser): string {
    if (!user.iglesiaId) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Tu usuario todavía no está vinculado a una iglesia activa."
      });
    }
    return user.iglesiaId;
  }

  @Get("calendario")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Obtener calendario expandido (cronogramas regulares, servicios generales suscriptos, reuniones de equipo, excepciones y suspensiones)"
  })
  public async obtenerCalendario(
    @CurrentUser() user: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("ministerioId") ministerioId?: string
  ) {
    return this.agendaService.obtenerCalendario({
      iglesiaId: this.asegurarIglesia(user),
      desde,
      hasta,
      ministerioId
    });
  }

  @Post("cronogramas")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Crear horario fijo semanal o mensual (para la Iglesia General o un Ministerio)"
  })
  public async crearCronograma(
    @Body(new ZodValidationPipe(CrearCronogramaSchema))
    body: CrearCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    return this.agendaService.crearCronograma({
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorRol: user.rol,
      datos: body
    });
  }

  @Patch("cronogramas/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Modificar horario fijo recurrente" })
  public async actualizarCronograma(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarCronogramaSchema))
    body: ActualizarCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.actualizarCronograma({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol,
      datos: body
    });
  }

  @Delete("cronogramas/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Desactivar horario fijo recurrente" })
  public async eliminarCronograma(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.eliminarCronograma({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol
    });
  }

  @Post("cronogramas/:id/suscripciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Suscribir un ministerio a una reunión general de la iglesia"
  })
  public async suscribirMinisterio(
    @Param("id") cronogramaId: string,
    @Body(new ZodValidationPipe(SuscribirMinisterioCronogramaSchema))
    body: SuscribirMinisterioCronogramaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    return this.agendaService.suscribirMinisterio({
      cronogramaId,
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      datos: body
    });
  }

  @Delete("cronogramas/:id/suscripciones/:ministerioId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Quitar la suscripción de un ministerio a una reunión general"
  })
  public async desuscribirMinisterio(
    @Param("id") cronogramaId: string,
    @Param("ministerioId") ministerioId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, ministerioId);
    return this.agendaService.desuscribirMinisterio({
      cronogramaId,
      ministerioId,
      iglesiaId: this.asegurarIglesia(user)
    });
  }

  @Post("reuniones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Crear reunión de equipo, actividad especial, reprogramación o suspensión (puntual o global)"
  })
  public async crearReunion(
    @Body(new ZodValidationPipe(CrearReunionAgendaSchema))
    body: CrearReunionAgendaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    await this.asegurarPermisoGestionMinisterio(user, body.ministerioId);
    return this.agendaService.crearReunion({
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorRol: user.rol,
      datos: body
    });
  }

  @Patch("reuniones/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Reprogramar fecha/hora, cancelar o editar una reunión o evento"
  })
  public async actualizarReunion(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarReunionAgendaSchema))
    body: ActualizarReunionAgendaDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.actualizarReunion({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol,
      datos: body
    });
  }

  @Delete("reuniones/:id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una reunión o excepción de la agenda" })
  public async eliminarReunion(
    @Param("id") id: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.eliminarReunion({
      id,
      iglesiaId: this.asegurarIglesia(user),
      actorRol: user.rol
    });
  }

  @Post("reuniones/:id/notas")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Agregar una nota / acta a una reunión de equipo" })
  public async agregarNota(
    @Param("id") reunionId: string,
    @Body(new ZodValidationPipe(CrearNotaReunionSchema))
    body: CrearNotaReunionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.agregarNota({
      reunionId,
      iglesiaId: this.asegurarIglesia(user),
      actorId: user.userId,
      actorEmail: user.email,
      datos: body
    });
  }

  @Patch("notas/:notaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Modificar una nota de reunión de equipo" })
  public async actualizarNota(
    @Param("notaId") notaId: string,
    @Body(new ZodValidationPipe(ActualizarNotaReunionSchema))
    body: ActualizarNotaReunionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.actualizarNota({
      notaId,
      iglesiaId: this.asegurarIglesia(user),
      datos: body
    });
  }

  @Delete("notas/:notaId")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una nota de reunión de equipo" })
  public async eliminarNota(
    @Param("notaId") notaId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.agendaService.eliminarNota({
      notaId,
      iglesiaId: this.asegurarIglesia(user)
    });
  }
}
