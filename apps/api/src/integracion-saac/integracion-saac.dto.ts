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

export const CAMPOS_SYNC_SAAC_PERMITIDOS = [
  "dni",
  "nombreApellido",
  "fechaNacimiento",
  "sexo",
  "telefono",
  "domicilio",
  "tutorNombre",
  "telefonoEmergencia"
] as const;

export type CampoSyncSaac = (typeof CAMPOS_SYNC_SAAC_PERMITIDOS)[number];

export interface ImportarVisitantesSaacBody {
  eventId: string;
  eventName?: string;
  fieldsToSync?: CampoSyncSaac[];
  allowOverwrite?: boolean;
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

export interface SyncAgendaSaacBody {
  saacEventId: string;
  titulo: string;
  fechaInicio: string; // YYYY-MM-DD
  horaInicio: string; // HH:MM
  fechaFin: string; // YYYY-MM-DD
  horaFin: string; // HH:MM
  ubicacion?: string | null;
  esGeneralIglesia: boolean;
  ministerioId?: string | null;
  descripcion?: string | null;
}

export interface SyncAgendaSaacResponse {
  samiAgendaEventId: string;
  syncedAt: string;
  ministerioId: string | null;
}

export interface DeleteAgendaSaacResponse {
  eliminado: boolean;
  saacEventId: string;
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

  const fieldsToSyncRaw = body["fieldsToSync"];
  let fieldsToSync: CampoSyncSaac[] | undefined;
  if (Array.isArray(fieldsToSyncRaw)) {
    const allowed = new Set<string>(CAMPOS_SYNC_SAAC_PERMITIDOS);
    fieldsToSync = fieldsToSyncRaw
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.trim())
      .filter((x): x is CampoSyncSaac => allowed.has(x));
  }
  const allowOverwrite = body["allowOverwrite"] === true;

  return { eventId, eventName, fieldsToSync, allowOverwrite, personas };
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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HH_MM_RE = /^\d{2}:\d{2}$/;

export function parseSyncAgendaSaacBody(
  body: Record<string, unknown>
): SyncAgendaSaacBody {
  if (!body || typeof body !== "object") {
    throw new BadRequestException({
      statusCode: 400,
      message: "El cuerpo de la petición es inválido."
    });
  }

  const rawId = body["saacEventId"];
  const saacEventId =
    rawId !== undefined && rawId !== null ? String(rawId).trim().slice(0, 80) : "";
  if (!saacEventId) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo saacEventId es obligatorio."
    });
  }

  const titulo =
    typeof body["titulo"] === "string" ? body["titulo"].trim().slice(0, 160) : "";
  if (titulo.length < 3) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo titulo es obligatorio (mínimo 3 caracteres)."
    });
  }

  const fechaInicio =
    typeof body["fechaInicio"] === "string" ? body["fechaInicio"].trim() : "";
  if (!ISO_DATE_RE.test(fechaInicio)) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo fechaInicio debe tener formato YYYY-MM-DD."
    });
  }

  const fechaFinRaw =
    typeof body["fechaFin"] === "string" && body["fechaFin"].trim()
      ? body["fechaFin"].trim()
      : fechaInicio;
  if (!ISO_DATE_RE.test(fechaFinRaw)) {
    throw new BadRequestException({
      statusCode: 400,
      message: "El campo fechaFin debe tener formato YYYY-MM-DD."
    });
  }
  const fechaFin = fechaFinRaw < fechaInicio ? fechaInicio : fechaFinRaw;

  const horaInicioRaw =
    typeof body["horaInicio"] === "string" && body["horaInicio"].trim()
      ? body["horaInicio"].trim().slice(0, 5)
      : "09:00";
  const horaInicio = HH_MM_RE.test(horaInicioRaw) ? horaInicioRaw : "09:00";

  const horaFinRaw =
    typeof body["horaFin"] === "string" && body["horaFin"].trim()
      ? body["horaFin"].trim().slice(0, 5)
      : "18:00";
  const horaFin = HH_MM_RE.test(horaFinRaw) ? horaFinRaw : "18:00";

  const ubicacion =
    typeof body["ubicacion"] === "string" && body["ubicacion"].trim()
      ? body["ubicacion"].trim().slice(0, 140)
      : null;

  const esGeneralIglesia =
    typeof body["esGeneralIglesia"] === "boolean"
      ? body["esGeneralIglesia"]
      : true;

  const ministerioId =
    !esGeneralIglesia &&
    typeof body["ministerioId"] === "string" &&
    body["ministerioId"].trim()
      ? body["ministerioId"].trim()
      : null;

  const descripcion =
    typeof body["descripcion"] === "string" && body["descripcion"].trim()
      ? body["descripcion"].trim().slice(0, 2000)
      : null;

  return {
    saacEventId,
    titulo,
    fechaInicio,
    horaInicio,
    fechaFin,
    horaFin,
    ubicacion,
    esGeneralIglesia,
    ministerioId,
    descripcion
  };
}
