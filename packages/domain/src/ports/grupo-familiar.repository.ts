import { GrupoFamiliar } from "../entities/grupo-familiar.entity";

export interface IGrupoFamiliarRepository {
  guardar(grupo: GrupoFamiliar): Promise<void>;
  buscarPorId(id: string): Promise<GrupoFamiliar | null>;
  buscarPorPersonaId(personaId: string): Promise<GrupoFamiliar | null>;
  listarTodos(): Promise<GrupoFamiliar[]>;
  eliminar(id: string): Promise<void>;
}
