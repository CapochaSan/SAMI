import { DomainError } from "../../errors/domain-errors";
import { generarIdDominio } from "../../shared/id-generator";
import { EstadoCampamento } from "../enums/campamento.enums";
import {
  IEstadoCampamentoState,
  obtenerEstadoCampamentoState
} from "../states/estado-campamento.state";
import {
  IPoliticaSolapamientoStrategy,
  obtenerPoliticaSolapamiento
} from "../strategies/politica-solapamiento.strategy";
import { MontoMonetario } from "../value-objects/monto-monetario.vo";

const FECHA_ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function validarFechaIso(valor: string, etiqueta: string): string {
  const limpio = (valor ?? "").trim();
  if (!FECHA_ISO_RE.test(limpio)) {
    throw new DomainError(
      "CAMPAMENTO_INVALIDO",
      `La ${etiqueta} debe tener formato YYYY-MM-DD.`
    );
  }
  const [y, m, d] = limpio.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  if (
    Number.isNaN(dt.getTime()) ||
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m! - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new DomainError(
      "CAMPAMENTO_INVALIDO",
      `La ${etiqueta} no corresponde a una fecha válida del calendario.`
    );
  }
  return limpio;
}

export interface CampamentoProps {
  id?: string;
  iglesiaId: string;
  ministerioId?: string | null;
  reunionAgendaId?: string | null;
  nombre: string;
  descripcion?: string;
  lugar?: string;
  ubicacionUrl?: string | null;
  coordenadas?: string | null;
  esGeneralIglesia?: boolean;
  sincronizarAgendaSami?: boolean;
  emergenciaInfo?: Record<string, unknown> | null;
  fechaInicio: string;
  fechaFin: string;
  horaInicio?: string | null;
  horaFin?: string | null;
  costoBase: MontoMonetario;
  costoProfe: MontoMonetario;
  estado?: EstadoCampamento;
  permitirSolapamientoCronograma?: boolean;
  hitosCronogramaPorDia?: Record<string, unknown> | null;
  legacySaacId?: number | null;
  creadoEn?: Date;
}

export class Campamento {
  public readonly id: string;
  public readonly iglesiaId: string;
  private _ministerioId: string | null;
  private _reunionAgendaId: string | null;
  private _nombre: string;
  private _descripcion: string;
  private _lugar: string;
  private _ubicacionUrl: string | null;
  private _coordenadas: string | null;
  private _esGeneralIglesia: boolean;
  private _sincronizarAgendaSami: boolean;
  private _emergenciaInfo: Record<string, unknown> | null;
  private _fechaInicio: string;
  private _fechaFin: string;
  private _horaInicio: string | null;
  private _horaFin: string | null;
  private _costoBase: MontoMonetario;
  private _costoProfe: MontoMonetario;
  private _estadoState: IEstadoCampamentoState;
  private _permitirSolapamientoCronograma: boolean;
  private _hitosCronogramaPorDia: Record<string, unknown> | null;
  public readonly legacySaacId: number | null;
  public readonly creadoEn: Date;

  constructor(props: CampamentoProps) {
    const iglesiaId = props.iglesiaId?.trim();
    if (!iglesiaId) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "El campamento debe pertenecer a una iglesia válida."
      );
    }

    const nombre = props.nombre?.trim();
    if (!nombre || nombre.length < 2) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "Ingresá un nombre para el campamento (al menos 2 caracteres)."
      );
    }

    const fechaInicio = validarFechaIso(props.fechaInicio, "fecha de inicio");
    const fechaFin = validarFechaIso(props.fechaFin, "fecha de fin");
    if (fechaFin < fechaInicio) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "La fecha de fin no puede ser anterior a la fecha de inicio."
      );
    }

    if (props.costoBase.esNegativo() || props.costoProfe.esNegativo()) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "Los costos base y de profe no pueden ser negativos."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this.iglesiaId = iglesiaId;
    this._ministerioId = props.ministerioId?.trim() || null;
    this._reunionAgendaId = props.reunionAgendaId?.trim() || null;
    this._nombre = nombre;
    this._descripcion = (props.descripcion ?? "").trim();
    this._lugar = (props.lugar ?? "").trim();
    this._ubicacionUrl = props.ubicacionUrl?.trim() || null;
    this._coordenadas = props.coordenadas?.trim() || null;
    this._esGeneralIglesia = props.esGeneralIglesia ?? true;
    this._sincronizarAgendaSami = props.sincronizarAgendaSami ?? false;
    this._emergenciaInfo = props.emergenciaInfo ?? null;
    this._fechaInicio = fechaInicio;
    this._fechaFin = fechaFin;
    this._horaInicio = props.horaInicio?.trim() || null;
    this._horaFin = props.horaFin?.trim() || null;
    this._costoBase = props.costoBase;
    this._costoProfe = props.costoProfe;
    this._estadoState = obtenerEstadoCampamentoState(
      props.estado ?? EstadoCampamento.BORRADOR
    );
    this._permitirSolapamientoCronograma =
      props.permitirSolapamientoCronograma ?? true;
    this._hitosCronogramaPorDia = props.hitosCronogramaPorDia ?? null;
    this.legacySaacId = props.legacySaacId ?? null;
    this.creadoEn = props.creadoEn ? new Date(props.creadoEn.getTime()) : new Date();
  }

  public get ministerioId(): string | null {
    return this._ministerioId;
  }

  public get reunionAgendaId(): string | null {
    return this._reunionAgendaId;
  }

  public get nombre(): string {
    return this._nombre;
  }

  public get descripcion(): string {
    return this._descripcion;
  }

  public get lugar(): string {
    return this._lugar;
  }

  public get ubicacionUrl(): string | null {
    return this._ubicacionUrl;
  }

  public get coordenadas(): string | null {
    return this._coordenadas;
  }

  public get esGeneralIglesia(): boolean {
    return this._esGeneralIglesia;
  }

  public get sincronizarAgendaSami(): boolean {
    return this._sincronizarAgendaSami;
  }

  public get emergenciaInfo(): Record<string, unknown> | null {
    return this._emergenciaInfo;
  }

  public get fechaInicio(): string {
    return this._fechaInicio;
  }

  public get fechaFin(): string {
    return this._fechaFin;
  }

  public get horaInicio(): string | null {
    return this._horaInicio;
  }

  public get horaFin(): string | null {
    return this._horaFin;
  }

  public get costoBase(): MontoMonetario {
    return this._costoBase;
  }

  public get costoProfe(): MontoMonetario {
    return this._costoProfe;
  }

  public get estado(): EstadoCampamento {
    return this._estadoState.estado;
  }

  public get permitirSolapamientoCronograma(): boolean {
    return this._permitirSolapamientoCronograma;
  }

  public get hitosCronogramaPorDia(): Record<string, unknown> | null {
    return this._hitosCronogramaPorDia;
  }

  public permiteModificacionesOperativas(): boolean {
    return this._estadoState.permiteModificacionesOperativas();
  }

  public asegurarModificable(): void {
    if (!this._estadoState.permiteModificacionesOperativas()) {
      throw new DomainError(
        "CAMPAMENTO_ARCHIVADO",
        "Este campamento está archivado y no permite modificaciones operativas."
      );
    }
  }

  public transicionarA(destino: EstadoCampamento): void {
    this._estadoState.validarTransicion(destino);
    this._estadoState = obtenerEstadoCampamentoState(destino);
  }

  public contieneFecha(fechaIso: string): boolean {
    const limpio = validarFechaIso(fechaIso, "fecha de la actividad");
    return limpio >= this._fechaInicio && limpio <= this._fechaFin;
  }

  public obtenerPoliticaSolapamiento(): IPoliticaSolapamientoStrategy {
    return obtenerPoliticaSolapamiento(this._permitirSolapamientoCronograma);
  }

  public actualizarDatos(params: {
    nombre?: string;
    descripcion?: string;
    lugar?: string;
    ubicacionUrl?: string | null;
    coordenadas?: string | null;
    esGeneralIglesia?: boolean;
    sincronizarAgendaSami?: boolean;
    emergenciaInfo?: Record<string, unknown> | null;
    ministerioId?: string | null;
    fechaInicio?: string;
    fechaFin?: string;
    horaInicio?: string | null;
    horaFin?: string | null;
    costoBase?: MontoMonetario;
    costoProfe?: MontoMonetario;
    permitirSolapamientoCronograma?: boolean;
  }): void {
    this.asegurarModificable();

    const nextInicio =
      params.fechaInicio !== undefined
        ? validarFechaIso(params.fechaInicio, "fecha de inicio")
        : this._fechaInicio;
    const nextFin =
      params.fechaFin !== undefined
        ? validarFechaIso(params.fechaFin, "fecha de fin")
        : this._fechaFin;

    if (nextFin < nextInicio) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "La fecha de fin no puede ser anterior a la fecha de inicio."
      );
    }

    if (params.nombre !== undefined) {
      const limpio = params.nombre.trim();
      if (limpio.length < 2) {
        throw new DomainError(
          "CAMPAMENTO_INVALIDO",
          "Ingresá un nombre para el campamento (al menos 2 caracteres)."
        );
      }
      this._nombre = limpio;
    }

    if (params.costoBase && params.costoBase.esNegativo()) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "El costo base no puede ser negativo."
      );
    }
    if (params.costoProfe && params.costoProfe.esNegativo()) {
      throw new DomainError(
        "CAMPAMENTO_INVALIDO",
        "El costo para profes no puede ser negativo."
      );
    }

    this._fechaInicio = nextInicio;
    this._fechaFin = nextFin;
    if (params.descripcion !== undefined) {
      this._descripcion = params.descripcion.trim();
    }
    if (params.lugar !== undefined) {
      this._lugar = params.lugar.trim();
    }
    if (params.ubicacionUrl !== undefined) {
      this._ubicacionUrl = params.ubicacionUrl?.trim() || null;
    }
    if (params.coordenadas !== undefined) {
      this._coordenadas = params.coordenadas?.trim() || null;
    }
    if (params.esGeneralIglesia !== undefined) {
      this._esGeneralIglesia = params.esGeneralIglesia;
    }
    if (params.sincronizarAgendaSami !== undefined) {
      this._sincronizarAgendaSami = params.sincronizarAgendaSami;
    }
    if (params.emergenciaInfo !== undefined) {
      this._emergenciaInfo = params.emergenciaInfo;
    }
    if (params.ministerioId !== undefined) {
      this._ministerioId = params.ministerioId?.trim() || null;
    }
    if (params.horaInicio !== undefined) {
      this._horaInicio = params.horaInicio?.trim() || null;
    }
    if (params.horaFin !== undefined) {
      this._horaFin = params.horaFin?.trim() || null;
    }
    if (params.costoBase !== undefined) {
      this._costoBase = params.costoBase;
    }
    if (params.costoProfe !== undefined) {
      this._costoProfe = params.costoProfe;
    }
    if (params.permitirSolapamientoCronograma !== undefined) {
      this._permitirSolapamientoCronograma =
        params.permitirSolapamientoCronograma;
    }
  }

  public actualizarPermitirSolapamiento(permitir: boolean): void {
    this.asegurarModificable();
    this._permitirSolapamientoCronograma = permitir;
  }

  public vincularReunionAgenda(reunionAgendaId: string | null): void {
    this._reunionAgendaId = reunionAgendaId?.trim() || null;
  }

  public actualizarEmergenciaInfo(
    info: Record<string, unknown> | null
  ): void {
    this.asegurarModificable();
    this._emergenciaInfo = info;
  }
}
