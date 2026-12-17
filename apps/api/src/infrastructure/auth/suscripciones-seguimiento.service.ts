import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { PrismaService } from "../prisma/prisma.service";

export interface AcompananteSeguimientoDto {
  usuarioId: string;
  nombre: string;
}

@Injectable()
export class SuscripcionesSeguimientoService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  private soportaRaw(): boolean {
    return (
      typeof this.prisma?.$queryRaw === "function" &&
      typeof this.prisma?.$executeRaw === "function"
    );
  }

  public async listarIdsPersonasSuscriptas(
    usuarioId: string
  ): Promise<Set<string>> {
    if (!this.soportaRaw()) return new Set();

    const rows = await this.prisma.$queryRaw<Array<{ persona_id: string }>>(
      Prisma.sql`
        SELECT persona_id
        FROM public.suscripciones_seguimiento
        WHERE usuario_id = ${usuarioId}
      `
    );
    return new Set(rows.map((r) => r.persona_id));
  }

  public async listarSuscriptoresPorPersonas(
    personaIds: string[]
  ): Promise<Map<string, AcompananteSeguimientoDto[]>> {
    const mapa = new Map<string, AcompananteSeguimientoDto[]>();
    if (!this.soportaRaw() || personaIds.length === 0) return mapa;

    const rows = await this.prisma.$queryRaw<
      Array<{
        persona_id: string;
        usuario_id: string;
        email: string;
        nombre_persona: string | null;
      }>
    >(Prisma.sql`
      SELECT
        s.persona_id,
        s.usuario_id,
        u.email,
        CASE
          WHEN p.id IS NOT NULL THEN TRIM(p.nombre || ' ' || p.apellido)
          ELSE NULL
        END AS nombre_persona
      FROM public.suscripciones_seguimiento s
      JOIN public.usuarios u ON u.id = s.usuario_id
      LEFT JOIN public.personas p ON p.id = u.persona_id
      WHERE s.persona_id IN (${Prisma.join(personaIds)})
      ORDER BY s.creado_en ASC
    `);

    for (const r of rows) {
      const lista = mapa.get(r.persona_id) ?? [];
      const etiqueta =
        r.nombre_persona && r.nombre_persona.trim().length > 0
          ? r.nombre_persona.trim()
          : r.email.split("@")[0] ?? r.email;
      lista.push({
        usuarioId: r.usuario_id,
        nombre: etiqueta
      });
      mapa.set(r.persona_id, lista);
    }

    return mapa;
  }

  public async suscribirse(
    iglesiaId: string,
    usuarioId: string,
    personaId: string
  ): Promise<void> {
    if (!this.soportaRaw()) return;

    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO public.suscripciones_seguimiento (
        id, iglesia_id, usuario_id, persona_id, creado_en
      )
      VALUES (${randomUUID()}, ${iglesiaId}, ${usuarioId}, ${personaId}, NOW())
      ON CONFLICT (usuario_id, persona_id) DO NOTHING
    `);
  }

  public async desuscribirse(
    usuarioId: string,
    personaId: string
  ): Promise<void> {
    if (!this.soportaRaw()) return;

    await this.prisma.$executeRaw(Prisma.sql`
      DELETE FROM public.suscripciones_seguimiento
      WHERE usuario_id = ${usuarioId}
        AND persona_id = ${personaId}
    `);
  }

  public async actualizarLote(
    iglesiaId: string,
    usuarioId: string,
    personaIds: string[],
    accion: "SUSCRIBIR" | "DESUSCRIBIR"
  ): Promise<number> {
    const limpios = [...new Set(personaIds.map((id) => id.trim()).filter(Boolean))];
    if (!this.soportaRaw() || limpios.length === 0) return 0;

    if (accion === "DESUSCRIBIR") {
      await this.prisma.$executeRaw(Prisma.sql`
        DELETE FROM public.suscripciones_seguimiento
        WHERE usuario_id = ${usuarioId}
          AND persona_id IN (${Prisma.join(limpios)})
      `);
      return limpios.length;
    }

    for (const personaId of limpios) {
      await this.suscribirse(iglesiaId, usuarioId, personaId);
    }
    return limpios.length;
  }
}
