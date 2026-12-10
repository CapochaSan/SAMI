import { Persona } from "../entities/persona.entity";
import { EstadoPersona } from "../states/estado-persona.enum";
import { Email } from "../value-objects/email.vo";
import { Telefono } from "../value-objects/telefono.vo";

export interface IPersonaRepository {
  guardar(persona: Persona): Promise<void>;
  buscarPorId(id: string): Promise<Persona | null>;
  buscarPorTelefono(telefono: Telefono): Promise<Persona | null>;
  buscarPorEmail(email: Email): Promise<Persona | null>;
  listarPorEstado(estado: EstadoPersona): Promise<Persona[]>;
  listarTodas(): Promise<Persona[]>;
}
