import { Inject, Injectable } from "@nestjs/common";
import { Prisma, RolEnMinisterioDb } from "@prisma/client";
import {
  IMinisterioRepository,
  Ministerio,
  OpcionesBusquedaDifusaMinisterio,
  ResultadoBusquedaDifusaMinisterio
} from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { MinisterioMapper } from "../mappers/ministerio.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaMinisterioRepository implements IMinisterioRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(ministerio: Ministerio): Promise<void> {
    const data = MinisterioMapper.aPersistencia(ministerio);
    const configuracionPestanasDb =
      ministerio.configuracionPestanas === null
        ? Prisma.JsonNull
        : (ministerio.configuracionPestanas as unknown as Prisma.InputJsonValue);

    await this.prisma.ministerioRecord.upsert({
      where: { id: data.id },
      create: {
        ...data,
        configuracionPestanas: configuracionPestanasDb
      },
      update: {
        nombre: data.nombre,
        descripcion: data.descripcion,
        activo: data.activo,
        esSensible: data.esSensible,
        soloSiervos: data.soloSiervos,
        admiteSubgrupos: data.admiteSubgrupos,
        configuracionPestanas: configuracionPestanasDb,
        colorAcento: data.colorAcento,
        logoUrl: data.logoUrl,
        titularId: data.titularId,
        titularEsExcepcionAdmin: data.titularEsExcepcionAdmin,
        excepcionAprobadaPorAdminId: data.excepcionAprobadaPorAdminId,
        excepcionMotivo: data.excepcionMotivo
      }
    });

    // Sincronizar asignaciones activas, bajas lógicas y suspensiones por disciplina sin eliminar historial
    const existentes = await this.prisma.asignacionMinisterioRecord.findMany({
      where: {
        ministerioId: ministerio.id,
        OR: [{ activa: true }, { suspendidaPorDisciplina: true }]
      }
    });
    const activaPorPersona = new Map(
      existentes.filter((e) => e.activa).map((e) => [e.personaId, e])
    );
    const suspendidaPorPersona = new Map(
      existentes
        .filter((e) => !e.activa && e.suspendidaPorDisciplina)
        .map((e) => [e.personaId, e])
    );
    const personasActivasEnDominio = new Set(
      ministerio.integrantes.filter((i) => i.activa).map((i) => i.personaId)
    );
    const personasSuspendidasEnDominio = new Set(
      ministerio.integrantes
        .filter((i) => !i.activa && i.suspendidaPorDisciplina)
        .map((i) => i.personaId)
    );

    for (const integrante of ministerio.integrantes) {
      if (!integrante.activa) continue;
      const existente =
        activaPorPersona.get(integrante.personaId) ??
        suspendidaPorPersona.get(integrante.personaId);
      if (!existente) {
        await this.prisma.asignacionMinisterioRecord.create({
          data: {
            personaId: integrante.personaId,
            ministerioId: ministerio.id,
            rolEnMinisterio: integrante.rolEnMinisterio as RolEnMinisterioDb,
            activa: integrante.activa,
            fechaAsignacion: integrante.fechaAsignacion,
            asignadoPorId: integrante.asignadoPorId,
            esExcepcionAutorizada: integrante.esExcepcionAutorizada,
            autorizadoPorAdminId: integrante.autorizadoPorAdminId,
            justificacionExcepcion: integrante.justificacionExcepcion
          }
        });
      } else if (
        !existente.activa ||
        existente.rolEnMinisterio !==
          (integrante.rolEnMinisterio as RolEnMinisterioDb)
      ) {
        await this.prisma.asignacionMinisterioRecord.update({
          where: { id: existente.id },
          data: {
            rolEnMinisterio: integrante.rolEnMinisterio as RolEnMinisterioDb,
            activa: true,
            suspendidaPorDisciplina: false
          }
        });
      }
    }

    // Suspensión reversible por disciplina (sin baja definitiva)
    for (const personaId of personasSuspendidasEnDominio) {
      const registroActivo = activaPorPersona.get(personaId);
      if (registroActivo && !personasActivasEnDominio.has(personaId)) {
        await this.prisma.asignacionMinisterioRecord.update({
          where: { id: registroActivo.id },
          data: { activa: false, suspendidaPorDisciplina: true }
        });
      }
    }

    // Baja lógica de asignaciones desactivadas en dominio
    for (const registroDb of existentes) {
      if (
        registroDb.activa &&
        !personasActivasEnDominio.has(registroDb.personaId) &&
        !personasSuspendidasEnDominio.has(registroDb.personaId)
      ) {
        await this.prisma.asignacionMinisterioRecord.update({
          where: { id: registroDb.id },
          data: {
            activa: false,
            fechaBaja: new Date()
          }
        });
      }
    }
  }

  public async buscarPorId(id: string): Promise<Ministerio | null> {
    const registro = await this.prisma.ministerioRecord.findUnique({
      where: { id },
      include: { asignaciones: true }
    });
    return registro ? MinisterioMapper.aDominio(registro) : null;
  }

  public async buscarPorNombre(nombre: string): Promise<Ministerio | null> {
    const registro = await this.prisma.ministerioRecord.findUnique({
      where: { nombre: nombre.trim() },
      include: { asignaciones: true }
    });
    return registro ? MinisterioMapper.aDominio(registro) : null;
  }

  public async listarActivos(): Promise<Ministerio[]> {
    const registros = await this.prisma.ministerioRecord.findMany({
      where: { activo: true },
      include: { asignaciones: true },
      orderBy: { nombre: "asc" }
    });
    return registros.map((r) => MinisterioMapper.aDominio(r));
  }

  public async listarPorTitular(titularId: string): Promise<Ministerio[]> {
    const registros = await this.prisma.ministerioRecord.findMany({
      where: {
        activo: true,
        OR: [
          { titularId },
          {
            asignaciones: {
              some: {
                personaId: titularId,
                activa: true,
                rolEnMinisterio: RolEnMinisterioDb.TITULAR_LIDER
              }
            }
          }
        ]
      },
      include: { asignaciones: true },
      orderBy: { nombre: "asc" }
    });
    return registros.map((r) => MinisterioMapper.aDominio(r));
  }

  public async buscarDifuso(
    opciones: OpcionesBusquedaDifusaMinisterio
  ): Promise<ResultadoBusquedaDifusaMinisterio[]> {
    const termino = opciones.termino.trim();
    if (termino.length < 2) {
      return [];
    }

    const incluirSensibles = opciones.incluirSensibles ?? true;
    const filtroSensibles = incluirSensibles
      ? Prisma.empty
      : Prisma.sql`AND m.es_sensible = false`;

    const coincidencias = await this.prisma.$queryRaw<
      Array<{ id: string; relevancia: number }>
    >(Prisma.sql`
      WITH q AS (
        SELECT public.immutable_unaccent(lower(${termino})) AS norm
      )
      SELECT
        m.id,
        GREATEST(
          CASE
            WHEN public.immutable_unaccent(lower(m.nombre)) = q.norm THEN 1.0
            WHEN public.immutable_unaccent(lower(m.nombre)) LIKE q.norm || '%' THEN 0.95
            WHEN public.immutable_unaccent(lower(m.nombre)) LIKE '%' || q.norm || '%' THEN 0.85
            ELSE 0.0
          END,
          similarity(public.immutable_unaccent(lower(m.nombre)), q.norm)
        )::double precision AS relevancia
      FROM public.ministerios m, q
      WHERE m.activo = true
        ${filtroSensibles}
        AND (
          public.immutable_unaccent(lower(m.nombre)) LIKE '%' || q.norm || '%'
          OR similarity(public.immutable_unaccent(lower(m.nombre)), q.norm) > 0.25
        )
      ORDER BY relevancia DESC, m.nombre ASC
      LIMIT ${opciones.limite}
    `);

    if (coincidencias.length === 0) {
      return [];
    }

    const ids = coincidencias.map((c) => c.id);
    const registros = await this.prisma.ministerioRecord.findMany({
      where: { id: { in: ids } },
      include: { asignaciones: true }
    });
    const mapaRegistros = new Map(registros.map((r) => [r.id, r]));

    const resultado: ResultadoBusquedaDifusaMinisterio[] = [];
    for (const item of coincidencias) {
      const registro = mapaRegistros.get(item.id);
      if (registro) {
        resultado.push({
          ministerio: MinisterioMapper.aDominio(registro),
          relevancia: Number(item.relevancia)
        });
      }
    }

    return resultado;
  }
}
