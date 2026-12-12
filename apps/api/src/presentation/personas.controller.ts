import {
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
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  ActualizarDatosPersonaUseCase,
  AvanzarEtapaPersonaUseCase,
  EliminarPersonaPorErrorUseCase,
  GestionarGrupoFamiliarUseCase,
  hidratarGrupoFamiliar,
  ImportarPersonasLoteUseCase,
  PromoverAMiembroUseCase,
  RegistrarMiembroDirectoUseCase,
  RegistrarVisitanteUseCase
} from "@sami/application";
import {
  ActualizarPersonaSchema,
  AvanzarEtapaPersonaSchema,
  EliminarPersonaPorErrorSchema,
  EstadoPersonaSchema,
  FiltrosPersonaQuerySchema,
  GestionarFamiliaSchema,
  ImportarPersonasLoteOutput,
  ImportarPersonasLoteSchema,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RegistrarMiembroDirectoOutput,
  RegistrarMiembroDirectoSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  RolSistema
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
  IGrupoFamiliarRepository,
  IMinisterioRepository,
  IPersonaRepository,
  ISeguimientoRepository,
  Persona
} from "@sami/domain";
import { PERSONA_REPOSITORY } from "../infrastructure/auth/auth.tokens";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import {
  GRUPO_FAMILIAR_REPOSITORY,
  MINISTERIO_REPOSITORY,
  SEGUIMIENTO_REPOSITORY
} from "../infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import {
  PromoverAMiembroSwaggerDto,
  RegistrarVisitanteSwaggerDto
} from "./swagger.dtos";

function serializarPersona(persona: Persona) {
  const rango = persona.rangoEtario;
  return {
    id: persona.id,
    nombre: persona.nombre,
    apellido: persona.apellido,
    nombreCompleto: persona.nombreCompleto,
    telefono: persona.telefono?.valor ?? null,
    email: persona.email?.valor ?? null,
    fechaVisita: persona.fechaVisita?.toISOString() ?? null,
    fechaNacimiento: persona.fechaNacimiento?.toISOString() ?? null,
    sexo: persona.sexo,
    estadoCivil: persona.estadoCivil,
    edad: rango?.edad ?? null,
    categoriaEtaria: rango?.categoria ?? null,
    estado: persona.estado,
    estadoPrevio: persona.estadoPrevio,
    fechaBautismo: persona.fechaBautismo?.toISOString() ?? null,
    bautismoAprobadoPorId: persona.bautismoAprobadoPorId,
    tipoIncorporacion: persona.tipoIncorporacion,
    iglesiaOrigen: persona.iglesiaOrigen
  };
}

@ApiTags("Personas y Membresía")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("personas")
export class PersonasController {
  constructor(
    @Inject(RegistrarVisitanteUseCase)
    private readonly registrarVisitanteUseCase: RegistrarVisitanteUseCase,
    @Inject(RegistrarMiembroDirectoUseCase)
    private readonly registrarMiembroDirectoUseCase: RegistrarMiembroDirectoUseCase,
    @Inject(ImportarPersonasLoteUseCase)
    private readonly importarPersonasLoteUseCase: ImportarPersonasLoteUseCase,
    @Inject(EliminarPersonaPorErrorUseCase)
    private readonly eliminarPersonaPorErrorUseCase: EliminarPersonaPorErrorUseCase,
    @Inject(PromoverAMiembroUseCase)
    private readonly promoverAMiembroUseCase: PromoverAMiembroUseCase,
    @Inject(ActualizarDatosPersonaUseCase)
    private readonly actualizarDatosPersonaUseCase: ActualizarDatosPersonaUseCase,
    @Inject(AvanzarEtapaPersonaUseCase)
    private readonly avanzarEtapaPersonaUseCase: AvanzarEtapaPersonaUseCase,
    @Inject(GestionarGrupoFamiliarUseCase)
    private readonly gestionarGrupoFamiliarUseCase: GestionarGrupoFamiliarUseCase,
    @Inject(PERSONA_REPOSITORY)
    private readonly personaRepository: IPersonaRepository,
    @Inject(SEGUIMIENTO_REPOSITORY)
    private readonly seguimientoRepository: ISeguimientoRepository,
    @Inject(MINISTERIO_REPOSITORY)
    private readonly ministerioRepository: IMinisterioRepository,
    @Inject(GRUPO_FAMILIAR_REPOSITORY)
    private readonly grupoFamiliarRepository: IGrupoFamiliarRepository,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  @Post("visitantes")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Alta rápida de visitante nuevo en recepción (RN-01)",
    description:
      "Crea un visitante con Nombre, Apellido, Teléfono y Fecha de visita (Email opcional) y su seguimiento inicial pendiente. Si el teléfono ya existe, registra una nueva visita sin duplicar la persona."
  })
  @ApiBody({ type: RegistrarVisitanteSwaggerDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Visitante registrado o reingreso agregado al historial."
  })
  public async registrarVisitante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<RegistrarVisitanteOutput> {
    const datos = validarConZod(RegistrarVisitanteSchema, {
      ...body,
      autorId: usuario.userId
    });
    return this.registrarVisitanteUseCase.ejecutar(datos);
  }

  @Post("miembros")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Alta directa de Miembro Bautizado",
    description:
      "Registra directamente una persona que ya es miembro bautizado (teléfono y fecha de bautismo opcionales)."
  })
  public async registrarMiembroDirecto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<RegistrarMiembroDirectoOutput> {
    const datos = validarConZod(RegistrarMiembroDirectoSchema, {
      ...body,
      aprobadorUsuarioId: usuario.userId
    });
    return this.registrarMiembroDirectoUseCase.ejecutar(datos);
  }

  @Post("importar-lote")
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Importación flexible por lote desde Excel / Google Sheets / CSV",
    description:
      "Registra hasta 500 personas por lote (teléfono opcional), deduplica por teléfono/correo/nombre y permite asignar todo el lote a un ministerio."
  })
  public async importarLote(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<ImportarPersonasLoteOutput> {
    const datos = validarConZod(ImportarPersonasLoteSchema, body);

    if (datos.ministerioId) {
      const alcance =
        await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
      if (!alcance.puedeGestionar(datos.ministerioId)) {
        throw new ForbiddenException({
          statusCode: 403,
          message:
            "No tenés permisos de gestión sobre el ministerio seleccionado para importar integrantes."
        });
      }
    }

    return this.importarPersonasLoteUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Directorio y búsqueda de personas",
    description:
      "Lista personas registradas con filtros opcionales por estado, texto libre, sexo y rango de edad."
  })
  @ApiQuery({
    name: "estado",
    required: false,
    enum: EstadoPersonaSchema.options
  })
  @ApiQuery({ name: "q", required: false, type: String })
  @ApiQuery({ name: "sexo", required: false, enum: ["MASCULINO", "FEMENINO"] })
  @ApiQuery({ name: "edadMin", required: false, type: Number })
  @ApiQuery({ name: "edadMax", required: false, type: Number })
  public async listar(
    @Query("estado") estado?: string,
    @Query("q") q?: string,
    @Query("sexo") sexo?: string,
    @Query("edadMin") edadMin?: string,
    @Query("edadMax") edadMax?: string
  ) {
    const filtros = validarConZod(FiltrosPersonaQuerySchema, {
      estado: estado?.trim() || undefined,
      q: q?.trim() || undefined,
      sexo: sexo?.trim() || undefined,
      edadMin: edadMin !== undefined && edadMin !== "" ? edadMin : undefined,
      edadMax: edadMax !== undefined && edadMax !== "" ? edadMax : undefined
    });

    let personas: Persona[];

    if (filtros.estado) {
      personas = await this.personaRepository.listarPorEstado(
        filtros.estado as EstadoPersona
      );
    } else {
      personas = await this.personaRepository.listarTodas();
    }

    if (filtros.q) {
      const termino = filtros.q.toLowerCase();
      personas = personas.filter(
        (p) =>
          p.nombreCompleto.toLowerCase().includes(termino) ||
          (p.telefono?.valor.toLowerCase().includes(termino) ?? false) ||
          (p.email?.valor.toLowerCase().includes(termino) ?? false)
      );
    }

    if (filtros.sexo) {
      personas = personas.filter((p) => p.sexo === filtros.sexo);
    }

    if (filtros.edadMin !== undefined || filtros.edadMax !== undefined) {
      personas = personas.filter((p) => {
        const edad = p.rangoEtario?.edad;
        if (edad === undefined || edad === null) return false;
        if (filtros.edadMin !== undefined && edad < filtros.edadMin) {
          return false;
        }
        if (filtros.edadMax !== undefined && edad > filtros.edadMax) {
          return false;
        }
        return true;
      });
    }

    const ministeriosActivos = await this.ministerioRepository.listarActivos();
    const mapaMinisteriosPorPersona = new Map<
      string,
      Array<{
        ministerioId: string;
        ministerioNombre: string;
        rolEnMinisterio: string;
      }>
    >();

    for (const min of ministeriosActivos) {
      for (const asig of min.integrantes) {
        if (!asig.activa) continue;
        const lista = mapaMinisteriosPorPersona.get(asig.personaId) ?? [];
        lista.push({
          ministerioId: min.id,
          ministerioNombre: min.nombre,
          rolEnMinisterio: asig.rolEnMinisterio
        });
        mapaMinisteriosPorPersona.set(asig.personaId, lista);
      }
    }

    const mapaCelulasPorPersona = new Map<
      string,
      Array<{ celulaId: string; celulaNombre: string; rolEnCelula: string }>
    >();

    if (typeof this.prisma?.$queryRaw === "function") {
      try {
        const celRows = await this.prisma.$queryRaw<
          Array<{
            persona_id: string;
            celula_id: string;
            celula_nombre: string;
            rol_en_celula: string;
          }>
        >`
          SELECT
            ic.persona_id,
            c.id AS celula_id,
            c.nombre AS celula_nombre,
            ic.rol_en_celula
          FROM integrantes_celula ic
          INNER JOIN celulas c ON c.id = ic.celula_id
          WHERE ic.activo = true AND c.activa = true
          ORDER BY c.nombre ASC
        `;
        for (const cr of celRows) {
          const lista = mapaCelulasPorPersona.get(cr.persona_id) ?? [];
          lista.push({
            celulaId: cr.celula_id,
            celulaNombre: cr.celula_nombre,
            rolEnCelula: cr.rol_en_celula
          });
          mapaCelulasPorPersona.set(cr.persona_id, lista);
        }
      } catch {
        // Tolerar entornos donde aún no corrió la migración de células
      }
    }

    return {
      total: personas.length,
      items: personas.map((p) => ({
        ...serializarPersona(p),
        ministerios: mapaMinisteriosPorPersona.get(p.id) ?? [],
        celulas: mapaCelulasPorPersona.get(p.id) ?? []
      }))
    };
  }

  @Get(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Obtener ficha pastoral operativa de una persona",
    description:
      "Devuelve los datos personales, grupo familiar, ministerios e historial operativo público (RN-04). Nunca expone notas confidenciales RN-06."
  })
  public async obtenerPorId(@Param("id") id: string) {
    const persona = await this.personaRepository.buscarPorId(id);
    if (!persona) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        "No se encontró la persona solicitada."
      );
    }

    const [seguimientos, ministeriosActivos, grupoFamiliar] = await Promise.all(
      [
        this.seguimientoRepository.listarPorPersona(persona.id),
        this.ministerioRepository.listarActivos(),
        this.grupoFamiliarRepository.buscarPorPersonaId(persona.id)
      ]
    );

    const grupoFamiliarDetalle = grupoFamiliar
      ? await hidratarGrupoFamiliar(grupoFamiliar, {
          personaRepository: this.personaRepository
        })
      : null;

    const asignacionesMinisterio = ministeriosActivos.flatMap((ministerio) =>
      ministerio.integrantes
        .filter((i) => i.activa && i.personaId === persona.id)
        .map((i) => ({
          ministerioId: ministerio.id,
          ministerioNombre: ministerio.nombre,
          esSensible: ministerio.esSensible,
          colorAcento: ministerio.colorAcento,
          logoUrl: ministerio.logoUrl,
          rolEnMinisterio: i.rolEnMinisterio,
          esExcepcionAutorizada: i.esExcepcionAutorizada,
          fechaAsignacion: i.fechaAsignacion.toISOString()
        }))
    );

    let celulasPersona: Array<{
      celulaId: string;
      celulaNombre: string;
      rolEnCelula: string;
      colorAcento: string;
    }> = [];
    let usuarioVinculado: {
      id: string;
      email: string;
      rol: string;
      activo: boolean;
    } | null = null;

    if (typeof this.prisma?.$queryRaw === "function") {
      try {
        const [celRows, usrRows] = await Promise.all([
          this.prisma.$queryRaw<
            Array<{
              celula_id: string;
              celula_nombre: string;
              rol_en_celula: string;
              color_acento: string;
            }>
          >`
            SELECT
              c.id AS celula_id,
              c.nombre AS celula_nombre,
              ic.rol_en_celula,
              c.color_acento
            FROM integrantes_celula ic
            INNER JOIN celulas c ON c.id = ic.celula_id
            WHERE ic.persona_id = ${persona.id}
              AND ic.activo = true
              AND c.activa = true
            ORDER BY c.nombre ASC
          `,
          this.prisma.$queryRaw<
            Array<{ id: string; email: string; rol: string; activo: boolean }>
          >`
            SELECT id, email, rol, activo
            FROM usuarios
            WHERE persona_id = ${persona.id}
            LIMIT 1
          `
        ]);
        celulasPersona = celRows.map((cr) => ({
          celulaId: cr.celula_id,
          celulaNombre: cr.celula_nombre,
          rolEnCelula: cr.rol_en_celula,
          colorAcento: cr.color_acento || "#005A70"
        }));
        usuarioVinculado = usrRows[0] ?? null;
      } catch {
        // Tolerar entornos de prueba sin tablas
      }
    }

    return {
      ...serializarPersona(persona),
      grupoFamiliar: grupoFamiliarDetalle,
      asignacionesMinisterio,
      celulas: celulasPersona,
      usuarioVinculado,
      seguimientosOperativos: seguimientos.map((s) => ({
        id: s.id,
        tipo: s.tipo,
        fecha: s.fecha.toISOString(),
        autorId: s.autorId,
        nota: s.nota,
        estadoAnterior: s.estadoAnterior,
        estadoNuevo: s.estadoNuevo,
        completado: s.completado,
        fechaCompletado: s.fechaCompletado?.toISOString() ?? null
      }))
    };
  }

  private async asegurarPermisoModificarPersonas(
    usuario: AuthenticatedUser
  ): Promise<void> {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (!alcance.puedeModificarPersonas) {
      throw new ForbiddenException({
        statusCode: 403,
        message:
          "No tenés permiso para modificar datos de personas. Solo podés registrar nuevas personas; solicitá habilitación a un Pastor o Administrador."
      });
    }
  }

  @Patch(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Actualizar datos personales de una ficha",
    description:
      "Actualiza nombre, apellido, teléfono (normalizado), correo, fecha de nacimiento, sexo y estado civil."
  })
  public async actualizarDatos(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    await this.asegurarPermisoModificarPersonas(usuario);
    const datos = validarConZod(ActualizarPersonaSchema, body);
    return this.actualizarDatosPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Patch(":id/etapa")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Avanzar etapa intermedia"
  })
  public async avanzarEtapa(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    await this.asegurarPermisoModificarPersonas(usuario);
    const datos = validarConZod(AvanzarEtapaPersonaSchema, body);
    return this.avanzarEtapaPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });
  }

  @Post(":id/familia")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Gestionar Grupo Familiar de una persona"
  })
  public async gestionarFamilia(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    await this.asegurarPermisoModificarPersonas(usuario);
    const operacion = validarConZod(GestionarFamiliaSchema, body);
    return this.gestionarGrupoFamiliarUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      operacion
    });
  }

  @Patch(":id/promover-miembro")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Promover a Miembro Bautizado"
  })
  @ApiBody({ type: PromoverAMiembroSwaggerDto })
  public async promoverAMiembro(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<PromoverAMiembroOutput> {
    await this.asegurarPermisoModificarPersonas(usuario);
    const datos = validarConZod(PromoverAMiembroSchema, {
      ...body,
      personaId,
      aprobadorUsuarioId: usuario.userId
    });
    return this.promoverAMiembroUseCase.ejecutar(datos);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Eliminar registro de persona cargada por error (solo ADMIN_PASTOR)",
    description:
      "Realiza baja lógica auditada con nota obligatoria de justificación, liberando asignaciones activas."
  })
  public async eliminarPorError(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(EliminarPersonaPorErrorSchema, body);
    return this.eliminarPersonaPorErrorUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      motivo: datos.motivo
    });
  }
}
