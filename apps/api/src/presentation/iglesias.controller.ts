import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  UseGuards
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags
} from "@nestjs/swagger";
import {
  AceptarInvitacionUseCase,
  AdministrarUsuarioUseCase,
  InicializarNuevaIglesiaUseCase,
  InvitarUsuarioAIglesiaUseCase,
  ITokenService,
  IUsuarioRepository,
  RevocarInvitacionUseCase
} from "@sami/application";
import {
  AceptarInvitacionDto,
  AceptarInvitacionSchema,
  ActualizarPermisosUsuarioDto,
  ActualizarPermisosUsuarioSchema,
  ActualizarRolUsuarioDto,
  ActualizarRolUsuarioSchema,
  AuthResponseDto,
  CambiarEstadoUsuarioDto,
  CambiarEstadoUsuarioSchema,
  CodigoUnionIglesiaDto,
  ConfigurarUmbralAusenciasDto,
  ConfigurarUmbralAusenciasSchema,
  CrearCodigoUnionDto,
  CrearCodigoUnionSchema,
  CrearInvitacionDto,
  CrearInvitacionSchema,
  InicializarIglesiaDto,
  InicializarIglesiaSchema,
  InvitacionResumenDto,
  ResetearPasswordUsuarioDto,
  ResetearPasswordUsuarioSchema,
  RolSistema,
  UnirsePorCodigoDto,
  UnirsePorCodigoSchema
} from "@sami/contracts";
import { randomBytes, randomUUID } from "node:crypto";
import {
  Email,
  IIglesiaRepository,
  IInvitacionIglesiaRepository
} from "@sami/domain";
import {
  IGLESIA_REPOSITORY,
  INVITACION_REPOSITORY,
  TOKEN_SERVICE,
  USUARIO_REPOSITORY
} from "../infrastructure/auth/auth.tokens";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PresenciaRegistryService } from "../infrastructure/auth/presencia-registry.service";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import { AdminNotificacionesService } from "../infrastructure/notifications/admin-notificaciones.service";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

@ApiTags("Iglesias e Invitaciones")
@ApiBearerAuth()
@Controller("iglesias")
export class IglesiasController {
  constructor(
    @Inject(InicializarNuevaIglesiaUseCase)
    private readonly inicializarIglesiaUseCase: InicializarNuevaIglesiaUseCase,
    @Inject(InvitarUsuarioAIglesiaUseCase)
    private readonly invitarUseCase: InvitarUsuarioAIglesiaUseCase,
    @Inject(AceptarInvitacionUseCase)
    private readonly aceptarUseCase: AceptarInvitacionUseCase,
    @Inject(RevocarInvitacionUseCase)
    private readonly revocarUseCase: RevocarInvitacionUseCase,
    @Inject(AdministrarUsuarioUseCase)
    private readonly administrarUsuarioUseCase: AdministrarUsuarioUseCase,
    @Inject(INVITACION_REPOSITORY)
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    @Inject(IGLESIA_REPOSITORY)
    private readonly iglesiaRepository: IIglesiaRepository,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository: IUsuarioRepository,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService,
    @Optional()
    @Inject(TOKEN_SERVICE)
    private readonly tokenService?: ITokenService,
    @Optional()
    @Inject(AdminNotificacionesService)
    private readonly adminNotifService?: AdminNotificacionesService,
    @Optional()
    @Inject(PresenciaRegistryService)
    private readonly presenciaService?: PresenciaRegistryService
  ) {}

  @Get("configuracion/ausencias")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Obtener el umbral por defecto de ausencias consecutivas configurado para la iglesia"
  })
  public async obtenerConfiguracionAusencias(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ umbralAusenciasConsecutivas: number }> {
    if (!this.prisma || !usuario.iglesiaId) {
      return { umbralAusenciasConsecutivas: 3 };
    }
    const iglesia = await this.prisma.iglesiaRecord.findUnique({
      where: { id: usuario.iglesiaId },
      select: { umbralAusenciasConsecutivas: true }
    });
    return {
      umbralAusenciasConsecutivas: iglesia?.umbralAusenciasConsecutivas ?? 3
    };
  }

  @Patch("configuracion/ausencias")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Actualizar el umbral por defecto de ausencias consecutivas de la iglesia (solo ADMIN_PASTOR)"
  })
  public async actualizarConfiguracionAusencias(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ConfigurarUmbralAusenciasSchema))
    body: ConfigurarUmbralAusenciasDto
  ): Promise<{ umbralAusenciasConsecutivas: number; mensaje: string }> {
    if (!this.prisma || !usuario.iglesiaId) {
      throw new BadRequestException("Iglesia activa no disponible.");
    }
    const prev = await this.prisma.iglesiaRecord.findUnique({
      where: { id: usuario.iglesiaId },
      select: { umbralAusenciasConsecutivas: true, nombre: true }
    });
    const actualizada = await this.prisma.iglesiaRecord.update({
      where: { id: usuario.iglesiaId },
      data: { umbralAusenciasConsecutivas: body.umbralAusenciasConsecutivas },
      select: { umbralAusenciasConsecutivas: true }
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Configuracion",
      accion: "CONFIG_IGLESIA_ACTUALIZADA",
      entidad: "Iglesia",
      entidadId: usuario.iglesiaId,
      resumen: `${usuario.email} actualizó el umbral de ausencias consecutivas a ${body.umbralAusenciasConsecutivas} encuentros.`,
      reversible: Boolean(prev),
      snapshotAntes: prev
        ? { umbralAusenciasConsecutivas: prev.umbralAusenciasConsecutivas }
        : null,
      snapshotDespues: {
        umbralAusenciasConsecutivas: actualizada.umbralAusenciasConsecutivas
      }
    });
    return {
      umbralAusenciasConsecutivas: actualizada.umbralAusenciasConsecutivas,
      mensaje: `Umbral de acompañamiento actualizado a ${actualizada.umbralAusenciasConsecutivas} ausencias consecutivas.`
    };
  }

  @Get("mi-alcance")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Obtener el alcance efectivo y permisos de ministerios del usuario autenticado"
  })
  public async obtenerMiAlcance(@CurrentUser() usuario: AuthenticatedUser) {
    const [alcance, mapaSeg] = await Promise.all([
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      this.permisosMinisterioService.obtenerMapaRequiereSeguimiento()
    ]);

    const permisosMinisterios = Array.from(
      alcance.nivelesPorMinisterio.entries()
    ).map(([ministerioId, nivelAcceso]) => ({
      ministerioId,
      nivelAcceso
    }));

    const tieneSeguimientoHabilitado = alcance.esAdminGlobal
      ? false
      : alcance.idsPermitidos.some((id) => mapaSeg.get(id) !== false);

    return {
      esAdminGlobal: alcance.esAdminGlobal,
      verTodosMinisterios: alcance.verTodosMinisterios,
      puedeModificarPersonas: alcance.puedeModificarPersonas,
      verTodasCelulas: alcance.verTodasCelulas,
      esEncargadoDeCelula: alcance.celulasEncargadoIds.length > 0,
      puedeAccederCelulas: alcance.puedeAccederCelulas,
      celulasEncargadoIds: alcance.celulasEncargadoIds,
      permisosMinisterios,
      tieneSeguimientoHabilitado
    };
  }

  @Post("inicializar")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Inicializar una nueva iglesia (usuario SIN_IGLESIA)",
    description:
      "Crea una nueva congregación, asigna al usuario actual como ADMIN_PASTOR inicial y devuelve un JWT actualizado."
  })
  public async inicializarIglesia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(InicializarIglesiaSchema))
    body: InicializarIglesiaDto
  ) {
    const res = await this.inicializarIglesiaUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      nombre: body.nombre,
      localidad: body.localidad
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Configuracion",
      accion: "CONFIG_IGLESIA_ACTUALIZADA",
      entidad: "Iglesia",
      entidadId:
        res && typeof res === "object" && "iglesiaId" in res
          ? String((res as { iglesiaId?: string }).iglesiaId ?? "") || null
          : null,
      resumen: `${usuario.email} inicializó la configuración de la iglesia "${body.nombre}".`,
      reversible: false,
      snapshotDespues: {
        nombre: body.nombre,
        localidad: body.localidad ?? null
      }
    });
    return res;
  }

  @Get("invitaciones/pendientes-mias")
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Consultar invitaciones pendientes para el correo del usuario autenticado"
  })
  public async listarMisInvitacionesPendientes(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<InvitacionResumenDto[]> {
    const pendientes = await this.invitacionRepository.buscarPendientesPorEmail(
      Email.crear(usuario.email)
    );
    const ahora = new Date();
    const vigentes = pendientes.filter((i) => i.estaVigente(ahora));

    const items: InvitacionResumenDto[] = [];
    for (const inv of vigentes) {
      const iglesia = await this.iglesiaRepository.buscarPorId(inv.iglesiaId);
      items.push({
        id: inv.id,
        emailInvitado: inv.emailInvitado.valor,
        iglesiaId: inv.iglesiaId,
        iglesiaNombre: iglesia?.nombre ?? "Iglesia en SAMI",
        rolAsignado: inv.rolAsignado,
        personaIdOpcional: inv.personaIdOpcional,
        token: inv.token,
        estado: inv.estado,
        fechaExpiracion: inv.fechaExpiracion.toISOString(),
        creadoEn: inv.creadoEn.toISOString()
      });
    }
    return items;
  }

  @Post("invitaciones/aceptar")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Aceptar una invitación mediante su código/token",
    description:
      "Vincula la cuenta autenticada a la iglesia de la invitación y devuelve un JWT actualizado con estadoVinculacion = ACTIVO_EN_IGLESIA."
  })
  public async aceptarInvitacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(AceptarInvitacionSchema))
    body: AceptarInvitacionDto
  ): Promise<AuthResponseDto> {
    const res = await this.aceptarUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      token: body.token
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      accion: "INVITACION_CANJEADA",
      entidad: "Invitacion",
      resumen: `Aceptó invitación personal (${res.usuario.email}) con rol ${res.usuario.rol}`,
      metadata: {
        tipo: "INVITACION_PERSONAL",
        iglesiaId: res.usuario.iglesiaId,
        rolAsignado: res.usuario.rol,
        email: res.usuario.email
      }
    });
    this.adminNotifService?.notificarInvitacionCanjeadaEnSegundoPlano({
      emailUsuario: res.usuario.email,
      codigo: "Invitación personal",
      iglesiaNombre: res.usuario.iglesiaId ?? "Iglesia vinculada",
      rolAsignado: res.usuario.rol
    });
    return res;
  }

  @Get("invitaciones")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Listar usuarios activos e invitaciones de la iglesia (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async listarPanelUsuariosEInvitaciones(
    @CurrentUser() usuario: AuthenticatedUser
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const [invitaciones, usuariosIglesiaLista, iglesia, mapaPermisos] =
      await Promise.all([
        this.invitacionRepository.listarPorIglesia(iglesiaId),
        this.usuarioRepository.listarPorIglesia
          ? this.usuarioRepository.listarPorIglesia(iglesiaId)
          : this.usuarioRepository.listarActivos(),
        this.iglesiaRepository.buscarPorId(iglesiaId),
        this.permisosMinisterioService.listarMapaPermisosPorIglesia(iglesiaId)
      ]);

    const lastSeenDbMap = new Map<string, Date | null>();
    if (
      usuario.esSuperAdmin === true &&
      this.prisma?.usuarioRecord?.findMany
    ) {
      try {
        const lastSeenRows = await this.prisma.usuarioRecord.findMany({
          where: { iglesiaId },
          select: { id: true, lastSeenAt: true }
        });
        for (const r of lastSeenRows) {
          lastSeenDbMap.set(r.id, r.lastSeenAt ?? null);
        }
      } catch {
        // Silencioso: no bloquear el listado de usuarios si aún no corrió la migración
      }
    }

    const usuariosDeIglesia = usuariosIglesiaLista
      .filter((u) => u.iglesiaId === iglesiaId)
      .map((u) => {
        const perm = mapaPermisos.get(u.id);
        const presencia =
          usuario.esSuperAdmin === true && this.presenciaService
            ? this.presenciaService.obtenerEstadoUsuario(
                u.id,
                lastSeenDbMap.get(u.id) ?? null
              )
            : null;
        return {
          id: u.id,
          email: u.email.valor,
          rol: u.rol,
          activo: u.activo,
          esAncianoOPastor: u.esAncianoOPastor,
          verTodosMinisterios: perm?.verTodosMinisterios ?? false,
          puedeModificarPersonas:
            u.rol === RolSistema.ADMIN_PASTOR
              ? true
              : (perm?.puedeModificarPersonas ?? false),
          verTodasCelulas:
            u.rol === RolSistema.ADMIN_PASTOR
              ? true
              : (perm?.verTodasCelulas ?? false),
          permisosMinisterios: perm?.permisosMinisterios ?? [],
          proveedorAuth: u.proveedorAuth,
          personaId: u.personaId,
          avatarUrl: u.avatarUrl,
          creadoEn: u.creadoEn.toISOString(),
          ...(presencia
            ? {
                enLinea: presencia.enLinea,
                lastSeenAt: presencia.lastSeenAt,
                appActiva: presencia.appActiva ?? null
              }
            : {})
        };
      });

    const baseWeb = (
      process.env["WEB_APP_URL"]?.trim() || "http://localhost:3000"
    ).replace(/\/+$/, "");

    let usuariosSinIglesia: Array<{
      id: string;
      email: string;
      proveedorAuth: string;
      creadoEn: string;
    }> = [];

    if (typeof this.prisma?.$queryRaw === "function") {
      try {
        const rows = await this.prisma.$queryRaw<
          Array<{
            id: string;
            email: string;
            proveedor_auth: string;
            creado_en: Date;
          }>
        >`
          SELECT id, email, proveedor_auth, creado_en
          FROM usuarios
          WHERE iglesia_id IS NULL AND activo = true
          ORDER BY creado_en DESC
          LIMIT 100
        `;
        usuariosSinIglesia = rows.map((r) => ({
          id: r.id,
          email: r.email,
          proveedorAuth: r.proveedor_auth,
          creadoEn: r.creado_en.toISOString()
        }));
      } catch {
        usuariosSinIglesia = [];
      }
    }

    return {
      iglesia: iglesia
        ? {
            id: iglesia.id,
            nombre: iglesia.nombre,
            localidad: iglesia.localidad
          }
        : null,
      usuarios: usuariosDeIglesia,
      usuariosSinIglesia,
      invitaciones: invitaciones.map((inv) => ({
        id: inv.id,
        emailInvitado: inv.emailInvitado.valor,
        iglesiaId: inv.iglesiaId,
        iglesiaNombre: iglesia?.nombre,
        rolAsignado: inv.rolAsignado,
        personaIdOpcional: inv.personaIdOpcional,
        token: inv.token,
        estado: inv.estado,
        fechaExpiracion: inv.fechaExpiracion.toISOString(),
        creadoEn: inv.creadoEn.toISOString(),
        enlaceAceptacion: `${baseWeb}/login?invitacion=${encodeURIComponent(inv.token)}`
      }))
    };
  }

  @Post("invitaciones")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Crear y enviar una invitación por correo (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async crearInvitacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearInvitacionSchema))
    body: CrearInvitacionDto
  ): Promise<InvitacionResumenDto> {
    return this.invitarUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      emailInvitado: body.emailInvitado,
      rolAsignado: body.rolAsignado,
      personaIdOpcional: body.personaIdOpcional ?? null,
      urlBaseWeb: process.env["WEB_APP_URL"]?.trim() || "http://localhost:3000"
    });
  }

  @Delete("invitaciones/:id")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Revocar una invitación pendiente (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async revocarInvitacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") invitacionId: string
  ) {
    const res = await this.revocarUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      invitacionId
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Usuarios",
      accion: "INVITACION_REVOCADA",
      entidad: "Invitacion",
      entidadId: invitacionId,
      resumen: `${usuario.email} revocó una invitación pendiente.`,
      reversible: false
    });
    return res;
  }

  @Post("usuarios/:id/reset-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Resetear contraseña de un usuario (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async resetearPasswordUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(ResetearPasswordUsuarioSchema))
    body: ResetearPasswordUsuarioDto
  ) {
    return this.administrarUsuarioUseCase.resetearPassword({
      actorUsuarioId: usuario.userId,
      objetivoUsuarioId,
      nuevaPassword: body.nuevaPassword
    });
  }

  @Patch("usuarios/:id/estado")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Activar o desactivar un usuario (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async cambiarEstadoUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(CambiarEstadoUsuarioSchema))
    body: CambiarEstadoUsuarioDto
  ) {
    const prev =
      typeof this.prisma?.usuarioRecord?.findUnique === "function"
        ? await this.prisma.usuarioRecord
            .findUnique({
              where: { id: objetivoUsuarioId },
              select: { activo: true, email: true }
            })
            .catch(() => null)
        : null;
    const res = await this.administrarUsuarioUseCase.cambiarEstado({
      actorUsuarioId: usuario.userId,
      objetivoUsuarioId,
      activo: body.activo
    });
    const antesActivo = prev ? prev.activo : !body.activo;
    const diffEstado = [
      {
        campo: "Estado",
        antes: antesActivo ? "Activo" : "Inactivo",
        despues: body.activo ? "Activo" : "Inactivo"
      }
    ];
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Usuarios",
      accion: "USUARIO_ESTADO_ACTUALIZADO",
      entidad: "Usuario",
      entidadId: objetivoUsuarioId,
      resumen: `${usuario.email} ${body.activo ? "activó" : "desactivó"} la cuenta de ${prev?.email ?? "un usuario"}.`,
      reversible: Boolean(prev),
      snapshotAntes: prev ? { activo: prev.activo } : null,
      snapshotDespues: { activo: body.activo },
      diff: diffEstado,
      metadata: { cambios: diffEstado }
    });
    return res;
  }

  @Patch("usuarios/:id/rol")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Asignar o cambiar rol y permisos pastorales (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async actualizarRolUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(ActualizarRolUsuarioSchema))
    body: ActualizarRolUsuarioDto
  ) {
    const prev =
      typeof this.prisma?.usuarioRecord?.findUnique === "function"
        ? await this.prisma.usuarioRecord
            .findUnique({
              where: { id: objetivoUsuarioId },
              select: { rol: true, esAncianoOPastor: true, email: true }
            })
            .catch(() => null)
        : null;
    const res = await this.administrarUsuarioUseCase.actualizarRol({
      actorUsuarioId: usuario.userId,
      objetivoUsuarioId,
      rol: body.rol,
      esAncianoOPastor: body.esAncianoOPastor
    });
    const diffRol: Array<{ campo: string; antes: string; despues: string }> = [
      {
        campo: "Rol",
        antes: prev?.rol ?? "Rol anterior",
        despues: body.rol
      }
    ];
    if (
      prev &&
      body.esAncianoOPastor !== undefined &&
      prev.esAncianoOPastor !== body.esAncianoOPastor
    ) {
      diffRol.push({
        campo: "Pastor / Anciano",
        antes: prev.esAncianoOPastor ? "Sí" : "No",
        despues: body.esAncianoOPastor ? "Sí" : "No"
      });
    }
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Usuarios",
      accion: "USUARIO_ROL_ACTUALIZADO",
      entidad: "Usuario",
      entidadId: objetivoUsuarioId,
      resumen: `${usuario.email} actualizó el rol de ${prev?.email ?? "un usuario"} a ${body.rol}.`,
      reversible: Boolean(prev),
      snapshotAntes: prev
        ? { rol: prev.rol, esAncianoOPastor: prev.esAncianoOPastor }
        : null,
      snapshotDespues: {
        rol: body.rol,
        esAncianoOPastor:
          body.esAncianoOPastor ?? prev?.esAncianoOPastor ?? false
      },
      diff: diffRol,
      metadata: { cambios: diffRol }
    });
    return res;
  }

  @Patch("usuarios/:id/permisos")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary:
      "Configurar ministerios asociados y vistas personalizadas (Gestión o Solo Lectura) para un usuario"
  })
  public async actualizarPermisosUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(ActualizarPermisosUsuarioSchema))
    body: ActualizarPermisosUsuarioDto
  ) {
    await this.permisosMinisterioService.actualizarPermisosUsuario({
      usuarioId: objetivoUsuarioId,
      verTodosMinisterios: body.verTodosMinisterios,
      puedeModificarPersonas: body.puedeModificarPersonas,
      verTodasCelulas: body.verTodasCelulas,
      permisosMinisterios: body.permisosMinisterios
    });
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Usuarios",
      accion: "USUARIO_PERMISOS_MINISTERIO_ACTUALIZADOS",
      entidad: "Usuario",
      entidadId: objetivoUsuarioId,
      resumen: `${usuario.email} actualizó los permisos de ministerios y accesos de un usuario.`,
      reversible: false,
      snapshotDespues: {
        verTodosMinisterios: body.verTodosMinisterios,
        puedeModificarPersonas: body.puedeModificarPersonas,
        verTodasCelulas: body.verTodasCelulas,
        cantidadPermisosMinisterio: body.permisosMinisterios?.length ?? 0
      }
    });
    return {
      usuarioId: objetivoUsuarioId,
      mensaje: "Permisos y ministerios del usuario actualizados correctamente."
    };
  }

  @Patch("usuarios/:id/vincular-persona")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary:
      "Vincular o desvincular una cuenta de usuario con una ficha del directorio de personas"
  })
  public async vincularUsuarioAPersona(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body() body: { personaId?: string | null }
  ) {
    if (!this.prisma) {
      throw new BadRequestException("Servicio de base de datos no disponible.");
    }

    const personaId = body?.personaId?.trim() || null;
    const usuarioObj = await this.prisma.usuarioRecord.findUnique({
      where: { id: objetivoUsuarioId }
    });

    if (!usuarioObj) {
      throw new NotFoundException("No se encontró el usuario indicado.");
    }
    if (
      usuarioObj.iglesiaId &&
      actor.iglesiaId &&
      usuarioObj.iglesiaId !== actor.iglesiaId
    ) {
      throw new NotFoundException(
        "El usuario no pertenece a esta congregación."
      );
    }

    if (personaId) {
      const persona = await this.prisma.personaRecord.findFirst({
        where: { id: personaId, eliminado: false }
      });
      if (!persona) {
        throw new NotFoundException(
          "No se encontró la persona en el directorio."
        );
      }

      // Verificar si otra cuenta ya está vinculada a esa misma persona
      const otroUsuario = await this.prisma.usuarioRecord.findFirst({
        where: {
          personaId,
          id: { not: objetivoUsuarioId }
        }
      });
      if (otroUsuario) {
        throw new BadRequestException(
          `Esta ficha ya está vinculada al usuario ${otroUsuario.email}. Desvinculala primero si querés cambiarla.`
        );
      }
    }

    const actualizado = await this.prisma.usuarioRecord.update({
      where: { id: objetivoUsuarioId },
      data: { personaId },
      select: {
        id: true,
        email: true,
        rol: true,
        activo: true,
        personaId: true
      }
    });

    return {
      usuario: actualizado,
      mensaje: personaId
        ? `Usuario ${actualizado.email} vinculado a la ficha correctamente.`
        : `Usuario ${actualizado.email} desvinculado de la ficha.`
    };
  }

  // =========================================================================
  // CÓDIGOS DE UNIÓN TEMPORAL (TALLERES / ONBOARDING MASIVO)
  // =========================================================================

  @Get("codigos-union")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Listar códigos de unión temporal (activos y vencidos)"
  })
  public async listarCodigosUnion(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<CodigoUnionIglesiaDto[]> {
    if (!this.prisma || !usuario.iglesiaId) return [];
    const rows = await this.prisma.codigoUnionIglesiaRecord.findMany({
      where: { iglesiaId: usuario.iglesiaId },
      orderBy: { creadoEn: "desc" },
      take: 50
    });
    return rows.map((r) => ({
      id: r.id,
      iglesiaId: r.iglesiaId,
      codigo: r.codigo,
      creadoPorId: r.creadoPorId,
      expiraEn: r.expiraEn.toISOString(),
      maxUsos: r.maxUsos,
      usosActuales: r.usosActuales,
      requiereAprobacion: r.requiereAprobacion,
      activo: r.activo,
      creadoEn: r.creadoEn.toISOString()
    }));
  }

  @Post("codigos-union")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Generar código/link de unión temporal (2h, 24h o 7d)"
  })
  public async crearCodigoUnion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearCodigoUnionSchema))
    body: CrearCodigoUnionDto
  ): Promise<CodigoUnionIglesiaDto> {
    if (!this.prisma || !usuario.iglesiaId) {
      throw new BadRequestException("Iglesia activa no disponible.");
    }

    const horas =
      body.vigencia === "2h" ? 2 : body.vigencia === "7d" ? 24 * 7 : 24;
    const expiraEn = new Date(Date.now() + horas * 60 * 60 * 1000);
    const sufijo = randomBytes(3).toString("hex").toUpperCase().slice(0, 4);
    const codigo = `RIO-${sufijo}`;

    const creado = await this.prisma.codigoUnionIglesiaRecord.create({
      data: {
        id: randomUUID(),
        iglesiaId: usuario.iglesiaId,
        codigo,
        creadoPorId: usuario.userId,
        expiraEn,
        maxUsos: body.maxUsos ?? null,
        usosActuales: 0,
        requiereAprobacion: Boolean(body.requiereAprobacion),
        activo: true
      }
    });

    return {
      id: creado.id,
      iglesiaId: creado.iglesiaId,
      codigo: creado.codigo,
      creadoPorId: creado.creadoPorId,
      expiraEn: creado.expiraEn.toISOString(),
      maxUsos: creado.maxUsos,
      usosActuales: creado.usosActuales,
      requiereAprobacion: creado.requiereAprobacion,
      activo: creado.activo,
      creadoEn: creado.creadoEn.toISOString()
    };
  }

  @Delete("codigos-union/:id")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary: "Revocar inmediatamente un código de unión temporal"
  })
  public async revocarCodigoUnion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ mensaje: string }> {
    if (!this.prisma || !usuario.iglesiaId) {
      throw new BadRequestException("Iglesia activa no disponible.");
    }
    const res = await this.prisma.codigoUnionIglesiaRecord.updateMany({
      where: { id, iglesiaId: usuario.iglesiaId },
      data: { activo: false }
    });
    if (res.count === 0) {
      throw new NotFoundException("No se encontró el código de unión.");
    }
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Usuarios",
      accion: "CODIGO_TEMPORAL_REVOCADO",
      entidad: "CodigoUnionIglesia",
      entidadId: id,
      resumen: `${usuario.email} revocó un código de unión temporal.`,
      reversible: false
    });
    return { mensaje: "Código de unión revocado." };
  }

  @Post("unirse-por-codigo")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: "Vincular al usuario autenticado a una iglesia mediante código temporal"
  })
  public async unirsePorCodigo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(UnirsePorCodigoSchema))
    body: UnirsePorCodigoDto
  ) {
    if (!this.prisma) {
      throw new BadRequestException("Servicio de base de datos no disponible.");
    }

    const codigoNorm = body.codigo.trim().toUpperCase();
    const registro = await this.prisma.codigoUnionIglesiaRecord.findUnique({
      where: { codigo: codigoNorm },
      include: { iglesia: { select: { id: true, nombre: true, activo: true } } }
    });

    if (!registro || !registro.activo) {
      throw new BadRequestException(
        "El código de unión no existe o fue revocado."
      );
    }
    if (registro.expiraEn.getTime() < Date.now()) {
      throw new BadRequestException("Este código de unión ya expiró.");
    }
    if (
      registro.maxUsos !== null &&
      registro.usosActuales >= registro.maxUsos
    ) {
      throw new BadRequestException(
        "Este código de unión alcanzó su límite máximo de usos."
      );
    }

    const nuevoEstado = registro.requiereAprobacion
      ? "PENDIENTE_APROBACION"
      : "ACTIVO_EN_IGLESIA";

    const actualizado = await this.prisma.$transaction(async (tx) => {
      await tx.codigoUnionIglesiaRecord.update({
        where: { id: registro.id },
        data: { usosActuales: { increment: 1 } }
      });

      return tx.usuarioRecord.update({
        where: { id: usuario.userId },
        data: {
          iglesiaId: registro.iglesiaId,
          rol: "SERVIDOR",
          esAncianoOPastor: false,
          verTodosMinisterios: false,
          puedeModificarPersonas: false,
          verTodasCelulas: false,
          estadoVinculacion: nuevoEstado
        }
      });
    });

    const tokens = this.tokenService
      ? await this.tokenService.generarTokens({
          sub: actualizado.id,
          email: actualizado.email,
          rol: actualizado.rol as RolSistema,
          personaId: actualizado.personaId,
          iglesiaId: actualizado.iglesiaId,
          estadoVinculacion: actualizado.estadoVinculacion as
            | "SIN_IGLESIA"
            | "PENDIENTE_APROBACION"
            | "ACTIVO_EN_IGLESIA",
          esSuperAdmin: actualizado.esSuperAdmin
        })
      : null;

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      accion: "INVITACION_CANJEADA",
      entidad: "Invitacion",
      entidadId: registro.id,
      resumen: `Canjeó código ${codigoNorm} en ${registro.iglesia.nombre} (${actualizado.rol})`,
      metadata: {
        codigo: codigoNorm,
        iglesiaId: registro.iglesiaId,
        iglesiaNombre: registro.iglesia.nombre,
        rolAsignado: actualizado.rol,
        email: actualizado.email
      }
    });
    this.adminNotifService?.notificarInvitacionCanjeadaEnSegundoPlano({
      emailUsuario: actualizado.email,
      codigo: codigoNorm,
      iglesiaNombre: registro.iglesia.nombre,
      rolAsignado: actualizado.rol
    });

    return {
      ...(tokens
        ? {
            accessToken: tokens.accessToken,
            refreshToken: tokens.refreshToken,
            expiresIn: tokens.expiresIn,
            usuario: {
              id: actualizado.id,
              email: actualizado.email,
              rol: actualizado.rol as RolSistema,
              activo: actualizado.activo,
              esAncianoOPastor: actualizado.esAncianoOPastor,
              esSuperAdmin: actualizado.esSuperAdmin,
              personaId: actualizado.personaId,
              iglesiaId: actualizado.iglesiaId,
              proveedorAuth: actualizado.proveedorAuth,
              estadoVinculacion: actualizado.estadoVinculacion,
              avatarUrl: actualizado.avatarUrl ?? null
            }
          }
        : {}),
      iglesiaId: registro.iglesiaId,
      iglesiaNombre: registro.iglesia.nombre,
      estadoVinculacion: actualizado.estadoVinculacion,
      rol: actualizado.rol,
      mensaje: registro.requiereAprobacion
        ? `Solicitud enviada a ${registro.iglesia.nombre}. Un administrador aprobará tu ingreso.`
        : `¡Bienvenido! Te uniste a ${registro.iglesia.nombre} como Servidor.`
    };
  }
}
