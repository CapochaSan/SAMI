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
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  IUsuarioRepository,
  ActualizarDatosPersonaUseCase,
  ActualizarDisciplinaPersonaUseCase,
  AvanzarEtapaPersonaUseCase,
  CambiarEstadoPersonaUseCase,
  EliminarPersonaPorErrorUseCase,
  GestionarGrupoFamiliarUseCase,
  hidratarGrupoFamiliar,
  ImportarPersonasLoteUseCase,
  PromoverAMiembroUseCase,
  RegistrarMiembroDirectoUseCase,
  RegistrarVisitanteUseCase
} from "@sami/application";
import {
  ActualizarDisciplinaPersonaSchema,
  ActualizarPersonaSchema,
  AvanzarEtapaPersonaSchema,
  CambiarEstadoPersonaSchema,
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
  RegistrarSeguimientoOperativoPersonaSchema,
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
  Persona,
  Seguimiento,
  TipoSeguimiento,
  calcularEstaSirviendo,
  esEstadoSalida
} from "@sami/domain";
import {
  PERSONA_REPOSITORY,
  USUARIO_REPOSITORY
} from "../infrastructure/auth/auth.tokens";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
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

const ETIQUETA_ESTADO_AUDITORIA: Record<string, string> = {
  VISITANTE_NUEVO: "Visitante Nuevo",
  ASISTENTE_RECURRENTE: "Asistente Recurrente",
  EN_DISCIPULADO: "En Discipulado",
  MIEMBRO_BAUTIZADO: "Miembro Bautizado",
  INACTIVO: "Inactivo",
  TRASLADADO: "Trasladado",
  FALLECIDO: "Fallecido"
};

function formatearValorAuditoria(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val);
}

function unirListaCampos(campos: string[]): string {
  if (campos.length === 0) return "datos básicos";
  if (campos.length === 1) return campos[0]!.toLowerCase();
  const ultimo = campos[campos.length - 1]!.toLowerCase();
  const primeros = campos
    .slice(0, -1)
    .map((c) => c.toLowerCase())
    .join(", ");
  return `${primeros} y ${ultimo}`;
}

function serializarPersona(
  persona: Persona,
  incluirDisciplina = false,
  dni: string | null = null
) {
  const rango = persona.rangoEtario;
  return {
    id: persona.id,
    dni,
    nombre: persona.nombre,
    apellido: persona.apellido,
    nombreCompleto: persona.nombreCompleto,
    telefono: persona.telefono?.valor ?? null,
    email: persona.email?.valor ?? null,
    fechaVisita: persona.fechaVisita?.toISOString() ?? null,
    fechaNacimiento: persona.fechaNacimiento?.toISOString() ?? null,
    sexo: persona.sexo,
    estadoCivil: persona.estadoCivil,
    barrioZona: persona.barrioZona,
    domicilio: persona.domicilio,
    tutorNombre: persona.tutorNombre,
    telefonoEmergencia: persona.telefonoEmergencia,
    discipuladorId: persona.discipuladorId,
    tieneDiscipulador: persona.tieneDiscipulador,
    edad: rango?.edad ?? null,
    categoriaEtaria: rango?.categoria ?? null,
    estado: persona.estado,
    estadoPrevio: persona.estadoPrevio,
    transicionesDisponibles: persona.obtenerTransicionesDisponibles(),
    fechaBautismo: persona.fechaBautismo?.toISOString() ?? null,
    bautismoAprobadoPorId: persona.bautismoAprobadoPorId,
    tipoIncorporacion: persona.tipoIncorporacion,
    iglesiaOrigen: persona.iglesiaOrigen,
    enDisciplina: incluirDisciplina ? persona.enDisciplina : false,
    fechaInicioDisciplina: incluirDisciplina
      ? (persona.fechaInicioDisciplina?.toISOString() ?? null)
      : null,
    motivoDisciplina: incluirDisciplina ? persona.motivoDisciplina : null,
    notaLevantamientoDisciplina: incluirDisciplina
      ? persona.notaLevantamientoDisciplina
      : null,
    elegibleDisciplina: persona.puedeEntrarEnDisciplina()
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
    @Inject(CambiarEstadoPersonaUseCase)
    private readonly cambiarEstadoPersonaUseCase: CambiarEstadoPersonaUseCase,
    @Inject(ActualizarDisciplinaPersonaUseCase)
    private readonly actualizarDisciplinaPersonaUseCase: ActualizarDisciplinaPersonaUseCase,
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
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository?: IUsuarioRepository,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  private async puedeVerDisciplinaPastoral(
    usuario?: AuthenticatedUser
  ): Promise<boolean> {
    if (!usuario) return false;
    if (
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO
    ) {
      return true;
    }
    if (!this.usuarioRepository) return false;
    const registro = await this.usuarioRepository.buscarPorId(usuario.userId);
    return Boolean(registro?.esAncianoOPastor);
  }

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
    const res = await this.registrarVisitanteUseCase.ejecutar(datos);
    const metaVisitante: Record<string, unknown> = {
      tipo: "VISITANTE_NUEVO",
      nombre: datos.nombre,
      apellido: datos.apellido
    };
    if (datos.telefono) metaVisitante.telefono = datos.telefono;
    if (datos.email) metaVisitante.email = datos.email;
    if (datos.fechaVisita) {
      metaVisitante.fechaVisita = formatearValorAuditoria(datos.fechaVisita);
    }
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_CREADA",
      entidad: "Persona",
      entidadId: res.personaId,
      resumen: `${usuario.email} registró a ${datos.nombre} ${datos.apellido} como visitante.`,
      reversible: false,
      snapshotDespues: metaVisitante,
      metadata: metaVisitante
    });
    return res;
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
    const res = await this.registrarMiembroDirectoUseCase.ejecutar(datos);
    const metaMiembro: Record<string, unknown> = {
      tipo: "MIEMBRO_BAUTIZADO",
      nombre: datos.nombre,
      apellido: datos.apellido
    };
    if (datos.telefono) metaMiembro.telefono = datos.telefono;
    if (datos.email) metaMiembro.email = datos.email;
    if (datos.iglesiaOrigen) metaMiembro.iglesiaOrigen = datos.iglesiaOrigen;
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_CREADA",
      entidad: "Persona",
      entidadId: res.personaId,
      resumen: `${usuario.email} registró directamente a ${datos.nombre} ${datos.apellido} como miembro bautizado.`,
      reversible: false,
      snapshotDespues: metaMiembro,
      metadata: metaMiembro
    });
    return res;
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
  @ApiQuery({
    name: "filtroServicio",
    required: false,
    enum: ["SIRVIENDO", "SIN_SERVICIO"]
  })
  @ApiQuery({ name: "sinDiscipulador", required: false, type: Boolean })
  public async listar(
    @CurrentUser() usuario?: AuthenticatedUser,
    @Query("estado") estado?: string,
    @Query("q") q?: string,
    @Query("sexo") sexo?: string,
    @Query("edadMin") edadMin?: string,
    @Query("edadMax") edadMax?: string,
    @Query("filtroServicio") filtroServicio?: string,
    @Query("sinDiscipulador") sinDiscipulador?: string
  ) {
    const filtros = validarConZod(FiltrosPersonaQuerySchema, {
      estado: estado?.trim() || undefined,
      q: q?.trim() || undefined,
      sexo: sexo?.trim() || undefined,
      edadMin: edadMin !== undefined && edadMin !== "" ? edadMin : undefined,
      edadMax: edadMax !== undefined && edadMax !== "" ? edadMax : undefined,
      filtroServicio: filtroServicio?.trim() || undefined,
      sinDiscipulador:
        sinDiscipulador !== undefined && sinDiscipulador !== ""
          ? sinDiscipulador
          : undefined
    });

    let personas: Persona[];

    if (filtros.estado) {
      personas = await this.personaRepository.listarPorEstado(
        filtros.estado as EstadoPersona
      );
    } else {
      // Por defecto el directorio operativo excluye FALLECIDO (accesible filtrando explícitamente por FALLECIDO)
      personas = (await this.personaRepository.listarTodas()).filter(
        (p) => p.estado !== EstadoPersona.FALLECIDO
      );
    }

    if (filtros.q) {
      const termino = filtros.q.toLowerCase();
      personas = personas.filter(
        (p) =>
          p.nombreCompleto.toLowerCase().includes(termino) ||
          (p.telefono?.valor.toLowerCase().includes(termino) ?? false) ||
          (p.email?.valor.toLowerCase().includes(termino) ?? false) ||
          (p.barrioZona?.toLowerCase().includes(termino) ?? false)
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

    const mapaSubgruposPorPersona = new Map<
      string,
      Array<{ rol: string; activo: boolean }>
    >();
    if (typeof this.prisma?.asignacionSubgrupoRecord?.findMany === "function") {
      try {
        const subRows = await this.prisma.asignacionSubgrupoRecord.findMany({
          where: { activo: true, subgrupo: { activo: true } },
          select: { personaId: true, rol: true, activo: true }
        });
        for (const sr of subRows) {
          const lista = mapaSubgruposPorPersona.get(sr.personaId) ?? [];
          lista.push({ rol: sr.rol, activo: sr.activo });
          mapaSubgruposPorPersona.set(sr.personaId, lista);
        }
      } catch {
        // Tolerar entornos donde aún no corrió la migración de subgrupos
      }
    }

    const verDisciplina = await this.puedeVerDisciplinaPastoral(usuario);

    let items = personas.map((p) => {
      const mins = mapaMinisteriosPorPersona.get(p.id) ?? [];
      const cels = mapaCelulasPorPersona.get(p.id) ?? [];
      const subs = mapaSubgruposPorPersona.get(p.id) ?? [];
      const estaSirviendo = calcularEstaSirviendo(
        mins.map((m) => ({ rolEnMinisterio: m.rolEnMinisterio, activa: true })),
        cels.map((c) => ({ rolEnCelula: c.rolEnCelula, activa: true })),
        subs
      );

      return {
        ...serializarPersona(p, verDisciplina),
        estaSirviendo,
        ministerios: mins,
        celulas: cels
      };
    });

    if (filtros.filtroServicio === "SIRVIENDO") {
      items = items.filter((item) => item.estaSirviendo);
    } else if (filtros.filtroServicio === "SIN_SERVICIO") {
      items = items.filter((item) => !item.estaSirviendo);
    }

    if (filtros.sinDiscipulador) {
      items = items.filter((item) => !item.tieneDiscipulador);
    }

    return {
      total: items.length,
      items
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
  public async obtenerPorId(
    @Param("id") id: string,
    @CurrentUser() usuario?: AuthenticatedUser
  ) {
    const persona = await this.personaRepository.buscarPorId(id);
    if (!persona) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        "No se encontró la persona solicitada."
      );
    }

    const [seguimientos, ministeriosActivos, grupoFamiliar, discipulador] =
      await Promise.all([
        this.seguimientoRepository.listarPorPersona(persona.id),
        this.ministerioRepository.listarActivos(),
        this.grupoFamiliarRepository.buscarPorPersonaId(persona.id),
        persona.discipuladorId
          ? this.personaRepository.buscarPorId(persona.discipuladorId)
          : Promise.resolve(null)
      ]);

    const grupoFamiliarDetalle = grupoFamiliar
      ? await hidratarGrupoFamiliar(grupoFamiliar, {
          personaRepository: this.personaRepository
        })
      : null;

    // Incluye asignaciones activas e históricas para la pestaña "Vínculos"
    const asignacionesMinisterio = ministeriosActivos
      .flatMap((ministerio) =>
        ministerio.integrantes
          .filter((i) => i.personaId === persona.id)
          .map((i) => ({
            ministerioId: ministerio.id,
            ministerioNombre: ministerio.nombre,
            esSensible: ministerio.esSensible,
            colorAcento: ministerio.colorAcento,
            logoUrl: ministerio.logoUrl,
            rolEnMinisterio: i.rolEnMinisterio,
            esEncargado: i.rolEnMinisterio === "TITULAR_LIDER",
            activa: i.activa,
            suspendidaPorDisciplina: i.suspendidaPorDisciplina === true,
            esExcepcionAutorizada: i.esExcepcionAutorizada,
            fechaAsignacion: i.fechaAsignacion.toISOString()
          }))
      )
      .sort((a, b) => Number(b.activa) - Number(a.activa));

    let celulasPersona: Array<{
      celulaId: string;
      celulaNombre: string;
      rolEnCelula: string;
      colorAcento: string;
      activa?: boolean;
      suspendidaPorDisciplina?: boolean;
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
              activo: boolean;
              suspendida_por_disciplina: boolean;
            }>
          >`
            SELECT
              c.id AS celula_id,
              c.nombre AS celula_nombre,
              ic.rol_en_celula,
              c.color_acento,
              ic.activo,
              ic.suspendida_por_disciplina
            FROM integrantes_celula ic
            INNER JOIN celulas c ON c.id = ic.celula_id
            WHERE ic.persona_id = ${persona.id}
              AND c.activa = true
            ORDER BY ic.activo DESC, c.nombre ASC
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
          colorAcento: cr.color_acento || "#005A70",
          activa: cr.activo,
          suspendidaPorDisciplina: cr.suspendida_por_disciplina === true
        }));
        usuarioVinculado = usrRows[0] ?? null;
      } catch {
        // Tolerar entornos de prueba sin tablas
      }
    }

    let subgruposPersona: Array<{
      id: string;
      subgrupoId: string;
      subgrupoNombre: string;
      ministerioId: string;
      ministerioNombre: string;
      rol: string;
      activo: boolean;
      suspendidaPorDisciplina: boolean;
      fechaAlta: string;
      fechaBaja: string | null;
    }> = [];

    if (typeof this.prisma?.asignacionSubgrupoRecord?.findMany === "function") {
      try {
        const subRows = await this.prisma.asignacionSubgrupoRecord.findMany({
          where: { personaId: persona.id },
          include: {
            subgrupo: {
              select: {
                id: true,
                nombre: true,
                ministerioId: true,
                activo: true,
                ministerio: { select: { nombre: true } }
              }
            }
          },
          orderBy: { fechaAlta: "desc" }
        });
        subgruposPersona = subRows.map((sr) => ({
          id: sr.id,
          subgrupoId: sr.subgrupo.id,
          subgrupoNombre: sr.subgrupo.nombre,
          ministerioId: sr.subgrupo.ministerioId,
          ministerioNombre: sr.subgrupo.ministerio.nombre,
          rol: sr.rol,
          activo: sr.activo && sr.subgrupo.activo,
          suspendidaPorDisciplina: sr.suspendidaPorDisciplina,
          fechaAlta: sr.fechaAlta.toISOString(),
          fechaBaja: sr.fechaBaja?.toISOString() ?? null
        }));
      } catch {
        // Tolerar entornos sin migración de subgrupos
      }
    }

    const estaSirviendo = calcularEstaSirviendo(
      asignacionesMinisterio,
      celulasPersona.map((c) => ({
        rolEnCelula: c.rolEnCelula,
        activa: c.activa
      })),
      subgruposPersona.map((s) => ({ rol: s.rol, activo: s.activo }))
    );

    const verDisciplina = await this.puedeVerDisciplinaPastoral(usuario);

    let puedeVerHistorialOperativo = verDisciplina;
    if (!puedeVerHistorialOperativo && usuario) {
      const alcance =
        await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
      const esEncargadoDeMinisterio = asignacionesMinisterio.some(
        (a) => a.activa && alcance.puedeGestionar(a.ministerioId)
      );
      const esEncargadoDeCelula = celulasPersona.some(
        (c) => c.activa && alcance.celulasEncargadoIds.includes(c.celulaId)
      );
      const esAutorDeSeguimientoLider =
        usuario.rol === RolSistema.LIDER_MINISTERIO &&
        seguimientos.some((s) => s.autorId === usuario.userId);
      puedeVerHistorialOperativo =
        esEncargadoDeMinisterio ||
        esEncargadoDeCelula ||
        esAutorDeSeguimientoLider;
    }

    let dniPersona: string | null = null;
    if (typeof this.prisma?.personaRecord?.findUnique === "function") {
      try {
        const dniRow = await this.prisma.personaRecord.findUnique({
          where: { id: persona.id },
          select: { dni: true }
        });
        dniPersona = dniRow?.dni ?? null;
      } catch {
        // Tolerar entornos sin columna dni
      }
    }

    return {
      ...serializarPersona(persona, verDisciplina, dniPersona),
      puedeVerHistorialOperativo,
      discipuladorNombre: discipulador?.nombreCompleto ?? null,
      estaSirviendo,
      grupoFamiliar: grupoFamiliarDetalle,
      asignacionesMinisterio,
      celulas: celulasPersona,
      subgrupos: subgruposPersona,
      usuarioVinculado,
      seguimientosOperativos: puedeVerHistorialOperativo
        ? seguimientos.map((s) => ({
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
        : []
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
    const previa =
      typeof this.prisma?.personaRecord?.findUnique === "function"
        ? await this.prisma.personaRecord
            .findUnique({ where: { id: personaId } })
            .catch(() => null)
        : null;

    const res = await this.actualizarDatosPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });

    if (
      datos.dni !== undefined &&
      typeof this.prisma?.personaRecord?.update === "function"
    ) {
      if (datos.dni !== null) {
        const duplicado = await this.prisma.personaRecord.findFirst({
          where: { dni: datos.dni, id: { not: personaId } },
          select: { id: true, nombre: true, apellido: true }
        });
        if (duplicado) {
          throw new BadRequestException({
            statusCode: 400,
            message: `Ya existe otra persona registrada con ese DNI (${duplicado.apellido} ${duplicado.nombre}).`
          });
        }
      }
      await this.prisma.personaRecord.update({
        where: { id: personaId },
        data: { dni: datos.dni }
      });
    }

    const cambios: Array<{ campo: string; antes: string; despues: string }> =
      [];
    if (previa) {
      const comparaciones: Array<[string, unknown, unknown]> = [];
      if (datos.dni !== undefined) {
        comparaciones.push(["DNI", previa.dni, datos.dni]);
      }
      if (datos.nombre !== undefined) {
        comparaciones.push(["Nombre", previa.nombre, datos.nombre]);
      }
      if (datos.apellido !== undefined) {
        comparaciones.push(["Apellido", previa.apellido, datos.apellido]);
      }
      if (datos.telefono !== undefined) {
        comparaciones.push([
          "Teléfono",
          previa.telefonoNormalizado,
          datos.telefono
        ]);
      }
      if (datos.email !== undefined) {
        comparaciones.push(["Correo", previa.email, datos.email]);
      }
      if (datos.fechaNacimiento !== undefined) {
        comparaciones.push([
          "Fecha de nacimiento",
          previa.fechaNacimiento,
          datos.fechaNacimiento
        ]);
      }
      if (datos.sexo !== undefined) {
        comparaciones.push(["Sexo", previa.sexo, datos.sexo]);
      }
      if (datos.estadoCivil !== undefined) {
        comparaciones.push([
          "Estado civil",
          previa.estadoCivil,
          datos.estadoCivil
        ]);
      }
      if (datos.barrioZona !== undefined) {
        comparaciones.push([
          "Barrio / Dirección",
          previa.barrioZona,
          datos.barrioZona
        ]);
      }
      if (datos.domicilio !== undefined) {
        comparaciones.push([
          "Domicilio",
          previa.domicilio,
          datos.domicilio
        ]);
      }
      if (datos.tutorNombre !== undefined) {
        comparaciones.push([
          "Padre / Madre / Tutor",
          previa.tutorNombre,
          datos.tutorNombre
        ]);
      }
      if (datos.telefonoEmergencia !== undefined) {
        comparaciones.push([
          "Teléfono de emergencia",
          previa.telefonoEmergencia,
          datos.telefonoEmergencia
        ]);
      }
      if (datos.fechaVisita !== undefined) {
        comparaciones.push([
          "Primera visita",
          previa.fechaVisita,
          datos.fechaVisita
        ]);
      }
      if (datos.fechaBautismo !== undefined) {
        comparaciones.push([
          "Fecha de bautismo",
          previa.fechaBautismo,
          datos.fechaBautismo
        ]);
      }
      if (datos.iglesiaOrigen !== undefined) {
        comparaciones.push([
          "Iglesia de origen",
          previa.iglesiaOrigen,
          datos.iglesiaOrigen
        ]);
      }
      for (const [campo, valAntes, valDespues] of comparaciones) {
        const antesStr = formatearValorAuditoria(valAntes);
        const despuesStr = formatearValorAuditoria(valDespues);
        if (antesStr !== despuesStr) {
          cambios.push({ campo, antes: antesStr, despues: despuesStr });
        }
      }
    }

    const snapshotAntes = previa
      ? {
          nombre: previa.nombre,
          apellido: previa.apellido,
          dni: previa.dni,
          telefonoNormalizado: previa.telefonoNormalizado,
          email: previa.email,
          fechaNacimiento: previa.fechaNacimiento,
          fechaVisita: previa.fechaVisita,
          fechaBautismo: previa.fechaBautismo,
          sexo: previa.sexo,
          estadoCivil: previa.estadoCivil,
          barrioZona: previa.barrioZona,
          domicilio: previa.domicilio,
          tutorNombre: previa.tutorNombre,
          telefonoEmergencia: previa.telefonoEmergencia,
          iglesiaOrigen: previa.iglesiaOrigen
        }
      : null;
    const snapshotDespues = previa
      ? {
          nombre: datos.nombre !== undefined ? datos.nombre : previa.nombre,
          apellido:
            datos.apellido !== undefined ? datos.apellido : previa.apellido,
          dni: datos.dni !== undefined ? datos.dni : previa.dni,
          telefonoNormalizado:
            datos.telefono !== undefined
              ? datos.telefono
              : previa.telefonoNormalizado,
          email: datos.email !== undefined ? datos.email : previa.email,
          fechaNacimiento:
            datos.fechaNacimiento !== undefined
              ? datos.fechaNacimiento
              : previa.fechaNacimiento,
          fechaVisita:
            datos.fechaVisita !== undefined
              ? datos.fechaVisita
              : previa.fechaVisita,
          fechaBautismo:
            datos.fechaBautismo !== undefined
              ? datos.fechaBautismo
              : previa.fechaBautismo,
          sexo: datos.sexo !== undefined ? datos.sexo : previa.sexo,
          estadoCivil:
            datos.estadoCivil !== undefined
              ? datos.estadoCivil
              : previa.estadoCivil,
          barrioZona:
            datos.barrioZona !== undefined
              ? datos.barrioZona
              : previa.barrioZona,
          domicilio:
            datos.domicilio !== undefined
              ? datos.domicilio
              : previa.domicilio,
          tutorNombre:
            datos.tutorNombre !== undefined
              ? datos.tutorNombre
              : previa.tutorNombre,
          telefonoEmergencia:
            datos.telefonoEmergencia !== undefined
              ? datos.telefonoEmergencia
              : previa.telefonoEmergencia,
          iglesiaOrigen:
            datos.iglesiaOrigen !== undefined
              ? datos.iglesiaOrigen
              : previa.iglesiaOrigen
        }
      : null;

    const resumenCampos = unirListaCampos(cambios.map((c) => c.campo));
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_ACTUALIZADA",
      entidad: "Persona",
      entidadId: personaId,
      resumen: `${usuario.email} actualizó ${resumenCampos} de ${res.nombreCompleto ?? "una persona"}.`,
      reversible: Boolean(previa && cambios.length > 0),
      snapshotAntes,
      snapshotDespues,
      diff: cambios,
      metadata: cambios.length > 0 ? { cambios } : null
    });
    return res;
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
    const previa =
      typeof this.prisma?.personaRecord?.findUnique === "function"
        ? await this.prisma.personaRecord
            .findUnique({ where: { id: personaId } })
            .catch(() => null)
        : null;
    const res = await this.avanzarEtapaPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });
    const diffEtapa = [
      {
        campo: "Estado",
        antes:
          ETIQUETA_ESTADO_AUDITORIA[res.estadoAnterior] ?? res.estadoAnterior,
        despues:
          ETIQUETA_ESTADO_AUDITORIA[res.estadoActual] ?? res.estadoActual
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_ESTADO_CAMBIADO",
      entidad: "Persona",
      entidadId: personaId,
      resumen: `${usuario.email} cambió el estado de ${res.nombreCompleto ?? "una persona"} de ${ETIQUETA_ESTADO_AUDITORIA[res.estadoAnterior] ?? res.estadoAnterior} a ${ETIQUETA_ESTADO_AUDITORIA[res.estadoActual] ?? res.estadoActual}.`,
      reversible: Boolean(previa),
      snapshotAntes: previa
        ? {
            estado: previa.estado,
            estadoPrevio: previa.estadoPrevio,
            fechaBautismo: previa.fechaBautismo,
            tipoIncorporacion: previa.tipoIncorporacion,
            iglesiaOrigen: previa.iglesiaOrigen
          }
        : null,
      snapshotDespues: {
        estado: res.estadoActual
      },
      diff: diffEtapa,
      metadata: { cambios: diffEtapa }
    });
    return res;
  }

  @Patch(":id/estado")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Cambiar estado de ciclo de vida de una persona (7 estados)",
    description:
      "Valida transiciones con Patrón State, exige nota operativa RN-04 y cierra automáticamente asignaciones activas en ministerios y células al pasar a INACTIVO, TRASLADADO o FALLECIDO."
  })
  public async cambiarEstado(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    await this.asegurarPermisoModificarPersonas(usuario);
    const datos = validarConZod(CambiarEstadoPersonaSchema, body);
    const previa =
      typeof this.prisma?.personaRecord?.findUnique === "function"
        ? await this.prisma.personaRecord
            .findUnique({ where: { id: personaId } })
            .catch(() => null)
        : null;
    const resultado = await this.cambiarEstadoPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });

    let celulasCerradas = 0;
    if (
      esEstadoSalida(datos.destino as EstadoPersona) &&
      typeof this.prisma?.$executeRaw === "function"
    ) {
      try {
        celulasCerradas = await this.prisma.$executeRaw`
          UPDATE integrantes_celula
          SET activo = false
          WHERE persona_id = ${personaId} AND activo = true
        `;
      } catch {
        // Tolerar entornos de prueba sin tabla de células
      }
    }

    const accionAuditoria =
      resultado.estadoActual === "INACTIVO"
        ? "PERSONA_INACTIVADA"
        : resultado.estadoAnterior === "INACTIVO" &&
            !esEstadoSalida(datos.destino as EstadoPersona)
          ? "PERSONA_REACTIVADA"
          : "PERSONA_ESTADO_CAMBIADO";

    const diffEstado = [
      {
        campo: "Estado",
        antes:
          ETIQUETA_ESTADO_AUDITORIA[resultado.estadoAnterior] ??
          resultado.estadoAnterior,
        despues:
          ETIQUETA_ESTADO_AUDITORIA[resultado.estadoActual] ??
          resultado.estadoActual
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: accionAuditoria,
      entidad: "Persona",
      entidadId: personaId,
      resumen: `${usuario.email} cambió el estado de ${resultado.nombreCompleto ?? "una persona"} de ${ETIQUETA_ESTADO_AUDITORIA[resultado.estadoAnterior] ?? resultado.estadoAnterior} a ${ETIQUETA_ESTADO_AUDITORIA[resultado.estadoActual] ?? resultado.estadoActual}.`,
      reversible: Boolean(previa),
      snapshotAntes: previa
        ? {
            estado: previa.estado,
            estadoPrevio: previa.estadoPrevio,
            fechaBautismo: previa.fechaBautismo,
            tipoIncorporacion: previa.tipoIncorporacion,
            iglesiaOrigen: previa.iglesiaOrigen
          }
        : null,
      snapshotDespues: {
        estado: resultado.estadoActual
      },
      diff: diffEstado,
      metadata: { cambios: diffEstado }
    });

    return {
      ...resultado,
      celulasCerradas
    };
  }

  @Patch(":id/disciplina")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Gestionar situación pastoral / disciplina (solo Pastores/Ancianos)",
    description:
      "Activa o levanta la bandera de disciplina pastoral. Opcionalmente cierra asignaciones activas en ministerios y células."
  })
  public async actualizarDisciplina(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const datos = validarConZod(ActualizarDisciplinaPersonaSchema, body);
    const resultado = await this.actualizarDisciplinaPersonaUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      datos
    });

    return resultado;
  }

  @Post(":id/seguimientos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Registrar seguimiento operativo rápido en el historial de la persona (RN-04)"
  })
  public async registrarSeguimientoOperativo(
    @Param("id") personaId: string,
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ) {
    const persona = await this.personaRepository.buscarPorId(personaId);
    if (!persona) {
      throw new DomainError(
        "PERSONA_NO_ENCONTRADA",
        "No se encontró la persona solicitada."
      );
    }

    const datos = validarConZod(RegistrarSeguimientoOperativoPersonaSchema, body);
    const ahora = new Date();
    const seguimiento = new Seguimiento({
      personaId: persona.id,
      tipo: (datos.tipo as TipoSeguimiento) ?? TipoSeguimiento.CONTACTO_PASTORAL,
      fecha: ahora,
      autorId: usuario.userId,
      nota: datos.nota,
      estadoAnterior: persona.estado,
      estadoNuevo: persona.estado,
      completado: true,
      fechaCompletado: ahora
    });

    await this.seguimientoRepository.guardar(seguimiento);

    return {
      id: seguimiento.id,
      tipo: seguimiento.tipo,
      fecha: seguimiento.fecha.toISOString(),
      autorId: seguimiento.autorId,
      nota: seguimiento.nota,
      estadoAnterior: seguimiento.estadoAnterior,
      estadoNuevo: seguimiento.estadoNuevo,
      completado: seguimiento.completado,
      fechaCompletado: seguimiento.fechaCompletado?.toISOString() ?? null,
      mensaje: "Seguimiento operativo registrado en la ficha."
    };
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
    const previa =
      typeof this.prisma?.personaRecord?.findUnique === "function"
        ? await this.prisma.personaRecord
            .findUnique({ where: { id: personaId } })
            .catch(() => null)
        : null;
    const res = await this.promoverAMiembroUseCase.ejecutar(datos);
    const diffPromocion = [
      {
        campo: "Estado",
        antes:
          previa?.estado
            ? (ETIQUETA_ESTADO_AUDITORIA[previa.estado] ?? previa.estado)
            : "Etapa previa",
        despues: "Miembro Bautizado"
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_ESTADO_CAMBIADO",
      entidad: "Persona",
      entidadId: personaId,
      resumen: `${usuario.email} promovió a ${res.nombreCompleto ?? "una persona"} a Miembro Bautizado.`,
      reversible: Boolean(previa),
      snapshotAntes: previa
        ? {
            estado: previa.estado,
            estadoPrevio: previa.estadoPrevio,
            fechaBautismo: previa.fechaBautismo,
            tipoIncorporacion: previa.tipoIncorporacion,
            iglesiaOrigen: previa.iglesiaOrigen
          }
        : null,
      snapshotDespues: {
        estado: "MIEMBRO_BAUTIZADO"
      },
      diff: diffPromocion,
      metadata: { cambios: diffPromocion }
    });
    return res;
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
    const previa =
      typeof this.prisma?.personaRecord?.findUnique === "function"
        ? await this.prisma.personaRecord
            .findUnique({ where: { id: personaId } })
            .catch(() => null)
        : null;
    const res = await this.eliminarPersonaPorErrorUseCase.ejecutar({
      personaId,
      actorUsuarioId: usuario.userId,
      motivo: datos.motivo
    });
    const nombrePersona = previa
      ? `${previa.nombre} ${previa.apellido}`.trim()
      : "una persona";
    const diffBaja = [
      {
        campo: "Estado de registro",
        antes: "Activo",
        despues: "Eliminado (baja lógica)"
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Personas",
      accion: "PERSONA_ELIMINADA_LOGICA",
      entidad: "Persona",
      entidadId: personaId,
      resumen: `${usuario.email} dio de baja lógica a ${nombrePersona} (motivo: ${datos.motivo}).`,
      reversible: Boolean(previa),
      snapshotAntes: previa
        ? {
            eliminado: false,
            motivoEliminacion: previa.motivoEliminacion
          }
        : null,
      snapshotDespues: {
        eliminado: true,
        motivoEliminacion: datos.motivo
      },
      diff: diffBaja,
      metadata: { motivo: datos.motivo, cambios: diffBaja }
    });
    return res;
  }
}
