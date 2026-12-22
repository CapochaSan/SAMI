import {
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
import { ApiHeader, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import {
  ExportarPersonasSaacResponse,
  ImportarVisitantesSaacResponse,
  RegistrarParticipacionesSaacResponse,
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
@UseGuards(IntegracionSaacGuard)
@Controller("integracion/saac")
export class IntegracionSaacController {
  constructor(
    @Inject(IntegracionSaacService)
    private readonly integracionService: IntegracionSaacService
  ) {}

  @Get("personas")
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
}
