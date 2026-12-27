import {
  Body,
  Controller,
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
import { InscripcionesCampamentoUseCases } from "@sami/application";
import {
  ActualizarHabitacionInscripcionInputDto,
  ActualizarHabitacionInscripcionSchema,
  ActualizarIdentidadInscripcionInputDto,
  ActualizarIdentidadInscripcionSchema,
  ActualizarInscripcionCampamentoInputDto,
  ActualizarInscripcionCampamentoSchema,
  ActualizarSaludInscripcionInputDto,
  ActualizarSaludInscripcionSchema,
  CrearInscripcionFlexibleInputDto,
  CrearInscripcionFlexibleSchema,
  ImportarInscripcionesLoteInputDto,
  ImportarInscripcionesLoteSchema
} from "@sami/contracts";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { CurrentUser } from "../../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

@ApiTags("Campamentos — Inscripciones")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, CampamentoAccesoGuard)
@Controller("campamentos/:campamentoId")
export class CampamentosInscripcionesController {
  constructor(
    @Inject(InscripcionesCampamentoUseCases)
    private readonly useCases: InscripcionesCampamentoUseCases
  ) {}

  @Get("personas-disponibles")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @ApiOperation({
    summary: "Buscar personas de SAMI para inscribir (con sugerencia médica previa)"
  })
  public buscarPersonasDisponibles(
    @Param("campamentoId") campamentoId: string,
    @Query("q") q?: string
  ) {
    return this.useCases.buscarPersonasDisponibles(campamentoId, q);
  }

  @Get("inscripciones")
  @ApiOperation({ summary: "Listar inscripciones del campamento" })
  public listar(@Param("campamentoId") campamentoId: string) {
    return this.useCases.listar(campamentoId);
  }

  @Post("inscripciones")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Inscribir persona existente o crear nueva e inscribir" })
  public crear(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearInscripcionFlexibleSchema))
    body: CrearInscripcionFlexibleInputDto
  ) {
    return this.useCases.crear({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Post("inscripciones/importar")
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Importar lote de inscripciones con matching idempotente" })
  public importarLote(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ImportarInscripcionesLoteSchema))
    body: ImportarInscripcionesLoteInputDto
  ) {
    return this.useCases.importarLote({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("inscripciones/:inscripcionId")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE", "LOGISTICA", "PIEZAS")
  @ApiOperation({ summary: "Actualizar datos operativos de una inscripción" })
  public actualizar(
    @Param("campamentoId") campamentoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarInscripcionCampamentoSchema))
    body: ActualizarInscripcionCampamentoInputDto
  ) {
    return this.useCases.actualizar({
      campamentoId,
      inscripcionId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("inscripciones/:inscripcionId/identidad")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PROFE")
  @ApiOperation({
    summary: "Actualizar datos personales en Persona (protege teléfono personal y audita)"
  })
  public actualizarIdentidad(
    @Param("campamentoId") campamentoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarIdentidadInscripcionSchema))
    body: ActualizarIdentidadInscripcionInputDto
  ) {
    return this.useCases.actualizarIdentidad({
      campamentoId,
      inscripcionId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("inscripciones/:inscripcionId/salud")
  @RolesCampamento("ADMIN_CAMPAMENTO", "MEDICO", "COCINA", "PROFE")
  @ApiOperation({ summary: "Actualizar ficha médica y restricciones alimentarias" })
  public actualizarSalud(
    @Param("campamentoId") campamentoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarSaludInscripcionSchema))
    body: ActualizarSaludInscripcionInputDto
  ) {
    return this.useCases.actualizarSalud({
      campamentoId,
      inscripcionId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch("inscripciones/:inscripcionId/habitacion")
  @RolesCampamento("ADMIN_CAMPAMENTO", "PIEZAS", "LOGISTICA")
  @ApiOperation({ summary: "Asignar o cambiar habitación de un participante" })
  public actualizarHabitacion(
    @Param("campamentoId") campamentoId: string,
    @Param("inscripcionId") inscripcionId: string,
    @Body(new ZodValidationPipe(ActualizarHabitacionInscripcionSchema))
    body: ActualizarHabitacionInscripcionInputDto
  ) {
    return this.useCases.actualizarHabitacion({
      campamentoId,
      inscripcionId,
      datos: body
    });
  }
}
