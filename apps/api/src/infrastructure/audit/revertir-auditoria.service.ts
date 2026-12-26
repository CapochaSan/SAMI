import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  CambioAuditoriaItemDto,
  RevertirAuditoriaResponseDto
} from "@sami/contracts";
import { PrismaService } from "../prisma/prisma.service";
import {
  AuditoriaAlertasService,
  esContenidoRn06
} from "./auditoria-alertas.service";
import { sanitizarSnapshotAuditoria } from "./auditoria-sistema.service";

type PrismaTx = Prisma.TransactionClient;

interface ContextoReversion {
  tx: PrismaTx;
  entidadId: string;
  snapshotAntes: Record<string, unknown>;
  actorUsuarioId: string;
  actorIglesiaId?: string | null;
}

interface ResultadoStrategy {
  snapshotActual: Record<string, unknown>;
  cambiosRestaurados: CambioAuditoriaItemDto[];
}

export interface RevertirAuditoriaStrategy {
  readonly acciones: readonly string[];
  ejecutar(ctx: ContextoReversion): Promise<ResultadoStrategy>;
}

function fmtVal(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function parsearFechaOpcional(v: unknown): Date | null | undefined {
  if (v === undefined) return undefined;
  if (v === null || v === "") return null;
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function calcularCambios(
  actual: Record<string, unknown>,
  restaurado: Record<string, unknown>,
  etiquetas: Record<string, string>
): CambioAuditoriaItemDto[] {
  const cambios: CambioAuditoriaItemDto[] = [];
  for (const [k, label] of Object.entries(etiquetas)) {
    if (!(k in restaurado)) continue;
    const before = fmtVal(actual[k]);
    const after = fmtVal(restaurado[k]);
    if (before !== after) {
      cambios.push({ campo: label, antes: before, despues: after });
    }
  }
  return cambios;
}

function esAdminRol(rol: string, esSuperAdmin: boolean): boolean {
  return rol === "ADMIN_PASTOR" || esSuperAdmin === true;
}

const ETIQUETAS_PERSONA: Record<string, string> = {
  nombre: "Nombre",
  apellido: "Apellido",
  dni: "DNI",
  telefonoNormalizado: "Teléfono",
  email: "Correo",
  fechaNacimiento: "Fecha de nacimiento",
  fechaVisita: "Primera visita",
  fechaBautismo: "Fecha de bautismo",
  sexo: "Sexo",
  estadoCivil: "Estado civil",
  barrioZona: "Barrio / Zona",
  domicilio: "Domicilio",
  tutorNombre: "Padre / Madre / Tutor",
  telefonoEmergencia: "Teléfono de emergencia",
  iglesiaOrigen: "Iglesia de origen"
};

const personaActualizadaStrategy: RevertirAuditoriaStrategy = {
  acciones: ["PERSONA_ACTUALIZADA"],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.personaRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("La persona asociada ya no existe.");
    }

    const data: Prisma.PersonaRecordUpdateInput = {};
    if (typeof snapshotAntes.nombre === "string") data.nombre = snapshotAntes.nombre;
    if (typeof snapshotAntes.apellido === "string") data.apellido = snapshotAntes.apellido;
    if ("dni" in snapshotAntes) {
      const nextDni =
        typeof snapshotAntes.dni === "string" && snapshotAntes.dni.trim()
          ? snapshotAntes.dni.trim()
          : null;
      if (nextDni && nextDni !== actual.dni) {
        const dup = await tx.personaRecord.findFirst({
          where: { dni: nextDni, id: { not: entidadId } },
          select: { id: true }
        });
        if (dup) {
          throw new BadRequestException(
            "No se puede restaurar el DNI porque ya pertenece a otra persona."
          );
        }
      }
      data.dni = nextDni;
    }
    if ("telefonoNormalizado" in snapshotAntes) {
      data.telefonoNormalizado =
        typeof snapshotAntes.telefonoNormalizado === "string"
          ? snapshotAntes.telefonoNormalizado
          : null;
    }
    if ("email" in snapshotAntes) {
      const nextEmail =
        typeof snapshotAntes.email === "string" && snapshotAntes.email.trim()
          ? snapshotAntes.email.trim()
          : null;
      if (nextEmail && nextEmail !== actual.email) {
        const dup = await tx.personaRecord.findFirst({
          where: { email: nextEmail, id: { not: entidadId } },
          select: { id: true }
        });
        if (dup) {
          throw new BadRequestException(
            "No se puede restaurar el correo porque ya pertenece a otra persona."
          );
        }
      }
      data.email = nextEmail;
    }
    const fn = parsearFechaOpcional(snapshotAntes.fechaNacimiento);
    if (fn !== undefined) data.fechaNacimiento = fn;
    const fv = parsearFechaOpcional(snapshotAntes.fechaVisita);
    if (fv !== undefined) data.fechaVisita = fv;
    const fb = parsearFechaOpcional(snapshotAntes.fechaBautismo);
    if (fb !== undefined) data.fechaBautismo = fb;
    if ("sexo" in snapshotAntes) {
      data.sexo = (snapshotAntes.sexo as Prisma.PersonaRecordUpdateInput["sexo"]) ?? null;
    }
    if ("estadoCivil" in snapshotAntes) {
      data.estadoCivil =
        (snapshotAntes.estadoCivil as Prisma.PersonaRecordUpdateInput["estadoCivil"]) ?? null;
    }
    if ("barrioZona" in snapshotAntes) {
      data.barrioZona =
        typeof snapshotAntes.barrioZona === "string" ? snapshotAntes.barrioZona : null;
    }
    if ("domicilio" in snapshotAntes) {
      data.domicilio =
        typeof snapshotAntes.domicilio === "string" ? snapshotAntes.domicilio : null;
    }
    if ("tutorNombre" in snapshotAntes) {
      data.tutorNombre =
        typeof snapshotAntes.tutorNombre === "string" ? snapshotAntes.tutorNombre : null;
    }
    if ("telefonoEmergencia" in snapshotAntes) {
      data.telefonoEmergencia =
        typeof snapshotAntes.telefonoEmergencia === "string"
          ? snapshotAntes.telefonoEmergencia
          : null;
    }
    if ("iglesiaOrigen" in snapshotAntes) {
      data.iglesiaOrigen =
        typeof snapshotAntes.iglesiaOrigen === "string"
          ? snapshotAntes.iglesiaOrigen
          : null;
    }

    const updated = await tx.personaRecord.update({
      where: { id: entidadId },
      data
    });

    const snapshotActual = sanitizarSnapshotAuditoria({
      nombre: actual.nombre,
      apellido: actual.apellido,
      dni: actual.dni,
      telefonoNormalizado: actual.telefonoNormalizado,
      email: actual.email,
      fechaNacimiento: actual.fechaNacimiento,
      fechaVisita: actual.fechaVisita,
      fechaBautismo: actual.fechaBautismo,
      sexo: actual.sexo,
      estadoCivil: actual.estadoCivil,
      barrioZona: actual.barrioZona,
      domicilio: actual.domicilio,
      tutorNombre: actual.tutorNombre,
      telefonoEmergencia: actual.telefonoEmergencia,
      iglesiaOrigen: actual.iglesiaOrigen
    })!;

    const snapshotRestaurado: Record<string, unknown> = {
      nombre: updated.nombre,
      apellido: updated.apellido,
      dni: updated.dni,
      telefonoNormalizado: updated.telefonoNormalizado,
      email: updated.email,
      fechaNacimiento: updated.fechaNacimiento,
      fechaVisita: updated.fechaVisita,
      fechaBautismo: updated.fechaBautismo,
      sexo: updated.sexo,
      estadoCivil: updated.estadoCivil,
      barrioZona: updated.barrioZona,
      domicilio: updated.domicilio,
      tutorNombre: updated.tutorNombre,
      telefonoEmergencia: updated.telefonoEmergencia,
      iglesiaOrigen: updated.iglesiaOrigen
    };

    return {
      snapshotActual,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        snapshotRestaurado,
        ETIQUETAS_PERSONA
      )
    };
  }
};

const personaEstadoStrategy: RevertirAuditoriaStrategy = {
  acciones: [
    "PERSONA_ESTADO_CAMBIADO",
    "PERSONA_INACTIVADA",
    "PERSONA_REACTIVADA"
  ],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.personaRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("La persona asociada ya no existe.");
    }
    if (typeof snapshotAntes.estado !== "string") {
      throw new BadRequestException(
        "El evento no contiene un estado previo válido para restaurar."
      );
    }

    const data: Prisma.PersonaRecordUpdateInput = {
      estado: snapshotAntes.estado as Prisma.PersonaRecordUpdateInput["estado"]
    };
    if ("estadoPrevio" in snapshotAntes) {
      data.estadoPrevio =
        (snapshotAntes.estadoPrevio as Prisma.PersonaRecordUpdateInput["estadoPrevio"]) ??
        null;
    }
    const fb = parsearFechaOpcional(snapshotAntes.fechaBautismo);
    if (fb !== undefined) data.fechaBautismo = fb;
    if ("tipoIncorporacion" in snapshotAntes) {
      data.tipoIncorporacion =
        (snapshotAntes.tipoIncorporacion as Prisma.PersonaRecordUpdateInput["tipoIncorporacion"]) ??
        null;
    }
    if ("iglesiaOrigen" in snapshotAntes) {
      data.iglesiaOrigen =
        typeof snapshotAntes.iglesiaOrigen === "string"
          ? snapshotAntes.iglesiaOrigen
          : null;
    }

    const updated = await tx.personaRecord.update({
      where: { id: entidadId },
      data
    });

    const snapshotActual = {
      estado: actual.estado,
      estadoPrevio: actual.estadoPrevio,
      fechaBautismo: actual.fechaBautismo,
      tipoIncorporacion: actual.tipoIncorporacion,
      iglesiaOrigen: actual.iglesiaOrigen
    };

    return {
      snapshotActual: sanitizarSnapshotAuditoria(snapshotActual)!,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        {
          estado: updated.estado,
          estadoPrevio: updated.estadoPrevio,
          fechaBautismo: updated.fechaBautismo,
          tipoIncorporacion: updated.tipoIncorporacion,
          iglesiaOrigen: updated.iglesiaOrigen
        },
        {
          estado: "Estado",
          estadoPrevio: "Estado previo",
          fechaBautismo: "Fecha de bautismo",
          tipoIncorporacion: "Tipo de incorporación",
          iglesiaOrigen: "Iglesia de origen"
        }
      )
    };
  }
};

const personaEliminadaLogicaStrategy: RevertirAuditoriaStrategy = {
  acciones: ["PERSONA_ELIMINADA_LOGICA"],
  async ejecutar({ tx, entidadId }) {
    const actual = await tx.personaRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("La persona asociada ya no existe.");
    }

    await tx.personaRecord.update({
      where: { id: entidadId },
      data: {
        eliminado: false,
        motivoEliminacion: null,
        eliminadoPorId: null,
        fechaEliminacion: null
      }
    });

    return {
      snapshotActual: {
        eliminado: actual.eliminado,
        motivoEliminacion: actual.motivoEliminacion
      },
      cambiosRestaurados: [
        {
          campo: "Estado de registro",
          antes: actual.eliminado ? "Eliminado (baja lógica)" : "Activo",
          despues: "Activo (restaurado)"
        }
      ]
    };
  }
};

const usuarioRolStrategy: RevertirAuditoriaStrategy = {
  acciones: ["USUARIO_ROL_ACTUALIZADO", "ROL_MODIFICADO"],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.usuarioRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("El usuario asociado ya no existe.");
    }
    if (typeof snapshotAntes.rol !== "string") {
      throw new BadRequestException(
        "El evento no contiene un rol previo válido para restaurar."
      );
    }

    const nextRol = snapshotAntes.rol;
    const nextEsAnciano =
      typeof snapshotAntes.esAncianoOPastor === "boolean"
        ? snapshotAntes.esAncianoOPastor
        : actual.esAncianoOPastor;

    // Invariante de seguridad: nunca dejar la iglesia sin al menos un ADMIN_PASTOR / SUPER_ADMIN activo
    if (
      actual.activo &&
      esAdminRol(actual.rol, actual.esSuperAdmin) &&
      !esAdminRol(nextRol, actual.esSuperAdmin)
    ) {
      const otrosAdmins = await tx.usuarioRecord.count({
        where: {
          id: { not: entidadId },
          activo: true,
          iglesiaId: actual.iglesiaId ?? undefined,
          OR: [{ rol: "ADMIN_PASTOR" }, { esSuperAdmin: true }]
        }
      });
      if (otrosAdmins === 0) {
        throw new BadRequestException(
          "No se puede revertir este cambio porque la iglesia quedaría sin ningún administrador activo."
        );
      }
    }

    const updated = await tx.usuarioRecord.update({
      where: { id: entidadId },
      data: {
        rol: nextRol as Prisma.UsuarioRecordUpdateInput["rol"],
        esAncianoOPastor: nextEsAnciano
      }
    });

    const snapshotActual = {
      rol: actual.rol,
      esAncianoOPastor: actual.esAncianoOPastor
    };

    return {
      snapshotActual,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        { rol: updated.rol, esAncianoOPastor: updated.esAncianoOPastor },
        { rol: "Rol", esAncianoOPastor: "Pastor / Anciano" }
      )
    };
  }
};

const usuarioEstadoStrategy: RevertirAuditoriaStrategy = {
  acciones: ["USUARIO_ESTADO_ACTUALIZADO", "USUARIO_ESTADO_CAMBIADO"],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.usuarioRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("El usuario asociado ya no existe.");
    }
    if (typeof snapshotAntes.activo !== "boolean") {
      throw new BadRequestException(
        "El evento no contiene un estado previo válido para restaurar."
      );
    }

    const nextActivo = snapshotAntes.activo;

    if (
      actual.activo &&
      !nextActivo &&
      esAdminRol(actual.rol, actual.esSuperAdmin)
    ) {
      const otrosAdmins = await tx.usuarioRecord.count({
        where: {
          id: { not: entidadId },
          activo: true,
          iglesiaId: actual.iglesiaId ?? undefined,
          OR: [{ rol: "ADMIN_PASTOR" }, { esSuperAdmin: true }]
        }
      });
      if (otrosAdmins === 0) {
        throw new BadRequestException(
          "No se puede revertir este cambio porque la iglesia quedaría sin ningún administrador activo."
        );
      }
    }

    await tx.usuarioRecord.update({
      where: { id: entidadId },
      data: { activo: nextActivo }
    });

    return {
      snapshotActual: { activo: actual.activo },
      cambiosRestaurados: calcularCambios(
        { activo: actual.activo },
        { activo: nextActivo },
        { activo: "Cuenta activa" }
      )
    };
  }
};

const ministerioActualizadoStrategy: RevertirAuditoriaStrategy = {
  acciones: ["MINISTERIO_ACTUALIZADO"],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.ministerioRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("El ministerio asociado ya no existe.");
    }

    const data: Prisma.MinisterioRecordUpdateInput = {};
    if (typeof snapshotAntes.nombre === "string" && snapshotAntes.nombre.trim()) {
      const nextNombre = snapshotAntes.nombre.trim();
      if (nextNombre.toLowerCase() !== actual.nombre.toLowerCase()) {
        const dup = await tx.ministerioRecord.findFirst({
          where: { nombre: nextNombre, id: { not: entidadId } },
          select: { id: true }
        });
        if (dup) {
          throw new BadRequestException(
            "No se puede restaurar el nombre porque ya existe otro ministerio con ese nombre."
          );
        }
      }
      data.nombre = nextNombre;
    }
    if (typeof snapshotAntes.descripcion === "string") {
      data.descripcion = snapshotAntes.descripcion;
    }
    if (typeof snapshotAntes.esSensible === "boolean") {
      data.esSensible = snapshotAntes.esSensible;
    }
    if (typeof snapshotAntes.soloSiervos === "boolean") {
      data.soloSiervos = snapshotAntes.soloSiervos;
    }
    if (typeof snapshotAntes.admiteSubgrupos === "boolean") {
      data.admiteSubgrupos = snapshotAntes.admiteSubgrupos;
    }
    if (typeof snapshotAntes.colorAcento === "string") {
      data.colorAcento = snapshotAntes.colorAcento;
    }
    if ("logoUrl" in snapshotAntes) {
      data.logoUrl =
        typeof snapshotAntes.logoUrl === "string" ? snapshotAntes.logoUrl : null;
    }
    if (typeof snapshotAntes.requiereSeguimiento === "boolean") {
      data.requiereSeguimiento = snapshotAntes.requiereSeguimiento;
    }
    if ("configuracionPestanas" in snapshotAntes) {
      data.configuracionPestanas = snapshotAntes.configuracionPestanas
        ? (snapshotAntes.configuracionPestanas as Prisma.InputJsonValue)
        : Prisma.JsonNull;
    }

    const updated = await tx.ministerioRecord.update({
      where: { id: entidadId },
      data
    });

    const snapshotActual = {
      nombre: actual.nombre,
      descripcion: actual.descripcion,
      esSensible: actual.esSensible,
      soloSiervos: actual.soloSiervos,
      admiteSubgrupos: actual.admiteSubgrupos,
      colorAcento: actual.colorAcento,
      logoUrl: actual.logoUrl,
      requiereSeguimiento: actual.requiereSeguimiento
    };

    return {
      snapshotActual,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        {
          nombre: updated.nombre,
          descripcion: updated.descripcion,
          esSensible: updated.esSensible,
          soloSiervos: updated.soloSiervos,
          admiteSubgrupos: updated.admiteSubgrupos,
          colorAcento: updated.colorAcento,
          logoUrl: updated.logoUrl,
          requiereSeguimiento: updated.requiereSeguimiento
        },
        {
          nombre: "Nombre",
          descripcion: "Descripción",
          esSensible: "Sensible (RN-03)",
          soloSiervos: "Solo siervos",
          admiteSubgrupos: "Admite subgrupos",
          colorAcento: "Color acento",
          requiereSeguimiento: "Requiere seguimiento"
        }
      )
    };
  }
};

const cronogramaStrategy: RevertirAuditoriaStrategy = {
  acciones: [
    "HORARIO_MINISTERIO_ACTUALIZADO",
    "REUNION_GENERAL_ACTUALIZADA",
    "HORARIO_MINISTERIO_ELIMINADO"
  ],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.cronogramaActividadRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("El horario fijo asociado ya no existe.");
    }

    const data: Prisma.CronogramaActividadRecordUpdateInput = {};
    if (typeof snapshotAntes.titulo === "string") data.titulo = snapshotAntes.titulo;
    if (typeof snapshotAntes.descripcion === "string") {
      data.descripcion = snapshotAntes.descripcion;
    }
    if (typeof snapshotAntes.frecuencia === "string") {
      data.frecuencia =
        snapshotAntes.frecuencia as Prisma.CronogramaActividadRecordUpdateInput["frecuencia"];
    }
    if (typeof snapshotAntes.diaSemana === "number") {
      data.diaSemana = snapshotAntes.diaSemana;
    }
    if ("semanaDelMes" in snapshotAntes) {
      data.semanaDelMes =
        typeof snapshotAntes.semanaDelMes === "number"
          ? snapshotAntes.semanaDelMes
          : null;
    }
    if (typeof snapshotAntes.semanasExcluidas === "string") {
      data.semanasExcluidas = snapshotAntes.semanasExcluidas;
    }
    if (typeof snapshotAntes.horaInicio === "string") {
      data.horaInicio = snapshotAntes.horaInicio;
    }
    if (typeof snapshotAntes.duracionMinutos === "number") {
      data.duracionMinutos = snapshotAntes.duracionMinutos;
    }
    if (typeof snapshotAntes.lugar === "string") data.lugar = snapshotAntes.lugar;
    if (typeof snapshotAntes.lugarLibre === "string") {
      data.lugarLibre = snapshotAntes.lugarLibre;
    }
    if (typeof snapshotAntes.visibilidad === "string") {
      data.visibilidad =
        snapshotAntes.visibilidad as Prisma.CronogramaActividadRecordUpdateInput["visibilidad"];
    }
    if (typeof snapshotAntes.activo === "boolean") {
      data.activo = snapshotAntes.activo;
    }
    if ("espacioComunId" in snapshotAntes) {
      const espId =
        typeof snapshotAntes.espacioComunId === "string" &&
        snapshotAntes.espacioComunId.trim()
          ? snapshotAntes.espacioComunId
          : null;
      data.espacioComun = espId
        ? { connect: { id: espId } }
        : { disconnect: true };
    }

    const updated = await tx.cronogramaActividadRecord.update({
      where: { id: entidadId },
      data
    });

    const snapshotActual = {
      titulo: actual.titulo,
      frecuencia: actual.frecuencia,
      diaSemana: actual.diaSemana,
      semanaDelMes: actual.semanaDelMes,
      horaInicio: actual.horaInicio,
      duracionMinutos: actual.duracionMinutos,
      lugar: actual.lugar,
      visibilidad: actual.visibilidad,
      activo: actual.activo
    };

    return {
      snapshotActual,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        {
          titulo: updated.titulo,
          frecuencia: updated.frecuencia,
          diaSemana: updated.diaSemana,
          semanaDelMes: updated.semanaDelMes,
          horaInicio: updated.horaInicio,
          duracionMinutos: updated.duracionMinutos,
          lugar: updated.lugar,
          visibilidad: updated.visibilidad,
          activo: updated.activo
        },
        {
          titulo: "Título",
          frecuencia: "Frecuencia",
          diaSemana: "Día",
          horaInicio: "Hora inicio",
          duracionMinutos: "Duración (min)",
          lugar: "Lugar",
          visibilidad: "Visibilidad",
          activo: "Activo"
        }
      )
    };
  }
};

const celulaActualizadaStrategy: RevertirAuditoriaStrategy = {
  acciones: ["CELULA_ACTUALIZADA"],
  async ejecutar({ tx, entidadId, snapshotAntes }) {
    const actual = await tx.celulaRecord.findUnique({
      where: { id: entidadId }
    });
    if (!actual) {
      throw new NotFoundException("La célula asociada ya no existe.");
    }

    const data: Prisma.CelulaRecordUpdateInput = {};
    if (typeof snapshotAntes.nombre === "string") data.nombre = snapshotAntes.nombre;
    if (typeof snapshotAntes.descripcion === "string") {
      data.descripcion = snapshotAntes.descripcion;
    }
    if ("diaSemana" in snapshotAntes) {
      data.diaSemana =
        typeof snapshotAntes.diaSemana === "number"
          ? snapshotAntes.diaSemana
          : null;
    }
    if ("horario" in snapshotAntes) {
      data.horario =
        typeof snapshotAntes.horario === "string" ? snapshotAntes.horario : null;
    }
    if (typeof snapshotAntes.frecuencia === "string") {
      data.frecuencia =
        snapshotAntes.frecuencia as Prisma.CelulaRecordUpdateInput["frecuencia"];
    }
    if (typeof snapshotAntes.lugar === "string") data.lugar = snapshotAntes.lugar;
    if (typeof snapshotAntes.colorAcento === "string") {
      data.colorAcento = snapshotAntes.colorAcento;
    }
    if ("ministerioId" in snapshotAntes) {
      const minId =
        typeof snapshotAntes.ministerioId === "string" &&
        snapshotAntes.ministerioId.trim()
          ? snapshotAntes.ministerioId
          : null;
      data.ministerioId = minId;
    }

    const updated = await tx.celulaRecord.update({
      where: { id: entidadId },
      data
    });

    const snapshotActual = {
      nombre: actual.nombre,
      descripcion: actual.descripcion,
      diaSemana: actual.diaSemana,
      horario: actual.horario,
      frecuencia: actual.frecuencia,
      lugar: actual.lugar,
      colorAcento: actual.colorAcento,
      ministerioId: actual.ministerioId
    };

    return {
      snapshotActual,
      cambiosRestaurados: calcularCambios(
        snapshotActual,
        {
          nombre: updated.nombre,
          descripcion: updated.descripcion,
          diaSemana: updated.diaSemana,
          horario: updated.horario,
          frecuencia: updated.frecuencia,
          lugar: updated.lugar,
          colorAcento: updated.colorAcento,
          ministerioId: updated.ministerioId
        },
        {
          nombre: "Nombre",
          descripcion: "Descripción",
          diaSemana: "Día",
          horario: "Horario",
          frecuencia: "Frecuencia",
          lugar: "Lugar",
          colorAcento: "Color"
        }
      )
    };
  }
};

const STRATEGIES: readonly RevertirAuditoriaStrategy[] = [
  personaActualizadaStrategy,
  personaEstadoStrategy,
  personaEliminadaLogicaStrategy,
  usuarioRolStrategy,
  usuarioEstadoStrategy,
  ministerioActualizadoStrategy,
  cronogramaStrategy,
  celulaActualizadaStrategy
];

export const ACCIONES_REVERSIBLES_WHITELIST: ReadonlySet<string> = new Set(
  STRATEGIES.flatMap((s) => s.acciones)
);

const MAPA_ETIQUETA_A_CAMPO: Record<string, string> = {
  nombre: "nombre",
  apellido: "apellido",
  dni: "dni",
  "teléfono": "telefonoNormalizado",
  telefono: "telefonoNormalizado",
  telefononormalizado: "telefonoNormalizado",
  correo: "email",
  "correo electrónico": "email",
  email: "email",
  "fecha de nacimiento": "fechaNacimiento",
  fechanacimiento: "fechaNacimiento",
  "primera visita": "fechaVisita",
  "fecha de visita": "fechaVisita",
  fechavisita: "fechaVisita",
  "fecha de bautismo": "fechaBautismo",
  fechabautismo: "fechaBautismo",
  sexo: "sexo",
  "estado civil": "estadoCivil",
  estadocivil: "estadoCivil",
  "barrio / zona": "barrioZona",
  barriozona: "barrioZona",
  barrio: "barrioZona",
  domicilio: "domicilio",
  "padre / madre / tutor": "tutorNombre",
  tutor: "tutorNombre",
  tutornombre: "tutorNombre",
  "teléfono de emergencia": "telefonoEmergencia",
  "telefono de emergencia": "telefonoEmergencia",
  telefonoemergencia: "telefonoEmergencia",
  "iglesia de origen": "iglesiaOrigen",
  iglesiaorigen: "iglesiaOrigen",
  estado: "estado",
  "situación": "estado",
  situacion: "estado",
  "estado previo": "estadoPrevio",
  "tipo de incorporación": "tipoIncorporacion",
  rol: "rol",
  activo: "activo",
  eliminado: "eliminado",
  "descripción": "descripcion",
  descripcion: "descripcion",
  frecuencia: "frecuencia",
  "día": "diaSemana",
  dia: "diaSemana",
  diasemana: "diaSemana",
  "hora inicio": "horaInicio",
  horainicio: "horaInicio",
  horario: "horario",
  lugar: "lugar",
  "color acento": "colorAcento",
  coloracento: "colorAcento",
  visibilidad: "visibilidad"
};

const CAMPOS_BOOLEANOS = new Set(["activo", "eliminado", "esSensible", "soloSiervos", "admiteSubgrupos", "esAncianoOPastor"]);
const CAMPOS_NUMERICOS = new Set(["diaSemana", "semanaDelMes", "duracionMinutos"]);

function parsearValorDesdeDiff(campo: string, raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "boolean" || typeof raw === "number") return raw;
  const texto = String(raw).trim();
  if (texto === "" || texto === "—" || texto === "-") return null;
  if (CAMPOS_BOOLEANOS.has(campo)) {
    const low = texto.toLowerCase();
    if (low === "sí" || low === "si" || low === "true" || low === "activo") return true;
    if (low === "no" || low === "false" || low === "inactivo") return false;
  }
  if (CAMPOS_NUMERICOS.has(campo)) {
    const n = Number(texto);
    if (Number.isFinite(n)) return n;
  }
  return texto;
}

export function reconstruirSnapshotAntes(
  accion: string,
  metadata: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!metadata || typeof metadata !== "object") return null;

  // 1. snapshotAntes explícito
  const directo = sanitizarSnapshotAuditoria(
    metadata.snapshotAntes as Record<string, unknown> | undefined
  );
  if (directo && Object.keys(directo).length > 0) {
    return directo;
  }

  // 2. metadata.antes (formato histórico alternativo)
  const antesAlt = sanitizarSnapshotAuditoria(
    metadata.antes as Record<string, unknown> | undefined
  );
  if (antesAlt && Object.keys(antesAlt).length > 0) {
    return antesAlt;
  }

  // 3. Reconstrucción desde metadata.cambios / metadata.diff ([{ campo, antes, despues }])
  const lista = Array.isArray(metadata.cambios)
    ? metadata.cambios
    : Array.isArray(metadata.diff)
      ? metadata.diff
      : [];
  if (lista.length === 0) return null;

  const reconstruido: Record<string, unknown> = {};
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const rawCampo = String(rec.campo ?? "").trim();
    if (!rawCampo || esContenidoRn06(rawCampo)) continue;

    const claveLower = rawCampo.toLowerCase();
    let fieldKey = MAPA_ETIQUETA_A_CAMPO[claveLower];
    if (!fieldKey) {
      if (accion === "USUARIO_ESTADO_ACTUALIZADO" && claveLower.includes("estado")) {
        fieldKey = "activo";
      } else if (accion === "PERSONA_ESTADO_CAMBIADO" && claveLower.includes("estado")) {
        fieldKey = "estado";
      } else if (rawCampo in ETIQUETAS_PERSONA) {
        fieldKey = rawCampo;
      }
    }
    if (!fieldKey || esContenidoRn06(fieldKey)) continue;
    reconstruido[fieldKey] = parsearValorDesdeDiff(fieldKey, rec.antes);
  }

  const limpio = sanitizarSnapshotAuditoria(reconstruido);
  return limpio && Object.keys(limpio).length > 0 ? limpio : null;
}

export function calcularCambiosInversosPreview(
  metadata: Record<string, unknown> | null | undefined
): CambioAuditoriaItemDto[] {
  if (!metadata || typeof metadata !== "object") return [];
  const lista = Array.isArray(metadata.cambios)
    ? metadata.cambios
    : Array.isArray(metadata.diff)
      ? metadata.diff
      : [];
  if (lista.length > 0) {
    return lista
      .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === "object")
      .map((c) => ({
        campo: String(c.campo ?? "Campo"),
        antes: fmtVal(c.despues),
        despues: fmtVal(c.antes)
      }));
  }
  const snapAntes =
    metadata.snapshotAntes && typeof metadata.snapshotAntes === "object"
      ? (metadata.snapshotAntes as Record<string, unknown>)
      : metadata.antes && typeof metadata.antes === "object"
        ? (metadata.antes as Record<string, unknown>)
        : null;
  const snapDespues =
    metadata.snapshotDespues && typeof metadata.snapshotDespues === "object"
      ? (metadata.snapshotDespues as Record<string, unknown>)
      : metadata.despues && typeof metadata.despues === "object"
        ? (metadata.despues as Record<string, unknown>)
        : null;
  if (!snapAntes) return [];
  return Object.keys(snapAntes)
    .filter((k) => !esContenidoRn06(k))
    .map((k) => ({
      campo: ETIQUETAS_PERSONA[k] ?? k,
      antes: snapDespues ? fmtVal(snapDespues[k]) : "—",
      despues: fmtVal(snapAntes[k])
    }))
    .filter((c) => c.antes !== c.despues || !snapDespues);
}

export function evaluarPuedeRevertirse(evento: {
  accion: string;
  entidad: string;
  entidadId: string | null;
  revertido: boolean;
  metadata: Record<string, unknown> | null | undefined;
}): boolean {
  if (evento.revertido) return false;
  if (!evento.entidadId) return false;
  if (esContenidoRn06(evento.entidad) || esContenidoRn06(evento.accion)) {
    return false;
  }
  if (!ACCIONES_REVERSIBLES_WHITELIST.has(evento.accion)) {
    return false;
  }
  const snap = reconstruirSnapshotAntes(evento.accion, evento.metadata);
  return Boolean(snap && Object.keys(snap).length > 0);
}

@Injectable()
export class RevertirAuditoriaService {
  private readonly registry = new Map<string, RevertirAuditoriaStrategy>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(AuditoriaAlertasService)
    private readonly auditoriaAlertasService?: AuditoriaAlertasService
  ) {
    for (const strategy of STRATEGIES) {
      for (const accion of strategy.acciones) {
        this.registry.set(accion, strategy);
      }
    }
  }

  public accionesSoportadas(): string[] {
    return Array.from(this.registry.keys());
  }

  public async revertir(params: {
    eventoId: string;
    actorUsuarioId: string;
    actorEmail: string;
    actorIglesiaId?: string | null;
    motivo: string;
  }): Promise<RevertirAuditoriaResponseDto> {
    const motivo = params.motivo.trim();
    if (motivo.length < 5) {
      throw new BadRequestException(
        "Ingresá una justificación de al menos 5 caracteres"
      );
    }

    const resultado = await this.prisma.$transaction(async (tx) => {
      const evento = await tx.auditoriaSistemaRecord.findUnique({
        where: { id: params.eventoId }
      });

      if (!evento) {
        throw new NotFoundException(
          "No se encontró el evento de auditoría solicitado."
        );
      }

      if (esContenidoRn06(evento.entidad) || esContenidoRn06(evento.accion)) {
        throw new BadRequestException(
          "Este registro está protegido por RN-06 y no puede ser revertido."
        );
      }

      if (evento.revertido) {
        throw new BadRequestException(
          "Este evento ya fue revertido anteriormente."
        );
      }

      const strategy = this.registry.get(evento.accion);
      if (!strategy) {
        throw new BadRequestException(
          `El tipo de evento "${evento.accion}" no admite reversión automática.`
        );
      }

      if (!evento.entidadId) {
        throw new BadRequestException(
          "El evento no tiene una entidad asociada para revertir."
        );
      }

      const meta =
        evento.metadata && typeof evento.metadata === "object"
          ? (evento.metadata as Record<string, unknown>)
          : null;
      const snapshotAntes = reconstruirSnapshotAntes(evento.accion, meta);

      if (!snapshotAntes || Object.keys(snapshotAntes).length === 0) {
        throw new BadRequestException(
          "El evento no posee un snapshot previo válido para restaurar."
        );
      }

      const { snapshotActual, cambiosRestaurados } = await strategy.ejecutar({
        tx,
        entidadId: evento.entidadId,
        snapshotAntes,
        actorUsuarioId: params.actorUsuarioId,
        actorIglesiaId: params.actorIglesiaId
      });

      const ahora = new Date();
      const eventoReversion = await tx.auditoriaSistemaRecord.create({
        data: {
          usuarioId: params.actorUsuarioId,
          accion: "EVENTO_REVERTIDO",
          entidad: evento.entidad,
          entidadId: evento.entidadId,
          resumen: `${params.actorEmail} revirtió "${evento.accion}" (${motivo}).`,
          reversible: false,
          metadata: {
            modulo: "Auditoria",
            reversible: false,
            eventoOriginalId: evento.id,
            accionOriginal: evento.accion,
            motivo,
            snapshotAntes: snapshotActual,
            snapshotDespues: snapshotAntes,
            cambios: cambiosRestaurados,
            diff: cambiosRestaurados
          } as unknown as Prisma.InputJsonValue
        }
      });

      await tx.auditoriaSistemaRecord.update({
        where: { id: evento.id },
        data: {
          revertido: true,
          revertidoEn: ahora,
          revertidoPorUsuarioId: params.actorUsuarioId,
          eventoReversionId: eventoReversion.id
        }
      });

      return {
        eventoOriginalId: evento.id,
        eventoReversionId: eventoReversion.id,
        accionOriginal: evento.accion,
        entidad: evento.entidad,
        entidadId: evento.entidadId,
        cambiosRestaurados,
        resumenReversion: eventoReversion.resumen,
        createdAt: eventoReversion.createdAt
      };
    });

    this.auditoriaAlertasService?.despacharEnSegundoPlano({
      id: resultado.eventoReversionId,
      accion: "EVENTO_REVERTIDO",
      entidad: resultado.entidad,
      entidadId: resultado.entidadId,
      resumen: resultado.resumenReversion,
      actorUsuarioId: params.actorUsuarioId,
      createdAt: resultado.createdAt
    });

    return {
      eventoOriginalId: resultado.eventoOriginalId,
      eventoReversionId: resultado.eventoReversionId,
      accionOriginal: resultado.accionOriginal,
      entidad: resultado.entidad,
      entidadId: resultado.entidadId,
      cambiosRestaurados: resultado.cambiosRestaurados,
      mensaje: `Reversión aplicada correctamente (${resultado.cambiosRestaurados.length} campo(s) restaurado(s)).`
    };
  }
}
