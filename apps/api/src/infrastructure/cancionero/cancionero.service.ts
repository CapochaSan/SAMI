import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  ActualizarCancionDto,
  ActualizarCancionReunionDto,
  AgregarCancionReunionDto,
  AgregarCancionReunionResponseDto,
  CancionDetalleDto,
  CancionResumenDto,
  CrearCancionDto,
  FormatoAcordesDto,
  FormatoExportacionSetlistDto,
  ImportarCancionesLoteDto,
  ImportarCancionesLoteResponseDto,
  ListarCancionesResponseDto,
  ModoExportacionPdfDto,
  ReunionCancionItemDto,
  RolSistema
} from "@sami/contracts";
import {
  deduplicarEtiquetas,
  normalizarTituloCancion,
  sanitizarBpm,
  sanitizarMultilineaOpcional,
  sanitizarTextoCancion,
  sanitizarTextoOpcional,
  sanitizarUrlCancion
} from "@sami/domain";
import { TurnosReunionService } from "../agenda/turnos-reunion.service";
import { AuditoriaSistemaService } from "../audit/auditoria-sistema.service";
import { AuthenticatedUser } from "../auth/jwt.strategy";
import { PrismaService } from "../prisma/prisma.service";
import { CancioneroPdfBuilder } from "./cancionero-pdf.builder";

export interface FiltrosListarCanciones {
  q?: string;
  etiqueta?: string;
  tonalidad?: string;
  conAcordes?: boolean;
  page?: number;
  limit?: number;
}

type CoincidenciaBusquedaCancion = "TITULO" | "ARTISTA" | "LETRA";

function normalizarSinTildes(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function construirExtractoLetra(
  letra: string | null | undefined,
  termino: string
): string | null {
  if (!letra) return null;
  const lineaPlana = letra.replace(/\r?\n+/g, " · ").replace(/\s+/g, " ").trim();
  if (!lineaPlana) return null;
  const normLetra = normalizarSinTildes(lineaPlana);
  const normQ = normalizarSinTildes(termino).trim();
  if (!normQ) return null;
  const idx = normLetra.indexOf(normQ);
  if (idx < 0) return null;
  const start = Math.max(0, idx - 22);
  const end = Math.min(lineaPlana.length, start + 72);
  const slice = lineaPlana.slice(start, end).trim();
  return `${start > 0 ? "…" : ""}${slice}${end < lineaPlana.length ? "…" : ""}`;
}

function normalizarFormatoAcordes(raw?: string | null): FormatoAcordesDto {
  return raw?.toUpperCase() === "CHORDPRO" ? "CHORDPRO" : "LINEAS";
}

@Injectable()
export class CancioneroService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(TurnosReunionService)
    private readonly turnosReunionService: TurnosReunionService,
    @Inject(CancioneroPdfBuilder)
    private readonly pdfBuilder: CancioneroPdfBuilder,
    @Optional()
    @Inject(AuditoriaSistemaService)
    private readonly auditoriaService?: AuditoriaSistemaService
  ) {}

  public async puedeEditarCancionero(
    usuario: AuthenticatedUser
  ): Promise<boolean> {
    if (!usuario.iglesiaId) return false;

    const esAdmin =
      usuario.esSuperAdmin === true ||
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;

    if (esAdmin) {
      return true;
    }

    if (usuario.personaId && this.prisma.personaRecord?.findUnique) {
      const persona = await this.prisma.personaRecord.findUnique({
        where: { id: usuario.personaId },
        select: { eliminado: true, enDisciplina: true }
      });
      if (persona && (persona.eliminado || persona.enDisciplina)) {
        return false;
      }
    }

    if (usuario.rol === RolSistema.LIDER_MINISTERIO) {
      return true;
    }

    if (usuario.rol === RolSistema.SERVIDOR && usuario.personaId) {
      const delegacion =
        await this.prisma.asignacionMinisterioRecord.findFirst({
          where: {
            personaId: usuario.personaId,
            activa: true,
            suspendidaPorDisciplina: false,
            puedeGestionarTurnos: true,
            ministerio: {
              activo: true
            },
            persona: {
              eliminado: false,
              enDisciplina: false
            }
          },
          select: { id: true }
        });
      return Boolean(delegacion);
    }

    return false;
  }

  private async asegurarPuedeEditar(
    usuario: AuthenticatedUser
  ): Promise<string> {
    const iglesiaId = usuario.iglesiaId;
    if (!iglesiaId) {
      throw new ForbiddenException(
        "Necesitás una iglesia activa para acceder al cancionero."
      );
    }
    const permitido = await this.puedeEditarCancionero(usuario);
    if (!permitido) {
      throw new ForbiddenException(
        "Solo pastores, líderes de ministerio o servidores con gestión de turnos delegada pueden modificar el cancionero o los setlists."
      );
    }
    return iglesiaId;
  }

  private async buscarIdsDifusos(
    iglesiaId: string,
    terminoRaw: string
  ): Promise<Array<{ id: string; coincidenciaEn: CoincidenciaBusquedaCancion }>> {
    const termino = sanitizarTextoCancion(terminoRaw);
    if (termino.length < 2) return [];

    try {
      const rows = await this.prisma.$queryRaw<
        Array<{
          id: string;
          relevancia: number;
          coincidencia_en: CoincidenciaBusquedaCancion;
        }>
      >(Prisma.sql`
        WITH q AS (
          SELECT public.immutable_unaccent(lower(${termino})) AS norm
        )
        SELECT
          c.id,
          (
            CASE
              WHEN public.immutable_unaccent(lower(c.titulo)) = q.norm THEN 500.0
              WHEN public.immutable_unaccent(lower(c.titulo)) LIKE q.norm || '%' THEN 480.0
              WHEN public.immutable_unaccent(lower(c.titulo)) LIKE '%' || q.norm || '%' THEN 420.0
              WHEN similarity(public.immutable_unaccent(lower(c.titulo)), q.norm) > 0.25
                THEN 320.0 + similarity(public.immutable_unaccent(lower(c.titulo)), q.norm) * 50.0
              WHEN (c.artista IS NOT NULL AND public.immutable_unaccent(lower(c.artista)) LIKE '%' || q.norm || '%')
                OR (c.autor IS NOT NULL AND public.immutable_unaccent(lower(c.autor)) LIKE '%' || q.norm || '%')
                THEN 220.0
              WHEN (c.artista IS NOT NULL AND similarity(public.immutable_unaccent(lower(c.artista)), q.norm) > 0.3)
                OR (c.autor IS NOT NULL AND similarity(public.immutable_unaccent(lower(c.autor)), q.norm) > 0.3)
                THEN 180.0 + GREATEST(
                  COALESCE(similarity(public.immutable_unaccent(lower(c.artista)), q.norm), 0.0),
                  COALESCE(similarity(public.immutable_unaccent(lower(c.autor)), q.norm), 0.0)
                ) * 30.0
              WHEN public.immutable_unaccent(lower(c.letra_limpia)) LIKE '%' || q.norm || '%' THEN 100.0
              ELSE 0.0
            END
          )::double precision AS relevancia,
          CASE
            WHEN public.immutable_unaccent(lower(c.titulo)) LIKE '%' || q.norm || '%'
              OR similarity(public.immutable_unaccent(lower(c.titulo)), q.norm) > 0.25
              THEN 'TITULO'
            WHEN (c.artista IS NOT NULL AND (
                public.immutable_unaccent(lower(c.artista)) LIKE '%' || q.norm || '%'
                OR similarity(public.immutable_unaccent(lower(c.artista)), q.norm) > 0.3
              ))
              OR (c.autor IS NOT NULL AND (
                public.immutable_unaccent(lower(c.autor)) LIKE '%' || q.norm || '%'
                OR similarity(public.immutable_unaccent(lower(c.autor)), q.norm) > 0.3
              ))
              THEN 'ARTISTA'
            ELSE 'LETRA'
          END AS coincidencia_en
        FROM public.canciones c, q
        WHERE c.iglesia_id = ${iglesiaId}
          AND c.activa = true
          AND (
            public.immutable_unaccent(lower(c.titulo)) LIKE '%' || q.norm || '%'
            OR similarity(public.immutable_unaccent(lower(c.titulo)), q.norm) > 0.25
            OR (c.artista IS NOT NULL AND public.immutable_unaccent(lower(c.artista)) LIKE '%' || q.norm || '%')
            OR (c.artista IS NOT NULL AND similarity(public.immutable_unaccent(lower(c.artista)), q.norm) > 0.3)
            OR (c.autor IS NOT NULL AND public.immutable_unaccent(lower(c.autor)) LIKE '%' || q.norm || '%')
            OR (c.autor IS NOT NULL AND similarity(public.immutable_unaccent(lower(c.autor)), q.norm) > 0.3)
            OR public.immutable_unaccent(lower(c.letra_limpia)) LIKE '%' || q.norm || '%'
          )
        ORDER BY relevancia DESC, c.titulo_normalizado ASC
        LIMIT 200
      `);
      return rows.map((r) => ({
        id: r.id,
        coincidenciaEn: r.coincidencia_en
      }));
    } catch {
      const norm = normalizarSinTildes(termino).trim();
      const normTitulo = normalizarTituloCancion(termino);
      const fallback = await this.prisma.cancionRecord.findMany({
        where: {
          iglesiaId,
          activa: true,
          OR: [
            { tituloNormalizado: { contains: normTitulo, mode: "insensitive" } },
            { titulo: { contains: termino, mode: "insensitive" } },
            { artista: { contains: termino, mode: "insensitive" } },
            { autor: { contains: termino, mode: "insensitive" } },
            { letraLimpia: { contains: termino, mode: "insensitive" } }
          ]
        },
        select: {
          id: true,
          titulo: true,
          tituloNormalizado: true,
          artista: true,
          autor: true,
          letraLimpia: true
        },
        orderBy: { tituloNormalizado: "asc" },
        take: 200
      });

      const evaluados: Array<{
        id: string;
        score: number;
        tituloNorm: string;
        coincidenciaEn: CoincidenciaBusquedaCancion;
      }> = [];

      for (const c of fallback) {
        const t = normalizarSinTildes(c.titulo ?? "");
        const a = normalizarSinTildes(c.artista ?? "");
        const au = normalizarSinTildes(c.autor ?? "");
        const l = normalizarSinTildes(c.letraLimpia ?? "");

        if (t === norm) {
          evaluados.push({
            id: c.id,
            score: 500,
            tituloNorm: c.tituloNormalizado ?? t,
            coincidenciaEn: "TITULO"
          });
        } else if (t.startsWith(norm)) {
          evaluados.push({
            id: c.id,
            score: 480,
            tituloNorm: c.tituloNormalizado ?? t,
            coincidenciaEn: "TITULO"
          });
        } else if (t.includes(norm)) {
          evaluados.push({
            id: c.id,
            score: 420,
            tituloNorm: c.tituloNormalizado ?? t,
            coincidenciaEn: "TITULO"
          });
        } else if (a.includes(norm) || au.includes(norm)) {
          evaluados.push({
            id: c.id,
            score: 220,
            tituloNorm: c.tituloNormalizado ?? t,
            coincidenciaEn: "ARTISTA"
          });
        } else if (l.includes(norm)) {
          evaluados.push({
            id: c.id,
            score: 100,
            tituloNorm: c.tituloNormalizado ?? t,
            coincidenciaEn: "LETRA"
          });
        }
      }

      evaluados.sort(
        (x, y) =>
          y.score - x.score || x.tituloNorm.localeCompare(y.tituloNorm, "es")
      );
      return evaluados.map((e) => ({
        id: e.id,
        coincidenciaEn: e.coincidenciaEn
      }));
    }
  }

  public async listarCanciones(
    usuario: AuthenticatedUser,
    filtros: FiltrosListarCanciones
  ): Promise<ListarCancionesResponseDto> {
    const iglesiaId = usuario.iglesiaId!;
    const page = Math.max(1, Math.floor(filtros.page ?? 1));
    const limit = Math.min(100, Math.max(1, Math.floor(filtros.limit ?? 24)));
    const q = filtros.q?.trim() ?? "";
    const etiqueta = filtros.etiqueta?.trim() ?? "";
    const tonalidad = filtros.tonalidad?.trim() ?? "";

    let resultadosBusqueda: Array<{
      id: string;
      coincidenciaEn: CoincidenciaBusquedaCancion;
    }> | null = null;
    if (q.length >= 2) {
      resultadosBusqueda = await this.buscarIdsDifusos(iglesiaId, q);
      if (resultadosBusqueda.length === 0) {
        const [metaRows, totalConAcordes, puedeEditar] = await Promise.all([
          this.prisma.cancionRecord.findMany({
            where: { iglesiaId, activa: true },
            select: { etiquetas: true, tonalidadBase: true }
          }),
          this.prisma.cancionRecord.count({
            where: {
              iglesiaId,
              activa: true,
              letraConAcordes: { not: null },
              NOT: { letraConAcordes: "" }
            }
          }),
          this.puedeEditarCancionero(usuario)
        ]);
        return {
          items: [],
          total: 0,
          page,
          limit,
          totalPages: 1,
          totalConAcordes,
          etiquetasDisponibles: this.extraerEtiquetas(metaRows),
          tonalidadesDisponibles: this.extraerTonalidades(metaRows),
          puedeEditar
        };
      }
    }

    const idsOrdenRelevancia = resultadosBusqueda
      ? resultadosBusqueda.map((r) => r.id)
      : null;
    const mapaCoincidencia = resultadosBusqueda
      ? new Map(resultadosBusqueda.map((r) => [r.id, r.coincidenciaEn]))
      : null;

    const where: Prisma.CancionRecordWhereInput = {
      iglesiaId,
      activa: true,
      ...(idsOrdenRelevancia ? { id: { in: idsOrdenRelevancia } } : {}),
      ...(etiqueta ? { etiquetas: { has: etiqueta } } : {}),
      ...(tonalidad ? { tonalidadBase: tonalidad } : {}),
      ...(filtros.conAcordes
        ? {
            letraConAcordes: { not: null },
            NOT: { letraConAcordes: "" }
          }
        : {})
    };

    const [total, metaRows, totalConAcordes, puedeEditar] = await Promise.all([
      this.prisma.cancionRecord.count({ where }),
      this.prisma.cancionRecord.findMany({
        where: { iglesiaId, activa: true },
        select: { etiquetas: true, tonalidadBase: true }
      }),
      this.prisma.cancionRecord.count({
        where: {
          iglesiaId,
          activa: true,
          letraConAcordes: { not: null },
          NOT: { letraConAcordes: "" }
        }
      }),
      this.puedeEditarCancionero(usuario)
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);

    const rows = await this.prisma.cancionRecord.findMany({
      where,
      select: {
        id: true,
        titulo: true,
        artista: true,
        autor: true,
        tonalidadBase: true,
        bpm: true,
        compas: true,
        formatoAcordes: true,
        letraLimpia: true,
        letraConAcordes: true,
        urlYoutube: true,
        urlSpotify: true,
        etiquetas: true,
        actualizadoEn: true,
        usosEnReunion: {
          select: {
            reunionAgenda: {
              select: { fechaInicio: true }
            }
          },
          orderBy: {
            reunionAgenda: { fechaInicio: "desc" }
          }
        }
      },
      orderBy: idsOrdenRelevancia ? undefined : { tituloNormalizado: "asc" },
      ...(idsOrdenRelevancia
        ? {}
        : { skip: (safePage - 1) * limit, take: limit })
    });

    let ordenados = rows;
    if (idsOrdenRelevancia) {
      const rank = new Map(idsOrdenRelevancia.map((id, i) => [id, i]));
      ordenados = [...rows]
        .sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999))
        .slice((safePage - 1) * limit, safePage * limit);
    }

    const items: CancionResumenDto[] = ordenados.map((r) => {
      const coincidenciaEn = mapaCoincidencia?.get(r.id) ?? null;
      const extractoCoincidencia =
        coincidenciaEn === "LETRA"
          ? construirExtractoLetra(r.letraLimpia, q)
          : null;
      return {
        id: r.id,
        titulo: r.titulo,
        artista: r.artista,
        autor: r.autor,
        tonalidadBase: r.tonalidadBase,
        bpm: r.bpm,
        compas: r.compas,
        formatoAcordes: normalizarFormatoAcordes(r.formatoAcordes),
        tieneAcordes: Boolean(
          r.letraConAcordes && r.letraConAcordes.trim().length > 0
        ),
        urlYoutube: r.urlYoutube,
        urlSpotify: r.urlSpotify,
        etiquetas: r.etiquetas,
        vecesUsada: r.usosEnReunion.length,
        ultimoUsoFecha:
          r.usosEnReunion[0]?.reunionAgenda.fechaInicio.toISOString() ?? null,
        actualizadoEn: r.actualizadoEn.toISOString(),
        ...(coincidenciaEn ? { coincidenciaEn } : {}),
        ...(extractoCoincidencia ? { extractoCoincidencia } : {})
      };
    });

    return {
      items,
      total,
      page: safePage,
      limit,
      totalPages,
      totalConAcordes,
      etiquetasDisponibles: this.extraerEtiquetas(metaRows),
      tonalidadesDisponibles: this.extraerTonalidades(metaRows),
      puedeEditar
    };
  }

  private extraerEtiquetas(rows: Array<{ etiquetas: string[] }>): string[] {
    const set = new Set<string>();
    for (const r of rows) {
      for (const e of r.etiquetas) {
        if (e.trim()) set.add(e.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }

  private extraerTonalidades(
    rows: Array<{ tonalidadBase: string | null }>
  ): string[] {
    const set = new Set<string>();
    for (const r of rows) {
      if (r.tonalidadBase?.trim()) set.add(r.tonalidadBase.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }

  public async obtenerDetalle(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<CancionDetalleDto> {
    const iglesiaId = usuario.iglesiaId!;
    const row = await this.prisma.cancionRecord.findFirst({
      where: { id, iglesiaId, activa: true },
      include: {
        usosEnReunion: {
          select: {
            reunionAgenda: {
              select: { fechaInicio: true }
            }
          },
          orderBy: {
            reunionAgenda: { fechaInicio: "desc" }
          }
        }
      }
    });

    if (!row) {
      throw new NotFoundException("La canción solicitada no existe.");
    }

    return {
      id: row.id,
      origenExternoId: row.origenExternoId,
      titulo: row.titulo,
      artista: row.artista,
      autor: row.autor,
      tonalidadBase: row.tonalidadBase,
      bpm: row.bpm,
      compas: row.compas,
      letraLimpia: row.letraLimpia,
      letraConAcordes: row.letraConAcordes,
      formatoAcordes: normalizarFormatoAcordes(row.formatoAcordes),
      tieneAcordes: Boolean(
        row.letraConAcordes && row.letraConAcordes.trim().length > 0
      ),
      urlYoutube: row.urlYoutube,
      urlSpotify: row.urlSpotify,
      notas: row.notas,
      etiquetas: row.etiquetas,
      activa: row.activa,
      vecesUsada: row.usosEnReunion.length,
      ultimoUsoFecha:
        row.usosEnReunion[0]?.reunionAgenda.fechaInicio.toISOString() ?? null,
      creadoEn: row.creadoEn.toISOString(),
      actualizadoEn: row.actualizadoEn.toISOString()
    };
  }

  public async crear(
    usuario: AuthenticatedUser,
    dto: CrearCancionDto
  ): Promise<CancionDetalleDto> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);
    const titulo = sanitizarTextoCancion(dto.titulo).replace(/\s+/g, " ");
    const tituloNormalizado = normalizarTituloCancion(titulo).slice(0, 220);

    const creada = await this.prisma.cancionRecord.create({
      data: {
        iglesiaId,
        origenExternoId: sanitizarTextoOpcional(dto.origenExternoId),
        titulo,
        tituloNormalizado,
        artista: sanitizarTextoOpcional(dto.artista),
        autor: sanitizarTextoOpcional(dto.autor),
        tonalidadBase: sanitizarTextoOpcional(dto.tonalidadBase),
        bpm: sanitizarBpm(dto.bpm),
        compas: sanitizarTextoOpcional(dto.compas),
        letraLimpia: sanitizarMultilineaOpcional(dto.letraLimpia) ?? "",
        letraConAcordes: sanitizarMultilineaOpcional(dto.letraConAcordes),
        formatoAcordes: normalizarFormatoAcordes(dto.formatoAcordes),
        urlYoutube: sanitizarUrlCancion(dto.urlYoutube),
        urlSpotify: sanitizarUrlCancion(dto.urlSpotify),
        notas: sanitizarMultilineaOpcional(dto.notas),
        etiquetas: deduplicarEtiquetas(dto.etiquetas ?? []),
        creadoPorId: usuario.userId
      }
    });

    await this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "CANCIONERO",
      accion: "CANCION_CREADA",
      entidad: "Cancion",
      entidadId: creada.id,
      resumen: `Se creó la canción "${creada.titulo}".`,
      snapshotDespues: {
        titulo: creada.titulo,
        tonalidadBase: creada.tonalidadBase,
        artista: creada.artista
      }
    });

    return {
      id: creada.id,
      origenExternoId: creada.origenExternoId,
      titulo: creada.titulo,
      artista: creada.artista,
      autor: creada.autor,
      tonalidadBase: creada.tonalidadBase,
      bpm: creada.bpm,
      compas: creada.compas,
      letraLimpia: creada.letraLimpia,
      letraConAcordes: creada.letraConAcordes,
      formatoAcordes: normalizarFormatoAcordes(creada.formatoAcordes),
      tieneAcordes: Boolean(
        creada.letraConAcordes && creada.letraConAcordes.trim().length > 0
      ),
      urlYoutube: creada.urlYoutube,
      urlSpotify: creada.urlSpotify,
      notas: creada.notas,
      etiquetas: creada.etiquetas,
      activa: creada.activa,
      vecesUsada: 0,
      ultimoUsoFecha: null,
      creadoEn: creada.creadoEn.toISOString(),
      actualizadoEn: creada.actualizadoEn.toISOString()
    };
  }

  public async actualizar(
    usuario: AuthenticatedUser,
    id: string,
    dto: ActualizarCancionDto
  ): Promise<CancionDetalleDto> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);
    const existente = await this.prisma.cancionRecord.findFirst({
      where: { id, iglesiaId, activa: true }
    });
    if (!existente) {
      throw new NotFoundException("La canción solicitada no existe.");
    }

    const data: Prisma.CancionRecordUpdateInput = {};
    if (dto.titulo !== undefined) {
      const titulo = sanitizarTextoCancion(dto.titulo).replace(/\s+/g, " ");
      data.titulo = titulo;
      data.tituloNormalizado = normalizarTituloCancion(titulo).slice(0, 220);
    }
    if (dto.origenExternoId !== undefined) {
      data.origenExternoId = sanitizarTextoOpcional(dto.origenExternoId);
    }
    if (dto.artista !== undefined) {
      data.artista = sanitizarTextoOpcional(dto.artista);
    }
    if (dto.autor !== undefined) {
      data.autor = sanitizarTextoOpcional(dto.autor);
    }
    if (dto.tonalidadBase !== undefined) {
      data.tonalidadBase = sanitizarTextoOpcional(dto.tonalidadBase);
    }
    if (dto.bpm !== undefined) {
      data.bpm = sanitizarBpm(dto.bpm);
    }
    if (dto.compas !== undefined) {
      data.compas = sanitizarTextoOpcional(dto.compas);
    }
    if (dto.letraLimpia !== undefined) {
      data.letraLimpia = sanitizarMultilineaOpcional(dto.letraLimpia) ?? "";
    }
    if (dto.letraConAcordes !== undefined) {
      data.letraConAcordes = sanitizarMultilineaOpcional(dto.letraConAcordes);
    }
    if (dto.formatoAcordes !== undefined) {
      data.formatoAcordes = normalizarFormatoAcordes(dto.formatoAcordes);
    }
    if (dto.urlYoutube !== undefined) {
      data.urlYoutube = sanitizarUrlCancion(dto.urlYoutube);
    }
    if (dto.urlSpotify !== undefined) {
      data.urlSpotify = sanitizarUrlCancion(dto.urlSpotify);
    }
    if (dto.notas !== undefined) {
      data.notas = sanitizarMultilineaOpcional(dto.notas);
    }
    if (dto.etiquetas !== undefined) {
      data.etiquetas = deduplicarEtiquetas(dto.etiquetas);
    }

    const actualizada = await this.prisma.cancionRecord.update({
      where: { id },
      data
    });

    await this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "CANCIONERO",
      accion: "CANCION_ACTUALIZADA",
      entidad: "Cancion",
      entidadId: id,
      resumen: `Se actualizó la canción "${actualizada.titulo}".`,
      snapshotAntes: {
        titulo: existente.titulo,
        tonalidadBase: existente.tonalidadBase
      },
      snapshotDespues: {
        titulo: actualizada.titulo,
        tonalidadBase: actualizada.tonalidadBase
      }
    });

    return this.obtenerDetalle(usuario, actualizada.id);
  }

  public async eliminarLogico(
    usuario: AuthenticatedUser,
    id: string
  ): Promise<{ ok: true }> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);
    const existente = await this.prisma.cancionRecord.findFirst({
      where: { id, iglesiaId, activa: true }
    });
    if (!existente) {
      throw new NotFoundException("La canción solicitada no existe.");
    }

    await this.prisma.cancionRecord.update({
      where: { id },
      data: { activa: false }
    });

    await this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "CANCIONERO",
      accion: "CANCION_ELIMINADA",
      entidad: "Cancion",
      entidadId: id,
      resumen: `Se quitó la canción "${existente.titulo}" del cancionero activo.`,
      snapshotAntes: { activa: true, titulo: existente.titulo },
      snapshotDespues: { activa: false }
    });

    return { ok: true };
  }

  public async importarLote(
    usuario: AuthenticatedUser,
    dto: ImportarCancionesLoteDto
  ): Promise<ImportarCancionesLoteResponseDto> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);

    // Cargar repertorio existente de la iglesia una sola vez (evita N+1)
    const existentes = await this.prisma.cancionRecord.findMany({
      where: { iglesiaId, activa: true }
    });

    const porOrigenId = new Map<string, (typeof existentes)[number]>();
    const porTituloNorm = new Map<string, (typeof existentes)[number]>();

    for (const row of existentes) {
      if (row.origenExternoId) {
        porOrigenId.set(row.origenExternoId, row);
      }
      if (row.tituloNormalizado && !porTituloNorm.has(row.tituloNormalizado)) {
        porTituloNorm.set(row.tituloNormalizado, row);
      }
    }

    let creadas = 0;
    let actualizadas = 0;
    let omitidas = 0;
    const errores: ImportarCancionesLoteResponseDto["errores"] = [];

    for (let indice = 0; indice < dto.canciones.length; indice += 1) {
      const item = dto.canciones[indice]!;
      const titulo = sanitizarTextoCancion(item.titulo).replace(/\s+/g, " ");
      const tituloNormalizado = normalizarTituloCancion(titulo).slice(0, 220);
      const origenExternoId = sanitizarTextoOpcional(item.origenExternoId);

      if (!titulo || !tituloNormalizado) {
        errores.push({
          indice,
          titulo: item.titulo || "(Sin título)",
          motivo: "El título no es válido."
        });
        continue;
      }

      const encontrada =
        (origenExternoId ? porOrigenId.get(origenExternoId) : undefined) ??
        porTituloNorm.get(tituloNormalizado);

      const letraLimpiaIn = sanitizarMultilineaOpcional(item.letraLimpia) ?? "";
      const letraConAcordesIn = sanitizarMultilineaOpcional(
        item.letraConAcordes
      );
      const etiquetasIn = deduplicarEtiquetas(item.etiquetas ?? []);

      if (!encontrada) {
        try {
          const nueva = await this.prisma.cancionRecord.create({
            data: {
              iglesiaId,
              origenExternoId,
              titulo,
              tituloNormalizado,
              artista: sanitizarTextoOpcional(item.artista),
              autor: sanitizarTextoOpcional(item.autor),
              tonalidadBase: sanitizarTextoOpcional(item.tonalidadBase),
              bpm: sanitizarBpm(item.bpm),
              compas: sanitizarTextoOpcional(item.compas),
              letraLimpia: letraLimpiaIn,
              letraConAcordes: letraConAcordesIn,
              formatoAcordes: normalizarFormatoAcordes(item.formatoAcordes),
              urlYoutube: sanitizarUrlCancion(item.urlYoutube),
              urlSpotify: sanitizarUrlCancion(item.urlSpotify),
              notas: sanitizarMultilineaOpcional(item.notas),
              etiquetas: etiquetasIn,
              creadoPorId: usuario.userId
            }
          });
          if (nueva.origenExternoId) {
            porOrigenId.set(nueva.origenExternoId, nueva);
          }
          porTituloNorm.set(nueva.tituloNormalizado, nueva);
          creadas += 1;
        } catch {
          errores.push({
            indice,
            titulo,
            motivo: "No se pudo guardar la canción en la base de datos."
          });
        }
        continue;
      }

      // Existe una coincidencia: respetar el modo sin pisar acordes ni tonalidad ya cargados
      if (dto.modoDuplicados === "OMITIR") {
        omitidas += 1;
        continue;
      }

      const patch: Prisma.CancionRecordUpdateInput = {};
      const tieneAcordesActual = Boolean(
        encontrada.letraConAcordes && encontrada.letraConAcordes.trim().length > 0
      );
      const tieneTonalidadActual = Boolean(
        encontrada.tonalidadBase && encontrada.tonalidadBase.trim().length > 0
      );

      // Rellenar solo vacíos (regla compartida por COMPLETAR_VACIOS y ACTUALIZAR_LETRA)
      if (!encontrada.origenExternoId && origenExternoId) {
        patch.origenExternoId = origenExternoId;
      }
      if (!encontrada.artista && item.artista) {
        patch.artista = sanitizarTextoOpcional(item.artista);
      }
      if (!encontrada.autor && item.autor) {
        patch.autor = sanitizarTextoOpcional(item.autor);
      }
      if (!tieneTonalidadActual && item.tonalidadBase) {
        patch.tonalidadBase = sanitizarTextoOpcional(item.tonalidadBase);
      }
      if (!encontrada.bpm && sanitizarBpm(item.bpm)) {
        patch.bpm = sanitizarBpm(item.bpm);
      }
      if (!encontrada.compas && item.compas) {
        patch.compas = sanitizarTextoOpcional(item.compas);
      }
      if (!tieneAcordesActual && letraConAcordesIn) {
        patch.letraConAcordes = letraConAcordesIn;
        patch.formatoAcordes = normalizarFormatoAcordes(item.formatoAcordes);
      }
      if (!encontrada.urlYoutube && item.urlYoutube) {
        patch.urlYoutube = sanitizarUrlCancion(item.urlYoutube);
      }
      if (!encontrada.urlSpotify && item.urlSpotify) {
        patch.urlSpotify = sanitizarUrlCancion(item.urlSpotify);
      }
      if (!encontrada.notas && item.notas) {
        patch.notas = sanitizarMultilineaOpcional(item.notas);
      }

      // Fusionar etiquetas nuevas sin quitar las existentes
      const etiquetasFusionadas = deduplicarEtiquetas([
        ...encontrada.etiquetas,
        ...etiquetasIn
      ]);
      if (etiquetasFusionadas.length !== encontrada.etiquetas.length) {
        patch.etiquetas = etiquetasFusionadas;
      }

      if (dto.modoDuplicados === "COMPLETAR_VACIOS") {
        if (!encontrada.letraLimpia.trim() && letraLimpiaIn) {
          patch.letraLimpia = letraLimpiaIn;
        }
      } else if (dto.modoDuplicados === "ACTUALIZAR_LETRA") {
        if (letraLimpiaIn && letraLimpiaIn !== encontrada.letraLimpia) {
          patch.letraLimpia = letraLimpiaIn;
        }
      }

      if (Object.keys(patch).length === 0) {
        omitidas += 1;
        continue;
      }

      const actualizada = await this.prisma.cancionRecord.update({
        where: { id: encontrada.id },
        data: patch
      });
      if (actualizada.origenExternoId) {
        porOrigenId.set(actualizada.origenExternoId, actualizada);
      }
      porTituloNorm.set(actualizada.tituloNormalizado, actualizada);
      actualizadas += 1;
    }

    await this.auditoriaService?.registrar({
      usuarioId: usuario.userId,
      modulo: "CANCIONERO",
      accion: "CANCIONES_IMPORTADAS",
      entidad: "Cancion",
      resumen: `Importación por lote (${dto.modoDuplicados}): ${creadas} nuevas, ${actualizadas} actualizadas, ${omitidas} omitidas.`,
      metadata: {
        modoDuplicados: dto.modoDuplicados,
        creadas,
        actualizadas,
        omitidas,
        erroresCount: errores.length
      }
    });

    return { creadas, actualizadas, omitidas, errores };
  }

  // =========================================================================
  // Setlists por Reunión
  // =========================================================================

  private mapearItemSetlist(row: {
    id: string;
    reunionAgendaId: string;
    cancionId: string;
    orden: number;
    tonalidadFecha: string | null;
    notasEquipo: string | null;
    cancion: {
      id: string;
      titulo: string;
      artista: string | null;
      tonalidadBase: string | null;
      bpm: number | null;
      compas: string | null;
      formatoAcordes: string;
      letraConAcordes: string | null;
      urlYoutube: string | null;
      urlSpotify: string | null;
      etiquetas: string[];
    };
  }): ReunionCancionItemDto {
    return {
      id: row.id,
      reunionAgendaId: row.reunionAgendaId,
      cancionId: row.cancionId,
      orden: row.orden,
      tonalidadFecha: row.tonalidadFecha,
      notasEquipo: row.notasEquipo,
      cancion: {
        id: row.cancion.id,
        titulo: row.cancion.titulo,
        artista: row.cancion.artista,
        tonalidadBase: row.cancion.tonalidadBase,
        bpm: row.cancion.bpm,
        compas: row.cancion.compas,
        formatoAcordes: normalizarFormatoAcordes(row.cancion.formatoAcordes),
        tieneAcordes: Boolean(
          row.cancion.letraConAcordes &&
            row.cancion.letraConAcordes.trim().length > 0
        ),
        urlYoutube: row.cancion.urlYoutube,
        urlSpotify: row.cancion.urlSpotify,
        etiquetas: row.cancion.etiquetas
      }
    };
  }

  public async agregarCancionAOcurrencia(
    usuario: AuthenticatedUser,
    dto: AgregarCancionReunionDto
  ): Promise<AgregarCancionReunionResponseDto> {
    await this.asegurarPuedeEditar(usuario);
    if (!dto.cronogramaId || !dto.fecha) {
      throw new BadRequestException(
        "Indicá cronogramaId y fecha para agregar una canción a una ocurrencia."
      );
    }
    const { id: reunionId } =
      await this.turnosReunionService.materializarOcurrencia(
        usuario,
        dto.cronogramaId,
        dto.fecha
      );
    return this.agregarCancionAReunion(usuario, reunionId, dto);
  }

  public async agregarCancionAReunion(
    usuario: AuthenticatedUser,
    reunionId: string,
    dto: AgregarCancionReunionDto
  ): Promise<AgregarCancionReunionResponseDto> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);

    const [reunion, cancion] = await Promise.all([
      this.prisma.reunionAgendaRecord.findFirst({
        where: { id: reunionId, iglesiaId },
        select: { id: true }
      }),
      this.prisma.cancionRecord.findFirst({
        where: { id: dto.cancionId, iglesiaId, activa: true },
        select: { id: true }
      })
    ]);

    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }
    if (!cancion) {
      throw new NotFoundException("La canción seleccionada no existe.");
    }

    let orden = dto.orden;
    if (orden === undefined) {
      const ultimo = await this.prisma.reunionCancionRecord.findFirst({
        where: { reunionAgendaId: reunionId },
        orderBy: { orden: "desc" },
        select: { orden: true }
      });
      orden = (ultimo?.orden ?? -1) + 1;
    }

    const creada = await this.prisma.reunionCancionRecord.create({
      data: {
        reunionAgendaId: reunionId,
        cancionId: cancion.id,
        orden,
        tonalidadFecha: sanitizarTextoOpcional(dto.tonalidadFecha),
        notasEquipo: sanitizarTextoOpcional(dto.notasEquipo),
        agregadoPorId: usuario.userId
      },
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
    });

    return {
      reunionAgendaId: reunionId,
      item: this.mapearItemSetlist(creada)
    };
  }

  public async actualizarCancionReunion(
    usuario: AuthenticatedUser,
    reunionId: string,
    itemId: string,
    dto: ActualizarCancionReunionDto
  ): Promise<ReunionCancionItemDto> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);

    const existente = await this.prisma.reunionCancionRecord.findFirst({
      where: {
        id: itemId,
        reunionAgendaId: reunionId,
        reunionAgenda: { iglesiaId }
      },
      select: { id: true }
    });
    if (!existente) {
      throw new NotFoundException("La canción del setlist no existe.");
    }

    const actualizada = await this.prisma.reunionCancionRecord.update({
      where: { id: itemId },
      data: {
        ...(dto.tonalidadFecha !== undefined
          ? { tonalidadFecha: sanitizarTextoOpcional(dto.tonalidadFecha) }
          : {}),
        ...(dto.notasEquipo !== undefined
          ? { notasEquipo: sanitizarTextoOpcional(dto.notasEquipo) }
          : {})
      },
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
    });

    return this.mapearItemSetlist(actualizada);
  }

  public async reordenarSetlist(
    usuario: AuthenticatedUser,
    reunionId: string,
    itemIds: string[]
  ): Promise<{ ok: true }> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);
    const reunion = await this.prisma.reunionAgendaRecord.findFirst({
      where: { id: reunionId, iglesiaId },
      select: { id: true }
    });
    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    const unicos = Array.from(new Set(itemIds));
    await this.prisma.$transaction(
      unicos.map((id, index) =>
        this.prisma.reunionCancionRecord.updateMany({
          where: { id, reunionAgendaId: reunionId },
          data: { orden: index }
        })
      )
    );

    return { ok: true };
  }

  public async quitarCancionReunion(
    usuario: AuthenticatedUser,
    reunionId: string,
    itemId: string
  ): Promise<{ ok: true }> {
    const iglesiaId = await this.asegurarPuedeEditar(usuario);
    const existente = await this.prisma.reunionCancionRecord.findFirst({
      where: {
        id: itemId,
        reunionAgendaId: reunionId,
        reunionAgenda: { iglesiaId }
      },
      select: { id: true }
    });
    if (!existente) {
      throw new NotFoundException("La canción del setlist no existe.");
    }

    await this.prisma.reunionCancionRecord.delete({ where: { id: itemId } });
    return { ok: true };
  }

  // =========================================================================
  // Exportación PDF y ZIP en streaming — Fase 18 (v2.13.0)
  // =========================================================================

  private async obtenerNombreIglesia(iglesiaId: string): Promise<string> {
    const ig = await this.prisma.iglesiaRecord?.findUnique?.({
      where: { id: iglesiaId },
      select: { nombre: true }
    });
    return ig?.nombre?.trim() || "Iglesia Río de Vida";
  }

  public async exportarCancioneroPdf(
    usuario: AuthenticatedUser,
    opts: {
      modo: ModoExportacionPdfDto;
      q?: string;
      etiqueta?: string;
      tonalidad?: string;
      conAcordes?: boolean;
      incluirIndice: boolean;
      incluirNotas: boolean;
      logoId?: string;
      tipografia?: string;
      tamanoFuente?: string;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ buffer: Buffer; filename: string }> {
    const iglesiaId = usuario.iglesiaId!;
    let idsFiltro: string[] | null = null;
    if (opts.q && opts.q.trim().length >= 2) {
      const encontrados = await this.buscarIdsDifusos(iglesiaId, opts.q.trim());
      idsFiltro = encontrados.map((r) => r.id);
    }

    const where: Prisma.CancionRecordWhereInput = {
      iglesiaId,
      activa: true,
      ...(idsFiltro ? { id: { in: idsFiltro } } : {}),
      ...(opts.etiqueta?.trim()
        ? { etiquetas: { has: opts.etiqueta.trim() } }
        : {}),
      ...(opts.tonalidad?.trim()
        ? { tonalidadBase: opts.tonalidad.trim() }
        : {}),
      ...(opts.conAcordes
        ? {
            letraConAcordes: { not: null },
            NOT: { letraConAcordes: "" }
          }
        : {})
    };

    const [nombreIglesia, rows] = await Promise.all([
      this.obtenerNombreIglesia(iglesiaId),
      this.prisma.cancionRecord.findMany({
        where,
        orderBy: { tituloNormalizado: "asc" },
        select: {
          id: true,
          titulo: true,
          artista: true,
          tonalidadBase: true,
          bpm: true,
          compas: true,
          letraLimpia: true,
          letraConAcordes: true,
          formatoAcordes: true,
          notas: true
        }
      })
    ]);

    if (rows.length === 0) {
      throw new BadRequestException(
        "No hay canciones que coincidan con los filtros seleccionados para exportar."
      );
    }

    const subtituloFiltro = [
      opts.modo === "ACORDES"
        ? "Edición para músicos (con acordes)"
        : "Edición de letras",
      opts.etiqueta?.trim() ? `Etiqueta: ${opts.etiqueta.trim()}` : null,
      opts.tonalidad?.trim() ? `Tono: ${opts.tonalidad.trim()}` : null
    ]
      .filter(Boolean)
      .join(" · ");

    return this.pdfBuilder.exportarCancioneroPdf({
      nombreIglesia,
      subtitulo: subtituloFiltro,
      canciones: rows.map((r) => ({
        ...r,
        formatoAcordes: normalizarFormatoAcordes(r.formatoAcordes)
      })),
      modo: opts.modo,
      incluirIndice: opts.incluirIndice,
      incluirNotas: opts.incluirNotas,
      logoId: opts.logoId,
      tipografia: opts.tipografia,
      tamanoFuente: opts.tamanoFuente,
      ajustarUnaPagina: opts.ajustarUnaPagina
    });
  }

  public async exportarCancionIndividualPdf(
    usuario: AuthenticatedUser,
    cancionId: string,
    opts: {
      modo: ModoExportacionPdfDto;
      tonalidadDestino?: string;
      incluirNotas: boolean;
      logoId?: string;
      tipografia?: string;
      tamanoFuente?: string;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ buffer: Buffer; filename: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const row = await this.prisma.cancionRecord.findFirst({
      where: { id: cancionId, iglesiaId, activa: true },
      select: {
        id: true,
        titulo: true,
        artista: true,
        tonalidadBase: true,
        bpm: true,
        compas: true,
        letraLimpia: true,
        letraConAcordes: true,
        formatoAcordes: true,
        notas: true
      }
    });

    if (!row) {
      throw new NotFoundException("La canción solicitada no existe.");
    }

    return this.pdfBuilder.generarPdfIndividualCancion({
      cancion: {
        ...row,
        formatoAcordes: normalizarFormatoAcordes(row.formatoAcordes)
      },
      modo: opts.modo,
      tonalidadDestino: opts.tonalidadDestino?.trim() || null,
      incluirNotas: opts.incluirNotas,
      logoId: opts.logoId,
      tipografia: opts.tipografia,
      tamanoFuente: opts.tamanoFuente,
      ajustarUnaPagina: opts.ajustarUnaPagina
    });
  }

  public async exportarSetlist(
    usuario: AuthenticatedUser,
    reunionId: string,
    opts: {
      formato: FormatoExportacionSetlistDto;
      modo: ModoExportacionPdfDto;
      incluirNotas: boolean;
      logoId?: string;
      tipografia?: string;
      tamanoFuente?: string;
      ajustarUnaPagina?: boolean;
    }
  ) {
    const iglesiaId = usuario.iglesiaId!;
    const [nombreIglesia, reunion] = await Promise.all([
      this.obtenerNombreIglesia(iglesiaId),
      this.prisma.reunionAgendaRecord.findFirst({
        where: { id: reunionId, iglesiaId },
        include: {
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
                  letraLimpia: true,
                  letraConAcordes: true,
                  formatoAcordes: true,
                  notas: true
                }
              }
            }
          }
        }
      })
    ]);

    if (!reunion) {
      throw new NotFoundException("La reunión solicitada no existe.");
    }

    return this.pdfBuilder.exportarSetlist({
      formato: opts.formato,
      nombreIglesia,
      tituloReunion: reunion.titulo,
      fechaReunion: reunion.fechaInicio,
      modo: opts.modo,
      incluirNotas: opts.incluirNotas,
      logoId: opts.logoId,
      tipografia: opts.tipografia,
      tamanoFuente: opts.tamanoFuente,
      ajustarUnaPagina: opts.ajustarUnaPagina,
      items: (reunion.canciones ?? []).map((rc) => ({
        id: rc.id,
        orden: rc.orden,
        tonalidadFecha: rc.tonalidadFecha,
        notasEquipo: rc.notasEquipo,
        cancion: {
          ...rc.cancion,
          formatoAcordes: normalizarFormatoAcordes(rc.cancion.formatoAcordes)
        }
      }))
    });
  }

  public async exportarCancionSetlistPdf(
    usuario: AuthenticatedUser,
    reunionId: string,
    itemId: string,
    opts: {
      modo: ModoExportacionPdfDto;
      incluirNotas: boolean;
      logoId?: string;
      tipografia?: string;
      tamanoFuente?: string;
      ajustarUnaPagina?: boolean;
    }
  ): Promise<{ buffer: Buffer; filename: string }> {
    const iglesiaId = usuario.iglesiaId!;
    const item = await this.prisma.reunionCancionRecord.findFirst({
      where: {
        id: itemId,
        reunionAgendaId: reunionId,
        reunionAgenda: { iglesiaId }
      },
      include: {
        cancion: {
          select: {
            id: true,
            titulo: true,
            artista: true,
            tonalidadBase: true,
            bpm: true,
            compas: true,
            letraLimpia: true,
            letraConAcordes: true,
            formatoAcordes: true,
            notas: true
          }
        }
      }
    });

    if (!item) {
      throw new NotFoundException("La canción del setlist no existe.");
    }

    return this.pdfBuilder.generarPdfIndividualCancion({
      cancion: {
        ...item.cancion,
        formatoAcordes: normalizarFormatoAcordes(item.cancion.formatoAcordes)
      },
      modo: opts.modo,
      tonalidadDestino: item.tonalidadFecha,
      notasEquipo: item.notasEquipo,
      incluirNotas: opts.incluirNotas,
      logoId: opts.logoId,
      tipografia: opts.tipografia,
      tamanoFuente: opts.tamanoFuente,
      ajustarUnaPagina: opts.ajustarUnaPagina
    });
  }
}
