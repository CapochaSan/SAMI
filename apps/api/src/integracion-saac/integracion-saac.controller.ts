import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import {
  ExportarPersonasSaacResponse,
  GenerarSsoTicketResponse,
  ImportarVisitantesSaacResponse,
  RegistrarParticipacionesSaacResponse,
  SaacVerificarUsuarioResponse,
  ValidarSsoTicketResponse,
  parseExportarPersonasQuery,
  parseImportarVisitantesBody,
  parseRegistrarParticipacionesBody
} from "./integracion-saac.dto";
import { IntegracionSaacGuard } from "./integracion-saac.guard";
import { IntegracionSaacService } from "./integracion-saac.service";

@ApiTags("Integración SAAC")
@ApiHeader({
  name: "X-Ecosistema-Key",
  required: false,
  description: "Clave compartida S2S entre SAMI y SAAC"
})
@Controller("integracion/saac")
export class IntegracionSaacController {
  constructor(
    @Inject(IntegracionSaacService)
    private readonly integracionService: IntegracionSaacService
  ) {}

  @Get("personas")
  @UseGuards(IntegracionSaacGuard)
  @ApiOperation({
    summary: "Exportar candidatos desde SAMI hacia SAAC (Fase 1)",
    description:
      "Devuelve personas con DNI normalizado (sin puntos) filtradas opcionalmente por ministerio, rango etario y texto de búsqueda, excluyendo datos confidenciales RN-06."
  })
  @ApiQuery({ name: "ministerioId", required: false })
  @ApiQuery({ name: "edadMin", required: false, type: Number })
  @ApiQuery({ name: "edadMax", required: false, type: Number })
  @ApiQuery({ name: "q", required: false })
  @ApiQuery({ name: "iglesiaId", required: false })
  public async exportarPersonas(
    @Query() query: Record<string, unknown>,
    @Req() req: { user?: AuthenticatedUser }
  ): Promise<ExportarPersonasSaacResponse> {
    const filtros = parseExportarPersonasQuery(query);
    return this.integracionService.exportarPersonas(
      filtros,
      req.user?.iglesiaId
    );
  }

  @Post("visitantes")
  @UseGuards(IntegracionSaacGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Importar acampantes nuevos desde SAAC como Visitantes en SAMI",
    description:
      "Operación idempotente por DNI: crea como VISITANTE_NUEVO solo si no existe, sin pisar ni degradar estados existentes."
  })
  public async importarVisitantes(
    @Body() body: Record<string, unknown>
  ): Promise<ImportarVisitantesSaacResponse> {
    const payload = parseImportarVisitantesBody(body);
    return this.integracionService.importarVisitantes(payload);
  }

  @Post("participaciones")
  @UseGuards(IntegracionSaacGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Registrar participación post-campamento en SAMI (idempotente)",
    description:
      "Registra en el seguimiento operativo de cada persona su participación en el evento de SAAC y completa teléfono o fecha de nacimiento únicamente si estaban vacíos."
  })
  public async registrarParticipaciones(
    @Body() body: Record<string, unknown>
  ): Promise<RegistrarParticipacionesSaacResponse> {
    const payload = parseRegistrarParticipacionesBody(body);
    return this.integracionService.registrarParticipaciones(payload);
  }

  @Post("sso-ticket")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Generar ticket SSO de un solo uso para abrir SAAC (TTL 60s)"
  })
  public async generarSsoTicket(
    @Req() req: { user: AuthenticatedUser }
  ): Promise<GenerarSsoTicketResponse> {
    return this.integracionService.generarSsoTicket(req.user);
  }

  @Post("sso-validate")
  @UseGuards(IntegracionSaacGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Validar y consumir ticket SSO de un solo uso desde SAAC"
  })
  public validarSsoTicket(
    @Body() body: { ticket?: string }
  ): ValidarSsoTicketResponse {
    return this.integracionService.validarSsoTicket(body?.ticket ?? "");
  }

  @Get("usuarios/verificar")
  @UseGuards(IntegracionSaacGuard)
  @ApiOperation({
    summary: "Verificar existencia de cuenta SAMI por correo electrónico",
    description:
      "Endpoint S2S para SAAC. Devuelve únicamente datos básicos de cuenta sin exponer hash de contraseña ni datos RN-06."
  })
  @ApiQuery({ name: "email", required: true })
  public async verificarUsuario(
    @Query("email") email?: string
  ): Promise<SaacVerificarUsuarioResponse> {
    const emailLimpio = (email ?? "").trim();
    if (!emailLimpio || !emailLimpio.includes("@")) {
      throw new BadRequestException({
        statusCode: 400,
        message: "El parámetro email es obligatorio y debe tener un formato válido."
      });
    }
    return this.integracionService.verificarUsuarioPorEmail(emailLimpio);
  }
}
