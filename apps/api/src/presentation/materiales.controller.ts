import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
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
  CrearMaterialDto,
  CrearMaterialSchema,
  CrearSerieMaterialDto,
  CrearSerieMaterialSchema,
  FormatoMaterialDto,
  MaterialItemDto,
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
  formato: FormatoMaterialDto;
  visibilidad: VisibilidadMaterialDto;
  etiquetas: string[] | null;
  storage_path: string | null;
  url_externa: string | null;
  tamano_bytes: number | null;
  orden_en_serie: number;
  creado_por_id: string;
  evento_id: string | null;
  evento_titulo: string | null;
  evento_fecha: Date | null;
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

function normalizarEtiquetas(raw: unknown): string[] {
  let arr: string[] = [];
  if (Array.isArray(raw)) {
    arr = raw.map((x) => String(x));
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (Array.isArray(parsed)) {
          arr = parsed.map((x) => String(x));
        }
      } catch {
        arr = trimmed.split(",");
      }
    } else if (trimmed.length > 0) {
      arr = trimmed.split(",");
    }
  }
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const item of arr) {
    const limpia = item.trim().toLowerCase();
    if (limpia && limpia.length <= 48 && !vistas.has(limpia)) {
      vistas.add(limpia);
      resultado.push(limpia);
    }
    if (resultado.length >= 20) break;
  }
  return resultado;
}

function validarConZod<T>(
  schema: { safeParse: (d: unknown) => { success: boolean; data?: T; error?: { issues: Array<{ message: string }> } } },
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

  // Verificar si el usuario es Encargado de alguna célula activa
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
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ total: number; items: SerieMaterialDto[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );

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
          WHERE m.serie_id = s.id
            AND m.iglesia_id = ${iglesiaId}
            AND m.visibilidad::text = ANY(${visibilidades}::text[])
        ), 0)::int AS total_materiales
      FROM series_material s
      WHERE s.iglesia_id = ${iglesiaId}
      ORDER BY s.activa DESC, s.orden ASC, s.titulo ASC
    `;

    const items: SerieMaterialDto[] = rows.map((r) => ({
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

    await this.prisma.$executeRaw`
      INSERT INTO series_material (
        id, iglesia_id, titulo, descripcion, orden, activa, created_at, updated_at
      ) VALUES (
        ${id}, ${iglesiaId}, ${dto.titulo}, ${dto.descripcion ?? null}, ${dto.orden}, ${dto.activa}, ${ahora}, ${ahora}
      )
    `;

    return {
      serie: {
        id,
        titulo: dto.titulo,
        descripcion: dto.descripcion ?? null,
        orden: dto.orden,
        activa: dto.activa,
        totalMateriales: 0,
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
  @ApiOperation({ summary: "Actualizar una serie de materiales" })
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
      mensaje: "Serie actualizada correctamente."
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
    private readonly storage: SupabaseStorageService
  ) {}

  private async hidratarMateriales(
    rows: MaterialRow[]
  ): Promise<MaterialItemDto[]> {
    return Promise.all(
      rows.map(async (r) => {
        const urlDescarga = r.storage_path
          ? await this.storage.crearUrlFirmadaMaterial(r.storage_path, 900)
          : r.url_externa;

        return {
          id: r.id,
          serieId: r.serie_id,
          serieTitulo: r.serie_titulo,
          titulo: r.titulo,
          descripcion: r.descripcion,
          tipo: r.tipo,
          formato: r.formato,
          visibilidad: r.visibilidad,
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
          createdAt: r.created_at.toISOString(),
          updatedAt: r.updated_at.toISOString()
        };
      })
    );
  }

  @Get("etiquetas")
  @ApiOperation({
    summary: "Listar etiquetas únicas existentes para autocompletado"
  })
  public async listarEtiquetas(
    @CurrentUser() usuario: AuthenticatedUser
  ): Promise<{ etiquetas: string[] }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );

    const rows = await this.prisma.$queryRaw<Array<{ etiqueta: string }>>`
      SELECT DISTINCT UNNEST(m.etiquetas) AS etiqueta
      FROM materiales m
      WHERE m.iglesia_id = ${iglesiaId}
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
      ORDER BY etiqueta ASC
    `;

    return { etiquetas: rows.map((r) => r.etiqueta).filter(Boolean) };
  }

  @Get()
  @ApiOperation({
    summary: "Listar materiales de la biblioteca filtrados por rol y criterios"
  })
  public async listar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Query("q") q?: string,
    @Query("tipo") tipo?: string,
    @Query("serieId") serieId?: string,
    @Query("etiqueta") etiqueta?: string,
    @Query("eventoId") eventoId?: string,
    @Query("soloEscuelaBiblica") soloEscuelaBiblica?: string
  ): Promise<{ total: number; items: MaterialItemDto[]; puedeGestionar: boolean }> {
    const iglesiaId = usuario.iglesiaId!;
    const visibilidades = await obtenerVisibilidadesPermitidas(
      this.prisma,
      usuario
    );

    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id,
        m.iglesia_id,
        m.serie_id,
        s.titulo AS serie_titulo,
        m.titulo,
        m.descripcion,
        m.tipo::text AS tipo,
        m.formato::text AS formato,
        m.visibilidad::text AS visibilidad,
        m.etiquetas,
        m.storage_path,
        m.url_externa,
        m.tamano_bytes,
        m.orden_en_serie,
        m.creado_por_id,
        m.evento_id,
        ra.titulo AS evento_titulo,
        ra.fecha_inicio AS evento_fecha,
        m.created_at,
        m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
      WHERE m.iglesia_id = ${iglesiaId}
        AND m.visibilidad::text = ANY(${visibilidades}::text[])
      ORDER BY m.orden_en_serie ASC, m.created_at DESC
    `;

    const qNorm = q ? normalizarTextoBusqueda(q) : "";
    const etiquetaNorm = etiqueta ? etiqueta.trim().toLowerCase() : "";
    const soloEb = soloEscuelaBiblica === "true" || soloEscuelaBiblica === "1";

    const filtrados = rows.filter((r) => {
      if (tipo && r.tipo !== tipo) return false;
      if (serieId && r.serie_id !== serieId) return false;
      if (eventoId && r.evento_id !== eventoId) return false;
      if (soloEb && !r.evento_id && r.tipo !== "ESCUELA_BIBLICA") return false;
      if (etiquetaNorm) {
        const tags = Array.isArray(r.etiquetas) ? r.etiquetas : [];
        if (!tags.some((t) => t.toLowerCase() === etiquetaNorm)) return false;
      }
      if (qNorm) {
        const tituloN = normalizarTextoBusqueda(r.titulo);
        const descN = normalizarTextoBusqueda(r.descripcion ?? "");
        const tagsN = normalizarTextoBusqueda((r.etiquetas ?? []).join(" "));
        const serieN = normalizarTextoBusqueda(r.serie_titulo ?? "");
        if (
          !tituloN.includes(qNorm) &&
          !descN.includes(qNorm) &&
          !tagsN.includes(qNorm) &&
          !serieN.includes(qNorm)
        ) {
          return false;
        }
      }
      return true;
    });

    const items = await this.hidratarMateriales(filtrados);
    return {
      total: items.length,
      items,
      puedeGestionar: puedeGestionarBiblioteca(usuario)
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
        storage_path: string | null;
        url_externa: string | null;
      }>
    >`
      SELECT id, visibilidad::text AS visibilidad, storage_path, url_externa
      FROM materiales
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = rows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material.");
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
    FileInterceptor("file", {
      limits: { fileSize: MAX_MATERIAL_BYTES }
    })
  )
  @ApiConsumes("multipart/form-data", "application/json")
  @ApiOperation({
    summary: "Subir un material nuevo (archivo o enlace externo)"
  })
  public async crear(
    @CurrentUser() usuario: AuthenticatedUser,
    @Body() rawBody: Record<string, unknown>,
    @UploadedFile() file?: ArchivoSubido
  ): Promise<{ material: MaterialItemDto; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const etiquetasNorm = normalizarEtiquetas(rawBody?.etiquetas);

    const parsedBody = {
      titulo: rawBody?.titulo,
      descripcion:
        typeof rawBody?.descripcion === "string" &&
        rawBody.descripcion.trim().length > 0
          ? rawBody.descripcion
          : null,
      tipo: rawBody?.tipo || "GUIA_CELULA",
      formato: rawBody?.formato || undefined,
      visibilidad: rawBody?.visibilidad || "SOLO_LIDERES_CELULA",
      serieId:
        typeof rawBody?.serieId === "string" && rawBody.serieId.trim().length > 0
          ? rawBody.serieId.trim()
          : null,
      ordenEnSerie: rawBody?.ordenEnSerie ?? 0,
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
    await this.prisma.$executeRaw`
      INSERT INTO materiales (
        id, iglesia_id, serie_id, titulo, descripcion, tipo, formato, visibilidad,
        etiquetas, storage_path, url_externa, tamano_bytes, orden_en_serie,
        creado_por_id, evento_id, created_at, updated_at
      ) VALUES (
        ${materialId},
        ${iglesiaId},
        ${dto.serieId ?? null},
        ${dto.titulo},
        ${dto.descripcion ?? null},
        ${dto.tipo}::"TipoMaterial",
        ${formatoFinal}::"FormatoMaterial",
        ${dto.visibilidad}::"VisibilidadMaterial",
        ${etiquetasNorm}::text[],
        ${storagePath},
        ${dto.urlExterna ?? null},
        ${tamanoBytes},
        ${dto.ordenEnSerie ?? 0},
        ${usuario.userId},
        ${dto.eventoId ?? null},
        ${ahora},
        ${ahora}
      )
    `;

    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, s.titulo AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.formato::text AS formato,
        m.visibilidad::text AS visibilidad, m.etiquetas, m.storage_path,
        m.url_externa, m.tamano_bytes, m.orden_en_serie, m.creado_por_id,
        m.evento_id, ra.titulo AS evento_titulo, ra.fecha_inicio AS evento_fecha,
        m.created_at, m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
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
  @ApiOperation({ summary: "Editar metadatos o asociaciones de un material" })
  public async actualizar(
    @CurrentUser() usuario: AuthenticatedUser,
    @Param("id") id: string,
    @Body() body: Record<string, unknown>
  ): Promise<{ material: MaterialItemDto; mensaje: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, NULL::text AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.formato::text AS formato,
        m.visibilidad::text AS visibilidad, m.etiquetas, m.storage_path,
        m.url_externa, m.tamano_bytes, m.orden_en_serie, m.creado_por_id,
        m.evento_id, NULL::text AS evento_titulo, NULL::timestamp AS evento_fecha,
        m.created_at, m.updated_at
      FROM materiales m
      WHERE m.id = ${id} AND m.iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No se encontró el material.");
    }

    const dto = validarConZod<ActualizarMaterialDto>(
      ActualizarMaterialSchema,
      body
    );

    const etiquetasFinal =
      body.etiquetas !== undefined
        ? normalizarEtiquetas(body.etiquetas)
        : (actual.etiquetas ?? []);

    const titulo = dto.titulo ?? actual.titulo;
    const descripcion =
      dto.descripcion !== undefined ? dto.descripcion : actual.descripcion;
    const tipo = dto.tipo ?? actual.tipo;
    const visibilidad = dto.visibilidad ?? actual.visibilidad;
    const serieId = dto.serieId !== undefined ? dto.serieId : actual.serie_id;
    const ordenEnSerie = dto.ordenEnSerie ?? actual.orden_en_serie;
    const urlExterna =
      dto.urlExterna !== undefined ? dto.urlExterna : actual.url_externa;
    const eventoId =
      dto.eventoId !== undefined ? dto.eventoId : actual.evento_id;
    const ahora = new Date();

    await this.prisma.$executeRaw`
      UPDATE materiales
      SET
        titulo = ${titulo},
        descripcion = ${descripcion},
        tipo = ${tipo}::"TipoMaterial",
        visibilidad = ${visibilidad}::"VisibilidadMaterial",
        serie_id = ${serieId},
        orden_en_serie = ${ordenEnSerie},
        etiquetas = ${etiquetasFinal}::text[],
        url_externa = ${urlExterna},
        evento_id = ${eventoId},
        updated_at = ${ahora}
      WHERE id = ${id} AND iglesia_id = ${iglesiaId}
    `;

    const updatedRows = await this.prisma.$queryRaw<MaterialRow[]>`
      SELECT
        m.id, m.iglesia_id, m.serie_id, s.titulo AS serie_titulo,
        m.titulo, m.descripcion, m.tipo::text AS tipo, m.formato::text AS formato,
        m.visibilidad::text AS visibilidad, m.etiquetas, m.storage_path,
        m.url_externa, m.tamano_bytes, m.orden_en_serie, m.creado_por_id,
        m.evento_id, ra.titulo AS evento_titulo, ra.fecha_inicio AS evento_fecha,
        m.created_at, m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN reuniones_agenda ra ON ra.id = m.evento_id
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
