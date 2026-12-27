import {
  ICampamentoRepository,
  ICronogramaCampamentoRepository,
  IEquipoCampamentoRepository,
  IFinanzasCampamentoRepository,
  IInscripcionCampamentoRepository,
  ILogisticaCampamentoRepository,
  IPersonaRepository
} from "@sami/domain";

/**
 * Repositorios transaccionales del Bounded Context `campamentos`.
 * Por invariante RN-06, NO expone INotaPastoralRepository ni tablas confidenciales.
 */
export interface CampamentosTransactionalRepositories {
  personaRepository: IPersonaRepository;
  campamentoRepository: ICampamentoRepository;
  inscripcionRepository: IInscripcionCampamentoRepository;
  finanzasRepository: IFinanzasCampamentoRepository;
  logisticaRepository: ILogisticaCampamentoRepository;
  cronogramaRepository: ICronogramaCampamentoRepository;
  equipoRepository: IEquipoCampamentoRepository;
}

export interface ICampamentosUnitOfWork {
  runInTransaction<T>(
    work: (repos: CampamentosTransactionalRepositories) => Promise<T>
  ): Promise<T>;
}
