import { Controller, Get } from "@nestjs/common";
import { ECOSISTEMA_CODENAME, ECOSISTEMA_VERSION } from "@sami/contracts";
import { EstadoPersona } from "@sami/domain";

@Controller("health")
export class AppController {
  @Get()
  public check(): {
    status: string;
    servicio: string;
    version: string;
    codename: string;
    estadosDisponibles: string[];
  } {
    return {
      status: "ok",
      servicio: "sami-api",
      version: ECOSISTEMA_VERSION,
      codename: ECOSISTEMA_CODENAME,
      estadosDisponibles: Object.values(EstadoPersona)
    };
  }
}
