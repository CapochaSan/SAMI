import {
  IGrupoFamiliarRepository,
  IMinisterioRepository,
  INotaPastoralRepository,
  IPersonaRepository,
  ISeguimientoRepository
} from "@sami/domain";
import { IUsuarioRepository } from "./usuario.repository";

export interface TransactionalRepositories {
  personaRepository: IPersonaRepository;
  ministerioRepository: IMinisterioRepository;
  seguimientoRepository: ISeguimientoRepository;
  usuarioRepository: IUsuarioRepository;
  notasPastorales: INotaPastoralRepository;
  grupoFamiliarRepository: IGrupoFamiliarRepository;
}

/**
 * Patrón Unit of Work: garantiza que las entidades principales y sus registros
 * de auditoría (RN-04 operativa o RN-06 ciega) se persistan de forma atómica.
 */
export interface IUnitOfWork {
  runInTransaction<T>(
    work: (repos: TransactionalRepositories) => Promise<T>
  ): Promise<T>;
}
