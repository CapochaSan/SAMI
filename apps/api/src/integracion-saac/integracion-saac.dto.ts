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
  nombreCompleto: string;
  fechaNacimiento: string | null;
  edad: number | null;
  sexo: "M" | "F" | null;
  telefono: string | null;
  email: string | null;
  tutorNombre: string | null;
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
  nombreCompleto: string;
  fechaNacimiento?: string | null;
  sexo?: string | null;
  telefono?: string | null;
  tutorNombre?: string | null;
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
      nombreCompleto: nombreCompleto.slice(0, 200),
      fechaNacimiento:
        typeof obj["fechaNacimiento"] === "string"
          ? obj["fechaNacimiento"].trim()
          : null,
      sexo: typeof obj["sexo"] === "string" ? obj["sexo"].trim() : null,
      telefono:
        typeof obj["telefono"] === "string" ? obj["telefono"].trim() : null,
      tutorNombre:
        typeof obj["tutorNombre"] === "string"
          ? obj["tutorNombre"].trim()
          : null,
      tutorTelefono:
        typeof obj["tutorTelefono"] === "string"
          ? obj["tutorTelefono"].trim()
          : null
    };
  });

  return { eventId, eventName, personas };
}
