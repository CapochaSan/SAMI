import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  AlcanceMaterialDto,
  CategoriaBibliotecaDto,
  EstadoPublicacionMaterialDto,
  FormatoMaterialDto,
  MaterialItemDto,
  MaterialSerieItemDto,
  RolSistema,
  SerieMaterialDto,
  TipoMaterialDto,
  VisibilidadMaterialDto
} from "@sami/contracts";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PermisosMinisterioService } from "../auth/permisos-ministerio.service";
import { PrismaService } from "../prisma/prisma.service";
import { SupabaseStorageService } from "../storage/supabase-storage.service";

interface MaterialBibliotecaRow {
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
  evento_titulo: string | null;
  evento_fecha: Date | null;
  ministerio_id: string | null;
  ministerio_nombre: string | null;
  clase_escuela_biblica_id: string | null;
  clase_escuela_biblica_nombre: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface MinisterioOpcionBiblioteca {
  id: string;
  nombre: string;
}

export interface BibliotecaListResponse {
  total: number;
  items: MaterialItemDto[];
  series: SerieMaterialDto[];
  ministeriosVisibles: MinisterioOpcionBiblioteca[];
  ministeriosGestionables: MinisterioOpcionBiblioteca[];
}

export function derivarCategoriaDesdeTipo(
  tipo: TipoMaterialDto,
  categoriaExplicita?: string | null
): CategoriaBibliotecaDto {
  if (
    categoriaExplicita === "ESTUDIO_BIBLICO" ||
    categoriaExplicita === "GUIA_CELULA" ||
    categoriaExplicita === "DEVOCIONAL" ||
    categoriaExplicita === "CAPACITACION" ||
    categoriaExplicita === "RECURSO_MINISTERIAL" ||
    categoriaExplicita === "LIBRO_MEDIA"
  ) {
    return categoriaExplicita;
  }
  switch (tipo) {
    case "GUIA_CELULA":
      return "GUIA_CELULA";
    case "ESTUDIO_BIBLICO":
      return "ESTUDIO_BIBLICO";
    case "ESCUELA_BIBLICA":
      return "CAPACITACION";
    case "DISCIPULADO":
      return "DEVOCIONAL";
    case "VIDEO_ENLACE":
    case "RECURSO_AUDIO":
      return "LIBRO_MEDIA";
    default:
      return "RECURSO_MINISTERIAL";
  }
}

export function esAdminBiblioteca(usuario: AuthenticatedUser): boolean {
  return (
    usuario.rol === RolSistema.ADMIN_PASTOR ||
    usuario.rol === RolSistema.PASTOR_ANCIANO ||
    usuario.esSuperAdmin === true
  );
}

export function evaluarAccesoMaterialBiblioteca(params: {
  usuario: AuthenticatedUser;
  ministeriosUsuarioIds: Set<string>;
  material: {
    esPublicoIglesia: boolean;
    soloLideres: boolean;
    ministerioIds: string[];
  };
}): boolean {
  if (esAdminBiblioteca(params.usuario)) {
    return true;
  }

  // Miembros: estrictamente materiales públicos de la iglesia y nunca solo líderes
  if (params.usuario.rol === RolSistema.MIEMBRO) {
    return params.material.esPublicoIglesia && !params.material.soloLideres;
  }

  const esLider = params.usuario.rol === RolSistema.LIDER_MINISTERIO;
  if (!esLider && params.material.soloLideres) {
    return false;
  }

  if (params.material.esPublicoIglesia) {
    return true;
  }

  return params.material.ministerioIds.some((id) =>
    params.ministeriosUsuarioIds.has(id)
  );
}

@Injectable()
export class BibliotecaService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(PermisosMinisterioService)
    private readonly permisosMinisterio: PermisosMinisterioService,
    @Optional()
    @Inject(SupabaseStorageService)
    private readonly storage?: SupabaseStorageService,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoria?: AuditoriaSistemaService
  ) {}

  private async obtenerContextoMinisterios(usuario: AuthenticatedUser): Promise<{
    alcance: Awaited<ReturnType<PermisosMinisterioService["resolverAlcanceUsuario"]>>;
    ministeriosUsuarioIds: Set<string>;
    ministeriosVisibles: MinisterioOpcionBiblioteca[];
    ministeriosGestionables: MinisterioOpcionBiblioteca[];
  }> {
    const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(usuario);
    const ministeriosUsuarioIds = new Set<string>(alcance.idsPermitidos);

    if (usuario.personaId && typeof this.prisma.$queryRaw === "function") {
      try {
        const asigs = await this.prisma.$queryRaw<
          Array<{ ministerio_id: string }>
        >`
          SELECT DISTINCT ministerio_id
          FROM asignaciones_ministerio
          WHERE persona_id = ${usuario.personaId}
            AND activa = true
        `;
        for (const a of asigs) {
          ministeriosUsuarioIds.add(a.ministerio_id);
        }
      } catch {
        // tolerar en tests/mocks
      }
    }

    let todosMins: MinisterioOpcionBiblioteca[] = [];
    if (typeof this.prisma.$queryRaw === "function") {
      try {
        todosMins = await this.prisma.$queryRaw<MinisterioOpcionBiblioteca[]>`
          SELECT id, nombre
          FROM ministerios
          WHERE activo = true
          ORDER BY nombre ASC
        `;
      } catch {
        todosMins = [];
      }
    }

    const ministeriosVisibles = esAdminBiblioteca(usuario)
      ? todosMins
      : todosMins.filter((m) => ministeriosUsuarioIds.has(m.id));
    const ministeriosGestionables = esAdminBiblioteca(usuario)
      ? todosMins
      : todosMins.filter((m) => alcance.puedeGestionar(m.id));

    return {
      alcance,
      ministeriosUsuarioIds,
      ministeriosVisibles,
      ministeriosGestionables
    };
  }

  public async listarBiblioteca(params: {
    usuario: AuthenticatedUser;
    alcance?: string;
    ministerioId?: string;
    categoria?: string;
    serieId?: string;
    q?: string;
  }): Promise<BibliotecaListResponse> {
    const iglesiaId = params.usuario.iglesiaId!;
    const {
      ministeriosUsuarioIds,
      ministeriosVisibles,
      ministeriosGestionables
    } = await this.obtenerContextoMinisterios(params.usuario);

    // Selección estricta: jamás consulta notas_pastorales_confidenciales (RN-06)
    const rows = await this.prisma.$queryRaw<MaterialBibliotecaRow[]>`
      SELECT
        m.id,
        m.iglesia_id,
        m.serie_id,
        s.titulo AS serie_titulo,
        m.titulo,
        m.descripcion,
        m.tipo,
        m.tipo_personalizado,
        m.formato,
        m.visibilidad,
        m.alcance,
        m.estado_publicacion,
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
        NULL::text AS evento_titulo,
        NULL::timestamp AS evento_fecha,
        m.ministerio_id,
        min.nombre AS ministerio_nombre,
        m.clase_escuela_biblica_id,
        NULL::text AS clase_escuela_biblica_nombre,
        m.created_at,
        m.updated_at
      FROM materiales m
      LEFT JOIN series_material s ON s.id = m.serie_id
      LEFT JOIN ministerios min ON min.id = m.ministerio_id
      WHERE m.iglesia_id = ${iglesiaId}
      ORDER BY m.created_at DESC
    `;

    const ids = rows.map((r) => r.id);
    const pivotMap = new Map<string, MinisterioOpcionBiblioteca[]>();
    if (ids.length > 0) {
      try {
        const pivotRows = await this.prisma.$queryRaw<
          Array<{
            material_id: string;
            ministerio_id: string;
            ministerio_nombre: string;
          }>
        >`
          SELECT
            mbm.material_id,
            mbm.ministerio_id,
            min.nombre AS ministerio_nombre
          FROM materiales_biblioteca_ministerio mbm
          INNER JOIN ministerios min ON min.id = mbm.ministerio_id
          WHERE mbm.material_id = ANY(${ids}::text[])
          ORDER BY min.nombre ASC
        `;
        for (const pr of pivotRows) {
          const list = pivotMap.get(pr.material_id) ?? [];
          if (!list.some((x) => x.id === pr.ministerio_id)) {
            list.push({ id: pr.ministerio_id, nombre: pr.ministerio_nombre });
          }
          pivotMap.set(pr.material_id, list);
        }
      } catch {
        // Fallback si la tabla pivote aún no fue migrada en un entorno local
      }
    }

    const qNorm = (params.q ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
    const esMiembro = params.usuario.rol === RolSistema.MIEMBRO;
    const alcanceFilter = esMiembro
      ? "PUBLICO"
      : (params.alcance ?? "").toUpperCase();
    const ministerioFilter = esMiembro ? null : params.ministerioId?.trim() || null;
    const categoriaFilter = params.categoria?.trim().toUpperCase() || null;
    const serieFilter = params.serieId?.trim() || null;

    // Mapa N:M de series por material (retrocompatible con m.serie_id)
    const seriesByMaterial = new Map<string, MaterialSerieItemDto[]>();
    if (ids.length > 0) {
      try {
        const msRows = await this.prisma.$queryRaw<
          Array<{
            material_id: string;
            serie_id: string;
            serie_titulo: string;
            orden_leccion: number | null;
          }>
        >`
          SELECT
            ms.material_id,
            ms.serie_id,
            s.titulo AS serie_titulo,
            ms.orden_leccion
          FROM materiales_series ms
          INNER JOIN series_material s ON s.id = ms.serie_id
          WHERE ms.material_id = ANY(${ids}::text[])
          ORDER BY ms.orden_leccion ASC NULLS LAST, s.titulo ASC
        `;
        for (const ms of msRows) {
          const list = seriesByMaterial.get(ms.material_id) ?? [];
          if (!list.some((x) => x.serieId === ms.serie_id)) {
            list.push({
              serieId: ms.serie_id,
              nombre: ms.serie_titulo,
              titulo: ms.serie_titulo,
              ordenLeccion:
                ms.orden_leccion !== null && ms.orden_leccion !== undefined
                  ? Number(ms.orden_leccion)
                  : null
            });
          }
          seriesByMaterial.set(ms.material_id, list);
        }
      } catch {
        // Fallback si materiales_series aún no fue migrada en un entorno local
      }
    }

    const filtradas: Array<{
      row: MaterialBibliotecaRow;
      esPublico: boolean;
      soloLideres: boolean;
      categoria: CategoriaBibliotecaDto;
      ministerios: MinisterioOpcionBiblioteca[];
      series: MaterialSerieItemDto[];
    }> = [];

    for (const r of rows) {
      const pivMins = [...(pivotMap.get(r.id) ?? [])];
      if (
        r.ministerio_id &&
        r.ministerio_nombre &&
        !pivMins.some((x) => x.id === r.ministerio_id)
      ) {
        pivMins.push({ id: r.ministerio_id, nombre: r.ministerio_nombre });
      }
      const matSeries = [...(seriesByMaterial.get(r.id) ?? [])];
      if (
        r.serie_id &&
        r.serie_titulo &&
        !matSeries.some((x) => x.serieId === r.serie_id)
      ) {
        matSeries.push({
          serieId: r.serie_id,
          nombre: r.serie_titulo,
          titulo: r.serie_titulo,
          ordenLeccion: r.orden_en_serie > 0 ? r.orden_en_serie : null
        });
      }
      const esPublico =
        r.es_publico_iglesia === true ||
        (r.es_publico_iglesia === null &&
          r.visibilidad === "PUBLICO_IGLESIA" &&
          r.alcance === "GLOBAL_IGLESIA");
      const soloLideres =
        r.solo_lideres === true ||
        (r.solo_lideres === null &&
          (r.visibilidad === "SOLO_LIDERES_CELULA" ||
            r.visibilidad === "SOLO_PASTORES"));
      const categoria = derivarCategoriaDesdeTipo(r.tipo, r.categoria);

      const permitido = evaluarAccesoMaterialBiblioteca({
        usuario: params.usuario,
        ministeriosUsuarioIds,
        material: {
          esPublicoIglesia: esPublico,
          soloLideres,
          ministerioIds: pivMins.map((m) => m.id)
        }
      });
      if (!permitido) continue;

      if (alcanceFilter === "PUBLICO" && !esPublico) continue;
      if (alcanceFilter === "MIS_MINISTERIOS") {
        const enMisMins = pivMins.some((m) => ministeriosUsuarioIds.has(m.id));
        if (!enMisMins) continue;
      }
      if (
        ministerioFilter &&
        !pivMins.some((m) => m.id === ministerioFilter)
      ) {
        continue;
      }
      if (categoriaFilter && categoria !== categoriaFilter) continue;
      if (
        serieFilter &&
        r.serie_id !== serieFilter &&
        !matSeries.some((x) => x.serieId === serieFilter)
      ) {
        continue;
      }
      if (qNorm) {
        const haystack = [
          r.titulo,
          r.descripcion ?? "",
          r.autor_nombre ?? "",
          r.serie_titulo ?? "",
          ...matSeries.map((s) => s.nombre),
          ...(Array.isArray(r.etiquetas) ? r.etiquetas : [])
        ]
          .join(" ")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        if (!haystack.includes(qNorm)) continue;
      }

      filtradas.push({
        row: r,
        esPublico,
        soloLideres,
        categoria,
        ministerios: pivMins,
        series: matSeries
      });
    }

    if (serieFilter) {
      filtradas.sort((a, b) => {
        const oa =
          a.series.find((s) => s.serieId === serieFilter)?.ordenLeccion ??
          Number.MAX_SAFE_INTEGER;
        const ob =
          b.series.find((s) => s.serieId === serieFilter)?.ordenLeccion ??
          Number.MAX_SAFE_INTEGER;
        if (oa !== ob) return oa - ob;
        return a.row.created_at.getTime() - b.row.created_at.getTime();
      });
    }

    const mapaEstadoUsuario = new Map<
      string,
      { esFavorito: boolean; enLectura: boolean; ministerioId: string | null; actualizadoEn: string }
    >();
    const filtradasIds = filtradas.map((f) => f.row.id);
    if (filtradasIds.length > 0 && params.usuario.userId) {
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
          WHERE usuario_id = ${params.usuario.userId}
            AND material_id = ANY(${filtradasIds}::text[])
        `;
        for (const er of estadoRows) {
          mapaEstadoUsuario.set(er.material_id, {
            esFavorito: Boolean(er.es_favorito),
            enLectura: Boolean(er.en_lectura),
            ministerioId: er.ministerio_id ?? null,
            actualizadoEn: er.actualizado_en
              ? er.actualizado_en.toISOString()
              : undefined!
          });
        }
      } catch {
        // Tolerar entornos de test o pre-migración sin tabla materiales_usuario_estado
      }
    }

    const items: MaterialItemDto[] = await Promise.all(
      filtradas.map(
        async ({
          row: r,
          esPublico,
          soloLideres,
          categoria,
          ministerios,
          series: matSeries
        }) => {
          const urlDescarga =
            r.storage_path && this.storage
              ? await this.storage.crearUrlFirmadaMaterial(r.storage_path, 900)
              : r.url_externa;
          const estUser = mapaEstadoUsuario.get(r.id);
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
            esPublicoIglesia: esPublico,
            soloLideres,
            categoria,
            autorNombre: r.autor_nombre ?? null,
            ministerios,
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
            ministerioId: r.ministerio_id ?? ministerios[0]?.id ?? null,
            ministerioNombre:
              r.ministerio_nombre ?? ministerios[0]?.nombre ?? null,
            claseEscuelaBiblicaId: r.clase_escuela_biblica_id ?? null,
            claseEscuelaBiblicaNombre: r.clase_escuela_biblica_nombre ?? null,
            celulas: [],
            encuentrosCount: 0,
            estadoUsuario: estUser ?? { esFavorito: false, enLectura: false },
            createdAt: r.created_at.toISOString(),
            updatedAt: r.updated_at.toISOString()
          };
        }
      )
    );

    const seriesCountMap = new Map<string, number>();
    for (const item of items) {
      const seenForItem = new Set<string>();
      for (const s of item.series ?? []) {
        if (!seenForItem.has(s.serieId)) {
          seenForItem.add(s.serieId);
          seriesCountMap.set(
            s.serieId,
            (seriesCountMap.get(s.serieId) ?? 0) + 1
          );
        }
      }
      if (item.serieId && !seenForItem.has(item.serieId)) {
        seriesCountMap.set(
          item.serieId,
          (seriesCountMap.get(item.serieId) ?? 0) + 1
        );
      }
    }

    const series = await this.listarSeries({
      usuario: params.usuario,
      ministerioId: ministerioFilter ?? undefined,
      conteosOverride: seriesCountMap
    });
    const seriesFiltradas = esMiembro
      ? series.filter((s) => (seriesCountMap.get(s.id) ?? 0) > 0)
      : series;

    return {
      total: items.length,
      items,
      series: seriesFiltradas,
      ministeriosVisibles: esMiembro ? [] : ministeriosVisibles,
      ministeriosGestionables: esMiembro ? [] : ministeriosGestionables
    };
  }

  public async listarSeries(params: {
    usuario: AuthenticatedUser;
    ministerioId?: string;
    conteosOverride?: Map<string, number>;
  }): Promise<SerieMaterialDto[]> {
    const iglesiaId = params.usuario.iglesiaId!;
    const { ministeriosUsuarioIds } = await this.obtenerContextoMinisterios(
      params.usuario
    );
    const esAdmin = esAdminBiblioteca(params.usuario);
    const esMiembro = params.usuario.rol === RolSistema.MIEMBRO;

    let rows: Array<{
      id: string;
      titulo: string;
      descripcion: string | null;
      orden: number;
      activa: boolean;
      ministerio_id: string | null;
      ministerio_nombre: string | null;
      cantidad_materiales: number | bigint;
      created_at: Date;
      updated_at: Date;
    }> = [];

    try {
      rows = await this.prisma.$queryRaw`
        SELECT
          s.id,
          s.titulo,
          s.descripcion,
          s.orden,
          s.activa,
          s.ministerio_id,
          min.nombre AS ministerio_nombre,
          COALESCE((
            SELECT COUNT(DISTINCT x.material_id)
            FROM (
              SELECT ms.material_id FROM materiales_series ms WHERE ms.serie_id = s.id
              UNION
              SELECT m.id AS material_id FROM materiales m WHERE m.serie_id = s.id AND m.iglesia_id = ${iglesiaId}
            ) x
          ), 0)::int AS cantidad_materiales,
          s.created_at,
          s.updated_at
        FROM series_material s
        LEFT JOIN ministerios min ON min.id = s.ministerio_id
        WHERE s.iglesia_id = ${iglesiaId}
          AND s.activa = true
        ORDER BY s.orden ASC, s.titulo ASC
      `;
    } catch {
      // Fallback para entornos aún sin migración materiales_series / ministerio_id
      rows = await this.prisma.$queryRaw`
        SELECT
          s.id,
          s.titulo,
          s.descripcion,
          s.orden,
          s.activa,
          NULL::text AS ministerio_id,
          NULL::text AS ministerio_nombre,
          COALESCE((SELECT COUNT(*) FROM materiales m WHERE m.serie_id = s.id AND m.iglesia_id = ${iglesiaId}), 0)::int AS cantidad_materiales,
          s.created_at,
          s.updated_at
        FROM series_material s
        WHERE s.iglesia_id = ${iglesiaId}
          AND s.activa = true
        ORDER BY s.orden ASC, s.titulo ASC
      `;
    }

    return rows
      .filter((s) => {
        if (esMiembro) {
          if (s.ministerio_id) return false;
          if (params.conteosOverride !== undefined) {
            return (params.conteosOverride.get(s.id) ?? 0) > 0;
          }
          return true;
        }
        if (!esAdmin && s.ministerio_id && !ministeriosUsuarioIds.has(s.ministerio_id)) {
          return false;
        }
        if (params.ministerioId) {
          return !s.ministerio_id || s.ministerio_id === params.ministerioId;
        }
        return true;
      })
      .map((s) => {
        const count =
          params.conteosOverride !== undefined &&
          params.conteosOverride.has(s.id)
            ? params.conteosOverride.get(s.id)!
            : Number(s.cantidad_materiales ?? 0);
        return {
          id: s.id,
          titulo: s.titulo,
          nombre: s.titulo,
          descripcion: s.descripcion,
          orden: s.orden,
          activa: s.activa,
          ministerioId: s.ministerio_id ?? null,
          ministerioNombre: s.ministerio_nombre ?? null,
          totalMateriales: count,
          cantidadMateriales: count,
          createdAt: s.created_at.toISOString(),
          updatedAt: s.updated_at.toISOString()
        };
      });
  }

  public async crearSerie(params: {
    usuario: AuthenticatedUser;
    nombre: string;
    descripcion?: string | null;
    orden?: number;
    ministerioId?: string | null;
  }): Promise<{ serie: SerieMaterialDto; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const minId = params.ministerioId?.trim() || null;
    if (minId && !esAdminBiblioteca(params.usuario)) {
      const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
        params.usuario
      );
      if (!alcance.puedeGestionar(minId)) {
        throw new ForbiddenException(
          "No tenés permiso para crear series en este ministerio."
        );
      }
    }

    const id = randomUUID();
    const ahora = new Date();
    const titulo = params.nombre.trim();
    const descripcion = params.descripcion?.trim() || null;
    const orden = Number.isFinite(params.orden) ? Number(params.orden) : 0;

    await this.prisma.$executeRaw`
      INSERT INTO series_material (
        id, iglesia_id, ministerio_id, titulo, descripcion, orden, activa, created_at, updated_at
      ) VALUES (
        ${id}, ${iglesiaId}, ${minId}, ${titulo}, ${descripcion}, ${orden}, true, ${ahora}, ${ahora}
      )
    `;

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: "SERIE_MATERIAL_CREADA",
      entidad: "SerieMaterial",
      entidadId: id,
      resumen: `Colección / serie "${titulo}" creada.`,
      metadata: { serieId: id, titulo, ministerioId: minId }
    });

    return {
      serie: {
        id,
        titulo,
        nombre: titulo,
        descripcion,
        orden,
        activa: true,
        ministerioId: minId,
        ministerioNombre: null,
        totalMateriales: 0,
        cantidadMateriales: 0,
        createdAt: ahora.toISOString(),
        updatedAt: ahora.toISOString()
      },
      mensaje: "Colección creada correctamente."
    };
  }

  public async actualizarSerie(params: {
    usuario: AuthenticatedUser;
    serieId: string;
    nombre?: string;
    descripcion?: string | null;
    orden?: number;
    activa?: boolean;
    ministerioId?: string | null;
  }): Promise<{ serie: SerieMaterialDto; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        titulo: string;
        descripcion: string | null;
        orden: number;
        activa: boolean;
        ministerio_id: string | null;
        created_at: Date;
      }>
    >`
      SELECT id, titulo, descripcion, orden, activa, ministerio_id, created_at
      FROM series_material
      WHERE id = ${params.serieId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No se encontró la colección solicitada.");
    }

    if (!esAdminBiblioteca(params.usuario) && actual.ministerio_id) {
      const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
        params.usuario
      );
      if (!alcance.puedeGestionar(actual.ministerio_id)) {
        throw new ForbiddenException(
          "No tenés permiso para editar esta colección."
        );
      }
    }

    const titulo = params.nombre?.trim() || actual.titulo;
    const descripcion =
      params.descripcion !== undefined
        ? params.descripcion?.trim() || null
        : actual.descripcion;
    const orden = params.orden !== undefined ? params.orden : actual.orden;
    const activa = params.activa !== undefined ? params.activa : actual.activa;
    const ministerioId =
      params.ministerioId !== undefined
        ? params.ministerioId?.trim() || null
        : actual.ministerio_id;
    const ahora = new Date();

    await this.prisma.$executeRaw`
      UPDATE series_material
      SET
        titulo = ${titulo},
        descripcion = ${descripcion},
        orden = ${orden},
        activa = ${activa},
        ministerio_id = ${ministerioId},
        updated_at = ${ahora}
      WHERE id = ${params.serieId} AND iglesia_id = ${iglesiaId}
    `;

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: "SERIE_MATERIAL_ACTUALIZADA",
      entidad: "SerieMaterial",
      entidadId: params.serieId,
      resumen: `Colección / serie "${titulo}" actualizada.`,
      metadata: { serieId: params.serieId, titulo, ministerioId }
    });

    return {
      serie: {
        id: params.serieId,
        titulo,
        nombre: titulo,
        descripcion,
        orden,
        activa,
        ministerioId,
        createdAt: actual.created_at.toISOString(),
        updatedAt: ahora.toISOString()
      },
      mensaje: "Colección actualizada correctamente."
    };
  }

  public async eliminarSerie(params: {
    usuario: AuthenticatedUser;
    serieId: string;
  }): Promise<{ eliminada: true; materialesPreservados: number; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; titulo: string; ministerio_id: string | null }>
    >`
      SELECT id, titulo, ministerio_id
      FROM series_material
      WHERE id = ${params.serieId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const actual = rows[0];
    if (!actual) {
      throw new NotFoundException("No se encontró la colección solicitada.");
    }

    if (!esAdminBiblioteca(params.usuario) && actual.ministerio_id) {
      const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
        params.usuario
      );
      if (!alcance.puedeGestionar(actual.ministerio_id)) {
        throw new ForbiddenException(
          "No tenés permiso para eliminar esta colección."
        );
      }
    }

    const contarRows = await this.prisma.$queryRaw<Array<{ total: number | bigint }>>`
      SELECT COUNT(DISTINCT x.material_id)::int AS total
      FROM (
        SELECT ms.material_id FROM materiales_series ms WHERE ms.serie_id = ${params.serieId}
        UNION
        SELECT m.id AS material_id FROM materiales m WHERE m.serie_id = ${params.serieId} AND m.iglesia_id = ${iglesiaId}
      ) x
    `;
    const materialesPreservados = Number(contarRows[0]?.total ?? 0);

    const ejecutar = async (tx: Pick<PrismaService, "$executeRaw">) => {
      try {
        await tx.$executeRaw`
          DELETE FROM materiales_series WHERE serie_id = ${params.serieId}
        `;
      } catch {
        // Tolerar entornos sin tabla pivote migrada
      }
      await tx.$executeRaw`
        UPDATE materiales SET serie_id = NULL, updated_at = NOW()
        WHERE serie_id = ${params.serieId} AND iglesia_id = ${iglesiaId}
      `;
      await tx.$executeRaw`
        DELETE FROM series_material
        WHERE id = ${params.serieId} AND iglesia_id = ${iglesiaId}
      `;
    };

    if (typeof this.prisma.$transaction === "function") {
      await this.prisma.$transaction(async (tx) => {
        await ejecutar(tx);
      });
    } else {
      await ejecutar(this.prisma);
    }

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: "SERIE_MATERIAL_ELIMINADA",
      entidad: "SerieMaterial",
      entidadId: params.serieId,
      resumen: `Colección / serie "${actual.titulo}" eliminada (${materialesPreservados} materiales preservados).`,
      metadata: {
        serieId: params.serieId,
        titulo: actual.titulo,
        materialesPreservados
      }
    });

    return {
      eliminada: true,
      materialesPreservados,
      mensaje: `Colección "${actual.titulo}" eliminada. Los ${materialesPreservados} materiales asociados permanecen en la Biblioteca.`
    };
  }

  public async asignarAMinisterio(params: {
    usuario: AuthenticatedUser;
    materialId: string;
    ministerioId: string;
  }): Promise<{ ok: true; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
      params.usuario
    );
    if (
      !esAdminBiblioteca(params.usuario) &&
      !alcance.puedeGestionar(params.ministerioId)
    ) {
      throw new ForbiddenException(
        "No tenés permiso para gestionar la biblioteca de este ministerio."
      );
    }

    const matRows = await this.prisma.$queryRaw<
      Array<{ id: string; titulo: string }>
    >`
      SELECT id, titulo FROM materiales
      WHERE id = ${params.materialId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = matRows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material solicitado.");
    }

    await this.prisma.$executeRaw`
      INSERT INTO materiales_biblioteca_ministerio (
        id, material_id, ministerio_id, asignado_por_usuario_id
      ) VALUES (
        ${randomUUID()}, ${params.materialId}, ${params.ministerioId}, ${params.usuario.userId}
      )
      ON CONFLICT (material_id, ministerio_id) DO NOTHING
    `;

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: "BIBLIOTECA_MATERIAL_ASIGNADO_MINISTERIO",
      entidad: "Material",
      entidadId: params.materialId,
      resumen: `Material "${mat.titulo}" asignado al ministerio ${params.ministerioId}.`,
      metadata: {
        materialId: params.materialId,
        ministerioId: params.ministerioId
      }
    });

    return { ok: true, mensaje: "Material asignado al ministerio." };
  }

  public async quitarDeMinisterio(params: {
    usuario: AuthenticatedUser;
    materialId: string;
    ministerioId: string;
  }): Promise<{ ok: true; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
      params.usuario
    );
    if (
      !esAdminBiblioteca(params.usuario) &&
      !alcance.puedeGestionar(params.ministerioId)
    ) {
      throw new ForbiddenException(
        "No tenés permiso para gestionar la biblioteca de este ministerio."
      );
    }

    const matRows = await this.prisma.$queryRaw<
      Array<{ id: string; titulo: string; ministerio_id: string | null }>
    >`
      SELECT id, titulo, ministerio_id FROM materiales
      WHERE id = ${params.materialId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = matRows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material solicitado.");
    }

    await this.prisma.$executeRaw`
      DELETE FROM materiales_biblioteca_ministerio
      WHERE material_id = ${params.materialId}
        AND ministerio_id = ${params.ministerioId}
    `;
    if (mat.ministerio_id === params.ministerioId) {
      await this.prisma.$executeRaw`
        UPDATE materiales SET ministerio_id = NULL, updated_at = NOW()
        WHERE id = ${params.materialId} AND iglesia_id = ${iglesiaId}
      `;
    }

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: "BIBLIOTECA_MATERIAL_QUITADO_MINISTERIO",
      entidad: "Material",
      entidadId: params.materialId,
      resumen: `Material "${mat.titulo}" quitado del ministerio ${params.ministerioId}.`,
      metadata: {
        materialId: params.materialId,
        ministerioId: params.ministerioId
      }
    });

    return { ok: true, mensaje: "Material quitado del ministerio." };
  }

  public async cambiarVisibilidad(params: {
    usuario: AuthenticatedUser;
    materialId: string;
    esPublicoIglesia: boolean;
    soloLideres?: boolean;
  }): Promise<{ ok: true; esPublicoIglesia: boolean; soloLideres: boolean; mensaje: string }> {
    const iglesiaId = params.usuario.iglesiaId!;
    const alcance = await this.permisosMinisterio.resolverAlcanceUsuario(
      params.usuario
    );

    const matRows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        titulo: string;
        creado_por_id: string;
        ministerio_id: string | null;
        es_publico_iglesia: boolean | null;
        solo_lideres: boolean | null;
      }>
    >`
      SELECT id, titulo, creado_por_id, ministerio_id, es_publico_iglesia, solo_lideres
      FROM materiales
      WHERE id = ${params.materialId} AND iglesia_id = ${iglesiaId}
      LIMIT 1
    `;
    const mat = matRows[0];
    if (!mat) {
      throw new NotFoundException("No se encontró el material solicitado.");
    }

    const pivRows = await this.prisma.$queryRaw<Array<{ ministerio_id: string }>>`
      SELECT ministerio_id FROM materiales_biblioteca_ministerio
      WHERE material_id = ${params.materialId}
    `;
    const minIds = Array.from(
      new Set([
        ...(mat.ministerio_id ? [mat.ministerio_id] : []),
        ...pivRows.map((p) => p.ministerio_id)
      ])
    );

    const autorizado =
      esAdminBiblioteca(params.usuario) ||
      (params.usuario.rol === RolSistema.LIDER_MINISTERIO &&
        (mat.creado_por_id === params.usuario.userId ||
          minIds.some((id) => alcance.puedeGestionar(id))));

    if (!autorizado) {
      throw new ForbiddenException(
        "No tenés permiso para cambiar la visibilidad de este material."
      );
    }

    const nextSoloLideres =
      params.soloLideres !== undefined
        ? params.soloLideres
        : Boolean(mat.solo_lideres);
    const nextVis = nextSoloLideres ? "SOLO_LIDERES_CELULA" : "PUBLICO_IGLESIA";
    const nextAlcance = params.esPublicoIglesia ? "GLOBAL_IGLESIA" : "MINISTERIO";

    await this.prisma.$executeRaw`
      UPDATE materiales
      SET
        es_publico_iglesia = ${params.esPublicoIglesia},
        solo_lideres = ${nextSoloLideres},
        visibilidad = ${nextVis}::"VisibilidadMaterial",
        alcance = ${nextAlcance}::"AlcanceMaterial",
        updated_at = NOW()
      WHERE id = ${params.materialId} AND iglesia_id = ${iglesiaId}
    `;

    await this.auditoria?.registrar({
      usuarioId: params.usuario.userId,
      modulo: "BIBLIOTECA",
      accion: params.esPublicoIglesia
        ? "BIBLIOTECA_MATERIAL_PUBLICADO_GENERAL"
        : "BIBLIOTECA_MATERIAL_PRIVADO_MINISTERIO",
      entidad: "Material",
      entidadId: params.materialId,
      resumen: params.esPublicoIglesia
        ? `Material "${mat.titulo}" publicado en Biblioteca General.`
        : `Material "${mat.titulo}" configurado como privado de ministerio.`,
      metadata: {
        materialId: params.materialId,
        antes: {
          esPublicoIglesia: Boolean(mat.es_publico_iglesia),
          soloLideres: Boolean(mat.solo_lideres)
        },
        despues: {
          esPublicoIglesia: params.esPublicoIglesia,
          soloLideres: nextSoloLideres
        }
      }
    });

    return {
      ok: true,
      esPublicoIglesia: params.esPublicoIglesia,
      soloLideres: nextSoloLideres,
      mensaje: params.esPublicoIglesia
        ? "Material publicado en la Biblioteca General."
        : "Material actualizado a privado de ministerio."
    };
  }
}
