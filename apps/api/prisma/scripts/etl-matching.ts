import { formatWhatsAppUrl, sanitizePhone } from "@sami/contracts";
import { MontoMonetario } from "@sami/domain";

export type LegacyMovimientoTabla =
  | "sales_credits"
  | "offering_funds"
  | "offering_assignments"
  | "expense_transactions";

export type SaacUserResolution =
  | { action: "REMAP_LEGACY_ADMIN"; targetEmail: string }
  | { action: "REUSE_EXISTING"; samiUserId: string }
  | {
      action: "CREATE_SOLO_CAMPAMENTO";
      payload: {
        email: string;
        passwordHash: string;
        avatarUrl: string | null;
        googleSub: string | null;
        activo: boolean;
        rol: "SERVIDOR";
        estadoVinculacion: "SOLO_CAMPAMENTO";
        esAncianoOPastor: false;
        esSuperAdmin: false;
      };
    };

export interface SaacUserInput {
  id: number;
  username: string;
  email: string;
  nombre_completo: string;
  hashed_password: string;
  avatar_url: string | null;
  google_sub: string | null;
  activo: boolean;
}

export interface SamiUserIndexEntry {
  id: string;
  email: string;
}

export interface SaacPersonInput {
  id: number;
  sami_persona_id: string | null;
  dni: string;
  nombre_completo: string;
  apellido: string | null;
  nombre: string | null;
  fecha_nacimiento: string | null; // YYYY-MM-DD
  sexo: string | null;
  direccion: string | null;
  tutor_nombre: string | null;
  tutor_telefono: string | null;
  telefono_personal: string | null;
  medical_tutor_nombre?: string | null;
  medical_tutor_telefono?: string | null;
}

export interface SamiPersonIndexEntry {
  id: string;
  dni: string | null;
  nombre: string;
  apellido: string;
  fechaNacimiento: string | null; // YYYY-MM-DD
  sexo: "MASCULINO" | "FEMENINO" | null;
  telefonoNormalizado: string | null;
  domicilio: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
}

export interface PersonOverrideEntry {
  action: "LINK" | "CREATE";
  samiPersonaId?: string;
}

export type PersonMatchMethod =
  | "OVERRIDE_LINK"
  | "OVERRIDE_CREATE"
  | "BY_ID"
  | "BY_DNI"
  | "BY_NAME_DOB"
  | "MATCH_BY_NAME_ONLY"
  | "CREATED_NEW";

export interface PersonMatchResult {
  method: PersonMatchMethod;
  samiPerson: SamiPersonIndexEntry | null;
  reason: string;
}

export interface NonDestructiveConflict {
  campo: string;
  valorSami: string;
  valorSaac: string;
}

export interface NonDestructivePatchResult {
  patch: Partial<{
    dni: string;
    fechaNacimiento: string;
    sexo: "MASCULINO" | "FEMENINO";
    domicilio: string;
    tutorNombre: string;
    telefonoEmergencia: string;
    telefonoNormalizado: string;
  }>;
  conflicts: NonDestructiveConflict[];
}

const DECIMAL_TEXT_RE = /^(-)?(\d+)(?:\.(\d+))?$/;

/**
 * Convierte un string decimal proveniente de PostgreSQL `::text` directamente a
 * MontoMonetario (entero en centavos) sin pasar jamás por Number()/parseFloat().
 */
export function decimalTextToMonto(raw: string | null | undefined): MontoMonetario {
  const cleaned = (raw ?? "0").trim();
  if (!cleaned) {
    return MontoMonetario.cero();
  }
  const match = DECIMAL_TEXT_RE.exec(cleaned);
  if (!match) {
    throw new Error(`Formato decimal inválido desde PostgreSQL: "${raw}"`);
  }
  const isNegative = Boolean(match[1]);
  const intPart = match[2] ?? "0";
  const fracRaw = match[3] ?? "";

  if (fracRaw.length > 2) {
    const trailing = fracRaw.slice(2);
    if (!/^0+$/.test(trailing)) {
      throw new Error(
        `El valor decimal "${raw}" supera la precisión de 2 decimales.`
      );
    }
  }
  const fracPart = (fracRaw + "00").slice(0, 2);
  const absCentavos = Number(intPart) * 100 + Number(fracPart);
  if (!Number.isSafeInteger(absCentavos)) {
    throw new Error(`Overflow entero al convertir monto: "${raw}"`);
  }
  const signed = isNegative && absCentavos !== 0 ? -absCentavos : absCentavos;
  return MontoMonetario.desdeCentavos(signed, { permitirNegativo: true });
}

export function sumDecimalTexts(
  values: ReadonlyArray<string | null | undefined>
): MontoMonetario {
  let acc = MontoMonetario.cero();
  for (const v of values) {
    acc = acc.sumar(decimalTextToMonto(v));
  }
  return acc;
}

export function montoToDecimalString(monto: MontoMonetario): string {
  const neg = monto.centavos < 0;
  const abs = Math.abs(monto.centavos);
  const intPart = Math.floor(abs / 100);
  const fracPart = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${intPart}.${fracPart}`;
}

export function normalizeEmail(raw: string | null | undefined): string {
  return (raw ?? "").trim().toLowerCase();
}

export function normalizeDni(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

export function normalizeNameTokens(raw: string | null | undefined): string {
  const nfd = (raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const cleaned = nfd.replace(/[,.;:]+/g, " ");
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export function splitApellidoNombre(
  apellido: string | null | undefined,
  nombre: string | null | undefined,
  nombreCompleto: string | null | undefined
): { apellido: string; nombre: string } {
  const ap = (apellido ?? "").trim();
  const nom = (nombre ?? "").trim();
  if (ap && nom) {
    return { apellido: ap, nombre: nom };
  }
  const full = (nombreCompleto ?? "").trim();
  if (!full) {
    return { apellido: ap || "Sin apellido", nombre: nom || "Sin nombre" };
  }
  if (full.includes(",")) {
    const [left, right] = full.split(",", 2);
    return {
      apellido: (left ?? "").trim() || "Sin apellido",
      nombre: (right ?? "").trim() || "Sin nombre"
    };
  }
  const parts = full.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { apellido: parts[0]!, nombre: parts[0]! };
  }
  return {
    apellido: parts[0]!,
    nombre: parts.slice(1).join(" ")
  };
}

export function normalizeSexoSaacToSami(
  raw: string | null | undefined
): "MASCULINO" | "FEMENINO" | null {
  const val = (raw ?? "").trim().toUpperCase();
  if (val === "M" || val === "MASCULINO") return "MASCULINO";
  if (val === "F" || val === "FEMENINO") return "FEMENINO";
  return null;
}

export function arePhonesCanonicallyEqual(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const sa = sanitizePhone(a);
  const sb = sanitizePhone(b);
  if (!sa || !sb) return false;
  const wa = formatWhatsAppUrl(sa);
  const wb = formatWhatsAppUrl(sb);
  if (wa && wb && wa === wb) return true;
  return sa === sb;
}

/**
 * Sanea y separa estrictamente teléfono personal vs teléfono de emergencia.
 * NUNCA copia `tutor_telefono` a `telefonoPersonal`. Si el campo personal
 * heredado es canónicamente igual al de emergencia, devuelve `telefonoPersonal: null`.
 */
export function resolvePersonalAndEmergencyPhones(input: {
  telefonoPersonal: string | null | undefined;
  tutorTelefono: string | null | undefined;
  medicalTutorTelefono?: string | null | undefined;
}): {
  telefonoPersonal: string | null;
  telefonoEmergencia: string | null;
} {
  const emerg = sanitizePhone(
    input.tutorTelefono || input.medicalTutorTelefono || null
  );
  const rawPersonal = sanitizePhone(input.telefonoPersonal || null);

  if (rawPersonal && emerg && arePhonesCanonicallyEqual(rawPersonal, emerg)) {
    return { telefonoPersonal: null, telefonoEmergencia: emerg };
  }
  return { telefonoPersonal: rawPersonal, telefonoEmergencia: emerg };
}

export const DEFAULT_LEGACY_ADMIN_EMAILS: ReadonlyArray<string> = [
  "admin@saac.com",
  "administrador@saac",
  "administrador@saac.com",
  "admin@saac.local",
  "administrador@saac.local"
];

export function parseLegacyAdminEmails(envValue?: string | null): string[] {
  const extras = (envValue ?? "")
    .split(",")
    .map((e) => normalizeEmail(e))
    .filter(Boolean);
  return Array.from(new Set([...DEFAULT_LEGACY_ADMIN_EMAILS, ...extras]));
}

export function isLegacySaacAdmin(
  user: {
    email?: string | null;
    username?: string | null;
  },
  legacyAdminEmails?: ReadonlyArray<string>
): boolean {
  const email = normalizeEmail(user.email);
  const username = normalizeEmail(user.username);
  const allowed = new Set(
    (legacyAdminEmails && legacyAdminEmails.length > 0
      ? legacyAdminEmails
      : DEFAULT_LEGACY_ADMIN_EMAILS
    ).map((e) => normalizeEmail(e))
  );
  if (email && allowed.has(email)) {
    return true;
  }
  return username === "administrador" && email.includes("saac");
}

export function resolveSaacUserAction(
  saacUser: SaacUserInput,
  samiUsersByEmail: Map<string, SamiUserIndexEntry>,
  legacyAdminEmail: string,
  legacyAdminEmails?: ReadonlyArray<string>
): SaacUserResolution {
  const normalizedTargetAdmin = normalizeEmail(legacyAdminEmail);
  if (isLegacySaacAdmin(saacUser, legacyAdminEmails)) {
    return { action: "REMAP_LEGACY_ADMIN", targetEmail: normalizedTargetAdmin };
  }

  const email = normalizeEmail(saacUser.email);
  const existing = samiUsersByEmail.get(email);
  if (existing) {
    return { action: "REUSE_EXISTING", samiUserId: existing.id };
  }

  return {
    action: "CREATE_SOLO_CAMPAMENTO",
    payload: {
      email,
      passwordHash: saacUser.hashed_password || "SSO_SIN_PASSWORD_LOCAL",
      avatarUrl: saacUser.avatar_url?.trim() || null,
      googleSub: saacUser.google_sub?.trim() || null,
      activo: Boolean(saacUser.activo),
      rol: "SERVIDOR",
      estadoVinculacion: "SOLO_CAMPAMENTO",
      esAncianoOPastor: false,
      esSuperAdmin: false
    }
  };
}

export interface SamiPersonLookupIndex {
  byId: Map<string, SamiPersonIndexEntry>;
  byDni: Map<string, SamiPersonIndexEntry>;
  byNameDob: Map<string, SamiPersonIndexEntry[]>;
  byNameOnly: Map<string, SamiPersonIndexEntry[]>;
}

export function buildSamiPersonLookupIndex(
  samiPersons: ReadonlyArray<SamiPersonIndexEntry>
): SamiPersonLookupIndex {
  const byId = new Map<string, SamiPersonIndexEntry>();
  const byDni = new Map<string, SamiPersonIndexEntry>();
  const byNameDob = new Map<string, SamiPersonIndexEntry[]>();
  const byNameOnly = new Map<string, SamiPersonIndexEntry[]>();

  for (const p of samiPersons) {
    byId.set(p.id, p);
    const dni = normalizeDni(p.dni);
    if (dni && !byDni.has(dni)) {
      byDni.set(dni, p);
    }
    const nameKey = normalizeNameTokens(`${p.apellido} ${p.nombre}`);
    if (nameKey) {
      const list = byNameOnly.get(nameKey) ?? [];
      list.push(p);
      byNameOnly.set(nameKey, list);

      if (p.fechaNacimiento) {
        const ndKey = `${nameKey}|${p.fechaNacimiento.slice(0, 10)}`;
        const ndList = byNameDob.get(ndKey) ?? [];
        ndList.push(p);
        byNameDob.set(ndKey, ndList);
      }
    }
  }

  return { byId, byDni, byNameDob, byNameOnly };
}

export function matchPersonCascade(
  saacPerson: SaacPersonInput,
  index: SamiPersonLookupIndex,
  overrides?: Map<number, PersonOverrideEntry>
): PersonMatchResult {
  const override = overrides?.get(saacPerson.id);
  if (override) {
    if (override.action === "CREATE") {
      return {
        method: "OVERRIDE_CREATE",
        samiPerson: null,
        reason: "Forzado a crear nueva persona por override manual."
      };
    }
    if (override.action === "LINK" && override.samiPersonaId) {
      const target = index.byId.get(override.samiPersonaId);
      if (target) {
        return {
          method: "OVERRIDE_LINK",
          samiPerson: target,
          reason: `Vinculado manualmente a ${target.id}.`
        };
      }
    }
  }

  // 1. sami_persona_id
  const linkedId = (saacPerson.sami_persona_id ?? "").trim();
  if (linkedId && index.byId.has(linkedId)) {
    const target = index.byId.get(linkedId)!;
    return {
      method: "BY_ID",
      samiPerson: target,
      reason: `Coincidencia exacta por sami_persona_id (${target.id}).`
    };
  }

  // 2. DNI normalizado
  const dni = normalizeDni(saacPerson.dni);
  if (dni && index.byDni.has(dni)) {
    const target = index.byDni.get(dni)!;
    return {
      method: "BY_DNI",
      samiPerson: target,
      reason: `Coincidencia exacta por DNI (${dni}).`
    };
  }

  const { apellido, nombre } = splitApellidoNombre(
    saacPerson.apellido,
    saacPerson.nombre,
    saacPerson.nombre_completo
  );
  const nameKey = normalizeNameTokens(`${apellido} ${nombre}`);

  // 3. apellido + nombre normalizados + fecha_nacimiento (match único)
  if (nameKey && saacPerson.fecha_nacimiento) {
    const ndKey = `${nameKey}|${saacPerson.fecha_nacimiento.slice(0, 10)}`;
    const candidates = index.byNameDob.get(ndKey) ?? [];
    if (candidates.length === 1) {
      return {
        method: "BY_NAME_DOB",
        samiPerson: candidates[0]!,
        reason: "Coincidencia única por nombre normalizado y fecha de nacimiento."
      };
    }
  }

  // 4. apellido + nombre normalizados únicos (sin DOB coincidente) -> revisión humana
  if (nameKey) {
    const candidates = index.byNameOnly.get(nameKey) ?? [];
    if (candidates.length === 1) {
      return {
        method: "MATCH_BY_NAME_ONLY",
        samiPerson: candidates[0]!,
        reason:
          "Coincidencia única solo por nombre (sin coincidencia de DNI ni fecha de nacimiento). Requiere revisión."
      };
    }
  }

  // 5. Crear nueva persona
  return {
    method: "CREATED_NEW",
    samiPerson: null,
    reason: "Sin coincidencias en SAMI; se creará como VISITANTE_NUEVO."
  };
}

/**
 * Construye un patch estrictamente no destructivo: solo completa campos NULL/vacíos
 * en SAMI y registra discrepancias sin sobrescribir jamás datos existentes.
 */
export function buildNonDestructivePersonaPatch(
  existing: SamiPersonIndexEntry,
  saacPerson: SaacPersonInput
): NonDestructivePatchResult {
  const patch: NonDestructivePatchResult["patch"] = {};
  const conflicts: NonDestructiveConflict[] = [];

  const { telefonoPersonal, telefonoEmergencia } =
    resolvePersonalAndEmergencyPhones({
      telefonoPersonal: saacPerson.telefono_personal,
      tutorTelefono: saacPerson.tutor_telefono,
      medicalTutorTelefono: saacPerson.medical_tutor_telefono
    });

  const dniSaac = normalizeDni(saacPerson.dni);
  if (dniSaac) {
    if (!normalizeDni(existing.dni)) {
      patch.dni = dniSaac;
    } else if (normalizeDni(existing.dni) !== dniSaac) {
      conflicts.push({
        campo: "dni",
        valorSami: existing.dni!,
        valorSaac: dniSaac
      });
    }
  }

  const dobSaac = saacPerson.fecha_nacimiento?.slice(0, 10) || null;
  if (dobSaac) {
    if (!existing.fechaNacimiento) {
      patch.fechaNacimiento = dobSaac;
    } else if (existing.fechaNacimiento.slice(0, 10) !== dobSaac) {
      conflicts.push({
        campo: "fechaNacimiento",
        valorSami: existing.fechaNacimiento.slice(0, 10),
        valorSaac: dobSaac
      });
    }
  }

  const sexoSaac = normalizeSexoSaacToSami(saacPerson.sexo);
  if (sexoSaac) {
    if (!existing.sexo) {
      patch.sexo = sexoSaac;
    } else if (existing.sexo !== sexoSaac) {
      conflicts.push({
        campo: "sexo",
        valorSami: existing.sexo,
        valorSaac: sexoSaac
      });
    }
  }

  const domSaac = saacPerson.direccion?.trim() || null;
  if (domSaac) {
    if (!existing.domicilio?.trim()) {
      patch.domicilio = domSaac;
    } else if (
      existing.domicilio.trim().toLowerCase() !== domSaac.toLowerCase()
    ) {
      conflicts.push({
        campo: "domicilio",
        valorSami: existing.domicilio.trim(),
        valorSaac: domSaac
      });
    }
  }

  const tutorSaac =
    (saacPerson.tutor_nombre || saacPerson.medical_tutor_nombre || "").trim() ||
    null;
  if (tutorSaac) {
    if (!existing.tutorNombre?.trim()) {
      patch.tutorNombre = tutorSaac;
    } else if (
      existing.tutorNombre.trim().toLowerCase() !== tutorSaac.toLowerCase()
    ) {
      conflicts.push({
        campo: "tutorNombre",
        valorSami: existing.tutorNombre.trim(),
        valorSaac: tutorSaac
      });
    }
  }

  if (telefonoEmergencia) {
    if (!existing.telefonoEmergencia?.trim()) {
      patch.telefonoEmergencia = telefonoEmergencia;
    } else if (
      !arePhonesCanonicallyEqual(existing.telefonoEmergencia, telefonoEmergencia)
    ) {
      conflicts.push({
        campo: "telefonoEmergencia",
        valorSami: existing.telefonoEmergencia,
        valorSaac: telefonoEmergencia
      });
    }
  }

  if (telefonoPersonal) {
    if (!existing.telefonoNormalizado?.trim()) {
      patch.telefonoNormalizado = telefonoPersonal;
    } else if (
      !arePhonesCanonicallyEqual(existing.telefonoNormalizado, telefonoPersonal)
    ) {
      conflicts.push({
        campo: "telefonoNormalizado",
        valorSami: existing.telefonoNormalizado,
        valorSaac: telefonoPersonal
      });
    }
  }

  return { patch, conflicts };
}

export function mapEstadoCampamento(
  status: string | null | undefined,
  activo: boolean
): "ACTIVO" | "ARCHIVADO" {
  const s = (status ?? "").trim().toUpperCase();
  if (!activo || s === "ARCHIVED" || s === "ARCHIVADO") {
    return "ARCHIVADO";
  }
  return "ACTIVO";
}

export function mapRolParticipante(
  rolEvento: string | null | undefined
): "ACAMPANTE" | "PROFE" | "COCINA" | "ORGANIZADOR" | "INVITADO" {
  const norm = (rolEvento ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();

  if (norm === "COCINA") return "COCINA";
  if (norm === "PROFE" || norm === "ENCARGADOPIEZA" || norm === "RECREACION") {
    return "PROFE";
  }
  if (norm === "ORGANIZADOR" || norm === "TESORERO") return "ORGANIZADOR";
  if (norm === "PREDICADOR" || norm === "INVITADO") return "INVITADO";
  return "ACAMPANTE";
}

export type RolEquipoCampamentoEtl =
  | "ADMIN_CAMPAMENTO"
  | "TESORERO"
  | "PROFE"
  | "COCINA"
  | "LOGISTICA"
  | "SOLO_LECTURA";

const ROL_EQUIPO_PRIORITY: Record<RolEquipoCampamentoEtl, number> = {
  ADMIN_CAMPAMENTO: 6,
  TESORERO: 5,
  LOGISTICA: 4,
  PROFE: 3,
  COCINA: 2,
  SOLO_LECTURA: 1
};

export function mapRolEquipo(
  rolAcceso: string | null | undefined
): RolEquipoCampamentoEtl {
  const norm = (rolAcceso ?? "").trim().toUpperCase();
  if (norm.includes("ADMIN")) return "ADMIN_CAMPAMENTO";
  if (norm.includes("TESOR")) return "TESORERO";
  if (norm.includes("COCINA")) return "COCINA";
  if (
    norm.includes("LOGIST") ||
    norm.includes("ENCARGADO") ||
    norm.includes("MEDICO")
  ) {
    return "LOGISTICA";
  }
  if (norm.includes("PROFE")) return "PROFE";
  return "SOLO_LECTURA";
}

export function mergeEquipoCampamentoRole(
  current: RolEquipoCampamentoEtl,
  incoming: RolEquipoCampamentoEtl
): RolEquipoCampamentoEtl {
  return ROL_EQUIPO_PRIORITY[incoming] > ROL_EQUIPO_PRIORITY[current]
    ? incoming
    : current;
}

export function deduplicateEquipoRoles(
  entries: ReadonlyArray<{
    campamentoId: string;
    usuarioId: string;
    rolCampamento: RolEquipoCampamentoEtl;
  }>
): Array<{
  campamentoId: string;
  usuarioId: string;
  rolCampamento: RolEquipoCampamentoEtl;
}> {
  const byKey = new Map<
    string,
    {
      campamentoId: string;
      usuarioId: string;
      rolCampamento: RolEquipoCampamentoEtl;
    }
  >();
  for (const entry of entries) {
    const key = `${entry.campamentoId}:${entry.usuarioId}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...entry });
    } else {
      existing.rolCampamento = mergeEquipoCampamentoRole(
        existing.rolCampamento,
        entry.rolCampamento
      );
    }
  }
  return Array.from(byKey.values());
}

export function mapTipoGrupo(
  tipoGrupo: string | null | undefined
): "EQUIPO" | "HABITACION" | "DEVOCIONAL" | "SERVICIO" | "OTRO" {
  const norm = (tipoGrupo ?? "").trim().toUpperCase();
  if (norm === "EQUIPO_COMPETICION" || norm === "EQUIPO") return "EQUIPO";
  if (norm === "HABITACION") return "HABITACION";
  if (norm === "DEVOCIONAL") return "DEVOCIONAL";
  if (norm === "CUADRANTE_SERVICIO" || norm === "SERVICIO") return "SERVICIO";
  return "OTRO";
}

export function buildLegacyGrupoKey(
  eventoId: number,
  tipoGrupo: string,
  nombreGrupo: string
): string {
  const normTipo = mapTipoGrupo(tipoGrupo);
  const normNombre = (nombreGrupo ?? "").trim().toLowerCase();
  return `${eventoId}:${normTipo}:${normNombre}`.slice(0, 240);
}

export function buildMovimientoLegacyKey(
  tabla: LegacyMovimientoTabla,
  legacyId: number
): string {
  return `${tabla}:${legacyId}`;
}

export function resolveCostoPersonalizadoText(params: {
  rolSami: "ACAMPANTE" | "PROFE" | "COCINA" | "ORGANIZADOR" | "INVITADO";
  tarifaSaacText: string;
  costoBaseText: string;
  costoProfeText: string;
}): string | null {
  const tarifa = decimalTextToMonto(params.tarifaSaacText);
  const defaultTarifa =
    params.rolSami === "PROFE"
      ? decimalTextToMonto(params.costoProfeText)
      : decimalTextToMonto(params.costoBaseText);

  if (tarifa.esIgualA(defaultTarifa)) {
    return null;
  }
  return montoToDecimalString(tarifa);
}
