import {
  BusinessRuleViolationError,
  InvalidStateTransitionError
} from "../errors/domain-errors";
import { EstadoPersona, NOMBRES_ESTADO_PERSONA } from "./estado-persona.enum";

export interface ContextoValidacionTransicion {
  estadoPrevio: EstadoPersona | null;
  fechaBautismo?: Date | null;
  bautismoAprobadoPorId?: string | null;
  fechaTransicion: Date;
}

export interface IEstadoPersonaState {
  readonly codigo: EstadoPersona;
  readonly nombreLegible: string;
  puedeSerTitularMinisterio(): boolean;
  obtenerTransicionesDisponibles(estadoPrevio: EstadoPersona | null): EstadoPersona[];
  validarTransicion(
    destino: EstadoPersona,
    contexto: ContextoValidacionTransicion
  ): void;
}

function validarRequisitosBautismoRN02(
  contexto: ContextoValidacionTransicion
): void {
  const { fechaBautismo, bautismoAprobadoPorId, fechaTransicion } = contexto;

  const tieneAprobadorValido =
    typeof bautismoAprobadoPorId === "string" &&
    bautismoAprobadoPorId.trim().length > 0;

  if (!tieneAprobadorValido) {
    throw new BusinessRuleViolationError(
      "RN-02",
      "BAUTISMO_REQUERIDO",
      "Para pasar a Miembro Bautizado es obligatorio indicar el Líder o Pastor que aprueba el registro."
    );
  }

  if (fechaBautismo !== undefined && fechaBautismo !== null) {
    const tieneFechaValida =
      fechaBautismo instanceof Date && !Number.isNaN(fechaBautismo.getTime());

    if (!tieneFechaValida) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_REQUERIDO",
        "La fecha de bautismo indicada no es válida."
      );
    }

    if (fechaBautismo.getTime() > fechaTransicion.getTime()) {
      throw new BusinessRuleViolationError(
        "RN-02",
        "BAUTISMO_REQUERIDO",
        "La fecha de bautismo no puede ser posterior a la fecha del registro."
      );
    }
  }
}

abstract class EstadoPersonaBaseState implements IEstadoPersonaState {
  public abstract readonly codigo: EstadoPersona;
  protected abstract readonly destinosDirectos: readonly EstadoPersona[];

  public get nombreLegible(): string {
    return NOMBRES_ESTADO_PERSONA[this.codigo];
  }

  public puedeSerTitularMinisterio(): boolean {
    return false;
  }

  public obtenerTransicionesDisponibles(
    _estadoPrevio: EstadoPersona | null
  ): EstadoPersona[] {
    return [...this.destinosDirectos];
  }

  public validarTransicion(
    destino: EstadoPersona,
    contexto: ContextoValidacionTransicion
  ): void {
    if (destino === this.codigo) {
      throw new InvalidStateTransitionError(
        this.codigo,
        destino,
        `La persona ya se encuentra en el estado "${this.nombreLegible}".`
      );
    }

    const permitidos = this.obtenerTransicionesDisponibles(contexto.estadoPrevio);

    if (!permitidos.includes(destino)) {
      const nombreDestino = NOMBRES_ESTADO_PERSONA[destino];
      const listaPermitidos = permitidos
        .map((e) => NOMBRES_ESTADO_PERSONA[e])
        .join(", ");

      throw new InvalidStateTransitionError(
        this.codigo,
        destino,
        `No es posible pasar directamente de "${this.nombreLegible}" a "${nombreDestino}". Los estados permitidos desde aquí son: ${listaPermitidos}.`
      );
    }

    if (destino === EstadoPersona.MIEMBRO_BAUTIZADO) {
      validarRequisitosBautismoRN02(contexto);
    }
  }
}

export class VisitanteNuevoState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.VISITANTE_NUEVO;
  protected override readonly destinosDirectos = [
    EstadoPersona.ASISTENTE_RECURRENTE,
    EstadoPersona.EN_DISCIPULADO,
    EstadoPersona.MIEMBRO_BAUTIZADO,
    EstadoPersona.INACTIVO
  ] as const;
}

export class AsistenteRecurrenteState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.ASISTENTE_RECURRENTE;
  protected override readonly destinosDirectos = [
    EstadoPersona.EN_DISCIPULADO,
    EstadoPersona.MIEMBRO_BAUTIZADO,
    EstadoPersona.INACTIVO
  ] as const;
}

export class EnDiscipuladoState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.EN_DISCIPULADO;
  protected override readonly destinosDirectos = [
    EstadoPersona.MIEMBRO_BAUTIZADO,
    EstadoPersona.INACTIVO
  ] as const;
}

export class MiembroBautizadoState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.MIEMBRO_BAUTIZADO;
  protected override readonly destinosDirectos = [
    EstadoPersona.LIDER_ACTIVO,
    EstadoPersona.INACTIVO
  ] as const;

  public override puedeSerTitularMinisterio(): boolean {
    return true;
  }
}

export class LiderActivoState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.LIDER_ACTIVO;
  protected override readonly destinosDirectos = [
    EstadoPersona.MIEMBRO_BAUTIZADO,
    EstadoPersona.INACTIVO
  ] as const;

  public override puedeSerTitularMinisterio(): boolean {
    return true;
  }
}

export class InactivoState extends EstadoPersonaBaseState {
  public override readonly codigo = EstadoPersona.INACTIVO;
  protected override readonly destinosDirectos = [] as const;

  public override obtenerTransicionesDisponibles(
    estadoPrevio: EstadoPersona | null
  ): EstadoPersona[] {
    if (estadoPrevio && estadoPrevio !== EstadoPersona.INACTIVO) {
      return [estadoPrevio];
    }
    return [EstadoPersona.ASISTENTE_RECURRENTE];
  }

  public override validarTransicion(
    destino: EstadoPersona,
    contexto: ContextoValidacionTransicion
  ): void {
    if (destino === this.codigo) {
      throw new InvalidStateTransitionError(
        this.codigo,
        destino,
        'La persona ya se encuentra en estado "Inactivo".'
      );
    }

    const estadoObjetivoEsperado =
      contexto.estadoPrevio && contexto.estadoPrevio !== EstadoPersona.INACTIVO
        ? contexto.estadoPrevio
        : EstadoPersona.ASISTENTE_RECURRENTE;

    if (destino !== estadoObjetivoEsperado) {
      throw new InvalidStateTransitionError(
        this.codigo,
        destino,
        `Para reactivar a una persona inactiva primero debe volver a su estado previo ("${NOMBRES_ESTADO_PERSONA[estadoObjetivoEsperado]}").`
      );
    }

    if (destino === EstadoPersona.MIEMBRO_BAUTIZADO) {
      validarRequisitosBautismoRN02(contexto);
    }
  }
}

const REGISTRO_ESTADOS: Record<EstadoPersona, IEstadoPersonaState> = {
  [EstadoPersona.VISITANTE_NUEVO]: new VisitanteNuevoState(),
  [EstadoPersona.ASISTENTE_RECURRENTE]: new AsistenteRecurrenteState(),
  [EstadoPersona.EN_DISCIPULADO]: new EnDiscipuladoState(),
  [EstadoPersona.MIEMBRO_BAUTIZADO]: new MiembroBautizadoState(),
  [EstadoPersona.LIDER_ACTIVO]: new LiderActivoState(),
  [EstadoPersona.INACTIVO]: new InactivoState()
};

export function obtenerEstadoPersonaState(
  estado: EstadoPersona
): IEstadoPersonaState {
  return REGISTRO_ESTADOS[estado];
}
