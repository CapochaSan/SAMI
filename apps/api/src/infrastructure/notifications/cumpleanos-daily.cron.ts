import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { ProcesarRecordatoriosCumpleanosUseCase } from "@sami/application";

@Injectable()
export class CumpleanosDailyCron {
  private readonly logger = new Logger(CumpleanosDailyCron.name);

  constructor(
    @Inject(ProcesarRecordatoriosCumpleanosUseCase)
    private readonly procesarCumpleanosUseCase: ProcesarRecordatoriosCumpleanosUseCase
  ) {}

  @Cron("0 8 * * *")
  public async ejecutarRecordatorioDiario(): Promise<void> {
    try {
      const resultado = await this.procesarCumpleanosUseCase.ejecutar();
      if (resultado.totalCumpleaneros > 0) {
        this.logger.log(resultado.mensaje);
      }
    } catch (error) {
      this.logger.error(
        "Error al ejecutar el cron diario de recordatorios de cumpleaños.",
        error instanceof Error ? error.stack : String(error)
      );
    }
  }
}
