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
  CrearInvitacionDto,
  CrearInvitacionSchema,
  InicializarIglesiaDto,
  InicializarIglesiaSchema,
  InvitacionResumenDto,
  ResetearPasswordUsuarioDto,
  ResetearPasswordUsuarioSchema,
  RolSistema
} from "@sami/contracts";
import {
  Email,
  IIglesiaRepository,
  IInvitacionIglesiaRepository
} from "@sami/domain";
import {
  IGLESIA_REPOSITORY,
  INVITACION_REPOSITORY,
  USUARIO_REPOSITORY
} from "../infrastructure/auth/auth.tokens";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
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
    private readonly prisma?: PrismaService
  ) {}

  @Get("mi-alcance")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard)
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
    return this.inicializarIglesiaUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      nombre: body.nombre,
      localidad: body.localidad
    });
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
    return this.aceptarUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      token: body.token
    });
  }

  @Get("invitaciones")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Listar usuarios activos e invitaciones de la iglesia (solo ADMIN_PASTOR)"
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

    const usuariosDeIglesia = usuariosIglesiaLista
      .filter((u) => u.iglesiaId === iglesiaId)
      .map((u) => {
        const perm = mapaPermisos.get(u.id);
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
          creadoEn: u.creadoEn.toISOString()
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
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Crear y enviar una invitación por correo (solo ADMIN_PASTOR)"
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
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Revocar una invitación pendiente (solo ADMIN_PASTOR)"
  })
  public async revocarInvitacion(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") invitacionId: string
  ) {
    return this.revocarUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      invitacionId
    });
  }

  @Post("usuarios/:id/reset-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Resetear contraseña de un usuario (solo ADMIN_PASTOR)"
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
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Activar o desactivar un usuario (solo ADMIN_PASTOR)"
  })
  public async cambiarEstadoUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(CambiarEstadoUsuarioSchema))
    body: CambiarEstadoUsuarioDto
  ) {
    return this.administrarUsuarioUseCase.cambiarEstado({
      actorUsuarioId: usuario.userId,
      objetivoUsuarioId,
      activo: body.activo
    });
  }

  @Patch("usuarios/:id/rol")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Asignar o cambiar rol y permisos pastorales (solo ADMIN_PASTOR)"
  })
  public async actualizarRolUsuario(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string,
    @Body(new ZodValidationPipe(ActualizarRolUsuarioSchema))
    body: ActualizarRolUsuarioDto
  ) {
    return this.administrarUsuarioUseCase.actualizarRol({
      actorUsuarioId: usuario.userId,
      objetivoUsuarioId,
      rol: body.rol,
      esAncianoOPastor: body.esAncianoOPastor
    });
  }

  @Patch("usuarios/:id/permisos")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Configurar ministerios asociados y vistas personalizadas (Gestión o Solo Lectura) para un usuario"
  })
  public async actualizarPermisosUsuario(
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
    return {
      usuarioId: objetivoUsuarioId,
      mensaje: "Permisos y ministerios del usuario actualizados correctamente."
    };
  }

  @Patch("usuarios/:id/vincular-persona")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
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
}
