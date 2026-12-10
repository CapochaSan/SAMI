import { DomainError } from "./domain-errors";

export class CredencialesInvalidasError extends DomainError {
  constructor(
    mensaje = "El correo o la contraseña ingresados no son correctos."
  ) {
    super("CREDENCIALES_INVALIDAS", mensaje);
  }
}

export class UsuarioInactivoError extends DomainError {
  constructor(
    mensaje = "Tu cuenta de usuario está inactiva. Por favor, comunicate con un Pastor o Administrador."
  ) {
    super("USUARIO_INACTIVO", mensaje);
  }
}

export class PermisoDenegadoError extends DomainError {
  constructor(
    mensaje = "Tu usuario no tiene permisos para realizar esta acción.",
    detalles?: Record<string, unknown>
  ) {
    super("PERMISO_DENEGADO", mensaje, detalles);
  }
}
