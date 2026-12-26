import {
  ActualizarPersonaDto,
  AvanzarEtapaPersonaDto,
  EstadoCivilDto,
  EstadoPersonaDto,
  SexoDto
} from "@sami/contracts";
import {
  DomainError,
  Email,
  EstadoCivil,
  EstadoPersona,
  PermisoDenegadoError,
  RolSistema,
  Sexo,
  Telefono,
  UsuarioInactivoError
} from "@sami/domain";
import { IUnitOfWork } from "../../ports/unit-of-work.port";
import { UseCase } from "../../use-case.interface";

const ROLES_EDITORES_FICHA: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO,
  RolSistema.SERVIDOR
];

const ROLES_ETAPA_ESPIRITUAL: readonly RolSistema[] = [
  RolSistema.ADMIN_PASTOR,
  RolSistema.LIDER_MINISTERIO
];

export interface ActualizarDatosPersonaInput {
  personaId: string;
  actorUsuarioId: string;
  datos: ActualizarPersonaDto;
}

export interface ActualizarDatosPersonaOutput {
  personaId: string;
  nombreCompleto: string;
  telefono: string | null;
  email: string | null;
  fechaNacimiento: string | null;
  edad: number | null;
  sexo: SexoDto | null;
  estadoCivil: EstadoCivilDto | null;
  estado: EstadoPersonaDto;
  seguimientoId: string;
  mensaje: string;
}

/**
 * Actualiza los datos personales de una Persona (nombre, apellido, teléfono normalizado,
 * correo, fecha de nacimiento, sexo, estado civil) dejando trazabilidad RN-04 en IUnitOfWork.
 */
export class ActualizarDatosPersonaUseCase
  implements
    UseCase<ActualizarDatosPersonaInput, ActualizarDatosPersonaOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: ActualizarDatosPersonaInput
  ): Promise<ActualizarDatosPersonaOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta editar la ficha."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede modificar fichas."
        );
      }
      if (!ROLES_EDITORES_FICHA.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Tu usuario no tiene permisos para editar datos personales."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona cuya ficha querés editar."
        );
      }

      let telefonoVO: Telefono | null | undefined = undefined;
      if (entrada.datos.telefono !== undefined) {
        telefonoVO = Telefono.crearOpcional(entrada.datos.telefono);
        if (telefonoVO && telefonoVO.valor !== persona.telefono?.valor) {
          const existenteTel =
            await repos.personaRepository.buscarPorTelefono(telefonoVO);
          if (existenteTel && existenteTel.id !== persona.id) {
            throw new DomainError(
              "PERSONA_INVALIDA",
              `El teléfono "${telefonoVO.valor}" ya está registrado en la ficha de ${existenteTel.nombreCompleto}.`
            );
          }
        }
      }

      let emailVO: Email | null | undefined = undefined;
      if (entrada.datos.email !== undefined) {
        if (entrada.datos.email === null || entrada.datos.email.trim() === "") {
          emailVO = null;
        } else {
          emailVO = Email.crear(entrada.datos.email);
          if (emailVO.valor !== persona.email?.valor) {
            const existente =
              await repos.personaRepository.buscarPorEmail(emailVO);
            if (existente && existente.id !== persona.id) {
              throw new DomainError(
                "EMAIL_DUPLICADO",
                `El correo "${emailVO.valor}" ya está registrado en la ficha de ${existente.nombreCompleto}.`
              );
            }
          }
        }
      }

      if (
        entrada.datos.discipuladorId !== undefined &&
        entrada.datos.discipuladorId !== null
      ) {
        const discipulador = await repos.personaRepository.buscarPorId(
          entrada.datos.discipuladorId
        );
        if (!discipulador) {
          throw new DomainError(
            "PERSONA_NO_ENCONTRADA",
            "No se encontró la persona seleccionada como discipulador."
          );
        }
      }

      const seguimiento = persona.actualizarDatosPersonales({
        nombre: entrada.datos.nombre,
        apellido: entrada.datos.apellido,
        telefono: telefonoVO,
        email: emailVO,
        fechaVisita: entrada.datos.fechaVisita,
        fechaNacimiento: entrada.datos.fechaNacimiento,
        sexo:
          entrada.datos.sexo !== undefined
            ? (entrada.datos.sexo as Sexo | null)
            : undefined,
        estadoCivil:
          entrada.datos.estadoCivil !== undefined
            ? (entrada.datos.estadoCivil as EstadoCivil | null)
            : undefined,
        barrioZona: entrada.datos.barrioZona,
        domicilio: entrada.datos.domicilio,
        tutorNombre: entrada.datos.tutorNombre,
        telefonoEmergencia: entrada.datos.telefonoEmergencia,
        discipuladorId: entrada.datos.discipuladorId,
        fechaBautismo: entrada.datos.fechaBautismo,
        iglesiaOrigen: entrada.datos.iglesiaOrigen,
        autorId: actor.id,
        nota: entrada.datos.nota
      });

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimiento);

      const rango = persona.rangoEtario;
      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        telefono: persona.telefono?.valor ?? null,
        email: persona.email?.valor ?? null,
        fechaNacimiento: persona.fechaNacimiento?.toISOString() ?? null,
        edad: rango?.edad ?? null,
        sexo: persona.sexo,
        estadoCivil: persona.estadoCivil,
        estado: persona.estado,
        seguimientoId: seguimiento.id,
        mensaje: `¡Datos actualizados! Guardamos los cambios de ${persona.nombreCompleto}.`
      };
    });
  }
}

export interface AvanzarEtapaPersonaInput {
  personaId: string;
  actorUsuarioId: string;
  datos: AvanzarEtapaPersonaDto;
}

export interface AvanzarEtapaPersonaOutput {
  personaId: string;
  nombreCompleto: string;
  estadoAnterior: EstadoPersonaDto;
  estadoActual: EstadoPersonaDto;
  seguimientoId: string;
  mensaje: string;
}

/**
 * Avanza la etapa espiritual intermedia (ASISTENTE_RECURRENTE o EN_DISCIPULADO)
 * aplicando el Patrón State y dejando auditoría RN-04 en IUnitOfWork.
 */
export class AvanzarEtapaPersonaUseCase
  implements UseCase<AvanzarEtapaPersonaInput, AvanzarEtapaPersonaOutput>
{
  constructor(private readonly unitOfWork: IUnitOfWork) {}

  public async ejecutar(
    entrada: AvanzarEtapaPersonaInput
  ): Promise<AvanzarEtapaPersonaOutput> {
    return this.unitOfWork.runInTransaction(async (repos) => {
      const actor = await repos.usuarioRepository.buscarPorId(
        entrada.actorUsuarioId
      );
      if (!actor) {
        throw new PermisoDenegadoError(
          "No se encontró el usuario que intenta actualizar la etapa."
        );
      }
      if (!actor.activo) {
        throw new UsuarioInactivoError(
          "Tu cuenta de usuario está inactiva y no puede actualizar etapas."
        );
      }
      if (!ROLES_ETAPA_ESPIRITUAL.includes(actor.rol)) {
        throw new PermisoDenegadoError(
          "Solo Pastores/Administradores o Líderes de Ministerio pueden actualizar el vínculo en la iglesia."
        );
      }

      const persona = await repos.personaRepository.buscarPorId(
        entrada.personaId
      );
      if (!persona) {
        throw new DomainError(
          "PERSONA_NO_ENCONTRADA",
          "No se encontró la persona solicitada."
        );
      }

      const estadoAnterior = persona.estado;
      const seguimiento = persona.avanzarEtapaEspiritual({
        destino: entrada.datos.destino as EstadoPersona,
        autorId: actor.id,
        nota: entrada.datos.nota
      });

      await repos.personaRepository.guardar(persona);
      await repos.seguimientoRepository.guardar(seguimiento);

      return {
        personaId: persona.id,
        nombreCompleto: persona.nombreCompleto,
        estadoAnterior,
        estadoActual: persona.estado,
        seguimientoId: seguimiento.id,
        mensaje: `¡Etapa actualizada! ${persona.nombreCompleto} ahora figura como ${persona.estadoNombreLegible}.`
      };
    });
  }
}
