import { DomainError } from "../../errors/domain-errors";
import { generarIdDominio } from "../../shared/id-generator";
import { RolParticipanteCampamento } from "../enums/campamento.enums";
import { MontoMonetario } from "../value-objects/monto-monetario.vo";
import { Campamento } from "./campamento.entity";

export interface InscripcionCampamentoProps {
  id?: string;
  campamentoId: string;
  personaId: string;
  rol: RolParticipanteCampamento;
  asiste?: boolean;
  planCuotasId?: string | null;
  costoPersonalizado?: MontoMonetario | null;
  habitacion?: string | null;
  restriccionesAlimentarias?: string | null;
  alergias?: string | null;
  medicacion?: string | null;
  obraSocial?: string | null;
  grupoSanguineo?: string | null;
  observacionesMedicas?: string | null;
  contactoEmergenciaNombre?: string | null;
  contactoEmergenciaTelefono?: string | null;
  legacySaacId?: number | null;
  creadoEn?: Date;
}

export class InscripcionCampamento {
  public readonly id: string;
  public readonly campamentoId: string;
  public readonly personaId: string;
  private _rol: RolParticipanteCampamento;
  private _asiste: boolean;
  private _planCuotasId: string | null;
  private _costoPersonalizado: MontoMonetario | null;
  private _habitacion: string | null;
  private _restriccionesAlimentarias: string | null;
  private _alergias: string | null;
  private _medicacion: string | null;
  private _obraSocial: string | null;
  private _grupoSanguineo: string | null;
  private _observacionesMedicas: string | null;
  private _contactoEmergenciaNombre: string | null;
  private _contactoEmergenciaTelefono: string | null;
  public readonly legacySaacId: number | null;
  public readonly creadoEn: Date;

  constructor(props: InscripcionCampamentoProps) {
    const campamentoId = props.campamentoId?.trim();
    const personaId = props.personaId?.trim();

    if (!campamentoId) {
      throw new DomainError(
        "INSCRIPCION_CAMPAMENTO_INVALIDA",
        "La inscripción debe estar asociada a un campamento válido."
      );
    }
    if (!personaId) {
      throw new DomainError(
        "INSCRIPCION_CAMPAMENTO_INVALIDA",
        "La inscripción debe estar asociada a una persona válida."
      );
    }
    if (props.costoPersonalizado && props.costoPersonalizado.esNegativo()) {
      throw new DomainError(
        "INSCRIPCION_CAMPAMENTO_INVALIDA",
        "El costo personalizado no puede ser negativo."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.campamentoId = campamentoId;
    this.personaId = personaId;
    this._rol = props.rol;
    this._asiste = props.asiste ?? true;
    // Regla de negocio: nace sin plan de cuotas asignado por defecto.
    this._planCuotasId = props.planCuotasId?.trim() || null;
    this._costoPersonalizado = props.costoPersonalizado ?? null;
    this._habitacion = props.habitacion?.trim() || null;
    this._restriccionesAlimentarias =
      props.restriccionesAlimentarias?.trim() || null;
    this._alergias = props.alergias?.trim() || null;
    this._medicacion = props.medicacion?.trim() || null;
    this._obraSocial = props.obraSocial?.trim() || null;
    this._grupoSanguineo = props.grupoSanguineo?.trim() || null;
    this._observacionesMedicas = props.observacionesMedicas?.trim() || null;
    this._contactoEmergenciaNombre =
      props.contactoEmergenciaNombre?.trim() || null;
    this._contactoEmergenciaTelefono =
      props.contactoEmergenciaTelefono?.trim() || null;
    this.legacySaacId = props.legacySaacId ?? null;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get rol(): RolParticipanteCampamento {
    return this._rol;
  }

  public get asiste(): boolean {
    return this._asiste;
  }

  public get planCuotasId(): string | null {
    return this._planCuotasId;
  }

  public get costoPersonalizado(): MontoMonetario | null {
    return this._costoPersonalizado;
  }

  public get habitacion(): string | null {
    return this._habitacion;
  }

  public get restriccionesAlimentarias(): string | null {
    return this._restriccionesAlimentarias;
  }

  public get alergias(): string | null {
    return this._alergias;
  }

  public get medicacion(): string | null {
    return this._medicacion;
  }

  public get obraSocial(): string | null {
    return this._obraSocial;
  }

  public get grupoSanguineo(): string | null {
    return this._grupoSanguineo;
  }

  public get observacionesMedicas(): string | null {
    return this._observacionesMedicas;
  }

  public get contactoEmergenciaNombre(): string | null {
    return this._contactoEmergenciaNombre;
  }

  public get contactoEmergenciaTelefono(): string | null {
    return this._contactoEmergenciaTelefono;
  }

  public calcularTarifaAplicable(campamento: Campamento): MontoMonetario {
    if (this._costoPersonalizado !== null) {
      return this._costoPersonalizado;
    }
    return this._rol === RolParticipanteCampamento.PROFE
      ? campamento.costoProfe
      : campamento.costoBase;
  }

  public calcularSaldoPendiente(
    campamento: Campamento,
    totalPagado: MontoMonetario
  ): MontoMonetario {
    return this.calcularTarifaAplicable(campamento).restar(totalPagado);
  }

  public asignarPlanCuotas(planCuotasId: string | null): void {
    this._planCuotasId = planCuotasId?.trim() || null;
  }

  public definirCostoPersonalizado(monto: MontoMonetario | null): void {
    if (monto && monto.esNegativo()) {
      throw new DomainError(
        "INSCRIPCION_CAMPAMENTO_INVALIDA",
        "El costo personalizado no puede ser negativo."
      );
    }
    this._costoPersonalizado = monto;
  }

  public cambiarRol(nuevoRol: RolParticipanteCampamento): void {
    this._rol = nuevoRol;
  }

  public actualizarAsistencia(asiste: boolean): void {
    this._asiste = asiste;
  }
}
