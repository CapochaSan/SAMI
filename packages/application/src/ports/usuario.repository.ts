import { Email, Usuario } from "@sami/domain";

export interface IUsuarioRepository {
  guardar(usuario: Usuario): Promise<void>;
  buscarPorId(id: string): Promise<Usuario | null>;
  buscarPorEmail(email: Email): Promise<Usuario | null>;
  buscarPorGoogleSub?(googleSub: string): Promise<Usuario | null>;
  buscarPorPersonaId(personaId: string): Promise<Usuario | null>;
  listarActivos(): Promise<Usuario[]>;
  listarPorIglesia?(iglesiaId: string): Promise<Usuario[]>;
}
