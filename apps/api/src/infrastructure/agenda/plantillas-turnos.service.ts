import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import {
  ActualizarGrupoTareasTurnoDto,
  ActualizarTareaTurnoPlantillaDto,
  ConfigurarTareasRutinaDto,
  CrearGrupoTareasTurnoDto,
  CrearTareaTurnoPlantillaDto,
  GrupoTareasTurnoDto,
  RolSistema,
  TareaRutinaConfigItemDto,
  TareaTurnoPlantillaDto
} from "@sami/contracts";
import { PermisoGestionTurnoPolicy } from "@sami/domain";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PrismaService } from "../prisma/prisma.service";

export interface ContextoPermisosTurnos {
  esAdminPastor: boolean;
  esAdminPastoral: boolean;
  actorEliminado: boolean;
  actorEnDisciplina: boolean;
  ministeriosGestionIds: string[];
  ministeriosDelegadosTurnosIds: string[];
}

@Injectable()
export class PlantillasTurnosService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  public async obtenerContextoPermisosTurnos(
    usuario: AuthenticatedUser
  ): Promise<ContextoPermisosTurnos> {
    const esAdminPastor =
      usuario.rol === RolSistema.ADMIN_PASTOR || usuario.esSuperAdmin === true;
    const esAdminPastoral =
      esAdminPastor ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;

    if (esAdminPastoral) {
      return {
        esAdminPastor,
        esAdminPastoral: true,
        actorEliminado: false,
        actorEnDisciplina: false,
        ministeriosGestionIds: [],
        ministeriosDelegadosTurnosIds: []
      };
    }

    const [alcance, personaRow, delegaciones] = await Promise.all([
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      usuario.personaId && this.prisma.personaRecord?.findUnique
        ? this.prisma.personaRecord
            .findUnique({
              where: { id: usuario.personaId },
              select: { eliminado: true, enDisciplina: true }
            })
            .catch(() => null)
        : Promise.resolve(null),
      usuario.personaId && this.prisma.asignacionMinisterioRecord?.findMany
        ? this.prisma.asignacionMinisterioRecord
            .findMany({
              where: {
                personaId: usuario.personaId,
                activa: true,
                suspendidaPorDisciplina: false,
                puedeGestionarTurnos: true
              },
              select: { ministerioId: true }
            })
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const ministeriosGestionIds = alcance.idsPermitidos.filter((id) =>
      alcance.puedeGestionar(id)
    );
    const ministeriosDelegadosTurnosIds = Array.from(
      new Set(delegaciones.map((d) => d.ministerioId))
    );

    return {
      esAdminPastor: false,
      esAdminPastoral: false,
      actorEliminado: Boolean(personaRow?.eliminado),
      actorEnDisciplina: Boolean(personaRow?.enDisciplina),
      ministeriosGestionIds,
      ministeriosDelegadosTurnosIds
    };
  }

  private mapTarea(t: {
    id: string;
    grupoTareasId: string;
    nombre: string;
    cupoMaximo: number | null;
    orden: number;
    activa: boolean;
  }): TareaTurnoPlantillaDto {
    return {
      id: t.id,
      grupoTareasId: t.grupoTareasId,
      nombre: t.nombre,
      cupoMaximo: t.cupoMaximo,
      orden: t.orden,
      activa: t.activa
    };
  }

  private mapGrupo(
    g: {
      id: string;
      nombre: string;
      descripcion: string | null;
      colorHex: string | null;
      orden: number;
      activo: boolean;
      ministerioId: string | null;
      ministerio?: {
        id: string;
        nombre: string;
        colorAcento: string;
      } | null;
      tareas: Array<{
        id: string;
        grupoTareasId: string;
        nombre: string;
        cupoMaximo: number | null;
        orden: number;
        activa: boolean;
      }>;
      cronogramas?: Array<{
        cronogramaActividadId: string;
        tareasConfig?: Array<{
          tareaPlantillaId: string;
          habilitada: boolean;
          cupoMaximoOverride: number | null;
        }>;
      }>;
    },
    ctx: ContextoPermisosTurnos
  ): GrupoTareasTurnoDto {
    const cronogramasSuscriptosConfigs: Record<string, TareaRutinaConfigItemDto[]> = {};
    for (const c of g.cronogramas ?? []) {
      cronogramasSuscriptosConfigs[c.cronogramaActividadId] = (
        c.tareasConfig ?? []
      ).map((cfg) => ({
        tareaPlantillaId: cfg.tareaPlantillaId,
        habilitada: cfg.habilitada,
        cupoMaximoOverride: cfg.cupoMaximoOverride
      }));
    }
    return {
      id: g.id,
      nombre: g.nombre,
      descripcion: g.descripcion,
      colorHex: g.colorHex ?? g.ministerio?.colorAcento ?? null,
      orden: g.orden,
      activo: g.activo,
      ministerioId: g.ministerioId,
      ministerio: g.ministerio
        ? {
            id: g.ministerio.id,
            nombre: g.ministerio.nombre,
            colorHex: g.ministerio.colorAcento
          }
        : null,
      tareas: g.tareas.map((t) => this.mapTarea(t)),
      cronogramasSuscriptosIds: (g.cronogramas ?? []).map(
        (c) => c.cronogramaActividadId
      ),
      cronogramasSuscriptosConfigs,
      puedeEditarPlantilla: PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas(
        {
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: g.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds
        }
      ),
      puedeGestionarTurnos: PermisoGestionTurnoPolicy.puedeGestionarTurnosGrupo(
        {
          esAdminPastoral: ctx.esAdminPastoral,
          actorEliminado: ctx.actorEliminado,
          actorEnDisciplina: ctx.actorEnDisciplina,
          grupoMinisterioId: g.ministerioId,
          ministeriosGestionIds: ctx.ministeriosGestionIds,
          ministeriosDelegadosTurnosIds: ctx.ministeriosDelegadosTurnosIds
        }
      )
    };
  }

  public async listarPlantillas(
    usuario: AuthenticatedUser
  ): Promise<GrupoTareasTurnoDto[]> {
    const iglesiaId = usuario.iglesiaId!;
    const [ctx, rows] = await Promise.all([
      this.obtenerContextoPermisosTurnos(usuario),
      this.prisma.grupoTareasTurnoRecord.findMany({
        where: { iglesiaId, activo: true },
        include: {
          ministerio: {
            select: { id: true, nombre: true, colorAcento: true }
          },
          tareas: {
            where: { activa: true },
            orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
          },
          cronogramas: {
            select: {
              cronogramaActividadId: true,
              tareasConfig: {
                select: {
                  tareaPlantillaId: true,
                  habilitada: true,
                  cupoMaximoOverride: true
                }
              }
            }
          }
        },
        orderBy: [{ orden: "asc" }, { nombre: "asc" }]
      })
    ]);

    return rows.map((g) => this.mapGrupo(g, ctx));
  }

  public async crearGrupo(
    usuario: AuthenticatedUser,
    dto: CrearGrupoTareasTurnoDto
  ): Promise<GrupoTareasTurnoDto> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    if (
      !PermisoGestionTurnoPolicy.puedeAdministrarGruposYSuscripciones({
        esAdminPastor: ctx.esAdminPastor
      })
    ) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede crear grupos de tareas de turnos."
      );
    }

    if (dto.ministerioId) {
      const min = await this.prisma.ministerioRecord.findUnique({
        where: { id: dto.ministerioId },
        select: { id: true, activo: true }
      });
      if (!min || !min.activo) {
        throw new BadRequestException("El ministerio indicado no existe.");
      }
    }

    const total = await this.prisma.grupoTareasTurnoRecord.count({
      where: { iglesiaId: usuario.iglesiaId!, activo: true }
    });

    const creado = await this.prisma.grupoTareasTurnoRecord.create({
      data: {
        iglesiaId: usuario.iglesiaId!,
        ministerioId: dto.ministerioId ?? null,
        nombre: dto.nombre,
        descripcion: dto.descripcion ?? null,
        colorHex: dto.colorHex ?? null,
        orden: dto.orden ?? total
      },
      include: {
        ministerio: { select: { id: true, nombre: true, colorAcento: true } },
        tareas: { where: { activa: true }, orderBy: { orden: "asc" } },
        cronogramas: { select: { cronogramaActividadId: true } }
      }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "GRUPO_TAREAS_TURNO_CREADO",
      entidad: "GrupoTareasTurno",
      entidadId: creado.id,
      resumen: `Se creó el grupo de tareas "${creado.nombre}".`
    });

    return this.mapGrupo(creado, ctx);
  }

  public async actualizarGrupo(
    usuario: AuthenticatedUser,
    grupoId: string,
    dto: ActualizarGrupoTareasTurnoDto
  ): Promise<GrupoTareasTurnoDto> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    const actual = await this.prisma.grupoTareasTurnoRecord.findUnique({
      where: { id: grupoId },
      select: { id: true, iglesiaId: true, ministerioId: true, nombre: true }
    });
    if (!actual || actual.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("El grupo de tareas no existe.");
    }

    const cambiaEstructura =
      dto.ministerioId !== undefined || dto.activo !== undefined;
    if (cambiaEstructura && !ctx.esAdminPastor) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede cambiar el ministerio dueño o estado del grupo."
      );
    }

    if (
      !PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: ctx.esAdminPastoral,
        actorEliminado: ctx.actorEliminado,
        actorEnDisciplina: ctx.actorEnDisciplina,
        grupoMinisterioId: actual.ministerioId,
        ministeriosGestionIds: ctx.ministeriosGestionIds
      })
    ) {
      throw new ForbiddenException(
        "No tenés permisos para editar este grupo de tareas."
      );
    }

    const actualizado = await this.prisma.grupoTareasTurnoRecord.update({
      where: { id: grupoId },
      data: {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.descripcion !== undefined
          ? { descripcion: dto.descripcion }
          : {}),
        ...(dto.colorHex !== undefined ? { colorHex: dto.colorHex } : {}),
        ...(dto.orden !== undefined ? { orden: dto.orden } : {}),
        ...(dto.ministerioId !== undefined
          ? { ministerioId: dto.ministerioId }
          : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {})
      },
      include: {
        ministerio: { select: { id: true, nombre: true, colorAcento: true } },
        tareas: {
          where: { activa: true },
          orderBy: [{ orden: "asc" }, { createdAt: "asc" }]
        },
        cronogramas: { select: { cronogramaActividadId: true } }
      }
    });

    return this.mapGrupo(actualizado, ctx);
  }

  public async eliminarGrupo(
    usuario: AuthenticatedUser,
    grupoId: string
  ): Promise<{ ok: true }> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    if (!ctx.esAdminPastor) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede eliminar grupos de tareas."
      );
    }
    const actual = await this.prisma.grupoTareasTurnoRecord.findUnique({
      where: { id: grupoId },
      select: { id: true, iglesiaId: true, nombre: true }
    });
    if (!actual || actual.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("El grupo de tareas no existe.");
    }
    await this.prisma.grupoTareasTurnoRecord.update({
      where: { id: grupoId },
      data: { activo: false }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "GRUPO_TAREAS_TURNO_ELIMINADO",
      entidad: "GrupoTareasTurno",
      entidadId: grupoId,
      resumen: `Se desactivó el grupo de tareas "${actual.nombre}".`
    });
    return { ok: true };
  }

  public async crearTarea(
    usuario: AuthenticatedUser,
    grupoId: string,
    dto: CrearTareaTurnoPlantillaDto
  ): Promise<TareaTurnoPlantillaDto> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    const grupo = await this.prisma.grupoTareasTurnoRecord.findUnique({
      where: { id: grupoId },
      select: { id: true, iglesiaId: true, ministerioId: true, activo: true }
    });
    if (!grupo || !grupo.activo || grupo.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("El grupo de tareas no existe.");
    }

    if (
      !PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: ctx.esAdminPastoral,
        actorEliminado: ctx.actorEliminado,
        actorEnDisciplina: ctx.actorEnDisciplina,
        grupoMinisterioId: grupo.ministerioId,
        ministeriosGestionIds: ctx.ministeriosGestionIds
      })
    ) {
      throw new ForbiddenException(
        "No tenés permisos para editar las tareas de este grupo."
      );
    }

    const total = await this.prisma.tareaTurnoPlantillaRecord.count({
      where: { grupoTareasId: grupoId, activa: true }
    });

    const tarea = await this.prisma.tareaTurnoPlantillaRecord.create({
      data: {
        grupoTareasId: grupoId,
        nombre: dto.nombre,
        cupoMaximo: dto.cupoMaximo === undefined ? 1 : dto.cupoMaximo,
        orden: dto.orden ?? total
      }
    });

    return this.mapTarea(tarea);
  }

  public async actualizarTarea(
    usuario: AuthenticatedUser,
    grupoId: string,
    tareaId: string,
    dto: ActualizarTareaTurnoPlantillaDto
  ): Promise<TareaTurnoPlantillaDto> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    const grupo = await this.prisma.grupoTareasTurnoRecord.findUnique({
      where: { id: grupoId },
      select: { id: true, iglesiaId: true, ministerioId: true }
    });
    if (!grupo || grupo.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("El grupo de tareas no existe.");
    }

    if (
      !PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: ctx.esAdminPastoral,
        actorEliminado: ctx.actorEliminado,
        actorEnDisciplina: ctx.actorEnDisciplina,
        grupoMinisterioId: grupo.ministerioId,
        ministeriosGestionIds: ctx.ministeriosGestionIds
      })
    ) {
      throw new ForbiddenException(
        "No tenés permisos para editar las tareas de este grupo."
      );
    }

    const actual = await this.prisma.tareaTurnoPlantillaRecord.findUnique({
      where: { id: tareaId },
      select: { id: true, grupoTareasId: true }
    });
    if (!actual || actual.grupoTareasId !== grupoId) {
      throw new NotFoundException("La tarea indicada no pertenece a este grupo.");
    }

    const tarea = await this.prisma.tareaTurnoPlantillaRecord.update({
      where: { id: tareaId },
      data: {
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.cupoMaximo !== undefined ? { cupoMaximo: dto.cupoMaximo } : {}),
        ...(dto.orden !== undefined ? { orden: dto.orden } : {}),
        ...(dto.activa !== undefined ? { activa: dto.activa } : {})
      }
    });

    return this.mapTarea(tarea);
  }

  public async eliminarTarea(
    usuario: AuthenticatedUser,
    grupoId: string,
    tareaId: string
  ): Promise<{ ok: true }> {
    await this.actualizarTarea(usuario, grupoId, tareaId, { activa: false });
    return { ok: true };
  }

  public async suscribirGruposCronograma(
    usuario: AuthenticatedUser,
    cronogramaId: string,
    grupoTareasIds: string[]
  ): Promise<{ cronogramaId: string; grupoTareasIds: string[] }> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    if (!ctx.esAdminPastor) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador puede suscribir grupos de tareas a rutinas fijas."
      );
    }

    const cronograma = await this.prisma.cronogramaActividadRecord.findUnique({
      where: { id: cronogramaId },
      select: { id: true, iglesiaId: true, titulo: true }
    });
    if (!cronograma || cronograma.iglesiaId !== usuario.iglesiaId) {
      throw new NotFoundException("La rutina fija no existe.");
    }

    const unicos = Array.from(new Set(grupoTareasIds));
    if (unicos.length > 0) {
      const validos = await this.prisma.grupoTareasTurnoRecord.findMany({
        where: {
          id: { in: unicos },
          iglesiaId: usuario.iglesiaId!,
          activo: true
        },
        select: { id: true }
      });
      if (validos.length !== unicos.length) {
        throw new BadRequestException(
          "Alguno de los grupos seleccionados no existe o está inactivo."
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.cronogramaGrupoTareasRecord.deleteMany({
        where: { cronogramaActividadId: cronogramaId }
      });
      if (unicos.length > 0) {
        await tx.cronogramaGrupoTareasRecord.createMany({
          data: unicos.map((grupoTareasId, idx) => ({
            cronogramaActividadId: cronogramaId,
            grupoTareasId,
            orden: idx
          }))
        });
      }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "CRONOGRAMA_GRUPOS_TURNO_ACTUALIZADOS",
      entidad: "CronogramaActividad",
      entidadId: cronogramaId,
      resumen: `Se actualizaron los grupos de turnos suscriptos a "${cronograma.titulo}" (${unicos.length}).`
    });

    return { cronogramaId, grupoTareasIds: unicos };
  }

  public async configurarTareasRutina(
    usuario: AuthenticatedUser,
    cronogramaId: string,
    grupoId: string,
    dto: ConfigurarTareasRutinaDto
  ): Promise<{
    cronogramaId: string;
    grupoTareasId: string;
    tareas: TareaRutinaConfigItemDto[];
  }> {
    const ctx = await this.obtenerContextoPermisosTurnos(usuario);
    const suscripcion =
      await this.prisma.cronogramaGrupoTareasRecord.findFirst({
        where: {
          cronogramaActividadId: cronogramaId,
          grupoTareasId: grupoId
        },
        include: {
          cronogramaActividad: {
            select: { id: true, iglesiaId: true, titulo: true }
          },
          grupoTareas: {
            select: {
              id: true,
              iglesiaId: true,
              ministerioId: true,
              nombre: true,
              tareas: { select: { id: true } }
            }
          }
        }
      });

    if (
      !suscripcion ||
      suscripcion.cronogramaActividad.iglesiaId !== usuario.iglesiaId ||
      suscripcion.grupoTareas.iglesiaId !== usuario.iglesiaId
    ) {
      throw new NotFoundException(
        "El grupo indicado no está suscripto a esta rutina fija."
      );
    }

    if (
      !PermisoGestionTurnoPolicy.puedeEditarPlantillaTareas({
        esAdminPastoral: ctx.esAdminPastoral,
        actorEliminado: ctx.actorEliminado,
        actorEnDisciplina: ctx.actorEnDisciplina,
        grupoMinisterioId: suscripcion.grupoTareas.ministerioId,
        ministeriosGestionIds: ctx.ministeriosGestionIds
      })
    ) {
      throw new ForbiddenException(
        "Solo un Pastor/Administrador o el líder del ministerio dueño puede personalizar las tareas de este grupo."
      );
    }

    // Anti-IDOR: verificar que cada tareaPlantillaId pertenezca al grupoId
    const tareasDelGrupoIds = new Set(
      suscripcion.grupoTareas.tareas.map((t) => t.id)
    );
    for (const item of dto.tareas) {
      if (!tareasDelGrupoIds.has(item.tareaPlantillaId)) {
        throw new BadRequestException(
          "Una de las tareas enviadas no pertenece a este grupo."
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.tareas) {
        const override = item.cupoMaximoOverride ?? null;
        if (item.habilitada && override === null) {
          // Almacenamiento esparcido: volver al default borra la fila
          await tx.cronogramaGrupoTareaConfigRecord.deleteMany({
            where: {
              cronogramaGrupoTareasId: suscripcion.id,
              tareaPlantillaId: item.tareaPlantillaId
            }
          });
        } else {
          await tx.cronogramaGrupoTareaConfigRecord.upsert({
            where: {
              cronogramaGrupoTareasId_tareaPlantillaId: {
                cronogramaGrupoTareasId: suscripcion.id,
                tareaPlantillaId: item.tareaPlantillaId
              }
            },
            create: {
              cronogramaGrupoTareasId: suscripcion.id,
              tareaPlantillaId: item.tareaPlantillaId,
              habilitada: item.habilitada,
              cupoMaximoOverride: override
            },
            update: {
              habilitada: item.habilitada,
              cupoMaximoOverride: override
            }
          });
        }
      }
    });

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "AGENDA",
      accion: "CRONOGRAMA_TAREAS_CONFIG_ACTUALIZADAS",
      entidad: "CronogramaGrupoTareas",
      entidadId: suscripcion.id,
      resumen: `Se personalizaron tareas de "${suscripcion.grupoTareas.nombre}" para la rutina "${suscripcion.cronogramaActividad.titulo}".`
    });

    return {
      cronogramaId,
      grupoTareasId: grupoId,
      tareas: dto.tareas.map((item) => ({
        tareaPlantillaId: item.tareaPlantillaId,
        habilitada: item.habilitada,
        cupoMaximoOverride: item.cupoMaximoOverride ?? null
      }))
    };
  }
}
