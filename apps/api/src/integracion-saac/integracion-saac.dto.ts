import { BadRequestException } from "@nestjs/common";

export interface ExportarPersonasSaacQuery {
  ministerioId?: string;
  edadMin?: number;
  edadMax?: number;
  q?: string;
  iglesiaId?: string;
}

export interface FiltroOpcionSaac {
  id: string;
  nombre: string;
}

export interface PersonaExportadaSaacItem {
  samiPersonaId: string;
  dni: string | null;
  tieneDni: boolean;
  nombre: string;
  apellido: string;
  nombreCompleto: string;
  fechaNacimiento: string | null;
  edad: number | null;
  sexo: "M" | "F" | null;
  telefono: string | null;
  email: string | null;
  domicilio: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
  tutorTelefono: string | null;
  estadoEclesiastico: string;
  ministerios: FiltroOpcionSaac[];
  celula: FiltroOpcionSaac | null;
}

export interface FiltrosDisponiblesSaac {
  ministerios: FiltroOpcionSaac[];
  celulas: FiltroOpcionSaac[];
  estados: string[];
}

export interface ExportarPersonasSaacResponse {
  iglesiaId: string | null;
  generadoEn: string;
  total: number;
  omitidosSinDni: number;
  filtrosDisponibles: FiltrosDisponiblesSaac;
  items: PersonaExportadaSaacItem[];
}

export interface VisitanteSaacInput {
  samiPersonaId?: string | null;
  accion?: "VINCULAR" | "CREAR";
  dni?: string | null;
  nombre?: string | null;
  apellido?: string | null;
  nombreCompleto: string;
  fechaNacimiento?: string | null;
  sexo?: string | null;
  telefono?: string | null;
  domicilio?: string | null;
  tutorNombre?: string | null;
  telefonoEmergencia?: string | null;
  tutorTelefono?: string | null;
}

export interface ImportarVisitantesSaacBody {
  eventId: string;
  eventName?: string;
  personas: VisitanteSaacInput[];
}

export interface DetalleImportacionVisitanteSaac {
  dni: string;
  accion: "CREADO" | "EXISTENTE" | "VINCULADO" | "OMITIDO";
  samiPersonaId: string | null;
}

export interface ImportarVisitantesSaacResponse {
  creadosComoVisitante: number;
  yaExistianPorDni: number;
  vinculados: number;
  omitidos: number;
  detalle: DetalleImportacionVisitanteSaac[];
}

export interface ParticipacionSaacItemInput {
  samiPersonaId: string;
  rolEnEvento?: string | null;
  telefono?: string | null;
  fechaNacimiento?: string | null;
  domicilio?: string | null;
  tutorNombre?: string | null;
  telefonoEmergencia?: string | null;
}

export interface RegistrarParticipacionesSaacBody {
  eventoNombre: string;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  participantes: ParticipacionSaacItemInput[];
}

export interface DetalleParticipacionSaac {
  samiPersonaId: string;
  accion: "REGISTRADO" | "YA_REGISTRADO" | "NO_ENCONTRADO";
}

export interface RegistrarParticipacionesSaacResponse {
  registrados: number;
  yaRegistrados: number;
  noEncontrados: number;
  datosCompletados: number;
  detalle: DetalleParticipacionSaac[];
}

export interface GenerarSsoTicketResponse {
  ticket: string;
  expiresInSeconds: number;
}

export interface ValidarSsoTicketResponse {
  valid: true;
  email: string;
  nombre: string;
  samiPersonaId: string | null;
  rol: string;
  avatarUrl: string | null;
}

export interface SaacVerificarUsuarioResponse {
  exists: boolean;
  usuario?: {
    id: string;
    email: string;
    nombre: string;
    avatarUrl: string | null;
    activo: boolean;
  };
}

function parseOptionalInt(
  value: unknown,
  fieldName: string
): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 0 || num > 120) {
    throw new BadRequestException({
      statusCode: 400,
      message: `${fieldName} debe ser un entero entre 0 y 120.`
    });
  }
  return num;
}

export function parseExportarPersonasQuery(
  query: Record<string, unknown>
): ExportarPersonasSaacQuery {
  const ministerioId =
    typeof query["ministerioId"] === "string" && query["ministerioId"].trim()
      ? query["ministerioId"].trim()
      : undefined;
  const iglesiaId =
    typeof query["iglesiaId"] === "string" && query["iglesiaId"].trim()
      ? query["iglesiaId"].trim()
      : undefined;
  const q =
    typeof query["q"] === "string" && query["q"].trim()
      ? query["q"].trim().slice(0, 120)
      : undefined;

  return {
    ministerioId,
    iglesiaId,
    q,
    edadMin: parseOptionalInt(query["edadMin"], "edadMin"),
    edadMax: parseOptionalInt(query["edadMax"], "edadMax")
  };
}

export function parseImportarVisitantesBody(
  body: Record<string, unknown>
): ImportarVisitantesSaacBody {
  if (!body || typeof body !== "object") {
    throw new BadRequestException({
      statusCode: 400,
      message: "El cuerpo de la petición es inválido."
    });
  }

  const eventId =
    typeof body["eventId"] === "string" ? body["eventId"].trim() : "";
  if (!eventId) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo eventId es obligatorio."
    });
  }

  const eventName =
    typeof body["eventName"] === "string" && body["eventName"].trim()
      ? body["eventName"].trim().slice(0, 200)
      : undefined;

  const personasRaw = body["personas"];
  if (!Array.isArray(personasRaw) || personasRaw.length > 2000) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo personas debe ser un arreglo de hasta 2000 elementos."
    });
  }

  const personas: VisitanteSaacInput[] = personasRaw.map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new BadRequestException({
        statusCode: 400,
        message: `personas[${idx}] debe ser un objeto.`
      });
    }
    const obj = item as Record<string, unknown>;
    const dni = typeof obj["dni"] === "string" ? obj["dni"].trim() : "";
    const samiPersonaId =
      typeof obj["samiPersonaId"] === "string" && obj["samiPersonaId"].trim()
        ? obj["samiPersonaId"].trim()
        : null;
    const accionRaw =
      typeof obj["accion"] === "string"
        ? obj["accion"].trim().toUpperCase()
        : "";
    const accion =
      accionRaw === "VINCULAR" || accionRaw === "CREAR"
        ? (accionRaw as "VINCULAR" | "CREAR")
        : undefined;
    const nombreCompleto =
      typeof obj["nombreCompleto"] === "string"
        ? obj["nombreCompleto"].trim()
        : "";
    if (!nombreCompleto) {
      throw new BadRequestException({
        statusCode: 400,
        message: `personas[${idx}].nombreCompleto es obligatorio.`
      });
    }
    return {
      samiPersonaId,
      accion,
      dni,
      nombre:
        typeof obj["nombre"] === "string" && obj["nombre"].trim()
          ? obj["nombre"].trim().slice(0, 100)
          : null,
      apellido:
        typeof obj["apellido"] === "string" && obj["apellido"].trim()
          ? obj["apellido"].trim().slice(0, 100)
          : null,
      nombreCompleto: nombreCompleto.slice(0, 200),
      fechaNacimiento:
        typeof obj["fechaNacimiento"] === "string"
          ? obj["fechaNacimiento"].trim()
          : null,
      sexo: typeof obj["sexo"] === "string" ? obj["sexo"].trim() : null,
      telefono:
        typeof obj["telefono"] === "string" ? obj["telefono"].trim() : null,
      domicilio:
        typeof obj["domicilio"] === "string" && obj["domicilio"].trim()
          ? obj["domicilio"].trim().slice(0, 255)
          : null,
      tutorNombre:
        typeof obj["tutorNombre"] === "string" && obj["tutorNombre"].trim()
          ? obj["tutorNombre"].trim().slice(0, 200)
          : null,
      telefonoEmergencia:
        typeof obj["telefonoEmergencia"] === "string" &&
        obj["telefonoEmergencia"].trim()
          ? obj["telefonoEmergencia"].trim().slice(0, 50)
          : null,
      tutorTelefono:
        typeof obj["tutorTelefono"] === "string" && obj["tutorTelefono"].trim()
          ? obj["tutorTelefono"].trim().slice(0, 50)
          : null
    };
  });

  return { eventId, eventName, personas };
}

export function parseRegistrarParticipacionesBody(
  body: Record<string, unknown>
): RegistrarParticipacionesSaacBody {
  if (!body || typeof body !== "object") {
    throw new BadRequestException({
      statusCode: 400,
      message: "El cuerpo de la petición es inválido."
    });
  }

  const eventoNombre =
    typeof body["eventoNombre"] === "string"
      ? body["eventoNombre"].trim().slice(0, 200)
      : "";
  if (!eventoNombre) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo eventoNombre es obligatorio."
    });
  }

  const fechaInicio =
    typeof body["fechaInicio"] === "string" && body["fechaInicio"].trim()
      ? body["fechaInicio"].trim().slice(0, 32)
      : null;
  const fechaFin =
    typeof body["fechaFin"] === "string" && body["fechaFin"].trim()
      ? body["fechaFin"].trim().slice(0, 32)
      : null;

  const participantesRaw = body["participantes"];
  if (!Array.isArray(participantesRaw) || participantesRaw.length > 2000) {
    throw new BadRequestException({
      statusCode: 400,
      message:
        "El campo participantes debe ser un arreglo de hasta 2000 elementos."
    });
  }

  const participantes: ParticipacionSaacItemInput[] = participantesRaw.map(
    (item, idx) => {
      if (!item || typeof item !== "object") {
        throw new BadRequestException({
          statusCode: 400,
          message: `participantes[${idx}] debe ser un objeto.`
        });
      }
      const obj = item as Record<string, unknown>;
      const samiPersonaId =
        typeof obj["samiPersonaId"] === "string"
          ? obj["samiPersonaId"].trim()
          : "";
      if (!samiPersonaId) {
        throw new BadRequestException({
          statusCode: 400,
          message: `participantes[${idx}].samiPersonaId es obligatorio.`
        });
      }
      return {
        samiPersonaId,
        rolEnEvento:
          typeof obj["rolEnEvento"] === "string" && obj["rolEnEvento"].trim()
            ? obj["rolEnEvento"].trim().slice(0, 50)
            : null,
        telefono:
          typeof obj["telefono"] === "string" && obj["telefono"].trim()
            ? obj["telefono"].trim()
            : null,
        fechaNacimiento:
          typeof obj["fechaNacimiento"] === "string" &&
          obj["fechaNacimiento"].trim()
            ? obj["fechaNacimiento"].trim()
            : null,
        domicilio:
          typeof obj["domicilio"] === "string" && obj["domicilio"].trim()
            ? obj["domicilio"].trim().slice(0, 255)
            : null,
        tutorNombre:
          typeof obj["tutorNombre"] === "string" && obj["tutorNombre"].trim()
            ? obj["tutorNombre"].trim().slice(0, 200)
            : null,
        telefonoEmergencia:
          typeof obj["telefonoEmergencia"] === "string" &&
          obj["telefonoEmergencia"].trim()
            ? obj["telefonoEmergencia"].trim().slice(0, 50)
            : null
      };
    }
  );

  return { eventoNombre, fechaInicio, fechaFin, participantes };
}
