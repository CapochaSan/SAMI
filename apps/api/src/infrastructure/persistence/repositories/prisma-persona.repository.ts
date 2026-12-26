import { Inject, Injectable } from "@nestjs/common";
import { EstadoPersonaDb, Prisma } from "@prisma/client";
import {
  Email,
  EstadoPersona,
  IPersonaRepository,
  OpcionesBusquedaDifusaPersona,
  Persona,
  ResultadoBusquedaDifusaPersona,
  Telefono
} from "@sami/domain";
import { PrismaService } from "../../prisma/prisma.service";
import { PersonaMapper } from "../mappers/persona.mapper";
import { PrismaExecutor } from "./prisma-client.type";

@Injectable()
export class PrismaPersonaRepository implements IPersonaRepository {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaExecutor
  ) {}

  public async guardar(persona: Persona): Promise<void> {
    const data = PersonaMapper.aPersistencia(persona);
    const fechaVisitaSafe = data.fechaVisita ?? new Date();
    await this.prisma.personaRecord.upsert({
      where: { id: data.id },
      create: {
        ...data,
        fechaVisita: fechaVisitaSafe
      },
      update: {
        nombre: data.nombre,
        apellido: data.apellido,
        telefonoNormalizado: data.telefonoNormalizado,
        email: data.email,
        fechaNacimiento: data.fechaNacimiento,
        sexo: data.sexo,
        estadoCivil: data.estadoCivil,
        barrioZona: data.barrioZona,
        domicilio: data.domicilio,
        tutorNombre: data.tutorNombre,
        telefonoEmergencia: data.telefonoEmergencia,
        discipuladorId: data.discipuladorId,
        estado: data.estado,
        estadoPrevio: data.estadoPrevio,
        fechaBautismo: data.fechaBautismo,
        bautismoAprobadoPorId: data.bautismoAprobadoPorId,
        tipoIncorporacion: data.tipoIncorporacion,
        iglesiaOrigen: data.iglesiaOrigen,
        enDisciplina: data.enDisciplina,
        fechaInicioDisciplina: data.fechaInicioDisciplina,
        motivoDisciplina: data.motivoDisciplina,
        notaLevantamientoDisciplina: data.notaLevantamientoDisciplina,
        fechaLevantamientoDisciplina: data.fechaLevantamientoDisciplina,
        eliminado: data.eliminado,
        motivoEliminacion: data.motivoEliminacion,
        eliminadoPorId: data.eliminadoPorId,
        fechaEliminacion: data.fechaEliminacion
      }
    });

    // Sincronizar fecha_visita (incluyendo NULL explícito para miembros antiguos)
    await this.prisma.$executeRaw(Prisma.sql`
      UPDATE public.personas
      SET fecha_visita = ${data.fechaVisita}
      WHERE id = ${data.id}
    `);
  }

  public async buscarPorId(id: string): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findFirst({
      where: { id, eliminado: false }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async buscarPorTelefono(telefono: Telefono): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findFirst({
      where: { telefonoNormalizado: telefono.valor, eliminado: false }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async buscarPorEmail(email: Email): Promise<Persona | null> {
    const registro = await this.prisma.personaRecord.findFirst({
      where: { email: email.valor, eliminado: false }
    });
    return registro ? PersonaMapper.aDominio(registro) : null;
  }

  public async listarPorEstado(estado: EstadoPersona): Promise<Persona[]> {
    const registros = await this.prisma.personaRecord.findMany({
      where: { estado: estado as EstadoPersonaDb, eliminado: false },
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => PersonaMapper.aDominio(r));
  }

  public async listarTodas(): Promise<Persona[]> {
    const registros = await this.prisma.personaRecord.findMany({
      where: { eliminado: false },
      orderBy: { creadoEn: "desc" }
    });
    return registros.map((r) => PersonaMapper.aDominio(r));
  }

  public async buscarDifuso(
    opciones: OpcionesBusquedaDifusaPersona
  ): Promise<ResultadoBusquedaDifusaPersona[]> {
    const termino = opciones.termino.trim();
    if (termino.length < 2) {
      return [];
    }

    const digitos = termino.replace(/\D/g, "");
    const buscarPorTelefono = digitos.length >= 3;
    const patronDigitos = `%${digitos}%`;

    const filtroActivos = opciones.soloActivos
      ? Prisma.sql`AND p.estado NOT IN ('INACTIVO'::"EstadoPersonaDb", 'TRASLADADO'::"EstadoPersonaDb", 'FALLECIDO'::"EstadoPersonaDb")`
      : opciones.estado === EstadoPersona.FALLECIDO
        ? Prisma.empty
        : Prisma.sql`AND p.estado <> 'FALLECIDO'::"EstadoPersonaDb"`;

    const filtroEstado = opciones.estado
      ? Prisma.sql`AND p.estado = ${opciones.estado}::"EstadoPersonaDb"`
      : Prisma.empty;

    const condicionTelefono = buscarPorTelefono
      ? Prisma.sql`OR regexp_replace(COALESCE(p.telefono_normalizado, ''), '[^0-9]', '', 'g') LIKE ${patronDigitos}`
      : Prisma.empty;

    const puntajeTelefono = buscarPorTelefono
      ? Prisma.sql`CASE WHEN regexp_replace(COALESCE(p.telefono_normalizado, ''), '[^0-9]', '', 'g') LIKE ${patronDigitos} THEN 0.92 ELSE 0.0 END`
      : Prisma.sql`0.0`;

    const coincidencias = await this.prisma.$queryRaw<
      Array<{ id: string; relevancia: number }>
    >(Prisma.sql`
      WITH q AS (
        SELECT public.immutable_unaccent(lower(${termino})) AS norm
      )
      SELECT
        p.id,
        GREATEST(
          CASE
            WHEN public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)) = q.norm THEN 1.0
            WHEN public.immutable_unaccent(lower(p.nombre)) LIKE q.norm || '%'
              OR public.immutable_unaccent(lower(p.apellido)) LIKE q.norm || '%'
              OR public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)) LIKE q.norm || '%' THEN 0.95
            WHEN public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)) LIKE '%' || q.norm || '%' THEN 0.85
            ELSE 0.0
          END,
          similarity(public.immutable_unaccent(lower(p.nombre)), q.norm),
          similarity(public.immutable_unaccent(lower(p.apellido)), q.norm),
          similarity(public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)), q.norm),
          ${puntajeTelefono}
        )::double precision AS relevancia
      FROM public.personas p, q
      WHERE p.eliminado = false AND (
        public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)) LIKE '%' || q.norm || '%'
        OR similarity(public.immutable_unaccent(lower(p.nombre)), q.norm) > 0.25
        OR similarity(public.immutable_unaccent(lower(p.apellido)), q.norm) > 0.25
        OR similarity(public.immutable_unaccent(lower(p.nombre || ' ' || p.apellido)), q.norm) > 0.25
        ${condicionTelefono}
      )
      ${filtroActivos}
      ${filtroEstado}
      ORDER BY relevancia DESC, p.apellido ASC, p.nombre ASC
      LIMIT ${opciones.limite}
    `);

    if (coincidencias.length === 0) {
      return [];
    }

    const ids = coincidencias.map((c) => c.id);
    const registros = await this.prisma.personaRecord.findMany({
      where: { id: { in: ids } }
    });
    const mapaRegistros = new Map(registros.map((r) => [r.id, r]));

    const resultado: ResultadoBusquedaDifusaPersona[] = [];
    for (const item of coincidencias) {
      const registro = mapaRegistros.get(item.id);
      if (registro) {
        resultado.push({
          persona: PersonaMapper.aDominio(registro),
          relevancia: Number(item.relevancia)
        });
      }
    }

    return resultado;
  }
}
