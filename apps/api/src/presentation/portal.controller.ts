import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ActualizarAnuncioIglesiaDto,
  ActualizarAnuncioIglesiaSchema,
  ActualizarContactoIglesiaDto,
  ActualizarContactoIglesiaSchema,
  ActualizarSuscripcionAgendaPortalDto,
  ActualizarSuscripcionAgendaPortalSchema,
  AnuncioIglesiaDto,
  ContactoIglesiaDto,
  CrearAnuncioIglesiaDto,
  CrearAnuncioIglesiaSchema,
  CrearContactoIglesiaDto,
  CrearContactoIglesiaSchema,
  CrearSolicitudAcompanamientoDto,
  CrearSolicitudAcompanamientoSchema,
  CronogramaPublicoPortalDto,
  InfoPortalIglesiaDto,
  InfoPortalIglesiaSchema,
  MiSolicitudAcompanamientoDto,
  PortalAgendaResponseDto,
  PortalInfoResponseDto,
  PortalInicioResponseDto,
  PortalSuscripcionesResponseDto,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { AcompanamientoPastoralService } from "../infrastructure/portal/acompanamiento-pastoral.service";
import {
  AnuncioImagenStorageAdapter,
  ArchivoAnuncioSubido
} from "../infrastructure/portal/anuncio-imagen-storage.adapter";
import { PortalService } from "../infrastructure/portal/portal.service";

@ApiTags("Portal de Miembros — Imágenes Locales (dev)")
@Controller("portal/anuncios")
export class PortalImagenLocalController {
  constructor(
    @Inject(AnuncioImagenStorageAdapter)
    private readonly storage: AnuncioImagenStorageAdapter
  ) {}

  @Get("imagen-local/:anuncioId/:fileName")
  @ApiOperation({ summary: "Servir imagen local de anuncio (fallback desarrollo)" })
  public async servirImagenLocal(
    @Param("anuncioId") anuncioId: string,
    @Param("fileName") fileName: string,
    @Res() res: { setHeader(n: string, v: string): unknown; send(b: Buffer): unknown }
  ): Promise<void> {
    const data = await this.storage.leerArchivoLocal(anuncioId, fileName);
    if (!data) {
      throw new NotFoundException("Imagen no encontrada.");
    }
    res.setHeader("Content-Type", data.contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.send(data.buffer);
  }
}

@ApiTags("Portal de Miembros")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("portal")
export class PortalController {
  constructor(
    @Inject(PortalService) private readonly portalService: PortalService,
    @Inject(AcompanamientoPastoralService)
    private readonly acompanamientoService: AcompanamientoPastoralService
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
    summary: "Agenda general pública mensual para el Portal de Miembros"
  })
  public async obtenerAgenda(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("mes") mes?: string,
    @Query("soloSuscripciones") soloSuscripciones?: string
  ): Promise<PortalAgendaResponseDto> {
    return this.portalService.obtenerAgendaPublica(
      usuario,
      desde,
      hasta,
      mes,
      soloSuscripciones === "true" || soloSuscripciones === "1"
    );
  }

  @Get("agenda/suscripciones")
  @ApiOperation({
    summary: "Listar objetivos públicos seguibles y estado de suscripción del usuario"
  })
  public async listarSuscripcionesAgenda(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PortalSuscripcionesResponseDto> {
    return this.portalService.listarSuscripcionesAgenda(usuario);
  }

  @Put("agenda/suscripciones")
  @ApiOperation({
    summary: "Suscribirse o desuscribirse a reuniones generales o actividades públicas"
  })
  public async actualizarSuscripcionAgenda(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ActualizarSuscripcionAgendaPortalSchema))
    body: ActualizarSuscripcionAgendaPortalDto
  ) {
    return this.portalService.actualizarSuscripcionAgenda(usuario, body);
  }

  @Get("info")
  @ApiOperation({
    summary: "Horarios sincronizados, dirección y contactos visibles del Portal"
  })
  public async obtenerInfo(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PortalInfoResponseDto> {
    return this.portalService.obtenerInfo(usuario);
  }

  @Get("anuncios/ministerio/:ministerioId")
  @ApiOperation({
    summary: "Anuncios vigentes del ministerio más anuncios generales destacados"
  })
  public async listarAnunciosMinisterio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("ministerioId") ministerioId: string
  ): Promise<AnuncioIglesiaDto[]> {
    return this.portalService.listarAnunciosMinisterio(usuario, ministerioId);
  }

  // ==================== ACOMPAÑAMIENTO PASTORAL (MIEMBRO — RN-06) ====================

  @Post("acompanamiento")
  @HttpCode(HttpStatus.CREATED)
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Enviar solicitud confidencial de acompañamiento pastoral (RN-06)"
  })
  public async crearSolicitudAcompanamiento(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(CrearSolicitudAcompanamientoSchema))
    body: CrearSolicitudAcompanamientoDto
  ): Promise<MiSolicitudAcompanamientoDto> {
    return this.acompanamientoService.crearSolicitudMiembro(usuario, body);
  }

  @Get("acompanamiento/mis-solicitudes")
  @Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
  @Header("Pragma", "no-cache")
  @Header("Expires", "0")
  @ApiOperation({
    summary: "Listar el historial resumido propio de solicitudes de acompañamiento"
  })
  public async listarMisSolicitudesAcompanamiento(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<MiSolicitudAcompanamientoDto[]> {
    return this.acompanamientoService.listarMisSolicitudes(usuario);
  }

  // ==================== GESTIÓN ADMIN: CRONOGRAMAS PÚBLICOS ====================

  @Get("admin/cronogramas-publicos")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO
  )
  @ApiOperation({
    summary: "Listar rutinas fijas públicas seleccionables para Horarios Habituales"
  })
  public async listarCronogramasPublicosAdmin(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<CronogramaPublicoPortalDto[]> {
    return this.portalService.listarCronogramasPublicosAdmin(usuario);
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
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Crear anuncio en el Portal de Miembros o Ministerio" })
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
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Editar anuncio del Portal" })
  public async actualizarAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body(new ZodValidationPipe(ActualizarAnuncioIglesiaSchema))
    body: ActualizarAnuncioIglesiaDto
  ): Promise<AnuncioIglesiaDto> {
    return this.portalService.actualizarAnuncio(usuario, id, body);
  }

  @Post("admin/anuncios/:id/imagen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("archivo"))
  @ApiOperation({
    summary: "Subir imagen Web o Mobile de anuncio (PNG/JPG/WebP <= 5 MB)"
  })
  public async subirImagenAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Query("variante") varianteRaw: string,
    @UploadedFile() archivo?: ArchivoAnuncioSubido
  ): Promise<AnuncioIglesiaDto> {
    const variante =
      varianteRaw === "web" || varianteRaw === "mobile" ? varianteRaw : null;
    if (!variante) {
      throw new BadRequestException("El parámetro variante debe ser 'web' o 'mobile'.");
    }
    return this.portalService.subirImagenAnuncio(usuario, id, variante, archivo);
  }

  @Delete("admin/anuncios/:id/imagen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Eliminar imagen Web o Mobile de anuncio" })
  public async eliminarImagenAnuncio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Query("variante") varianteRaw: string
  ): Promise<AnuncioIglesiaDto> {
    const variante =
      varianteRaw === "web" || varianteRaw === "mobile" ? varianteRaw : null;
    if (!variante) {
      throw new BadRequestException("El parámetro variante debe ser 'web' o 'mobile'.");
    }
    return this.portalService.eliminarImagenAnuncio(usuario, id, variante);
  }

  @Delete("admin/anuncios/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Eliminar anuncio del Portal" })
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
    summary: "Actualizar dirección, mapa (https://), horarios manuales y cronogramas sincronizados"
  })
  public async actualizarInfoPortal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(InfoPortalIglesiaSchema))
    body: InfoPortalIglesiaDto
  ): Promise<InfoPortalIglesiaDto> {
    return this.portalService.actualizarInfoPortal(usuario, body);
  }
}
