import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Optional,
  Param,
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
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import {
  normalizarPreferenciasNotificaciones,
  PreferenciasNotificacionesUsuario
} from "../infrastructure/notifications/push-notification.service";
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
  nuevosVisitantesSemana?: Array<{
    id: string;
    nombreCompleto: string;
    fechaVisita: string;
  }>;
  bautismosRecientes?: {
    total: number;
    items: Array<{
      id: string;
      nombreCompleto: string;
      fechaBautismo: string;
    }>;
  };
  proximosCumpleanosMinisterio?: Array<{
    id: string;
    nombreCompleto: string;
    fechaDiaMes: string;
  }>;
  celulasSinEncargado?: Array<{
    id: string;
    nombre: string;
    ministerioNombre: string;
  }>;
  espaciosReservadosHoy?: Array<{
    id: string;
    espacioNombre: string;
    titulo: string;
    horaInicio: string;
  }>;
  discipuladoEnCursoTotal?: number;
  misClasesEscuelaBiblica?: Array<{
    id: string;
    ministerioId: string;
    nombre: string;
    rol: string;
  }>;
  resumenFamilias?: {
    totalFamilias: number;
    sinFamiliaVinculada: number;
  };
  equiposConVacantes?: Array<{
    id: string;
    nombre: string;
    totalSiervos: number;
  }>;
  recordatoriosActasPendientes?: Array<{
    id: string;
    titulo: string;
    fecha: string;
  }>;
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

  private async construirWidgetsExtras(params: {
    usuario: AuthenticatedUser;
    esAdminGlobal: boolean;
    idsMinisteriosVisibles: string[];
    configuracionDashboard?: ConfiguracionDashboardDto | null;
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
    if (!this.prisma || !params?.usuario?.iglesiaId) return empty;

    const iglesiaId = params.usuario.iglesiaId;
    const hoyStr = fechaCordobaYmd(0);
    const semanaFinStr = fechaCordobaYmd(7);
    const lunesStr = inicioSemanaCordobaYmd();
    const hace7Str = fechaCordobaYmd(-7);
    const hace14Str = fechaCordobaYmd(-14);
    const hace90Str = fechaCordobaYmd(-90);
    const esPastoralOAdmin =
      params.esAdminGlobal ||
      params.usuario.rol === RolSistema.ADMIN_PASTOR ||
      params.usuario.rol === RolSistema.ADMIN_SISTEMA ||
      params.usuario.rol === RolSistema.PASTOR_ANCIANO;

    const widgetVisible = (id: string, defaultVisible = false): boolean => {
      const found = params.configuracionDashboard?.widgets?.find(
        (w) => w.id === id
      );
      return found ? found.visible : defaultVisible;
    };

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

    const [
      nuevosVisitantesRows,
      bautizadosRows,
      bautizadosTotal,
      cumplesMinRows,
      celulasSinEncRows,
      espaciosHoyRows,
      discipuladoTotal,
      misClasesRows,
      totalFamilias,
      sinFamiliaTotal,
      equiposVacantesRows,
      actasPendientesRows
    ] = await Promise.all([
      widgetVisible("NUEVOS_VISITANTES_SEMANA") &&
      typeof this.prisma.personaRecord?.findMany === "function"
        ? this.prisma.personaRecord
            .findMany({
              where: {
                eliminado: false,
                estado: "VISITANTE_NUEVO",
                creadoEn: { gte: new Date(`${hace7Str}T00:00:00.000Z`) }
              },
              select: { id: true, nombre: true, apellido: true, creadoEn: true },
              orderBy: { creadoEn: "desc" },
              take: 5
            })
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("BAUTISMOS_RECIENTES") &&
      typeof this.prisma.personaRecord?.findMany === "function"
        ? this.prisma.personaRecord
            .findMany({
              where: {
                eliminado: false,
                estado: "MIEMBRO_BAUTIZADO",
                fechaBautismo: { gte: new Date(`${hace90Str}T00:00:00.000Z`) }
              },
              select: {
                id: true,
                nombre: true,
                apellido: true,
                fechaBautismo: true
              },
              orderBy: { fechaBautismo: "desc" },
              take: 5
            })
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("BAUTISMOS_RECIENTES") &&
      typeof this.prisma.personaRecord?.count === "function"
        ? this.prisma.personaRecord
            .count({
              where: {
                eliminado: false,
                estado: "MIEMBRO_BAUTIZADO",
                fechaBautismo: { gte: new Date(`${hace90Str}T00:00:00.000Z`) }
              }
            })
            .catch(() => 0)
        : Promise.resolve(0),
      widgetVisible("PROXIMOS_CUMPLEANOS_MINISTERIO") &&
      typeof this.prisma.personaRecord?.findMany === "function"
        ? this.prisma.personaRecord
            .findMany({
              where: {
                eliminado: false,
                fechaNacimiento: { not: null },
                ...(params.esAdminGlobal
                  ? {}
                  : {
                      asignacionesMinisterio: {
                        some: {
                          activa: true,
                          ministerioId: { in: params.idsMinisteriosVisibles }
                        }
                      }
                    })
              },
              select: {
                id: true,
                nombre: true,
                apellido: true,
                fechaNacimiento: true
              }
            })
            .catch(() => [])
        : Promise.resolve([]),
      esPastoralOAdmin &&
      widgetVisible("CELULAS_SIN_ENCARGADO") &&
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{ id: string; nombre: string; ministerio_nombre: string }>
            >`
              SELECT c.id, c.nombre, m.nombre AS ministerio_nombre
              FROM celulas c
              INNER JOIN ministerios m ON m.id = c.ministerio_id
              WHERE c.iglesia_id = ${iglesiaId}
                AND c.activa = true
                AND NOT EXISTS (
                  SELECT 1 FROM integrantes_celula ic
                  WHERE ic.celula_id = c.id
                    AND ic.activa = true
                    AND ic.rol_en_celula = 'ENCARGADO'
                )
              ORDER BY c.nombre ASC
              LIMIT 8
            `
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("ESPACIOS_RESERVADOS_HOY") &&
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{
                id: string;
                espacio_nombre: string;
                titulo: string;
                fecha_inicio: Date;
              }>
            >`
              SELECT r.id, e.nombre AS espacio_nombre, r.titulo, r.fecha_inicio
              FROM reuniones_agenda r
              INNER JOIN espacios_comunes e ON e.id = r.espacio_comun_id
              WHERE r.iglesia_id = ${iglesiaId}
                AND r.estado != 'CANCELADA'
                AND r.fecha_inicio >= ${new Date(`${hoyStr}T00:00:00.000Z`)}
                AND r.fecha_inicio <= ${new Date(`${hoyStr}T23:59:59.999Z`)}
              ORDER BY r.fecha_inicio ASC
              LIMIT 8
            `
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("DISCIPULADO_EN_CURSO") &&
      typeof this.prisma.personaRecord?.count === "function"
        ? this.prisma.personaRecord
            .count({
              where: { eliminado: false, estado: "EN_DISCIPULADO" }
            })
            .catch(() => 0)
        : Promise.resolve(0),
      widgetVisible("MIS_CLASES_ESCUELA_BIBLICA") &&
      params.usuario.personaId &&
      typeof this.prisma.asignacionSubgrupoRecord?.findMany === "function"
        ? this.prisma.asignacionSubgrupoRecord
            .findMany({
              where: {
                personaId: params.usuario.personaId,
                activo: true,
                rol: { in: ["ENCARGADO_CLASE", "MAESTRO"] },
                subgrupo: { iglesiaId, activo: true }
              },
              include: {
                subgrupo: {
                  select: { id: true, ministerioId: true, nombre: true }
                }
              },
              take: 6
            })
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("RESUMEN_FAMILIAS") &&
      typeof this.prisma.grupoFamiliarRecord?.count === "function"
        ? this.prisma.grupoFamiliarRecord.count().catch(() => 0)
        : Promise.resolve(0),
      widgetVisible("RESUMEN_FAMILIAS") &&
      typeof this.prisma.personaRecord?.count === "function"
        ? this.prisma.personaRecord
            .count({
              where: {
                eliminado: false,
                integrantesFamilia: { none: {} }
              }
            })
            .catch(() => 0)
        : Promise.resolve(0),
      widgetVisible("EQUIPOS_CON_VACANTES") &&
      (esPastoralOAdmin || params.usuario.rol === RolSistema.LIDER_MINISTERIO) &&
      typeof this.prisma.ministerioRecord?.findMany === "function"
        ? this.prisma.ministerioRecord
            .findMany({
              where: {
                activo: true,
                ...(params.esAdminGlobal
                  ? {}
                  : { id: { in: params.idsMinisteriosVisibles } })
              },
              select: {
                id: true,
                nombre: true,
                asignaciones: {
                  where: {
                    activa: true,
                    rolEnMinisterio: {
                      in: ["TITULAR_LIDER", "SERVIDOR_COLABORADOR"]
                    }
                  },
                  select: { id: true }
                }
              },
              orderBy: { nombre: "asc" }
            })
            .catch(() => [])
        : Promise.resolve([]),
      widgetVisible("RECORDATORIOS_ACTAS_PENDIENTES") &&
      typeof this.prisma.$queryRaw === "function"
        ? this.prisma
            .$queryRaw<
              Array<{ id: string; titulo: string; fecha_inicio: Date }>
            >`
              SELECT r.id, r.titulo, r.fecha_inicio
              FROM reuniones_agenda r
              WHERE r.iglesia_id = ${iglesiaId}
                AND r.estado != 'CANCELADA'
                AND r.fecha_inicio >= ${new Date(`${hace14Str}T00:00:00.000Z`)}
                AND r.fecha_inicio < ${new Date(`${hoyStr}T00:00:00.000Z`)}
                AND NOT EXISTS (
                  SELECT 1 FROM notas_reunion n WHERE n.reunion_id = r.id
                )
              ORDER BY r.fecha_inicio DESC
              LIMIT 5
            `
            .catch(() => [])
        : Promise.resolve([])
    ]);

    const hoyDate = new Date(`${hoyStr}T00:00:00.000Z`);
    const proximosCumpleanosMinisterio = cumplesMinRows
      .filter((p) => {
        if (!p.fechaNacimiento) return false;
        const m = p.fechaNacimiento.getUTCMonth();
        const d = p.fechaNacimiento.getUTCDate();
        let cand = new Date(Date.UTC(hoyDate.getUTCFullYear(), m, d));
        if (cand < hoyDate) {
          cand = new Date(Date.UTC(hoyDate.getUTCFullYear() + 1, m, d));
        }
        const diffDias = Math.round(
          (cand.getTime() - hoyDate.getTime()) / 86_400_000
        );
        return diffDias >= 0 && diffDias <= 14;
      })
      .slice(0, 6)
      .map((p) => ({
        id: p.id,
        nombreCompleto: `${p.nombre} ${p.apellido}`.trim(),
        fechaDiaMes: `${String(p.fechaNacimiento!.getUTCDate()).padStart(2, "0")}/${String(p.fechaNacimiento!.getUTCMonth() + 1).padStart(2, "0")}`
      }));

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
      sinServicioTotal,
      nuevosVisitantesSemana: nuevosVisitantesRows.map((v) => ({
        id: v.id,
        nombreCompleto: `${v.nombre} ${v.apellido}`.trim(),
        fechaVisita: v.creadoEn.toISOString().slice(0, 10)
      })),
      bautismosRecientes: {
        total: bautizadosTotal,
        items: bautizadosRows.map((b) => ({
          id: b.id,
          nombreCompleto: `${b.nombre} ${b.apellido}`.trim(),
          fechaBautismo: b.fechaBautismo?.toISOString().slice(0, 10) ?? ""
        }))
      },
      proximosCumpleanosMinisterio,
      celulasSinEncargado: celulasSinEncRows.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        ministerioNombre: c.ministerio_nombre
      })),
      espaciosReservadosHoy: espaciosHoyRows.map((e) => ({
        id: e.id,
        espacioNombre: e.espacio_nombre,
        titulo: e.titulo,
        horaInicio: new Intl.DateTimeFormat("es-AR", {
          timeZone: "America/Argentina/Cordoba",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(e.fecha_inicio)
      })),
      discipuladoEnCursoTotal: discipuladoTotal,
      misClasesEscuelaBiblica: misClasesRows.map((r) => ({
        id: r.subgrupo.id,
        ministerioId: r.subgrupo.ministerioId,
        nombre: r.subgrupo.nombre,
        rol: r.rol
      })),
      resumenFamilias: {
        totalFamilias,
        sinFamiliaVinculada: sinFamiliaTotal
      },
      equiposConVacantes: equiposVacantesRows
        .filter((m) => m.asignaciones.length < 3)
        .slice(0, 6)
        .map((m) => ({
          id: m.id,
          nombre: m.nombre,
          totalSiervos: m.asignaciones.length
        })),
      recordatoriosActasPendientes: actasPendientesRows.map((r) => ({
        id: r.id,
        titulo: r.titulo,
        fecha: r.fecha_inicio.toISOString().slice(0, 10)
      }))
    };
  }

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen del tablero pastoral acotado al alcance del usuario",
    description:
      "ADMIN_PASTOR recibe vista global de la congregación; los líderes reciben únicamente datos, cumpleaños y seguimientos habilitados de sus ministerios."
  })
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
      idsMinisteriosVisibles: alcance.idsPermitidos,
      configuracionDashboard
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
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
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
    const payload: ConfiguracionDashboardDto = {
      ...body,
      portadaPromovidaV214: true
    };
    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: {
        configuracionDashboard: payload as unknown as Prisma.InputJsonValue
      }
    });
    return { configuracionDashboard: payload };
  }

  @Get("me/preferencias-notificaciones")
  @ApiOperation({
    summary: "Obtener preferencias de notificaciones push del usuario actual"
  })
  public async obtenerPreferenciasNotificaciones(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<PreferenciasNotificacionesUsuario> {
    const record = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuario.userId },
      select: { preferenciasNotificaciones: true }
    });
    return normalizarPreferenciasNotificaciones(
      record?.preferenciasNotificaciones
    );
  }

  @Patch("me/preferencias-notificaciones")
  @ApiOperation({
    summary: "Actualizar preferencias de notificaciones push del usuario actual"
  })
  public async guardarPreferenciasNotificaciones(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: Record<string, unknown>
  ): Promise<PreferenciasNotificacionesUsuario> {
    const parcial: Partial<PreferenciasNotificacionesUsuario> = {};
    if (body && typeof body === "object") {
      if (typeof body.recordatoriosAsistencia === "boolean") {
        parcial.recordatoriosAsistencia = body.recordatoriosAsistencia;
      }
      if (typeof body.tareasAsignadas === "boolean") {
        parcial.tareasAsignadas = body.tareasAsignadas;
      }
      if (typeof body.reunionesGenerales === "boolean") {
        parcial.reunionesGenerales = body.reunionesGenerales;
      }
      if (typeof body.reunionesMinisterio === "boolean") {
        parcial.reunionesMinisterio = body.reunionesMinisterio;
      }
      if (body.anticipacionMinutos !== undefined) {
        const ant = Number(body.anticipacionMinutos);
        if (ant !== 15 && ant !== 30 && ant !== 60 && ant !== 1440) {
          throw new BadRequestException({
            statusCode: 400,
            message:
              "La anticipación debe ser 15, 30, 60 o 1440 minutos."
          });
        }
        parcial.anticipacionMinutos = ant;
      }
    }
    const actual = await this.prisma.usuarioRecord.findUnique({
      where: { id: usuario.userId },
      select: { preferenciasNotificaciones: true }
    });
    const prev = normalizarPreferenciasNotificaciones(
      actual?.preferenciasNotificaciones
    );
    const actualizado: PreferenciasNotificacionesUsuario = {
      ...prev,
      ...parcial
    };
    await this.prisma.usuarioRecord.update({
      where: { id: usuario.userId },
      data: {
        preferenciasNotificaciones:
          actualizado as unknown as Prisma.InputJsonValue
      }
    });
    return actualizado;
  }

  @Delete(":id")
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.ADMIN_SISTEMA)
  @ApiOperation({
    summary:
      "Eliminar físicamente un usuario sin historial operativo (solo ADMIN_PASTOR / ADMIN_SISTEMA)"
  })
  public async eliminarUsuario(
    @CurrentUser() actor: AuthenticatedUser,
    @Param("id") objetivoUsuarioId: string
  ): Promise<{ ok: boolean; id: string; mensaje: string }> {
    if (actor.userId === objetivoUsuarioId) {
      throw new BadRequestException({
        statusCode: 400,
        message: "No podés eliminar tu propia cuenta."
      });
    }

    const objetivo = await this.prisma.usuarioRecord.findUnique({
      where: { id: objetivoUsuarioId },
      select: {
        id: true,
        rol: true,
        activo: true,
        iglesiaId: true
      }
    });

    if (
      !objetivo ||
      (actor.iglesiaId &&
        objetivo.iglesiaId &&
        objetivo.iglesiaId !== actor.iglesiaId)
    ) {
      throw new NotFoundException({
        statusCode: 404,
        message: "No se encontró el usuario indicado."
      });
    }

    if (objetivo.rol === "ADMIN_PASTOR" && objetivo.activo) {
      const otrosAdminsActivos = await this.prisma.usuarioRecord.count({
        where: {
          iglesiaId: objetivo.iglesiaId,
          rol: "ADMIN_PASTOR",
          activo: true,
          id: { not: objetivoUsuarioId }
        }
      });
      if (otrosAdminsActivos === 0) {
        throw new ConflictException({
          statusCode: 409,
          message:
            "No se puede eliminar al último Pastor / Administrador activo del sistema."
        });
      }
    }

    const conteos = await Promise.all([
      this.prisma.invitacionIglesiaRecord.count({
        where: { invitadoPorUsuarioId: objetivoUsuarioId }
      }),
      this.prisma.seguimientoOperativo.count({
        where: { autorId: objetivoUsuarioId }
      }),
      this.prisma.notaPastoralConfidencial.count({
        where: { autorUsuarioId: objetivoUsuarioId }
      }),
      this.prisma.accesoCompartidoNota.count({
        where: {
          OR: [
            { usuarioDestinatarioId: objetivoUsuarioId },
            { otorgadoPorUsuarioId: objetivoUsuarioId }
          ]
        }
      }),
      this.prisma.reglaComparticionConsejeriaRecord.count({
        where: {
          OR: [
            { autorUsuarioId: objetivoUsuarioId },
            { destinatarioUsuarioId: objetivoUsuarioId }
          ]
        }
      }),
      this.prisma.auditoriaAccesoConfidencial.count({
        where: {
          OR: [
            { actorUsuarioId: objetivoUsuarioId },
            { destinatarioUsuarioId: objetivoUsuarioId }
          ]
        }
      }),
      this.prisma.cronogramaActividadRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      }),
      this.prisma.reunionAgendaRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      }),
      this.prisma.notaReunionRecord.count({
        where: { autorUsuarioId: objetivoUsuarioId }
      }),
      this.prisma.codigoUnionIglesiaRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      }),
      this.prisma.encuentroCelulaRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      }),
      this.prisma.seguimientoCelulaRecord.count({
        where: { autorUsuarioId: objetivoUsuarioId }
      }),
      this.prisma.asignacionTareaMinisterioRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      }),
      this.prisma.procesoPastoralRecord.count({
        where: { autorUsuarioId: objetivoUsuarioId }
      }),
      this.prisma.encuentroSubgrupoRecord.count({
        where: { creadoPorId: objetivoUsuarioId }
      })
    ]);

    const tieneActividad = conteos.some((c) => c > 0);
    if (tieneActividad) {
      throw new ConflictException({
        statusCode: 409,
        codigo: "USUARIO_CON_HISTORIAL",
        message:
          "Este usuario tiene actividad registrada en el sistema. Para preservar el historial, desactivalo en lugar de eliminarlo."
      });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.suscripcionPushRecord.deleteMany({
        where: { usuarioId: objetivoUsuarioId }
      });
      await tx.usuarioRecord.delete({
        where: { id: objetivoUsuarioId }
      });
    });

    void this.auditoriaService?.registrar({
      usuarioId: actor.userId,
      accion: "USUARIO_ELIMINADO",
      entidad: "Usuario",
      entidadId: objetivoUsuarioId,
      resumen: `${actor.email} eliminó definitivamente una cuenta sin historial operativo.`
    });

    return {
      ok: true,
      id: objetivoUsuarioId,
      mensaje: "Usuario eliminado definitivamente."
    };
  }
}
