import { InvalidStateTransitionError } from "../../errors/domain-errors";
import { EstadoCampamento } from "../enums/campamento.enums";

export interface IEstadoCampamentoState {
  readonly estado: EstadoCampamento;
  puedeTransicionarA(destino: EstadoCampamento): boolean;
  permiteModificacionesOperativas(): boolean;
  validarTransicion(destino: EstadoCampamento): void;
}

const ETIQUETA_ESTADO: Record<EstadoCampamento, string> = {
  BORRADOR: "Borrador",
  ACTIVO: "Activo",
  FINALIZADO: "Finalizado",
  ARCHIVADO: "Archivado"
};

abstract class EstadoCampamentoBase implements IEstadoCampamentoState {
  public abstract readonly estado: EstadoCampamento;
  protected abstract readonly transicionesPermitidas: ReadonlyArray<EstadoCampamento>;

  public puedeTransicionarA(destino: EstadoCampamento): boolean {
    return this.transicionesPermitidas.includes(destino);
  }

  public abstract permiteModificacionesOperativas(): boolean;

  public validarTransicion(destino: EstadoCampamento): void {
    if (destino === this.estado) {
      return;
    }
    if (!this.puedeTransicionarA(destino)) {
      throw new InvalidStateTransitionError(
        this.estado,
        destino,
        `No se puede pasar el campamento de "${ETIQUETA_ESTADO[this.estado]}" a "${ETIQUETA_ESTADO[destino]}".`
      );
    }
  }
}

export class BorradorCampamentoState extends EstadoCampamentoBase {
  public readonly estado = EstadoCampamento.BORRADOR;
  protected readonly transicionesPermitidas = [
    EstadoCampamento.ACTIVO,
    EstadoCampamento.ARCHIVADO
  ];

  public permiteModificacionesOperativas(): boolean {
    return true;
  }
}

export class ActivoCampamentoState extends EstadoCampamentoBase {
  public readonly estado = EstadoCampamento.ACTIVO;
  protected readonly transicionesPermitidas = [
    EstadoCampamento.FINALIZADO,
    EstadoCampamento.ARCHIVADO
  ];

  public permiteModificacionesOperativas(): boolean {
    return true;
  }
}

export class FinalizadoCampamentoState extends EstadoCampamentoBase {
  public readonly estado = EstadoCampamento.FINALIZADO;
  protected readonly transicionesPermitidas = [
    EstadoCampamento.ACTIVO,
    EstadoCampamento.ARCHIVADO
  ];

  public permiteModificacionesOperativas(): boolean {
    return true;
  }
}

export class ArchivadoCampamentoState extends EstadoCampamentoBase {
  public readonly estado = EstadoCampamento.ARCHIVADO;
  protected readonly transicionesPermitidas: ReadonlyArray<EstadoCampamento> = [];

  public permiteModificacionesOperativas(): boolean {
    return false;
  }
}

const ESTADOS_CAMPAMENTO_MAP: Record<EstadoCampamento, IEstadoCampamentoState> =
  {
    BORRADOR: new BorradorCampamentoState(),
    ACTIVO: new ActivoCampamentoState(),
    FINALIZADO: new FinalizadoCampamentoState(),
    ARCHIVADO: new ArchivadoCampamentoState()
  };

export function obtenerEstadoCampamentoState(
  estado: EstadoCampamento
): IEstadoCampamentoState {
  return ESTADOS_CAMPAMENTO_MAP[estado];
}
