import {
  Body,
  Controller,
  Delete,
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
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarAnuncioIglesiaDto,
  ActualizarAnuncioIglesiaSchema,
  ActualizarContactoIglesiaDto,
  ActualizarContactoIglesiaSchema,
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  CrearAnuncioIglesiaDto,
  CrearAnuncioIglesiaSchema,
  CrearContactoIglesiaDto,
  CrearContactoIglesiaSchema,
  InfoPortalIglesiaDto,
  InfoPortalIglesiaSchema,
  PortalAgendaResponseDto,
  PortalInfoResponseDto,
  PortalInicioResponseDto,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { PortalService } from "../infrastructure/portal/portal.service";

@ApiTags("Portal de Miembros")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("portal")
export class PortalController {
  constructor(
    @Inject(PortalService) private readonly portalService: PortalService
  ) {}

  @Get("inicio")
  @ApiOperation({
    summary:
      "Tablero inicial del Portal de Miembros (anuncios vigentes, próximas actividades públicas y turnos propios)"
  })
  public async obtenerInicio(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PortalInicioResponseDto> {
    return this.portalService.obtenerInicio(usuario);
  }

  @Get("agenda")
  @ApiOperation({
    summary: "Agenda general pública para el Portal de Miembros"
  })
  public async obtenerAgenda(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string
  ): Promise<PortalAgendaResponseDto> {
    return this.portalService.obtenerAgendaPublica(usuario, desde, hasta);
  }

  @Get("info")
  @ApiOperation({
    summary: "Horarios habituales, dirección y contactos visibles del Portal"
  })
  public async obtenerInfo(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PortalInfoResponseDto> {
    return this.portalService.obtenerInfo(usuario);
  }

  // ==================== GESTIÓN ADMIN: ANUNCIOS ====================

  @Get("admin/anuncios")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Listar todos los anuncios del Portal (admin)" })
  public async listarAnunciosAdmin(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<AnuncioIglesiaDto[]> {
    return this.portalService.listarAnunciosAdmin(usuario);
  }

  @Post("admin/anuncios")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Crear anuncio en el Portal de Miembros (admin)" })
  public async crearAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearAnuncioIglesiaSchema))
    body: CrearAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    return this.portalService.crearAnuncio(usuario, body);
  }

  @Patch("admin/anuncios/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Editar anuncio del Portal de Miembros (admin)" })
  public async actualizarAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarAnuncioIglesiaSchema))
    body: ActualizarAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    return this.portalService.actualizarAnuncio(usuario, id, body);
  }

  @Delete("admin/anuncios/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Eliminar anuncio del Portal de Miembros (admin)" })
  public async eliminarAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ ok: true }> {
    return this.portalService.eliminarAnuncio(usuario, id);
  }

  // ==================== GESTIÓN ADMIN: CONTACTOS ====================

  @Get("admin/contactos")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Listar todos los contactos del Portal (admin)" })
  public async listarContactosAdmin(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<ContactoIglesiaDto[]> {
    return this.portalService.listarContactosAdmin(usuario);
  }

  @Post("admin/contactos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Crear contacto útil en el Portal (admin)" })
  public async crearContacto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearContactoIglesiaSchema))
    body: CrearContactoIglesiaDto
  ): Promise<ContactoIglesiaDto> {
    return this.portalService.crearContacto(usuario, body);
  }

  @Patch("admin/contactos/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Editar contacto útil del Portal (admin)" })
  public async actualizarContacto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarContactoIglesiaSchema))
    body: ActualizarContactoIglesiaDto
  ): Promise<ContactoIglesiaDto> {
    return this.portalService.actualizarContacto(usuario, id, body);
  }

  @Delete("admin/contactos/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({ summary: "Eliminar contacto útil del Portal (admin)" })
  public async eliminarContacto(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ ok: true }> {
    return this.portalService.eliminarContacto(usuario, id);
  }

  // ==================== GESTIÓN ADMIN: INFO ====================

  @Patch("admin/info")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({
    summary: "Actualizar dirección, mapa (https://) y horarios habituales"
  })
  public async actualizarInfoPortal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(InfoPortalIglesiaSchema))
    body: InfoPortalIglesiaDto
  ): Promise<InfoPortalIglesiaDto> {
    return this.portalService.actualizarInfoPortal(usuario, body);
  }
}
