import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";

export interface IglesiaProps {
  id?: string;
  nombre: string;
  localidad?: string;
  activo?: boolean;
  creadoEn?: Date;
}

export class Iglesia {
  public readonly id: string;
  private _nombre: string;
  private _localidad: string;
  private _activo: boolean;
  public readonly creadoEn: Date;

  constructor(props: IglesiaProps) {
    if (!props.nombre || props.nombre.trim().length < 2) {
      throw new DomainError(
        "VALOR_INVALIDO",
        "Por favor, ingresá el nombre de la iglesia (al menos 2 caracteres)."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this._nombre = props.nombre.trim();
    this._localidad = props.localidad?.trim() ?? "";
    this._activo = props.activo ?? true;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get nombre(): string {
    return this._nombre;
  }

  public get localidad(): string {
    return this._localidad;
  }

  public get activo(): boolean {
    return this._activo;
  }
}
