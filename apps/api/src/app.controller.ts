import { Controller, Get } from "@nestjs/common";
import { EstadoPersona } from "@sami/domain";

@Controller("health")
export class AppController {
  @Get()
  public check(): {
    status: string;
    servicio: string;
    estadosDisponibles: string[];
  } {
    return {
      status: "ok",
      servicio: "sami-api",
      estadosDisponibles: Object.values(EstadoPersona)
    };
  }
}
