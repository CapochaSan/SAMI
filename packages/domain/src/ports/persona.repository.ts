import { Persona } from "../entities/persona.entity";
import { EstadoPersona } from "../states/estado-persona.enum";
import { Email } from "../value-objects/email.vo";
import { Telefono } from "../value-objects/telefono.vo";

export interface OpcionesBusquedaDifusaPersona {
  termino: string;
  limite: number;
  soloActivos?: boolean;
  estado?: EstadoPersona;
}

export interface ResultadoBusquedaDifusaPersona {
  persona: Persona;
  relevancia: number;
}

export interface IPersonaRepository {
  guardar(persona: Persona): Promise<void>;
  buscarPorId(id: string): Promise<Persona | null>;
  buscarPorTelefono(telefono: Telefono): Promise<Persona | null>;
  buscarPorEmail(email: Email): Promise<Persona | null>;
  listarPorEstado(estado: EstadoPersona): Promise<Persona[]>;
  listarTodas(): Promise<Persona[]>;
  buscarDifuso(
    opciones: OpcionesBusquedaDifusaPersona
  ): Promise<ResultadoBusquedaDifusaPersona[]>;
}
