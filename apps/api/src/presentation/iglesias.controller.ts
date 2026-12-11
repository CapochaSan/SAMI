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
  ApiOperation,
  ApiTags
} from "@nestjs/swagger";
import {
  AceptarInvitacionUseCase,
  InicializarNuevaIglesiaUseCase,
  InvitarUsuarioAIglesiaUseCase,
  IUsuarioRepository,
  RevocarInvitacionUseCase
} from "@sami/application";
import {
  AceptarInvitacionDto,
  AceptarInvitacionSchema,
  AuthResponseDto,
  CrearInvitacionDto,
  CrearInvitacionSchema,
  InicializarIglesiaDto,
  InicializarIglesiaSchema,
  InvitacionResumenDto,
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
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";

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
    @Inject(INVITACION_REPOSITORY)
    private readonly invitacionRepository: IInvitacionIglesiaRepository,
    @Inject(IGLESIA_REPOSITORY)
    private readonly iglesiaRepository: IIglesiaRepository,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository: IUsuarioRepository
  ) {}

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
    const [invitaciones, usuariosActivos, iglesia] = await Promise.all([
      this.invitacionRepository.listarPorIglesia(iglesiaId),
      this.usuarioRepository.listarActivos(),
      this.iglesiaRepository.buscarPorId(iglesiaId)
    ]);

    const usuariosDeIglesia = usuariosActivos
      .filter((u) => u.iglesiaId === iglesiaId)
      .map((u) => ({
        id: u.id,
        email: u.email.valor,
        rol: u.rol,
        esAncianoOPastor: u.esAncianoOPastor,
        proveedorAuth: u.proveedorAuth,
        personaId: u.personaId,
        creadoEn: u.creadoEn.toISOString()
      }));

    const baseWeb = (
      process.env["WEB_APP_URL"]?.trim() || "http://localhost:3000"
    ).replace(/\/+$/, "");

    return {
      iglesia: iglesia
        ? {
            id: iglesia.id,
            nombre: iglesia.nombre,
            localidad: iglesia.localidad
          }
        : null,
      usuarios: usuariosDeIglesia,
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
}
