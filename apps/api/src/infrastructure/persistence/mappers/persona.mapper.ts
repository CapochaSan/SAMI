import {
  EstadoCivilDb,
  EstadoPersonaDb,
  PersonaRecord,
  SexoDb,
  TipoIncorporacionDb
} from "@prisma/client";
import {
  Email,
  EstadoCivil,
  EstadoPersona,
  Persona,
  PersonaFactory,
  Sexo,
  Telefono,
  TipoIncorporacion
} from "@sami/domain";

export class PersonaMapper {
  public static aDominio(registro: PersonaRecord): Persona {
    return PersonaFactory.reconstruir({
      id: registro.id,
      nombre: registro.nombre,
      apellido: registro.apellido,
      telefono: Telefono.crearOpcional(registro.telefonoNormalizado),
      email: Email.crearOpcional(registro.email),
      fechaVisita: registro.fechaVisita,
      fechaNacimiento: registro.fechaNacimiento,
      sexo: (registro.sexo as Sexo | null) ?? null,
      estadoCivil: (registro.estadoCivil as EstadoCivil | null) ?? null,
      barrioZona: registro.barrioZona,
      domicilio: registro.domicilio,
      tutorNombre: registro.tutorNombre,
      telefonoEmergencia: registro.telefonoEmergencia,
      discipuladorId: registro.discipuladorId,
      estado: registro.estado as EstadoPersona,
      estadoPrevio: (registro.estadoPrevio as EstadoPersona | null) ?? null,
      fechaBautismo: registro.fechaBautismo,
      bautismoAprobadoPorId: registro.bautismoAprobadoPorId,
      tipoIncorporacion:
        (registro.tipoIncorporacion as TipoIncorporacion | null) ?? null,
      iglesiaOrigen: registro.iglesiaOrigen,
      enDisciplina: registro.enDisciplina,
      fechaInicioDisciplina: registro.fechaInicioDisciplina,
      motivoDisciplina: registro.motivoDisciplina,
      notaLevantamientoDisciplina: registro.notaLevantamientoDisciplina,
      fechaLevantamientoDisciplina: registro.fechaLevantamientoDisciplina,
      eliminado: registro.eliminado,
      motivoEliminacion: registro.motivoEliminacion,
      eliminadoPorId: registro.eliminadoPorId,
      fechaEliminacion: registro.fechaEliminacion
    });
  }

  public static aPersistencia(persona: Persona) {
    return {
      id: persona.id,
      nombre: persona.nombre,
      apellido: persona.apellido,
      telefonoNormalizado: persona.telefono?.valor ?? null,
      email: persona.eliminado ? null : (persona.email?.valor ?? null),
      fechaVisita: persona.fechaVisita as unknown as Date,
      fechaNacimiento: persona.fechaNacimiento,
      sexo: (persona.sexo as SexoDb | null) ?? null,
      estadoCivil: (persona.estadoCivil as EstadoCivilDb | null) ?? null,
      barrioZona: persona.barrioZona,
      domicilio: persona.domicilio,
      tutorNombre: persona.tutorNombre,
      telefonoEmergencia: persona.telefonoEmergencia,
      discipuladorId: persona.discipuladorId,
      estado: persona.estado as EstadoPersonaDb,
      estadoPrevio: (persona.estadoPrevio as EstadoPersonaDb | null) ?? null,
      fechaBautismo: persona.fechaBautismo,
      bautismoAprobadoPorId: persona.bautismoAprobadoPorId,
      tipoIncorporacion:
        (persona.tipoIncorporacion as TipoIncorporacionDb | null) ?? null,
      iglesiaOrigen: persona.iglesiaOrigen,
      enDisciplina: persona.enDisciplina,
      fechaInicioDisciplina: persona.fechaInicioDisciplina,
      motivoDisciplina: persona.motivoDisciplina,
      notaLevantamientoDisciplina: persona.notaLevantamientoDisciplina,
      fechaLevantamientoDisciplina: persona.fechaLevantamientoDisciplina,
      eliminado: persona.eliminado,
      motivoEliminacion: persona.motivoEliminacion,
      eliminadoPorId: persona.eliminadoPorId,
      fechaEliminacion: persona.fechaEliminacion
    };
  }
}
