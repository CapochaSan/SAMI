import {
  EstadoPersonaDb,
  PersonaRecord,
  TipoIncorporacionDb
} from "@prisma/client";
import {
  Email,
  EstadoPersona,
  Persona,
  PersonaFactory,
  Telefono,
  TipoIncorporacion
} from "@sami/domain";

export class PersonaMapper {
  public static aDominio(registro: PersonaRecord): Persona {
    return PersonaFactory.reconstruir({
      id: registro.id,
      nombre: registro.nombre,
      apellido: registro.apellido,
      telefono: Telefono.crear(registro.telefonoNormalizado),
      email: Email.crearOpcional(registro.email),
      fechaVisita: registro.fechaVisita,
      fechaNacimiento: registro.fechaNacimiento,
      estado: registro.estado as EstadoPersona,
      estadoPrevio: (registro.estadoPrevio as EstadoPersona | null) ?? null,
      fechaBautismo: registro.fechaBautismo,
      bautismoAprobadoPorId: registro.bautismoAprobadoPorId,
      tipoIncorporacion:
        (registro.tipoIncorporacion as TipoIncorporacion | null) ?? null,
      iglesiaOrigen: registro.iglesiaOrigen
    });
  }

  public static aPersistencia(persona: Persona) {
    return {
      id: persona.id,
      nombre: persona.nombre,
      apellido: persona.apellido,
      telefonoNormalizado: persona.telefono.valor,
      email: persona.email?.valor ?? null,
      fechaVisita: persona.fechaVisita,
      fechaNacimiento: persona.fechaNacimiento,
      estado: persona.estado as EstadoPersonaDb,
      estadoPrevio: (persona.estadoPrevio as EstadoPersonaDb | null) ?? null,
      fechaBautismo: persona.fechaBautismo,
      bautismoAprobadoPorId: persona.bautismoAprobadoPorId,
      tipoIncorporacion:
        (persona.tipoIncorporacion as TipoIncorporacionDb | null) ?? null,
      iglesiaOrigen: persona.iglesiaOrigen
    };
  }
}
