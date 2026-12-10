import { Persona, PersonaProps } from "../entities/persona.entity";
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

  public static reconstruir(props: PersonaProps): Persona {
    return new Persona(props);
  }
}
