import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus
} from "@nestjs/common";
import {
  AccesoConfidencialDenegadoError,
  CredencialesInvalidasError,
  DomainError,
  InvalidStateTransitionError,
  PermisoDenegadoError,
  UsuarioInactivoError
} from "@sami/domain";

export interface HttpErrorResponse {
  statusCode: number;
  message: string;
  detail: string;
  codigo: string;
  code: string;
  [key: string]: unknown;
}

interface HttpResponseLike {
  status(code: number): {
    json(body: HttpErrorResponse): void;
  };
}

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter {
  public catch(exception: DomainError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<HttpResponseLike>();
    const statusCode = this.mapearHttpStatus(exception);

    const body: HttpErrorResponse = {
      statusCode,
      message: exception.message,
      detail: this.obtenerDetalleAmigable(statusCode, exception),
      codigo: exception.codigo,
      code: exception.codigo,
      ...(exception.detalles ?? {})
    };

    response.status(statusCode).json(body);
  }

  private mapearHttpStatus(exception: DomainError): number {
    if (exception instanceof CredencialesInvalidasError) {
      return HttpStatus.UNAUTHORIZED;
    }

    if (
      exception instanceof UsuarioInactivoError ||
      exception instanceof PermisoDenegadoError ||
      exception instanceof AccesoConfidencialDenegadoError
    ) {
      return HttpStatus.FORBIDDEN;
    }

    if (exception instanceof InvalidStateTransitionError) {
      return HttpStatus.UNPROCESSABLE_ENTITY;
    }

    switch (exception.codigo) {
      case "EMAIL_DUPLICADO":
      case "MIEMBRO_MINISTERIO_DUPLICADO":
      case "INSCRIPCION_DUPLICADA":
      case "SOLAPAMIENTO_CRONOGRAMA":
      case "CUPO_VEHICULO_EXCEDIDO":
      case "CONFLICTO_TRAMO_VEHICULO":
      case "HABITACION_YA_UBICADA_EN_MAPA":
        return HttpStatus.CONFLICT;
      case "PERSONA_NO_ENCONTRADA":
      case "MINISTERIO_NO_ENCONTRADO":
      case "NOTA_CONFIDENCIAL_NO_ENCONTRADA":
      case "CAMPAMENTO_NO_ENCONTRADO":
      case "INSCRIPCION_NO_ENCONTRADA":
      case "RECURSO_CAMPAMENTO_NO_ENCONTRADO":
      case "PIN_MAPA_NO_ENCONTRADO":
        return HttpStatus.NOT_FOUND;
      case "BAUTISMO_REQUERIDO":
      case "BAUTISMO_TRASLADO_INVALIDO":
      case "MEMBRESIA_YA_ACTIVA":
      case "TITULAR_MINISTERIO_NO_ELEGIBLE":
      case "EXCEPCION_ADMIN_INCOMPLETA":
      case "AUDITORIA_TRANSICION_REQUERIDA":
      case "COMPARTICION_INVALIDA":
      case "ACTIVIDAD_FUERA_DE_RANGO":
      case "CAMPAMENTO_ARCHIVADO":
      case "POZO_OFRENDAS_INSUFICIENTE":
      case "INVITACION_EXTERNA_INVALIDA":
        return HttpStatus.UNPROCESSABLE_ENTITY;
      default:
        return HttpStatus.BAD_REQUEST;
    }
  }

  private obtenerDetalleAmigable(
    statusCode: number,
    exception: DomainError
  ): string {
    switch (statusCode) {
      case HttpStatus.UNAUTHORIZED:
        return "Verificá tus datos de acceso e intentá nuevamente.";
      case HttpStatus.FORBIDDEN:
        return "Si necesitás este acceso, comunicate con un Pastor o Administrador.";
      case HttpStatus.NOT_FOUND:
        return "El registro solicitado no existe o ya no está disponible.";
      case HttpStatus.CONFLICT:
        return "Ya existe un registro equivalente cargado en el sistema.";
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return "La acción no cumple con las reglas pastorales vigentes.";
      default:
        return exception.message;
    }
  }
}
