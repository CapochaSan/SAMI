import { CrearActividadCronogramaCampamentoInputDto } from "@sami/contracts";
import {
  ActividadCronogramaCampamento,
  DomainError,
  RangoHorario
} from "@sami/domain";
import { UseCase } from "../../use-case.interface";
import { ICampamentosUnitOfWork } from "../ports/campamentos-unit-of-work.port";

export interface CrearActividadCronogramaInput {
  campamentoId: string;
  datos: CrearActividadCronogramaCampamentoInputDto;
}

export class CrearActividadCronogramaUseCase
  implements UseCase<CrearActividadCronogramaInput, ActividadCronogramaCampamento>
{
  constructor(private readonly uow: ICampamentosUnitOfWork) {}

  public async ejecutar(
    entrada: CrearActividadCronogramaInput
  ): Promise<ActividadCronogramaCampamento> {
    return this.uow.runInTransaction(async (repos) => {
      const campamento = await repos.campamentoRepository.buscarPorId(
        entrada.campamentoId
      );
      if (!campamento) {
        throw new DomainError(
          "CAMPAMENTO_INVALIDO",
          "No se encontró el campamento indicado."
        );
      }

      const existentes = await repos.cronogramaRepository.listarActividadesPorFecha(
        entrada.campamentoId,
        entrada.datos.fecha
      );

      const actividad = new ActividadCronogramaCampamento({
        campamentoId: entrada.campamentoId,
        categoriaId: entrada.datos.categoriaId ?? null,
        titulo: entrada.datos.titulo,
        descripcion: entrada.datos.descripcion,
        lugar: entrada.datos.lugar,
        fecha: entrada.datos.fecha,
        rangoHorario: RangoHorario.crear(
          entrada.datos.horaInicio,
          entrada.datos.horaFin
        ),
        responsable: entrada.datos.responsable ?? null
      });

      actividad.validarParaCampamento(campamento, existentes);
      await repos.cronogramaRepository.guardarActividad(actividad);
      return actividad;
    });
  }
}
