import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Res,
  UseGuards
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags
} from "@nestjs/swagger";
import {
  ExportarReporteUseCase,
  IReporteFormatter,
  ObtenerReportesCongregacionalesUseCase
} from "@sami/application";
import {
  ExportarReporteQuerySchema,
  ExportarTablaPersonalizadaSchema,
  ReporteCelulasResponseDto,
  ReportesCongregacionalesQuerySchema,
  ReportesCongregacionalesResponseDto,
  ReporteTareasMinisterioResponseDto,
  RolSistema
} from "@sami/contracts";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { REPORTE_FORMATTER } from "../infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface HttpDownloadResponse {
  setHeader(name: string, value: string): unknown;
  send(body: Buffer): unknown;
}

function parsearFechaQuery(valor?: string): Date | null {
  if (!valor || !valor.trim()) return null;
  const limpio = valor.trim().slice(0, 10);
  const [y, m, d] = limpio.split("-").map(Number);
  if (y && m && d) {
    return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  }
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? null : f;
}

@ApiTags("Reportes y Exportación")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("reportes")
export class ReportesController {
  constructor(
    @Inject(ObtenerReportesCongregacionalesUseCase)
    private readonly obtenerReportesUseCase: ObtenerReportesCongregacionalesUseCase,
    @Inject(ExportarReporteUseCase)
    private readonly exportarReporteUseCase: ExportarReporteUseCase,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(REPORTE_FORMATTER)
    private readonly reporteFormatter: IReporteFormatter
  ) {}

  @Get("resumen")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Resumen estadístico congregacional o por ministerio",
    description:
      "Devuelve KPIs, etapas de la congregación, evolución de los últimos 6 meses, distribución etaria y capacidad ministerial. Filtra automáticamente según el rol/permisos y permite acotar por ministerioId."
  })
  @ApiQuery({ name: "desde", required: false, type: String })
  @ApiQuery({ name: "hasta", required: false, type: String })
  @ApiQuery({ name: "ministerioId", required: false, type: String })
  @ApiResponse({
    status: 200,
    description: "Métricas agregadas generadas correctamente."
  })
  public async obtenerResumen(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string,
    @Query("ministerioId") ministerioId?: string
  ): Promise<ReportesCongregacionalesResponseDto> {
    const query = validarConZod(ReportesCongregacionalesQuerySchema, {
      desde: desde && desde.trim().length > 0 ? desde.trim() : undefined,
      hasta: hasta && hasta.trim().length > 0 ? hasta.trim() : undefined,
      ministerioId:
        ministerioId && ministerioId.trim().length > 0
          ? ministerioId.trim()
          : undefined
    });

    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    if (!alcance.esAdminGlobal && query.ministerioId) {
      if (!alcance.puedeVer(query.ministerioId)) {
        throw new ForbiddenException(
          "No tenés acceso a los reportes de ese ministerio."
        );
      }
    }

    return this.obtenerReportesUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      desde: query.desde,
      hasta: query.hasta,
      ministerioId: query.ministerioId,
      ministeriosAutorizadosIds: alcance.esAdminGlobal
        ? undefined
        : alcance.idsPermitidos,
      verTodosMinisterios: alcance.verTodosMinisterios
    });
  }

  @Get("celulas")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Reportes estadísticos de células: asistencia por célula, por miembro, evolución y temas hablados",
    description:
      "Soporta multiselección de células (celulaIds separados por coma), filtro por ministerio y rango de fechas. Respeta estrictamente el alcance del usuario (encargado solo ve sus células)."
  })
  public async obtenerReportesCelulas(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("celulaIds") celulaIdsRaw?: string,
    @Query("ministerioId") ministerioId?: string,
    @Query("desde") desdeRaw?: string,
    @Query("hasta") hastaRaw?: string
  ): Promise<ReporteCelulasResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    if (!alcance.puedeAccederCelulas) {
      throw new ForbiddenException(
        "No tenés acceso a los reportes de células. Solo encargados de célula o usuarios autorizados pueden consultarlos."
      );
    }

    const celulaIdsSolicitados = (celulaIdsRaw ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const minFiltro = ministerioId?.trim() || null;
    const desdeDate = parsearFechaQuery(desdeRaw);
    const hastaDate = parsearFechaQuery(hastaRaw);
    if (hastaDate) {
      hastaDate.setUTCHours(23, 59, 59, 999);
    }

    const todasCelulas = await this.prisma.$queryRaw<
      Array<{
        id: string;
        nombre: string;
        color_acento: string;
        ministerio_id: string | null;
        ministerio_nombre: string | null;
      }>
    >`
      SELECT
        c.id,
        c.nombre,
        c.color_acento,
        c.ministerio_id,
        m.nombre AS ministerio_nombre
      FROM celulas c
      LEFT JOIN ministerios m ON m.id = c.ministerio_id
      WHERE c.iglesia_id = ${iglesiaId} AND c.activa = true
      ORDER BY c.nombre ASC
    `;

    // Filtrado estricto de seguridad por alcance del usuario
    let celulasElegibles = todasCelulas.filter((c) =>
      alcance.puedeVerCelula(c.id, c.ministerio_id)
    );

    if (minFiltro === "SIN_MINISTERIO") {
      celulasElegibles = celulasElegibles.filter((c) => c.ministerio_id === null);
    } else if (minFiltro) {
      celulasElegibles = celulasElegibles.filter(
        (c) => c.ministerio_id === minFiltro
      );
    }

    if (celulaIdsSolicitados.length > 0) {
      const setSel = new Set(celulaIdsSolicitados);
      celulasElegibles = celulasElegibles.filter((c) => setSel.has(c.id));
    }

    const idsAnalizados = celulasElegibles.map((c) => c.id);
    if (idsAnalizados.length === 0) {
      return {
        generadoEn: new Date().toISOString(),
        periodo: {
          desde: desdeDate ? desdeDate.toISOString().slice(0, 10) : null,
          hasta: hastaDate ? hastaDate.toISOString().slice(0, 10) : null
        },
        kpis: {
          totalCelulasAnalizadas: 0,
          totalEncuentros: 0,
          porcentajeAsistenciaPromedio: 0,
          promedioPresentesPorEncuentro: 0,
          miembrosConBajaAsistencia: 0
        },
        asistenciaPorCelula: [],
        asistenciaPorMiembro: [],
        evolucionAsistencia: [],
        temasHablados: []
      };
    }

    const [integrantesRows, encuentrosRows, asistenciasRows] =
      await Promise.all([
        this.prisma.$queryRaw<
          Array<{
            celula_id: string;
            persona_id: string;
            nombre_completo: string;
            rol_en_celula: "ENCARGADO" | "ASISTENTE";
          }>
        >`
          SELECT
            ic.celula_id,
            ic.persona_id,
            p.nombre || ' ' || p.apellido AS nombre_completo,
            ic.rol_en_celula
          FROM integrantes_celula ic
          INNER JOIN personas p ON p.id = ic.persona_id
          WHERE ic.celula_id = ANY(${idsAnalizados}::text[])
            AND ic.activo = true
        `,
        this.prisma.$queryRaw<
          Array<{
            id: string;
            celula_id: string;
            fecha: Date;
            tema: string;
            lugar: string;
          }>
        >`
          SELECT id, celula_id, fecha, tema, lugar
          FROM encuentros_celula
          WHERE celula_id = ANY(${idsAnalizados}::text[])
            AND iglesia_id = ${iglesiaId}
            AND (${desdeDate}::timestamp IS NULL OR fecha >= ${desdeDate}::timestamp)
            AND (${hastaDate}::timestamp IS NULL OR fecha <= ${hastaDate}::timestamp)
          ORDER BY fecha DESC
        `,
        this.prisma.$queryRaw<
          Array<{
            encuentro_id: string;
            celula_id: string;
            persona_id: string;
            presente: boolean;
            fecha: Date;
          }>
        >`
          SELECT
            a.encuentro_id,
            e.celula_id,
            a.persona_id,
            a.presente,
            e.fecha
          FROM asistencias_encuentro_celula a
          INNER JOIN encuentros_celula e ON e.id = a.encuentro_id
          WHERE e.celula_id = ANY(${idsAnalizados}::text[])
            AND e.iglesia_id = ${iglesiaId}
            AND (${desdeDate}::timestamp IS NULL OR e.fecha >= ${desdeDate}::timestamp)
            AND (${hastaDate}::timestamp IS NULL OR e.fecha <= ${hastaDate}::timestamp)
        `
      ]);

    const integrantesPorCelula = new Map<string, number>();
    for (const i of integrantesRows) {
      integrantesPorCelula.set(
        i.celula_id,
        (integrantesPorCelula.get(i.celula_id) ?? 0) + 1
      );
    }

    const presentesPorEncuentro = new Map<string, number>();
    const totalRegistradosPorEncuentro = new Map<string, number>();
    const presentesPorMiembroCelula = new Map<
      string,
      { presentes: number; ultimaFecha: string | null }
    >();

    for (const a of asistenciasRows) {
      totalRegistradosPorEncuentro.set(
        a.encuentro_id,
        (totalRegistradosPorEncuentro.get(a.encuentro_id) ?? 0) + 1
      );
      if (a.presente) {
        presentesPorEncuentro.set(
          a.encuentro_id,
          (presentesPorEncuentro.get(a.encuentro_id) ?? 0) + 1
        );
        const mk = `${a.celula_id}:${a.persona_id}`;
        const prev = presentesPorMiembroCelula.get(mk) ?? {
          presentes: 0,
          ultimaFecha: null
        };
        const iso = a.fecha.toISOString().slice(0, 10);
        prev.presentes += 1;
        if (!prev.ultimaFecha || iso > prev.ultimaFecha) {
          prev.ultimaFecha = iso;
        }
        presentesPorMiembroCelula.set(mk, prev);
      }
    }

    const mapaCelulas = new Map(celulasElegibles.map((c) => [c.id, c]));
    const encuentrosPorCelula = new Map<string, typeof encuentrosRows>();
    for (const e of encuentrosRows) {
      const lista = encuentrosPorCelula.get(e.celula_id) ?? [];
      lista.push(e);
      encuentrosPorCelula.set(e.celula_id, lista);
    }

    const asistenciaPorCelula = celulasElegibles.map((c) => {
      const encs = encuentrosPorCelula.get(c.id) ?? [];
      const totalIntegrantes = integrantesPorCelula.get(c.id) ?? 0;
      const sumaPresentes = encs.reduce(
        (acc, e) => acc + (presentesPorEncuentro.get(e.id) ?? 0),
        0
      );
      const promedioPresentes =
        encs.length > 0
          ? Math.round((sumaPresentes / encs.length) * 10) / 10
          : 0;

      let pct = 0;
      if (encs.length > 0) {
        const sumaPct = encs.reduce((acc, e) => {
          const denom = Math.max(
            totalIntegrantes,
            totalRegistradosPorEncuentro.get(e.id) ?? 0
          );
          if (denom === 0) return acc;
          return acc + ((presentesPorEncuentro.get(e.id) ?? 0) / denom) * 100;
        }, 0);
        pct = Math.round(sumaPct / encs.length);
      }

      return {
        celulaId: c.id,
        nombre: c.nombre,
        colorAcento: c.color_acento || "#005A70",
        ministerioId: c.ministerio_id,
        ministerioNombre: c.ministerio_nombre,
        totalIntegrantes,
        totalEncuentros: encs.length,
        promedioPresentes,
        porcentajeAsistencia: Math.min(100, pct),
        ultimoEncuentroFecha: encs[0]
          ? encs[0].fecha.toISOString().slice(0, 10)
          : null
      };
    });

    const asistenciaPorMiembro = integrantesRows
      .map((i) => {
        const cel = mapaCelulas.get(i.celula_id);
        const encsCelula = encuentrosPorCelula.get(i.celula_id)?.length ?? 0;
        const stats = presentesPorMiembroCelula.get(
          `${i.celula_id}:${i.persona_id}`
        );
        const presentes = stats?.presentes ?? 0;
        const pct =
          encsCelula > 0 ? Math.min(100, Math.round((presentes / encsCelula) * 100)) : 0;

        return {
          personaId: i.persona_id,
          nombreCompleto: i.nombre_completo,
          celulaId: i.celula_id,
          celulaNombre: cel?.nombre ?? "Célula",
          rolEnCelula: i.rol_en_celula,
          encuentrosTotales: encsCelula,
          encuentrosPresente: presentes,
          porcentajeAsistencia: pct,
          ultimaAsistencia: stats?.ultimaFecha ?? null
        };
      })
      .sort((a, b) => {
        if (a.porcentajeAsistencia !== b.porcentajeAsistencia) {
          return b.porcentajeAsistencia - a.porcentajeAsistencia;
        }
        return a.nombreCompleto.localeCompare(b.nombreCompleto, "es");
      });

    const temasHablados = encuentrosRows.map((e) => {
      const cel = mapaCelulas.get(e.celula_id);
      const totalIntegrantes = Math.max(
        integrantesPorCelula.get(e.celula_id) ?? 0,
        totalRegistradosPorEncuentro.get(e.id) ?? 0
      );
      const totalPresentes = presentesPorEncuentro.get(e.id) ?? 0;
      const pct =
        totalIntegrantes > 0
          ? Math.min(100, Math.round((totalPresentes / totalIntegrantes) * 100))
          : 0;
      return {
        encuentroId: e.id,
        fecha: e.fecha.toISOString().slice(0, 10),
        celulaId: e.celula_id,
        celulaNombre: cel?.nombre ?? "Célula",
        celulaColor: cel?.color_acento || "#005A70",
        tema: e.tema || "Sin tema especificado",
        lugar: e.lugar || "",
        totalPresentes,
        totalIntegrantes,
        porcentajeAsistencia: pct
      };
    });

    // Evolución agrupada por fecha (ascendente, últimos 14 puntos)
    const mapaFecha = new Map<
      string,
      { encuentros: number; presentes: number; sumaPct: number }
    >();
    for (const t of [...temasHablados].reverse()) {
      const acc = mapaFecha.get(t.fecha) ?? {
        encuentros: 0,
        presentes: 0,
        sumaPct: 0
      };
      acc.encuentros += 1;
      acc.presentes += t.totalPresentes;
      acc.sumaPct += t.porcentajeAsistencia;
      mapaFecha.set(t.fecha, acc);
    }

    const evolucionAsistencia = [...mapaFecha.entries()]
      .slice(-14)
      .map(([fecha, val]) => {
        const [, m, d] = fecha.split("-");
        return {
          fecha,
          etiqueta: `${d}/${m}`,
          totalEncuentros: val.encuentros,
          totalPresentes: val.presentes,
          porcentajePromedio:
            val.encuentros > 0 ? Math.round(val.sumaPct / val.encuentros) : 0
        };
      });

    const totalEncuentros = temasHablados.length;
    const sumaPresentesGlobal = temasHablados.reduce(
      (acc, t) => acc + t.totalPresentes,
      0
    );
    const porcentajeAsistenciaPromedio =
      totalEncuentros > 0
        ? Math.round(
            temasHablados.reduce((acc, t) => acc + t.porcentajeAsistencia, 0) /
              totalEncuentros
          )
        : 0;
    const promedioPresentesPorEncuentro =
      totalEncuentros > 0
        ? Math.round((sumaPresentesGlobal / totalEncuentros) * 10) / 10
        : 0;
    const miembrosConBajaAsistencia = asistenciaPorMiembro.filter(
      (m) => m.encuentrosTotales > 0 && m.porcentajeAsistencia < 50
    ).length;

    return {
      generadoEn: new Date().toISOString(),
      periodo: {
        desde: desdeDate ? desdeDate.toISOString().slice(0, 10) : null,
        hasta: hastaDate ? hastaDate.toISOString().slice(0, 10) : null
      },
      kpis: {
        totalCelulasAnalizadas: celulasElegibles.length,
        totalEncuentros,
        porcentajeAsistenciaPromedio,
        promedioPresentesPorEncuentro,
        miembrosConBajaAsistencia
      },
      asistenciaPorCelula,
      asistenciaPorMiembro,
      evolucionAsistencia,
      temasHablados
    };
  }

  @Get("tareas-ministerio")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary:
      "Reporte estadístico de tareas asignadas por ministerio (distribución por tipo, carga por persona y cumplimiento)"
  })
  public async obtenerReporteTareasMinisterio(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string,
    @Query("desde") desdeRaw?: string,
    @Query("hasta") hastaRaw?: string
  ): Promise<ReporteTareasMinisterioResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const minFiltro = ministerioId?.trim() || null;

    if (!alcance.esAdminGlobal) {
      if (minFiltro && !alcance.puedeVer(minFiltro)) {
        throw new ForbiddenException(
          "No tenés acceso al reporte de tareas de este ministerio."
        );
      }
      if (!alcance.verTodosMinisterios && alcance.idsPermitidos.length === 0) {
        throw new ForbiddenException(
          "No tenés ministerios asignados para consultar tareas."
        );
      }
    }

    const desdeDate = parsearFechaQuery(desdeRaw);
    const hastaDate = parsearFechaQuery(hastaRaw);

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        ministerio_id: string;
        ministerio_nombre: string;
        tipo_tarea_id: string;
        tipo_tarea_nombre: string;
        tipo_tarea_color: string;
        tipo_tarea_icono: string;
        persona_id: string;
        persona_nombre: string;
        fecha: Date;
        hora_inicio: string | null;
        titulo_evento: string;
        estado: string;
      }>
    >`
      SELECT
        a.id,
        a.ministerio_id,
        m.nombre AS ministerio_nombre,
        a.tipo_tarea_id,
        t.nombre AS tipo_tarea_nombre,
        t.color AS tipo_tarea_color,
        t.icono AS tipo_tarea_icono,
        a.persona_id,
        p.nombre || ' ' || p.apellido AS persona_nombre,
        a.fecha,
        a.hora_inicio,
        a.titulo_evento,
        a.estado
      FROM asignaciones_tarea_ministerio a
      INNER JOIN tipos_tarea_ministerio t ON t.id = a.tipo_tarea_id
      INNER JOIN ministerios m ON m.id = a.ministerio_id
      INNER JOIN personas p ON p.id = a.persona_id
      WHERE a.iglesia_id = ${iglesiaId}
        AND (${minFiltro}::text IS NULL OR a.ministerio_id = ${minFiltro})
        AND (${desdeDate}::date IS NULL OR a.fecha >= ${desdeDate}::date)
        AND (${hastaDate}::date IS NULL OR a.fecha <= ${hastaDate}::date)
      ORDER BY a.fecha DESC
    `;

    const filtradas = rows.filter((r) =>
      alcance.puedeVer(r.ministerio_id)
    );

    const total = filtradas.length;
    const completadas = filtradas.filter(
      (r) => r.estado === "COMPLETADA"
    ).length;
    const confirmadas = filtradas.filter(
      (r) => r.estado === "CONFIRMADA"
    ).length;
    const pendientes = filtradas.filter((r) => r.estado === "PENDIENTE").length;
    const personasUnicas = new Set(filtradas.map((r) => r.persona_id)).size;

    const porTipoMap = new Map<
      string,
      {
        tipoTareaId: string;
        nombre: string;
        color: string;
        icono: string;
        total: number;
        completadas: number;
        pendientes: number;
      }
    >();
    const porPersonaMap = new Map<
      string,
      {
        personaId: string;
        nombreCompleto: string;
        total: number;
        completadas: number;
        tipos: Map<string, number>;
      }
    >();

    for (const r of filtradas) {
      const t = porTipoMap.get(r.tipo_tarea_id) ?? {
        tipoTareaId: r.tipo_tarea_id,
        nombre: r.tipo_tarea_nombre,
        color: r.tipo_tarea_color,
        icono: r.tipo_tarea_icono,
        total: 0,
        completadas: 0,
        pendientes: 0
      };
      t.total += 1;
      if (r.estado === "COMPLETADA") t.completadas += 1;
      if (r.estado === "PENDIENTE") t.pendientes += 1;
      porTipoMap.set(r.tipo_tarea_id, t);

      const p = porPersonaMap.get(r.persona_id) ?? {
        personaId: r.persona_id,
        nombreCompleto: r.persona_nombre,
        total: 0,
        completadas: 0,
        tipos: new Map<string, number>()
      };
      p.total += 1;
      if (r.estado === "COMPLETADA") p.completadas += 1;
      p.tipos.set(
        r.tipo_tarea_nombre,
        (p.tipos.get(r.tipo_tarea_nombre) ?? 0) + 1
      );
      porPersonaMap.set(r.persona_id, p);
    }

    const hoyIso = new Date().toISOString().slice(0, 10);
    const proximasAsignaciones = filtradas
      .filter(
        (r) =>
          r.fecha.toISOString().slice(0, 10) >= hoyIso &&
          r.estado !== "CANCELADA"
      )
      .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        fecha: r.fecha.toISOString().slice(0, 10),
        horaInicio: r.hora_inicio,
        ministerioNombre: r.ministerio_nombre,
        tipoTareaNombre: r.tipo_tarea_nombre,
        tipoTareaColor: r.tipo_tarea_color,
        personaNombre: r.persona_nombre,
        tituloEvento: r.titulo_evento,
        estado: r.estado
      }));

    let ministerioNombre = "Todos los ministerios autorizados";
    if (minFiltro) {
      const mRow = await this.prisma.$queryRaw<Array<{ nombre: string }>>`
        SELECT nombre FROM ministerios WHERE id = ${minFiltro} LIMIT 1
      `;
      ministerioNombre = mRow[0]?.nombre ?? ministerioNombre;
    }

    return {
      generadoEn: new Date().toISOString(),
      ministerioId: minFiltro,
      ministerioNombre,
      kpis: {
        totalAsignaciones: total,
        completadas,
        confirmadas,
        pendientes,
        tasaCumplimientoPct:
          total > 0 ? Math.round((completadas / total) * 100) : 0,
        personasParticipantes: personasUnicas
      },
      porTipoTarea: [...porTipoMap.values()]
        .map((t) => ({
          tipoTareaId: t.tipoTareaId,
          nombre: t.nombre,
          color: t.color,
          icono: t.icono,
          totalAsignaciones: t.total,
          completadas: t.completadas,
          pendientes: t.pendientes,
          porcentajeDelTotal:
            total > 0 ? Math.round((t.total / total) * 100) : 0
        }))
        .sort((a, b) => b.totalAsignaciones - a.totalAsignaciones),
      porPersona: [...porPersonaMap.values()]
        .map((p) => ({
          personaId: p.personaId,
          nombreCompleto: p.nombreCompleto,
          totalAsignaciones: p.total,
          completadas: p.completadas,
          tiposPrincipales: [...p.tipos.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([nombre]) => nombre)
        }))
        .sort((a, b) => b.totalAsignaciones - a.totalAsignaciones),
      proximasAsignaciones
    };
  }

  @Post("exportar-tabla")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Exportar cualquier listado filtrado (Personas, Encuentros, Asistencia, Temas o Tareas) a PDF con gráficos/KPIs o Excel CSV"
  })
  public async exportarTablaFiltrada(
    @Body() body: unknown,
    @Res() res: HttpDownloadResponse
  ): Promise<void> {
    const dto = validarConZod(ExportarTablaPersonalizadaSchema, body);
    const archivo = await this.reporteFormatter.generar(
      {
        titulo: dto.titulo,
        subtitulo: dto.subtitulo || "Iglesia Río de Vida (Río II)",
        nombreArchivoBase: dto.nombreArchivoBase,
        fechaGeneracion: new Date(),
        columnas: dto.columnas,
        proporcionesColumnas: dto.proporcionesColumnas,
        filas: dto.filas,
        resumen: dto.resumen,
        kpiCards: dto.kpiCards,
        graficos: dto.graficos
      },
      dto.formato
    );

    res.setHeader("Content-Type", archivo.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${archivo.filename}"`
    );
    res.send(Buffer.from(archivo.buffer));
  }

  @Get("exportar")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({
    summary: "Exportar reporte oficial en CSV o PDF",
    description:
      "Genera descarga binaria en formato CSV (con BOM UTF-8 para Excel) o PDF institucional de Iglesia Río de Vida. Nunca incluye datos confidenciales (RN-06)."
  })
  @ApiQuery({
    name: "tipo",
    required: true,
    enum: ["directorio", "ministerios", "seguimiento", "cumpleanos"]
  })
  @ApiQuery({
    name: "formato",
    required: true,
    enum: ["csv", "pdf"]
  })
  @ApiQuery({ name: "desde", required: false, type: String })
  @ApiQuery({ name: "hasta", required: false, type: String })
  public async exportar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Res() res: HttpDownloadResponse,
    @Query("tipo") tipo?: string,
    @Query("formato") formato?: string,
    @Query("desde") desde?: string,
    @Query("hasta") hasta?: string
  ): Promise<void> {
    const query = validarConZod(ExportarReporteQuerySchema, {
      tipo,
      formato,
      desde: desde && desde.trim().length > 0 ? desde.trim() : undefined,
      hasta: hasta && hasta.trim().length > 0 ? hasta.trim() : undefined
    });

    const archivo = await this.exportarReporteUseCase.ejecutar({
      actorUsuarioId: usuario.userId,
      tipo: query.tipo,
      formato: query.formato,
      desde: query.desde,
      hasta: query.hasta
    });

    res.setHeader("Content-Type", archivo.contentType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${archivo.filename}"`
    );
    res.send(Buffer.from(archivo.buffer));
  }
}
