import { DomainError } from "./domain-errors";

/**
 * Excepción de dominio RN-06.
 * Por principio de confidencialidad y auditoría ciega, nunca debe incluir
 * fragmentos ni contenido desencriptado de la nota pastoral.
 */
export class AccesoConfidencialDenegadoError extends DomainError {
  constructor(
    mensaje = "No tenés autorización para acceder o gestionar esta nota pastoral confidencial."
  ) {
    super("ACCESO_CONFIDENCIAL_DENEGADO", mensaje);
  }
}

export class ComparticionInvalidaError extends DomainError {
  constructor(
    mensaje = "No es posible completar la operación de compartición sobre esta nota pastoral."
  ) {
    super("COMPARTICION_INVALIDA", mensaje);
  }
}
