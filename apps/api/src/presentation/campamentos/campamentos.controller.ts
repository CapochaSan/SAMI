import {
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
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ClonarEstructuraCampamentoUseCase,
  EquipoInvitacionesCampamentoUseCases,
  GestionCampamentosUseCases
} from "@sami/application";
import {
  ActualizarCampamentoInputDto,
  ActualizarCampamentoSchema,
  ActualizarEmergenciaCampamentoInputDto,
  ActualizarEmergenciaCampamentoSchema,
  ActualizarEquipoCampamentoInputDto,
  ActualizarEquipoCampamentoSchema,
  AsignarEquipoCampamentoInputDto,
  AsignarEquipoCampamentoSchema,
  CambiarEstadoCampamentoInputDto,
  CambiarEstadoCampamentoSchema,
  ClonarEstructuraCampamentoInputDto,
  ClonarEstructuraCampamentoSchema,
  CrearCampamentoInputDto,
  CrearCampamentoSchema,
  CrearInvitacionExternaCampamentoInputDto,
  CrearInvitacionExternaCampamentoSchema,
  RolSistema
} from "@sami/contracts";
import {
  CampamentoAccesoGuard,
  RolesCampamento
} from "../../infrastructure/auth/campamento-acceso.guard";
import { CurrentUser } from "../../infrastructure/auth/current-user.decorator";
import { JwtAuthGuard } from "../../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../../infrastructure/auth/jwt.strategy";
import { ZodValidationPipe } from "../../infrastructure/http/zod-validation.pipe";

function esAdminDeIglesia(user: AuthenticatedUser): boolean {
  return (
    user.estadoVinculacion === "ACTIVO_EN_IGLESIA" &&
    Boolean(user.iglesiaId) &&
    (user.rol === RolSistema.ADMIN_PASTOR || user.esSuperAdmin === true)
  );
}

@ApiTags("Campamentos")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("campamentos")
export class CampamentosController {
  constructor(
    @Inject(GestionCampamentosUseCases)
    private readonly gestionUseCases: GestionCampamentosUseCases,
    @Inject(EquipoInvitacionesCampamentoUseCases)
    private readonly equipoUseCases: EquipoInvitacionesCampamentoUseCases,
    @Inject(ClonarEstructuraCampamentoUseCase)
    private readonly clonarUseCase: ClonarEstructuraCampamentoUseCase
  ) {}

  @Get()
  @ApiOperation({ summary: "Listar campamentos accesibles para el usuario actual" })
  public listar(@CurrentUser() user: AuthenticatedUser) {
    return this.gestionUseCases.listar({
      usuarioId: user.userId,
      iglesiaId: user.iglesiaId ?? null,
      accesoTotal: esAdminDeIglesia(user)
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Crear un nuevo campamento (ADMIN_PASTOR / Super-Admin)" })
  public crear(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearCampamentoSchema))
    body: CrearCampamentoInputDto
  ) {
    if (!esAdminDeIglesia(user) || !user.iglesiaId) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Solo un administrador activo de la iglesia puede crear campamentos."
      });
    }
    return this.gestionUseCases.crear({
      iglesiaId: user.iglesiaId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Post(":campamentoId/clonar")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      "Clonar estructura reutilizable de un campamento previo (sin inscriptos, pagos ni caja)"
  })
  public clonar(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ClonarEstructuraCampamentoSchema))
    body: ClonarEstructuraCampamentoInputDto
  ) {
    return this.clonarUseCase.ejecutar({
      campamentoOrigenId: campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Get(":campamentoId")
  @UseGuards(CampamentoAccesoGuard)
  @ApiOperation({ summary: "Obtener detalle de un campamento" })
  public obtener(@Param("campamentoId") campamentoId: string) {
    return this.gestionUseCases.obtenerPorId(campamentoId);
  }

  @Patch(":campamentoId")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Actualizar configuración general del campamento" })
  public actualizar(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarCampamentoSchema))
    body: ActualizarCampamentoInputDto
  ) {
    return this.gestionUseCases.actualizar({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Patch(":campamentoId/estado")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Cambiar el estado del ciclo de vida del campamento" })
  public cambiarEstado(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CambiarEstadoCampamentoSchema))
    body: CambiarEstadoCampamentoInputDto
  ) {
    return this.gestionUseCases.cambiarEstado({
      campamentoId,
      actorUsuarioId: user.userId,
      estado: body.estado
    });
  }

  @Delete(":campamentoId")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Eliminar un campamento (solo administrador de iglesia)" })
  public eliminar(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    if (!esAdminDeIglesia(user)) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Solo un administrador de la iglesia puede eliminar un campamento."
      });
    }
    return this.gestionUseCases.eliminar({
      campamentoId,
      actorUsuarioId: user.userId
    });
  }

  @Get(":campamentoId/emergencia")
  @UseGuards(CampamentoAccesoGuard)
  @ApiOperation({ summary: "Obtener información de emergencia del campamento" })
  public obtenerEmergencia(@Param("campamentoId") campamentoId: string) {
    return this.gestionUseCases.obtenerEmergencia(campamentoId);
  }

  @Patch(":campamentoId/emergencia")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO", "LOGISTICA", "MEDICO")
  @ApiOperation({ summary: "Actualizar información de emergencia y hospitales" })
  public actualizarEmergencia(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarEmergenciaCampamentoSchema))
    body: ActualizarEmergenciaCampamentoInputDto
  ) {
    return this.gestionUseCases.actualizarEmergencia({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Get(":campamentoId/equipo")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Listar equipo/staff asignado al campamento" })
  public listarEquipo(@Param("campamentoId") campamentoId: string) {
    return this.equipoUseCases.listarEquipo(campamentoId);
  }

  @Post(":campamentoId/equipo")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Asignar o actualizar un usuario en el equipo del campamento" })
  public asignarEquipo(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(AsignarEquipoCampamentoSchema))
    body: AsignarEquipoCampamentoInputDto
  ) {
    return this.equipoUseCases.asignarMiembro({
      campamentoId,
      usuarioId: body.usuarioId,
      rolCampamento: body.rolCampamento,
      activo: body.activo,
      actorUsuarioId: user.userId
    });
  }

  @Patch(":campamentoId/equipo/:usuarioId")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Actualizar rol o estado de un integrante del equipo" })
  public actualizarEquipo(
    @Param("campamentoId") campamentoId: string,
    @Param("usuarioId") usuarioId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarEquipoCampamentoSchema))
    body: ActualizarEquipoCampamentoInputDto
  ) {
    return this.equipoUseCases.actualizarMiembro({
      campamentoId,
      usuarioId,
      rolCampamento: body.rolCampamento,
      activo: body.activo,
      actorUsuarioId: user.userId
    });
  }

  @Delete(":campamentoId/equipo/:usuarioId")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Quitar un integrante del equipo del campamento" })
  public quitarEquipo(
    @Param("campamentoId") campamentoId: string,
    @Param("usuarioId") usuarioId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.equipoUseCases.quitarMiembro({
      campamentoId,
      usuarioId,
      actorUsuarioId: user.userId
    });
  }

  @Get(":campamentoId/invitaciones-externas")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Listar invitaciones externas emitidas para el campamento" })
  public listarInvitaciones(@Param("campamentoId") campamentoId: string) {
    return this.equipoUseCases.listarInvitaciones(campamentoId);
  }

  @Post(":campamentoId/invitaciones-externas")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: "Emitir una invitación externa de un solo uso" })
  public crearInvitacion(
    @Param("campamentoId") campamentoId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearInvitacionExternaCampamentoSchema))
    body: CrearInvitacionExternaCampamentoInputDto
  ) {
    return this.equipoUseCases.crearInvitacionExterna({
      campamentoId,
      actorUsuarioId: user.userId,
      datos: body
    });
  }

  @Delete(":campamentoId/invitaciones-externas/:invitacionId")
  @UseGuards(CampamentoAccesoGuard)
  @RolesCampamento("ADMIN_CAMPAMENTO")
  @ApiOperation({ summary: "Revocar una invitación externa pendiente" })
  public revocarInvitacion(
    @Param("campamentoId") campamentoId: string,
    @Param("invitacionId") invitacionId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.equipoUseCases.revocarInvitacion({
      campamentoId,
      invitacionId,
      actorUsuarioId: user.userId
    });
  }
}
