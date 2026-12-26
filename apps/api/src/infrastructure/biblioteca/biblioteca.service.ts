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
    const alcanceFilter = (params.alcance ?? "").toUpperCase();
    const ministerioFilter = params.ministerioId?.trim() || null;
    const categoriaFilter = params.categoria?.trim().toUpperCase() || null;
    const serieFilter = params.serieId?.trim() || null;

    const filtradas: Array<{
      row: MaterialBibliotecaRow;
      esPublico: boolean;
      soloLideres: boolean;
      categoria: CategoriaBibliotecaDto;
      ministerios: MinisterioOpcionBiblioteca[];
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
      if (serieFilter && r.serie_id !== serieFilter) continue;
      if (qNorm) {
        const haystack = [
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
        if (!haystack.includes(qNorm)) continue;
      }

      filtradas.push({
        row: r,
        esPublico,
        soloLideres,
        categoria,
        ministerios: pivMins
      });
    }

    const items: MaterialItemDto[] = await Promise.all(
      filtradas.map(async ({ row: r, esPublico, soloLideres, categoria, ministerios }) => {
        const urlDescarga =
          r.storage_path && this.storage
            ? await this.storage.crearUrlFirmadaMaterial(r.storage_path, 900)
            : r.url_externa;
        return {
          id: r.id,
          serieId: r.serie_id,
          serieTitulo: r.serie_titulo,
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
          createdAt: r.created_at.toISOString(),
          updatedAt: r.updated_at.toISOString()
        };
      })
    );

    const seriesCountMap = new Map<string, number>();
    for (const item of items) {
      if (item.serieId) {
        seriesCountMap.set(
          item.serieId,
          (seriesCountMap.get(item.serieId) ?? 0) + 1
        );
      }
    }

    let seriesRows: Array<{
      id: string;
      titulo: string;
      descripcion: string | null;
      orden: number;
      activa: boolean;
      created_at: Date;
      updated_at: Date;
    }> = [];
    try {
      seriesRows = await this.prisma.$queryRaw`
        SELECT id, titulo, descripcion, orden, activa, created_at, updated_at
        FROM series_material
        WHERE iglesia_id = ${iglesiaId} AND activa = true
        ORDER BY orden ASC, titulo ASC
      `;
    } catch {
      seriesRows = [];
    }

    const series: SerieMaterialDto[] = seriesRows
      .filter((s) => (seriesCountMap.get(s.id) ?? 0) > 0)
      .map((s) => ({
        id: s.id,
        titulo: s.titulo,
        descripcion: s.descripcion,
        orden: s.orden,
        activa: s.activa,
        totalMateriales: seriesCountMap.get(s.id) ?? 0,
        createdAt: s.created_at.toISOString(),
        updatedAt: s.updated_at.toISOString()
      }));

    return {
      total: items.length,
      items,
      series,
      ministeriosVisibles,
      ministeriosGestionables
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
