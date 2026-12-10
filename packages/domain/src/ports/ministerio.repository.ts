import { Ministerio } from "../entities/ministerio.entity";

export interface IMinisterioRepository {
  guardar(ministerio: Ministerio): Promise<void>;
  buscarPorId(id: string): Promise<Ministerio | null>;
  buscarPorNombre(nombre: string): Promise<Ministerio | null>;
  listarActivos(): Promise<Ministerio[]>;
  listarPorTitular(titularId: string): Promise<Ministerio[]>;
}
