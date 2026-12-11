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
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  AsignarAMinisterioUseCase,
  AsignarIntegrantesMasivoUseCase,
  DesasignarDeMinisterioOutput,
  DesasignarDeMinisterioUseCase,
  ObtenerDetalleMinisterioUseCase
} from "@sami/application";
import {
  ActualizarMinisterioSchema,
  AsignacionMasivaMinisterioOutput,
  AsignacionMasivaMinisterioSchema,
  AsignarAMinisterioOutput,
  AsignarAMinisterioSchema,
  CrearMinisterioSchema,
  DetalleMinisterioOutput,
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
    colorAcento: ministerio.colorAcento,
    logoUrl: ministerio.logoUrl,
    titularId: ministerio.titularId,
    titularesIds: ministerio.titularesIds,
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
    @Inject(AsignarIntegrantesMasivoUseCase)
    private readonly asignarIntegrantesMasivoUseCase: AsignarIntegrantesMasivoUseCase,
    @Inject(DesasignarDeMinisterioUseCase)
    private readonly desasignarDeMinisterioUseCase: DesasignarDeMinisterioUseCase,
    @Inject(ObtenerDetalleMinisterioUseCase)
    private readonly obtenerDetalleMinisterioUseCase: ObtenerDetalleMinisterioUseCase,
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
      "Devuelve los ministerios activos con su indicador de sensibilidad y sus integrantes actuales en 3 niveles."
  })
  public async listar() {
    const ministerios = await this.ministerioRepository.listarActivos();
    return {
      total: ministerios.length,
      items: ministerios.map(serializarMinisterio)
    };
  }

  @Get(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Obtener portal de detalle de un ministerio",
    description:
      "Devuelve KPIs, listado separado en Titulares/Líderes, Servidores/Colaboradores y Asistentes, y cumpleaños del mes."
  })
  public async obtenerDetalle(
    @Param("id") ministerioId: string
  ): Promise<DetalleMinisterioOutput> {
    return this.obtenerDetalleMinisterioUseCase.ejecutar({ ministerioId });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Crear un nuevo ministerio (solo ADMIN_PASTOR)",
    description:
      "Crea un ministerio indicando si es sensible (RN-03: ministerios sensibles exigen membresía sin excepciones para líderes y servidores)."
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
    ministerio.actualizarInformacion({
      colorAcento: datos.colorAcento,
      logoUrl: datos.logoUrl
    });

    await this.ministerioRepository.guardar(ministerio);
    return serializarMinisterio(ministerio);
  }

  @Patch(":id")
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Editar información básica de un ministerio (solo ADMIN_PASTOR)",
    description:
      "Permite actualizar nombre, descripción y sensibilidad (RN-03) de un ministerio."
  })
  public async actualizar(
    @Param("id") ministerioId: string,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(ActualizarMinisterioSchema, body);
    const ministerio =
      await this.ministerioRepository.buscarPorId(ministerioId);
    if (!ministerio) {
      throw new DomainError(
        "MINISTERIO_NO_ENCONTRADO",
        "No se encontró el ministerio solicitado."
      );
    }

    if (
      datos.nombre &&
      datos.nombre.toLowerCase() !== ministerio.nombre.toLowerCase()
    ) {
      const duplicado = await this.ministerioRepository.buscarPorNombre(
        datos.nombre
      );
      if (duplicado && duplicado.id !== ministerio.id) {
        throw new DomainError(
          "MIEMBRO_MINISTERIO_DUPLICADO",
          `Ya existe otro ministerio con el nombre "${datos.nombre}".`
        );
      }
    }

    ministerio.actualizarInformacion(datos);
    await this.ministerioRepository.guardar(ministerio);
    return serializarMinisterio(ministerio);
  }

  @Post(":id/asignaciones")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Asignar una persona a un ministerio (RN-03 + RN-04)",
    description:
      "Incorpora a una persona como Titular/Líder, Servidor/Colaborador o Asistente del Ministerio aplicando RN-03."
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

  @Post(":id/asignaciones-masivas")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Asignación masiva de integrantes a un ministerio (RN-03 + RN-04)",
    description:
      "Incorpora múltiples personas seleccionadas en un rol (Titular/Líder, Servidor/Colaborador o Asistente) dentro de IUnitOfWork, informando asignados y omitidos por RN-03."
  })
  public async asignarMasivo(
    @Param("id") ministerioId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<AsignacionMasivaMinisterioOutput> {
    const datos = validarConZod(AsignacionMasivaMinisterioSchema, {
      ...body,
      ministerioId,
      actorUsuarioId: usuario.userId
    });
    return this.asignarIntegrantesMasivoUseCase.ejecutar(datos);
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
