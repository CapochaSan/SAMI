import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Param,
  Patch,
  Post,
  Query,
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
  AceptarConfidencialidadCompartidaUseCase,
  ArchivarNotasConfidencialesUseCase,
  CompartirLoteNotasConfidencialesUseCase,
  CompartirNotaPastoralUseCase,
  ConsultarAuditoriaNotaConfidencialUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  EditarNotaPastoralConfidencialUseCase,
  EliminarNotaPastoralConfidencialUseCase,
  ListarNotasConfidencialesUsuarioUseCase,
  RevocarAccesoNotaPastoralUseCase,
  RevocarReglaComparticionUseCase
} from "@sami/application";
import {
  AceptarConfidencialidadSchema,
  ActualizarProcesoPastoralSchema,
  ArchivarNotasLoteSchema,
  AuditoriaConfidencialItemDto,
  CompartirLoteNotasConfidencialesSchema,
  CompartirNotaPastoralOutput,
  CompartirNotaPastoralSchema,
  ConcluirProcesoPastoralSchema,
  ConsultarNotasConfidencialesPersonaOutput,
  ConsultarNotasConfidencialesPersonaSchema,
  CrearNotaConfidencialOutput,
  CrearNotaConfidencialSchema,
  CrearProcesoPastoralSchema,
  EditarNotaConfidencialSchema,
  FiltrosConsejeriaQuerySchema,
  ListarNotasConfidencialesUsuarioOutput,
  RevocarAccesoNotaPastoralOutput,
  RevocarAccesoNotaPastoralSchema,
  RevocarReglaComparticionSchema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { ProcesosPastoralesService } from "../infrastructure/consejeria/procesos-pastorales.service";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ROLES_INTERNOS_SAMI } from "../infrastructure/auth/roles-internos";
import {
  CompartirNotaSwaggerDto,
  CrearNotaConfidencialSwaggerDto,
  RevocarAccesoNotaSwaggerDto
} from "./swagger.dtos";

@ApiTags("Confidencialidad y Secreto Pastoral (RN-06)")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Roles(...ROLES_INTERNOS_SAMI)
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
    private readonly revocarAccesoUseCase: RevocarAccesoNotaPastoralUseCase,
    @Inject(CompartirLoteNotasConfidencialesUseCase)
    private readonly compartirLoteUseCase: CompartirLoteNotasConfidencialesUseCase,
    @Inject(RevocarReglaComparticionUseCase)
    private readonly revocarReglaUseCase: RevocarReglaComparticionUseCase,
    @Inject(AceptarConfidencialidadCompartidaUseCase)
    private readonly aceptarConfidencialidadUseCase: AceptarConfidencialidadCompartidaUseCase,
    @Inject(ArchivarNotasConfidencialesUseCase)
    private readonly archivarNotasUseCase: ArchivarNotasConfidencialesUseCase,
    @Optional()
    @Inject(EditarNotaPastoralConfidencialUseCase)
    private readonly editarNotaUseCase?: EditarNotaPastoralConfidencialUseCase,
    @Optional()
    @Inject(EliminarNotaPastoralConfidencialUseCase)
    private readonly eliminarNotaUseCase?: EliminarNotaPastoralConfidencialUseCase,
    @Optional()
    @Inject(ProcesosPastoralesService)
    private readonly procesosService?: ProcesosPastoralesService
  ) {}

  @Get("procesos")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Listar procesos pastorales confidenciales visibles (RN-06)" })
  public async listarProcesos(@CurrentUser() usuario: AuthenticatedUser) {
    if (!this.procesosService) return [];
    return this.procesosService.listarParaUsuario(
      usuario.userId,
      usuario.iglesiaId ?? "iglesia-rio-de-vida-rio-ii"
    );
  }

  @Post("procesos")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Crear proceso pastoral confidencial con 1 o más participantes" })
  public async crearProceso(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(CrearProcesoPastoralSchema, body);
    return this.procesosService!.crear(
      usuario.userId,
      usuario.iglesiaId ?? "iglesia-rio-de-vida-rio-ii",
      datos
    );
  }

  @Patch("procesos/:procesoId")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Actualizar título o participantes de un proceso pastoral" })
  public async actualizarProceso(
    @Param("procesoId") procesoId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(ActualizarProcesoPastoralSchema, body);
    return this.procesosService!.actualizar(procesoId, usuario.userId, datos);
  }

  @Get("procesos/:procesoId")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Obtener detalle de un proceso pastoral visible (RN-06)" })
  public async obtenerProceso(
    @Param("procesoId") procesoId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ) {
    return this.procesosService!.obtenerPorId(
      procesoId,
      usuario.userId,
      usuario.iglesiaId ?? "iglesia-rio-de-vida-rio-ii"
    );
  }

  @Post("procesos/:procesoId/concluir")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Marcar un proceso pastoral como concluido (con conclusión cifrada opcional)" })
  public async concluirProceso(
    @Param("procesoId") procesoId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(ConcluirProcesoPastoralSchema, body);
    return this.procesosService!.concluir(procesoId, usuario.userId, datos);
  }

  @Post("procesos/:procesoId/reabrir")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Reabrir un proceso pastoral concluido" })
  public async reabrirProceso(
    @Param("procesoId") procesoId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ) {
    return this.procesosService!.reabrir(procesoId, usuario.userId);
  }

  @Post("procesos/:procesoId/compartir")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Compartir todas las notas de un proceso pastoral en solo lectura" })
  public async compartirProceso(
    @Param("procesoId") procesoId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: { destinatarioUsuarioId?: string; motivo?: string }
  ) {
    return this.procesosService!.compartirProceso(procesoId, usuario.userId, {
      destinatarioUsuarioId: String(body?.destinatarioUsuarioId ?? ""),
      motivo: String(body?.motivo ?? "")
    });
  }

  @Get("mias")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Listar mis notas confidenciales, compartidas, archivo y reglas de acceso",
    description:
      "Devuelve separadas en misNotas, compartidasConmigo, archivadas, reglasOtorgadas y reglasRecibidas con soporte de 6 filtros combinables (AND)."
  })
  public async listarMias(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("personaId") personaId?: string,
    @Query("ministerioId") ministerioId?: string,
    @Query("edadMin") edadMin?: string,
    @Query("edadMax") edadMax?: string,
    @Query("sexo") sexo?: string,
    @Query("fechaDesde") fechaDesde?: string,
    @Query("fechaHasta") fechaHasta?: string,
    @Query("categoria") categoria?: string
  ): Promise<ListarNotasConfidencialesUsuarioOutput> {
    const filtros = validarConZod(FiltrosConsejeriaQuerySchema, {
      personaId: personaId?.trim() || undefined,
      ministerioId: ministerioId?.trim() || undefined,
      edadMin: edadMin !== undefined && edadMin !== "" ? edadMin : undefined,
      edadMax: edadMax !== undefined && edadMax !== "" ? edadMax : undefined,
      sexo: sexo?.trim() || undefined,
      fechaDesde: fechaDesde?.trim() || undefined,
      fechaHasta: fechaHasta?.trim() || undefined,
      categoria: categoria?.trim() || undefined
    });

    return this.listarNotasUsuarioUseCase.ejecutar({
      solicitanteUsuarioId: usuario.userId,
      filtros
    });
  }

  @Get(":id/auditoria")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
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
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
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
    if (!datos.personaId && datos.procesoId && this.procesosService) {
      const primerParticipante =
        await this.procesosService.obtenerPrimerParticipante(datos.procesoId);
      if (primerParticipante) {
        datos.personaId = primerParticipante;
      }
    }
    return this.crearNotaUseCase.ejecutar(datos);
  }

  @Post("compartir-lote")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Compartir una o varias notas confidenciales mediante regla granular auditada (RN-06)"
  })
  public async compartirLote(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(CompartirLoteNotasConfidencialesSchema, body);
    return this.compartirLoteUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Post("reglas/:reglaId/revocar")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Revocar de inmediato una regla de compartición y todos sus accesos vinculados"
  })
  public async revocarRegla(
    @Param("reglaId") reglaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(RevocarReglaComparticionSchema, {
      ...body,
      reglaId
    });
    return this.revocarReglaUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Post("aceptar-confidencialidad")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Aceptar compromiso de confidencialidad y secreto pastoral antes de leer notas compartidas"
  })
  public async aceptarConfidencialidad(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(AceptarConfidencialidadSchema, body);
    return this.aceptarConfidencialidadUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Patch("archivar-lote")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Archivar o desarchivar una o varias notas confidenciales propias (solo autor)"
  })
  public async archivarLote(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(ArchivarNotasLoteSchema, body);
    return this.archivarNotasUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Get("persona/:personaId")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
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
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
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
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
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

  @Patch(":id")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Editar una nota confidencial propia (solo autor)" })
  public async editar(
    @Param("id") notaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(EditarNotaConfidencialSchema, body);
    return this.editarNotaUseCase!.ejecutar({
      notaId,
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({ summary: "Eliminar lógicamente una nota confidencial propia (solo autor)" })
  public async eliminar(
    @Param("id") notaId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ) {
    return this.eliminarNotaUseCase!.ejecutar({
      notaId,
      actorUsuarioId: usuario.userId
    });
  }
}
