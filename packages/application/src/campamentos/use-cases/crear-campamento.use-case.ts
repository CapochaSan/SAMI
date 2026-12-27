import { CrearCampamentoInputDto } from "@sami/contracts";
import { Campamento, CampamentoFactory } from "@sami/domain";
import { UseCase } from "../../use-case.interface";
import { ICampamentosUnitOfWork } from "../ports/campamentos-unit-of-work.port";

export interface CrearCampamentoUseCaseInput {
  iglesiaId: string;
  datos: CrearCampamentoInputDto;
}

export class CrearCampamentoUseCase
  implements UseCase<CrearCampamentoUseCaseInput, Campamento>
{
  constructor(private readonly uow: ICampamentosUnitOfWork) {}

  public async ejecutar(
    entrada: CrearCampamentoUseCaseInput
  ): Promise<Campamento> {
    const campamento = CampamentoFactory.crear({
      iglesiaId: entrada.iglesiaId,
      ministerioId: entrada.datos.ministerioId ?? null,
      nombre: entrada.datos.nombre,
      descripcion: entrada.datos.descripcion,
      lugar: entrada.datos.lugar,
      fechaInicio: entrada.datos.fechaInicio,
      fechaFin: entrada.datos.fechaFin,
      horaInicio: entrada.datos.horaInicio ?? null,
      horaFin: entrada.datos.horaFin ?? null,
      costoBase: entrada.datos.costoBase,
      costoProfe: entrada.datos.costoProfe,
      permitirSolapamientoCronograma:
        entrada.datos.permitirSolapamientoCronograma ?? true,
      hitosCronogramaPorDia: entrada.datos.hitosCronogramaPorDia ?? null
    });

    await this.uow.runInTransaction(async (repos) => {
      await repos.campamentoRepository.guardar(campamento);
    });

    return campamento;
  }
}
