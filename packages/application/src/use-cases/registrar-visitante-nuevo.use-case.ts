import {
  AltaVisitanteNuevoParams,
  IPersonaRepository,
  ISeguimientoRepository,
  PersonaFactory,
  ResultadoAltaVisitanteNuevo
} from "@sami/domain";
import { UseCase } from "../use-case.interface";

export class RegistrarVisitanteNuevoUseCase
  implements UseCase<AltaVisitanteNuevoParams, ResultadoAltaVisitanteNuevo>
{
  constructor(
    private readonly personaRepository: IPersonaRepository,
    private readonly seguimientoRepository: ISeguimientoRepository
  ) {}

  public async ejecutar(
    entrada: AltaVisitanteNuevoParams
  ): Promise<ResultadoAltaVisitanteNuevo> {
    const resultado = PersonaFactory.crearVisitanteNuevo(entrada);

    await this.personaRepository.guardar(resultado.persona);
    await this.seguimientoRepository.guardar(resultado.seguimientoInicial);

    return resultado;
  }
}
