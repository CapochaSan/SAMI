import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  AutenticarConGoogleUseCase,
  CompletarRegistroConCodigoUseCase,
  IPasswordHasher,
  ITokenService,
  IUsuarioRepository,
  LoginUseCase,
  ObtenerPerfilUsuarioUseCase,
  RegistrarUsuarioUseCase,
  SolicitarCodigoRegistroUseCase
} from "@sami/application";
import {
  ActualizarMiPerfilDto,
  ActualizarMiPerfilSchema,
  AuthResponseDto,
  CambiarMiPasswordDto,
  CambiarMiPasswordSchema,
  CreateUsuarioDto,
  CreateUsuarioSchema,
  HeartbeatDto,
  HeartbeatSchema,
  LoginGoogleDto,
  LoginGoogleSchema,
  LoginRequestDto,
  LoginRequestSchema,
  RolSistema,
  SolicitarCodigoRegistroDto,
  SolicitarCodigoRegistroSchema,
  SsoExchangeRequestDto,
  SsoExchangeRequestSchema,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";
import { ZodValidationPipe } from "../http/zod-validation.pipe";
import { PASSWORD_HASHER, TOKEN_SERVICE, USUARIO_REPOSITORY } from "./auth.tokens";
import {
  AuthResponseSwaggerDto,
  CreateUsuarioSwaggerDto,
  LoginSwaggerDto,
  UsuarioPerfilSwaggerDto
} from "./auth.swagger.dto";
import { CurrentUser } from "./current-user.decorator";
import { IglesiaActivaGuard } from "./iglesia-activa.guard";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { AuthenticatedUser } from "./jwt.strategy";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AdminNotificacionesService } from "../notifications/admin-notificaciones.service";
import { PrismaService } from "../prisma/prisma.service";
import { PresenciaRegistryService } from "./presencia-registry.service";
import { SsoTicketService } from "./sso-ticket.service";

@ApiTags("Autenticación y RBAC")
@Controller("auth")
export class AuthController {
  constructor(
    @Inject(LoginUseCase)
    private readonly loginUseCase: LoginUseCase,
    @Inject(RegistrarUsuarioUseCase)
    private readonly registrarUsuarioUseCase: RegistrarUsuarioUseCase,
    @Inject(ObtenerPerfilUsuarioUseCase)
    private readonly obtenerPerfilUsuarioUseCase: ObtenerPerfilUsuarioUseCase,
    @Inject(SolicitarCodigoRegistroUseCase)
    private readonly solicitarCodigoUseCase: SolicitarCodigoRegistroUseCase,
    @Inject(CompletarRegistroConCodigoUseCase)
    private readonly completarCodigoUseCase: CompletarRegistroConCodigoUseCase,
    @Inject(AutenticarConGoogleUseCase)
    private readonly autenticarGoogleUseCase: AutenticarConGoogleUseCase,
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository: IUsuarioRepository,
    @Optional()
    @Inject(AdminNotificacionesService)
    private readonly adminNotifService?: AdminNotificacionesService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService,
    @Optional()
    @Inject(SsoTicketService)
    private readonly ssoTicketService?: SsoTicketService,
    @Optional()
    @Inject(TOKEN_SERVICE)
    private readonly tokenService?: ITokenService,
    @Optional()
    @Inject(PASSWORD_HASHER)
    private readonly passwordHasher?: IPasswordHasher,
    @Optional()
    @Inject(PresenciaRegistryService)
    private readonly presenciaService?: PresenciaRegistryService
  ) {}

  private async enriquecerPerfilCampamentos(
    perfil: UsuarioPerfilDto
  ): Promise<UsuarioPerfilDto> {
    const accesoTotalCampamentos =
      perfil.estadoVinculacion === "ACTIVO_EN_IGLESIA" &&
      (perfil.rol === RolSistema.ADMIN_PASTOR || perfil.esSuperAdmin === true);

    let campamentosAsignados: UsuarioPerfilDto["campamentosAsignados"] = [];
    let nombre: string | null = perfil.nombre ?? null;
    let apellido: string | null = perfil.apellido ?? null;

    if (this.prisma) {
      const [asignaciones, usuarioMeta] = await Promise.all([
        this.prisma.equipoCampamento.findMany({
          where: {
            usuarioId: perfil.id,
            activo: true
          },
          select: {
            campamentoId: true,
            rolCampamento: true,
            campamento: {
              select: {
                nombre: true,
                fechaInicio: true,
                estado: true
              }
            }
          },
          orderBy: { campamento: { fechaInicio: "desc" } }
        }),
        this.prisma.usuarioRecord?.findUnique
          ? this.prisma.usuarioRecord.findUnique({
              where: { id: perfil.id },
              select: {
                avatarUrl: true,
                configuracionDashboard: true,
                persona: {
                  select: {
                    nombre: true,
                    apellido: true
                  }
                }
              }
            })
          : Promise.resolve(null)
      ]);

      campamentosAsignados = asignaciones.map((a) => ({
        campamentoId: a.campamentoId,
        nombre: a.campamento.nombre,
        anio: a.campamento.fechaInicio.getUTCFullYear(),
        estado: a.campamento.estado,
        rolCampamento: a.rolCampamento
      }));

      if (usuarioMeta?.persona) {
        nombre = usuarioMeta.persona.nombre;
        apellido = usuarioMeta.persona.apellido;
      } else if (
        usuarioMeta?.configuracionDashboard &&
        typeof usuarioMeta.configuracionDashboard === "object" &&
        !Array.isArray(usuarioMeta.configuracionDashboard)
      ) {
        const dash = usuarioMeta.configuracionDashboard as Record<
          string,
          unknown
        >;
        const perfilCuenta = dash.perfilCuenta;
        if (
          perfilCuenta &&
          typeof perfilCuenta === "object" &&
          !Array.isArray(perfilCuenta)
        ) {
          const pc = perfilCuenta as Record<string, unknown>;
          if (typeof pc.nombre === "string" && pc.nombre.trim()) {
            nombre = pc.nombre.trim();
          }
          if (typeof pc.apellido === "string" && pc.apellido.trim()) {
            apellido = pc.apellido.trim();
          }
        }
      }
    }

    const nombreCompleto = [nombre, apellido]
      .filter((part): part is string => Boolean(part && part.trim()))
      .join(" ")
      .trim();

    return {
      ...perfil,
      nombre,
      apellido,
      nombreCompleto: nombreCompleto || null,
      accesoTotalCampamentos,
      campamentosAsignados
    };
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Iniciar sesión",
    description:
      "Autentica a un Pastor/Administrador, Líder de Ministerio, Servidor o Miembro activo en iglesia y emite tokens JWT."
  })
  @ApiBody({ type: LoginSwaggerDto })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Inicio de sesión exitoso.",
    type: AuthResponseSwaggerDto
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: "El correo o la contraseña ingresados no son correctos."
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description:
      "Usuario inactivo o cuenta Miembro sin vinculación activa a una iglesia."
  })
  public async login(
    @Body(new ZodValidationPipe(LoginRequestSchema)) body: LoginRequestDto
  ): Promise<AuthResponseDto> {
    return this.loginUseCase.ejecutar({
      email: body.email,
      password: body.password
    });
  }

  @Post("codigo/solicitar")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Solicitar código OTP de 6 dígitos por correo para crear cuenta",
    description:
      "Envía un código numérico de 6 dígitos válido por 15 minutos (máximo 3 solicitudes cada 15 minutos por correo)."
  })
  public async solicitarCodigo(
    @Body(new ZodValidationPipe(SolicitarCodigoRegistroSchema))
    body: SolicitarCodigoRegistroDto
  ) {
    return this.solicitarCodigoUseCase.ejecutar({ email: body.email });
  }

  @Post("codigo/verificar")
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: "Verificar código OTP de 6 dígitos y crear cuenta",
    description:
      "Crea la cuenta en estado SIN_IGLESIA (o la vincula automáticamente si existe una invitación pendiente) y devuelve JWT."
  })
  public async verificarCodigo(
    @Body(new ZodValidationPipe(VerificarCodigoYCrearUsuarioSchema))
    body: VerificarCodigoYCrearUsuarioDto
  ): Promise<AuthResponseDto> {
    const res = await this.completarCodigoUseCase.ejecutar({
      email: body.email,
      codigo: body.codigo,
      password: body.password
    });
    this.adminNotifService?.notificarNuevoUsuarioEnSegundoPlano({
      email: res.usuario.email,
      metodo: "Correo y OTP"
    });
    void this.auditoriaService?.registrar({
      usuarioId: res.usuario.id,
      accion: "USUARIO_REGISTRADO",
      entidad: "Usuario",
      entidadId: res.usuario.id,
      resumen: `Registro de cuenta con correo y OTP (${res.usuario.email})`,
      metadata: { metodo: "Correo y OTP", email: res.usuario.email }
    });
    return res;
  }

  @Post("google")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Iniciar sesión o registrarse con Google (OAuth 2.0 ID Token)",
    description:
      "Valida el ID Token de Google, busca o crea la cuenta (vinculando invitaciones pendientes si existen) y devuelve JWT."
  })
  public async loginGoogle(
    @Body(new ZodValidationPipe(LoginGoogleSchema)) body: LoginGoogleDto
  ): Promise<AuthResponseDto> {
    const res = await this.autenticarGoogleUseCase.ejecutar({
      idToken: body.idToken
    });
    if (this.adminNotifService || this.auditoriaService) {
      void this.usuarioRepository
        .buscarPorId(res.usuario.id)
        .then((u) => {
          if (u && Math.abs(Date.now() - u.creadoEn.getTime()) < 15_000) {
            this.adminNotifService?.notificarNuevoUsuarioEnSegundoPlano({
              email: res.usuario.email,
              metodo: "Google",
              fecha: u.creadoEn
            });
            void this.auditoriaService?.registrar({
              usuarioId: res.usuario.id,
              accion: "USUARIO_REGISTRADO",
              entidad: "Usuario",
              entidadId: res.usuario.id,
              resumen: `Registro inicial con Google (${res.usuario.email})`,
              metadata: { metodo: "Google", email: res.usuario.email }
            });
          }
        })
        .catch(() => undefined);
    }
    return res;
  }

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Registrar nuevo usuario (solo ADMIN_PASTOR)",
    description:
      "Crea una cuenta de acceso para un usuario del sistema. Exclusivo para rol ADMIN_PASTOR."
  })
  @ApiBody({ type: CreateUsuarioSwaggerDto })
  @ApiResponse({
    status: HttpStatus.CREATED,
    description: "Usuario creado correctamente.",
    type: UsuarioPerfilSwaggerDto
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: "Token ausente o expirado."
  })
  @ApiResponse({
    status: HttpStatus.FORBIDDEN,
    description: "Tu usuario no tiene permisos para realizar esta acción."
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: "Ya existe un usuario registrado con ese correo electrónico."
  })
  public async register(
    @CurrentUser() usuarioActual: AuthenticatedUser,
    @Body(new ZodValidationPipe(CreateUsuarioSchema)) body: CreateUsuarioDto
  ): Promise<UsuarioPerfilDto> {
    const res = await this.registrarUsuarioUseCase.ejecutar({
      solicitanteRol: usuarioActual.rol,
      email: body.email,
      password: body.password,
      rol: body.rol,
      personaId: body.personaId ?? null,
      activo: body.activo
    });
    this.adminNotifService?.notificarNuevoUsuarioEnSegundoPlano({
      email: res.email,
      metodo: "Alta administrativa"
    });
    return res;
  }

  @Post("sso-ticket")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Emitir ticket efímero de un solo uso (60s) para salto SSO hacia SAAC"
  })
  public emitirSsoTicket(
    @CurrentUser() usuarioActual: AuthenticatedUser
  ): { ticket: string; expiresInSeconds: number } {
    if (!this.ssoTicketService) {
      throw new UnauthorizedException("El servicio SSO no está disponible.");
    }
    return this.ssoTicketService.emitir(usuarioActual.userId);
  }

  @Post("sso-exchange")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Canjear ticket SSO interno de un solo uso por sesión JWT estándar"
  })
  public async canjearSsoTicket(
    @Body(new ZodValidationPipe(SsoExchangeRequestSchema))
    body: SsoExchangeRequestDto
  ): Promise<AuthResponseDto> {
    if (!this.ssoTicketService || !this.tokenService) {
      throw new UnauthorizedException("El servicio SSO no está disponible.");
    }

    const { usuarioId } = this.ssoTicketService.consumir(body.ticket);
    const usuario = await this.usuarioRepository.buscarPorId(usuarioId);

    if (!usuario || !usuario.activo) {
      throw new UnauthorizedException({
        statusCode: 401,
        message: "La cuenta asociada al enlace no está activa o no existe."
      });
    }

    const tokens = await this.tokenService.generarTokens({
      sub: usuario.id,
      email: usuario.email.valor,
      rol: usuario.rol,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      estadoVinculacion: usuario.estadoVinculacion,
      esSuperAdmin: usuario.esSuperAdmin
    });

    const perfilBase: UsuarioPerfilDto = {
      id: usuario.id,
      email: usuario.email.valor,
      rol: usuario.rol,
      activo: usuario.activo,
      esAncianoOPastor: usuario.esAncianoOPastor,
      esSuperAdmin: usuario.esSuperAdmin,
      personaId: usuario.personaId,
      iglesiaId: usuario.iglesiaId,
      proveedorAuth: usuario.proveedorAuth,
      estadoVinculacion: usuario.estadoVinculacion,
      avatarUrl: usuario.avatarUrl ?? null
    };

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      usuario: await this.enriquecerPerfilCampamentos(perfilBase)
    };
  }

  @Get("me")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Obtener perfil del usuario autenticado",
    description:
      "Devuelve el perfil actualizado y el rol del usuario correspondiente al JWT activo."
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: "Perfil del usuario autenticado.",
    type: UsuarioPerfilSwaggerDto
  })
  @ApiResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: "Necesitás iniciar sesión para acceder a este recurso."
  })
  public async me(
    @CurrentUser() usuarioActual: AuthenticatedUser
  ): Promise<UsuarioPerfilDto> {
    const perfil = await this.obtenerPerfilUsuarioUseCase.ejecutar({
      usuarioId: usuarioActual.userId
    });
    return this.enriquecerPerfilCampamentos(perfil);
  }

  @Patch("mi-perfil")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Actualizar datos básicos de perfil propio (accesible para SOLO_CAMPAMENTO)"
  })
  public async actualizarMiPerfil(
    @CurrentUser() usuarioActual: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarMiPerfilSchema))
    body: ActualizarMiPerfilDto
  ): Promise<UsuarioPerfilDto> {
    if (!this.prisma) {
      throw new BadRequestException("El servicio de perfil no está disponible.");
    }

    const usuario = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuarioActual.userId },
      select: {
        id: true,
        personaId: true,
        configuracionDashboard: true
      }
    });

    if (!usuario) {
      throw new UnauthorizedException("Tu cuenta no fue encontrada.");
    }

    const hasNombre = body.nombre !== undefined;
    const hasApellido = body.apellido !== undefined;
    const hasAvatar = body.avatarUrl !== undefined;

    if (usuario.personaId && (hasNombre || hasApellido)) {
      await this.prisma.personaRecord.update({
        where: { id: usuario.personaId },
        data: {
          ...(hasNombre ? { nombre: body.nombre } : {}),
          ...(hasApellido ? { apellido: body.apellido } : {})
        }
      });
    }

    const usuarioUpdateData: Prisma.UsuarioRecordUpdateInput = {};

    if (hasAvatar) {
      usuarioUpdateData.avatarUrl =
        body.avatarUrl && body.avatarUrl.trim() ? body.avatarUrl.trim() : null;
    }

    if (!usuario.personaId && (hasNombre || hasApellido)) {
      const existingDash =
        usuario.configuracionDashboard &&
        typeof usuario.configuracionDashboard === "object" &&
        !Array.isArray(usuario.configuracionDashboard)
          ? { ...(usuario.configuracionDashboard as Record<string, unknown>) }
          : {};
      const existingPerfilCuenta =
        existingDash.perfilCuenta &&
        typeof existingDash.perfilCuenta === "object" &&
        !Array.isArray(existingDash.perfilCuenta)
          ? { ...(existingDash.perfilCuenta as Record<string, unknown>) }
          : {};

      usuarioUpdateData.configuracionDashboard = {
        ...existingDash,
        perfilCuenta: {
          ...existingPerfilCuenta,
          ...(hasNombre ? { nombre: body.nombre } : {}),
          ...(hasApellido ? { apellido: body.apellido } : {})
        }
      } as Prisma.InputJsonValue;
    }

    if (Object.keys(usuarioUpdateData).length > 0) {
      await this.prisma.usuarioRecord.update({
        where: { id: usuario.id },
        data: usuarioUpdateData
      });
    }

    const perfil = await this.obtenerPerfilUsuarioUseCase.ejecutar({
      usuarioId: usuarioActual.userId
    });
    return this.enriquecerPerfilCampamentos(perfil);
  }

  @Patch("cambiar-password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Cambiar contraseña de la cuenta propia (solo cuentas LOCAL)"
  })
  public async cambiarMiPassword(
    @CurrentUser() usuarioActual: AuthenticatedUser,
    @Body(new ZodValidationPipe(CambiarMiPasswordSchema))
    body: CambiarMiPasswordDto
  ): Promise<{ ok: boolean; mensaje: string }> {
    if (!this.prisma || !this.passwordHasher) {
      throw new BadRequestException(
        "El servicio de cambio de contraseña no está disponible."
      );
    }

    const usuario = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuarioActual.userId },
      select: {
        id: true,
        email: true,
        proveedorAuth: true,
        passwordHash: true,
        iglesiaId: true
      }
    });

    if (!usuario) {
      throw new UnauthorizedException("Tu cuenta no fue encontrada.");
    }

    if (usuario.proveedorAuth === "GOOGLE") {
      throw new BadRequestException(
        "Tu cuenta usa inicio de sesión con Google. Gestioná tu contraseña desde tu cuenta de Google."
      );
    }

    const valida = await this.passwordHasher.comparar(
      body.passwordActual,
      usuario.passwordHash
    );
    if (!valida) {
      throw new BadRequestException("La contraseña actual no es correcta.");
    }

    if (body.passwordActual === body.nuevaPassword) {
      throw new BadRequestException(
        "La nueva contraseña debe ser diferente a la actual."
      );
    }

    const nuevoHash = await this.passwordHasher.hash(body.nuevaPassword);
    await this.prisma.usuarioRecord.update({
      where: { id: usuario.id },
      data: { passwordHash: nuevoHash }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.id,
      modulo: "AUTH",
      accion: "USUARIO_PASSWORD_CAMBIADA",
      entidad: "Usuario",
      entidadId: usuario.id,
      resumen: `El usuario ${usuario.email} actualizó su contraseña.`
    });

    return {
      ok: true,
      mensaje: "Tu contraseña se actualizó correctamente."
    };
  }

  @Post("heartbeat")
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Registrar señal liviana de presencia del usuario autenticado",
    description:
      "Actualiza el registro en memoria y persiste lastSeenAt en BD con throttle de 180s. Rechaza campos extra para blindar RN-06."
  })
  public async registrarHeartbeat(
    @CurrentUser() usuarioActual: AuthenticatedUser,
    @Body(new ZodValidationPipe(HeartbeatSchema))
    body: HeartbeatDto
  ): Promise<void> {
    if (!this.presenciaService) return;
    await this.presenciaService.registrarHeartbeat({
      usuarioId: usuarioActual.userId,
      iglesiaId: usuarioActual.iglesiaId ?? null,
      app: body?.app ?? "SAMI"
    });
  }

  @Get("usuarios-activos")
  @UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Listar usuarios activos de la iglesia (para selector de ACL RN-06)",
    description:
      "Devuelve únicamente identificador, correo y rol de usuarios activos de la misma iglesia."
  })
  public async listarUsuariosActivos(
    @CurrentUser() usuarioActual: AuthenticatedUser
  ): Promise<
    Array<{
      id: string;
      email: string;
      rol: RolSistema;
      esAncianoOPastor: boolean;
      avatarUrl: string | null;
    }>
  > {
    const usuarios = await this.usuarioRepository.listarActivos();
    return usuarios
      .filter(
        (u) =>
          !usuarioActual.iglesiaId || u.iglesiaId === usuarioActual.iglesiaId
      )
      .map((u) => ({
        id: u.id,
        email: u.email.valor,
        rol: u.rol,
        esAncianoOPastor: u.esAncianoOPastor,
        avatarUrl: u.avatarUrl
      }));
  }
}
