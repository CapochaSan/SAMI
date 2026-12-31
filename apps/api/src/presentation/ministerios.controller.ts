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
  DelegarGestionTurnosDto,
  DelegarGestionTurnosSchema,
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
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { MINISTERIO_REPOSITORY } from "../infrastructure/persistence/persistence.tokens";
import {
  AsignarAMinisterioSwaggerDto,
  CrearMinisterioSwaggerDto
} from "./swagger.dtos";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import { TurnosReunionService } from "../infrastructure/agenda/turnos-reunion.service";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

function serializarMinisterio(
  ministerio: Ministerio,
  extras?: {
    requiereSeguimiento?: boolean;
    nivelAccesoUsuario?: "GESTION" | "SOLO_LECTURA";
  }
) {
  return {
    id: ministerio.id,
    nombre: ministerio.nombre,
    descripcion: ministerio.descripcion,
    activo: ministerio.activo,
    esSensible: ministerio.esSensible,
    soloSiervos: ministerio.soloSiervos,
    admiteSubgrupos: ministerio.admiteSubgrupos,
    configuracionPestanas: ministerio.configuracionPestanas,
    requiereSeguimiento:
      extras?.requiereSeguimiento ?? ministerio.requiereSeguimiento,
    nivelAccesoUsuario: extras?.nivelAccesoUsuario ?? "GESTION",
    colorAcento: ministerio.colorAcento,
    logoUrl: ministerio.logoUrl,
    titularId: ministerio.titularId,
    titularesIds: ministerio.titularesIds,
    encargadosIds: ministerio.encargadosIds,
    integrantesActivos: ministerio.integrantes
      .filter((i) => i.activa)
      .map((i) => ({
        personaId: i.personaId,
        rolEnMinisterio: i.rolEnMinisterio,
        esEncargado: i.rolEnMinisterio === "TITULAR_LIDER",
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
    private readonly ministerioRepository: IMinisterioRepository,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(TurnosReunionService)
    private readonly turnosReunionService?: TurnosReunionService
  ) {}

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Listar ministerios activos autorizados para el usuario actual",
    description:
      "ADMIN_PASTOR y usuarios con verTodosMinisterios ven todos los ministerios; los demás ven únicamente los ministerios asociados a su perfil."
  })
  public async listar(@CurrentUser() usuario: AuthenticatedUser) {
    const [todos, alcance, mapaSeg] = await Promise.all([
      this.ministerioRepository.listarActivos(),
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      this.permisosMinisterioService.obtenerMapaRequiereSeguimiento()
    ]);

    const filtrados = todos.filter((m) => alcance.puedeVer(m.id));
    return {
      total: filtrados.length,
      items: filtrados.map((m) =>
        serializarMinisterio(m, {
          requiereSeguimiento: mapaSeg.get(m.id) ?? true,
          nivelAccesoUsuario: alcance.puedeGestionar(m.id)
            ? "GESTION"
            : "SOLO_LECTURA"
        })
      )
    };
  }

  @Get(":id/turnos-resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Obtener proyección unificada de Turnos y Tareas y carga por persona del ministerio"
  })
  public async obtenerTurnosResumen(
    @Param("id") ministerioId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string
  ) {
    if (!this.turnosReunionService) {
      throw new BadRequestException("Servicio de turnos no disponible.");
    }
    return this.turnosReunionService.obtenerTurnosResumenMinisterio(
      usuario,
      ministerioId,
      { desde, hasta }
    );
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
    @Param("id") ministerioId: string,
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<
    DetalleMinisterioOutput & {
      nivelAccesoUsuario: "GESTION" | "SOLO_LECTURA";
    }
  > {
    const [alcance, mapaSeg] = await Promise.all([
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      this.permisosMinisterioService.obtenerMapaRequiereSeguimiento()
    ]);
    if (!alcance.puedeVer(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Tu usuario no tiene acceso al portal de este ministerio. Si necesitás permiso de vista o gestión, solicitáselo a un Pastor o Administrador."
      });
    }
    const detalle = await this.obtenerDetalleMinisterioUseCase.ejecutar({
      ministerioId
    });
    const delegacionMap = new Map<string, boolean>();
    if (this.prisma?.asignacionMinisterioRecord?.findMany) {
      const asigs = await this.prisma.asignacionMinisterioRecord
        .findMany({
          where: { ministerioId, activa: true },
          select: { personaId: true, puedeGestionarTurnos: true }
        })
        .catch(() => []);
      for (const a of asigs) {
        delegacionMap.set(a.personaId, Boolean(a.puedeGestionarTurnos));
      }
    }
    return {
      ...detalle,
      titulares: detalle.titulares.map((i) => ({
        ...i,
        puedeGestionarTurnos: delegacionMap.get(i.personaId) ?? false
      })),
      servidores: detalle.servidores.map((i) => ({
        ...i,
        puedeGestionarTurnos: delegacionMap.get(i.personaId) ?? false
      })),
      requiereSeguimiento: mapaSeg.get(ministerioId) ?? true,
      nivelAccesoUsuario: alcance.puedeGestionar(ministerioId)
        ? "GESTION"
        : "SOLO_LECTURA"
    };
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
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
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
      esSensible: datos.esSensible,
      soloSiervos: datos.soloSiervos,
      admiteSubgrupos: datos.admiteSubgrupos,
      configuracionPestanas: datos.configuracionPestanas ?? null
    });
    ministerio.actualizarInformacion({
      colorAcento: datos.colorAcento,
      logoUrl: datos.logoUrl,
      requiereSeguimiento: datos.requiereSeguimiento
    });

    await this.ministerioRepository.guardar(ministerio);
    if (datos.requiereSeguimiento !== undefined) {
      await this.permisosMinisterioService.actualizarRequiereSeguimiento(
        ministerio.id,
        datos.requiereSeguimiento
      );
    }
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_CREADO",
      entidad: "Ministerio",
      entidadId: ministerio.id,
      resumen: `${usuario.email} creó el ministerio "${ministerio.nombre}".`,
      reversible: false,
      snapshotDespues: {
        nombre: ministerio.nombre,
        descripcion: ministerio.descripcion,
        esSensible: ministerio.esSensible,
        soloSiervos: ministerio.soloSiervos,
        admiteSubgrupos: ministerio.admiteSubgrupos,
        colorAcento: ministerio.colorAcento,
        requiereSeguimiento: datos.requiereSeguimiento ?? true
      }
    });
    return serializarMinisterio(ministerio, {
      requiereSeguimiento: datos.requiereSeguimiento ?? true,
      nivelAccesoUsuario: "GESTION"
    });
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
    @CurrentUser() usuario: AuthenticatedUser,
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

    const snapshotAntes = {
      nombre: ministerio.nombre,
      descripcion: ministerio.descripcion,
      esSensible: ministerio.esSensible,
      soloSiervos: ministerio.soloSiervos,
      admiteSubgrupos: ministerio.admiteSubgrupos,
      colorAcento: ministerio.colorAcento,
      logoUrl: ministerio.logoUrl,
      requiereSeguimiento: ministerio.requiereSeguimiento,
      configuracionPestanas: ministerio.configuracionPestanas
    };

    ministerio.actualizarInformacion(datos);
    await this.ministerioRepository.guardar(ministerio);
    if (datos.requiereSeguimiento !== undefined) {
      await this.permisosMinisterioService.actualizarRequiereSeguimiento(
        ministerio.id,
        datos.requiereSeguimiento
      );
    }

    const snapshotDespues = {
      nombre: ministerio.nombre,
      descripcion: ministerio.descripcion,
      esSensible: ministerio.esSensible,
      soloSiervos: ministerio.soloSiervos,
      admiteSubgrupos: ministerio.admiteSubgrupos,
      colorAcento: ministerio.colorAcento,
      logoUrl: ministerio.logoUrl,
      requiereSeguimiento:
        datos.requiereSeguimiento ?? ministerio.requiereSeguimiento,
      configuracionPestanas: ministerio.configuracionPestanas
    };

    const etiquetas: Array<[keyof typeof snapshotAntes, string]> = [
      ["nombre", "Nombre"],
      ["descripcion", "Descripción"],
      ["esSensible", "Sensible (RN-03)"],
      ["soloSiervos", "Solo siervos"],
      ["admiteSubgrupos", "Admite subgrupos"],
      ["colorAcento", "Color acento"],
      ["requiereSeguimiento", "Requiere seguimiento"]
    ];
    const diff = etiquetas
      .map(([k, campo]) => {
        const a = snapshotAntes[k];
        const b = snapshotDespues[k];
        const antes = typeof a === "boolean" ? (a ? "Sí" : "No") : String(a ?? "—");
        const despues = typeof b === "boolean" ? (b ? "Sí" : "No") : String(b ?? "—");
        return antes !== despues ? { campo, antes, despues } : null;
      })
      .filter((x): x is { campo: string; antes: string; despues: string } => x !== null);

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_ACTUALIZADO",
      entidad: "Ministerio",
      entidadId: ministerio.id,
      resumen: `${usuario.email} actualizó la configuración del ministerio "${ministerio.nombre}".`,
      reversible: diff.length > 0,
      snapshotAntes,
      snapshotDespues,
      diff,
      metadata: diff.length > 0 ? { cambios: diff } : null
    });

    return serializarMinisterio(ministerio, {
      requiereSeguimiento:
        datos.requiereSeguimiento ?? ministerio.requiereSeguimiento,
      nivelAccesoUsuario: "GESTION"
    });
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
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo tenés permiso de lectura sobre este ministerio y no podés modificar sus integrantes."
      });
    }
    const datos = validarConZod(AsignarAMinisterioSchema, {
      ...body,
      ministerioId,
      actorUsuarioId: usuario.userId
    });
    const res = await this.asignarAMinisterioUseCase.ejecutar(datos);
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_INTEGRANTE_AGREGADO",
      entidad: "Ministerio",
      entidadId: ministerioId,
      resumen: `${usuario.email} agregó un integrante al ministerio.`,
      reversible: false,
      metadata: { personaId: datos.personaId, rolEnMinisterio: datos.rolEnMinisterio }
    });
    return res;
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
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo tenés permiso de lectura sobre este ministerio y no podés modificar sus integrantes."
      });
    }
    const datos = validarConZod(AsignacionMasivaMinisterioSchema, {
      ...body,
      ministerioId,
      actorUsuarioId: usuario.userId
    });
    const res = await this.asignarIntegrantesMasivoUseCase.ejecutar(datos);
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_INTEGRANTE_AGREGADO",
      entidad: "Ministerio",
      entidadId: ministerioId,
      resumen: `${usuario.email} realizó una asignación masiva (${res.asignados.length} integrante(s)) en el ministerio.`,
      reversible: false,
      metadata: { totalAsignados: res.asignados.length }
    });
    return res;
  }

  @Patch(":id/asignaciones/:personaId/encargado")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Marcar o desmarcar a un Siervo como Encargado del ministerio",
    description:
      "Actualiza la responsabilidad de Encargado (rinde cuenta ante los ancianos) sobre un Siervo activo del ministerio."
  })
  public async actualizarEncargado(
    @Param("id") ministerioId: string,
    @Param("personaId") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: { esEncargado?: boolean }
  ) {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo tenés permiso de lectura sobre este ministerio y no podés modificar sus integrantes."
      });
    }
    const ministerio = await this.ministerioRepository.buscarPorId(ministerioId);
    if (!ministerio) {
      throw new DomainError(
        "MINISTERIO_NO_ENCONTRADO",
        "No se encontró el ministerio solicitado."
      );
    }
    const esEncargado = Boolean(body?.esEncargado);
    const actualizada = ministerio.actualizarResponsabilidadEncargado(
      personaId,
      esEncargado
    );
    await this.ministerioRepository.guardar(ministerio);
    const diffRol = [
      {
        campo: "Encargado",
        antes: esEncargado ? "No" : "Sí",
        despues: esEncargado ? "Sí" : "No"
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_INTEGRANTE_ROL_CAMBIADO",
      entidad: "Ministerio",
      entidadId: ministerioId,
      resumen: `${usuario.email} ${esEncargado ? "designó como encargado" : "quitó la marca de encargado"} a un integrante de "${ministerio.nombre}".`,
      reversible: false,
      diff: diffRol,
      metadata: {
        personaId,
        rolEnMinisterio: actualizada.rolEnMinisterio,
        esEncargado,
        cambios: diffRol
      }
    });
    return {
      ministerioId: ministerio.id,
      personaId,
      rolEnMinisterio: actualizada.rolEnMinisterio,
      esEncargado,
      mensaje: esEncargado
        ? "Siervo designado como Encargado del ministerio."
        : "Se quitó la marca de Encargado; continúa como Siervo del ministerio."
    };
  }

  @Patch(":id/integrantes/:personaId/permiso-turnos")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Delegar o quitar permiso puntual de gestión de turnos a un siervo del ministerio"
  })
  public async actualizarPermisoTurnos(
    @Param("id") ministerioId: string,
    @Param("personaId") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ) {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "No tenés permisos para delegar la gestión de turnos en este ministerio."
      });
    }
    const parsed = DelegarGestionTurnosSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        statusCode: 400,
        message:
          parsed.error.issues[0]?.message ?? "Revisá los datos enviados."
      });
    }
    const dto: DelegarGestionTurnosDto = parsed.data;

    if (!this.prisma) {
      throw new BadRequestException("Servicio de base de datos no disponible.");
    }

    const asig = await this.prisma.asignacionMinisterioRecord.findFirst({
      where: { ministerioId, personaId, activa: true },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            eliminado: true,
            enDisciplina: true
          }
        },
        ministerio: { select: { nombre: true } }
      }
    });

    if (!asig || asig.persona.eliminado || asig.persona.enDisciplina) {
      throw new BadRequestException({
        statusCode: 400,
        message:
          "Esta persona no se encuentra disponible para gestionar turnos en este ministerio."
      });
    }

    await this.prisma.asignacionMinisterioRecord.update({
      where: { id: asig.id },
      data: { puedeGestionarTurnos: dto.puedeGestionarTurnos }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_PERMISO_TURNOS_ACTUALIZADO",
      entidad: "Ministerio",
      entidadId: ministerioId,
      resumen: `${usuario.email} ${dto.puedeGestionarTurnos ? "delegó" : "quitó"} la gestión de turnos a ${asig.persona.nombre} ${asig.persona.apellido} en "${asig.ministerio.nombre}".`,
      reversible: false,
      metadata: {
        personaId,
        puedeGestionarTurnos: dto.puedeGestionarTurnos
      }
    });

    return {
      ministerioId,
      personaId,
      puedeGestionarTurnos: dto.puedeGestionarTurnos,
      mensaje: dto.puedeGestionarTurnos
        ? "Se habilitó la gestión de turnos de este ministerio para el siervo."
        : "Se quitó el permiso de gestión de turnos de este ministerio."
    };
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
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeGestionar(ministerioId)) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "Solo tenés permiso de lectura sobre este ministerio y no podés retirar integrantes."
      });
    }
    const res = await this.desasignarDeMinisterioUseCase.ejecutar({
      ministerioId,
      personaId,
      actorUsuarioId: usuario.userId
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Ministerios",
      accion: "MINISTERIO_INTEGRANTE_QUITADO",
      entidad: "Ministerio",
      entidadId: ministerioId,
      resumen: `${usuario.email} quitó un integrante del ministerio.`,
      reversible: false,
      metadata: { personaId }
    });
    return res;
  }
}
