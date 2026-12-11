import { Seguimiento } from "../entities/seguimiento.entity";

export interface ISeguimientoRepository {
  guardar(seguimiento: Seguimiento): Promise<void>;
  buscarPorId(id: string): Promise<Seguimiento | null>;
  listarPorPersona(personaId: string): Promise<Seguimiento[]>;
  listarPorPersonas(personaIds: string[]): Promise<Seguimiento[]>;
  listarPendientes(): Promise<Seguimiento[]>;
}
