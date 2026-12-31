import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  CopiarTurnosResultadoDto,
  CrearAsignacionTurnoDto,
  MiProximoTurnoItemDto,
  ResponderTurnoDto,
  RolSistema,
  TurnoReunionItemDto
} from "@sami/contracts";
import {
  DetectorConflictoTurnoStrategy,
  MENSAJE_PERSONA_NO_HABILITADA_TURNO
} from "@sami/domain";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PushNotificationService } from "../notifications/push-notification.service";
import { PrismaService } from "../prisma/prisma.service";

function inicioDelDiaCordoba(): Date {
  const hoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
  return new Date(`${hoy}T00:00:00-03:00`);
}

function formatearFechaHoraCorta(iso: Date | string): string {
  const dt = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
}

@Injectable()
export class TurnosReunionService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  private async verificarPermisoGestionReunion(
    usuario: AuthenticatedUser,
    reunion: { id: string; iglesiaId: string; ministerioId: string | null }
  ): Promise<void> {
    if (!usuario.iglesiaId || reunion.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    if (
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.esSuperAdmin === true
    ) {
      return;
    }
    if (usuario.rol !== RolSistema.LIDER_MINISTERIO) {
      throw new ForbiddenException(
        "No tenés permisos para gestionar los turnos de esta reunión."
      );
    }
    if (!reunion.ministerioId) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede gestionar turnos de reuniones generales."
      );
    }
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    if (alcance.esAdminGlobal) return;
    if (!alcance.puedeGestionar(reunion.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos de gestión sobre este ministerio."
      );
    }
  }

  private async mapTurnoDto(row: {
    id: string;
    reunionAgendaId: string;
    personaId: string;
    rolTurno: string;
    estado: string;
    notas: string | null;
    motivoRechazo: string | null;
    confirmadoEn: Date | null;
    persona: {
      nombre: string;
      apellido: string;
      telefonoNormalizado: string | null;
      usuario?: { avatarUrl: string | null } | null;
    };
    asignadoPorUsuario: {
      email: string;
      persona?: { nombre: string; apellido: string } | null;
    };
  }): Promise<TurnoReunionItemDto> {
    const asignadoPorNombre = row.asignadoPorUsuario.persona
      ? `${row.asignadoPorUsuario.persona.nombre} ${row.asignadoPorUsuario.persona.apellido}`.trim()
      : row.asignadoPorUsuario.email.split("@")[0] ??
        row.asignadoPorUsuario.email;
    return {
      id: row.id,
      reunionAgendaId: row.reunionAgendaId,
      personaId: row.personaId,
      nombre: row.persona.nombre,
      apellido: row.persona.apellido,
      nombreCompleto: `${row.persona.nombre} ${row.persona.apellido}`.trim(),
      telefono: row.persona.telefonoNormalizado,
      avatarUrl: row.persona.usuario?.avatarUrl ?? null,
      rolTurno: row.rolTurno,
      estado: row.estado as TurnoReunionItemDto["estado"],
      notas: row.notas,
      motivoRechazo: row.motivoRechazo,
      confirmadoEn: row.confirmadoEn ? row.confirmadoEn.toISOString() : null,
      asignadoPorNombre
    };
  }

  public async listarTurnosReunion(
    usuario: AuthenticatedUser,
    reunionId: string
  ): Promise<TurnoReunionItemDto[]> {
    const reunion = await this.prisma.reunionAgendaRecord.findUnique({
      where: { id: reunionId },
      select: { id: true, iglesiaId: true, ministerioId: true }
    });
    if (!reunion || reunion.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    const rows = await this.prisma.asignacionTurnoReunionRecord.findMany({
      where: {
        reunionAgendaId: reunionId,
        iglesiaId: usuario.iglesiaId!
      },
      include: {
        persona: {
          select: {
            nombre: true,
            apellido: true,
            telefonoNormalizado: true,
            eliminado: true,
            enDisciplina: true,
            usuario: { select: { avatarUrl: true } }
          }
        },
        asignadoPorUsuario: {
          select: {
            email: true,
            persona: { select: { nombre: true, apellido: true } }
          }
        }
      },
      orderBy: [{ rolTurno: "asc" }, { createdAt: "asc" }]
    });

    // Ocultamiento silencioso de personas eliminadas o en disciplina
    const visibles = rows.filter(
      (r) => !r.persona.eliminado && !r.persona.enDisciplina
    );
    return Promise.all(visibles.map((r) => this.mapTurnoDto(r)));
  }

  public async crearTurno(
    usuario: AuthenticatedUser,
    reunionId: string,
    dto: CrearAsignacionTurnoDto
  ): Promise<TurnoReunionItemDto> {
    const reunion = await this.prisma.reunionAgendaRecord.findUnique({
      where: { id: reunionId },
      select: {
        id: true,
        iglesiaId: true,
        ministerioId: true,
        titulo: true,
        fechaInicio: true,
        fechaFin: true
      }
    });
    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    await this.verificarPermisoGestionReunion(usuario, reunion);

    const persona = await this.prisma.personaRecord.findUnique({
      where: { id: dto.personaId },
      select: {
        id: true,
        nombre: true,
        apellido: true,
        telefonoNormalizado: true,
        eliminado: true,
        enDisciplina: true,
        usuario: { select: { id: true, avatarUrl: true } }
      }
    });
    if (!persona) {
      throw new BadRequestException(MENSAJE_PERSONA_NO_HABILITADA_TURNO);
    }

    const elegibilidad =
      DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
        eliminado: persona.eliminado,
        enDisciplina: persona.enDisciplina
      });
    if (!elegibilidad.elegible) {
      throw new BadRequestException(elegibilidad.motivoNeutro);
    }

    // Buscar otros turnos activos de la persona para detectar solapamientos
    const ventanaMin = new Date(
      reunion.fechaInicio.getTime() - 24 * 60 * 60 * 1000
    );
    const ventanaMax = new Date(
      (reunion.fechaFin?.getTime() ?? reunion.fechaInicio.getTime()) +
        24 * 60 * 60 * 1000
    );
    const existentes = await this.prisma.asignacionTurnoReunionRecord.findMany({
      where: {
        iglesiaId: usuario.iglesiaId!,
        personaId: persona.id,
        reunionAgenda: {
          fechaInicio: { gte: ventanaMin, lte: ventanaMax },
          estado: { not: "CANCELADA" }
        }
      },
      include: {
        reunionAgenda: {
          select: {
            id: true,
            titulo: true,
            fechaInicio: true,
            fechaFin: true
          }
        }
      }
    });

    const conflictos = DetectorConflictoTurnoStrategy.detectarConflictos({
      reunionObjetivo: {
        id: reunion.id,
        titulo: reunion.titulo,
        fechaInicio: reunion.fechaInicio,
        fechaFin: reunion.fechaFin
      },
      asignacionesExistentes: existentes.map((e) => ({
        id: e.id,
        reunionAgendaId: e.reunionAgendaId,
        reunionTitulo: e.reunionAgenda.titulo,
        rolTurno: e.rolTurno,
        estado: e.estado,
        fechaInicio: e.reunionAgenda.fechaInicio,
        fechaFin: e.reunionAgenda.fechaFin
      }))
    });

    if (conflictos.length > 0 && !dto.ignorarConflictoHorario) {
      throw new ConflictException({
        code: "CONFLICTO_HORARIO_TURNO",
        message: `${persona.nombre} ${persona.apellido} ya tiene otro turno asignado en ese horario.`,
        conflictos
      });
    }

    const creado = await this.prisma.asignacionTurnoReunionRecord
      .create({
        data: {
          iglesiaId: usuario.iglesiaId!,
          reunionAgendaId: reunion.id,
          personaId: persona.id,
          rolTurno: dto.rolTurno,
          estado: "PENDIENTE",
          notas: dto.notas ?? null,
          asignadoPorUsuarioId: usuario.userId
        },
        include: {
          persona: {
            select: {
              nombre: true,
              apellido: true,
              telefonoNormalizado: true,
              usuario: { select: { avatarUrl: true } }
            }
          },
          asignadoPorUsuario: {
            select: {
              email: true,
              persona: { select: { nombre: true, apellido: true } }
            }
          }
        }
      })
      .catch((err: { code?: string }) => {
        if (err?.code === "P2002") {
          throw new ConflictException(
            "Esta persona ya tiene asignado ese mismo rol en la reunión."
          );
        }
        throw err;
      });

    if (persona.usuario?.id && this.pushService) {
      void this.pushService
        .enviarAUsuario(persona.usuario.id, {
          title: `Nuevo turno: ${dto.rolTurno}`,
          body: `Te asignaron ${dto.rolTurno} en "${reunion.titulo}" (${formatearFechaHoraCorta(reunion.fechaInicio)}).`,
          url: "/dashboard",
          categoria: "tareasAsignadas"
        })
        .catch(() => undefined);
    }

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "TURNO_REUNION_CREADO",
      entidad: "AsignacionTurnoReunion",
      entidadId: creado.id,
      resumen: `Se asignó ${persona.nombre} ${persona.apellido} como ${dto.rolTurno} en "${reunion.titulo}".`
    });

    return this.mapTurnoDto(creado);
  }

  public async copiarTurnosDeAnterior(
    usuario: AuthenticatedUser,
    reunionId: string
  ): Promise<CopiarTurnosResultadoDto> {
    const reunion = await this.prisma.reunionAgendaRecord.findUnique({
      where: { id: reunionId },
      select: {
        id: true,
        iglesiaId: true,
        ministerioId: true,
        titulo: true,
        fechaInicio: true,
        fechaFin: true
      }
    });
    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    await this.verificarPermisoGestionReunion(usuario, reunion);

    const origen = await this.prisma.reunionAgendaRecord.findFirst({
      where: {
        iglesiaId: usuario.iglesiaId!,
        ministerioId: reunion.ministerioId,
        id: { not: reunion.id },
        fechaInicio: { lt: reunion.fechaInicio },
        asignacionesTurno: { some: {} }
      },
      orderBy: { fechaInicio: "desc" },
      select: {
        id: true,
        titulo: true,
        asignacionesTurno: {
          include: {
            persona: {
              select: {
                id: true,
                eliminado: true,
                enDisciplina: true
              }
            }
          }
        }
      }
    });

    if (!origen || origen.asignacionesTurno.length === 0) {
      const actuales = await this.listarTurnosReunion(usuario, reunionId);
      return {
        reunionOrigenId: null,
        reunionOrigenTitulo: null,
        copiados: 0,
        omitidos: 0,
        conflictosDetectados: 0,
        turnos: actuales
      };
    }

    const existentesEnDestino =
      await this.prisma.asignacionTurnoReunionRecord.findMany({
        where: { reunionAgendaId: reunion.id },
        select: { personaId: true, rolTurno: true }
      });
    const keysExistentes = new Set(
      existentesEnDestino.map((e) => `${e.personaId}::${e.rolTurno}`)
    );

    let copiados = 0;
    let omitidos = 0;
    let conflictosDetectados = 0;

    const aCrear: Array<{
      personaId: string;
      rolTurno: string;
      notas: string | null;
    }> = [];

    for (const asig of origen.asignacionesTurno) {
      const eleg = DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
        eliminado: asig.persona.eliminado,
        enDisciplina: asig.persona.enDisciplina
      });
      const key = `${asig.personaId}::${asig.rolTurno}`;
      if (!eleg.elegible || keysExistentes.has(key)) {
        omitidos += 1;
        continue;
      }
      keysExistentes.add(key);
      aCrear.push({
        personaId: asig.personaId,
        rolTurno: asig.rolTurno,
        notas: asig.notas
      });
    }

    if (aCrear.length > 0) {
      const personaIds = Array.from(new Set(aCrear.map((a) => a.personaId)));
      const ventanaMin = new Date(
        reunion.fechaInicio.getTime() - 24 * 60 * 60 * 1000
      );
      const ventanaMax = new Date(
        (reunion.fechaFin?.getTime() ?? reunion.fechaInicio.getTime()) +
          24 * 60 * 60 * 1000
      );
      const otrosTurnos =
        await this.prisma.asignacionTurnoReunionRecord.findMany({
          where: {
            iglesiaId: usuario.iglesiaId!,
            personaId: { in: personaIds },
            reunionAgenda: {
              fechaInicio: { gte: ventanaMin, lte: ventanaMax },
              estado: { not: "CANCELADA" }
            }
          },
          include: {
            reunionAgenda: {
              select: {
                id: true,
                titulo: true,
                fechaInicio: true,
                fechaFin: true
              }
            }
          }
        });

      for (const item of aCrear) {
        const dePersona = otrosTurnos.filter(
          (t) => t.personaId === item.personaId
        );
        const conflicts = DetectorConflictoTurnoStrategy.detectarConflictos({
          reunionObjetivo: {
            id: reunion.id,
            titulo: reunion.titulo,
            fechaInicio: reunion.fechaInicio,
            fechaFin: reunion.fechaFin
          },
          asignacionesExistentes: dePersona.map((e) => ({
            id: e.id,
            reunionAgendaId: e.reunionAgendaId,
            reunionTitulo: e.reunionAgenda.titulo,
            rolTurno: e.rolTurno,
            estado: e.estado,
            fechaInicio: e.reunionAgenda.fechaInicio,
            fechaFin: e.reunionAgenda.fechaFin
          }))
        });
        if (conflicts.length > 0) conflictosDetectados += 1;
      }

      await this.prisma.$transaction(async (tx) => {
        for (const item of aCrear) {
          await tx.asignacionTurnoReunionRecord.create({
            data: {
              iglesiaId: usuario.iglesiaId!,
              reunionAgendaId: reunion.id,
              personaId: item.personaId,
              rolTurno: item.rolTurno,
              estado: "PENDIENTE",
              notas: item.notas,
              asignadoPorUsuarioId: usuario.userId
            }
          });
          copiados += 1;
        }
      });
    }

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "TURNOS_REUNION_COPIADOS",
      entidad: "ReunionAgenda",
      entidadId: reunion.id,
      resumen: `Se copiaron ${copiados} turnos desde "${origen.titulo}" hacia "${reunion.titulo}".`
    });

    const turnos = await this.listarTurnosReunion(usuario, reunion.id);
    return {
      reunionOrigenId: origen.id,
      reunionOrigenTitulo: origen.titulo,
      copiados,
      omitidos,
      conflictosDetectados,
      turnos
    };
  }

  public async eliminarTurno(
    usuario: AuthenticatedUser,
    reunionId: string,
    turnoId: string
  ): Promise<{ ok: true }> {
    const reunion = await this.prisma.reunionAgendaRecord.findUnique({
      where: { id: reunionId },
      select: { id: true, iglesiaId: true, ministerioId: true, titulo: true }
    });
    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    await this.verificarPermisoGestionReunion(usuario, reunion);

    const turno = await this.prisma.asignacionTurnoReunionRecord.findUnique({
      where: { id: turnoId },
      select: { id: true, reunionAgendaId: true, iglesiaId: true, rolTurno: true }
    });
    if (
      !turno ||
      turno.reunionAgendaId !== reunionId ||
      turno.iglesiaId !== usuario.iglesiaId
    ) {
      throw new NotFoundException("El turno no existe en esta reunión.");
    }

    await this.prisma.asignacionTurnoReunionRecord.delete({
      where: { id: turnoId }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "TURNO_REUNION_ELIMINADO",
      entidad: "AsignacionTurnoReunion",
      entidadId: turnoId,
      resumen: `Se eliminó el turno ${turno.rolTurno} en "${reunion.titulo}".`
    });

    return { ok: true };
  }

  public async listarMisTurnos(
    usuario: AuthenticatedUser
  ): Promise<MiProximoTurnoItemDto[]> {
    if (!usuario.personaId || !usuario.iglesiaId) {
      return [];
    }

    const desde = inicioDelDiaCordoba();
    const rows = await this.prisma.asignacionTurnoReunionRecord.findMany({
      where: {
        iglesiaId: usuario.iglesiaId,
        personaId: usuario.personaId,
        reunionAgenda: {
          fechaInicio: { gte: desde },
          estado: { not: "CANCELADA" }
        }
      },
      include: {
        reunionAgenda: {
          select: {
            id: true,
            titulo: true,
            fechaInicio: true,
            fechaFin: true,
            lugar: true,
            ministerioId: true,
            ministerio: { select: { nombre: true, colorAcento: true } }
          }
        }
      },
      orderBy: {
        reunionAgenda: { fechaInicio: "asc" }
      },
      take: 20
    });

    return rows.map((r) => ({
      id: r.id,
      reunionAgendaId: r.reunionAgendaId,
      reunionTitulo: r.reunionAgenda.titulo,
      fechaInicio: r.reunionAgenda.fechaInicio.toISOString(),
      fechaFin: r.reunionAgenda.fechaFin
        ? r.reunionAgenda.fechaFin.toISOString()
        : null,
      lugar: r.reunionAgenda.lugar,
      ministerioId: r.reunionAgenda.ministerioId,
      ministerioNombre: r.reunionAgenda.ministerio?.nombre ?? null,
      ministerioColor: r.reunionAgenda.ministerio?.colorAcento ?? null,
      rolTurno: r.rolTurno,
      estado: r.estado as MiProximoTurnoItemDto["estado"],
      notas: r.notas,
      motivoRechazo: r.motivoRechazo,
      confirmadoEn: r.confirmadoEn ? r.confirmadoEn.toISOString() : null
    }));
  }

  public async responderMiTurno(
    usuario: AuthenticatedUser,
    turnoId: string,
    dto: ResponderTurnoDto
  ): Promise<MiProximoTurnoItemDto> {
    const turno = await this.prisma.asignacionTurnoReunionRecord.findUnique({
      where: { id: turnoId },
      include: {
        persona: { select: { id: true, nombre: true, apellido: true } },
        reunionAgenda: {
          select: {
            id: true,
            titulo: true,
            fechaInicio: true,
            fechaFin: true,
            lugar: true,
            ministerioId: true,
            ministerio: { select: { nombre: true, colorAcento: true } }
          }
        }
      }
    });

    if (!turno || turno.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("El turno solicitado no existe.");
    }

    // Anti-IDOR estricto: solo la persona asignada puede confirmar/rechazar
    if (!usuario.personaId || turno.personaId !== usuario.personaId) {
      throw new ForbiddenException(
        "Solo la persona asignada puede responder este turno."
      );
    }

    const updated = await this.prisma.asignacionTurnoReunionRecord.update({
      where: { id: turno.id },
      data: {
        estado: dto.estado,
        motivoRechazo:
          dto.estado === "RECHAZADO" ? (dto.motivoRechazo ?? null) : null,
        confirmadoEn: new Date()
      }
    });

    if (dto.estado === "RECHAZADO" && this.pushService) {
      const nombre = `${turno.persona.nombre} ${turno.persona.apellido}`.trim();
      const fecha = formatearFechaHoraCorta(turno.reunionAgenda.fechaInicio);
      void this.pushService
        .enviarAUsuario(turno.asignadoPorUsuarioId, {
          title: "Turno necesita reemplazo",
          body: `${nombre} no podrá cubrir ${turno.rolTurno} en ${turno.reunionAgenda.titulo} (${fecha}). Necesita reemplazo.`,
          url: "/agenda",
          categoria: "reunionesMinisterio"
        })
        .catch(() => undefined);
    }

    return {
      id: updated.id,
      reunionAgendaId: turno.reunionAgendaId,
      reunionTitulo: turno.reunionAgenda.titulo,
      fechaInicio: turno.reunionAgenda.fechaInicio.toISOString(),
      fechaFin: turno.reunionAgenda.fechaFin
        ? turno.reunionAgenda.fechaFin.toISOString()
        : null,
      lugar: turno.reunionAgenda.lugar,
      ministerioId: turno.reunionAgenda.ministerioId,
      ministerioNombre: turno.reunionAgenda.ministerio?.nombre ?? null,
      ministerioColor: turno.reunionAgenda.ministerio?.colorAcento ?? null,
      rolTurno: updated.rolTurno,
      estado: updated.estado as MiProximoTurnoItemDto["estado"],
      notas: updated.notas,
      motivoRechazo: updated.motivoRechazo,
      confirmadoEn: updated.confirmadoEn
        ? updated.confirmadoEn.toISOString()
        : null
    };
  }
}
