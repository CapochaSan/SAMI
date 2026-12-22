import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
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
  AutenticarConGoogleUseCase,
  CompletarRegistroConCodigoUseCase,
  IUsuarioRepository,
  LoginUseCase,
  ObtenerPerfilUsuarioUseCase,
  RegistrarUsuarioUseCase,
  SolicitarCodigoRegistroUseCase
} from "@sami/application";
import {
  AuthResponseDto,
  CreateUsuarioDto,
  CreateUsuarioSchema,
  LoginGoogleDto,
  LoginGoogleSchema,
  LoginRequestDto,
  LoginRequestSchema,
  RolSistema,
  SolicitarCodigoRegistroDto,
  SolicitarCodigoRegistroSchema,
  UsuarioPerfilDto,
  VerificarCodigoYCrearUsuarioDto,
  VerificarCodigoYCrearUsuarioSchema
} from "@sami/contracts";
import { ZodValidationPipe } from "../http/zod-validation.pipe";
import { USUARIO_REPOSITORY } from "./auth.tokens";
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
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Iniciar sesión",
    description:
      "Autentica a un Pastor/Administrador, Líder de Ministerio o Servidor y emite tokens JWT."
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
      "Usuario inactivo o rol Miembro sin acceso habilitado en el MVP."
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
    return this.obtenerPerfilUsuarioUseCase.ejecutar({
      usuarioId: usuarioActual.userId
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
