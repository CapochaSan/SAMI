import { Inject, Injectable } from "@nestjs/common";
import {
  EstadoPersonaDb,
  EstadoTareaSeguimientoDb,
  Prisma,
  RolFamiliarDb,
  SexoDb,
  TipoSeguimientoDb
} from "@prisma/client";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import {
  DetalleImportacionVisitanteSaac,
  ExportarPersonasSaacQuery,
  ExportarPersonasSaacResponse,
  ImportarVisitantesSaacBody,
  ImportarVisitantesSaacResponse,
  PersonaExportadaSaacItem
} from "./integracion-saac.dto";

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
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;
  if (hasPlus) return `+${digits}`;
  if (digits.length === 10) return `+549${digits}`;
  return digits;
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
        estado: true,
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

    let omitidosSinDni = 0;
    const items: PersonaExportadaSaacItem[] = [];
    const ahora = new Date();

    for (const p of registros) {
      if (filtros.edadMin !== undefined || filtros.edadMax !== undefined) {
        if (!p.fechaNacimiento) continue;
        const edad = calcularEdad(p.fechaNacimiento, ahora);
        if (filtros.edadMin !== undefined && edad < filtros.edadMin) continue;
        if (filtros.edadMax !== undefined && edad > filtros.edadMax) continue;
      }

      const dniNormalizado = normalizarDni(p.dni);
      if (!dniNormalizado) {
        omitidosSinDni += 1;
        continue;
      }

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

      items.push({
        samiPersonaId: p.id,
        dni: dniNormalizado,
        nombreCompleto: `${p.apellido} ${p.nombre}`.trim(),
        fechaNacimiento: p.fechaNacimiento
          ? p.fechaNacimiento.toISOString().slice(0, 10)
          : null,
        sexo: normalizarSexoSaac(p.sexo),
        telefono: p.telefonoNormalizado ?? null,
        email: p.email ?? null,
        tutorNombre,
        tutorTelefono,
        estadoEclesiastico: mapearEstadoEclesiastico(p.estado)
      });
    }

    return {
      iglesiaId,
      generadoEn: ahora.toISOString(),
      total: items.length,
      omitidosSinDni,
      items
    };
  }

  public async importarVisitantes(
    payload: ImportarVisitantesSaacBody
  ): Promise<ImportarVisitantesSaacResponse> {
    let creadosComoVisitante = 0;
    let yaExistianPorDni = 0;
    let omitidos = 0;
    const detalle: DetalleImportacionVisitanteSaac[] = [];

    for (const item of payload.personas) {
      const dni = normalizarDni(item.dni);
      if (!dni) {
        omitidos += 1;
        detalle.push({
          dni: item.dni ?? "",
          accion: "OMITIDO",
          samiPersonaId: null
        });
        continue;
      }

      const existente = await this.prisma.personaRecord.findFirst({
        where: { dni },
        select: { id: true, estado: true }
      });

      if (existente) {
        yaExistianPorDni += 1;
        detalle.push({
          dni,
          accion: "EXISTENTE",
          samiPersonaId: existente.id
        });
        continue;
      }

      const { nombre, apellido } = separarNombreCompleto(item.nombreCompleto);
      const telefonoNormalizado = normalizarTelefono(item.telefono);
      const fechaNacimiento = parsearFechaNacimiento(item.fechaNacimiento);
      const sexoNorm = normalizarSexoSaac(item.sexo);
      const sexoDb =
        sexoNorm === "M"
          ? SexoDb.MASCULINO
          : sexoNorm === "F"
            ? SexoDb.FEMENINO
            : null;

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

      creadosComoVisitante += 1;
      detalle.push({
        dni,
        accion: "CREADO",
        samiPersonaId: creada.id
      });
    }

    return {
      creadosComoVisitante,
      yaExistianPorDni,
      omitidos,
      detalle
    };
  }
}
