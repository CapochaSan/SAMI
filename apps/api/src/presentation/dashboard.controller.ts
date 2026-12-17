import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Optional,
  Patch,
  Post,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import {
  ObtenerResumenDashboardUseCase,
  ProcesarRecordatoriosCumpleanosUseCase
} from "@sami/application";
import {
  ConfiguracionDashboardDto,
  ConfiguracionDashboardSchema,
  DashboardResumenOutput,
  ProcesarRecordatoriosCumpleanosOutput,
  RolSistema
} from "@sami/contracts";
import { IMinisterioRepository } from "@sami/domain";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { ZodValidationPipe } from "../infrastructure/http/zod-validation.pipe";
import { MINISTERIO_REPOSITORY } from "../infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

function fechaCordobaYmd(offsetDias = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date(Date.now() + offsetDias * 86_400_000));
}

function inicioSemanaCordobaYmd(): string {
  const hoy = fechaCordobaYmd(0);
  const [y, m, d] = hoy.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const day = dt.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diffToMonday);
  return dt.toISOString().slice(0, 10);
}

export interface DashboardWidgetsExtras {
  misTareas: Array<{
    id: string;
    ministerioId: string;
    ministerioNombre: string;
    tituloEvento: string;
    fecha: string;
    estado: string;
  }>;
  asistenciaCelulas: {
    totalCelulas: number;
    alDiaEstaSemana: number;
    pendientesEstaSemana: number;
  };
  escuelaBiblica: Array<{
    id: string;
    ministerioId: string;
    nombre: string;
    ultimoTemaBiblico: string | null;
    ultimaFechaEncuentro: string | null;
  }>;
  alertasRecesos: Array<{
    id: string;
    titulo: string;
    fechaInicio: string;
    fechaFin: string | null;
    tipo: "RECESO" | "SUSPENSION";
  }>;
  sinServicioTotal: number | null;
}

@ApiTags("Tablero Pastoral")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("dashboard")
export class DashboardController {
  constructor(
    @Inject(ObtenerResumenDashboardUseCase)
    private readonly obtenerResumenUseCase: ObtenerResumenDashboardUseCase,
    @Inject(ProcesarRecordatoriosCumpleanosUseCase)
    private readonly procesarCumpleanosUseCase: ProcesarRecordatoriosCumpleanosUseCase,
    @Inject(MINISTERIO_REPOSITORY)
    private readonly ministerioRepository: IMinisterioRepository,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Optional()
    @Inject(PrismaService)
    private readonly prisma?: PrismaService
  ) {}

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen del tablero pastoral acotado al alcance del usuario",
    description:
      "ADMIN_PASTOR recibe vista global de la congregación; los líderes reciben únicamente datos, cumpleaños y seguimientos habilitados de sus ministerios."
  })
  private async construirWidgetsExtras(params: {
    usuario: AuthenticatedUser;
    esAdminGlobal: boolean;
    idsMinisteriosVisibles: string[];
  }): Promise<DashboardWidgetsExtras> {
    const empty: DashboardWidgetsExtras = {
      misTareas: [],
      asistenciaCelulas: {
        totalCelulas: 0,
        alDiaEstaSemana: 0,
        pendientesEstaSemana: 0
      },
      escuelaBiblica: [],
      alertasRecesos: [],
      sinServicioTotal: null
    };
    if (!this.prisma || !params.usuario.iglesiaId) return empty;

    const iglesiaId = params.usuario.iglesiaId;
    const hoyStr = fechaCordobaYmd(0);
    const semanaFinStr = fechaCordobaYmd(7);
    const lunesStr = inicioSemanaCordobaYmd();
    const esPastoralOAdmin =
      params.esAdminGlobal ||
      params.usuario.rol === RolSistema.ADMIN_PASTOR ||
      params.usuario.rol === RolSistema.ADMIN_SISTEMA ||
      params.usuario.rol === RolSistema.PASTOR_ANCIANO;

    const [
      misTareas,
      celulasRows,
      encuentrosSemanaRows,
      subgruposRows,
      recesosRows,
      suspensionesRows,
      sinServicioTotal
    ] = await Promise.all([
      params.usuario.personaId && typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{
                id: string;
                ministerio_id: string;
                ministerio_nombre: string;
                titulo_evento: string;
                fecha: Date;
                estado: string;
              }>
            >`
              SELECT a.id, a.ministerio_id, m.nombre AS ministerio_nombre,
                     a.titulo_evento, a.fecha, a.estado::text AS estado
              FROM asignaciones_tarea_ministerio a
              INNER JOIN ministerios m ON m.id = a.ministerio_id
              WHERE a.iglesia_id = ${iglesiaId}
                AND a.persona_id = ${params.usuario.personaId}
                AND a.estado::text IN ('PENDIENTE', 'EN_CURSO')
              ORDER BY a.fecha ASC
              LIMIT 5
            `
            .catch(() => [])
        : Promise.resolve([]),
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<Array<{ id: string; ministerio_id: string }>>`
              SELECT id, ministerio_id FROM celulas
              WHERE iglesia_id = ${iglesiaId} AND activa = true
            `
            .catch(() => [])
        : Promise.resolve([]),
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<Array<{ celula_id: string }>>`
              SELECT DISTINCT e.celula_id
              FROM encuentros_celula e
              INNER JOIN celulas c ON c.id = e.celula_id
              WHERE c.iglesia_id = ${iglesiaId}
                AND e.fecha >= ${new Date(`${lunesStr}T00:00:00.000Z`)}
            `
            .catch(() => [])
        : Promise.resolve([]),
      typeof this.prisma.subgrupoMinisterioRecord?.findMany === "function"
        ? this.prisma.subgrupoMinisterioRecord
            .findMany({
              where: {
                iglesiaId,
                activo: true,
                ministerio: { admiteSubgrupos: true, activo: true },
                ...(params.esAdminGlobal
                  ? {}
                  : { ministerioId: { in: params.idsMinisteriosVisibles } })
              },
              include: {
                encuentros: {
                  orderBy: { fecha: "desc" },
                  take: 1,
                  select: { temaBiblico: true, fecha: true }
                }
              },
              orderBy: { nombre: "asc" },
              take: 6
            })
            .catch(() => [])
        : Promise.resolve([]),
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{
                id: string;
                titulo: string;
                fecha_inicio: Date;
                fecha_fin: Date;
                ministerio_id: string | null;
              }>
            >`
              SELECT id, titulo, fecha_inicio, fecha_fin, ministerio_id
              FROM periodos_receso
              WHERE iglesia_id = ${iglesiaId}
                AND fecha_fin >= ${new Date(`${hoyStr}T00:00:00.000Z`)}
                AND fecha_inicio <= ${new Date(`${semanaFinStr}T23:59:59.999Z`)}
              ORDER BY fecha_inicio ASC
              LIMIT 5
            `
            .catch(() => [])
        : Promise.resolve([]),
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{ id: string; titulo: string; fecha_inicio: Date }>
            >`
              SELECT id, titulo, fecha_inicio
              FROM reuniones_agenda
              WHERE iglesia_id = ${iglesiaId}
                AND tipo = 'SUSPENSION_GLOBAL'
                AND estado != 'CANCELADA'
                AND fecha_inicio >= ${new Date(`${hoyStr}T00:00:00.000Z`)}
                AND fecha_inicio <= ${new Date(`${semanaFinStr}T23:59:59.999Z`)}
              ORDER BY fecha_inicio ASC
              LIMIT 3
            `
            .catch(() => [])
        : Promise.resolve([]),
      esPastoralOAdmin && typeof this.prisma.personaRecord?.count === "function"
        ? this.prisma.personaRecord
            .count({
              where: {
                eliminado: false,
                estado: "MIEMBRO_BAUTIZADO",
                asignacionesMinisterio: {
                  none: {
                    activa: true,
                    rolEnMinisterio: {
                      in: ["TITULAR_LIDER", "SERVIDOR_COLABORADOR"]
                    }
                  }
                },
                asignacionesSubgrupo: {
                  none: {
                    activo: true,
                    rol: { in: ["ENCARGADO_CLASE", "MAESTRO"] }
                  }
                }
              }
            })
            .catch(() => null)
        : Promise.resolve(null)
    ]);

    const celulasVisibles = params.esAdminGlobal
      ? celulasRows
      : celulasRows.filter((c) =>
          params.idsMinisteriosVisibles.includes(c.ministerio_id)
        );
    const alDiaSet = new Set(encuentrosSemanaRows.map((e) => e.celula_id));
    const alDiaEstaSemana = celulasVisibles.filter((c) =>
      alDiaSet.has(c.id)
    ).length;

    const alertasRecesos: DashboardWidgetsExtras["alertasRecesos"] = [
      ...recesosRows
        .filter(
          (r) =>
            params.esAdminGlobal ||
            !r.ministerio_id ||
            params.idsMinisteriosVisibles.includes(r.ministerio_id)
        )
        .map((r) => ({
          id: r.id,
          titulo: r.titulo,
          fechaInicio: r.fecha_inicio.toISOString().slice(0, 10),
          fechaFin: r.fecha_fin.toISOString().slice(0, 10),
          tipo: "RECESO" as const
        })),
      ...suspensionesRows.map((s) => ({
        id: s.id,
        titulo: s.titulo,
        fechaInicio: s.fecha_inicio.toISOString().slice(0, 10),
        fechaFin: null,
        tipo: "SUSPENSION" as const
      }))
    ];

    return {
      misTareas: misTareas.map((t) => ({
        id: t.id,
        ministerioId: t.ministerio_id,
        ministerioNombre: t.ministerio_nombre,
        tituloEvento: t.titulo_evento,
        fecha: t.fecha.toISOString().slice(0, 10),
        estado: t.estado
      })),
      asistenciaCelulas: {
        totalCelulas: celulasVisibles.length,
        alDiaEstaSemana,
        pendientesEstaSemana: Math.max(
          0,
          celulasVisibles.length - alDiaEstaSemana
        )
      },
      escuelaBiblica: subgruposRows.map((sg) => ({
        id: sg.id,
        ministerioId: sg.ministerioId,
        nombre: sg.nombre,
        ultimoTemaBiblico: sg.encuentros[0]?.temaBiblico || null,
        ultimaFechaEncuentro:
          sg.encuentros[0]?.fecha.toISOString().slice(0, 10) ?? null
      })),
      alertasRecesos,
      sinServicioTotal
    };
  }

  public async resumen(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<
    DashboardResumenOutput & {
      alcance: "GLOBAL" | "MINISTERIOS_ASIGNADOS";
      mostrarSeguimientos: boolean;
      configuracionDashboard?: ConfiguracionDashboardDto | null;
      widgetsExtras: DashboardWidgetsExtras;
    }
  > {
    const [base, alcance, mapaSeg, usuarioRow] = await Promise.all([
      this.obtenerResumenUseCase.ejecutar({
        actorUsuarioId: usuario.userId
      }),
      this.permisosMinisterioService.resolverAlcanceUsuario(usuario),
      this.permisosMinisterioService.obtenerMapaRequiereSeguimiento(),
      typeof this.prisma?.usuarioRecord?.findUnique === "function"
        ? this.prisma.usuarioRecord
            .findUnique({
              where: { id: usuario.userId },
              select: { configuracionDashboard: true }
            })
            .catch(() => null)
        : Promise.resolve(null)
    ]);

    const configuracionDashboard =
      (usuarioRow?.configuracionDashboard as ConfiguracionDashboardDto | null) ??
      null;

    const widgetsExtras = await this.construirWidgetsExtras({
      usuario,
      esAdminGlobal: alcance.esAdminGlobal,
      idsMinisteriosVisibles: alcance.idsPermitidos
    });

    if (alcance.esAdminGlobal) {
      return {
        ...base,
        alcance: "GLOBAL",
        // Para Pastores/Admins los seguimientos internos de cada ministerio no son invasivos
        mostrarSeguimientos: false,
        configuracionDashboard,
        widgetsExtras
      };
    }

    // Líder / usuario con acceso a ministerios específicos: filtrar cumpleaños a personas de sus ministerios
    const todosMinisterios = await this.ministerioRepository.listarActivos();
    const misMinisterios = todosMinisterios.filter((m) =>
      alcance.puedeVer(m.id)
    );
    const idsPersonasEnMisMinisterios = new Set<string>();
    let algunoRequiereSeguimiento = false;

    for (const m of misMinisterios) {
      if (mapaSeg.get(m.id) !== false) {
        algunoRequiereSeguimiento = true;
      }
      if (m.titularId) idsPersonasEnMisMinisterios.add(m.titularId);
      for (const i of m.integrantes) {
        if (i.activa) idsPersonasEnMisMinisterios.add(i.personaId);
      }
    }

    const cumpleanosFiltrados = base.cumpleanosDelMes.filter((c) =>
      idsPersonasEnMisMinisterios.has(c.personaId)
    );

    return {
      ...base,
      embudo: {
        ...base.embudo,
        totalActivos: idsPersonasEnMisMinisterios.size
      },
      totalSeguimientosPendientes: algunoRequiereSeguimiento
        ? base.totalSeguimientosPendientes
        : 0,
      cumpleanosDelMes: cumpleanosFiltrados,
      alcance: "MINISTERIOS_ASIGNADOS",
      mostrarSeguimientos: algunoRequiereSeguimiento,
      configuracionDashboard,
      widgetsExtras
    };
  }

  @Post("cumpleanos/notificar-ahora")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary: "Disparar manualmente el envío de recordatorios de cumpleaños de hoy",
    description:
      "Ejecuta el mismo proceso que el cron diario de las 08:00 AM usando INotificationStrategy (SMTP o modo preview en consola si SMTP_HOST no está configurado)."
  })
  public async notificarCumpleanosAhora(): Promise<ProcesarRecordatoriosCumpleanosOutput> {
    return this.procesarCumpleanosUseCase.ejecutar();
  }
}

@ApiTags("Preferencias de Usuario")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard)
@Controller("usuarios")
export class UsuariosPreferenciasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Patch("me/dashboard")
  @ApiOperation({
    summary: "Guardar configuración de widgets del dashboard del usuario actual"
  })
  public async guardarDashboard(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body(new ZodValidationPipe(ConfiguracionDashboardSchema))
    body: ConfiguracionDashboardDto
  ): Promise<{ configuracionDashboard: ConfiguracionDashboardDto }> {
    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: {
        configuracionDashboard: body as unknown as Prisma.InputJsonValue
      }
    });
    return { configuracionDashboard: body };
  }
}
