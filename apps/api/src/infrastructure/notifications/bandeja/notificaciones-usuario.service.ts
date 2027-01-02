import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  BandejaNotificacionesDto,
  EnviarNotificacionPastoralDto,
  EnviarNotificacionPastoralResponseDto,
  NotificacionPersistidaItemDto,
  RolSistema
} from "@sami/contracts";
import {
  PriorizadorPendientesUsuarioPolicy,
  esRutaInternaSegura
} from "@sami/domain";
import { AuditoriaSistemaService } from "../../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../../auth/jwt.strategy";
import { PrismaService } from "../../prisma/prisma.service";
import { PushNotificationService } from "../push-notification.service";
import { AsistenciaCelulaLiderStrategy } from "./asistencia-celula-lider.strategy";
import { ContextoRecordatorioUsuario } from "./recordatorio-usuario.strategy";
import { ReunionesProximasStrategy } from "./reuniones-proximas.strategy";
import { TurnosUsuarioPendientesStrategy } from "./turnos-usuario-pendientes.strategy";

function formatearFechaHoraCordoba(dt: Date): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
}

function nombreVisibleUsuario(u?: {
  email: string;
  persona?: { nombre: string; apellido: string } | null;
} | null): string | null {
  if (!u) return null;
  const full = u.persona
    ? `${u.persona.nombre} ${u.persona.apellido}`.trim()
    : "";
  return full || u.email.split("@")[0] || u.email;
}

@Injectable()
export class NotificacionesUsuarioService {
  private readonly logger = new Logger(NotificacionesUsuarioService.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TurnosUsuarioPendientesStrategy)
    private readonly turnosStrategy: TurnosUsuarioPendientesStrategy,
    @Inject(AsistenciaCelulaLiderStrategy)
    private readonly celulasStrategy: AsistenciaCelulaLiderStrategy,
    @Inject(ReunionesProximasStrategy)
    private readonly reunionesStrategy: ReunionesProximasStrategy,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  public async obtenerBandeja(
    usuario: AuthenticatedUser
  ): Promise<BandejaNotificacionesDto> {
    const iglesiaId = usuario.iglesiaId!;
    const ahora = new Date();

    let esPersonaElegible = false;
    if (usuario.personaId) {
      const persona = await this.prisma.personaRecord.findUnique({
        where: { id: usuario.personaId },
        select: { eliminado: true, enDisciplina: true }
      });
      esPersonaElegible = Boolean(
        persona && !persona.eliminado && !persona.enDisciplina
      );
    }

    const ctx: ContextoRecordatorioUsuario = {
      usuarioId: usuario.userId,
      iglesiaId,
      personaId: usuario.personaId ?? null,
      rol: usuario.rol,
      ahora,
      esPersonaElegible
    };

    const esMiembro = usuario.rol === RolSistema.MIEMBRO;
    const [
      turnosRes,
      celulasPendientes,
      recordatoriosEnVivo,
      persistidasRows,
      avisosNoLeidos
    ] = await Promise.all([
      this.turnosStrategy.proyectar(ctx),
      esMiembro ? Promise.resolve([]) : this.celulasStrategy.proyectar(ctx),
      esMiembro ? Promise.resolve([]) : this.reunionesStrategy.proyectar(ctx),
      this.prisma.notificacionUsuarioRecord.findMany({
        where: {
          iglesiaId,
          destinatarioUsuarioId: usuario.userId,
          archivadaEn: null
        },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          tipo: true,
          titulo: true,
          cuerpo: true,
          enlaceRuta: true,
          leidaEn: true,
          createdAt: true,
          emisor: {
            select: {
              email: true,
              persona: { select: { nombre: true, apellido: true } }
            }
          }
        }
      }),
      this.prisma.notificacionUsuarioRecord.count({
        where: {
          iglesiaId,
          destinatarioUsuarioId: usuario.userId,
          archivadaEn: null,
          leidaEn: null
        }
      })
    ]);

    // Aplicamos política de priorización pura del dominio
    const turnosOrdenados = PriorizadorPendientesUsuarioPolicy.ordenar(
      turnosRes.turnosPorConfirmar.map((t) => ({
        ...t,
        id: t.turnoId,
        tipo: "TURNO_PENDIENTE" as const,
        fechaIso: t.fechaHora
      }))
    ).map(({ id: _id, tipo: _tipo, fechaIso: _f, ...dto }) => dto);

    const persistidos: NotificacionPersistidaItemDto[] = persistidasRows.map(
      (n) => ({
        id: n.id,
        tipo: n.tipo as NotificacionPersistidaItemDto["tipo"],
        titulo: n.titulo,
        cuerpo: n.cuerpo,
        enlaceRuta:
          n.enlaceRuta && esRutaInternaSegura(n.enlaceRuta)
            ? n.enlaceRuta
            : null,
        emisorNombre: nombreVisibleUsuario(n.emisor),
        leidaEn: n.leidaEn ? n.leidaEn.toISOString() : null,
        createdAt: n.createdAt.toISOString()
      })
    );

    const turnosPorConfirmarCount = turnosOrdenados.length;
    const celulasSinAsistenciaCount = celulasPendientes.length;

    return {
      contadores: {
        pendientesAccion: turnosPorConfirmarCount + celulasSinAsistenciaCount,
        turnosPorConfirmar: turnosPorConfirmarCount,
        celulasSinAsistencia: celulasSinAsistenciaCount,
        avisosNoLeidos
      },
      pendientes: {
        turnosPorConfirmar: turnosOrdenados,
        proximosTurnosConfirmados: turnosRes.proximosTurnosConfirmados,
        celulasPendientesAsistencia: celulasPendientes
      },
      avisos: {
        persistidos,
        recordatoriosEnVivo
      }
    };
  }

  public async marcarLeida(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<{ ok: true }> {
    const res = await this.prisma.notificacionUsuarioRecord.updateMany({
      where: {
        id,
        iglesiaId: usuario.iglesiaId!,
        destinatarioUsuarioId: usuario.userId,
        archivadaEn: null
      },
      data: {
        leidaEn: new Date()
      }
    });
    if (res.count === 0) {
      throw new NotFoundException({
        statusCode: 404,
        message: "La notificación indicada no existe."
      });
    }
    return { ok: true };
  }

  public async marcarTodasLeidas(
    usuario: AuthenticatedUser
  ): Promise<{ actualizadas: number }> {
    const res = await this.prisma.notificacionUsuarioRecord.updateMany({
      where: {
        iglesiaId: usuario.iglesiaId!,
        destinatarioUsuarioId: usuario.userId,
        archivadaEn: null,
        leidaEn: null
      },
      data: {
        leidaEn: new Date()
      }
    });
    return { actualizadas: res.count };
  }

  public async archivar(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<{ ok: true }> {
    const res = await this.prisma.notificacionUsuarioRecord.updateMany({
      where: {
        id,
        iglesiaId: usuario.iglesiaId!,
        destinatarioUsuarioId: usuario.userId,
        archivadaEn: null
      },
      data: {
        archivadaEn: new Date()
      }
    });
    if (res.count === 0) {
      throw new NotFoundException({
        statusCode: 404,
        message: "La notificación indicada no existe."
      });
    }
    return { ok: true };
  }

  public async enviarMensajePastoral(
    actor: AuthenticatedUser,
    dto: EnviarNotificacionPastoralDto
  ): Promise<EnviarNotificacionPastoralResponseDto> {
    if (actor.rol !== RolSistema.ADMIN_PASTOR) {
      throw new ForbiddenException({
        statusCode: 403,
        message: "Solo un Pastor / Administrador puede enviar avisos pastorales."
      });
    }

    const enlaceSeguro = dto.enlaceRuta?.trim() || null;
    if (enlaceSeguro && !esRutaInternaSegura(enlaceSeguro)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "La ruta de enlace indicada no es válida o no está permitida."
      });
    }

    const iglesiaId = actor.iglesiaId!;
    let destinatariosIds: string[] = [];

    if (dto.alcance === "USUARIOS") {
      const idsSolicitados = Array.from(
        new Set(dto.destinatarioUsuarioIds ?? [])
      );
      const validos = await this.prisma.usuarioRecord.findMany({
        where: {
          id: { in: idsSolicitados },
          iglesiaId,
          activo: true,
          estadoVinculacion: "ACTIVO_EN_IGLESIA"
        },
        select: { id: true }
      });
      destinatariosIds = validos.map((u) => u.id);
    } else if (dto.alcance === "MINISTERIO") {
      const ministerio = await this.prisma.ministerioRecord.findUnique({
        where: { id: dto.ministerioId! },
        select: { id: true }
      });
      if (!ministerio) {
        throw new NotFoundException({
          statusCode: 404,
          message: "No se encontró el ministerio indicado."
        });
      }
      const asignaciones = await this.prisma.asignacionMinisterioRecord.findMany({
        where: {
          ministerioId: ministerio.id,
          activa: true,
          suspendidaPorDisciplina: false,
          persona: {
            eliminado: false,
            enDisciplina: false,
            usuario: {
              iglesiaId,
              activo: true,
              estadoVinculacion: "ACTIVO_EN_IGLESIA"
            }
          }
        },
        select: {
          persona: {
            select: {
              usuario: { select: { id: true } }
            }
          }
        }
      });
      destinatariosIds = Array.from(
        new Set(
          asignaciones
            .map((a) => a.persona.usuario?.id)
            .filter((id): id is string => Boolean(id))
        )
      );
    } else {
      const todos = await this.prisma.usuarioRecord.findMany({
        where: {
          iglesiaId,
          activo: true,
          estadoVinculacion: "ACTIVO_EN_IGLESIA"
        },
        select: { id: true }
      });
      destinatariosIds = todos.map((u) => u.id);
    }

    if (destinatariosIds.length === 0) {
      return { enviados: 0 };
    }

    await this.prisma.notificacionUsuarioRecord.createMany({
      data: destinatariosIds.map((destinatarioUsuarioId) => ({
        iglesiaId,
        destinatarioUsuarioId,
        emisorUsuarioId: actor.userId,
        tipo: "MENSAJE_PASTORAL",
        titulo: dto.titulo,
        cuerpo: dto.cuerpo,
        enlaceRuta: enlaceSeguro
      }))
    });

    if (dto.enviarPush !== false && this.pushService) {
      const push = this.pushService;
      void Promise.allSettled(
        destinatariosIds.map((destId) =>
          push.enviarAUsuario(destId, {
            title: dto.titulo,
            body: dto.cuerpo,
            url: enlaceSeguro ?? "/dashboard"
          })
        )
      );
    }

    void this.auditoriaService?.registrar({
      usuarioId: actor.userId,
      modulo: "NOTIFICACIONES",
      accion: "NOTIFICACION_PASTORAL_ENVIADA",
      entidad: "NotificacionUsuario",
      resumen: `Se envió un aviso pastoral ("${dto.titulo}") con alcance ${dto.alcance} a ${destinatariosIds.length} usuario(s).`,
      metadata: {
        alcance: dto.alcance,
        ministerioId: dto.ministerioId ?? null,
        destinatariosCount: destinatariosIds.length
      }
    });

    return { enviados: destinatariosIds.length };
  }

  public async notificarTurnoAsignado(params: {
    iglesiaId: string;
    destinatarioUsuarioId: string;
    emisorUsuarioId?: string | null;
    rolTurno: string;
    reunionAgendaId: string;
    reunionTitulo: string;
    fechaInicio: Date;
    turnoId?: string;
  }): Promise<void> {
    try {
      const fecha = formatearFechaHoraCordoba(params.fechaInicio);
      await this.prisma.notificacionUsuarioRecord.create({
        data: {
          iglesiaId: params.iglesiaId,
          destinatarioUsuarioId: params.destinatarioUsuarioId,
          emisorUsuarioId: params.emisorUsuarioId ?? null,
          tipo: "TURNO_ASIGNADO",
          titulo: "Nuevo turno asignado",
          cuerpo: `Te asignaron "${params.rolTurno}" en ${params.reunionTitulo} (${fecha}).`.slice(
            0,
            500
          ),
          enlaceRuta: `/agenda/reuniones/${params.reunionAgendaId}`,
          claveDedupe: params.turnoId ? `turno-asig:${params.turnoId}` : null
        }
      });
    } catch (err) {
      this.logger.warn(
        `No se pudo persistir notificación TURNO_ASIGNADO: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  public async notificarTurnoRechazado(params: {
    iglesiaId: string;
    destinatarioUsuarioId: string;
    emisorUsuarioId?: string | null;
    personaNombre: string;
    rolTurno: string;
    reunionAgendaId: string;
    reunionTitulo: string;
    fechaInicio: Date;
    motivoRechazo?: string | null;
    turnoId?: string;
  }): Promise<void> {
    try {
      const fecha = formatearFechaHoraCordoba(params.fechaInicio);
      const motivoTxt = params.motivoRechazo?.trim()
        ? ` Motivo: ${params.motivoRechazo.trim()}.`
        : "";
      await this.prisma.notificacionUsuarioRecord.create({
        data: {
          iglesiaId: params.iglesiaId,
          destinatarioUsuarioId: params.destinatarioUsuarioId,
          emisorUsuarioId: params.emisorUsuarioId ?? null,
          tipo: "TURNO_RECHAZADO",
          titulo: "Turno necesita reemplazo",
          cuerpo: `${params.personaNombre} no podrá cubrir "${params.rolTurno}" en ${params.reunionTitulo} (${fecha}).${motivoTxt}`.slice(
            0,
            500
          ),
          enlaceRuta: `/agenda/reuniones/${params.reunionAgendaId}`,
          claveDedupe: params.turnoId ? `turno-rech:${params.turnoId}` : null
        }
      });
    } catch (err) {
      this.logger.warn(
        `No se pudo persistir notificación TURNO_RECHAZADO: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  public async notificarReunionActualizada(params: {
    iglesiaId: string;
    reunionAgendaId: string;
    reunionTitulo: string;
    estado: string;
    fechaInicio: Date;
    motivoCambio?: string | null;
  }): Promise<void> {
    try {
      const asignaciones =
        await this.prisma.asignacionTurnoReunionRecord.findMany({
          where: {
            iglesiaId: params.iglesiaId,
            reunionAgendaId: params.reunionAgendaId,
            estado: { not: "RECHAZADO" },
            persona: {
              eliminado: false,
              enDisciplina: false,
              usuario: {
                activo: true,
                estadoVinculacion: "ACTIVO_EN_IGLESIA"
              }
            }
          },
          select: {
            persona: {
              select: {
                usuario: { select: { id: true } }
              }
            }
          }
        });

      const destIds = Array.from(
        new Set(
          asignaciones
            .map((a) => a.persona.usuario?.id)
            .filter((id): id is string => Boolean(id))
        )
      );
      if (destIds.length === 0) return;

      const cancelada = params.estado === "CANCELADA";
      const fecha = formatearFechaHoraCordoba(params.fechaInicio);
      const motivo = params.motivoCambio?.trim()
        ? ` (${params.motivoCambio.trim()})`
        : "";
      const titulo = cancelada ? "Reunión cancelada" : "Reunión reprogramada";
      const cuerpo = cancelada
        ? `Se canceló "${params.reunionTitulo}" del ${fecha}${motivo}.`
        : `"${params.reunionTitulo}" fue actualizada para el ${fecha}${motivo}.`;

      await this.prisma.notificacionUsuarioRecord.createMany({
        data: destIds.map((destinatarioUsuarioId) => ({
          iglesiaId: params.iglesiaId,
          destinatarioUsuarioId,
          tipo: "REUNION_ACTUALIZADA",
          titulo,
          cuerpo: cuerpo.slice(0, 500),
          enlaceRuta: `/agenda/reuniones/${params.reunionAgendaId}`
        }))
      });
    } catch (err) {
      this.logger.warn(
        `No se pudo persistir notificación REUNION_ACTUALIZADA: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}
