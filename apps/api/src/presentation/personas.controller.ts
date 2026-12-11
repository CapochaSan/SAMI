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
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  PromoverAMiembroUseCase,
  RegistrarVisitanteUseCase
} from "@sami/application";
import {
  EstadoPersonaSchema,
  PromoverAMiembroOutput,
  PromoverAMiembroSchema,
  RegistrarVisitanteOutput,
  RegistrarVisitanteSchema,
  RolSistema
} from "@sami/contracts";
import {
  DomainError,
  EstadoPersona,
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
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import {
  MINISTERIO_REPOSITORY,
  SEGUIMIENTO_REPOSITORY
} from "../infrastructure/persistence/persistence.tokens";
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
    telefono: persona.telefono.valor,
    email: persona.email?.valor ?? null,
    fechaVisita: persona.fechaVisita.toISOString(),
    fechaNacimiento: persona.fechaNacimiento?.toISOString() ?? null,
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
    @Inject(PromoverAMiembroUseCase)
    private readonly promoverAMiembroUseCase: PromoverAMiembroUseCase,
    @Inject(PERSONA_REPOSITORY)
    private readonly personaRepository: IPersonaRepository,
    @Inject(SEGUIMIENTO_REPOSITORY)
    private readonly seguimientoRepository: ISeguimientoRepository,
    @Inject(MINISTERIO_REPOSITORY)
    private readonly ministerioRepository: IMinisterioRepository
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

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Directorio y búsqueda de personas",
    description:
      "Lista personas registradas con filtro opcional por estado y texto libre (nombre, apellido o teléfono)."
  })
  @ApiQuery({ name: "estado", required: false, enum: EstadoPersonaSchema.options })
  @ApiQuery({ name: "q", required: false, type: String })
  public async listar(
    @Query("estado") estado?: string,
    @Query("q") q?: string
  ) {
    let personas: Persona[];

    if (estado && estado.trim().length > 0) {
      const estadoValidado = validarConZod(EstadoPersonaSchema, estado.trim());
      personas = await this.personaRepository.listarPorEstado(
        estadoValidado as EstadoPersona
      );
    } else {
      personas = await this.personaRepository.listarTodas();
    }

    if (q && q.trim().length > 0) {
      const termino = q.trim().toLowerCase();
      personas = personas.filter(
        (p) =>
          p.nombreCompleto.toLowerCase().includes(termino) ||
          p.telefono.valor.toLowerCase().includes(termino) ||
          (p.email?.valor.toLowerCase().includes(termino) ?? false)
      );
    }

    return {
      total: personas.length,
      items: personas.map(serializarPersona)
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
      "Devuelve los datos de la persona y su historial operativo público (RN-04). Nunca expone notas confidenciales RN-06."
  })
  public async obtenerPorId(@Param("id") id: string) {
    const persona = await this.personaRepository.buscarPorId(id);
    if (!persona) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        "No se encontró la persona solicitada."
      );
    }

    const [seguimientos, ministeriosActivos] = await Promise.all([
      this.seguimientoRepository.listarPorPersona(persona.id),
      this.ministerioRepository.listarActivos()
    ]);

    const asignacionesMinisterio = ministeriosActivos.flatMap((ministerio) =>
      ministerio.integrantes
        .filter((i) => i.activa && i.personaId === persona.id)
        .map((i) => ({
          ministerioId: ministerio.id,
          ministerioNombre: ministerio.nombre,
          esSensible: ministerio.esSensible,
          rolEnMinisterio: i.rolEnMinisterio,
          esExcepcionAutorizada: i.esExcepcionAutorizada,
          fechaAsignacion: i.fechaAsignacion.toISOString()
        }))
    );

    return {
      ...serializarPersona(persona),
      asignacionesMinisterio,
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

  @Patch(":id/promover-miembro")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Promover a Miembro Bautizado (RN-02 + RN-04)",
    description:
      "Promueve una persona a membresía oficial validando bautismo local o traslado certificado y guardando nota pastoral auditada."
  })
  @ApiBody({ type: PromoverAMiembroSwaggerDto })
  public async promoverAMiembro(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<PromoverAMiembroOutput> {
    const datos = validarConZod(PromoverAMiembroSchema, {
      ...body,
      personaId,
      aprobadorUsuarioId: usuario.userId
    });
    return this.promoverAMiembroUseCase.ejecutar(datos);
  }
}
