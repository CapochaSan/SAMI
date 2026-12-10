import {
  DomainError,
  IMinisterioRepository,
  IPersonaRepository,
  Ministerio,
  OpcionesAsignarTitular
} from "@sami/domain";
import { UseCase } from "../use-case.interface";

export interface AsignarTitularMinisterioInput extends OpcionesAsignarTitular {
  ministerioId: string;
  personaId: string;
}

export class AsignarTitularMinisterioUseCase
  implements UseCase<AsignarTitularMinisterioInput, Ministerio>
{
  constructor(
    private readonly ministerioRepository: IMinisterioRepository,
    private readonly personaRepository: IPersonaRepository
  ) {}

  public async ejecutar(
    entrada: AsignarTitularMinisterioInput
  ): Promise<Ministerio> {
    const [ministerio, persona] = await Promise.all([
      this.ministerioRepository.buscarPorId(entrada.ministerioId),
      this.personaRepository.buscarPorId(entrada.personaId)
    ]);

    if (!ministerio) {
      throw new DomainError(
        "MINISTERIO_INVALIDO",
        "No se encontró el ministerio seleccionado."
      );
    }

    if (!persona) {
      throw new DomainError(
        "PERSONA_INVALIDA",
        "No se encontró la persona seleccionada."
      );
    }

    ministerio.asignarTitular(persona, {
      excepcionAprobadaPorAdmin: entrada.excepcionAprobadaPorAdmin,
      adminId: entrada.adminId,
      motivoExcepcion: entrada.motivoExcepcion
    });

    await this.ministerioRepository.guardar(ministerio);

    return ministerio;
  }
}
