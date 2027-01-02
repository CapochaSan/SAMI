import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { ICipherService } from "@sami/application";
import {
  AccesoNotaCelulaDto,
  ActualizarCelulaSchema,
  ActualizarEncuentroCelulaSchema,
  ActualizarRolIntegranteCelulaSchema,
  AgregarIntegrantesCelulaSchema,
  AsistenciaEncuentroItemDto,
  CelulaDetalleDto,
  CelulaResumenDto,
  CompartirNotaCelulaSchema,
  CrearCelulaSchema,
  CrearEncuentroCelulaSchema,
  CrearNotaPersonalCelulaSchema,
  CrearSeguimientoCelulaSchema,
  EncuentroCelulaDetalleDto,
  EncuentroCelulaResumenDto,
  EstadoPersonaDto,
  FrecuenciaCelulaDto,
  GuardarAsistenciaEncuentroSchema,
  IntegranteCelulaDto,
  NotaPersonalCelulaVisibleDto,
  RevocarAccesoNotaCelulaSchema,
  RolEnCelulaDto,
  RolSistema,
  SeguimientoCelulaDto,
  TipoSeguimientoCelulaDto,
  VincularMaterialesCelulaSchema
} from "@sami/contracts";
import { SupabaseStorageService } from "../infrastructure/storage/supabase-storage.service";
import { AuditoriaSistemaService } from "../infrastructure/audit/auditoria-sistema.service";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { PermisosMinisterioService } from "../infrastructure/auth/permisos-ministerio.service";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { validarConZod } from "../infrastructure/http/zod-validation.pipe";
import { CelulaAsistenciaRecordatorioService } from "../infrastructure/notifications/celula-asistencia-recordatorio.service";
import { CIPHER_SERVICE } from "../infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../infrastructure/prisma/prisma.service";

interface CelulaRow {
  id: string;
  iglesia_id: string;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  ministerio_color: string | null;
  nombre: string;
  descripcion: string;
  dia_semana: number | null;
  horario: string | null;
  hora_fin?: string | null;
  frecuencia: FrecuenciaCelulaDto;
  lugar: string;
  color_acento: string;
  activa: boolean;
  umbral_ausencias_consecutivas?: number | null;
}

interface IntegranteCelulaRow {
  celula_id: string;
  persona_id: string;
  rol_en_celula: RolEnCelulaDto;
  fecha_ingreso: Date;
  nombre: string;
  apellido: string;
  telefono_normalizado: string | null;
  estado: EstadoPersonaDto;
  fecha_nacimiento: Date | null;
}

interface SeguimientoCelulaRow {
  id: string;
  celula_id: string;
  persona_id: string | null;
  persona_nombre: string | null;
  autor_usuario_id: string;
  autor_email: string;
  tipo: TipoSeguimientoCelulaDto;
  fecha: Date;
  nota: string;
  creado_en: Date;
}

interface ConteoRow {
  celula_id: string;
  total: bigint | number;
}

interface EncuentroRow {
  id: string;
  celula_id: string;
  celula_nombre: string;
  celula_color: string;
  ministerio_id: string | null;
  fecha: Date;
  tema: string;
  lugar: string;
  notas_generales: string;
  material_id: string | null;
  material_titulo: string | null;
  creado_en: Date;
  total_presentes: bigint | number;
  total_integrantes: bigint | number;
}

interface NotaCelulaRow {
  id: string;
  celula_id: string;
  celula_nombre: string;
  persona_id: string;
  persona_nombre: string;
  autor_usuario_id: string;
  autor_email: string;
  titulo_resumen: string;
  contenido_cifrado: string;
  creado_en: Date;
}

interface AccesoNotaCelulaRow {
  nota_id: string;
  usuario_destinatario_id: string;
  email_destinatario: string;
  motivo: string;
  fecha_otorgamiento: Date;
}

function calcularEdad(fecha: Date | null): number | null {
  if (!fecha) return null;
  const hoy = new Date();
  let edad = hoy.getFullYear() - fecha.getFullYear();
  const mes = hoy.getMonth() - fecha.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < fecha.getDate())) {
    edad -= 1;
  }
  return Math.max(0, edad);
}

function parsearFechaEncuentro(raw: string): Date {
  const limpio = raw.trim();
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(limpio);
  const sinZona = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(limpio);
  const d = new Date(
    soloFecha
      ? `${limpio}T12:00:00-03:00`
      : sinZona
        ? `${limpio}-03:00`
        : limpio
  );
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException("La fecha ingresada no es válida.");
  }
  return d;
}

@ApiTags("Células, Encuentros, Asistencia y Seguimiento Personal")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("celulas")
export class CelulasController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterioService: PermisosMinisterioService,
    @Inject(CIPHER_SERVICE) private readonly cipher: ICipherService,
    @Inject(CelulaAsistenciaRecordatorioService)
    private readonly recordatorioService: CelulaAsistenciaRecordatorioService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService,
    @Optional()
    @Inject(SupabaseStorageService)
    private readonly storage?: SupabaseStorageService
  ) {}

  private async hidratarDetalle(
    iglesiaId: string,
    celulaId: string,
    puedeGestionar?: boolean
  ): Promise<CelulaDetalleDto | null> {
    const celulaRows = await this.prisma.$queryRaw<CelulaRow[]>`
      SELECT
        c.id,
        c.iglesia_id,
        c.ministerio_id,
        m.nombre AS ministerio_nombre,
        m.color_acento AS ministerio_color,
        c.nombre,
        c.descripcion,
        c.dia_semana,
        c.horario,
        c.hora_fin,
        c.frecuencia,
        c.lugar,
        c.color_acento,
        c.activa,
        c.umbral_ausencias_consecutivas
      FROM celulas c
      LEFT JOIN ministerios m ON m.id = c.ministerio_id
      WHERE c.id = ${celulaId}
        AND c.iglesia_id = ${iglesiaId}
        AND c.activa = true
      LIMIT 1
    `;

    const c = celulaRows[0];
    if (!c) return null;

    const [intRows, segRows] = await Promise.all([
      this.prisma.$queryRaw<IntegranteCelulaRow[]>`
        SELECT
          ic.celula_id,
          ic.persona_id,
          ic.rol_en_celula,
          ic.fecha_ingreso,
          p.nombre,
          p.apellido,
          p.telefono_normalizado,
          p.estado,
          p.fecha_nacimiento
        FROM integrantes_celula ic
        INNER JOIN personas p ON p.id = ic.persona_id
        WHERE ic.celula_id = ${celulaId}
          AND ic.activo = true
          AND p.eliminado = false
        ORDER BY p.nombre ASC, p.apellido ASC
      `,
      this.prisma.$queryRaw<SeguimientoCelulaRow[]>`
        SELECT
          s.id,
          s.celula_id,
          s.persona_id,
          CASE WHEN p.id IS NOT NULL THEN p.nombre || ' ' || p.apellido ELSE NULL END AS persona_nombre,
          s.autor_usuario_id,
          s.autor_email,
          s.tipo,
          s.fecha,
          s.nota,
          s.creado_en
        FROM seguimientos_celula s
        LEFT JOIN personas p ON p.id = s.persona_id
        WHERE s.celula_id = ${celulaId}
        ORDER BY s.fecha DESC, s.creado_en DESC
        LIMIT 100
      `
    ]);

    const encargadosDetalle: IntegranteCelulaDto[] = [];
    const asistentesDetalle: IntegranteCelulaDto[] = [];

    for (const r of intRows) {
      const dto: IntegranteCelulaDto = {
        personaId: r.persona_id,
        nombreCompleto: `${r.nombre} ${r.apellido}`,
        telefono: r.telefono_normalizado,
        estado: r.estado,
        edad: calcularEdad(r.fecha_nacimiento),
        rolEnCelula: r.rol_en_celula,
        fechaIngreso: r.fecha_ingreso.toISOString()
      };
      if (r.rol_en_celula === "ENCARGADO") {
        encargadosDetalle.push(dto);
      } else {
        asistentesDetalle.push(dto);
      }
    }

    const seguimientos: SeguimientoCelulaDto[] = segRows.map((s) => ({
      id: s.id,
      celulaId: s.celula_id,
      personaId: s.persona_id,
      personaNombre: s.persona_nombre,
      autorUsuarioId: s.autor_usuario_id,
      autorEmail: s.autor_email,
      tipo: s.tipo,
      fecha: s.fecha.toISOString(),
      nota: s.nota,
      creadoEn: s.creado_en.toISOString()
    }));

    return {
      id: c.id,
      nombre: c.nombre,
      descripcion: c.descripcion,
      ministerioId: c.ministerio_id,
      ministerioNombre: c.ministerio_nombre,
      ministerioColor: c.ministerio_color,
      diaSemana: c.dia_semana,
      horario: c.horario,
      horaFin: c.hora_fin ?? null,
      frecuencia: c.frecuencia,
      lugar: c.lugar,
      colorAcento: c.color_acento || "#005A70",
      activa: c.activa,
      umbralAusenciasConsecutivas: c.umbral_ausencias_consecutivas ?? null,
      encargados: encargadosDetalle.map((e) => ({
        personaId: e.personaId,
        nombreCompleto: e.nombreCompleto
      })),
      totalEncargados: encargadosDetalle.length,
      totalAsistentes: asistentesDetalle.length,
      totalSeguimientos: seguimientos.length,
      encargadosDetalle,
      asistentesDetalle,
      seguimientos,
      puedeGestionar
    };
  }

  private async hidratarEncuentroDetalle(
    iglesiaId: string,
    encuentroId: string,
    puedeGestionar: boolean
  ): Promise<EncuentroCelulaDetalleDto | null> {
    const rows = await this.prisma.$queryRaw<EncuentroRow[]>`
      SELECT
        e.id,
        e.celula_id,
        c.nombre AS celula_nombre,
        c.color_acento AS celula_color,
        c.ministerio_id,
        e.fecha,
        e.tema,
        e.lugar,
        e.notas_generales,
        e.material_id,
        mat.titulo AS material_titulo,
        e.creado_en,
        COALESCE((SELECT COUNT(*) FROM asistencias_encuentro_celula a WHERE a.encuentro_id = e.id AND a.presente = true), 0)::int AS total_presentes,
        COALESCE((SELECT COUNT(*) FROM integrantes_celula ic INNER JOIN personas p ON p.id = ic.persona_id WHERE ic.celula_id = e.celula_id AND ic.activo = true AND p.eliminado = false), 0)::int AS total_integrantes
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      LEFT JOIN materiales mat ON mat.id = e.material_id
      WHERE e.id = ${encuentroId} AND e.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const enc = rows[0];
    if (!enc) return null;

    const [miembros, asistRows] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          persona_id: string;
          nombre: string;
          apellido: string;
          rol_en_celula: RolEnCelulaDto;
        }>
      >`
        SELECT ic.persona_id, p.nombre, p.apellido, ic.rol_en_celula
        FROM integrantes_celula ic
        INNER JOIN personas p ON p.id = ic.persona_id
        WHERE ic.celula_id = ${enc.celula_id}
          AND ic.activo = true
          AND p.eliminado = false
        ORDER BY ic.rol_en_celula ASC, p.nombre ASC, p.apellido ASC
      `,
      this.prisma.$queryRaw<
        Array<{ persona_id: string; presente: boolean; nota: string }>
      >`
        SELECT persona_id, presente, nota
        FROM asistencias_encuentro_celula
        WHERE encuentro_id = ${encuentroId}
      `
    ]);

    const mapaAsist = new Map(asistRows.map((a) => [a.persona_id, a]));
    const asistencias: AsistenciaEncuentroItemDto[] = miembros.map((m) => {
      const reg = mapaAsist.get(m.persona_id);
      return {
        personaId: m.persona_id,
        nombreCompleto: `${m.nombre} ${m.apellido}`,
        rolEnCelula: m.rol_en_celula,
        presente: reg ? Boolean(reg.presente) : false,
        nota: reg?.nota ?? ""
      };
    });

    const totalPresentes = asistencias.filter((a) => a.presente).length;

    return {
      id: enc.id,
      celulaId: enc.celula_id,
      celulaNombre: enc.celula_nombre,
      celulaColor: enc.celula_color || "#005A70",
      fecha: enc.fecha.toISOString(),
      tema: enc.tema,
      lugar: enc.lugar,
      notasGenerales: enc.notas_generales,
      materialId: enc.material_id ?? null,
      materialTitulo: enc.material_titulo ?? null,
      totalPresentes,
      totalIntegrantes: asistencias.length,
      creadoEn: enc.creado_en.toISOString(),
      asistencias,
      puedeGestionar
    };
  }

  // =========================================================================
  // 1. LISTAR CÉLULAS (control estricto por rol: Encargado / verTodasCelulas / Ministerio)
  // =========================================================================

  @Get()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar células visibles para el usuario (propias, por ministerio o todas si tiene permiso)"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: CelulaResumenDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const minFiltro = ministerioId?.trim();

    if (minFiltro && minFiltro !== "SIN_MINISTERIO") {
      if (!alcance.puedeVer(minFiltro)) {
        return { total: 0, items: [] };
      }
    } else if (!alcance.puedeAccederCelulas) {
      return { total: 0, items: [] };
    }

    const [celulaRows, intRows, segCountRows] = await Promise.all([
      this.prisma.$queryRaw<CelulaRow[]>`
        SELECT
          c.id,
          c.iglesia_id,
          c.ministerio_id,
          m.nombre AS ministerio_nombre,
          m.color_acento AS ministerio_color,
          c.nombre,
          c.descripcion,
          c.dia_semana,
          c.horario,
        c.hora_fin,
          c.frecuencia,
          c.lugar,
          c.color_acento,
          c.activa,
          c.umbral_ausencias_consecutivas
        FROM celulas c
        LEFT JOIN ministerios m ON m.id = c.ministerio_id
        WHERE c.iglesia_id = ${iglesiaId}
          AND c.activa = true
        ORDER BY c.nombre ASC
      `,
      this.prisma.$queryRaw<IntegranteCelulaRow[]>`
        SELECT
          ic.celula_id,
          ic.persona_id,
          ic.rol_en_celula,
          ic.fecha_ingreso,
          p.nombre,
          p.apellido,
          p.telefono_normalizado,
          p.estado,
          p.fecha_nacimiento
        FROM integrantes_celula ic
        INNER JOIN celulas c ON c.id = ic.celula_id
        INNER JOIN personas p ON p.id = ic.persona_id
        WHERE c.iglesia_id = ${iglesiaId}
          AND c.activa = true
          AND ic.activo = true
          AND p.eliminado = false
        ORDER BY p.nombre ASC
      `,
      this.prisma.$queryRaw<ConteoRow[]>`
        SELECT s.celula_id, COUNT(*)::int AS total
        FROM seguimientos_celula s
        INNER JOIN celulas c ON c.id = s.celula_id
        WHERE c.iglesia_id = ${iglesiaId} AND c.activa = true
        GROUP BY s.celula_id
      `
    ]);

    const encPorCelula = new Map<
      string,
      Array<{ personaId: string; nombreCompleto: string }>
    >();
    const asistCountPorCelula = new Map<string, number>();

    for (const r of intRows) {
      if (r.rol_en_celula === "ENCARGADO") {
        const lista = encPorCelula.get(r.celula_id) ?? [];
        lista.push({
          personaId: r.persona_id,
          nombreCompleto: `${r.nombre} ${r.apellido}`
        });
        encPorCelula.set(r.celula_id, lista);
      } else {
        asistCountPorCelula.set(
          r.celula_id,
          (asistCountPorCelula.get(r.celula_id) ?? 0) + 1
        );
      }
    }

    const segCountPorCelula = new Map<string, number>();
    for (const sc of segCountRows) {
      segCountPorCelula.set(sc.celula_id, Number(sc.total));
    }

    const ultimoRecLogs =
      celulaRows.length > 0 && this.prisma?.logNotificacionRecord
        ? await this.prisma.logNotificacionRecord.findMany({
            where: {
              entidadTipo: "CELULA",
              entidadId: { in: celulaRows.map((c) => c.id) },
              tipo: {
                in: [
                  "RECORDATORIO_ASISTENCIA_CELULA",
                  "RECORDATORIO_MASIVO_CELULAS"
                ]
              }
            },
            orderBy: { createdAt: "desc" },
            select: { entidadId: true, createdAt: true }
          })
        : [];
    const ultimoRecMap = new Map<string, string>();
    for (const l of ultimoRecLogs) {
      if (!ultimoRecMap.has(l.entidadId)) {
        ultimoRecMap.set(l.entidadId, l.createdAt.toISOString());
      }
    }

    let items: Array<CelulaResumenDto & { ultimoRecordatorioAt?: string | null }> =
      celulaRows
      .filter((c) => {
        if (minFiltro && minFiltro !== "SIN_MINISTERIO") {
          return (
            c.ministerio_id === minFiltro &&
            alcance.puedeVerCelula(c.id, c.ministerio_id)
          );
        }
        return alcance.puedeVerCelula(c.id, c.ministerio_id);
      })
      .map((c) => {
        const encargados = encPorCelula.get(c.id) ?? [];
        return {
          id: c.id,
          nombre: c.nombre,
          descripcion: c.descripcion,
          ministerioId: c.ministerio_id,
          ministerioNombre: c.ministerio_nombre,
          ministerioColor: c.ministerio_color,
          diaSemana: c.dia_semana,
          horario: c.horario,
      horaFin: c.hora_fin ?? null,
          frecuencia: c.frecuencia,
          lugar: c.lugar,
          colorAcento: c.color_acento || "#005A70",
          activa: c.activa,
          umbralAusenciasConsecutivas: c.umbral_ausencias_consecutivas ?? null,
          encargados,
          totalEncargados: encargados.length,
          totalAsistentes: asistCountPorCelula.get(c.id) ?? 0,
          totalSeguimientos: segCountPorCelula.get(c.id) ?? 0,
          ultimoRecordatorioAt: ultimoRecMap.get(c.id) ?? null
        };
      });

    if (minFiltro === "SIN_MINISTERIO") {
      items = items.filter((c) => c.ministerioId === null);
    }

    return {
      total: items.length,
      items
    };
  }

  // =========================================================================
  // 2. ENCUENTROS Y ASISTENCIA (rutas estáticas ANTES de :id)
  // =========================================================================

  @Get("encuentros/listado")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar encuentros de las células visibles con tema, lugar y conteo de asistencia"
  })
  public async listarEncuentros(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("celulaId") celulaId?: string,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: EncuentroCelulaResumenDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    if (celulaId) {
      const celCheck = await this.prisma.$queryRaw<
        Array<{ id: string; ministerio_id: string | null }>
      >`
        SELECT id, ministerio_id FROM celulas WHERE id = ${celulaId} AND iglesia_id = ${iglesiaId} LIMIT 1
      `;
      if (
        celCheck[0] &&
        !alcance.puedeVerEncuentrosCelula(celCheck[0].id, celCheck[0].ministerio_id)
      ) {
        throw new ForbiddenException(
          "No tenés permisos para ver los encuentros de esta célula."
        );
      }
    }

    const rows = await this.prisma.$queryRaw<EncuentroRow[]>`
      SELECT
        e.id,
        e.celula_id,
        c.nombre AS celula_nombre,
        c.color_acento AS celula_color,
        c.ministerio_id,
        e.fecha,
        e.tema,
        e.lugar,
        e.notas_generales,
        e.material_id,
        mat.titulo AS material_titulo,
        e.creado_en,
        COALESCE((SELECT COUNT(*) FROM asistencias_encuentro_celula a WHERE a.encuentro_id = e.id AND a.presente = true), 0)::int AS total_presentes,
        COALESCE((SELECT COUNT(*) FROM integrantes_celula ic INNER JOIN personas p ON p.id = ic.persona_id WHERE ic.celula_id = e.celula_id AND ic.activo = true AND p.eliminado = false), 0)::int AS total_integrantes
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      LEFT JOIN materiales mat ON mat.id = e.material_id
      WHERE e.iglesia_id = ${iglesiaId}
        AND c.activa = true
      ORDER BY e.fecha DESC, e.creado_en DESC
      LIMIT 120
    `;

    const filtrados = rows.filter((r) => {
      if (celulaId && r.celula_id !== celulaId) return false;
      if (ministerioId && r.ministerio_id !== ministerioId) return false;
      return alcance.puedeVerEncuentrosCelula(r.celula_id, r.ministerio_id);
    });

    const items: EncuentroCelulaResumenDto[] = filtrados.map((r) => ({
      id: r.id,
      celulaId: r.celula_id,
      celulaNombre: r.celula_nombre,
      celulaColor: r.celula_color || "#005A70",
      fecha: r.fecha.toISOString(),
      tema: r.tema,
      lugar: r.lugar,
      notasGenerales: r.notas_generales,
      materialId: r.material_id ?? null,
      materialTitulo: r.material_titulo ?? null,
      totalPresentes: Number(r.total_presentes),
      totalIntegrantes: Number(r.total_integrantes),
      creadoEn: r.creado_en.toISOString()
    }));

    return { total: items.length, items };
  }

  @Get("encuentros/:encuentroId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Obtener detalle de un encuentro con lista completa de asistencia"
  })
  public async obtenerEncuentro(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("encuentroId") encuentroId: string
  ): Promise<EncuentroCelulaDetalleDto> {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const meta = await this.prisma.$queryRaw<
      Array<{ celula_id: string; ministerio_id: string | null }>
    >`
      SELECT e.celula_id, c.ministerio_id
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      WHERE e.id = ${encuentroId} AND e.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const m = meta[0];
    if (!m) {
      throw new NotFoundException("No se encontró el encuentro.");
    }
    if (!alcance.puedeVerEncuentrosCelula(m.celula_id, m.ministerio_id)) {
      throw new ForbiddenException(
        "No tenés permisos para ver los encuentros de esta célula."
      );
    }

    const puedeGestionar = alcance.puedeGestionarCelula(
      m.celula_id,
      m.ministerio_id
    );
    const det = await this.hidratarEncuentroDetalle(
      iglesiaId,
      encuentroId,
      puedeGestionar
    );
    if (!det) {
      throw new NotFoundException("No se encontró el encuentro.");
    }
    return det;
  }

  @Patch("encuentros/:encuentroId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Actualizar tema, fecha, lugar o notas generales de un encuentro"
  })
  public async actualizarEncuentro(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("encuentroId") encuentroId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarEncuentroCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const rows = await this.prisma.$queryRaw<
      Array<{
        celula_id: string;
        ministerio_id: string | null;
        fecha: Date;
        tema: string;
        lugar: string;
        notas_generales: string;
        material_id: string | null;
      }>
    >`
      SELECT e.celula_id, c.ministerio_id, e.fecha, e.tema, e.lugar, e.notas_generales, e.material_id
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      WHERE e.id = ${encuentroId} AND e.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) throw new NotFoundException("No se encontró el encuentro.");
    if (!alcance.puedeGestionarCelula(actual.celula_id, actual.ministerio_id)) {
      throw new ForbiddenException(
        "No tenés permisos de edición en esta célula."
      );
    }

    const nuevaFecha = dto.fecha
      ? parsearFechaEncuentro(dto.fecha)
      : actual.fecha;

    const materialIdFinal =
      dto.materialId !== undefined ? dto.materialId : actual.material_id;

    await this.prisma.$executeRaw`
      UPDATE encuentros_celula
      SET
        fecha = ${nuevaFecha},
        tema = ${dto.tema ?? actual.tema},
        lugar = ${dto.lugar ?? actual.lugar},
        notas_generales = ${dto.notasGenerales ?? actual.notas_generales},
        material_id = ${materialIdFinal},
        actualizado_en = NOW()
      WHERE id = ${encuentroId} AND iglesia_id = ${iglesiaId}
    `;

    const encuentro = await this.hidratarEncuentroDetalle(
      iglesiaId,
      encuentroId,
      true
    );
    return {
      encuentro,
      mensaje: "Encuentro actualizado correctamente."
    };
  }

  @Put("encuentros/:encuentroId/asistencia")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Guardar la asistencia de los integrantes para un encuentro"
  })
  public async guardarAsistencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("encuentroId") encuentroId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(GuardarAsistenciaEncuentroSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const rows = await this.prisma.$queryRaw<
      Array<{ celula_id: string; ministerio_id: string | null }>
    >`
      SELECT e.celula_id, c.ministerio_id
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      WHERE e.id = ${encuentroId} AND e.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const meta = rows[0];
    if (!meta) throw new NotFoundException("No se encontró el encuentro.");
    if (!alcance.puedeGestionarCelula(meta.celula_id, meta.ministerio_id)) {
      throw new ForbiddenException(
        "No tenés permisos para tomar asistencia en esta célula."
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.asistencias) {
        await tx.$executeRaw`
          INSERT INTO asistencias_encuentro_celula (
            id, encuentro_id, persona_id, presente, nota, actualizado_en
          ) VALUES (
            ${randomUUID()},
            ${encuentroId},
            ${item.personaId},
            ${item.presente},
            ${item.nota ?? ""},
            NOW()
          )
          ON CONFLICT (encuentro_id, persona_id) DO UPDATE
          SET presente = EXCLUDED.presente,
              nota = EXCLUDED.nota,
              actualizado_en = NOW()
        `;
      }
    });

    const encuentro = await this.hidratarEncuentroDetalle(
      iglesiaId,
      encuentroId,
      true
    );
    return {
      encuentro,
      mensaje: "Asistencia guardada correctamente."
    };
  }

  @Delete("encuentros/:encuentroId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Eliminar un encuentro de célula" })
  public async eliminarEncuentro(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("encuentroId") encuentroId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const rows = await this.prisma.$queryRaw<
      Array<{ celula_id: string; ministerio_id: string | null }>
    >`
      SELECT e.celula_id, c.ministerio_id
      FROM encuentros_celula e
      INNER JOIN celulas c ON c.id = e.celula_id
      WHERE e.id = ${encuentroId} AND e.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const meta = rows[0];
    if (!meta) throw new NotFoundException("No se encontró el encuentro.");
    if (!alcance.puedeGestionarCelula(meta.celula_id, meta.ministerio_id)) {
      throw new ForbiddenException(
        "No tenés permisos para eliminar este encuentro."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM encuentros_celula WHERE id = ${encuentroId} AND iglesia_id = ${iglesiaId}
    `;
    return { eliminada: true, mensaje: "Encuentro eliminado." };
  }

  // =========================================================================
  // 2B. RECORDATORIOS DE ASISTENCIA POR EMAIL (Manual por Pastor/Admin)
  // =========================================================================

  @Get("pendientes-asistencia")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.PASTOR_ANCIANO)
  @ApiOperation({
    summary:
      "Listar células activas sin encuentro registrado en los últimos N días"
  })
  public async listarPendientesAsistencia(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("dias") diasRaw?: string
  ) {
    const dias = diasRaw ? Number(diasRaw) : 7;
    return this.recordatorioService.listarCelulasPendientesAsistencia(
      usuario.iglesiaId!,
      Number.isFinite(dias) ? dias : 7
    );
  }

  @Post("recordar-asistencia-pendientes")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.PASTOR_ANCIANO)
  @ApiOperation({
    summary:
      "Enviar recordatorio selectivo a células pendientes respetando cooldown de 24 hs"
  })
  public async recordarAsistenciaPendientes(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body?: { celulaIds?: string[] }
  ) {
    const celulaIds = Array.isArray(body?.celulaIds) ? body.celulaIds : [];
    return this.recordatorioService.recordarAsistenciaPendientes({
      iglesiaId: usuario.iglesiaId!,
      celulaIds,
      enviadoPorId: usuario.userId
    });
  }

  @Post("recordatorio-asistencia/enviar")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Enviar recordatorio manual por email a los encargados de células pendientes (o a una célula específica)"
  })
  public async enviarRecordatorioAsistenciaMasivo(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body()
    body?: {
      celulaId?: string;
      soloPendientes?: boolean;
      mensajePastor?: string;
    }
  ) {
    return this.recordatorioService.procesarRecordatorios({
      iglesiaId: usuario.iglesiaId!,
      celulaId: body?.celulaId?.trim() || undefined,
      soloVencidas: body?.soloPendientes ?? false,
      esManual: true,
      enviadoPorId: usuario.userId,
      mensajePastor: body?.mensajePastor ?? null
    });
  }

  @Post(":id/recordatorio-asistencia")
  @HttpCode(HttpStatus.OK)
  @Roles(RolSistema.ADMIN_PASTOR)
  @ApiOperation({
    summary:
      "Enviar recordatorio manual por email a los encargados de una célula puntual"
  })
  public async enviarRecordatorioAsistenciaCelula(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") celulaId: string,
    @Body() body?: { mensajePastor?: string }
  ) {
    return this.recordatorioService.procesarRecordatorios({
      iglesiaId: usuario.iglesiaId!,
      celulaId,
      soloVencidas: false,
      esManual: true,
      enviadoPorId: usuario.userId,
      mensajePastor: body?.mensajePastor ?? null
    });
  }

  // =========================================================================
  // 3. NOTAS PERSONALES PRIVADAS Y COMPARTIBLES (AES-256-GCM + ACL)
  // =========================================================================

  @Get("notas-personales/mias")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar notas personales privadas de seguimiento en células (propias y compartidas conmigo)"
  })
  public async listarNotasPersonales(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("celulaId") celulaId?: string
  ): Promise<{
    propias: NotaPersonalCelulaVisibleDto[];
    misNotas: NotaPersonalCelulaVisibleDto[];
    compartidasConmigo: NotaPersonalCelulaVisibleDto[];
  }> {
    const userId = usuario.userId;

    const rows = await this.prisma.$queryRaw<NotaCelulaRow[]>`
      SELECT DISTINCT
        n.id,
        n.celula_id,
        c.nombre AS celula_nombre,
        n.persona_id,
        p.nombre || ' ' || p.apellido AS persona_nombre,
        n.autor_usuario_id,
        u.email AS autor_email,
        n.titulo_resumen,
        n.contenido_cifrado,
        n.creado_en
      FROM notas_personales_celula n
      INNER JOIN celulas c ON c.id = n.celula_id
      INNER JOIN personas p ON p.id = n.persona_id
      INNER JOIN usuarios u ON u.id = n.autor_usuario_id
      LEFT JOIN accesos_nota_celula a
        ON a.nota_id = n.id
        AND a.usuario_destinatario_id = ${userId}
        AND a.activo = true
      WHERE (n.autor_usuario_id = ${userId} OR a.id IS NOT NULL)
        AND c.iglesia_id = ${usuario.iglesiaId!}
      ORDER BY n.creado_en DESC
      LIMIT 120
    `;

    const filtradas = celulaId
      ? rows.filter((r) => r.celula_id === celulaId)
      : rows;

    const notaIdsPropias = filtradas
      .filter((r) => r.autor_usuario_id === userId)
      .map((r) => r.id);

    const accesosPorNota = new Map<string, AccesoNotaCelulaDto[]>();
    if (notaIdsPropias.length > 0) {
      const accRows = await this.prisma.$queryRaw<AccesoNotaCelulaRow[]>`
        SELECT
          a.nota_id,
          a.usuario_destinatario_id,
          u.email AS email_destinatario,
          a.motivo,
          a.fecha_otorgamiento
        FROM accesos_nota_celula a
        INNER JOIN usuarios u ON u.id = a.usuario_destinatario_id
        WHERE a.nota_id = ANY(${notaIdsPropias}::text[])
          AND a.activo = true
        ORDER BY a.fecha_otorgamiento DESC
      `;
      for (const ar of accRows) {
        const lista = accesosPorNota.get(ar.nota_id) ?? [];
        lista.push({
          usuarioDestinatarioId: ar.usuario_destinatario_id,
          emailDestinatario: ar.email_destinatario,
          motivo: ar.motivo,
          fechaOtorgamiento: ar.fecha_otorgamiento.toISOString()
        });
        accesosPorNota.set(ar.nota_id, lista);
      }
    }

    const propias: NotaPersonalCelulaVisibleDto[] = [];
    const compartidasConmigo: NotaPersonalCelulaVisibleDto[] = [];

    for (const r of filtradas) {
      const contenido = await this.cipher.decrypt(r.contenido_cifrado);
      const esAutor = r.autor_usuario_id === userId;
      const dto: NotaPersonalCelulaVisibleDto = {
        id: r.id,
        celulaId: r.celula_id,
        celulaNombre: r.celula_nombre,
        personaId: r.persona_id,
        personaNombre: r.persona_nombre,
        autorUsuarioId: r.autor_usuario_id,
        autorEmail: r.autor_email,
        esAutor,
        tituloResumen: r.titulo_resumen,
        contenido,
        creadoEn: r.creado_en.toISOString(),
        accesosActivos: esAutor ? (accesosPorNota.get(r.id) ?? []) : []
      };
      if (esAutor) propias.push(dto);
      else compartidasConmigo.push(dto);
    }

    return { propias, misNotas: propias, compartidasConmigo };
  }

  @Post("notas-personales")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Crear una nota privada cifrada para seguimiento personal de un miembro de la célula"
  })
  public async crearNotaPersonal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearNotaPersonalCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    const cel = await this.hidratarDetalle(iglesiaId, dto.celulaId);
    if (!cel) throw new NotFoundException("No se encontró la célula.");
    if (!alcance.puedeGestionarCelula(cel.id, cel.ministerioId)) {
      throw new ForbiddenException(
        "Solo los encargados de esta célula o administradores pueden crear notas personales aquí."
      );
    }

    const contenidoCifrado = await this.cipher.encrypt(dto.contenido);
    const id = randomUUID();
    const ahora = new Date();

    await this.prisma.$executeRaw`
      INSERT INTO notas_personales_celula (
        id, celula_id, persona_id, autor_usuario_id,
        titulo_resumen, contenido_cifrado, creado_en, actualizado_en
      ) VALUES (
        ${id},
        ${dto.celulaId},
        ${dto.personaId},
        ${usuario.userId},
        ${dto.tituloResumen},
        ${contenidoCifrado},
        ${ahora},
        ${ahora}
      )
    `;

    return {
      id,
      mensaje: "Nota privada guardada y cifrada correctamente."
    };
  }

  @Post("notas-personales/:notaId/compartir")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Compartir una nota privada propia de célula con otro usuario"
  })
  public async compartirNotaPersonal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("notaId") notaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CompartirNotaCelulaSchema, body);
    if (dto.destinatarioUsuarioId === usuario.userId) {
      throw new BadRequestException("No podés compartir una nota con vos mismo.");
    }

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; autor_usuario_id: string }>
    >`
      SELECT id, autor_usuario_id FROM notas_personales_celula WHERE id = ${notaId} LIMIT 1
    `;
    const nota = rows[0];
    if (!nota) throw new NotFoundException("No se encontró la nota.");
    if (nota.autor_usuario_id !== usuario.userId) {
      throw new ForbiddenException(
        "Solo el autor de la nota puede compartirla con otras personas."
      );
    }

    await this.prisma.$executeRaw`
      UPDATE accesos_nota_celula
      SET activo = false, fecha_revocacion = NOW()
      WHERE nota_id = ${notaId}
        AND usuario_destinatario_id = ${dto.destinatarioUsuarioId}
        AND activo = true
    `;

    await this.prisma.$executeRaw`
      INSERT INTO accesos_nota_celula (
        id, nota_id, usuario_destinatario_id, otorgado_por_usuario_id,
        motivo, activo, fecha_otorgamiento
      ) VALUES (
        ${randomUUID()},
        ${notaId},
        ${dto.destinatarioUsuarioId},
        ${usuario.userId},
        ${dto.motivo},
        true,
        NOW()
      )
    `;

    return { mensaje: "Acceso compartido correctamente." };
  }

  @Post("notas-personales/:notaId/revocar")
  @HttpCode(HttpStatus.OK)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Revocar acceso compartido a una nota privada de célula"
  })
  public async revocarNotaPersonal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("notaId") notaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(RevocarAccesoNotaCelulaSchema, body);
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; autor_usuario_id: string }>
    >`
      SELECT id, autor_usuario_id FROM notas_personales_celula WHERE id = ${notaId} LIMIT 1
    `;
    const nota = rows[0];
    if (!nota) throw new NotFoundException("No se encontró la nota.");
    if (nota.autor_usuario_id !== usuario.userId) {
      throw new ForbiddenException(
        "Solo el autor de la nota puede revocar accesos."
      );
    }

    await this.prisma.$executeRaw`
      UPDATE accesos_nota_celula
      SET activo = false, fecha_revocacion = NOW()
      WHERE nota_id = ${notaId}
        AND usuario_destinatario_id = ${dto.destinatarioUsuarioId}
        AND activo = true
    `;

    return { mensaje: "Acceso revocado de inmediato." };
  }

  @Delete("notas-personales/:notaId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Eliminar una nota privada propia de célula" })
  public async eliminarNotaPersonal(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("notaId") notaId: string
  ) {
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; autor_usuario_id: string }>
    >`
      SELECT id, autor_usuario_id FROM notas_personales_celula WHERE id = ${notaId} LIMIT 1
    `;
    const nota = rows[0];
    if (!nota) throw new NotFoundException("No se encontró la nota.");
    if (nota.autor_usuario_id !== usuario.userId) {
      throw new ForbiddenException(
        "Solo el autor puede eliminar su propia nota."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM notas_personales_celula WHERE id = ${notaId}
    `;
    return { eliminada: true, mensaje: "Nota privada eliminada." };
  }

  // =========================================================================
  // 4. CRUD DE CÉLULA INDIVIDUAL Y CREAR ENCUENTRO EN UNA CÉLULA
  // =========================================================================

  @Get(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Obtener detalle completo de una célula" })
  public async obtenerDetalle(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<CelulaDetalleDto & { ultimoRecordatorioAt?: string | null }> {
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const detalle = await this.hidratarDetalle(usuario.iglesiaId!, id);
    if (!detalle) {
      throw new NotFoundException("No se encontró la célula solicitada.");
    }
    if (!alcance.puedeVerCelula(detalle.id, detalle.ministerioId)) {
      throw new ForbiddenException("No tenés acceso a esta célula.");
    }
    const ultimoRec =
      await this.recordatorioService.obtenerUltimoRecordatorioCelula(id);
    return {
      ...detalle,
      ultimoRecordatorioAt: ultimoRec ? ultimoRec.toISOString() : null,
      puedeGestionar: alcance.puedeGestionarCelula(
        detalle.id,
        detalle.ministerioId
      ),
      puedeVerEncuentros: alcance.puedeVerEncuentrosCelula(
        detalle.id,
        detalle.ministerioId
      ),
      puedeGestionarIntegrantes: alcance.puedeGestionarIntegrantesCelula(
        detalle.id,
        detalle.ministerioId
      )
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Crear una nueva célula o grupo pequeño" })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearCelulaSchema, body);
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);

    if (!alcance.esAdminGlobal) {
      if (!dto.ministerioId || !alcance.puedeGestionar(dto.ministerioId)) {
        throw new ForbiddenException(
          "Solo podés crear células en ministerios donde tenés permisos de gestión."
        );
      }
    }

    const id = randomUUID();
    const ahora = new Date();
    const iglesiaId = usuario.iglesiaId!;

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO celulas (
          id, iglesia_id, ministerio_id, nombre, descripcion,
          dia_semana, horario, hora_fin, frecuencia, lugar, color_acento,
          umbral_ausencias_consecutivas, activa, creado_en, actualizado_en
        ) VALUES (
          ${id},
          ${iglesiaId},
          ${dto.ministerioId ?? null},
          ${dto.nombre},
          ${dto.descripcion ?? ""},
          ${dto.diaSemana ?? null},
          ${dto.horario ?? null},
          ${dto.horaFin ?? null},
          ${dto.frecuencia}::"FrecuenciaCelulaDb",
          ${dto.lugar ?? ""},
          ${dto.colorAcento ?? "#005A70"},
          ${dto.umbralAusenciasConsecutivas ?? null},
          true,
          ${ahora},
          ${ahora}
        )
      `;

      const rolesPorPersona = new Map<string, RolEnCelulaDto>();
      for (const pId of dto.asistentesIds) {
        rolesPorPersona.set(pId, "ASISTENTE");
      }
      for (const pId of dto.encargadosIds) {
        rolesPorPersona.set(pId, "ENCARGADO");
      }

      for (const [personaId, rol] of rolesPorPersona.entries()) {
        await tx.$executeRaw`
          INSERT INTO integrantes_celula (
            id, celula_id, persona_id, rol_en_celula, activo, fecha_ingreso
          ) VALUES (
            ${randomUUID()},
            ${id},
            ${personaId},
            ${rol}::"RolEnCelulaDb",
            true,
            ${ahora}
          )
          ON CONFLICT (celula_id, persona_id) DO UPDATE
          SET rol_en_celula = EXCLUDED.rol_en_celula, activo = true
        `;
      }
    });

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Celulas",
      accion: "CELULA_CREADA",
      entidad: "Celula",
      entidadId: id,
      resumen: `${usuario.email} creó la célula "${dto.nombre}".`,
      reversible: false,
      snapshotDespues: {
        nombre: dto.nombre,
        descripcion: dto.descripcion ?? "",
        ministerioId: dto.ministerioId ?? null,
        diaSemana: dto.diaSemana ?? null,
        horario: dto.horario ?? null,
        frecuencia: dto.frecuencia,
        lugar: dto.lugar ?? ""
      }
    });
    return {
      celula,
      mensaje: `¡Célula "${dto.nombre}" creada correctamente!`
    };
  }

  @Post(":id/encuentros")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Crear un encuentro/reunión de célula y registrar asistencia"
  })
  public async crearEncuentro(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") celulaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearEncuentroCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, celulaId);
    if (!actual) throw new NotFoundException("No se encontró la célula.");
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para crear encuentros en esta célula."
      );
    }

    const encId = randomUUID();
    const fecha = parsearFechaEncuentro(dto.fecha);
    const ahora = new Date();
    const presentesSet = new Set(dto.presentesIds ?? []);
    const todosMiembros = [
      ...actual.encargadosDetalle,
      ...actual.asistentesDetalle
    ];

    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO encuentros_celula (
          id, celula_id, iglesia_id, fecha, tema, lugar, notas_generales,
          material_id, creado_por_id, creado_en, actualizado_en
        ) VALUES (
          ${encId},
          ${celulaId},
          ${iglesiaId},
          ${fecha},
          ${dto.tema},
          ${dto.lugar || actual.lugar || ""},
          ${dto.notasGenerales ?? ""},
          ${dto.materialId ?? null},
          ${usuario.userId},
          ${ahora},
          ${ahora}
        )
      `;

      for (const m of todosMiembros) {
        const presente = presentesSet.has(m.personaId);
        await tx.$executeRaw`
          INSERT INTO asistencias_encuentro_celula (
            id, encuentro_id, persona_id, presente, nota, actualizado_en
          ) VALUES (
            ${randomUUID()},
            ${encId},
            ${m.personaId},
            ${presente},
            '',
            ${ahora}
          )
          ON CONFLICT (encuentro_id, persona_id) DO NOTHING
        `;
      }
    });

    const encuentro = await this.hidratarEncuentroDetalle(
      iglesiaId,
      encId,
      true
    );
    return {
      encuentro,
      mensaje: "Encuentro creado correctamente."
    };
  }

  @Patch(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Actualizar datos, día, horario, período o ministerio de una célula"
  })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para modificar esta célula."
      );
    }

    const snapshotAntes = {
      nombre: actual.nombre,
      descripcion: actual.descripcion,
      ministerioId: actual.ministerioId,
      diaSemana: actual.diaSemana,
      horario: actual.horario,
      frecuencia: actual.frecuencia,
      lugar: actual.lugar,
      colorAcento: actual.colorAcento
    };

    const colorFinal = dto.colorHex ?? dto.colorAcento ?? actual.colorAcento;
    const ahora = new Date();
    await this.prisma.$executeRaw`
      UPDATE celulas
      SET
        nombre = ${dto.nombre ?? actual.nombre},
        descripcion = ${dto.descripcion ?? actual.descripcion},
        ministerio_id = ${dto.ministerioId !== undefined ? dto.ministerioId : actual.ministerioId},
        dia_semana = ${dto.diaSemana !== undefined ? dto.diaSemana : actual.diaSemana},
        horario = ${dto.horario !== undefined ? dto.horario : actual.horario},
        hora_fin = ${dto.horaFin !== undefined ? dto.horaFin : (actual.horaFin ?? null)},
        frecuencia = ${dto.frecuencia ?? actual.frecuencia}::"FrecuenciaCelulaDb",
        lugar = ${dto.lugar ?? actual.lugar},
        color_acento = ${colorFinal},
        umbral_ausencias_consecutivas = ${dto.umbralAusenciasConsecutivas !== undefined ? dto.umbralAusenciasConsecutivas : (actual.umbralAusenciasConsecutivas ?? null)},
        actualizado_en = ${ahora}
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    const snapshotDespues = {
      nombre: celula?.nombre ?? dto.nombre ?? actual.nombre,
      descripcion: celula?.descripcion ?? dto.descripcion ?? actual.descripcion,
      ministerioId:
        celula?.ministerioId !== undefined
          ? celula.ministerioId
          : actual.ministerioId,
      diaSemana:
        celula?.diaSemana !== undefined ? celula.diaSemana : actual.diaSemana,
      horario: celula?.horario !== undefined ? celula.horario : actual.horario,
      frecuencia: celula?.frecuencia ?? dto.frecuencia ?? actual.frecuencia,
      lugar: celula?.lugar ?? dto.lugar ?? actual.lugar,
      colorAcento: celula?.colorAcento ?? colorFinal
    };
    const etiquetasCelula: Array<[keyof typeof snapshotAntes, string]> = [
      ["nombre", "Nombre"],
      ["descripcion", "Descripción"],
      ["diaSemana", "Día"],
      ["horario", "Horario"],
      ["frecuencia", "Frecuencia"],
      ["lugar", "Lugar"],
      ["colorAcento", "Color acento"]
    ];
    const diff = etiquetasCelula
      .map(([k, campo]) => {
        const antes = String(snapshotAntes[k] ?? "—");
        const despues = String(snapshotDespues[k] ?? "—");
        return antes !== despues ? { campo, antes, despues } : null;
      })
      .filter((x): x is { campo: string; antes: string; despues: string } => x !== null);

    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Celulas",
      accion: "CELULA_ACTUALIZADA",
      entidad: "Celula",
      entidadId: id,
      resumen: `${usuario.email} actualizó los datos de la célula "${snapshotDespues.nombre}".`,
      reversible: diff.length > 0,
      snapshotAntes,
      snapshotDespues,
      diff,
      metadata: diff.length > 0 ? { cambios: diff } : null
    });

    return {
      celula,
      mensaje: "Datos de la célula actualizados correctamente."
    };
  }

  @Post(":id/integrantes")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Sumar encargados o asistentes en lote a una célula"
  })
  public async agregarIntegrantes(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(AgregarIntegrantesCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (
      !alcance.puedeGestionarIntegrantesCelula(actual.id, actual.ministerioId)
    ) {
      throw new ForbiddenException(
        "No tenés permisos para sumar integrantes a esta célula."
      );
    }

    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const item of dto.integrantes) {
        await tx.$executeRaw`
          INSERT INTO integrantes_celula (
            id, celula_id, persona_id, rol_en_celula, activo, fecha_ingreso
          ) VALUES (
            ${randomUUID()},
            ${id},
            ${item.personaId},
            ${item.rolEnCelula}::"RolEnCelulaDb",
            true,
            ${ahora}
          )
          ON CONFLICT (celula_id, persona_id) DO UPDATE
          SET rol_en_celula = EXCLUDED.rol_en_celula, activo = true
        `;
      }
    });

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    const cant = dto.integrantes.length;
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Celulas",
      accion: "CELULA_INTEGRANTE_CAMBIADO",
      entidad: "Celula",
      entidadId: id,
      resumen: `${usuario.email} sumó ${cant} integrante(s) a la célula "${actual.nombre}".`,
      reversible: false,
      metadata: { operacion: "AGREGAR", total: cant }
    });
    return {
      celula,
      mensaje:
        cant === 1
          ? "Se sumó 1 persona a la célula."
          : `Se sumaron ${cant} personas a la célula.`
    };
  }

  @Patch(":id/integrantes/:personaId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary: "Cambiar rol de un integrante entre Encargado y Asistente"
  })
  public async actualizarRolIntegrante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("personaId") personaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(ActualizarRolIntegranteCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para modificar roles en esta célula."
      );
    }

    await this.prisma.$executeRaw`
      UPDATE integrantes_celula
      SET rol_en_celula = ${dto.rolEnCelula}::"RolEnCelulaDb"
      WHERE celula_id = ${id} AND persona_id = ${personaId} AND activo = true
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Celulas",
      accion: "CELULA_INTEGRANTE_CAMBIADO",
      entidad: "Celula",
      entidadId: id,
      resumen: `${usuario.email} cambió el rol de un integrante a ${dto.rolEnCelula} en la célula "${actual.nombre}".`,
      reversible: false,
      metadata: { operacion: "CAMBIO_ROL", personaId, rolEnCelula: dto.rolEnCelula }
    });
    return {
      celula,
      mensaje: "Rol actualizado en la célula."
    };
  }

  @Delete(":id/integrantes/:personaId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Quitar un integrante de la célula" })
  public async quitarIntegrante(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("personaId") personaId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (
      !alcance.puedeGestionarIntegrantesCelula(actual.id, actual.ministerioId)
    ) {
      throw new ForbiddenException(
        "No tenés permisos para quitar integrantes de esta célula."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM integrantes_celula
      WHERE celula_id = ${id} AND persona_id = ${personaId}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    void this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "Celulas",
      accion: "CELULA_INTEGRANTE_CAMBIADO",
      entidad: "Celula",
      entidadId: id,
      resumen: `${usuario.email} quitó un integrante de la célula "${actual.nombre}".`,
      reversible: false,
      metadata: { operacion: "QUITAR", personaId }
    });
    return {
      celula,
      mensaje: "Persona retirada de la célula."
    };
  }

  @Post(":id/seguimientos")
  @HttpCode(HttpStatus.CREATED)
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Registrar una nota de juntada, oración o seguimiento dentro de la célula"
  })
  public async crearSeguimiento(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(CrearSeguimientoCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para registrar notas en esta célula."
      );
    }

    const fechaRegistro = dto.fecha
      ? parsearFechaEncuentro(dto.fecha)
      : new Date();

    const segId = randomUUID();
    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO seguimientos_celula (
        id, celula_id, persona_id, autor_usuario_id, autor_email,
        tipo, fecha, nota, creado_en
      ) VALUES (
        ${segId},
        ${id},
        ${dto.personaId ?? null},
        ${usuario.userId},
        ${usuario.email},
        ${dto.tipo}::"TipoSeguimientoCelulaDb",
        ${fechaRegistro},
        ${dto.nota},
        ${ahora}
      )
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    return {
      celula,
      mensaje: "Registro guardado en la célula."
    };
  }

  @Delete(":id/seguimientos/:seguimientoId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({ summary: "Eliminar una nota de seguimiento de la célula" })
  public async eliminarSeguimiento(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Param("seguimientoId") seguimientoId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para eliminar notas en esta célula."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM seguimientos_celula
      WHERE id = ${seguimientoId} AND celula_id = ${id}
    `;

    const celula = await this.hidratarDetalle(iglesiaId, id, true);
    return {
      celula,
      mensaje: "Nota eliminada."
    };
  }

  @Get(":id/materiales")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar exclusivamente los materiales curados/vinculados a esta célula"
  })
  public async listarMaterialesCurados(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") celulaId: string,
    @Query("q") q?: string,
    @Query("categoria") categoria?: string,
    @Query("serieId") serieId?: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, celulaId);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    const puedeVer =
      alcance.puedeVerCelula(actual.id, actual.ministerioId) ||
      alcance.puedeGestionarCelula(actual.id, actual.ministerioId);
    if (!puedeVer) {
      throw new ForbiddenException("No tenés permisos para ver esta célula.");
    }
    const puedeGestionar = alcance.puedeGestionarCelula(
      actual.id,
      actual.ministerioId
    );
    const esLiderOPastor =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.rol === RolSistema.LIDER_MINISTERIO ||
      usuario.esSuperAdmin === true;

    const visibilidades =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.esSuperAdmin
        ? ["PUBLICO_IGLESIA", "SOLO_LIDERES_CELULA", "SOLO_PASTORES"]
        : esLiderOPastor || puedeGestionar
          ? ["PUBLICO_IGLESIA", "SOLO_LIDERES_CELULA"]
          : ["PUBLICO_IGLESIA"];

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        serie_id: string | null;
        serie_titulo: string | null;
        titulo: string;
        descripcion: string | null;
        tipo: string;
        tipo_personalizado: string | null;
        formato: string;
        visibilidad: string;
        alcance: string;
        estado_publicacion: string;
        es_publico_iglesia: boolean | null;
        solo_lideres: boolean | null;
        categoria: string | null;
        autor_nombre: string | null;
        etiquetas: string[] | null;
        storage_path: string | null;
        url_externa: string | null;
        tamano_bytes: number | null;
        orden_en_serie: number;
        creado_por_id: string;
        evento_id: string | null;
        ministerio_id: string | null;
        ministerio_nombre: string | null;
        created_at: Date;
        updated_at: Date;
      }>
    >`
      SELECT
        m.id,
        m.serie_id,
        s.titulo AS serie_titulo,
        m.titulo,
        m.descripcion,
        m.tipo::text AS tipo,
        m.tipo_personalizado,
        m.formato::text AS formato,
        m.visibilidad::text AS visibilidad,
        m.alcance::text AS alcance,
        m.estado_publicacion::text AS estado_publicacion,
        m.es_publico_iglesia,
        m.solo_lideres,
        m.categoria,
        m.autor_nombre,
        m.etiquetas,
        m.storage_path,
        m.url_externa,
        m.tamano_bytes,
        m.orden_en_serie,
        m.creado_por_id,
        m.evento_id,
        m.ministerio_id,
        min.nombre AS ministerio_nombre,
        m.created_at,
        m.updated_at
      FROM materiales_celula mc
      INNER JOIN materiales m ON m.id = mc.material_id
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      WHERE mc.celula_id = ${celulaId}
        AND m.iglesia_id = ${iglesiaId}
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
      ORDER BY m.orden_en_serie ASC, m.created_at DESC
    `;

    const matIds = rows.map((r) => r.id);
    const mapaSeries = new Map<
      string,
      Array<{ serieId: string; nombre: string; titulo: string; ordenLeccion: number | null }>
    >();
    const seriesMap = new Map<string, { id: string; titulo: string; count: number }>();

    if (matIds.length > 0) {
      try {
        const sRows = await this.prisma.$queryRaw<
          Array<{
            material_id: string;
            serie_id: string;
            serie_titulo: string;
            orden_leccion: number | null;
          }>
        >`
          SELECT ms.material_id, ms.serie_id, s.titulo AS serie_titulo, ms.orden_leccion
          FROM materiales_series ms
          INNER JOIN series_material s ON s.id = ms.serie_id
          WHERE ms.material_id = ANY(${matIds}::text[])
          ORDER BY s.orden ASC, ms.orden_leccion ASC NULLS LAST
        `;
        for (const sr of sRows) {
          const list = mapaSeries.get(sr.material_id) ?? [];
          list.push({
            serieId: sr.serie_id,
            nombre: sr.serie_titulo,
            titulo: sr.serie_titulo,
            ordenLeccion: sr.orden_leccion
          });
          mapaSeries.set(sr.material_id, list);
        }
      } catch {
        // Tolerar entornos sin tabla pivote materiales_series
      }
    }

    const mapaEstadoUsuario = new Map<
      string,
      { esFavorito: boolean; enLectura: boolean; ministerioId: string | null; actualizadoEn?: string }
    >();
    if (matIds.length > 0 && usuario.userId) {
      try {
        const estRows = await this.prisma.$queryRaw<
          Array<{
            material_id: string;
            ministerio_id: string | null;
            es_favorito: boolean;
            en_lectura: boolean;
            actualizado_en: Date;
          }>
        >`
          SELECT material_id, ministerio_id, es_favorito, en_lectura, actualizado_en
          FROM materiales_usuario_estado
          WHERE usuario_id = ${usuario.userId}
            AND material_id = ANY(${matIds}::text[])
        `;
        for (const er of estRows) {
          mapaEstadoUsuario.set(er.material_id, {
            esFavorito: Boolean(er.es_favorito),
            enLectura: Boolean(er.en_lectura),
            ministerioId: er.ministerio_id ?? null,
            actualizadoEn: er.actualizado_en
              ? er.actualizado_en.toISOString()
              : undefined
          });
        }
      } catch {
        // Tolerar entornos pre-migración
      }
    }

    const qNorm = q
      ? q
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim()
      : "";

    const filtradas = rows.filter((r) => {
      if (Boolean(r.solo_lideres) && !esLiderOPastor && !puedeGestionar) {
        return false;
      }
      if (categoria && (r.categoria ?? "RECURSO_MINISTERIAL") !== categoria) {
        return false;
      }
      const matSeries = mapaSeries.get(r.id) ?? [];
      if (
        serieId &&
        r.serie_id !== serieId &&
        !matSeries.some((s) => s.serieId === serieId)
      ) {
        return false;
      }
      if (qNorm) {
        const hay = [
          r.titulo,
          r.descripcion ?? "",
          r.autor_nombre ?? "",
          r.serie_titulo ?? "",
          ...(Array.isArray(r.etiquetas) ? r.etiquetas : [])
        ]
          .join(" ")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        if (!hay.includes(qNorm)) return false;
      }
      return true;
    });

    const items = await Promise.all(
      filtradas.map(async (r) => {
        const matSeries = [...(mapaSeries.get(r.id) ?? [])];
        if (r.serie_id && !matSeries.some((s) => s.serieId === r.serie_id)) {
          matSeries.push({
            serieId: r.serie_id,
            nombre: r.serie_titulo ?? "",
            titulo: r.serie_titulo ?? "",
            ordenLeccion: r.orden_en_serie > 0 ? r.orden_en_serie : null
          });
        }
        for (const s of matSeries) {
          const prev = seriesMap.get(s.serieId);
          seriesMap.set(s.serieId, {
            id: s.serieId,
            titulo: s.titulo,
            count: (prev?.count ?? 0) + 1
          });
        }
        const urlDescarga =
          r.storage_path && this.storage
            ? await this.storage.crearUrlFirmadaMaterial(r.storage_path, 900)
            : r.url_externa;
        return {
          id: r.id,
          serieId: r.serie_id ?? matSeries[0]?.serieId ?? null,
          serieTitulo: r.serie_titulo ?? matSeries[0]?.titulo ?? null,
          series: matSeries,
          titulo: r.titulo,
          descripcion: r.descripcion,
          tipo: r.tipo,
          tipoPersonalizado: r.tipo_personalizado ?? null,
          formato: r.formato,
          visibilidad: r.visibilidad,
          alcance: r.alcance,
          estadoPublicacion: r.estado_publicacion,
          esPublicoIglesia: Boolean(r.es_publico_iglesia),
          soloLideres: Boolean(r.solo_lideres),
          categoria: r.categoria ?? null,
          autorNombre: r.autor_nombre ?? null,
          ministerios: r.ministerio_id
            ? [{ id: r.ministerio_id, nombre: r.ministerio_nombre ?? "" }]
            : [],
          etiquetas: Array.isArray(r.etiquetas) ? r.etiquetas : [],
          storagePath: r.storage_path,
          urlExterna: r.url_externa,
          urlDescarga: urlDescarga ?? null,
          tamanoBytes: r.tamano_bytes,
          ordenEnSerie: r.orden_en_serie,
          creadoPorId: r.creado_por_id,
          eventoId: r.evento_id,
          eventoTitulo: null,
          eventoFecha: null,
          ministerioId: r.ministerio_id,
          ministerioNombre: r.ministerio_nombre,
          claseEscuelaBiblicaId: null,
          claseEscuelaBiblicaNombre: null,
          celulas: [{ id: actual.id, nombre: actual.nombre }],
          encuentrosCount: 0,
          estadoUsuario: mapaEstadoUsuario.get(r.id) ?? {
            esFavorito: false,
            enLectura: false
          },
          createdAt: r.created_at.toISOString(),
          updatedAt: r.updated_at.toISOString()
        };
      })
    );

    const series = Array.from(seriesMap.values()).map((s) => ({
      id: s.id,
      titulo: s.titulo,
      nombre: s.titulo,
      descripcion: null,
      orden: 0,
      activa: true,
      totalMateriales: s.count,
      cantidadMateriales: s.count,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }));

    return {
      total: items.length,
      items,
      series,
      puedeGestionar
    };
  }

  @Post(":id/materiales/vincular")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Curar/vincular materiales de la Biblioteca al estante propio de esta célula (idempotente)"
  })
  public async vincularMateriales(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") celulaId: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod(VincularMaterialesCelulaSchema, body);
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, celulaId);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para curar la biblioteca de esta célula."
      );
    }

    const idsSolicitados = Array.from(
      new Set([
        ...(dto.materialId ? [dto.materialId] : []),
        ...(dto.materialIds ?? [])
      ])
    );

    const validRows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM materiales
      WHERE iglesia_id = ${iglesiaId}
        AND id = ANY(${idsSolicitados}::text[])
    `;
    const validIds = validRows.map((r) => r.id);

    for (const mId of validIds) {
      await this.prisma.$executeRaw`
        INSERT INTO materiales_celula (id, material_id, celula_id)
        VALUES (${randomUUID()}, ${mId}, ${celulaId})
        ON CONFLICT (material_id, celula_id) DO NOTHING
      `;
    }

    return {
      vinculados: validIds.length,
      totalSolicitados: idsSolicitados.length,
      mensaje:
        validIds.length === 1
          ? "Material agregado a la biblioteca de la célula."
          : `${validIds.length} materiales agregados a la biblioteca de la célula.`
    };
  }

  @Delete(":id/materiales/:materialId")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Quitar un material del estante de la célula sin borrar el archivo de la Biblioteca General"
  })
  public async desvincularMaterial(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") celulaId: string,
    @Param("materialId") materialId: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, celulaId);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para quitar materiales de esta célula."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM materiales_celula
      WHERE celula_id = ${celulaId} AND material_id = ${materialId}
    `;

    return {
      desvinculado: true,
      materialPreservado: true,
      mensaje:
        "Material quitado de esta célula. Sigue disponible en la Biblioteca General."
    };
  }

  @Delete(":id")
  @Roles(RolSistema.ADMIN_PASTOR, RolSistema.LIDER_MINISTERIO)
  @ApiOperation({ summary: "Eliminar una célula" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const alcance =
      await this.permisosMinisterioService.resolverAlcanceUsuario(usuario);
    const actual = await this.hidratarDetalle(iglesiaId, id);
    if (!actual) {
      throw new NotFoundException("No se encontró la célula.");
    }
    if (!alcance.puedeGestionarCelula(actual.id, actual.ministerioId)) {
      throw new ForbiddenException(
        "No tenés permisos para eliminar esta célula."
      );
    }

    await this.prisma.$executeRaw`
      DELETE FROM celulas
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    return {
      eliminada: true,
      id,
      mensaje: `Célula "${actual.nombre}" eliminada.`
    };
  }
}
