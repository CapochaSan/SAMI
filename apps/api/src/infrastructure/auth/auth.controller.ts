import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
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
  IUsuarioRepository,
  LoginUseCase,
  ObtenerPerfilUsuarioUseCase,
  RegistrarUsuarioUseCase
} from "@sami/application";
import {
  AuthResponseDto,
  CreateUsuarioDto,
  CreateUsuarioSchema,
  LoginRequestDto,
  LoginRequestSchema,
  RolSistema,
  UsuarioPerfilDto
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
import { JwtAuthGuard } from "./jwt-auth.guard";
import { AuthenticatedUser } from "./jwt.strategy";
import { Roles } from "./roles.decorator";
import { RolesGuard } from "./roles.guard";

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
    @Inject(USUARIO_REPOSITORY)
    private readonly usuarioRepository: IUsuarioRepository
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

  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR)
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
    return this.registrarUsuarioUseCase.ejecutar({
      solicitanteRol: usuarioActual.rol,
      email: body.email,
      password: body.password,
      rol: body.rol,
      personaId: body.personaId ?? null,
      activo: body.activo
    });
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
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "Listar usuarios activos del sistema (para selector de ACL RN-06)",
    description:
      "Devuelve únicamente identificador, correo y rol de usuarios activos para otorgar accesos compartidos."
  })
  public async listarUsuariosActivos(): Promise<
    Array<{
      id: string;
      email: string;
      rol: RolSistema;
      esAncianoOPastor: boolean;
    }>
  > {
    const usuarios = await this.usuarioRepository.listarActivos();
    return usuarios.map((u) => ({
      id: u.id,
      email: u.email.valor,
      rol: u.rol,
      esAncianoOPastor: u.esAncianoOPastor
    }));
  }
}
