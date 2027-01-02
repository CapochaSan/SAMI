import {
  PermisoDenegadoError,
  UsuarioInactivoError
} from "../errors/auth-errors";
import { DomainError } from "../errors/domain-errors";
import { generarIdDominio } from "../shared/id-generator";
import { Email } from "../value-objects/email.vo";
import { RolSistema } from "./rol-sistema.enum";

export const ProveedorAuth = {
  LOCAL: "LOCAL",
  GOOGLE: "GOOGLE"
} as const;

export type ProveedorAuth = (typeof ProveedorAuth)[keyof typeof ProveedorAuth];

export const EstadoVinculacion = {
  SIN_IGLESIA: "SIN_IGLESIA",
  PENDIENTE_APROBACION: "PENDIENTE_APROBACION",
  ACTIVO_EN_IGLESIA: "ACTIVO_EN_IGLESIA",
  SOLO_CAMPAMENTO: "SOLO_CAMPAMENTO"
} as const;

export type EstadoVinculacion =
  (typeof EstadoVinculacion)[keyof typeof EstadoVinculacion];

export interface UsuarioProps {
  id?: string;
  email: Email;
  passwordHash: string;
  rol: RolSistema;
  activo?: boolean;
  esAncianoOPastor?: boolean;
  esSuperAdmin?: boolean;
  personaId?: string | null;
  iglesiaId?: string | null;
  proveedorAuth?: ProveedorAuth;
  googleSub?: string | null;
  avatarUrl?: string | null;
  estadoVinculacion?: EstadoVinculacion;
  creadoEn?: Date;
}

export class Usuario {
  public readonly id: string;
  private _email: Email;
  private _passwordHash: string;
  private _rol: RolSistema;
  private _activo: boolean;
  private _esAncianoOPastor: boolean;
  private _esSuperAdmin: boolean;
  private _personaId: string | null;
  private _iglesiaId: string | null;
  private _proveedorAuth: ProveedorAuth;
  private _googleSub: string | null;
  private _avatarUrl: string | null;
  private _estadoVinculacion: EstadoVinculacion;
  public readonly creadoEn: Date;

  constructor(props: UsuarioProps) {
    const proveedor = props.proveedorAuth ?? ProveedorAuth.LOCAL;

    if (
      proveedor === ProveedorAuth.LOCAL &&
      (!props.passwordHash || props.passwordHash.trim().length === 0)
    ) {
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

    const iglesiaNormalizada = props.iglesiaId?.trim() || null;

    this.id = props.id?.trim() || generarIdDominio();
    this._email = props.email;
    this._passwordHash = props.passwordHash || "GOOGLE_OAUTH_SIN_PASSWORD";
    this._rol = props.rol;
    this._activo = props.activo ?? true;
    this._esAncianoOPastor = props.esAncianoOPastor ?? false;
    this._esSuperAdmin = props.esSuperAdmin ?? false;
    this._personaId = props.personaId?.trim() || null;
    this._iglesiaId = iglesiaNormalizada;
    this._proveedorAuth = proveedor;
    this._googleSub = props.googleSub?.trim() || null;
    this._avatarUrl = props.avatarUrl?.trim() || null;
    this._estadoVinculacion =
      props.estadoVinculacion ??
      (iglesiaNormalizada
        ? EstadoVinculacion.ACTIVO_EN_IGLESIA
        : EstadoVinculacion.SIN_IGLESIA);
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

  public get esSuperAdmin(): boolean {
    return this._esSuperAdmin;
  }

  public get personaId(): string | null {
    return this._personaId;
  }

  public get iglesiaId(): string | null {
    return this._iglesiaId;
  }

  public get proveedorAuth(): ProveedorAuth {
    return this._proveedorAuth;
  }

  public get googleSub(): string | null {
    return this._googleSub;
  }

  public get avatarUrl(): string | null {
    return this._avatarUrl;
  }

  public get estadoVinculacion(): EstadoVinculacion {
    return this._estadoVinculacion;
  }

  public puedeIniciarSesion(): boolean {
    if (!this._activo) {
      return false;
    }
    if (this._rol === RolSistema.MIEMBRO) {
      return this._estadoVinculacion === EstadoVinculacion.ACTIVO_EN_IGLESIA;
    }
    return true;
  }

  /**
   * Valida las reglas de acceso al sistema durante el inicio de sesión:
   * - Un usuario inactivo no puede ingresar.
   * - Un usuario con rol MIEMBRO solo puede ingresar al Portal de Miembros si
   *   está activo y vinculado a una iglesia (ACTIVO_EN_IGLESIA).
   */
  public verificarAccesoSistema(): void {
    if (!this._activo) {
      throw new UsuarioInactivoError();
    }

    if (
      this._rol === RolSistema.MIEMBRO &&
      this._estadoVinculacion !== EstadoVinculacion.ACTIVO_EN_IGLESIA
    ) {
      throw new PermisoDenegadoError(
        "Tu cuenta con rol Miembro debe estar vinculada y activa en una iglesia para acceder al Portal de Miembros. Si necesitás ingresar, consultá con un Pastor o Administrador.",
        { rol: this._rol, estadoVinculacion: this._estadoVinculacion }
      );
    }
  }

  public esAdminPastor(): boolean {
    return (
      this._rol === RolSistema.ADMIN_PASTOR ||
      this._rol === RolSistema.PASTOR_ANCIANO
    );
  }

  public esAdminTecnico(): boolean {
    return (
      this._rol === RolSistema.ADMIN_PASTOR ||
      this._rol === RolSistema.ADMIN_SISTEMA
    );
  }

  public tieneIglesiaActiva(): boolean {
    return (
      this._estadoVinculacion === EstadoVinculacion.ACTIVO_EN_IGLESIA &&
      this._iglesiaId !== null
    );
  }

  public esSoloCampamento(): boolean {
    return this._estadoVinculacion === EstadoVinculacion.SOLO_CAMPAMENTO;
  }

  public vincularAIglesia(params: {
    iglesiaId: string;
    rol: RolSistema;
    personaId?: string | null;
    esAncianoOPastor?: boolean;
  esSuperAdmin?: boolean;
  }): void {
    const idLimpio = params.iglesiaId.trim();
    if (!idLimpio) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "Se requiere un identificador de iglesia válido para vincular la cuenta."
      );
    }
    this._iglesiaId = idLimpio;
    this._rol = params.rol;
    this._estadoVinculacion = EstadoVinculacion.ACTIVO_EN_IGLESIA;
    if (params.personaId !== undefined) {
      this._personaId = params.personaId?.trim() || null;
    }
    if (params.esAncianoOPastor !== undefined) {
      this._esAncianoOPastor = params.esAncianoOPastor;
    }
  }

  public vincularGoogle(googleSub: string): void {
    const limpio = googleSub.trim();
    if (limpio) {
      this._googleSub = limpio;
    }
  }

  public actualizarAvatarUrl(avatarUrl: string | null): void {
    this._avatarUrl = avatarUrl?.trim() || null;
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

  public actualizarHabilitacionPastoral(esAncianoOPastor: boolean): void {
    this._esAncianoOPastor = esAncianoOPastor;
  }

  public actualizarPasswordHash(nuevoHash: string): void {
    const limpio = nuevoHash?.trim() ?? "";
    if (!limpio) {
      throw new DomainError(
        "USUARIO_INVALIDO",
        "La contraseña protegida del usuario no puede estar vacía."
      );
    }
    this._passwordHash = limpio;
  }

  public vincularPersona(personaId: string | null): void {
    this._personaId = personaId?.trim() || null;
  }
}
