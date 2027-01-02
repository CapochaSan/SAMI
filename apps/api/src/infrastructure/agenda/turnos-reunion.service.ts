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
  CargaPersonaMinisterioResumenDto,
  CopiarTurnosResultadoDto,
  CrearAsignacionTurnoDto,
  CrearTurnoOcurrenciaDto,
  DetalleTurnosReunionDto,
  EventoTurnosMinisterioResumenDto,
  FechaYmdSchema,
  GrupoResumenMinisterioEventoDto,
  GrupoTurnosInstanciaDto,
  MinisterioTurnosResumenResponseDto,
  MiProximoTurnoItemDto,
  ResponderTurnoDto,
  TareaEfectivaResumenMinisterioDto,
  TareaTurnosInstanciaDto,
  TurnoReunionItemDto
} from "@sami/contracts";
import {
  DetectorConflictoTurnoStrategy,
  MENSAJE_PERSONA_NO_HABILITADA_TURNO,
  PermisoGestionTurnoPolicy,
  resolverTareasEfectivasParaRutina,
  validarCupoTareaTurno
} from "@sami/domain";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PushNotificationService } from "../notifications/push-notification.service";
import { NotificacionesUsuarioService } from "../notifications/bandeja/notificaciones-usuario.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  ContextoPermisosTurnos,
  PlantillasTurnosService
} from "./plantillas-turnos.service";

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

function formatearFechaYmdCordoba(dt: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(dt);
}

function formatearHoraCordoba(dt: Date): string {
  const raw = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Argentina/Cordoba",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(dt);
  return raw.startsWith("24:") ? `00:${raw.slice(3)}` : raw;
}

function fechaUtcDateDesdeYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function parsearYmdLocal(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

function formatearYmdLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function coincideFechaConCronograma(
  fecha: Date,
  cron: {
    diaSemana: number;
    frecuencia: string;
    semanaDelMes: number | null;
    semanasExcluidas: string;
  }
): boolean {
  if (fecha.getDay() !== cron.diaSemana) return false;
  const diaMes = fecha.getDate();
  const ordinal = Math.floor((diaMes - 1) / 7) + 1;
  const diasEnMes = new Date(
    fecha.getFullYear(),
    fecha.getMonth() + 1,
    0
  ).getDate();
  const esUltima = diaMes + 7 > diasEnMes;
  const excluidas = (cron.semanasExcluidas || "")
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  if (excluidas.includes(ordinal) || (esUltima && excluidas.includes(5))) {
    return false;
  }
  if (cron.frecuencia === "SEMANAL") return true;
  if (cron.semanaDelMes === 5) return esUltima;
  return cron.semanaDelMes === ordinal;
}

function buscarOcurrenciaAdyacente(
  fechaActualYmd: string,
  direccion: -1 | 1,
  cron: {
    diaSemana: number;
    frecuencia: string;
    semanaDelMes: number | null;
    semanasExcluidas: string;
  }
): string | null {
  const cursor = parsearYmdLocal(fechaActualYmd);
  for (let i = 0; i < 62; i++) {
    cursor.setDate(cursor.getDate() + direccion);
    if (coincideFechaConCronograma(cursor, cron)) {
      return formatearYmdLocal(cursor);
    }
  }
  return null;
}

@Injectable()
export class TurnosReunionService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PlantillasTurnosService)
    private readonly plantillasService: PlantillasTurnosService,
    @Optional()
    @Inject(PushNotificationService)
    private readonly pushService?: PushNotificationService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService,
    @Optional()
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService?: PermisosMinisterioService,
    @Optional()
    @Inject(NotificacionesUsuarioService)
    private readonly notificacionesUsuarioService?: NotificacionesUsuarioService
  ) {}

  private async verificarPermisoGestionReunion(
    ctx: ContextoPermisosTurnos,
    reunion: { id: string; iglesiaId: string; ministerioId: string | null }
  ): Promise<void> {
    if (ctx.esAdminPastoral) return;
    if (ctx.actorEliminado || ctx.actorEnDisciplina) {
      throw new ForbiddenException(
        "No tenés permisos para gestionar los turnos de esta reunión."
      );
    }
    if (
      reunion.ministerioId &&
      ctx.ministeriosGestionIds.includes(reunion.ministerioId)
    ) {
      return;
    }
    throw new ForbiddenException(
      "No tenés permisos para gestionar los turnos de esta reunión."
    );
  }

  private async mapTurnoDto(row: {
    id: string;
    reunionAgendaId: string;
    personaId: string;
    grupoTareasId?: string | null;
    tareaPlantillaId?: string | null;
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
      grupoTareasId: row.grupoTareasId ?? null,
      tareaPlantillaId: row.tareaPlantillaId ?? null,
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

  private ensamblarGruposYResumen(params: {
    gruposDefs: Array<{
      id: string;
      nombre: string;
      descripcion: string | null;
      colorHex: string | null;
      orden: number;
      ministerioId: string | null;
      ministerio?: {
        id: string;
        nombre: string;
        colorAcento: string;
      } | null;
      tareas: Array<{
        id: string;
        nombre: string;
        cupoMaximo: number | null;
        orden: number;
        activa: boolean;
      }>;
    }>;
    turnosVisibles: TurnoReunionItemDto[];
    ctx: ContextoPermisosTurnos;
    configsPorGrupo?: Map<
      string,
      Array<{
        tareaPlantillaId: string;
        habilitada: boolean;
        cupoMaximoOverride: number | null;
      }>
    >;
  }): {
    grupos: GrupoTurnosInstanciaDto[];
    turnosSinGrupo: TurnoReunionItemDto[];
    cobertura: DetalleTurnosReunionDto["cobertura"];
  } {
    const grupoIdsSet = new Set(params.gruposDefs.map((g) => g.id));
    const grupos: GrupoTurnosInstanciaDto[] = [];
    let totalOcupados = 0;
    let totalCupo: number | null = 0;
    let totalConfirmados = 0;
    let totalPendientes = 0;
    let totalRechazados = 0;

    for (const g of params.gruposDefs) {
      const turnosDelGrupo = params.turnosVisibles.filter(
        (t) => t.grupoTareasId === g.id
      );
      const tareas: TareaTurnosInstanciaDto[] = [];
      const tareaIdsEfectivas = new Set<string>();
      const tareaPlantillaMap = new Map(g.tareas.map((t) => [t.id, t]));
      const configsGrupo = params.configsPorGrupo?.get(g.id) ?? [];
      const tareasEfectivas = resolverTareasEfectivasParaRutina(
        g.tareas,
        configsGrupo
      );

      let grpOcupados = 0;
      let grpCupo: number | null = 0;
      let grpConfirmados = 0;
      let grpPendientes = 0;
      let grpRechazados = 0;

      for (const tp of tareasEfectivas) {
        tareaIdsEfectivas.add(tp.id);
        const asigs = turnosDelGrupo.filter(
          (t) => t.tareaPlantillaId === tp.id
        );
        const ocupados = asigs.filter((a) => a.estado !== "RECHAZADO").length;
        grpOcupados += ocupados;
        grpConfirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
        grpPendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
        grpRechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
        if (tp.cupoMaximo === null) {
          grpCupo = null;
        } else if (grpCupo !== null) {
          grpCupo += tp.cupoMaximo;
        }
        tareas.push({
          tareaPlantillaId: tp.id,
          nombre: tp.nombre,
          cupoMaximo: tp.cupoMaximo,
          orden: tp.orden,
          esPuntual: false,
          fueraDeRutinaActual: false,
          cupoModificado: tp.cupoModificado,
          ocupados,
          asignaciones: asigs
        });
      }

      // Asignaciones históricas en tareas luego deshabilitadas para esta rutina
      const historicasPorTareaId = new Map<string, TurnoReunionItemDto[]>();
      const puntualesPorRol = new Map<string, TurnoReunionItemDto[]>();
      for (const t of turnosDelGrupo) {
        if (t.tareaPlantillaId && tareaIdsEfectivas.has(t.tareaPlantillaId)) {
          continue;
        }
        if (t.tareaPlantillaId && tareaPlantillaMap.has(t.tareaPlantillaId)) {
          const lista = historicasPorTareaId.get(t.tareaPlantillaId) ?? [];
          lista.push(t);
          historicasPorTareaId.set(t.tareaPlantillaId, lista);
          continue;
        }
        const lista = puntualesPorRol.get(t.rolTurno) ?? [];
        lista.push(t);
        puntualesPorRol.set(t.rolTurno, lista);
      }

      let ordenExtra = tareas.length + 100;
      for (const [tareaId, asigs] of historicasPorTareaId.entries()) {
        const meta = tareaPlantillaMap.get(tareaId);
        const ocupados = asigs.filter((a) => a.estado !== "RECHAZADO").length;
        grpOcupados += ocupados;
        grpConfirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
        grpPendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
        grpRechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
        tareas.push({
          tareaPlantillaId: tareaId,
          nombre: meta?.nombre ?? asigs[0]?.rolTurno ?? "Tarea histórica",
          cupoMaximo: 0,
          orden: ordenExtra++,
          esPuntual: false,
          fueraDeRutinaActual: true,
          ocupados,
          asignaciones: asigs
        });
      }
      for (const [rolNombre, asigs] of puntualesPorRol.entries()) {
        const ocupados = asigs.filter((a) => a.estado !== "RECHAZADO").length;
        grpOcupados += ocupados;
        grpConfirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
        grpPendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
        grpRechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
        tareas.push({
          tareaPlantillaId: null,
          nombre: rolNombre,
          cupoMaximo: null,
          orden: ordenExtra++,
          esPuntual: true,
          ocupados,
          asignaciones: asigs
        });
      }

      totalOcupados += grpOcupados;
      totalConfirmados += grpConfirmados;
      totalPendientes += grpPendientes;
      totalRechazados += grpRechazados;
      if (grpCupo === null) {
        totalCupo = null;
      } else if (totalCupo !== null) {
        totalCupo += grpCupo;
      }

      grupos.push({
        grupoTareasId: g.id,
        nombre: g.nombre,
        descripcion: g.descripcion,
        colorHex: g.colorHex ?? g.ministerio?.colorAcento ?? null,
        orden: g.orden,
        ministerioId: g.ministerioId,
        ministerioNombre: g.ministerio?.nombre ?? null,
        ministerioColor: g.ministerio?.colorAcento ?? null,
        puedeEditarEsteGrupo:
          PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
            esAdminPastoral: params.ctx.esAdminPastoral,
            actorEliminado: params.ctx.actorEliminado,
            actorEnDisciplina: params.ctx.actorEnDisciplina,
            grupoMinisterioId: g.ministerioId,
            ministeriosGestionIds: params.ctx.ministeriosGestionIds,
            ministeriosDelegadosTurnosIds:
              params.ctx.ministeriosDelegadosTurnosIds
          }),
        puedeEditarPlantilla:
          PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
            esAdminPastoral: params.ctx.esAdminPastoral,
            actorEliminado: params.ctx.actorEliminado,
            actorEnDisciplina: params.ctx.actorEnDisciplina,
            grupoMinisterioId: g.ministerioId,
            ministeriosGestionIds: params.ctx.ministeriosGestionIds
          }),
        ocupados: grpOcupados,
        cupoTotal: grpCupo,
        confirmados: grpConfirmados,
        pendientes: grpPendientes,
        rechazados: grpRechazados,
        tareas
      });
    }

    const turnosSinGrupo = params.turnosVisibles.filter(
      (t) => !t.grupoTareasId || !grupoIdsSet.has(t.grupoTareasId)
    );
    if (turnosSinGrupo.length > 0) {
      totalOcupados += turnosSinGrupo.filter(
        (t) => t.estado !== "RECHAZADO"
      ).length;
      totalConfirmados += turnosSinGrupo.filter(
        (t) => t.estado === "CONFIRMADO"
      ).length;
      totalPendientes += turnosSinGrupo.filter(
        (t) => t.estado === "PENDIENTE"
      ).length;
      totalRechazados += turnosSinGrupo.filter(
        (t) => t.estado === "RECHAZADO"
      ).length;
    }

    return {
      grupos,
      turnosSinGrupo,
      cobertura: {
        ocupados: totalOcupados,
        cupoTotal: totalCupo,
        confirmados: totalConfirmados,
        pendientes: totalPendientes,
        rechazados: totalRechazados
      }
    };
  }

  public async obtenerDetalleOcurrencia(
    usuario: AuthenticatedUser,
    cronogramaId: string,
    fechaYmd: string
  ): Promise<DetalleTurnosReunionDto> {
    const iglesiaId = usuario.iglesiaId!;
    const cronograma = await this.prisma.cronogramaActividadRecord.findUnique({
      where: { id: cronogramaId },
      include: {
        ministerio: { select: { id: true, nombre: true, colorAcento: true } },
        espacioComun: { select: { id: true, nombre: true } },
        gruposTareas: {
          orderBy: { orden: "asc" },
          include: {
            tareasConfig: {
              select: {
                tareaPlantillaId: true,
                habilitada: true,
                cupoMaximoOverride: true
              }
            },
            grupoTareas: {
              include: {
                ministerio: {
                  select: { id: true, nombre: true, colorAcento: true }
                },
                tareas: {
                  where: { activa: true },
                  orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
                }
              }
            }
          }
        }
      }
    });

    if (!cronograma || cronograma.iglesiaId !== iglesiaId) {
      throw new NotFoundException("La rutina fija solicitada no existe.");
    }

    // Lectura pura: NO escribe nada en BD si todavía no existe la reunión
    const existente = await this.prisma.reunionAgendaRecord.findFirst({
      where: {
        iglesiaId,
        cronogramaOrigenId: cronogramaId,
        fechaOcurrenciaOriginal: fechaUtcDateDesdeYmd(fechaYmd)
      },
      select: { id: true }
    });

    if (existente) {
      return this.obtenerDetalleReunion(usuario, existente.id);
    }

    const ctx =
      await this.plantillasService.obtenerContextoPermisosTurnos(usuario);
    const gruposDefs = cronograma.gruposTareas
      .map((cg) => cg.grupoTareas)
      .filter((g) => g.activo);
    const configsPorGrupo = new Map<
      string,
      Array<{
        tareaPlantillaId: string;
        habilitada: boolean;
        cupoMaximoOverride: number | null;
      }>
    >();
    for (const cg of cronograma.gruposTareas) {
      if (cg.tareasConfig && cg.tareasConfig.length > 0) {
        configsPorGrupo.set(cg.grupoTareasId, cg.tareasConfig);
      }
    }

    const { grupos, turnosSinGrupo, cobertura } =
      this.ensamblarGruposYResumen({
        gruposDefs,
        turnosVisibles: [],
        ctx,
        configsPorGrupo
      });

    const horaFinDefault =
      cronograma.horaFin ??
      (() => {
        const [h, m] = cronograma.horaInicio.split(":").map(Number);
        const total = (h ?? 0) * 60 + (m ?? 0) + (cronograma.duracionMinutos || 90);
        return `${String(Math.floor((total % 1440) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
      })();

    return {
      reunionAgendaId: null,
      cronogramaId: cronograma.id,
      fecha: fechaYmd,
      titulo: cronograma.titulo,
      descripcion: cronograma.descripcion,
      horaInicio: cronograma.horaInicio,
      horaFin: horaFinDefault,
      lugar:
        cronograma.espacioComun?.nombre ||
        cronograma.lugarLibre ||
        cronograma.lugar ||
        "",
      espacioComunId: cronograma.espacioComunId,
      tipo: cronograma.ministerioId ? "ACTIVIDAD_REGULAR" : "REUNION_GENERAL",
      estado: "PROGRAMADA",
      soloTurnos: true,
      motivoCambio: null,
      esRutinaFija: true,
      ministerioId: cronograma.ministerioId,
      ministerioNombre: cronograma.ministerio?.nombre ?? null,
      puedeEditarReunion:
        ctx.esAdminPastoral ||
        Boolean(
          cronograma.ministerioId &&
            ctx.ministeriosGestionIds.includes(cronograma.ministerioId)
        ),
      puedeAdministrarGrupos: ctx.esAdminPastor,
      prevFechaOcurrencia: buscarOcurrenciaAdyacente(fechaYmd, -1, cronograma),
      nextFechaOcurrencia: buscarOcurrenciaAdyacente(fechaYmd, 1, cronograma),
      cobertura,
      grupos,
      turnosSinGrupo,
      notas: [],
      canciones: [],
      puedeEditarCancionero:
        ctx.esAdminPastoral ||
        (!ctx.actorEliminado &&
          !ctx.actorEnDisciplina &&
          (usuario.rol === "LIDER_MINISTERIO" ||
            ctx.ministeriosDelegadosTurnosIds.length > 0))
    };
  }

  public async obtenerDetalleReunion(
    usuario: AuthenticatedUser,
    reunionId: string
  ): Promise<DetalleTurnosReunionDto> {
    const iglesiaId = usuario.iglesiaId!;
    const [ctx, reunion] = await Promise.all([
      this.plantillasService.obtenerContextoPermisosTurnos(usuario),
      this.prisma.reunionAgendaRecord.findUnique({
        where: { id: reunionId },
        include: {
          ministerio: { select: { id: true, nombre: true, colorAcento: true } },
          espacioComun: { select: { id: true, nombre: true } },
          notas: { orderBy: { creadoEn: "desc" } },
          canciones: {
            orderBy: [{ orden: "asc" }, { creadoEn: "asc" }],
            include: {
              cancion: {
                select: {
                  id: true,
                  titulo: true,
                  artista: true,
                  tonalidadBase: true,
                  bpm: true,
                  compas: true,
                  formatoAcordes: true,
                  letraConAcordes: true,
                  urlYoutube: true,
                  urlSpotify: true,
                  etiquetas: true
                }
              }
            }
          },
          cronogramaOrigen: {
            include: {
              gruposTareas: {
                orderBy: { orden: "asc" },
                include: {
                  tareasConfig: {
                    select: {
                      tareaPlantillaId: true,
                      habilitada: true,
                      cupoMaximoOverride: true
                    }
                  },
                  grupoTareas: {
                    include: {
                      ministerio: {
                        select: { id: true, nombre: true, colorAcento: true }
                      },
                      tareas: {
                        where: { activa: true },
                        orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
                      }
                    }
                  }
                }
              }
            }
          },
          gruposTareas: {
            orderBy: { orden: "asc" },
            include: {
              grupoTareas: {
                include: {
                  ministerio: {
                    select: { id: true, nombre: true, colorAcento: true }
                  },
                  tareas: {
                    where: { activa: true },
                    orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
                  }
                }
              }
            }
          }
        }
      })
    ]);

    if (!reunion || reunion.iglesiaId !== iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    const turnosVisibles = await this.listarTurnosReunion(usuario, reunionId);

    // Unión ordenada de reunion_grupos_tareas + cronograma_grupos_tareas
    const gruposMap = new Map<
      string,
      (typeof reunion.gruposTareas)[number]["grupoTareas"]
    >();
    for (const rg of reunion.gruposTareas) {
      if (rg.grupoTareas.activo) gruposMap.set(rg.grupoTareas.id, rg.grupoTareas);
    }
    if (reunion.cronogramaOrigen) {
      for (const cg of reunion.cronogramaOrigen.gruposTareas) {
        if (cg.grupoTareas.activo && !gruposMap.has(cg.grupoTareas.id)) {
          gruposMap.set(cg.grupoTareas.id, cg.grupoTareas);
        }
      }
    }
    const gruposDefs = Array.from(gruposMap.values()).sort(
      (a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es")
    );

    const configsPorGrupo = new Map<
      string,
      Array<{
        tareaPlantillaId: string;
        habilitada: boolean;
        cupoMaximoOverride: number | null;
      }>
    >();
    if (reunion.cronogramaOrigen) {
      for (const cg of reunion.cronogramaOrigen.gruposTareas) {
        if (cg.tareasConfig && cg.tareasConfig.length > 0) {
          configsPorGrupo.set(cg.grupoTareasId, cg.tareasConfig);
        }
      }
    }

    const { grupos, turnosSinGrupo, cobertura } =
      this.ensamblarGruposYResumen({
        gruposDefs,
        turnosVisibles,
        ctx,
        configsPorGrupo
      });

    const fechaYmd = reunion.fechaOcurrenciaOriginal
      ? reunion.fechaOcurrenciaOriginal.toISOString().slice(0, 10)
      : formatearFechaYmdCordoba(reunion.fechaInicio);

    return {
      reunionAgendaId: reunion.id,
      cronogramaId: reunion.cronogramaOrigenId,
      fecha: fechaYmd,
      titulo: reunion.titulo,
      descripcion: reunion.descripcion,
      horaInicio: formatearHoraCordoba(reunion.fechaInicio),
      horaFin: reunion.fechaFin ? formatearHoraCordoba(reunion.fechaFin) : null,
      lugar:
        reunion.espacioComun?.nombre ||
        reunion.lugarLibre ||
        reunion.lugar ||
        "",
      espacioComunId: reunion.espacioComunId,
      tipo: reunion.tipo,
      estado: reunion.estado,
      soloTurnos: reunion.soloTurnos,
      motivoCambio: reunion.motivoCambio,
      esRutinaFija: Boolean(reunion.cronogramaOrigenId),
      ministerioId: reunion.ministerioId,
      ministerioNombre: reunion.ministerio?.nombre ?? null,
      puedeEditarReunion:
        ctx.esAdminPastoral ||
        Boolean(
          reunion.ministerioId &&
            ctx.ministeriosGestionIds.includes(reunion.ministerioId)
        ),
      puedeAdministrarGrupos: ctx.esAdminPastor,
      prevFechaOcurrencia: reunion.cronogramaOrigen
        ? buscarOcurrenciaAdyacente(fechaYmd, -1, reunion.cronogramaOrigen)
        : null,
      nextFechaOcurrencia: reunion.cronogramaOrigen
        ? buscarOcurrenciaAdyacente(fechaYmd, 1, reunion.cronogramaOrigen)
        : null,
      cobertura,
      grupos,
      turnosSinGrupo,
      notas: reunion.notas.map((n) => ({
        id: n.id,
        reunionId: n.reunionId,
        autorUsuarioId: n.autorUsuarioId,
        autorEmail: n.autorEmail,
        titulo: n.titulo,
        contenido: n.contenido,
        creadoEn: n.creadoEn.toISOString(),
        actualizadoEn: n.actualizadoEn.toISOString()
      })),
      canciones: (reunion.canciones ?? []).map((rc) => ({
        id: rc.id,
        reunionAgendaId: rc.reunionAgendaId,
        cancionId: rc.cancionId,
        orden: rc.orden,
        tonalidadFecha: rc.tonalidadFecha,
        notasEquipo: rc.notasEquipo,
        cancion: {
          id: rc.cancion.id,
          titulo: rc.cancion.titulo,
          artista: rc.cancion.artista,
          tonalidadBase: rc.cancion.tonalidadBase,
          bpm: rc.cancion.bpm,
          compas: rc.cancion.compas,
          formatoAcordes:
            rc.cancion.formatoAcordes === "CHORDPRO" ? "CHORDPRO" : "LINEAS",
          tieneAcordes: Boolean(
            rc.cancion.letraConAcordes &&
              rc.cancion.letraConAcordes.trim().length > 0
          ),
          urlYoutube: rc.cancion.urlYoutube,
          urlSpotify: rc.cancion.urlSpotify,
          etiquetas: rc.cancion.etiquetas
        }
      })),
      puedeEditarCancionero:
        ctx.esAdminPastoral ||
        (!ctx.actorEliminado &&
          !ctx.actorEnDisciplina &&
          (usuario.rol === "LIDER_MINISTERIO" ||
            ctx.ministeriosDelegadosTurnosIds.length > 0))
    };
  }

  public async materializarOcurrencia(
    usuario: AuthenticatedUser,
    cronogramaId: string,
    fechaYmd: string
  ): Promise<{ id: string; creada: boolean }> {
    const iglesiaId = usuario.iglesiaId!;
    const fechaUtc = fechaUtcDateDesdeYmd(fechaYmd);

    const existente = await this.prisma.reunionAgendaRecord.findFirst({
      where: {
        iglesiaId,
        cronogramaOrigenId: cronogramaId,
        fechaOcurrenciaOriginal: fechaUtc
      },
      select: { id: true }
    });
    if (existente) return { id: existente.id, creada: false };

    const cronograma = await this.prisma.cronogramaActividadRecord.findUnique({
      where: { id: cronogramaId },
      include: {
        gruposTareas: { orderBy: { orden: "asc" } }
      }
    });
    if (!cronograma || cronograma.iglesiaId !== iglesiaId) {
      throw new NotFoundException("La rutina fija solicitada no existe.");
    }

    const fechaInicio = new Date(`${fechaYmd}T${cronograma.horaInicio}:00-03:00`);
    const fechaFin = cronograma.horaFin
      ? new Date(`${fechaYmd}T${cronograma.horaFin}:00-03:00`)
      : new Date(
          fechaInicio.getTime() + (cronograma.duracionMinutos || 90) * 60_000
        );

    try {
      const creada = await this.prisma.$transaction(async (tx) => {
        const reu = await tx.reunionAgendaRecord.create({
          data: {
            iglesiaId,
            ministerioId: cronograma.ministerioId,
            cronogramaOrigenId: cronograma.id,
            fechaOcurrenciaOriginal: fechaUtc,
            tipo: cronograma.ministerioId
              ? "REUNION_EQUIPO"
              : "ACTIVIDAD_ESPECIAL",
            estado: "PROGRAMADA",
            titulo: cronograma.titulo,
            descripcion: cronograma.descripcion,
            fechaInicio,
            fechaFin,
            lugar: cronograma.lugar,
            espacioComunId: cronograma.espacioComunId,
            lugarLibre: cronograma.lugarLibre,
            visibilidad: cronograma.visibilidad,
            soloTurnos: true,
            creadoPorId: usuario.userId
          },
          select: { id: true }
        });

        if (cronograma.gruposTareas.length > 0) {
          await tx.reunionGrupoTareasRecord.createMany({
            data: cronograma.gruposTareas.map((gt) => ({
              reunionAgendaId: reu.id,
              grupoTareasId: gt.grupoTareasId,
              orden: gt.orden
            })),
            skipDuplicates: true
          });
        }
        return reu;
      });
      return { id: creada.id, creada: true };
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === "P2002") {
        const retry = await this.prisma.reunionAgendaRecord.findFirst({
          where: {
            iglesiaId,
            cronogramaOrigenId: cronogramaId,
            fechaOcurrenciaOriginal: fechaUtc
          },
          select: { id: true }
        });
        if (retry) return { id: retry.id, creada: false };
      }
      throw err;
    }
  }

  public async crearTurnoEnOcurrencia(
    usuario: AuthenticatedUser,
    dto: CrearTurnoOcurrenciaDto
  ): Promise<TurnoReunionItemDto> {
    const { id: reunionId } = await this.materializarOcurrencia(
      usuario,
      dto.cronogramaId,
      dto.fecha
    );
    return this.crearTurno(usuario, reunionId, {
      personaId: dto.personaId,
      rolTurno: dto.rolTurno,
      notas: dto.notas,
      grupoTareasId: dto.grupoTareasId,
      tareaPlantillaId: dto.tareaPlantillaId,
      ignorarConflictoHorario: dto.ignorarConflictoHorario
    });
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
    const [ctx, reunion] = await Promise.all([
      this.plantillasService.obtenerContextoPermisosTurnos(usuario),
      this.prisma.reunionAgendaRecord.findUnique({
        where: { id: reunionId },
        select: {
          id: true,
          iglesiaId: true,
          ministerioId: true,
          cronogramaOrigenId: true,
          titulo: true,
          fechaInicio: true,
          fechaFin: true
        }
      })
    ]);
    if (!reunion || reunion.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    // Validación de permisos: por grupoTareas.ministerioId si se envía grupoTareasId
    let grupoTareasId = dto.grupoTareasId ?? null;
    if (dto.tareaPlantillaId) {
      const tarea = await this.prisma.tareaTurnoPlantillaRecord.findUnique({
        where: { id: dto.tareaPlantillaId },
        select: {
          id: true,
          grupoTareasId: true,
          nombre: true,
          cupoMaximo: true,
          activa: true,
          grupoTareas: {
            select: { iglesiaId: true, ministerioId: true }
          }
        }
      });
      if (
        !tarea ||
        !tarea.activa ||
        tarea.grupoTareas.iglesiaId !== usuario.iglesiaId
      ) {
        throw new BadRequestException("La tarea indicada no existe o está inactiva.");
      }
      grupoTareasId = tarea.grupoTareasId;

      if (
        !PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: tarea.grupoTareas.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds,
          ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
        })
      ) {
        throw new ForbiddenException(
          "No tenés permisos para asignar turnos en este ministerio."
        );
      }

      // Resolver configuración específica de la rutina si aplica
      let cupoEfectivo = tarea.cupoMaximo;
      if (
        reunion.cronogramaOrigenId &&
        this.prisma.cronogramaGrupoTareasRecord?.findFirst
      ) {
        const sub = await this.prisma.cronogramaGrupoTareasRecord
          .findFirst({
            where: {
              cronogramaActividadId: reunion.cronogramaOrigenId,
              grupoTareasId: tarea.grupoTareasId
            },
            select: {
              tareasConfig: {
                where: { tareaPlantillaId: tarea.id },
                select: { habilitada: true, cupoMaximoOverride: true }
              }
            }
          })
          .catch(() => null);
        const cfg = sub?.tareasConfig?.[0];
        if (cfg && cfg.habilitada === false) {
          throw new BadRequestException(
            "Esta tarea está deshabilitada para esta rutina."
          );
        }
        if (cfg && cfg.cupoMaximoOverride !== null) {
          cupoEfectivo = cfg.cupoMaximoOverride;
        }
      }

      // Validar cupo máximo efectivo (ignorando turnos RECHAZADO)
      const existentesEnTarea =
        await this.prisma.asignacionTurnoReunionRecord.findMany({
          where: {
            reunionAgendaId: reunionId,
            tareaPlantillaId: tarea.id
          },
          select: { estado: true }
        });
      const resCupo = validarCupoTareaTurno({
        cupoMaximo: cupoEfectivo,
        asignacionesEnTarea: existentesEnTarea
      });
      if (!resCupo.permitido) {
        throw new BadRequestException(resCupo.motivo);
      }
    } else if (grupoTareasId) {
      const grupo = await this.prisma.grupoTareasTurnoRecord.findUnique({
        where: { id: grupoTareasId },
        select: { id: true, iglesiaId: true, ministerioId: true, activo: true }
      });
      if (!grupo || !grupo.activo || grupo.iglesiaId !== usuario.iglesiaId) {
        throw new BadRequestException("El grupo de tareas indicado no existe.");
      }
      if (
        !PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: grupo.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds,
          ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
        })
      ) {
        throw new ForbiddenException(
          "No tenés permisos para asignar turnos en este ministerio."
        );
      }
    } else {
      await this.verificarPermisoGestionReunion(ctx, reunion);
    }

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
          grupoTareasId,
          tareaPlantillaId: dto.tareaPlantillaId ?? null,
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
          url: `/agenda/reuniones/${reunion.id}`,
          categoria: "tareasAsignadas"
        })
        .catch(() => undefined);
    }

    if (persona.usuario?.id && this.notificacionesUsuarioService) {
      void this.notificacionesUsuarioService
        .notificarTurnoAsignado({
          iglesiaId: usuario.iglesiaId!,
          destinatarioUsuarioId: persona.usuario.id,
          emisorUsuarioId: usuario.userId,
          rolTurno: dto.rolTurno,
          reunionAgendaId: reunion.id,
          reunionTitulo: reunion.titulo,
          fechaInicio: reunion.fechaInicio,
          turnoId: creado.id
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
    reunionId: string,
    grupoTareasId?: string | null
  ): Promise<CopiarTurnosResultadoDto> {
    const [ctx, reunion] = await Promise.all([
      this.plantillasService.obtenerContextoPermisosTurnos(usuario),
      this.prisma.reunionAgendaRecord.findUnique({
        where: { id: reunionId },
        select: {
          id: true,
          iglesiaId: true,
          ministerioId: true,
          cronogramaOrigenId: true,
          titulo: true,
          fechaInicio: true,
          fechaFin: true
        }
      })
    ]);
    if (!reunion || reunion.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    if (grupoTareasId) {
      const grupo = await this.prisma.grupoTareasTurnoRecord.findUnique({
        where: { id: grupoTareasId },
        select: { id: true, iglesiaId: true, ministerioId: true }
      });
      if (!grupo || grupo.iglesiaId !== usuario.iglesiaId) {
        throw new NotFoundException("El grupo de tareas indicado no existe.");
      }
      if (
        !PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: grupo.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds,
          ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
        })
      ) {
        throw new ForbiddenException(
          "No tenés permisos para copiar los turnos de este grupo."
        );
      }
    } else {
      await this.verificarPermisoGestionReunion(ctx, reunion);
    }

    const origen = await this.prisma.reunionAgendaRecord.findFirst({
      where: {
        iglesiaId: usuario.iglesiaId!,
        ...(reunion.cronogramaOrigenId
          ? { cronogramaOrigenId: reunion.cronogramaOrigenId }
          : { ministerioId: reunion.ministerioId }),
        id: { not: reunion.id },
        fechaInicio: { lt: reunion.fechaInicio },
        asignacionesTurno: {
          some: grupoTareasId ? { grupoTareasId } : {}
        }
      },
      orderBy: { fechaInicio: "desc" },
      select: {
        id: true,
        titulo: true,
        asignacionesTurno: {
          where: grupoTareasId ? { grupoTareasId } : undefined,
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
        select: {
          personaId: true,
          rolTurno: true,
          tareaPlantillaId: true,
          estado: true
        }
      });
    const keysExistentes = new Set(
      existentesEnDestino.map((e) => `${e.personaId}::${e.rolTurno}`)
    );

    // Cargar restricciones de rutina actual (tareas deshabilitadas y cupoEfectivo)
    const tareasDeshabilitadasSet = new Set<string>();
    const cupoEfectivoPorTarea = new Map<string, number | null>();
    if (
      reunion.cronogramaOrigenId &&
      this.prisma.cronogramaGrupoTareasRecord?.findMany
    ) {
      const subs = await this.prisma.cronogramaGrupoTareasRecord
        .findMany({
          where: {
            cronogramaActividadId: reunion.cronogramaOrigenId,
            ...(grupoTareasId ? { grupoTareasId } : {})
          },
          include: {
            tareasConfig: {
              select: {
                tareaPlantillaId: true,
                habilitada: true,
                cupoMaximoOverride: true
              }
            },
            grupoTareas: {
              select: {
                tareas: {
                  select: { id: true, cupoMaximo: true, activa: true }
                }
              }
            }
          }
        })
        .catch(() => []);

      for (const s of subs) {
        const cfgMap = new Map(
          (s.tareasConfig ?? []).map((c) => [c.tareaPlantillaId, c])
        );
        for (const t of s.grupoTareas.tareas) {
          const cfg = cfgMap.get(t.id);
          if (!t.activa || (cfg && cfg.habilitada === false)) {
            tareasDeshabilitadasSet.add(t.id);
          } else {
            cupoEfectivoPorTarea.set(
              t.id,
              cfg && cfg.cupoMaximoOverride !== null
                ? cfg.cupoMaximoOverride
                : t.cupoMaximo
            );
          }
        }
      }
    }

    const ocupadosPorTarea = new Map<string, number>();
    for (const e of existentesEnDestino) {
      if (e.tareaPlantillaId && e.estado !== "RECHAZADO") {
        ocupadosPorTarea.set(
          e.tareaPlantillaId,
          (ocupadosPorTarea.get(e.tareaPlantillaId) ?? 0) + 1
        );
      }
    }

    let copiados = 0;
    let omitidos = 0;
    let conflictosDetectados = 0;

    const aCrear: Array<{
      personaId: string;
      grupoTareasId: string | null;
      tareaPlantillaId: string | null;
      rolTurno: string;
      notas: string | null;
    }> = [];

    for (const asig of origen.asignacionesTurno) {
      const eleg = DetectorConflictoTurnoStrategy.evaluarElegibilidadPersona({
        eliminado: asig.persona.eliminado,
        enDisciplina: asig.persona.enDisciplina
      });
      const key = `${asig.personaId}::${asig.rolTurno}`;
      if (
        !eleg.elegible ||
        keysExistentes.has(key) ||
        (asig.tareaPlantillaId &&
          tareasDeshabilitadasSet.has(asig.tareaPlantillaId))
      ) {
        omitidos += 1;
        continue;
      }
      if (
        asig.tareaPlantillaId &&
        cupoEfectivoPorTarea.has(asig.tareaPlantillaId)
      ) {
        const cupoMax = cupoEfectivoPorTarea.get(asig.tareaPlantillaId) ?? null;
        const actuales = ocupadosPorTarea.get(asig.tareaPlantillaId) ?? 0;
        if (cupoMax !== null && actuales >= cupoMax) {
          omitidos += 1;
          continue;
        }
        ocupadosPorTarea.set(asig.tareaPlantillaId, actuales + 1);
      }
      keysExistentes.add(key);
      aCrear.push({
        personaId: asig.personaId,
        grupoTareasId: asig.grupoTareasId ?? null,
        tareaPlantillaId: asig.tareaPlantillaId ?? null,
        rolTurno: asig.rolTurno,
        notas: asig.notas
      });
    }

    if (aCrear.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        for (const item of aCrear) {
          await tx.asignacionTurnoReunionRecord.create({
            data: {
              iglesiaId: usuario.iglesiaId!,
              reunionAgendaId: reunion.id,
              personaId: item.personaId,
              grupoTareasId: item.grupoTareasId,
              tareaPlantillaId: item.tareaPlantillaId,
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
    const [ctx, reunion, turno] = await Promise.all([
      this.plantillasService.obtenerContextoPermisosTurnos(usuario),
      this.prisma.reunionAgendaRecord.findUnique({
        where: { id: reunionId },
        select: { id: true, iglesiaId: true, ministerioId: true, titulo: true }
      }),
      this.prisma.asignacionTurnoReunionRecord.findUnique({
        where: { id: turnoId },
        select: {
          id: true,
          reunionAgendaId: true,
          iglesiaId: true,
          rolTurno: true,
          grupoTareas: { select: { ministerioId: true } }
        }
      })
    ]);

    if (!reunion || reunion.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    if (
      !turno ||
      turno.reunionAgendaId !== reunionId ||
      turno.iglesiaId !== usuario.iglesiaId
    ) {
      throw new NotFoundException("El turno no existe en esta reunión.");
    }

    if (turno.grupoTareas) {
      if (
        !PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: turno.grupoTareas.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds,
          ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
        })
      ) {
        throw new ForbiddenException(
          "No tenés permisos para quitar turnos de este ministerio."
        );
      }
    } else {
      await this.verificarPermisoGestionReunion(ctx, reunion);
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

  public async agregarGrupoAReunion(
    usuario: AuthenticatedUser,
    reunionId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    const ctx =
      await this.plantillasService.obtenerContextoPermisosTurnos(usuario);
    if (!ctx.esAdminPastor) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede sumar grupos de tareas a una fecha."
      );
    }
    await this.prisma.reunionGrupoTareasRecord.upsert({
      where: {
        reunionAgendaId_grupoTareasId: {
          reunionAgendaId: reunionId,
          grupoTareasId: grupoId
        }
      },
      create: { reunionAgendaId: reunionId, grupoTareasId: grupoId, orden: 99 },
      update: {}
    });
    return { ok: true };
  }

  public async quitarGrupoDeReunion(
    usuario: AuthenticatedUser,
    reunionId: string,
    grupoId: string
  ): Promise<{ ok: true }> {
    const ctx =
      await this.plantillasService.obtenerContextoPermisosTurnos(usuario);
    if (!ctx.esAdminPastor) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede quitar grupos de tareas de una fecha."
      );
    }
    await this.prisma.reunionGrupoTareasRecord.deleteMany({
      where: { reunionAgendaId: reunionId, grupoTareasId: grupoId }
    });
    return { ok: true };
  }

  public async listarMisTurnos(
    usuario: AuthenticatedUser
  ): Promise<MiProximoTurnoItemDto[]> {
    if (!usuario.personaId || !usuario.iglesiaId) {
      return [];
    }

    if (typeof this.prisma.personaRecord?.findUnique === "function") {
      const persona = await this.prisma.personaRecord.findUnique({
        where: { id: usuario.personaId },
        select: { eliminado: true, enDisciplina: true }
      });
      if (!persona || persona.eliminado || persona.enDisciplina) {
        return [];
      }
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

    if (dto.estado === "RECHAZADO") {
      const nombre = `${turno.persona.nombre} ${turno.persona.apellido}`.trim();
      const fecha = formatearFechaHoraCorta(turno.reunionAgenda.fechaInicio);
      if (this.pushService) {
        void this.pushService
          .enviarAUsuario(turno.asignadoPorUsuarioId, {
            title: "Turno necesita reemplazo",
            body: `${nombre} no podrá cubrir ${turno.rolTurno} en ${turno.reunionAgenda.titulo} (${fecha}). Necesita reemplazo.`,
            url: `/agenda/reuniones/${turno.reunionAgendaId}`,
            categoria: "reunionesMinisterio"
          })
          .catch(() => undefined);
      }
      if (this.notificacionesUsuarioService) {
        void this.notificacionesUsuarioService
          .notificarTurnoRechazado({
            iglesiaId: usuario.iglesiaId!,
            destinatarioUsuarioId: turno.asignadoPorUsuarioId,
            emisorUsuarioId: usuario.userId,
            personaNombre: nombre,
            rolTurno: turno.rolTurno,
            reunionAgendaId: turno.reunionAgendaId,
            reunionTitulo: turno.reunionAgenda.titulo,
            fechaInicio: turno.reunionAgenda.fechaInicio,
            motivoRechazo: dto.motivoRechazo ?? null,
            turnoId: turno.id
          })
          .catch(() => undefined);
      }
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

  public async obtenerTurnosResumenMinisterio(
    usuario: AuthenticatedUser,
    ministerioId: string,
    params?: { desde?: string; hasta?: string }
  ): Promise<MinisterioTurnosResumenResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const hoyYmd = formatearFechaYmdCordoba(new Date());
    const desdeYmd = params?.desde?.trim() || hoyYmd;
    const desdeParsed = FechaYmdSchema.safeParse(desdeYmd);
    if (!desdeParsed.success) {
      throw new BadRequestException("El parámetro 'desde' debe tener formato AAAA-MM-DD.");
    }

    let hastaYmd = params?.hasta?.trim() || "";
    if (!hastaYmd) {
      const base = parsearYmdLocal(desdeParsed.data);
      base.setDate(base.getDate() + 42);
      hastaYmd = formatearYmdLocal(base);
    }
    const hastaParsed = FechaYmdSchema.safeParse(hastaYmd);
    if (!hastaParsed.success) {
      throw new BadRequestException("El parámetro 'hasta' debe tener formato AAAA-MM-DD.");
    }

    const desdeDate = parsearYmdLocal(desdeParsed.data);
    const hastaDate = parsearYmdLocal(hastaParsed.data);
    const diffDias = Math.round(
      (hastaDate.getTime() - desdeDate.getTime()) / (24 * 60 * 60 * 1000)
    );
    if (diffDias < 0) {
      throw new BadRequestException(
        "La fecha 'hasta' no puede ser anterior a 'desde'."
      );
    }
    if (diffDias > 120) {
      throw new BadRequestException(
        "El rango máximo permitido para el resumen de turnos es de 120 días."
      );
    }

    const ctx =
      await this.plantillasService.obtenerContextoPermisosTurnos(usuario);

    if (this.permisosMinisterioService) {
      const alcance =
        await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
      if (!alcance.puedeVer(ministerioId)) {
        throw new ForbiddenException(
          "No tenés acceso al portal de este ministerio."
        );
      }
    } else if (
      !ctx.esAdminPastoral &&
      !ctx.ministeriosGestionIds.includes(ministerioId) &&
      !ctx.ministeriosDelegadosTurnosIds.includes(ministerioId)
    ) {
      throw new ForbiddenException(
        "No tenés acceso al portal de este ministerio."
      );
    }

    const puedeGestionarTurnos =
      PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo({
        esAdminPastoral: ctx.esAdminPastoral,
        actorEliminado: ctx.actorEliminado,
        actorEnDisciplina: ctx.actorEnDisciplina,
        grupoMinisterioId: ministerioId,
        ministeriosGestionIds: ctx.ministeriosGestionIds,
        ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
      });

    const rangoSqlIni = new Date(
      desdeDate.getFullYear(),
      desdeDate.getMonth(),
      desdeDate.getDate() - 1,
      0,
      0,
      0
    );
    const rangoSqlFin = new Date(
      hastaDate.getFullYear(),
      hastaDate.getMonth(),
      hastaDate.getDate() + 1,
      23,
      59,
      59
    );

    const [gruposMinisterio, integrantesRows, recesosRows, reunionesRows] =
      await Promise.all([
        this.prisma.grupoTareasTurnoRecord.findMany({
          where: { iglesiaId, ministerioId, activo: true },
          include: {
            ministerio: {
              select: { id: true, nombre: true, colorAcento: true }
            },
            tareas: {
              where: { activa: true },
              orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
            },
            cronogramas: {
              include: {
                tareasConfig: {
                  select: {
                    tareaPlantillaId: true,
                    habilitada: true,
                    cupoMaximoOverride: true
                  }
                },
                cronogramaActividad: {
                  include: {
                    espacioComun: { select: { nombre: true } }
                  }
                }
              }
            }
          },
          orderBy: [{ orden: "asc" }, { nombre: "asc" }]
        }),
        this.prisma.asignacionMinisterioRecord?.findMany
          ? this.prisma.asignacionMinisterioRecord
              .findMany({
                where: {
                  ministerioId,
                  activa: true,
                  suspendidaPorDisciplina: false,
                  persona: { eliminado: false, enDisciplina: false }
                },
                include: {
                  persona: {
                    select: {
                      id: true,
                      nombre: true,
                      apellido: true,
                      eliminado: true,
                      enDisciplina: true
                    }
                  }
                }
              })
              .catch(() => [])
          : Promise.resolve([]),
        this.prisma.periodoRecesoRecord?.findMany
          ? this.prisma.periodoRecesoRecord
              .findMany({
                where: {
                  iglesiaId,
                  fechaInicio: { lte: fechaUtcDateDesdeYmd(hastaParsed.data) },
                  fechaFin: { gte: fechaUtcDateDesdeYmd(desdeParsed.data) }
                },
                select: {
                  ministerioId: true,
                  celulaId: true,
                  fechaInicio: true,
                  fechaFin: true
                }
              })
              .catch(() => [])
          : Promise.resolve([]),
        this.prisma.reunionAgendaRecord.findMany({
          where: {
            iglesiaId,
            estado: { not: "CANCELADA" },
            fechaInicio: { gte: rangoSqlIni, lte: rangoSqlFin }
          },
          include: {
            espacioComun: { select: { nombre: true } },
            gruposTareas: {
              select: { grupoTareasId: true }
            },
            asignacionesTurno: {
              include: {
                persona: {
                  select: {
                    id: true,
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
            }
          },
          orderBy: { fechaInicio: "asc" }
        })
      ]);

    const grupoIdsSet = new Set(gruposMinisterio.map((g) => g.id));
    const gruposMap = new Map(gruposMinisterio.map((g) => [g.id, g]));

    // Índice de suspensiones globales, excepciones y reuniones materializadas
    const suspensionesGlobales = reunionesRows.filter(
      (r) => r.tipo === "SUSPENSION_GLOBAL"
    );
    const excepcionPorClave = new Map<string, (typeof reunionesRows)[number]>();
    const materializadaPorClave = new Map<
      string,
      (typeof reunionesRows)[number]
    >();
    for (const r of reunionesRows) {
      if (r.cronogramaOrigenId && r.fechaOcurrenciaOriginal) {
        const key = `${r.cronogramaOrigenId}:${r.fechaOcurrenciaOriginal.toISOString().slice(0, 10)}`;
        if (r.soloTurnos) {
          materializadaPorClave.set(key, r);
        } else {
          excepcionPorClave.set(key, r);
        }
      }
    }

    const estaEnReceso = (fechaStr: string, cronMinId: string | null) =>
      recesosRows.some((pr) => {
        const ini = pr.fechaInicio.toISOString().slice(0, 10);
        const fin = pr.fechaFin.toISOString().slice(0, 10);
        if (fechaStr < ini || fechaStr > fin) return false;
        if (pr.ministerioId === null && pr.celulaId === null) return true;
        return Boolean(cronMinId && pr.ministerioId === cronMinId);
      });

    const estaSuspendidaGlobal = (fechaStr: string) =>
      suspensionesGlobales.some((sg) => {
        const ini = formatearFechaYmdCordoba(sg.fechaInicio);
        const fin = sg.fechaFin ? formatearFechaYmdCordoba(sg.fechaFin) : ini;
        return fechaStr >= ini && fechaStr <= fin;
      });

    // Agrupar cronogramas únicos suscriptos por grupos de este ministerio
    interface CronSubMeta {
      cronograma: (typeof gruposMinisterio)[number]["cronogramas"][number]["cronogramaActividad"];
      subs: Array<{
        grupoId: string;
        tareasConfig: Array<{
          tareaPlantillaId: string;
          habilitada: boolean;
          cupoMaximoOverride: number | null;
        }>;
      }>;
    }
    const cronogramasMap = new Map<string, CronSubMeta>();
    for (const g of gruposMinisterio) {
      for (const cg of g.cronogramas ?? []) {
        const cron = cg.cronogramaActividad;
        if (!cron || !cron.activo || cron.iglesiaId !== iglesiaId) continue;
        const entry = cronogramasMap.get(cron.id) ?? {
          cronograma: cron,
          subs: []
        };
        entry.subs.push({
          grupoId: g.id,
          tareasConfig: cg.tareasConfig ?? []
        });
        cronogramasMap.set(cron.id, entry);
      }
    }

    const mapTurnoVisible = async (
      row: (typeof reunionesRows)[number]["asignacionesTurno"][number]
    ): Promise<TurnoReunionItemDto> => this.mapTurnoDto(row);

    const eventos: EventoTurnosMinisterioResumenDto[] = [];
    const reunionesIncluidasIds = new Set<string>();

    // Helper para armar grupos efectivos de un evento
    const buildGruposEvento = async (paramsEv: {
      subs: Array<{
        grupoId: string;
        tareasConfig: Array<{
          tareaPlantillaId: string;
          habilitada: boolean;
          cupoMaximoOverride: number | null;
        }>;
      }>;
      reunion?: (typeof reunionesRows)[number] | null;
    }) => {
      const turnosVisiblesRaw = (paramsEv.reunion?.asignacionesTurno ?? []).filter(
        (a) => !a.persona.eliminado && !a.persona.enDisciplina
      );
      const turnosVisibles = await Promise.all(
        turnosVisiblesRaw.map((a) => mapTurnoVisible(a))
      );

      const gruposEv: GrupoResumenMinisterioEventoDto[] = [];
      let puestosCubiertos = 0;
      let puestosTotales: number | null = 0;
      let confirmados = 0;
      let pendientes = 0;
      let rechazados = 0;

      const handledTurnoIds = new Set<string>();

      for (const sub of paramsEv.subs) {
        const g = gruposMap.get(sub.grupoId);
        if (!g) continue;
        const tareasBaseMap = new Map(g.tareas.map((t) => [t.id, t]));
        const efectivas = resolverTareasEfectivasParaRutina(
          g.tareas,
          sub.tareasConfig
        );
        const efectivasIds = new Set(efectivas.map((t) => t.id));
        const turnosGrupo = turnosVisibles.filter(
          (t) => t.grupoTareasId === g.id
        );

        const tareasOut: TareaEfectivaResumenMinisterioDto[] = [];
        for (const tp of efectivas) {
          const asigs = turnosGrupo.filter((t) => t.tareaPlantillaId === tp.id);
          for (const a of asigs) handledTurnoIds.add(a.id);
          const oc = asigs.filter((a) => a.estado !== "RECHAZADO").length;
          puestosCubiertos += oc;
          confirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
          pendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
          rechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
          if (tp.cupoMaximo === null) {
            puestosTotales = null;
          } else if (puestosTotales !== null) {
            puestosTotales += tp.cupoMaximo;
          }
          tareasOut.push({
            tareaPlantillaId: tp.id,
            nombre: tp.nombre,
            cupoEfectivo: tp.cupoMaximo,
            cupoModificado: tp.cupoModificado,
            esPuntual: false,
            fueraDeRutinaActual: false,
            asignaciones: asigs
          });
        }

        // Turnos históricos en tareas luego deshabilitadas para esta rutina
        const histMap = new Map<string, TurnoReunionItemDto[]>();
        const puntMap = new Map<string, TurnoReunionItemDto[]>();
        for (const t of turnosGrupo) {
          if (t.tareaPlantillaId && efectivasIds.has(t.tareaPlantillaId)) {
            continue;
          }
          handledTurnoIds.add(t.id);
          if (t.tareaPlantillaId && tareasBaseMap.has(t.tareaPlantillaId)) {
            const arr = histMap.get(t.tareaPlantillaId) ?? [];
            arr.push(t);
            histMap.set(t.tareaPlantillaId, arr);
          } else {
            const arr = puntMap.get(t.rolTurno) ?? [];
            arr.push(t);
            puntMap.set(t.rolTurno, arr);
          }
        }
        for (const [tareaId, asigs] of histMap.entries()) {
          puestosCubiertos += asigs.filter((a) => a.estado !== "RECHAZADO").length;
          confirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
          pendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
          rechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
          tareasOut.push({
            tareaPlantillaId: tareaId,
            nombre: tareasBaseMap.get(tareaId)?.nombre ?? asigs[0]?.rolTurno ?? "Tarea histórica",
            cupoEfectivo: 0,
            esPuntual: false,
            fueraDeRutinaActual: true,
            asignaciones: asigs
          });
        }
        for (const [rolNombre, asigs] of puntMap.entries()) {
          puestosCubiertos += asigs.filter((a) => a.estado !== "RECHAZADO").length;
          confirmados += asigs.filter((a) => a.estado === "CONFIRMADO").length;
          pendientes += asigs.filter((a) => a.estado === "PENDIENTE").length;
          rechazados += asigs.filter((a) => a.estado === "RECHAZADO").length;
          tareasOut.push({
            tareaPlantillaId: null,
            nombre: rolNombre,
            cupoEfectivo: null,
            esPuntual: true,
            asignaciones: asigs
          });
        }

        gruposEv.push({
          grupoTareasId: g.id,
          nombre: g.nombre,
          colorHex: g.colorHex ?? g.ministerio?.colorAcento ?? null,
          tareasEfectivas: tareasOut
        });
      }

      // Si es una reunión propia del ministerio y tiene turnos sueltos sin grupo
      if (paramsEv.reunion?.ministerioId === ministerioId) {
        const sueltos = turnosVisibles.filter(
          (t) =>
            !handledTurnoIds.has(t.id) &&
            (!t.grupoTareasId || grupoIdsSet.has(t.grupoTareasId))
        );
        if (sueltos.length > 0) {
          const porRol = new Map<string, TurnoReunionItemDto[]>();
          for (const t of sueltos) {
            const arr = porRol.get(t.rolTurno) ?? [];
            arr.push(t);
            porRol.set(t.rolTurno, arr);
            if (t.estado !== "RECHAZADO") puestosCubiertos += 1;
            if (t.estado === "CONFIRMADO") confirmados += 1;
            if (t.estado === "PENDIENTE") pendientes += 1;
            if (t.estado === "RECHAZADO") rechazados += 1;
          }
          gruposEv.push({
            grupoTareasId: "sin-grupo",
            nombre: "Turnos del evento",
            colorHex: null,
            tareasEfectivas: Array.from(porRol.entries()).map(
              ([rolNombre, asigs]) => ({
                tareaPlantillaId: null,
                nombre: rolNombre,
                cupoEfectivo: null,
                esPuntual: true,
                asignaciones: asigs
              })
            )
          });
        }
      }

      return {
        grupos: gruposEv,
        puestosCubiertos,
        puestosTotales,
        confirmados,
        pendientes,
        rechazados
      };
    };

    // 1. Expandir rutinas fijas día a día dentro de [desdeDate..hastaDate]
    const cursor = new Date(
      desdeDate.getFullYear(),
      desdeDate.getMonth(),
      desdeDate.getDate()
    );
    while (cursor <= hastaDate) {
      const fechaYmd = formatearYmdLocal(cursor);
      const suspGlobal = estaSuspendidaGlobal(fechaYmd);

      for (const entry of cronogramasMap.values()) {
        const cron = entry.cronograma;
        if (!coincideFechaConCronograma(cursor, cron)) continue;
        if (estaEnReceso(fechaYmd, cron.ministerioId)) continue;
        if (cron.ministerioId !== null && suspGlobal) continue;

        const keyCron = `${cron.id}:${fechaYmd}`;
        const exc = excepcionPorClave.get(keyCron);
        if (exc && (exc.tipo === "SUSPENSION" || exc.tipo === "REPROGRAMACION")) {
          continue;
        }

        const mat = materializadaPorClave.get(keyCron) ?? exc ?? null;
        if (mat) reunionesIncluidasIds.add(mat.id);

        const horaFinDefault =
          cron.horaFin ??
          (() => {
            const [h, m] = cron.horaInicio.split(":").map(Number);
            const total = (h ?? 0) * 60 + (m ?? 0) + (cron.duracionMinutos || 90);
            return `${String(Math.floor((total % 1440) / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
          })();

        const agg = await buildGruposEvento({
          subs: entry.subs,
          reunion: mat
        });

        eventos.push({
          key: `cron:${cron.id}:${fechaYmd}`,
          reunionAgendaId: mat?.id ?? null,
          cronogramaActividadId: cron.id,
          fecha: fechaYmd,
          horaInicio: mat ? formatearHoraCordoba(mat.fechaInicio) : cron.horaInicio,
          horaFin: mat
            ? mat.fechaFin
              ? formatearHoraCordoba(mat.fechaFin)
              : null
            : horaFinDefault,
          titulo: mat?.titulo ?? cron.titulo,
          lugar:
            mat?.espacioComun?.nombre ||
            mat?.lugarLibre ||
            mat?.lugar ||
            cron.espacioComun?.nombre ||
            cron.lugarLibre ||
            cron.lugar ||
            "",
          esRutinaFija: true,
          ...agg
        });
      }

      cursor.setDate(cursor.getDate() + 1);
    }

    // 2. Reuniones especiales / de equipo propias del ministerio o con grupos del ministerio
    for (const reu of reunionesRows) {
      if (reunionesIncluidasIds.has(reu.id)) continue;
      if (reu.tipo === "SUSPENSION_GLOBAL" || reu.tipo === "SUSPENSION") continue;

      const fechaYmd = reu.fechaOcurrenciaOriginal
        ? reu.fechaOcurrenciaOriginal.toISOString().slice(0, 10)
        : formatearFechaYmdCordoba(reu.fechaInicio);
      if (fechaYmd < desdeParsed.data || fechaYmd > hastaParsed.data) continue;

      const gruposDelMinEnReu = new Set<string>();
      for (const rg of reu.gruposTareas ?? []) {
        if (grupoIdsSet.has(rg.grupoTareasId)) {
          gruposDelMinEnReu.add(rg.grupoTareasId);
        }
      }
      for (const a of reu.asignacionesTurno) {
        if (a.grupoTareasId && grupoIdsSet.has(a.grupoTareasId)) {
          gruposDelMinEnReu.add(a.grupoTareasId);
        }
      }

      const esPropiaMinisterio = reu.ministerioId === ministerioId;
      if (!esPropiaMinisterio && gruposDelMinEnReu.size === 0) continue;

      const subs = Array.from(gruposDelMinEnReu).map((grupoId) => ({
        grupoId,
        tareasConfig: reu.cronogramaOrigenId
          ? (cronogramasMap
              .get(reu.cronogramaOrigenId)
              ?.subs.find((s) => s.grupoId === grupoId)?.tareasConfig ?? [])
          : []
      }));

      const agg = await buildGruposEvento({ subs, reunion: reu });
      eventos.push({
        key: `reu:${reu.id}`,
        reunionAgendaId: reu.id,
        cronogramaActividadId: reu.cronogramaOrigenId,
        fecha: fechaYmd,
        horaInicio: formatearHoraCordoba(reu.fechaInicio),
        horaFin: reu.fechaFin ? formatearHoraCordoba(reu.fechaFin) : null,
        titulo: reu.titulo,
        lugar: reu.espacioComun?.nombre || reu.lugarLibre || reu.lugar || "",
        esRutinaFija: Boolean(reu.cronogramaOrigenId),
        ...agg
      });
    }

    eventos.sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
      return a.horaInicio.localeCompare(b.horaInicio);
    });

    // 3. Agregación Carga por Persona (incluyendo integrantes con 0 turnos, excluyendo enDisciplina/eliminado)
    const cargaMap = new Map<string, CargaPersonaMinisterioResumenDto>();
    for (const asig of integrantesRows) {
      if (asig.persona.eliminado || asig.persona.enDisciplina) continue;
      const nombreCompleto =
        `${asig.persona.nombre} ${asig.persona.apellido}`.trim();
      cargaMap.set(asig.persona.id, {
        personaId: asig.persona.id,
        nombreCompleto,
        esIntegranteMinisterio: true,
        totalTurnos: 0,
        confirmados: 0,
        pendientes: 0,
        rechazados: 0,
        detalle: []
      });
    }

    for (const ev of eventos) {
      for (const grp of ev.grupos) {
        for (const t of grp.tareasEfectivas) {
          for (const a of t.asignaciones) {
            const existing = cargaMap.get(a.personaId) ?? {
              personaId: a.personaId,
              nombreCompleto: a.nombreCompleto,
              esIntegranteMinisterio: false,
              totalTurnos: 0,
              confirmados: 0,
              pendientes: 0,
              rechazados: 0,
              detalle: []
            };
            existing.totalTurnos += 1;
            if (a.estado === "CONFIRMADO") existing.confirmados += 1;
            if (a.estado === "PENDIENTE") existing.pendientes += 1;
            if (a.estado === "RECHAZADO") existing.rechazados += 1;
            existing.detalle.push({
              turnoId: a.id,
              fecha: ev.fecha,
              horaInicio: ev.horaInicio,
              eventoTitulo: ev.titulo,
              grupoNombre: grp.nombre,
              rolTurno: a.rolTurno,
              estado: a.estado,
              reunionAgendaId: ev.reunionAgendaId,
              cronogramaActividadId: ev.cronogramaActividadId
            });
            cargaMap.set(a.personaId, existing);
          }
        }
      }
    }

    const cargaPorPersona = Array.from(cargaMap.values()).sort((a, b) => {
      if (b.totalTurnos !== a.totalTurnos) return b.totalTurnos - a.totalTurnos;
      return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
    });

    return {
      ministerioId,
      desde: desdeParsed.data,
      hasta: hastaParsed.data,
      puedeGestionarTurnos,
      tieneGruposConfigurados: gruposMinisterio.length > 0,
      gruposDisponibles: gruposMinisterio.map((g) => ({
        id: g.id,
        nombre: g.nombre,
        colorHex: g.colorHex ?? g.ministerio?.colorAcento ?? null,
        cantidadTareas: g.tareas.length
      })),
      eventos,
      cargaPorPersona
    };
  }
}
