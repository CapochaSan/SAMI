import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { randomBytes } from "crypto";
import {
  EstadoEventoAgendaDb,
  EstadoPersonaDb,
  EstadoTareaSeguimientoDb,
  Prisma,
  RolFamiliarDb,
  SexoDb,
  TipoEventoAgendaDb,
  TipoSeguimientoDb,
  VisibilidadAgendaDb
} from "@prisma/client";
import { formatWhatsAppUrl, sanitizePhone } from "@sami/contracts";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import {
  DeleteAgendaSaacResponse,
  DetalleImportacionVisitanteSaac,
  DetalleParticipacionSaac,
  ExportarPersonasSaacQuery,
  ExportarPersonasSaacResponse,
  FiltroOpcionSaac,
  GenerarSsoTicketResponse,
  ImportarVisitantesSaacBody,
  ImportarVisitantesSaacResponse,
  PersonaExportadaSaacItem,
  RegistrarParticipacionesSaacBody,
  RegistrarParticipacionesSaacResponse,
  SaacVerificarUsuarioResponse,
  SyncAgendaSaacBody,
  SyncAgendaSaacResponse,
  ValidarSsoTicketResponse
} from "./integracion-saac.dto";

export function normalizarNombreTokens(raw: string): string {
  const sinTildes = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[,.;:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!sinTildes) return "";
  return sinTildes.split(" ").filter(Boolean).sort().join(" ");
}

export function normalizarDni(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const soloDigitos = raw.replace(/\D/g, "");
  return soloDigitos.length > 0 ? soloDigitos : null;
}

export function normalizarSexoSaac(
  sexo: SexoDb | string | null | undefined
): "M" | "F" | null {
  if (!sexo) return null;
  const upper = sexo.trim().toUpperCase();
  if (upper === "MASCULINO" || upper === "M") return "M";
  if (upper === "FEMENINO" || upper === "F") return "F";
  return null;
}

export function normalizarTelefono(
  raw: string | null | undefined
): string | null {
  const cleaned = sanitizePhone(raw);
  if (!cleaned) return null;
  if (cleaned.startsWith("+")) return cleaned;
  if (cleaned.length === 10) return `+549${cleaned}`;
  return cleaned;
}

export function separarNombreCompleto(nombreCompleto: string): {
  nombre: string;
  apellido: string;
} {
  const limpio = nombreCompleto.trim().replace(/\s+/g, " ");
  if (limpio.includes(",")) {
    const [apellidoRaw, ...nombreParts] = limpio.split(",");
    const apellido = (apellidoRaw ?? "").trim();
    const nombre = nombreParts.join(" ").trim();
    return {
      nombre: (nombre || apellido || "Sin Nombre").slice(0, 100),
      apellido: (apellido || "Sin Apellido").slice(0, 100)
    };
  }
  const partes = limpio.split(" ");
  if (partes.length === 1) {
    return {
      nombre: partes[0]!.slice(0, 100),
      apellido: "Sin Apellido"
    };
  }
  return {
    nombre: partes[0]!.slice(0, 100),
    apellido: partes.slice(1).join(" ").slice(0, 100)
  };
}

function calcularEdad(fechaNacimiento: Date, hoy = new Date()): number {
  let edad = hoy.getUTCFullYear() - fechaNacimiento.getUTCFullYear();
  const mesDiff = hoy.getUTCMonth() - fechaNacimiento.getUTCMonth();
  if (
    mesDiff < 0 ||
    (mesDiff === 0 && hoy.getUTCDate() < fechaNacimiento.getUTCDate())
  ) {
    edad -= 1;
  }
  return edad;
}

function mapearEstadoEclesiastico(estado: EstadoPersonaDb): string {
  if (estado === EstadoPersonaDb.EN_DISCIPULADO) return "DISCIPULADO";
  if (estado === EstadoPersonaDb.VISITANTE_NUEVO) return "VISITANTE";
  return estado;
}

function parsearFechaNacimiento(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

@Injectable()
export class IntegracionSaacService {
  private readonly ssoTickets = new Map<
    string,
    {
      email: string;
      nombre: string;
      samiPersonaId: string | null;
      rol: string;
      avatarUrl: string | null;
      expiresAt: number;
    }
  >();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  public async exportarPersonas(
    filtros: ExportarPersonasSaacQuery,
    iglesiaIdContexto?: string | null
  ): Promise<ExportarPersonasSaacResponse> {
    let iglesiaId = filtros.iglesiaId ?? iglesiaIdContexto ?? null;
    if (!iglesiaId) {
      const iglesiaActiva = await this.prisma.iglesiaRecord.findFirst({
        where: { activo: true },
        orderBy: { creadoEn: "asc" },
        select: { id: true }
      });
      iglesiaId = iglesiaActiva?.id ?? null;
    }

    const where: Prisma.PersonaRecordWhereInput = {
      eliminado: false
    };

    if (filtros.ministerioId) {
      where.asignacionesMinisterio = {
        some: {
          ministerioId: filtros.ministerioId,
          activa: true
        }
      };
    }

    if (filtros.q) {
      where.OR = [
        { nombre: { contains: filtros.q, mode: "insensitive" } },
        { apellido: { contains: filtros.q, mode: "insensitive" } },
        { dni: { contains: filtros.q, mode: "insensitive" } }
      ];
    }

    // Selección estricta: nunca incluye campos confidenciales ni disciplina (RN-06).
    const registros = await this.prisma.personaRecord.findMany({
      where,
      select: {
        id: true,
        dni: true,
        nombre: true,
        apellido: true,
        fechaNacimiento: true,
        sexo: true,
        telefonoNormalizado: true,
        email: true,
        domicilio: true,
        tutorNombre: true,
        telefonoEmergencia: true,
        estado: true,
        asignacionesMinisterio: {
          where: { activa: true },
          select: {
            ministerio: {
              select: {
                id: true,
                nombre: true,
                activo: true
              }
            }
          }
        },
        integrantesFamilia: {
          select: {
            rolFamiliar: true,
            grupoFamiliar: {
              select: {
                integrantes: {
                  select: {
                    rolFamiliar: true,
                    persona: {
                      select: {
                        id: true,
                        nombre: true,
                        apellido: true,
                        telefonoNormalizado: true,
                        eliminado: true
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      orderBy: [{ apellido: "asc" }, { nombre: "asc" }]
    });

    const mapaCelulaPorPersona = new Map<string, FiltroOpcionSaac>();
    if (typeof this.prisma.$queryRaw === "function") {
      try {
        const celRows = await this.prisma.$queryRaw<
          Array<{
            persona_id: string;
            celula_id: string;
            celula_nombre: string;
          }>
        >`
          SELECT ic.persona_id, c.id AS celula_id, c.nombre AS celula_nombre
          FROM integrantes_celula ic
          INNER JOIN celulas c ON c.id = ic.celula_id
          WHERE ic.activo = true AND c.activa = true
          ORDER BY c.nombre ASC
        `;
        for (const cr of celRows) {
          if (!mapaCelulaPorPersona.has(cr.persona_id)) {
            mapaCelulaPorPersona.set(cr.persona_id, {
              id: cr.celula_id,
              nombre: cr.celula_nombre
            });
          }
        }
      } catch {
        // Tolerar entornos sin tabla de células
      }
    }

    const omitidosSinDni = 0;
    const items: PersonaExportadaSaacItem[] = [];
    const ahora = new Date();
    const ministeriosMap = new Map<string, FiltroOpcionSaac>();
    const celulasMap = new Map<string, FiltroOpcionSaac>();
    const estadosSet = new Set<string>();

    for (const p of registros) {
      const edad = p.fechaNacimiento
        ? calcularEdad(p.fechaNacimiento, ahora)
        : null;
      if (filtros.edadMin !== undefined || filtros.edadMax !== undefined) {
        if (edad === null) continue;
        if (filtros.edadMin !== undefined && edad < filtros.edadMin) continue;
        if (filtros.edadMax !== undefined && edad > filtros.edadMax) continue;
      }

      const dniNormalizado = normalizarDni(p.dni);

      let tutorNombre: string | null = null;
      let tutorTelefono: string | null = null;
      for (const fam of p.integrantesFamilia) {
        if (
          fam.rolFamiliar === RolFamiliarDb.HIJO ||
          fam.rolFamiliar === RolFamiliarDb.INTEGRANTE
        ) {
          const tutor = fam.grupoFamiliar.integrantes.find(
            (i) =>
              i.persona.id !== p.id &&
              !i.persona.eliminado &&
              (i.rolFamiliar === RolFamiliarDb.PADRE ||
                i.rolFamiliar === RolFamiliarDb.MADRE)
          );
          if (tutor) {
            tutorNombre = `${tutor.persona.apellido} ${tutor.persona.nombre}`.trim();
            tutorTelefono = tutor.persona.telefonoNormalizado ?? null;
            break;
          }
        }
      }

      const ministerios: FiltroOpcionSaac[] = (p.asignacionesMinisterio ?? [])
        .map((a) => a.ministerio)
        .filter((m) => m && m.activo)
        .map((m) => ({ id: m.id, nombre: m.nombre }));

      for (const m of ministerios) {
        if (!ministeriosMap.has(m.id)) ministeriosMap.set(m.id, m);
      }

      const celula = mapaCelulaPorPersona.get(p.id) ?? null;
      if (celula && !celulasMap.has(celula.id)) {
        celulasMap.set(celula.id, celula);
      }

      const estadoEclesiastico = mapearEstadoEclesiastico(p.estado);
      estadosSet.add(estadoEclesiastico);

      const tutorNombreFinal =
        p.tutorNombre?.trim() || tutorNombre || null;
      const telefonoEmergenciaFinal =
        sanitizePhone(p.telefonoEmergencia) || sanitizePhone(tutorTelefono) || null;

      items.push({
        samiPersonaId: p.id,
        dni: dniNormalizado,
        tieneDni: dniNormalizado !== null,
        nombre: p.nombre,
        apellido: p.apellido,
        nombreCompleto: `${p.apellido} ${p.nombre}`.trim(),
        fechaNacimiento: p.fechaNacimiento
          ? p.fechaNacimiento.toISOString().slice(0, 10)
          : null,
        edad,
        sexo: normalizarSexoSaac(p.sexo),
        telefono: sanitizePhone(p.telefonoNormalizado),
        email: p.email ?? null,
        domicilio: p.domicilio ?? null,
        tutorNombre: tutorNombreFinal,
        telefonoEmergencia: telefonoEmergenciaFinal,
        tutorTelefono: telefonoEmergenciaFinal,
        estadoEclesiastico,
        ministerios,
        celula
      });
    }

    const sortByName = (a: FiltroOpcionSaac, b: FiltroOpcionSaac) =>
      a.nombre.localeCompare(b.nombre, "es");

    return {
      iglesiaId,
      generadoEn: ahora.toISOString(),
      total: items.length,
      omitidosSinDni,
      filtrosDisponibles: {
        ministerios: Array.from(ministeriosMap.values()).sort(sortByName),
        celulas: Array.from(celulasMap.values()).sort(sortByName),
        estados: Array.from(estadosSet).sort((a, b) => a.localeCompare(b, "es"))
      },
      items
    };
  }

  public async importarVisitantes(
    payload: ImportarVisitantesSaacBody
  ): Promise<ImportarVisitantesSaacResponse> {
    let creadosComoVisitante = 0;
    let yaExistianPorDni = 0;
    let vinculados = 0;
    const omitidos = 0;
    const detalle: DetalleImportacionVisitanteSaac[] = [];

    // Preload active personas once in memory to avoid N+1 queries during batch sync
    const personasExistentes =
      typeof this.prisma.personaRecord.findMany === "function"
        ? await this.prisma.personaRecord.findMany({
            where: { eliminado: false },
            select: {
              id: true,
              dni: true,
              nombre: true,
              apellido: true,
              fechaNacimiento: true,
              sexo: true,
              telefonoNormalizado: true,
              domicilio: true,
              tutorNombre: true,
              telefonoEmergencia: true,
              estado: true
            }
          })
        : [];
    type PersonaEnMemoria = {
      id: string;
      dni: string | null;
      nombre?: string;
      apellido?: string;
      fechaNacimiento: Date | null;
      sexo: SexoDb | null;
      telefonoNormalizado: string | null;
      domicilio: string | null;
      tutorNombre: string | null;
      telefonoEmergencia: string | null;
      estado: EstadoPersonaDb;
    };
    const fieldsSet: Set<string> | null = payload.fieldsToSync
      ? new Set<string>(payload.fieldsToSync)
      : null;
    const allowOverwrite = payload.allowOverwrite === true;
    const includeField = (field: string): boolean =>
      fieldsSet === null || fieldsSet.has(field);
    const mapaPorId = new Map<string, PersonaEnMemoria>();
    const mapaPorDni = new Map<string, PersonaEnMemoria>();
    const mapaPorNombre = new Map<string, PersonaEnMemoria>();
    for (const cand of personasExistentes) {
      mapaPorId.set(cand.id, cand);
      const dniCand = normalizarDni(cand.dni);
      if (dniCand && !mapaPorDni.has(dniCand)) {
        mapaPorDni.set(dniCand, cand);
      }
      const key = normalizarNombreTokens(`${cand.apellido} ${cand.nombre}`);
      if (key && !mapaPorNombre.has(key)) {
        mapaPorNombre.set(key, cand);
      }
    }

    for (const item of payload.personas) {
      const dni = normalizarDni(item.dni);
      const telefonoNormalizado = normalizarTelefono(item.telefono);
      const fechaNacimiento = parsearFechaNacimiento(item.fechaNacimiento);
      const sexoNorm = normalizarSexoSaac(item.sexo);
      const sexoDb =
        sexoNorm === "M"
          ? SexoDb.MASCULINO
          : sexoNorm === "F"
            ? SexoDb.FEMENINO
            : null;

      let existente: PersonaEnMemoria | null = null;

      if (item.accion !== "CREAR") {
        // 1. Buscar por samiPersonaId si viene informado
        if (item.samiPersonaId) {
          existente = mapaPorId.get(item.samiPersonaId) ?? null;
        }

        // 2. Buscar por DNI normalizado si viene informado
        if (!existente && dni) {
          existente = mapaPorDni.get(dni) ?? null;
        }

        // 3. Buscar por nombre completo normalizado (tolerando orden y tildes)
        if (!existente) {
          const nombreKey = normalizarNombreTokens(item.nombreCompleto);
          existente = nombreKey ? (mapaPorNombre.get(nombreKey) ?? null) : null;
        }
      }

      if (existente) {
        const datosCompletar: Prisma.PersonaRecordUpdateInput = {};
        const snapshotAntes: Record<string, unknown> = {};
        const snapshotDespues: Record<string, unknown> = {};
        const diff: Array<{ campo: string; antes: string; despues: string }> = [];

        const domicilioNorm = item.domicilio?.trim() || null;
        const tutorNombreNorm = item.tutorNombre?.trim() || null;
        const telEmergNorm =
          sanitizePhone(item.telefonoEmergencia) ||
          sanitizePhone(item.tutorTelefono) ||
          null;
        const splitIncoming = separarNombreCompleto(item.nombreCompleto);
        const incomingNombre = (item.nombre?.trim() || splitIncoming.nombre).slice(0, 100);
        const incomingApellido = (item.apellido?.trim() || splitIncoming.apellido).slice(0, 100);

        const registrarCambio = (
          campoDb: string,
          label: string,
          antes: unknown,
          despues: unknown
        ) => {
          const antesStr =
            antes instanceof Date
              ? antes.toISOString().slice(0, 10)
              : antes === null || antes === undefined || antes === ""
                ? "—"
                : String(antes);
          const despuesStr =
            despues instanceof Date
              ? despues.toISOString().slice(0, 10)
              : despues === null || despues === undefined || despues === ""
                ? "—"
                : String(despues);
          snapshotAntes[campoDb] =
            antes instanceof Date ? antes.toISOString().slice(0, 10) : (antes ?? null);
          snapshotDespues[campoDb] =
            despues instanceof Date ? despues.toISOString().slice(0, 10) : (despues ?? null);
          diff.push({ campo: label, antes: antesStr, despues: despuesStr });
        };

        const shouldUpdate = (
          current: unknown,
          incoming: unknown,
          isPhone = false
        ): boolean => {
          if (incoming === null || incoming === undefined || incoming === "") {
            return false;
          }
          const isEmpty =
            current === null || current === undefined || current === "";
          if (isEmpty) return true;
          if (!allowOverwrite) return false;
          if (isPhone) {
            const curWa = formatWhatsAppUrl(current);
            const incWa = formatWhatsAppUrl(incoming);
            if (curWa && incWa && curWa === incWa) {
              return false;
            }
          }
          const curStr =
            current instanceof Date
              ? current.toISOString().slice(0, 10)
              : String(current).trim();
          const incStr =
            incoming instanceof Date
              ? incoming.toISOString().slice(0, 10)
              : String(incoming).trim();
          return curStr !== incStr;
        };

        if (includeField("dni") && shouldUpdate(existente.dni, dni) && dni) {
          registrarCambio("dni", "DNI", existente.dni, dni);
          datosCompletar.dni = dni;
          existente.dni = dni;
          mapaPorDni.set(dni, existente);
        }
        if (includeField("nombreApellido")) {
          if (shouldUpdate(existente.nombre, incomingNombre)) {
            registrarCambio("nombre", "Nombre", existente.nombre ?? null, incomingNombre);
            datosCompletar.nombre = incomingNombre;
            existente.nombre = incomingNombre;
          }
          if (shouldUpdate(existente.apellido, incomingApellido)) {
            registrarCambio("apellido", "Apellido", existente.apellido ?? null, incomingApellido);
            datosCompletar.apellido = incomingApellido;
            existente.apellido = incomingApellido;
          }
        }
        if (
          includeField("fechaNacimiento") &&
          shouldUpdate(existente.fechaNacimiento, fechaNacimiento) &&
          fechaNacimiento
        ) {
          registrarCambio(
            "fechaNacimiento",
            "Fecha de nacimiento",
            existente.fechaNacimiento,
            fechaNacimiento
          );
          datosCompletar.fechaNacimiento = fechaNacimiento;
          existente.fechaNacimiento = fechaNacimiento;
        }
        if (includeField("sexo") && shouldUpdate(existente.sexo, sexoDb) && sexoDb) {
          registrarCambio("sexo", "Sexo", existente.sexo, sexoDb);
          datosCompletar.sexo = sexoDb;
          existente.sexo = sexoDb;
        }
        if (
          includeField("telefono") &&
          shouldUpdate(existente.telefonoNormalizado, telefonoNormalizado, true) &&
          telefonoNormalizado
        ) {
          registrarCambio(
            "telefonoNormalizado",
            "Teléfono",
            existente.telefonoNormalizado,
            telefonoNormalizado
          );
          datosCompletar.telefonoNormalizado = telefonoNormalizado;
          existente.telefonoNormalizado = telefonoNormalizado;
        }
        if (
          includeField("domicilio") &&
          shouldUpdate(existente.domicilio, domicilioNorm) &&
          domicilioNorm
        ) {
          registrarCambio("domicilio", "Domicilio", existente.domicilio, domicilioNorm);
          datosCompletar.domicilio = domicilioNorm;
          existente.domicilio = domicilioNorm;
        }
        if (
          includeField("tutorNombre") &&
          shouldUpdate(existente.tutorNombre, tutorNombreNorm) &&
          tutorNombreNorm
        ) {
          registrarCambio(
            "tutorNombre",
            "Padre / Madre / Tutor",
            existente.tutorNombre,
            tutorNombreNorm
          );
          datosCompletar.tutorNombre = tutorNombreNorm;
          existente.tutorNombre = tutorNombreNorm;
        }
        if (
          includeField("telefonoEmergencia") &&
          shouldUpdate(existente.telefonoEmergencia, telEmergNorm, true) &&
          telEmergNorm
        ) {
          registrarCambio(
            "telefonoEmergencia",
            "Teléfono de emergencia",
            existente.telefonoEmergencia,
            telEmergNorm
          );
          datosCompletar.telefonoEmergencia = telEmergNorm;
          existente.telefonoEmergencia = telEmergNorm;
        }

        if (
          Object.keys(datosCompletar).length > 0 &&
          typeof this.prisma.personaRecord.update === "function"
        ) {
          await this.prisma.personaRecord.update({
            where: { id: existente.id },
            data: datosCompletar
          });
          // Registrar auditoría compatible con Rollback Super-Admin (sin RN-06)
          const auditoriaRepo = (
            this.prisma as unknown as {
              auditoriaSistemaRecord?: {
                create?: (args: unknown) => Promise<unknown>;
              };
            }
          ).auditoriaSistemaRecord;
          if (auditoriaRepo && typeof auditoriaRepo.create === "function") {
            try {
              await auditoriaRepo.create({
                data: {
                  usuarioId: null,
                  accion: "PERSONA_ACTUALIZADA",
                  entidad: "Persona",
                  entidadId: existente.id,
                  resumen: `Sincronización SAAC (${payload.eventName ?? payload.eventId}) actualizó ${diff.map((d) => d.campo).join(", ")}`,
                  reversible: true,
                  metadata: {
                    modulo: "PERSONAS",
                    tipoEvento: "PERSONA_ACTUALIZADA",
                    reversible: true,
                    origen: "INTEGRACION_SAAC",
                    eventId: payload.eventId,
                    eventName: payload.eventName ?? null,
                    allowOverwrite,
                    snapshotAntes,
                    snapshotDespues,
                    diff
                  }
                }
              });
            } catch {
              // No abortar sincronización si la auditoría opcional falla en entornos parciales
            }
          }
          vinculados += 1;
          detalle.push({
            dni: dni ?? "",
            accion: "VINCULADO",
            samiPersonaId: existente.id
          });
        } else {
          yaExistianPorDni += 1;
          detalle.push({
            dni: dni ?? "",
            accion: "EXISTENTE",
            samiPersonaId: existente.id
          });
        }
        continue;
      }

      const splitFallback = separarNombreCompleto(item.nombreCompleto);
      const nombre = (item.nombre?.trim() || splitFallback.nombre).slice(0, 100);
      const apellido = (item.apellido?.trim() || splitFallback.apellido).slice(
        0,
        100
      );
      const domicilioNuevo = item.domicilio?.trim() || null;
      const tutorNombreNuevo = item.tutorNombre?.trim() || null;
      const telefonoEmergenciaNuevo =
        sanitizePhone(item.telefonoEmergencia) ||
        sanitizePhone(item.tutorTelefono) ||
        null;
      const ahora = new Date();
      const origenTexto = payload.eventName
        ? `${payload.eventName} (${payload.eventId})`
        : payload.eventId;

      const creada = await this.prisma.personaRecord.create({
        data: {
          dni,
          nombre,
          apellido,
          telefonoNormalizado,
          domicilio: domicilioNuevo,
          tutorNombre: tutorNombreNuevo,
          telefonoEmergencia: telefonoEmergenciaNuevo,
          fechaNacimiento,
          sexo: sexoDb,
          fechaVisita: ahora,
          estado: EstadoPersonaDb.VISITANTE_NUEVO,
          seguimientosOperativos: {
            create: {
              tipo: TipoSeguimientoDb.SEGUIMIENTO_INICIAL,
              estadoTarea: EstadoTareaSeguimientoDb.PENDIENTE,
              fecha: ahora,
              autorId: "INTEGRACION_SAAC",
              nota: `Visitante importado desde campamento SAAC: ${origenTexto}`,
              estadoNuevo: EstadoPersonaDb.VISITANTE_NUEVO
            }
          }
        },
        select: { id: true }
      });

      const nuevaEnMemoria: PersonaEnMemoria = {
        id: creada.id,
        dni,
        fechaNacimiento,
        sexo: sexoDb,
        telefonoNormalizado,
        domicilio: domicilioNuevo,
        tutorNombre: tutorNombreNuevo,
        telefonoEmergencia: telefonoEmergenciaNuevo,
        estado: EstadoPersonaDb.VISITANTE_NUEVO
      };
      mapaPorId.set(creada.id, nuevaEnMemoria);
      if (dni) mapaPorDni.set(dni, nuevaEnMemoria);

      creadosComoVisitante += 1;
      detalle.push({
        dni: dni ?? "",
        accion: "CREADO",
        samiPersonaId: creada.id
      });
    }

    return {
      creadosComoVisitante,
      yaExistianPorDni,
      vinculados,
      omitidos,
      detalle
    };
  }

  public async registrarParticipaciones(
    payload: RegistrarParticipacionesSaacBody
  ): Promise<RegistrarParticipacionesSaacResponse> {
    const detalle: DetalleParticipacionSaac[] = [];
    let registrados = 0;
    let yaRegistrados = 0;
    let noEncontrados = 0;
    let datosCompletados = 0;

    if (payload.participantes.length === 0) {
      return {
        registrados,
        yaRegistrados,
        noEncontrados,
        datosCompletados,
        detalle
      };
    }

    const ids = Array.from(
      new Set(payload.participantes.map((p) => p.samiPersonaId))
    );

    const personasDb =
      typeof this.prisma.personaRecord.findMany === "function"
        ? await this.prisma.personaRecord.findMany({
            where: { id: { in: ids }, eliminado: false },
            select: {
              id: true,
              telefonoNormalizado: true,
              fechaNacimiento: true,
              domicilio: true,
              tutorNombre: true,
              telefonoEmergencia: true
            }
          })
        : [];

    const personasMap = new Map(personasDb.map((p) => [p.id, p]));
    const marker = `[SAAC_EVENTO:${payload.eventoNombre}]`;

    const seguimientosExistentes =
      this.prisma.seguimientoOperativo &&
      typeof this.prisma.seguimientoOperativo.findMany === "function"
        ? await this.prisma.seguimientoOperativo.findMany({
            where: {
              personaId: { in: ids },
              autorId: "INTEGRACION_SAAC",
              nota: { contains: marker }
            },
            select: { personaId: true }
          })
        : [];

    const yaRegistradosSet = new Set(
      seguimientosExistentes.map((s) => s.personaId)
    );
    const procesadosEnLote = new Set<string>();

    const rangoFechas =
      payload.fechaInicio && payload.fechaFin
        ? ` (${payload.fechaInicio} al ${payload.fechaFin})`
        : payload.fechaInicio
          ? ` (${payload.fechaInicio})`
          : "";
    const ahora = new Date();

    for (const item of payload.participantes) {
      if (procesadosEnLote.has(item.samiPersonaId)) {
        continue;
      }
      procesadosEnLote.add(item.samiPersonaId);

      const persona = personasMap.get(item.samiPersonaId);
      if (!persona) {
        noEncontrados += 1;
        detalle.push({
          samiPersonaId: item.samiPersonaId,
          accion: "NO_ENCONTRADO"
        });
        continue;
      }

      const datosActualizar: Prisma.PersonaRecordUpdateInput = {};
      const telefonoNorm = normalizarTelefono(item.telefono);
      const fechaNac = parsearFechaNacimiento(item.fechaNacimiento);

      if (!persona.telefonoNormalizado && telefonoNorm) {
        datosActualizar.telefonoNormalizado = telefonoNorm;
        persona.telefonoNormalizado = telefonoNorm;
      }
      if (!persona.fechaNacimiento && fechaNac) {
        datosActualizar.fechaNacimiento = fechaNac;
        persona.fechaNacimiento = fechaNac;
      }
      const domPart = item.domicilio?.trim() || null;
      if (!persona.domicilio && domPart) {
        datosActualizar.domicilio = domPart;
        persona.domicilio = domPart;
      }
      const tutPart = item.tutorNombre?.trim() || null;
      if (!persona.tutorNombre && tutPart) {
        datosActualizar.tutorNombre = tutPart;
        persona.tutorNombre = tutPart;
      }
      const telEmPart = item.telefonoEmergencia?.trim() || null;
      if (!persona.telefonoEmergencia && telEmPart) {
        datosActualizar.telefonoEmergencia = telEmPart;
        persona.telefonoEmergencia = telEmPart;
      }

      if (
        Object.keys(datosActualizar).length > 0 &&
        typeof this.prisma.personaRecord.update === "function"
      ) {
        await this.prisma.personaRecord.update({
          where: { id: persona.id },
          data: datosActualizar
        });
        datosCompletados += 1;
      }

      if (yaRegistradosSet.has(persona.id)) {
        yaRegistrados += 1;
        detalle.push({
          samiPersonaId: persona.id,
          accion: "YA_REGISTRADO"
        });
        continue;
      }

      const rolTexto = item.rolEnEvento ? ` · Rol: ${item.rolEnEvento}` : "";
      if (
        this.prisma.seguimientoOperativo &&
        typeof this.prisma.seguimientoOperativo.create === "function"
      ) {
        await this.prisma.seguimientoOperativo.create({
          data: {
            personaId: persona.id,
            tipo: TipoSeguimientoDb.ACTUALIZACION_DATOS,
            estadoTarea: EstadoTareaSeguimientoDb.COMPLETADA,
            fecha: ahora,
            fechaCompletado: ahora,
            autorId: "INTEGRACION_SAAC",
            nota: `Participación registrada en evento SAAC: ${payload.eventoNombre}${rangoFechas}${rolTexto} ${marker}`
          }
        });
      }

      yaRegistradosSet.add(persona.id);
      registrados += 1;
      detalle.push({
        samiPersonaId: persona.id,
        accion: "REGISTRADO"
      });
    }

    return {
      registrados,
      yaRegistrados,
      noEncontrados,
      datosCompletados,
      detalle
    };
  }

  public async generarSsoTicket(
    user: AuthenticatedUser
  ): Promise<GenerarSsoTicketResponse> {
    const ahora = Date.now();
    for (const [key, entry] of this.ssoTickets.entries()) {
      if (entry.expiresAt <= ahora) {
        this.ssoTickets.delete(key);
      }
    }

    let nombre = user.email.split("@")[0] ?? "Usuario SAMI";
    let avatarUrl: string | null = null;
    if (
      user.email &&
      typeof this.prisma?.usuarioRecord?.findUnique === "function"
    ) {
      try {
        const usrRow = await this.prisma.usuarioRecord.findUnique({
          where: { email: user.email },
          select: { avatarUrl: true }
        });
        avatarUrl = usrRow?.avatarUrl ?? null;
      } catch {
        // Ignore
      }
    }
    if (
      user.personaId &&
      typeof this.prisma?.personaRecord?.findUnique === "function"
    ) {
      try {
        const persona = await this.prisma.personaRecord.findUnique({
          where: { id: user.personaId },
          select: { nombre: true, apellido: true }
        });
        if (persona) {
          const full = `${persona.nombre} ${persona.apellido}`.trim();
          if (full) nombre = full;
        }
      } catch {
        // Fallback to email prefix
      }
    }

    const ticket = randomBytes(32).toString("hex");
    const ttlSeconds = 60;
    this.ssoTickets.set(ticket, {
      email: user.email,
      nombre,
      samiPersonaId: user.personaId ?? null,
      rol: user.rol,
      avatarUrl,
      expiresAt: ahora + ttlSeconds * 1000
    });

    return { ticket, expiresInSeconds: ttlSeconds };
  }

  public validarSsoTicket(ticketRaw: string): ValidarSsoTicketResponse {
    const ticket = (ticketRaw || "").trim();
    if (!ticket) {
      throw new UnauthorizedException("Ticket SSO requerido.");
    }
    const entry = this.ssoTickets.get(ticket);
    this.ssoTickets.delete(ticket);

    if (!entry || entry.expiresAt <= Date.now()) {
      throw new UnauthorizedException("Ticket SSO inválido o expirado.");
    }

    return {
      valid: true,
      email: entry.email,
      nombre: entry.nombre,
      samiPersonaId: entry.samiPersonaId,
      rol: entry.rol,
      avatarUrl: entry.avatarUrl
    };
  }

  /**
   * Verifica si existe una cuenta de usuario en SAMI por correo electrónico.
   * Selección estricta: NUNCA expone passwordHash, tokens ni datos confidenciales RN-06.
   */
  public async verificarUsuarioPorEmail(
    emailRaw: string
  ): Promise<SaacVerificarUsuarioResponse> {
    const email = (emailRaw || "").trim().toLowerCase();
    if (!email) {
      return { exists: false };
    }

    const usuario = await this.prisma.usuarioRecord.findFirst({
      where: {
        email: { equals: email, mode: "insensitive" }
      },
      select: {
        id: true,
        email: true,
        activo: true,
        avatarUrl: true,
        persona: {
          select: {
            nombre: true,
            apellido: true
          }
        }
      }
    });

    if (!usuario) {
      return { exists: false };
    }

    const nombrePersona = usuario.persona
      ? `${usuario.persona.nombre} ${usuario.persona.apellido}`.trim()
      : "";
    const nombre = nombrePersona || usuario.email.split("@")[0] || "Usuario SAMI";

    return {
      exists: true,
      usuario: {
        id: usuario.id,
        email: usuario.email,
        nombre,
        avatarUrl: usuario.avatarUrl ?? null,
        activo: usuario.activo
      }
    };
  }

  /**
   * Upsert idempotente de un campamento de SAAC como ACTIVIDAD_ESPECIAL en la Agenda de SAMI.
   */
  public async sincronizarAgendaEvento(
    payload: SyncAgendaSaacBody
  ): Promise<SyncAgendaSaacResponse> {
    const iglesia =
      (await this.prisma.iglesiaRecord.findUnique({
        where: { id: "iglesia-rio-de-vida-rio-ii" },
        select: { id: true }
      })) ??
      (await this.prisma.iglesiaRecord.findFirst({
        where: { activo: true },
        orderBy: { creadoEn: "asc" },
        select: { id: true }
      }));

    if (!iglesia) {
      throw new UnauthorizedException("No existe una iglesia activa en SAMI.");
    }

    let ministerioIdFinal: string | null = null;
    if (!payload.esGeneralIglesia && payload.ministerioId) {
      const min = await this.prisma.ministerioRecord.findFirst({
        where: {
          id: payload.ministerioId,
          activo: true
        },
        select: { id: true }
      });
      if (min) {
        ministerioIdFinal = min.id;
      }
    }

    const fechaInicioDate = new Date(
      `${payload.fechaInicio}T${payload.horaInicio}:00-03:00`
    );
    let fechaFinDate = new Date(
      `${payload.fechaFin}T${payload.horaFin}:00-03:00`
    );
    if (fechaFinDate < fechaInicioDate) {
      fechaFinDate = new Date(fechaInicioDate.getTime() + 60 * 60 * 1000);
    }

    const lugarTexto = (payload.ubicacion ?? "").trim().slice(0, 140);
    const descripcionTexto = (payload.descripcion ?? "").trim();

    const record = await this.prisma.reunionAgendaRecord.upsert({
      where: { saacEventId: payload.saacEventId },
      create: {
        iglesiaId: iglesia.id,
        ministerioId: ministerioIdFinal,
        saacEventId: payload.saacEventId,
        tipo: TipoEventoAgendaDb.ACTIVIDAD_ESPECIAL,
        estado: EstadoEventoAgendaDb.PROGRAMADA,
        titulo: payload.titulo,
        descripcion:
          descripcionTexto ||
          "Campamento sincronizado desde SAAC.",
        fechaInicio: fechaInicioDate,
        fechaFin: fechaFinDate,
        lugar: lugarTexto,
        lugarLibre: lugarTexto,
        visibilidad: VisibilidadAgendaDb.PUBLICO_CONGREGACION,
        creadoPorId: "INTEGRACION_SAAC"
      },
      update: {
        ministerioId: ministerioIdFinal,
        tipo: TipoEventoAgendaDb.ACTIVIDAD_ESPECIAL,
        estado: EstadoEventoAgendaDb.PROGRAMADA,
        titulo: payload.titulo,
        descripcion:
          descripcionTexto ||
          "Campamento sincronizado desde SAAC.",
        fechaInicio: fechaInicioDate,
        fechaFin: fechaFinDate,
        lugar: lugarTexto,
        lugarLibre: lugarTexto,
        visibilidad: VisibilidadAgendaDb.PUBLICO_CONGREGACION
      },
      select: {
        id: true,
        ministerioId: true,
        actualizadoEn: true
      }
    });

    return {
      samiAgendaEventId: record.id,
      syncedAt: record.actualizadoEn.toISOString(),
      ministerioId: record.ministerioId
    };
  }

  /**
   * Elimina de forma idempotente la Actividad Especial vinculada a un campamento de SAAC.
   */
  public async eliminarAgendaEvento(
    saacEventIdRaw: string
  ): Promise<DeleteAgendaSaacResponse> {
    const saacEventId = (saacEventIdRaw || "").trim();
    if (!saacEventId) {
      return { eliminado: false, saacEventId: "" };
    }
    const res = await this.prisma.reunionAgendaRecord.deleteMany({
      where: { saacEventId }
    });
    return {
      eliminado: res.count > 0,
      saacEventId
    };
  }
}
