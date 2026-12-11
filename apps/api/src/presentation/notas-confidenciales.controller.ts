import {
  Body,
  Controller,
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
  CompartirNotaPastoralUseCase,
  ConsultarAuditoriaNotaConfidencialUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  ListarNotasConfidencialesUsuarioUseCase,
  RevocarAccesoNotaPastoralUseCase
} from "@sami/application";
import {
  AuditoriaConfidencialItemDto,
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  ConsultarNotasConfidencialesPersonaSchema,
  CrearNotaConfidencialOutput,
  CrearNotaConfidencialSchema,
  ListarNotasConfidencialesUsuarioOutput,
  RevocarAccesoNotaPastoralOutput,
  RevocarAccesoNotaPastoralSchema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import {
  CompartirNotaSwaggerDto,
  CrearNotaConfidencialSwaggerDto,
  RevocarAccesoNotaSwaggerDto
} from "./swagger.dtos";

@ApiTags("Confidencialidad y Secreto Pastoral (RN-06)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("notas-confidenciales")
export class NotasConfidencialesController {
  constructor(
    @Inject(CrearNotaPastoralConfidencialUseCase)
    private readonly crearNotaUseCase: CrearNotaPastoralConfidencialUseCase,
    @Inject(ConsultarNotasConfidencialesPersonaUseCase)
    private readonly consultarNotasUseCase: ConsultarNotasConfidencialesPersonaUseCase,
    @Inject(ListarNotasConfidencialesUsuarioUseCase)
    private readonly listarNotasUsuarioUseCase: ListarNotasConfidencialesUsuarioUseCase,
    @Inject(ConsultarAuditoriaNotaConfidencialUseCase)
    private readonly consultarAuditoriaUseCase: ConsultarAuditoriaNotaConfidencialUseCase,
    @Inject(CompartirNotaPastoralUseCase)
    private readonly compartirNotaUseCase: CompartirNotaPastoralUseCase,
    @Inject(RevocarAccesoNotaPastoralUseCase)
    private readonly revocarAccesoUseCase: RevocarAccesoNotaPastoralUseCase
  ) {}

  @Get("mias")
  @ApiOperation({
    summary: "Listar mis notas confidenciales y las compartidas conmigo",
    description:
      "Devuelve separadas en misNotas y compartidasConmigo únicamente las notas autorizadas por propiedad o ACL activa."
  })
  public async listarMias(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<ListarNotasConfidencialesUsuarioOutput> {
    return this.listarNotasUsuarioUseCase.ejecutar({
      solicitanteUsuarioId: usuario.userId
    });
  }

  @Get(":id/auditoria")
  @ApiOperation({
    summary: "Consultar auditoría ciega de una nota propia (solo autor)",
    description:
      "Muestra quién y cuándo creó, compartió, revocó o leyó la nota sin exponer jamás contenido."
  })
  public async auditoria(
    @Param("id") notaId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<AuditoriaConfidencialItemDto[]> {
    return this.consultarAuditoriaUseCase.ejecutar({
      notaId,
      solicitanteUsuarioId: usuario.userId
    });
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Crear nota pastoral confidencial cifrada (solo esAncianoOPastor)",
    description:
      "Cifra el contenido con AES-256-GCM y lo guarda en la bóveda RN-06 aislado de la tabla pública de seguimientos."
  })
  @ApiBody({ type: CrearNotaConfidencialSwaggerDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Nota confidencial creada y auditada de forma ciega."
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: "Solo un pastor o anciano habilitado puede registrar notas confidenciales."
  })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<CrearNotaConfidencialOutput> {
    const datos = validarConZod(CrearNotaConfidencialSchema, {
      ...body,
      autorUsuarioId: usuario.userId
    });
    return this.crearNotaUseCase.ejecutar(datos);
  }

  @Get("persona/:personaId")
  @ApiOperation({
    summary: "Consultar notas confidenciales autorizadas de una persona",
    description:
      "Aplica filtrado silencioso a nivel SQL y dominio: solo devuelve notas donde el usuario es autor o tiene un acceso compartido activo."
  })
  public async consultarPorPersona(
    @Param("personaId") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<ConsultarNotasConfidencialesPersonaOutput> {
    const datos = validarConZod(ConsultarNotasConfidencialesPersonaSchema, {
      personaId,
      solicitanteUsuarioId: usuario.userId
    });
    return this.consultarNotasUseCase.ejecutar(datos);
  }

  @Post(":id/compartir")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Compartir una nota confidencial con otro usuario (solo autor)",
    description:
      "Otorga un AccesoCompartido activo con motivo pastoral. Bloquea re-compartición transitiva por terceros."
  })
  @ApiBody({ type: CompartirNotaSwaggerDto })
  public async compartir(
    @Param("id") notaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<CompartirNotaPastoralOutput> {
    const datos = validarConZod(CompartirNotaPastoralSchema, {
      ...body,
      notaId,
      actorUsuarioId: usuario.userId
    });
    return this.compartirNotaUseCase.ejecutar(datos);
  }

  @Post(":id/revocar")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Revocar acceso compartido de forma inmediata (solo autor)",
    description:
      "Marca el acceso compartido como inactivo y sella la fecha de revocación conservando el historial."
  })
  @ApiBody({ type: RevocarAccesoNotaSwaggerDto })
  public async revocar(
    @Param("id") notaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<RevocarAccesoNotaPastoralOutput> {
    const datos = validarConZod(RevocarAccesoNotaPastoralSchema, {
      ...body,
      notaId,
      actorUsuarioId: usuario.userId
    });
    return this.revocarAccesoUseCase.ejecutar(datos);
  }
}
