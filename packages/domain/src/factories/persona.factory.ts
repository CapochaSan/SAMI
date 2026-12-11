import {
  EstadoCivil,
  Persona,
  PersonaProps,
  Sexo,
  TipoIncorporacion
} from "../entities/persona.entity";
import { BusinessRuleViolationError } from "../errors/domain-errors";
import { Seguimiento, TipoSeguimiento } from "../entities/seguimiento.entity";
import { generarIdDominio } from "../shared/id-generator";
import { EstadoPersona } from "../states/estado-persona.enum";
import { Email } from "../value-objects/email.vo";
import { Telefono } from "../value-objects/telefono.vo";

export interface AltaVisitanteNuevoParams {
  id?: string;
  nombre: string;
  apellido: string;
  telefono: string | Telefono;
  fechaVisita: Date;
  email?: string | Email | null;
  fechaNacimiento?: Date | null;
  autorId?: string;
  notaSeguimientoInicial?: string;
}

export interface ResultadoAltaVisitanteNuevo {
  persona: Persona;
  seguimientoInicial: Seguimiento;
}

export interface AltaMiembroDirectoParams {
  id?: string;
  nombre: string;
  apellido: string;
  telefono: string | Telefono;
  email?: string | Email | null;
  fechaNacimiento?: Date | null;
  sexo?: Sexo | null;
  estadoCivil?: EstadoCivil | null;
  tipoIncorporacion: TipoIncorporacion;
  fechaBautismo?: Date | null;
  iglesiaOrigen?: string | null;
  aprobadorId: string;
  notaPastoral: string;
  fechaRegistro?: Date;
}

export interface ResultadoAltaMiembroDirecto {
  persona: Persona;
  seguimientoAlta: Seguimiento;
}

const NOTA_SEGUIMIENTO_INICIAL_POR_DEFECTO =
  "Primer contacto pendiente de bienvenida para visitante nuevo.";

/**
 * Patrón Factory para garantizar la instanciación consistente de la entidad Persona.
 * - Alta rápida de Visitante Nuevo (RN-01) con su seguimiento inicial pendiente.
 * - Reconstrucción limpia desde persistencia sin efectos secundarios.
 */
export class PersonaFactory {
  public static crearVisitanteNuevo(
    params: AltaVisitanteNuevoParams
  ): ResultadoAltaVisitanteNuevo {
    const personaId = params.id?.trim() || generarIdDominio();

    const telefonoVo =
      params.telefono instanceof Telefono
        ? params.telefono
        : Telefono.crear(params.telefono);

    const emailVo =
      params.email instanceof Email
        ? params.email
        : Email.crearOpcional(params.email);

    const persona = new Persona({
      id: personaId,
      nombre: params.nombre,
      apellido: params.apellido,
      telefono: telefonoVo,
      email: emailVo,
      fechaVisita: params.fechaVisita,
      fechaNacimiento: params.fechaNacimiento ?? null,
      estado: EstadoPersona.VISITANTE_NUEVO,
      estadoPrevio: null
    });

    const seguimientoInicial = new Seguimiento({
      personaId: persona.id,
      tipo: TipoSeguimiento.SEGUIMIENTO_INICIAL,
      fecha: params.fechaVisita,
      autorId: params.autorId?.trim() || "sistema",
      nota:
        params.notaSeguimientoInicial?.trim() ||
        NOTA_SEGUIMIENTO_INICIAL_POR_DEFECTO,
      estadoAnterior: null,
      estadoNuevo: EstadoPersona.VISITANTE_NUEVO,
      completado: false
    });

    persona.adjuntarSeguimiento(seguimientoInicial);

    return {
      persona,
      seguimientoInicial
    };
  }

  /**
   * Alta directa de un miembro ya bautizado que todavía no estaba cargado en el sistema.
   * La fecha de bautismo es opcional (cuando se bautizó hace tiempo y no la recuerda).
   */
  public static crearMiembroDirecto(
    params: AltaMiembroDirectoParams
  ): ResultadoAltaMiembroDirecto {
    const fechaRegistro = params.fechaRegistro ?? new Date();

    if (!params.aprobadorId || params.aprobadorId.trim().length === 0) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_REQUERIDO",
        "Para registrar un Miembro Bautizado es obligatorio identificar al Líder o Pastor que aprueba."
      );
    }

    if (params.fechaBautismo) {
      if (
        !(params.fechaBautismo instanceof Date) ||
        Number.isNaN(params.fechaBautismo.getTime())
      ) {
        throw new BusinessRuleViolationError(
          "RN-02",
          "BAUTISMO_REQUERIDO",
          "La fecha de bautismo indicada no es válida."
        );
      }
      if (params.fechaBautismo.getTime() > fechaRegistro.getTime()) {
        throw new BusinessRuleViolationError(
          "RN-02",
          "BAUTISMO_REQUERIDO",
          "La fecha de bautismo no puede ser posterior a hoy."
        );
      }
    }

    const iglesiaOrigenLimpia = params.iglesiaOrigen?.trim() || null;
    if (
      params.tipoIncorporacion === TipoIncorporacion.TRASLADO_CERTIFICADO &&
      !iglesiaOrigenLimpia
    ) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_TRASLADO_INVALIDO",
        "Cuando la incorporación es por traslado certificado, debés indicar el nombre de la iglesia de origen."
      );
    }

    const personaId = params.id?.trim() || generarIdDominio();
    const telefonoVo =
      params.telefono instanceof Telefono
        ? params.telefono
        : Telefono.crear(params.telefono);
    const emailVo =
      params.email instanceof Email
        ? params.email
        : Email.crearOpcional(params.email);

    const persona = new Persona({
      id: personaId,
      nombre: params.nombre,
      apellido: params.apellido,
      telefono: telefonoVo,
      email: emailVo,
      fechaVisita: fechaRegistro,
      fechaNacimiento: params.fechaNacimiento ?? null,
      sexo: params.sexo ?? null,
      estadoCivil: params.estadoCivil ?? null,
      estado: EstadoPersona.MIEMBRO_BAUTIZADO,
      estadoPrevio: null,
      fechaBautismo: params.fechaBautismo ?? null,
      bautismoAprobadoPorId: params.aprobadorId.trim(),
      tipoIncorporacion: params.tipoIncorporacion,
      iglesiaOrigen:
        params.tipoIncorporacion === TipoIncorporacion.TRASLADO_CERTIFICADO
          ? iglesiaOrigenLimpia
          : null
    });

    const notaFinal =
      params.notaPastoral?.trim() ||
      "Alta directa de miembro bautizado en el sistema.";

    const seguimientoAlta = new Seguimiento({
      personaId: persona.id,
      tipo: TipoSeguimiento.CAMBIO_ESTADO,
      fecha: fechaRegistro,
      autorId: params.aprobadorId.trim(),
      nota: notaFinal,
      estadoAnterior: null,
      estadoNuevo: EstadoPersona.MIEMBRO_BAUTIZADO,
      completado: true,
      fechaCompletado: fechaRegistro
    });

    persona.adjuntarSeguimiento(seguimientoAlta);

    return {
      persona,
      seguimientoAlta
    };
  }

  public static reconstruir(props: PersonaProps): Persona {
    return new Persona(props);
  }
}
