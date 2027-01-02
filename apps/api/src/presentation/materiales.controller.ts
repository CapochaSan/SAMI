import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags
} from "@nestjs/swagger";
import {
  ActualizarMaterialDto,
  ActualizarMaterialSchema,
  ActualizarSerieMaterialDto,
  ActualizarSerieMaterialSchema,
  AlcanceMaterialDto,
  CrearMaterialDto,
  CrearMaterialSchema,
  CrearSerieMaterialDto,
  CrearSerieMaterialSchema,
  EstadoPublicacionMaterialDto,
  FormatoMaterialDto,
  MaterialItemDto,
  MaterialSerieAsignacionDto,
  MaterialSerieItemDto,
  MaterialUsuarioEstadoInputDto,
  MaterialUsuarioEstadoSchema,
  RolSistema,
  SerieMaterialDto,
  TipoMaterialDto,
  VisibilidadMaterialDto
} from "@sami/contracts";
import { randomUUID } from "node:crypto";
import { CurrentUser } from "../infrastructure/auth/current-user.decorator";
import { IglesiaActivaGuard } from "../infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../infrastructure/auth/jwt-auth.guard";
import { AuthenticatedUser } from "../infrastructure/auth/jwt.strategy";
import { Roles } from "../infrastructure/auth/roles.decorator";
import { RolesGuard } from "../infrastructure/auth/roles.guard";
import { BibliotecaService } from "../infrastructure/biblioteca/biblioteca.service";
import { PrismaService } from "../infrastructure/prisma/prisma.service";
import { SupabaseStorageService } from "../infrastructure/storage/supabase-storage.service";

const MAX_MATERIAL_BYTES = 25 * 1024 * 1024; // 25 MB

const MIME_A_FORMATO: Record<
  string,
  { formato: FormatoMaterialDto; ext: string }
> = {
  "application/pdf": { formato: "PDF", ext: "pdf" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    formato: "DOCX",
    ext: "docx"
  },
  "application/msword": { formato: "DOCX", ext: "doc" },
  "image/jpeg": { formato: "IMAGEN", ext: "jpg" },
  "image/png": { formato: "IMAGEN", ext: "png" },
  "image/webp": { formato: "IMAGEN", ext: "webp" },
  "audio/mpeg": { formato: "AUDIO", ext: "mp3" },
  "audio/mp3": { formato: "AUDIO", ext: "mp3" },
  "audio/mp4": { formato: "AUDIO", ext: "m4a" },
  "audio/x-m4a": { formato: "AUDIO", ext: "m4a" },
  "audio/wav": { formato: "AUDIO", ext: "wav" },
  "audio/ogg": { formato: "AUDIO", ext: "ogg" }
};

interface ArchivoSubido {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface SerieRow {
  id: string;
  iglesia_id: string;
  titulo: string;
  descripcion: string | null;
  orden: number;
  activa: boolean;
  total_materiales?: bigint | number;
  created_at: Date;
  updated_at: Date;
}

interface MaterialRow {
  id: string;
  iglesia_id: string;
  serie_id: string | null;
  serie_titulo: string | null;
  titulo: string;
  descripcion: string | null;
  tipo: TipoMaterialDto;
  tipo_personalizado: string | null;
  formato: FormatoMaterialDto;
  visibilidad: VisibilidadMaterialDto;
  alcance: AlcanceMaterialDto;
  estado_publicacion: EstadoPublicacionMaterialDto;
  es_publico_iglesia?: boolean | null;
  solo_lideres?: boolean | null;
  categoria?: string | null;
  autor_nombre?: string | null;
  etiquetas: string[] | null;
  storage_path: string | null;
  url_externa: string | null;
  tamano_bytes: number | null;
  orden_en_serie: number;
  creado_por_id: string;
  evento_id: string | null;
  evento_titulo: string | null;
  evento_fecha: Date | null;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  clase_escuela_biblica_id: string | null;
  clase_escuela_biblica_nombre: string | null;
  clase_ministerio_id: string | null;
  encuentros_count?: bigint | number;
  created_at: Date;
  updated_at: Date;
}

function normalizarTextoBusqueda(txt: string): string {
  return txt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizarListaStrings(raw: unknown, max = 50): string[] {
  let arr: string[] = [];
  if (Array.isArray(raw)) {
    arr = raw.map((x) => String(x).trim()).filter(Boolean);
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) {
          arr = parsed.map((x) => String(x).trim()).filter(Boolean);
        }
      } catch {
        arr = trimmed
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
    } else if (trimmed.length > 0) {
      arr = trimmed
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return Array.from(new Set(arr)).slice(0, max);
}

function normalizarEtiquetas(raw: unknown): string[] {
  const arr = normalizarListaStrings(raw, 20);
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const item of arr) {
    const limpia = item.trim().toLowerCase();
    if (limpia && limpia.length <= 48 && !vistas.has(limpia)) {
      vistas.add(limpia);
      resultado.push(limpia);
    }
  }
  return resultado;
}

function parseSeriesAsignaciones(raw: unknown): MaterialSerieAsignacionDto[] | undefined {
  if (raw === undefined) return undefined;
  let arr: unknown[] = [];
  if (Array.isArray(raw)) {
    arr = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) arr = parsed;
      } catch {
        return [];
      }
    }
  }
  const vistas = new Set<string>();
  const out: MaterialSerieAsignacionDto[] = [];
  for (const item of arr) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const serieId = String(obj.serieId ?? "").trim();
    if (!serieId || vistas.has(serieId)) continue;
    vistas.add(serieId);
    const ordenRaw = obj.ordenLeccion;
    const ordenNum =
      ordenRaw !== undefined && ordenRaw !== null && ordenRaw !== ""
        ? Number(ordenRaw)
        : null;
    out.push({
      serieId,
      ordenLeccion:
        ordenNum !== null && Number.isFinite(ordenNum) && ordenNum >= 0
          ? Math.round(ordenNum)
          : null
    });
  }
  return out.slice(0, 30);
}

function parseOptionalBoolean(raw: unknown): boolean | undefined {
  if (typeof raw === "boolean") return raw;
  if (typeof raw === "string") {
    const norm = raw.trim().toLowerCase();
    if (norm === "true" || norm === "1") return true;
    if (norm === "false" || norm === "0") return false;
  }
  return undefined;
}

function validarConZod<T>(
  schema: {
    safeParse: (d: unknown) => {
      success: boolean;
      data?: T;
      error?: { issues: Array<{ message: string }> };
    };
  },
  data: unknown
): T {
  const res = schema.safeParse(data);
  if (!res.success) {
    throw new BadRequestException({
      statusCode: 400,
      message: res.error?.issues[0]?.message ?? "Datos inválidos."
    });
  }
  return res.data as T;
}

async function obtenerVisibilidadesPermitidas(
  prisma: PrismaService,
  usuario: AuthenticatedUser
): Promise<VisibilidadMaterialDto[]> {
  if (
    usuario.rol === RolSistema.ADMIN_PASTOR ||
    usuario.rol === RolSistema.PASTOR_ANCIANO
  ) {
    return ["PUBLICO_IGLESIA", "SOLO_LIDERES_CELULA", "SOLO_PASTORES"];
  }

  if (usuario.rol === RolSistema.LIDER_MINISTERIO) {
    return ["PUBLICO_IGLESIA", "SOLO_LIDERES_CELULA"];
  }

  if (usuario.personaId && usuario.iglesiaId) {
    const encRows = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT ic.id
      FROM integrantes_celula ic
      INNER JOIN celulas c ON c.id = ic.celula_id
      WHERE ic.persona_id = ${usuario.personaId}
        AND ic.rol_en_celula = 'ENCARGADO'
        AND ic.activo = true
        AND c.iglesia_id = ${usuario.iglesiaId}
        AND c.activa = true
      LIMIT 1
    `;
    if (encRows.length > 0) {
      return ["PUBLICO_IGLESIA", "SOLO_LIDERES_CELULA"];
    }
  }

  return ["PUBLICO_IGLESIA"];
}

function puedeGestionarBiblioteca(usuario: AuthenticatedUser): boolean {
  return (
    usuario.rol === RolSistema.ADMIN_PASTOR ||
    usuario.rol === RolSistema.PASTOR_ANCIANO ||
    usuario.rol === RolSistema.LIDER_MINISTERIO
  );
}

async function obtenerCelulasAccesiblesIds(
  prisma: PrismaService,
  usuario: AuthenticatedUser
): Promise<Set<string> | null> {
  if (
    usuario.rol === RolSistema.ADMIN_PASTOR ||
    usuario.rol === RolSistema.PASTOR_ANCIANO
  ) {
    return null; // Acceso a todas las células de la iglesia
  }

  if (!usuario.personaId || !usuario.iglesiaId) {
    return new Set();
  }

  const rows = await prisma.$queryRaw<Array<{ celula_id: string }>>`
    SELECT DISTINCT ic.celula_id
    FROM integrantes_celula ic
    INNER JOIN celulas c ON c.id = ic.celula_id
    WHERE ic.persona_id = ${usuario.personaId}
      AND ic.activo = true
      AND c.iglesia_id = ${usuario.iglesiaId}
      AND c.activa = true
  `;
  return new Set(rows.map((r) => r.celula_id));
}

@ApiTags("Biblioteca de Materiales — Series")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("series-material")
export class SeriesMaterialController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Get()
  @ApiOperation({ summary: "Listar series de materiales de la iglesia" })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("soloActivas") soloActivas?: string,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: SerieMaterialDto[] }> {
    const esMiembro = usuario.rol === RolSistema.MIEMBRO;
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );
    const filtrarActivas = soloActivas === "true" || soloActivas === "1";
    const ministerioIdNorm = esMiembro ? null : ministerioId?.trim() || null;

    const rows = await this.prisma.$queryRaw<SerieRow[]>`
      SELECT
        s.id,
        s.iglesia_id,
        s.titulo,
        s.descripcion,
        s.orden,
        s.activa,
        s.created_at,
        s.updated_at,
        COALESCE((
          SELECT COUNT(*)
          FROM materiales m
          LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
          WHERE m.serie_id = s.id
            AND m.iglesia_id = ${iglesiaId}
            AND m.visibilidad::text = ANY(${visibilidades}::text[])
            AND (${ministerioIdNorm === null} OR m.ministerio_id = ${ministerioIdNorm} OR sub.ministerio_id = ${ministerioIdNorm} OR EXISTS (SELECT 1 FROM materiales_biblioteca_ministerio mbm WHERE mbm.material_id = m.id AND mbm.ministerio_id = ${ministerioIdNorm}))
        ), 0)::int AS total_materiales
      FROM series_material s
      WHERE s.iglesia_id = ${iglesiaId}
        AND (${!filtrarActivas} OR s.activa = true)
        AND (
          ${ministerioIdNorm === null}
          OR EXISTS (
            SELECT 1
            FROM materiales m
            LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
            WHERE m.serie_id = s.id
              AND m.iglesia_id = ${iglesiaId}
              AND (m.ministerio_id = ${ministerioIdNorm} OR sub.ministerio_id = ${ministerioIdNorm} OR EXISTS (SELECT 1 FROM materiales_biblioteca_ministerio mbm WHERE mbm.material_id = m.id AND mbm.ministerio_id = ${ministerioIdNorm}))
          )
          OR NOT EXISTS (
            SELECT 1
            FROM materiales m2
            WHERE m2.serie_id = s.id
              AND m2.iglesia_id = ${iglesiaId}
          )
        )
      ORDER BY s.activa DESC, s.orden ASC, s.titulo ASC
    `;

    const filtradasMiembro = esMiembro
      ? rows.filter((r) => Number(r.total_materiales ?? 0) > 0)
      : rows;

    const items: SerieMaterialDto[] = filtradasMiembro.map((r) => ({
      id: r.id,
      titulo: r.titulo,
      descripcion: r.descripcion,
      orden: r.orden,
      activa: r.activa,
      totalMateriales: Number(r.total_materiales ?? 0),
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString()
    }));

    return { total: items.length, items };
  }

  @Post()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Crear una serie de materiales" })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ): Promise<{ serie: SerieMaterialDto; mensaje: string }> {
    const dto = validarConZod<CrearSerieMaterialDto>(
      CrearSerieMaterialSchema,
      body
    );
    const id = randomUUID();
    const ahora = new Date();
    const iglesiaId = usuario.iglesiaId!;
    const tituloFinal = (dto.nombre ?? dto.titulo ?? "").trim();

    await this.prisma.$executeRaw`
      INSERT INTO series_material (
        id, iglesia_id, titulo, descripcion, orden, activa, created_at, updated_at
      ) VALUES (
        ${id}, ${iglesiaId}, ${tituloFinal}, ${dto.descripcion ?? null}, ${dto.orden}, ${dto.activa}, ${ahora}, ${ahora}
      )
    `;

    return {
      serie: {
        id,
        titulo: tituloFinal,
        nombre: tituloFinal,
        descripcion: dto.descripcion ?? null,
        orden: dto.orden,
        activa: dto.activa,
        totalMateriales: 0,
        cantidadMateriales: 0,
        createdAt: ahora.toISOString(),
        updatedAt: ahora.toISOString()
      },
      mensaje: "Serie creada correctamente."
    };
  }

  @Patch(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Actualizar o archivar una serie de materiales" })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ): Promise<{ serie: SerieMaterialDto; mensaje: string }> {
    const dto = validarConZod<ActualizarSerieMaterialDto>(
      ActualizarSerieMaterialSchema,
      body
    );
    const iglesiaId = usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<SerieRow[]>`
      SELECT id, iglesia_id, titulo, descripcion, orden, activa, created_at, updated_at
      FROM series_material
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No se encontró la serie.");
    }

    const ahora = new Date();
    const titulo = dto.titulo ?? actual.titulo;
    const descripcion =
      dto.descripcion !== undefined ? dto.descripcion : actual.descripcion;
    const orden = dto.orden ?? actual.orden;
    const activa = dto.activa ?? actual.activa;

    await this.prisma.$executeRaw`
      UPDATE series_material
      SET titulo = ${titulo}, descripcion = ${descripcion}, orden = ${orden}, activa = ${activa}, updated_at = ${ahora}
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    return {
      serie: {
        id,
        titulo,
        descripcion,
        orden,
        activa,
        createdAt: actual.created_at.toISOString(),
        updatedAt: ahora.toISOString()
      },
      mensaje: activa
        ? "Serie actualizada correctamente."
        : "Serie archivada correctamente."
    };
  }

  @Delete(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Eliminar una serie de materiales" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ eliminada: boolean; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    try {
      await this.prisma.$executeRaw`
        DELETE FROM materiales_series WHERE serie_id = ${id}
      `;
    } catch {
      // Tolerar entornos sin tabla pivote migrada
    }
    const res = await this.prisma.$executeRaw`
      DELETE FROM series_material WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;
    if (res === 0) {
      throw new NotFoundException("No se encontró la serie.");
    }
    return { eliminada: true, mensaje: "Serie eliminada." };
  }
}

@ApiTags("Biblioteca de Materiales")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, IglesiaActivaGuard, RolesGuard)
@Controller("materiales")
export class MaterialesController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SupabaseStorageService)
    private readonly storage: SupabaseStorageService,
    @Optional()
    @Inject(BibliotecaService)
    private readonly bibliotecaService?: BibliotecaService
  ) {}

  private async hidratarMateriales(
    rows: MaterialRow[],
    usuarioId?: string
  ): Promise<MaterialItemDto[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const celulaRows = await this.prisma.$queryRaw<
      Array<{ material_id: string; celula_id: string; celula_nombre: string }>
    >`
      SELECT mc.material_id, mc.celula_id, c.nombre AS celula_nombre
      FROM materiales_celula mc
      INNER JOIN celulas c ON c.id = mc.celula_id
      WHERE mc.material_id = ANY(${ids}::text[])
      ORDER BY c.nombre ASC
    `;

    const mapaCelulas = new Map<string, Array<{ id: string; nombre: string }>>();
    for (const cr of celulaRows) {
      const lista = mapaCelulas.get(cr.material_id) ?? [];
      lista.push({ id: cr.celula_id, nombre: cr.celula_nombre });
      mapaCelulas.set(cr.material_id, lista);
    }

    const mapaMinisterios = new Map<
      string,
      Array<{ id: string; nombre: string }>
    >();
    try {
      const minRows = await this.prisma.$queryRaw<
        Array<{
          material_id: string;
          ministerio_id: string;
          ministerio_nombre: string;
        }>
      >`
        SELECT mbm.material_id, mbm.ministerio_id, min.nombre AS ministerio_nombre
        FROM materiales_biblioteca_ministerio mbm
        INNER JOIN ministerios min ON min.id = mbm.ministerio_id
        WHERE mbm.material_id = ANY(${ids}::text[])
        ORDER BY min.nombre ASC
      `;
      for (const mr of minRows) {
        const lista = mapaMinisterios.get(mr.material_id) ?? [];
        if (!lista.some((x) => x.id === mr.ministerio_id)) {
          lista.push({ id: mr.ministerio_id, nombre: mr.ministerio_nombre });
        }
        mapaMinisterios.set(mr.material_id, lista);
      }
    } catch {
      // Tolerar entornos sin tabla pivote migrada
    }

    const mapaSeries = new Map<string, MaterialSerieItemDto[]>();
    try {
      const serRows = await this.prisma.$queryRaw<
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
        WHERE ms.material_id = ANY(${ids}::text[])
        ORDER BY ms.orden_leccion ASC NULLS LAST, s.titulo ASC
      `;
      for (const sr of serRows) {
        const lista = mapaSeries.get(sr.material_id) ?? [];
        if (!lista.some((x) => x.serieId === sr.serie_id)) {
          lista.push({
            serieId: sr.serie_id,
            nombre: sr.serie_titulo,
            titulo: sr.serie_titulo,
            ordenLeccion:
              sr.orden_leccion !== null && sr.orden_leccion !== undefined
                ? Number(sr.orden_leccion)
                : null
          });
        }
        mapaSeries.set(sr.material_id, lista);
      }
    } catch {
      // Tolerar entornos sin tabla pivote materiales_series migrada
    }

    const mapaEstadoUsuario = new Map<
      string,
      { esFavorito: boolean; enLectura: boolean; ministerioId: string | null; actualizadoEn?: string }
    >();
    if (ids.length > 0 && usuarioId) {
      try {
        const estadoRows = await this.prisma.$queryRaw<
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
          WHERE usuario_id = ${usuarioId}
            AND material_id = ANY(${ids}::text[])
        `;
        for (const er of estadoRows) {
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

    return Promise.all(
      rows.map(async (r) => {
        const urlDescarga = r.storage_path
          ? await this.storage.crearUrlFirmadaMaterial(r.storage_path, 900)
          : r.url_externa;

        const ministeriosLista = [...(mapaMinisterios.get(r.id) ?? [])];
        if (
          r.ministerio_id &&
          !ministeriosLista.some((x) => x.id === r.ministerio_id)
        ) {
          ministeriosLista.push({
            id: r.ministerio_id,
            nombre: r.ministerio_nombre ?? ""
          });
        }

        const seriesLista = [...(mapaSeries.get(r.id) ?? [])];
        if (
          r.serie_id &&
          !seriesLista.some((x) => x.serieId === r.serie_id)
        ) {
          seriesLista.push({
            serieId: r.serie_id,
            nombre: r.serie_titulo ?? "",
            titulo: r.serie_titulo ?? "",
            ordenLeccion: r.orden_en_serie > 0 ? r.orden_en_serie : null
          });
        }

        return {
          id: r.id,
          serieId: r.serie_id ?? seriesLista[0]?.serieId ?? null,
          serieTitulo: r.serie_titulo ?? seriesLista[0]?.titulo ?? null,
          series: seriesLista,
          titulo: r.titulo,
          descripcion: r.descripcion,
          tipo: r.tipo,
          tipoPersonalizado: r.tipo_personalizado ?? null,
          formato: r.formato,
          visibilidad: r.visibilidad,
          alcance: r.alcance,
          estadoPublicacion: r.estado_publicacion,
          esPublicoIglesia:
            r.es_publico_iglesia !== undefined && r.es_publico_iglesia !== null
              ? Boolean(r.es_publico_iglesia)
              : r.visibilidad === "PUBLICO_IGLESIA" &&
                r.alcance === "GLOBAL_IGLESIA",
          soloLideres:
            r.solo_lideres !== undefined && r.solo_lideres !== null
              ? Boolean(r.solo_lideres)
              : r.visibilidad !== "PUBLICO_IGLESIA",
          categoria: (r.categoria ?? null) as MaterialItemDto["categoria"],
          autorNombre: r.autor_nombre ?? null,
          ministerios: ministeriosLista,
          etiquetas: Array.isArray(r.etiquetas) ? r.etiquetas : [],
          storagePath: r.storage_path,
          urlExterna: r.url_externa,
          urlDescarga: urlDescarga ?? null,
          tamanoBytes: r.tamano_bytes,
          ordenEnSerie: r.orden_en_serie,
          creadoPorId: r.creado_por_id,
          eventoId: r.evento_id,
          eventoTitulo: r.evento_titulo,
          eventoFecha: r.evento_fecha ? r.evento_fecha.toISOString() : null,
          ministerioId: r.ministerio_id ?? ministeriosLista[0]?.id ?? null,
          ministerioNombre:
            r.ministerio_nombre ?? ministeriosLista[0]?.nombre ?? null,
          claseEscuelaBiblicaId: r.clase_escuela_biblica_id ?? null,
          claseEscuelaBiblicaNombre: r.clase_escuela_biblica_nombre ?? null,
          celulas: mapaCelulas.get(r.id) ?? [],
          encuentrosCount: Number(r.encuentros_count ?? 0),
          estadoUsuario: mapaEstadoUsuario.get(r.id) ?? {
            esFavorito: false,
            enLectura: false
          },
          createdAt: r.created_at.toISOString(),
          updatedAt: r.updated_at.toISOString()
        };
      })
    );
  }

  private async sincronizarCelulasMaterial(
    materialId: string,
    celulaIds: string[],
    client: Pick<PrismaService, "$executeRaw"> = this.prisma
  ): Promise<void> {
    await client.$executeRaw`
      DELETE FROM materiales_celula WHERE material_id = ${materialId}
    `;
    for (const cId of celulaIds) {
      await client.$executeRaw`
        INSERT INTO materiales_celula (id, material_id, celula_id)
        VALUES (${randomUUID()}, ${materialId}, ${cId})
        ON CONFLICT (material_id, celula_id) DO NOTHING
      `;
    }
  }

  private async sincronizarMinisteriosPivotMaterial(
    materialId: string,
    ministerioIds: string[],
    usuarioId: string,
    client: Pick<PrismaService, "$executeRaw"> = this.prisma
  ): Promise<void> {
    try {
      await client.$executeRaw`
        DELETE FROM materiales_biblioteca_ministerio
        WHERE material_id = ${materialId}
      `;
      for (const mId of ministerioIds) {
        await client.$executeRaw`
          INSERT INTO materiales_biblioteca_ministerio (
            id, material_id, ministerio_id, asignado_por_usuario_id
          ) VALUES (
            ${randomUUID()}, ${materialId}, ${mId}, ${usuarioId}
          )
          ON CONFLICT (material_id, ministerio_id) DO NOTHING
        `;
      }
    } catch {
      // Tolerar entornos sin tabla pivote migrada
    }
  }

  private async sincronizarSeriesPivotMaterial(
    materialId: string,
    series: MaterialSerieAsignacionDto[],
    client: Pick<PrismaService, "$executeRaw"> = this.prisma
  ): Promise<void> {
    try {
      await client.$executeRaw`
        DELETE FROM materiales_series
        WHERE material_id = ${materialId}
      `;
      for (const s of series) {
        await client.$executeRaw`
          INSERT INTO materiales_series (
            id, material_id, serie_id, orden_leccion
          ) VALUES (
            ${randomUUID()}, ${materialId}, ${s.serieId}, ${s.ordenLeccion ?? null}
          )
          ON CONFLICT (material_id, serie_id)
          DO UPDATE SET orden_leccion = EXCLUDED.orden_leccion
        `;
      }
    } catch {
      // Tolerar entornos sin tabla pivote migrada
    }
  }

  @Get("series")
  @ApiOperation({ summary: "Listar colecciones y series visibles (con contador N:M)" })
  public async listarSeries(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: SerieMaterialDto[] }> {
    if (this.bibliotecaService) {
      const items = await this.bibliotecaService.listarSeries({
        usuario,
        ministerioId: ministerioId?.trim() || undefined
      });
      return { total: items.length, items };
    }
    const iglesiaId = usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<SerieRow[]>`
      SELECT id, iglesia_id, titulo, descripcion, orden, activa, 0::int AS total_materiales, created_at, updated_at
      FROM series_material
      WHERE iglesia_id = ${iglesiaId} AND activa = true
      ORDER BY orden ASC, titulo ASC
    `;
    const items = rows.map((r) => ({
      id: r.id,
      titulo: r.titulo,
      nombre: r.titulo,
      descripcion: r.descripcion,
      orden: r.orden,
      activa: r.activa,
      totalMateriales: Number(r.total_materiales ?? 0),
      cantidadMateriales: Number(r.total_materiales ?? 0),
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString()
    }));
    return { total: items.length, items };
  }

  @Post("series")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Crear una colección / serie de biblioteca" })
  public async crearSerie(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() body: unknown
  ) {
    const dto = validarConZod<CrearSerieMaterialDto>(
      CrearSerieMaterialSchema,
      body
    );
    const nombre = (dto.nombre ?? dto.titulo ?? "").trim();
    if (this.bibliotecaService) {
      return this.bibliotecaService.crearSerie({
        usuario,
        nombre,
        descripcion: dto.descripcion,
        orden: dto.orden,
        ministerioId: dto.ministerioId
      });
    }
    const id = randomUUID();
    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO series_material (id, iglesia_id, titulo, descripcion, orden, activa, created_at, updated_at)
      VALUES (${id}, ${usuario.iglesiaId!}, ${nombre}, ${dto.descripcion ?? null}, ${dto.orden ?? 0}, true, ${ahora}, ${ahora})
    `;
    return {
      serie: {
        id,
        titulo: nombre,
        nombre,
        descripcion: dto.descripcion ?? null,
        orden: dto.orden ?? 0,
        activa: true,
        totalMateriales: 0,
        cantidadMateriales: 0,
        createdAt: ahora.toISOString(),
        updatedAt: ahora.toISOString()
      },
      mensaje: "Colección creada correctamente."
    };
  }

  @Patch("series/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Editar colección / serie de biblioteca" })
  public async actualizarSerie(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: unknown
  ) {
    const dto = validarConZod<ActualizarSerieMaterialDto>(
      ActualizarSerieMaterialSchema,
      body
    );
    if (this.bibliotecaService) {
      return this.bibliotecaService.actualizarSerie({
        usuario,
        serieId: id,
        nombre: dto.nombre ?? dto.titulo,
        descripcion: dto.descripcion,
        orden: dto.orden,
        activa: dto.activa,
        ministerioId: dto.ministerioId
      });
    }
    throw new NotFoundException("Servicio de biblioteca no disponible.");
  }

  @Delete("series/:id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({
    summary:
      "Eliminar colección / serie desvinculando materiales_series sin borrar materiales ni archivos"
  })
  public async eliminarSerie(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ) {
    if (this.bibliotecaService) {
      return this.bibliotecaService.eliminarSerie({
        usuario,
        serieId: id
      });
    }
    const iglesiaId = usuario.iglesiaId!;
    await this.prisma.$executeRaw`
      DELETE FROM materiales_series WHERE serie_id = ${id}
    `;
    await this.prisma.$executeRaw`
      UPDATE materiales SET serie_id = NULL, updated_at = NOW()
      WHERE serie_id = ${id} AND iglesia_id = ${iglesiaId}
    `;
    await this.prisma.$executeRaw`
      DELETE FROM series_material WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;
    return {
      eliminada: true,
      materialesPreservados: 0,
      mensaje: "Colección eliminada sin borrar materiales."
    };
  }

  @Get("etiquetas")
  @ApiOperation({
    summary: "Listar etiquetas únicas existentes para autocompletado"
  })
  public async listarEtiquetas(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ etiquetas: string[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );
    const ministerioIdNorm = ministerioId?.trim() || null;

    const rows = await this.prisma.$queryRaw<Array<{ etiqueta: string }>>`
      SELECT DISTINCT UNNEST(m.etiquetas) AS etiqueta
      FROM materiales m
      LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
      WHERE m.iglesia_id = ${iglesiaId}
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
        AND (${ministerioIdNorm === null} OR m.ministerio_id = ${ministerioIdNorm} OR sub.ministerio_id = ${ministerioIdNorm} OR EXISTS (SELECT 1 FROM materiales_biblioteca_ministerio mbm WHERE mbm.material_id = m.id AND mbm.ministerio_id = ${ministerioIdNorm}))
      ORDER BY etiqueta ASC
    `;

    return { etiquetas: rows.map((r) => r.etiqueta).filter(Boolean) };
  }

  @Get("eventos-disponibles")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.ADMIN_SISTEMA,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO,
    RolSistema.SERVIDOR
  )
  @ApiOperation({
    summary:
      "Listar eventos/clases de Agenda visibles para el usuario (para vincular en mini-calendario)"
  })
  public async listarEventosDisponibles(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{
    items: Array<{
      id: string;
      titulo: string;
      fechaInicio: string;
      lugar: string;
      ministerioId: string | null;
      ministerioNombre: string | null;
    }>;
  }> {
    const iglesiaId = usuario.iglesiaId!;
    const esAdmin =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;

    let ministeriosUsuarioIds: string[] = [];
    if (!esAdmin && usuario.personaId) {
      const mins = await this.prisma.$queryRaw<Array<{ ministerio_id: string }>>`
        SELECT DISTINCT ministerio_id
        FROM asignaciones_ministerio
        WHERE persona_id = ${usuario.personaId} AND activa = true
      `;
      ministeriosUsuarioIds = mins.map((m) => m.ministerio_id);
    }

    const desde = new Date();
    desde.setDate(desde.getDate() - 45);
    const hasta = new Date();
    hasta.setDate(hasta.getDate() + 120);

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        titulo: string;
        fecha_inicio: Date;
        lugar: string;
        ministerio_id: string | null;
        ministerio_nombre: string | null;
      }>
    >`
      SELECT
        ra.id,
        ra.titulo,
        ra.fecha_inicio,
        ra.lugar,
        ra.ministerio_id,
        min.nombre AS ministerio_nombre
      FROM reuniones_agenda ra
      LEFT JOIN ministerios min ON min.id = ra.ministerio_id
      WHERE ra.iglesia_id = ${iglesiaId}
        AND ra.estado <> 'CANCELADA'
        AND ra.fecha_inicio >= ${desde}
        AND ra.fecha_inicio <= ${hasta}
      ORDER BY ra.fecha_inicio ASC
      LIMIT 250
    `;

    const filtrados = rows.filter((r) => {
      if (ministerioId && r.ministerio_id !== ministerioId) {
        return false;
      }
      if (esAdmin) return true;
      if (!r.ministerio_id) return true;
      return ministeriosUsuarioIds.includes(r.ministerio_id);
    });

    return {
      items: filtrados.map((r) => ({
        id: r.id,
        titulo: r.titulo,
        fechaInicio: r.fecha_inicio.toISOString(),
        lugar: r.lugar,
        ministerioId: r.ministerio_id,
        ministerioNombre: r.ministerio_nombre
      }))
    };
  }

  @Get()
  @ApiOperation({
    summary:
      "Listar materiales de la biblioteca con aislamiento estricto por contexto y rol"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("q") q?: string,
    @Query("tipo") tipo?: string,
    @Query("serieId") serieId?: string,
    @Query("etiqueta") etiqueta?: string,
    @Query("eventoId") eventoId?: string,
    @Query("alcance") alcance?: string,
    @Query("celulaId") celulaId?: string,
    @Query("ministerioId") ministerioId?: string,
    @Query("claseEscuelaBiblicaId") claseEscuelaBiblicaId?: string,
    @Query("estadoPublicacion") estadoPublicacion?: string,
    @Query("contexto") contexto?: "celulas" | "ministerio" | "clase"
  ): Promise<{ total: number; items: MaterialItemDto[]; puedeGestionar: boolean }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );
    const puedeGest = puedeGestionarBiblioteca(usuario);

    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id,
        m.iglesia_id,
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
        ra.titulo AS evento_titulo,
        ra.fecha_inicio AS evento_fecha,
        m.ministerio_id,
        min.nombre AS ministerio_nombre,
        m.clase_escuela_biblica_id,
        sub.nombre AS clase_escuela_biblica_nombre,
        sub.ministerio_id AS clase_ministerio_id,
        COALESCE((SELECT COUNT(*) FROM encuentros_celula ec WHERE ec.material_id = m.id), 0)::int AS encuentros_count,
        m.created_at,
        m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
      WHERE m.iglesia_id = ${iglesiaId}
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
      ORDER BY m.orden_en_serie ASC, m.created_at DESC
    `;

    // Mapa de células por material para aislamiento en contexto "celulas" y filtro por celulaId
    const matIds = rows.map((r) => r.id);
    const celulaLinks =
      matIds.length > 0
        ? await this.prisma.$queryRaw<
            Array<{ material_id: string; celula_id: string }>
          >`
            SELECT material_id, celula_id
            FROM materiales_celula
            WHERE material_id = ANY(${matIds}::text[])
          `
        : [];
    const mapaMatCelulas = new Map<string, Set<string>>();
    for (const l of celulaLinks) {
      const set = mapaMatCelulas.get(l.material_id) ?? new Set<string>();
      set.add(l.celula_id);
      mapaMatCelulas.set(l.material_id, set);
    }

    const mapaMatMinisterios = new Map<string, Set<string>>();
    if (matIds.length > 0 && (contexto === "ministerio" || ministerioId)) {
      try {
        const minLinks = await this.prisma.$queryRaw<
          Array<{ material_id: string; ministerio_id: string }>
        >`
          SELECT material_id, ministerio_id
          FROM materiales_biblioteca_ministerio
          WHERE material_id = ANY(${matIds}::text[])
        `;
        for (const l of minLinks) {
          const set =
            mapaMatMinisterios.get(l.material_id) ?? new Set<string>();
          set.add(l.ministerio_id);
          mapaMatMinisterios.set(l.material_id, set);
        }
      } catch {
        // Tolerar entornos sin tabla pivote migrada
      }
    }

    const celulasUsuario =
      contexto === "celulas" || celulaId
        ? await obtenerCelulasAccesiblesIds(this.prisma, usuario)
        : null;

    const qNorm = q ? normalizarTextoBusqueda(q) : "";
    const etiquetaNorm = etiqueta ? etiqueta.trim().toLowerCase() : "";

    const esMiembro = usuario.rol === RolSistema.MIEMBRO;
    const filtrados = rows.filter((r) => {
      if (esMiembro) {
        const esPublico =
          r.es_publico_iglesia === true ||
          (r.es_publico_iglesia === null &&
            r.visibilidad === "PUBLICO_IGLESIA" &&
            r.alcance === "GLOBAL_IGLESIA");
        const esSoloLideres =
          r.solo_lideres === true ||
          (r.solo_lideres === null &&
            (r.visibilidad === "SOLO_LIDERES_CELULA" ||
              r.visibilidad === "SOLO_PASTORES"));
        if (!esPublico || esSoloLideres || r.estado_publicacion !== "PUBLICADO") {
          return false;
        }
      }
      // Estado de publicación: no gestores solo ven PUBLICADO
      if (!puedeGest && r.estado_publicacion !== "PUBLICADO") {
        return false;
      }
      if (estadoPublicacion && r.estado_publicacion !== estadoPublicacion) {
        return false;
      }

      // Reglas estrictas de contexto (ignoradas para MIEMBRO: solo públicos de iglesia)
      if (!esMiembro && (contexto === "clase" || (claseEscuelaBiblicaId && contexto !== "ministerio"))) {
        // Solo materiales propios de esa clase de Escuela Bíblica
        if (
          !claseEscuelaBiblicaId ||
          r.clase_escuela_biblica_id !== claseEscuelaBiblicaId
        ) {
          return false;
        }
      } else if (!esMiembro && (contexto === "ministerio" || ministerioId)) {
        const minObjetivo = ministerioId;
        if (minObjetivo) {
          const perteneceMinisterio =
            r.ministerio_id === minObjetivo ||
            r.clase_ministerio_id === minObjetivo ||
            mapaMatMinisterios.get(r.id)?.has(minObjetivo) === true;
          if (!perteneceMinisterio) return false;
        }
        if (
          claseEscuelaBiblicaId &&
          r.clase_escuela_biblica_id !== claseEscuelaBiblicaId
        ) {
          return false;
        }
      } else if (!esMiembro && contexto === "celulas") {
        // Nunca incluir materiales exclusivos de Escuela Bíblica o de otro ministerio
        if (
          r.alcance === "CLASE_ESCUELA_BIBLICA" ||
          r.alcance === "MINISTERIO"
        ) {
          return false;
        }
        if (r.alcance === "GLOBAL_IGLESIA") {
          if (
            r.tipo !== "GUIA_CELULA" &&
            r.tipo !== "DISCIPULADO" &&
            r.tipo !== "ESTUDIO_BIBLICO"
          ) {
            return false;
          }
        } else if (r.alcance === "CELULAS") {
          const celsMat = mapaMatCelulas.get(r.id);
          if (celulaId) {
            if (!celsMat?.has(celulaId)) return false;
          } else if (celulasUsuario !== null && celsMat && celsMat.size > 0) {
            const tieneAcceso = Array.from(celsMat).some((id) =>
              celulasUsuario.has(id)
            );
            if (!tieneAcceso) return false;
          }
        }
      }

      if (!esMiembro && alcance && r.alcance !== alcance) return false;
      if (!esMiembro && celulaId && !mapaMatCelulas.get(r.id)?.has(celulaId)) {
        return false;
      }
      if (tipo && r.tipo !== tipo) return false;
      if (serieId && r.serie_id !== serieId) return false;
      if (eventoId && r.evento_id !== eventoId) return false;
      if (etiquetaNorm) {
        const tags = Array.isArray(r.etiquetas) ? r.etiquetas : [];
        if (!tags.some((t) => t.toLowerCase() === etiquetaNorm)) return false;
      }
      if (qNorm) {
        const tituloN = normalizarTextoBusqueda(r.titulo);
        const descN = normalizarTextoBusqueda(r.descripcion ?? "");
        const tagsN = normalizarTextoBusqueda((r.etiquetas ?? []).join(" "));
        const serieN = normalizarTextoBusqueda(r.serie_titulo ?? "");
        const tipoPersN = normalizarTextoBusqueda(r.tipo_personalizado ?? "");
        if (
          !tituloN.includes(qNorm) &&
          !descN.includes(qNorm) &&
          !tagsN.includes(qNorm) &&
          !serieN.includes(qNorm) &&
          !tipoPersN.includes(qNorm)
        ) {
          return false;
        }
      }
      return true;
    });

    const items = await this.hidratarMateriales(filtrados, usuario.userId);
    return {
      total: items.length,
      items,
      puedeGestionar: puedeGest
    };
  }

  @Get("mis-guardados")
  @ApiOperation({
    summary:
      "Listar materiales marcados como Favorito o En lectura por el usuario actual"
  })
  public async listarMisGuardados(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("ministerioId") ministerioId?: string
  ): Promise<{ total: number; items: MaterialItemDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );
    const esLiderOPastor =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.rol === RolSistema.LIDER_MINISTERIO ||
      usuario.esSuperAdmin === true;

    const minFiltro = ministerioId?.trim() || null;

    const rows = await this.prisma.$queryRaw<
      Array<
        MaterialRow & {
          ue_es_favorito: boolean;
          ue_en_lectura: boolean;
          ue_ministerio_id: string | null;
          ue_actualizado_en: Date;
        }
      >
    >`
      SELECT
        m.id,
        m.iglesia_id,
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
        ra.titulo AS evento_titulo,
        ra.fecha_inicio AS evento_fecha,
        m.ministerio_id,
        min.nombre AS ministerio_nombre,
        m.clase_escuela_biblica_id,
        sub.nombre AS clase_escuela_biblica_nombre,
        sub.ministerio_id AS clase_ministerio_id,
        0::int AS encuentros_count,
        m.created_at,
        m.updated_at,
        ue.es_favorito AS ue_es_favorito,
        ue.en_lectura AS ue_en_lectura,
        ue.ministerio_id AS ue_ministerio_id,
        ue.actualizado_en AS ue_actualizado_en
      FROM materiales_usuario_estado ue
      INNER JOIN materiales m ON m.id = ue.material_id
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
      WHERE ue.usuario_id = ${usuario.userId}
        AND m.iglesia_id = ${iglesiaId}
        AND (ue.es_favorito = true OR ue.en_lectura = true)
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
      ORDER BY ue.en_lectura DESC, ue.actualizado_en DESC
    `;

    const filtrados = rows.filter((r) => {
      if (r.solo_lideres && !esLiderOPastor) return false;
      if (
        minFiltro &&
        r.ministerio_id !== minFiltro &&
        r.ue_ministerio_id !== minFiltro
      ) {
        return false;
      }
      return true;
    });

    const hidratados = await this.hidratarMateriales(filtrados, usuario.userId);
    const items = hidratados.map((item, idx) => {
      const r = filtrados[idx]!;
      return {
        ...item,
        estadoUsuario: {
          esFavorito: Boolean(r.ue_es_favorito),
          enLectura: Boolean(r.ue_en_lectura),
          ministerioId: r.ue_ministerio_id ?? null,
          actualizadoEn: r.ue_actualizado_en
            ? r.ue_actualizado_en.toISOString()
            : undefined
        }
      };
    });

    return { total: items.length, items };
  }

  @Put(":id/estado-lectura")
  @ApiOperation({
    summary:
      "Marcar o desmarcar un material como Favorito y/o En lectura para el usuario actual"
  })
  public async actualizarEstadoLectura(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") materialId: string,
    @Body() body: unknown
  ) {
    const parsed = MaterialUsuarioEstadoSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        statusCode: 400,
        message: parsed.error.issues[0]?.message ?? "Datos inválidos."
      });
    }
    const dto: MaterialUsuarioEstadoInputDto = parsed.data;
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );
    const esLiderOPastor =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.PASTOR_ANCIANO ||
      usuario.rol === RolSistema.LIDER_MINISTERIO ||
      usuario.esSuperAdmin === true;

    const matRows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        visibilidad: VisibilidadMaterialDto;
        solo_lideres: boolean | null;
        ministerio_id: string | null;
      }>
    >`
      SELECT id, visibilidad::text AS visibilidad, solo_lideres, ministerio_id
      FROM materiales
      WHERE id = ${materialId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = matRows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material.");
    }
    if (
      !visibilidades.includes(mat.visibilidad) ||
      (Boolean(mat.solo_lideres) && !esLiderOPastor)
    ) {
      throw new ForbiddenException(
        "No tenés permisos para guardar o marcar este material."
      );
    }

    const prevRows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        es_favorito: boolean;
        en_lectura: boolean;
        ministerio_id: string | null;
      }>
    >`
      SELECT id, es_favorito, en_lectura, ministerio_id
      FROM materiales_usuario_estado
      WHERE usuario_id = ${usuario.userId} AND material_id = ${materialId}
      LIMIT 1
    `;
    const prev = prevRows[0];

    const esFavorito =
      dto.esFavorito !== undefined
        ? dto.esFavorito
        : Boolean(prev?.es_favorito ?? false);
    const enLectura =
      dto.enLectura !== undefined
        ? dto.enLectura
        : Boolean(prev?.en_lectura ?? false);
    const ministerioId =
      dto.ministerioId !== undefined
        ? dto.ministerioId
        : (prev?.ministerio_id ?? mat.ministerio_id ?? null);

    if (!esFavorito && !enLectura) {
      await this.prisma.$executeRaw`
        DELETE FROM materiales_usuario_estado
        WHERE usuario_id = ${usuario.userId} AND material_id = ${materialId}
      `;
      return {
        materialId,
        estadoUsuario: { esFavorito: false, enLectura: false, ministerioId: null }
      };
    }

    const id = prev?.id ?? randomUUID();
    const ahora = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO materiales_usuario_estado (
        id, usuario_id, material_id, ministerio_id, es_favorito, en_lectura, actualizado_en
      ) VALUES (
        ${id}, ${usuario.userId}, ${materialId}, ${ministerioId}, ${esFavorito}, ${enLectura}, ${ahora}
      )
      ON CONFLICT (usuario_id, material_id)
      DO UPDATE SET
        ministerio_id = EXCLUDED.ministerio_id,
        es_favorito = EXCLUDED.es_favorito,
        en_lectura = EXCLUDED.en_lectura,
        actualizado_en = EXCLUDED.actualizado_en
    `;

    return {
      materialId,
      estadoUsuario: {
        esFavorito,
        enLectura,
        ministerioId,
        actualizadoEn: ahora.toISOString()
      }
    };
  }

  @Get(":id/descarga")
  @ApiOperation({
    summary: "Obtener URL firmada temporal (15 min) o externa de un material"
  })
  public async obtenerDescarga(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ url: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        visibilidad: VisibilidadMaterialDto;
        alcance: AlcanceMaterialDto;
        es_publico_iglesia: boolean | null;
        solo_lideres: boolean | null;
        storage_path: string | null;
        url_externa: string | null;
      }>
    >`
      SELECT id, visibilidad::text AS visibilidad, alcance::text AS alcance, es_publico_iglesia, solo_lideres, storage_path, url_externa
      FROM materiales
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = rows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material.");
    }
    if (usuario.rol === RolSistema.MIEMBRO) {
      const esPublico =
        mat.es_publico_iglesia === true ||
        (mat.es_publico_iglesia === null &&
          mat.visibilidad === "PUBLICO_IGLESIA" &&
          mat.alcance === "GLOBAL_IGLESIA");
      const esSoloLideres =
        mat.solo_lideres === true ||
        (mat.solo_lideres === null &&
          (mat.visibilidad === "SOLO_LIDERES_CELULA" ||
            mat.visibilidad === "SOLO_PASTORES"));
      if (!esPublico || esSoloLideres) {
        throw new ForbiddenException(
          "No tenés permisos para acceder a este material."
        );
      }
    }
    if (!visibilidades.includes(mat.visibilidad)) {
      throw new ForbiddenException(
        "No tenés permisos para acceder a este material."
      );
    }

    if (mat.storage_path) {
      const firmada = await this.storage.crearUrlFirmadaMaterial(
        mat.storage_path,
        900
      );
      if (!firmada) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            "No pudimos generar el enlace de descarga en Supabase Storage."
        });
      }
      return { url: firmada };
    }

    if (mat.url_externa) {
      return { url: mat.url_externa };
    }

    throw new NotFoundException("El material no tiene archivo ni enlace.");
  }

  @Post()
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "file", maxCount: 1 },
        { name: "archivo", maxCount: 1 }
      ],
      {
        limits: { fileSize: MAX_MATERIAL_BYTES + 1024 * 1024 }
      }
    )
  )
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiOperation({
    summary: "Subir un material nuevo (archivo o enlace externo)"
  })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() rawBody: Record<string, unknown>,
    @UploadedFiles()
    files?: { file?: ArchivoSubido[]; archivo?: ArchivoSubido[] }
  ): Promise<{ material: MaterialItemDto; mensaje: string }> {
    const file = files?.file?.[0] ?? files?.archivo?.[0];
    const iglesiaId = usuario.iglesiaId!;
    const etiquetasNorm = normalizarEtiquetas(rawBody?.etiquetas);
    const celulaIdsNorm = normalizarListaStrings(rawBody?.celulaIds, 100);

    const parsedBody = {
      titulo: rawBody?.titulo,
      descripcion:
        typeof rawBody?.descripcion === "string" &&
        rawBody.descripcion.trim().length > 0
          ? rawBody.descripcion
          : null,
      tipo: rawBody?.tipo || "GUIA_CELULA",
      tipoPersonalizado:
        typeof rawBody?.tipoPersonalizado === "string" &&
        rawBody.tipoPersonalizado.trim().length > 0
          ? rawBody.tipoPersonalizado.trim()
          : null,
      formato: rawBody?.formato || undefined,
      visibilidad: rawBody?.visibilidad || "SOLO_LIDERES_CELULA",
      alcance: rawBody?.alcance || "CELULAS",
      estadoPublicacion: rawBody?.estadoPublicacion || "PUBLICADO",
      esPublicoIglesia: parseOptionalBoolean(rawBody?.esPublicoIglesia),
      soloLideres: parseOptionalBoolean(rawBody?.soloLideres),
      categoria:
        typeof rawBody?.categoria === "string" &&
        rawBody.categoria.trim().length > 0
          ? rawBody.categoria.trim()
          : null,
      autorNombre:
        typeof rawBody?.autorNombre === "string" &&
        rawBody.autorNombre.trim().length > 0
          ? rawBody.autorNombre.trim()
          : null,
      serieId:
        typeof rawBody?.serieId === "string" && rawBody.serieId.trim().length > 0
          ? rawBody.serieId.trim()
          : null,
      ordenEnSerie: rawBody?.ordenEnSerie ?? 0,
      series: parseSeriesAsignaciones(rawBody?.series),
      etiquetas: etiquetasNorm,
      urlExterna:
        typeof rawBody?.urlExterna === "string" &&
        rawBody.urlExterna.trim().length > 0
          ? rawBody.urlExterna.trim()
          : null,
      eventoId:
        typeof rawBody?.eventoId === "string" &&
        rawBody.eventoId.trim().length > 0
          ? rawBody.eventoId.trim()
          : null,
      celulaIds: celulaIdsNorm,
      ministerioId:
        typeof rawBody?.ministerioId === "string" &&
        rawBody.ministerioId.trim().length > 0
          ? rawBody.ministerioId.trim()
          : null,
      ministerioIds: normalizarListaStrings(rawBody?.ministerioIds, 50),
      claseEscuelaBiblicaId:
        typeof rawBody?.claseEscuelaBiblicaId === "string" &&
        rawBody.claseEscuelaBiblicaId.trim().length > 0
          ? rawBody.claseEscuelaBiblicaId.trim()
          : null
    };

    const dto = validarConZod<CrearMaterialDto>(CrearMaterialSchema, parsedBody);

    if (!file && !dto.urlExterna) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Debés adjuntar un archivo o ingresar un enlace externo."
      });
    }

    const materialId = randomUUID();
    let formatoFinal: FormatoMaterialDto = dto.formato ?? "ENLACE_EXTERNO";
    let storagePath: string | null = null;
    let tamanoBytes: number | null = null;

    if (file) {
      if (file.size > MAX_MATERIAL_BYTES) {
        throw new BadRequestException({
          statusCode: 400,
          message: "El archivo supera el máximo permitido de 25 MB."
        });
      }
      const mimeMeta = MIME_A_FORMATO[file.mimetype];
      if (!mimeMeta) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            "Formato de archivo no permitido. Usá PDF, DOCX, imagen (JPG/PNG/WebP) o audio (MP3/M4A/WAV/OGG)."
        });
      }
      formatoFinal = mimeMeta.formato;
      tamanoBytes = file.size;
      const subida = await this.storage.subirMaterialPrivado({
        iglesiaId,
        materialId,
        buffer: file.buffer,
        contentType: file.mimetype,
        extension: mimeMeta.ext
      });
      storagePath = subida.storagePath;
    }

    const ahora = new Date();
    const tipoPersFinal =
      dto.tipo === "OTRO" ? (dto.tipoPersonalizado?.trim() || null) : null;
    const esPublicoFinal =
      dto.esPublicoIglesia !== undefined
        ? dto.esPublicoIglesia
        : dto.visibilidad === "PUBLICO_IGLESIA" && dto.alcance === "GLOBAL_IGLESIA";
    const soloLideresFinal =
      dto.soloLideres !== undefined
        ? dto.soloLideres
        : dto.visibilidad === "SOLO_LIDERES_CELULA" ||
          dto.visibilidad === "SOLO_PASTORES";
    const ministerioIdsFinal = Array.from(
      new Set([
        ...(dto.ministerioId ? [dto.ministerioId] : []),
        ...(dto.ministerioIds ?? [])
      ])
    );
    const minIdFinal = dto.ministerioId ?? ministerioIdsFinal[0] ?? null;

    const seriesFinal: MaterialSerieAsignacionDto[] =
      dto.series !== undefined
        ? dto.series
        : dto.serieId
          ? [
              {
                serieId: dto.serieId,
                ordenLeccion:
                  dto.ordenEnSerie && dto.ordenEnSerie > 0
                    ? dto.ordenEnSerie
                    : null
              }
            ]
          : [];
    const serieIdLegacy = seriesFinal[0]?.serieId ?? dto.serieId ?? null;
    const ordenLegacy =
      seriesFinal[0]?.ordenLeccion ?? dto.ordenEnSerie ?? 0;

    const persistirCreacion = async (
      tx: Pick<PrismaService, "$executeRaw">
    ) => {
      await tx.$executeRaw`
        INSERT INTO materiales (
          id, iglesia_id, serie_id, titulo, descripcion, tipo, tipo_personalizado,
          formato, visibilidad, alcance, estado_publicacion,
          es_publico_iglesia, solo_lideres, categoria, autor_nombre,
          etiquetas, storage_path, url_externa, tamano_bytes, orden_en_serie,
          creado_por_id, evento_id, ministerio_id, clase_escuela_biblica_id,
          created_at, updated_at
        ) VALUES (
          ${materialId},
          ${iglesiaId},
          ${serieIdLegacy},
          ${dto.titulo},
          ${dto.descripcion ?? null},
          ${dto.tipo}::"TipoMaterial",
          ${tipoPersFinal},
          ${formatoFinal}::"FormatoMaterial",
          ${dto.visibilidad}::"VisibilidadMaterial",
          ${dto.alcance}::"AlcanceMaterial",
          ${dto.estadoPublicacion}::"EstadoPublicacionMaterial",
          ${esPublicoFinal},
          ${soloLideresFinal},
          ${dto.categoria ?? null},
          ${dto.autorNombre ?? null},
          ${etiquetasNorm}::text[],
          ${storagePath},
          ${dto.urlExterna ?? null},
          ${tamanoBytes},
          ${ordenLegacy},
          ${usuario.userId},
          ${dto.eventoId ?? null},
          ${minIdFinal},
          ${dto.alcance === "CLASE_ESCUELA_BIBLICA" ? (dto.claseEscuelaBiblicaId ?? null) : null},
          ${ahora},
          ${ahora}
        )
      `;

      if (seriesFinal.length > 0) {
        await this.sincronizarSeriesPivotMaterial(materialId, seriesFinal, tx);
      }

      if (ministerioIdsFinal.length > 0) {
        await this.sincronizarMinisteriosPivotMaterial(
          materialId,
          ministerioIdsFinal,
          usuario.userId,
          tx
        );
      }

      if (dto.alcance === "CELULAS" && celulaIdsNorm.length > 0) {
        await this.sincronizarCelulasMaterial(materialId, celulaIdsNorm, tx);
      }
    };

    if (typeof this.prisma.$transaction === "function") {
      await this.prisma.$transaction(async (tx) => {
        await persistirCreacion(tx);
      });
    } else {
      await persistirCreacion(this.prisma);
    }

    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, s.titulo AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.tipo_personalizado,
        m.formato::text AS formato, m.visibilidad::text AS visibilidad,
        m.alcance::text AS alcance, m.estado_publicacion::text AS estado_publicacion,
        m.es_publico_iglesia, m.solo_lideres, m.categoria, m.autor_nombre,
        m.etiquetas, m.storage_path, m.url_externa, m.tamano_bytes,
        m.orden_en_serie, m.creado_por_id, m.evento_id,
        ra.titulo AS evento_titulo, ra.fecha_inicio AS evento_fecha,
        m.ministerio_id, min.nombre AS ministerio_nombre,
        m.clase_escuela_biblica_id, sub.nombre AS clase_escuela_biblica_nombre,
        sub.ministerio_id AS clase_ministerio_id,
        0::int AS encuentros_count,
        m.created_at, m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
      WHERE m.id = ${materialId}
      LIMIT 1
    `;
    const [material] = await this.hidratarMateriales(rows);

    return {
      material: material!,
      mensaje: "Material guardado en la biblioteca."
    };
  }

  @Patch(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: "file", maxCount: 1 },
        { name: "archivo", maxCount: 1 }
      ],
      {
        limits: { fileSize: MAX_MATERIAL_BYTES + 1024 * 1024 }
      }
    )
  )
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiOperation({
    summary: "Editar metadatos, alcance, visibilidad o archivo de un material"
  })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() rawBody: Record<string, unknown>,
    @UploadedFiles()
    files?: { file?: ArchivoSubido[]; archivo?: ArchivoSubido[] }
  ): Promise<{ material: MaterialItemDto; mensaje: string }> {
    const file = files?.file?.[0] ?? files?.archivo?.[0];
    const iglesiaId = usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, NULL::text AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.tipo_personalizado,
        m.formato::text AS formato, m.visibilidad::text AS visibilidad,
        m.alcance::text AS alcance, m.estado_publicacion::text AS estado_publicacion,
        m.es_publico_iglesia, m.solo_lideres, m.categoria, m.autor_nombre,
        m.etiquetas, m.storage_path, m.url_externa, m.tamano_bytes,
        m.orden_en_serie, m.creado_por_id, m.evento_id,
        NULL::text AS evento_titulo, NULL::timestamp AS evento_fecha,
        m.ministerio_id, NULL::text AS ministerio_nombre,
        m.clase_escuela_biblica_id, NULL::text AS clase_escuela_biblica_nombre,
        NULL::text AS clase_ministerio_id,
        0::int AS encuentros_count,
        m.created_at, m.updated_at
      FROM materiales m
      WHERE m.id = ${id} AND m.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No se encontró el material.");
    }

    const bodyNormalizado: Record<string, unknown> = { ...(rawBody ?? {}) };
    if (rawBody?.esPublicoIglesia !== undefined) {
      bodyNormalizado.esPublicoIglesia = parseOptionalBoolean(
        rawBody.esPublicoIglesia
      );
    }
    if (rawBody?.soloLideres !== undefined) {
      bodyNormalizado.soloLideres = parseOptionalBoolean(rawBody.soloLideres);
    }
    if (rawBody?.etiquetas !== undefined) {
      bodyNormalizado.etiquetas = normalizarEtiquetas(rawBody.etiquetas);
    }
    if (rawBody?.celulaIds !== undefined) {
      bodyNormalizado.celulaIds = normalizarListaStrings(rawBody.celulaIds, 100);
    }
    if (rawBody?.ministerioIds !== undefined) {
      bodyNormalizado.ministerioIds = normalizarListaStrings(
        rawBody.ministerioIds,
        50
      );
    }
    if (rawBody?.series !== undefined) {
      bodyNormalizado.series = parseSeriesAsignaciones(rawBody.series);
    }
    for (const k of [
      "descripcion",
      "tipoPersonalizado",
      "categoria",
      "autorNombre",
      "serieId",
      "urlExterna",
      "eventoId",
      "ministerioId",
      "claseEscuelaBiblicaId"
    ]) {
      if (rawBody?.[k] === "" || rawBody?.[k] === "null") {
        bodyNormalizado[k] = null;
      }
    }

    const dto = validarConZod<ActualizarMaterialDto>(
      ActualizarMaterialSchema,
      bodyNormalizado
    );

    const etiquetasFinal =
      rawBody?.etiquetas !== undefined
        ? normalizarEtiquetas(rawBody.etiquetas)
        : (actual.etiquetas ?? []);

    const titulo = dto.titulo ?? actual.titulo;
    const descripcion =
      dto.descripcion !== undefined ? dto.descripcion : actual.descripcion;
    const tipo = dto.tipo ?? actual.tipo;
    const tipoPersonalizado =
      tipo === "OTRO"
        ? (dto.tipoPersonalizado !== undefined
            ? dto.tipoPersonalizado?.trim() || null
            : actual.tipo_personalizado)
        : null;
    if (tipo === "OTRO" && (!tipoPersonalizado || tipoPersonalizado.length < 2)) {
      throw new BadRequestException({
        statusCode: 400,
        message: "Indicá qué tipo de recurso es (mínimo 2 caracteres)."
      });
    }
    const visibilidad = dto.visibilidad ?? actual.visibilidad;
    const alcance = dto.alcance ?? actual.alcance;
    const estadoPublicacion =
      dto.estadoPublicacion ?? actual.estado_publicacion;
    const esPublicoIglesia =
      dto.esPublicoIglesia !== undefined
        ? dto.esPublicoIglesia
        : Boolean(
            actual.es_publico_iglesia ??
              (visibilidad === "PUBLICO_IGLESIA" && alcance === "GLOBAL_IGLESIA")
          );
    const soloLideres =
      dto.soloLideres !== undefined
        ? dto.soloLideres
        : Boolean(actual.solo_lideres ?? visibilidad !== "PUBLICO_IGLESIA");
    const categoria =
      dto.categoria !== undefined ? dto.categoria : (actual.categoria ?? null);
    const autorNombre =
      dto.autorNombre !== undefined
        ? dto.autorNombre?.trim() || null
        : (actual.autor_nombre ?? null);
    const debeSincronizarSeries =
      dto.series !== undefined || dto.serieId !== undefined;
    const seriesPatchFinal: MaterialSerieAsignacionDto[] =
      dto.series !== undefined
        ? dto.series
        : dto.serieId
          ? [
              {
                serieId: dto.serieId,
                ordenLeccion:
                  dto.ordenEnSerie && dto.ordenEnSerie > 0
                    ? dto.ordenEnSerie
                    : null
              }
            ]
          : [];
    const serieId = debeSincronizarSeries
      ? (seriesPatchFinal[0]?.serieId ?? null)
      : actual.serie_id;
    const ordenEnSerie = debeSincronizarSeries
      ? (seriesPatchFinal[0]?.ordenLeccion ?? dto.ordenEnSerie ?? 0)
      : (dto.ordenEnSerie ?? actual.orden_en_serie);

    let storagePathFinal = actual.storage_path;
    let formatoFinal: FormatoMaterialDto = dto.formato ?? actual.formato;
    let tamanoBytesFinal = actual.tamano_bytes;
    let storagePathAnteriorAEliminar: string | null = null;
    let urlExterna =
      dto.urlExterna !== undefined ? dto.urlExterna : actual.url_externa;

    if (file) {
      if (file.size > MAX_MATERIAL_BYTES) {
        throw new BadRequestException({
          statusCode: 400,
          message: "El archivo supera el máximo permitido de 25 MB."
        });
      }
      const mimeMeta = MIME_A_FORMATO[file.mimetype];
      if (!mimeMeta) {
        throw new BadRequestException({
          statusCode: 400,
          message:
            "Formato de archivo no permitido. Usá PDF, DOCX, imagen (JPG/PNG/WebP) o audio (MP3/M4A/WAV/OGG)."
        });
      }
      const subida = await this.storage.subirMaterialPrivado({
        iglesiaId,
        materialId: `${id}-${Date.now()}`,
        buffer: file.buffer,
        contentType: file.mimetype,
        extension: mimeMeta.ext
      });
      storagePathAnteriorAEliminar = actual.storage_path;
      storagePathFinal = subida.storagePath;
      formatoFinal = mimeMeta.formato;
      tamanoBytesFinal = file.size;
      if (dto.urlExterna === undefined) {
        urlExterna = null;
      }
    }

    const eventoId =
      dto.eventoId !== undefined ? dto.eventoId : actual.evento_id;

    let ministerioIdFinal = actual.ministerio_id;
    let debeSincronizarPivot = false;
    let pivotIdsFinal: string[] = [];
    if (dto.ministerioIds !== undefined) {
      debeSincronizarPivot = true;
      pivotIdsFinal = Array.from(
        new Set([
          ...(dto.ministerioId ? [dto.ministerioId] : []),
          ...dto.ministerioIds
        ])
      );
      ministerioIdFinal =
        dto.ministerioId !== undefined
          ? dto.ministerioId
          : (pivotIdsFinal[0] ?? null);
    } else if (dto.ministerioId !== undefined) {
      debeSincronizarPivot = true;
      ministerioIdFinal = dto.ministerioId;
      pivotIdsFinal = dto.ministerioId ? [dto.ministerioId] : [];
    }

    const claseEscuelaBiblicaId =
      alcance === "CLASE_ESCUELA_BIBLICA"
        ? dto.claseEscuelaBiblicaId !== undefined
          ? dto.claseEscuelaBiblicaId
          : actual.clase_escuela_biblica_id
        : null;
    const ahora = new Date();

    const persistirActualizacion = async (
      tx: Pick<PrismaService, "$executeRaw">
    ) => {
      await tx.$executeRaw`
        UPDATE materiales
        SET
          titulo = ${titulo},
          descripcion = ${descripcion},
          tipo = ${tipo}::"TipoMaterial",
          tipo_personalizado = ${tipoPersonalizado},
          formato = ${formatoFinal}::"FormatoMaterial",
          visibilidad = ${visibilidad}::"VisibilidadMaterial",
          alcance = ${alcance}::"AlcanceMaterial",
          estado_publicacion = ${estadoPublicacion}::"EstadoPublicacionMaterial",
          es_publico_iglesia = ${esPublicoIglesia},
          solo_lideres = ${soloLideres},
          categoria = ${categoria},
          autor_nombre = ${autorNombre},
          serie_id = ${serieId},
          orden_en_serie = ${ordenEnSerie},
          etiquetas = ${etiquetasFinal}::text[],
          storage_path = ${storagePathFinal},
          url_externa = ${urlExterna},
          tamano_bytes = ${tamanoBytesFinal},
          evento_id = ${eventoId},
          ministerio_id = ${ministerioIdFinal},
          clase_escuela_biblica_id = ${claseEscuelaBiblicaId},
          updated_at = ${ahora}
        WHERE id = ${id} AND iglesia_id = ${iglesiaId}
      `;

      if (debeSincronizarSeries) {
        await this.sincronizarSeriesPivotMaterial(id, seriesPatchFinal, tx);
      }

      if (debeSincronizarPivot) {
        await this.sincronizarMinisteriosPivotMaterial(
          id,
          pivotIdsFinal,
          usuario.userId,
          tx
        );
      }

      if (alcance !== "CELULAS") {
        await this.sincronizarCelulasMaterial(id, [], tx);
      } else if (rawBody?.celulaIds !== undefined) {
        await this.sincronizarCelulasMaterial(
          id,
          normalizarListaStrings(rawBody.celulaIds, 100),
          tx
        );
      }
    };

    if (typeof this.prisma.$transaction === "function") {
      await this.prisma.$transaction(async (tx) => {
        await persistirActualizacion(tx);
      });
    } else {
      await persistirActualizacion(this.prisma);
    }

    if (
      storagePathAnteriorAEliminar &&
      storagePathAnteriorAEliminar !== storagePathFinal
    ) {
      await this.storage.eliminarMaterialPrivado(storagePathAnteriorAEliminar);
    }

    const updatedRows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, s.titulo AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.tipo_personalizado,
        m.formato::text AS formato, m.visibilidad::text AS visibilidad,
        m.alcance::text AS alcance, m.estado_publicacion::text AS estado_publicacion,
        m.es_publico_iglesia, m.solo_lideres, m.categoria, m.autor_nombre,
        m.etiquetas, m.storage_path, m.url_externa, m.tamano_bytes,
        m.orden_en_serie, m.creado_por_id, m.evento_id,
        ra.titulo AS evento_titulo, ra.fecha_inicio AS evento_fecha,
        m.ministerio_id, min.nombre AS ministerio_nombre,
        m.clase_escuela_biblica_id, sub.nombre AS clase_escuela_biblica_nombre,
        sub.ministerio_id AS clase_ministerio_id,
        COALESCE((SELECT COUNT(*) FROM encuentros_celula ec WHERE ec.material_id = m.id), 0)::int AS encuentros_count,
        m.created_at, m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      LEFT JOIN subgrupos_ministerio sub ON sub.id = m.clase_escuela_biblica_id
      WHERE m.id = ${id}
      LIMIT 1
    `;
    const [material] = await this.hidratarMateriales(updatedRows);

    return {
      material: material!,
      mensaje: "Material actualizado correctamente."
    };
  }

  @Delete(":id")
  @Roles(
    RolSistema.ADMIN_PASTOR,
    RolSistema.PASTOR_ANCIANO,
    RolSistema.LIDER_MINISTERIO
  )
  @ApiOperation({ summary: "Eliminar un material de la biblioteca" })
  public async eliminar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string
  ): Promise<{ eliminado: boolean; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; storage_path: string | null }>
    >`
      SELECT id, storage_path
      FROM materiales
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = rows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material.");
    }

    if (mat.storage_path) {
      await this.storage.eliminarMaterialPrivado(mat.storage_path);
    }

    await this.prisma.$executeRaw`
      DELETE FROM materiales WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    return { eliminado: true, mensaje: "Material eliminado de la biblioteca." };
  }
}
