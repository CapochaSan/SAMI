import {
  PermisoDenegadoError,
  UsuarioInactivoError
} from "../errors/auth-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { Email } from "../value-objects/email.vo";
import { RolSistema } from "./rol-sistema.enum";

export interface UsuarioProps {
  id?: string;
  email: Email;
  passwordHash: string;
  rol: RolSistema;
  activo?: boolean;
  esAncianoOPastor?: boolean;
  personaId?: string | null;
  creadoEn?: Date;
}

export class Usuario {
  public readonly id: string;
  private _email: Email;
  private _passwordHash: string;
  private _rol: RolSistema;
  private _activo: boolean;
  private _esAncianoOPastor: boolean;
  private _personaId: string | null;
  public readonly creadoEn: Date;

  constructor(props: UsuarioProps) {
    if (!props.passwordHash || props.passwordHash.trim().length === 0) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "La contraseña protegida del usuario es obligatoria."
      );
    }

    if (!Object.values(RolSistema).includes(props.rol)) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "El rol asignado al usuario no es válido."
      );
    }

    if (
      props.creadoEn !== undefined &&
      (!(props.creadoEn instanceof Date) ||
        Number.isNaN(props.creadoEn.getTime()))
    ) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "La fecha de creación del usuario no es válida."
      );
    }

    this.id = props.id?.trim() || generarIdDominio();
    this._email = props.email;
    this._passwordHash = props.passwordHash;
    this._rol = props.rol;
    this._activo = props.activo ?? true;
    this._esAncianoOPastor = props.esAncianoOPastor ?? false;
    this._personaId = props.personaId?.trim() || null;
    this.creadoEn = props.creadoEn
      ? new Date(props.creadoEn.getTime())
      : new Date();
  }

  public get email(): Email {
    return this._email;
  }

  public get passwordHash(): string {
    return this._passwordHash;
  }

  public get rol(): RolSistema {
    return this._rol;
  }

  public get activo(): boolean {
    return this._activo;
  }

  public get esAncianoOPastor(): boolean {
    return this._esAncianoOPastor;
  }

  public get personaId(): string | null {
    return this._personaId;
  }

  public puedeIniciarSesion(): boolean {
    return this._activo && this._rol !== RolSistema.MIEMBRO;
  }

  /**
   * Valida las reglas de acceso al sistema durante el inicio de sesión:
   * - Un usuario inactivo no puede ingresar.
   * - Un usuario con rol MIEMBRO no tiene acceso habilitado en el MVP.
   */
  public verificarAccesoSistema(): void {
    if (!this._activo) {
      throw new UsuarioInactivoError();
    }

    if (this._rol === RolSistema.MIEMBRO) {
      throw new PermisoDenegadoError(
        "Tu cuenta tiene rol Miembro y aún no cuenta con acceso habilitado al sistema. Si necesitás ingresar, consultá con un Pastor o Administrador.",
        { rol: this._rol }
      );
    }
  }

  public esAdminPastor(): boolean {
    return this._rol === RolSistema.ADMIN_PASTOR;
  }

  public desactivar(): void {
    this._activo = false;
  }

  public activar(): void {
    this._activo = true;
  }

  public cambiarRol(nuevoRol: RolSistema): void {
    if (!Object.values(RolSistema).includes(nuevoRol)) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "El rol indicado no es válido."
      );
    }
    this._rol = nuevoRol;
  }

  public vincularPersona(personaId: string | null): void {
    this._personaId = personaId?.trim() || null;
  }
}
