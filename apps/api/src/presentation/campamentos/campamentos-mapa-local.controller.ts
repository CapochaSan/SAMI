import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Res
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { CampamentoMapaStorageAdapter } from "../../infrastructure/campamentos/campamento-mapa-storage.adapter";
import { CAMPAMENTO_MAPA_STORAGE } from "../../infrastructure/campamentos/campamentos.tokens";

interface HttpBinaryResponseLike {
  setHeader(name: string, value: string): void;
  send(body: Buffer): void;
}

/**
 * Sirve imágenes de mapas del predio almacenadas localmente en desarrollo
 * (cuando no están definidas SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).
 * Registrado ANTES de `CampamentosController` para evitar colisión con `:campamentoId`.
 */
@ApiTags("Campamentos — Mapa Local (Desarrollo)")
@Controller("campamentos/mapa-local")
export class CampamentosMapaLocalController {
  constructor(
    @Inject(CAMPAMENTO_MAPA_STORAGE)
    private readonly storage: CampamentoMapaStorageAdapter
  ) {}

  @Get(":campamentoId/:fileName")
  @ApiOperation({ summary: "Servir imagen local del mapa del predio (dev)" })
  public async servir(
    @Param("campamentoId") campamentoId: string,
    @Param("fileName") fileName: string,
    @Res() res: HttpBinaryResponseLike
  ): Promise<void> {
    const file = await this.storage.leerArchivoLocal(campamentoId, fileName);
    if (!file) {
      throw new NotFoundException("Imagen del mapa no encontrada.");
    }
    res.setHeader("Content-Type", file.contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.send(file.buffer);
  }
}
