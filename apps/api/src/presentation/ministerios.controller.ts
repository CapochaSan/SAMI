import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  AsignarAMinisterioUseCase,
  DesasignarDeMinisterioOutput,
  DesasignarDeMinisterioUseCase
} from "@sami/application";
import {
  AsignarAMinisterioOutput,
  AsignarAMinisterioSchema,
  CrearMinisterioSchema,
  RolSistema
} from "@sami/contracts";
import {
  DomainError,
  IMinisterioRepository,
  Ministerio,
  MinisterioFactory
} from "@sami/domain";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { MINISTERIO_REPOSITORY } from "../infrastructure/persistence/persistence.tokens";
import {
  AsignarAMinisterioSwaggerDto,
  CrearMinisterioSwaggerDto
} from "./swagger.dtos";

function serializarMinisterio(ministerio: Ministerio) {
  return {
    id: ministerio.id,
    nombre: ministerio.nombre,
    descripcion: ministerio.descripcion,
    activo: ministerio.activo,
    esSensible: ministerio.esSensible,
    titularId: ministerio.titularId,
    integrantesActivos: ministerio.integrantes
      .filter((i) => i.activa)
      .map((i) => ({
        personaId: i.personaId,
        rolEnMinisterio: i.rolEnMinisterio,
        esExcepcionAutorizada: i.esExcepcionAutorizada,
        fechaAsignacion: i.fechaAsignacion.toISOString()
      }))
  };
}

@ApiTags("Ministerios y Equipos")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("ministerios")
export class MinisteriosController {
  constructor(
    @Inject(AsignarAMinisterioUseCase)
    private readonly asignarAMinisterioUseCase: AsignarAMinisterioUseCase,
    @Inject(DesasignarDeMinisterioUseCase)
    private readonly desasignarDeMinisterioUseCase: DesasignarDeMinisterioUseCase,
    @Inject(MINISTERIO_REPOSITORY)
    private readonly ministerioRepository: IMinisterioRepository
  ) {}

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Listar ministerios activos",
    description:
      "Devuelve los ministerios activos con su indicador de sensibilidad y sus integrantes actuales."
  })
  public async listar() {
    const ministerios = await this.ministerioRepository.listarActivos();
    return {
      total: ministerios.length,
      items: ministerios.map(serializarMinisterio)
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Crear un nuevo ministerio (solo ADMIN_PASTOR)",
    description:
      "Crea un ministerio indicando si es sensible (RN-03: ministerios sensibles exigen membresía sin excepciones)."
  })
  @ApiBody({ type: CrearMinisterioSwaggerDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Ministerio creado correctamente."
  })
  public async crear(@Body() body: Record<string, unknown>) {
    const datos = validarConZod(CrearMinisterioSchema, body);

    const existente = await this.ministerioRepository.buscarPorNombre(
      datos.nombre
    );
    if (existente) {
      throw new DomainError(
        "MIEMBRO_MINISTERIO_DUPLICADO",
        `Ya existe un ministerio registrado con el nombre "${datos.nombre}".`
      );
    }

    const ministerio = MinisterioFactory.crear({
      nombre: datos.nombre,
      descripcion: datos.descripcion,
      esSensible: datos.esSensible
    });

    await this.ministerioRepository.guardar(ministerio);
    return serializarMinisterio(ministerio);
  }

  @Post(":id/asignaciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Asignar una persona a un ministerio (RN-03 + RN-04)",
    description:
      "Incorpora a una persona como Titular/Líder o Servidor de Equipo aplicando RN-03 y control de excepciones."
  })
  @ApiBody({ type: AsignarAMinisterioSwaggerDto })
  public async asignar(
    @Param("id") ministerioId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<AsignarAMinisterioOutput> {
    const datos = validarConZod(AsignarAMinisterioSchema, {
      ...body,
      ministerioId,
      actorUsuarioId: usuario.userId
    });
    return this.asignarAMinisterioUseCase.ejecutar(datos);
  }

  @Delete(":id/asignaciones/:personaId")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Baja lógica de un integrante en un ministerio (RN-04)",
    description:
      "Desactiva la asignación actual de la persona en el ministerio preservando el historial de auditoría."
  })
  public async desasignar(
    @Param("id") ministerioId: string,
    @Param("personaId") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<DesasignarDeMinisterioOutput> {
    return this.desasignarDeMinisterioUseCase.ejecutar({
      ministerioId,
      personaId,
      actorUsuarioId: usuario.userId
    });
  }
}
