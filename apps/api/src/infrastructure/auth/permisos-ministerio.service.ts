import { Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import {
  NivelAccesoMinisterioDto,
  PermisoMinisterioUsuarioDto,
  RolSistema
} from "@sami/contracts";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "./jwt.strategy";

export interface AlcanceMinisteriosResuelto {
  esAdminGlobal: boolean;
  verTodosMinisterios: boolean;
  nivelesPorMinisterio: Map<string, NivelAccesoMinisterioDto>;
  idsPermitidos: string[];
  puedeVer(ministerioId: string): boolean;
  puedeGestionar(ministerioId: string): boolean;
}

@Injectable()
export class PermisosMinisterioService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  private tieneSqlDisponible(): boolean {
    return (
      typeof this.prisma?.$queryRaw === "function" &&
      typeof this.prisma?.$executeRaw === "function"
    );
  }

  public async obtenerPermisosUsuario(usuarioId: string): Promise<{
    verTodosMinisterios: boolean;
    permisosMinisterios: PermisoMinisterioUsuarioDto[];
  }> {
    if (!this.tieneSqlDisponible()) {
      return { verTodosMinisterios: false, permisosMinisterios: [] };
    }

    const userRows = await this.prisma.$queryRaw<
      Array<{ ver_todos_ministerios: boolean }>
    >`
      SELECT ver_todos_ministerios FROM usuarios WHERE id = ${usuarioId} LIMIT 1
    `;
    const verTodosMinisterios = Boolean(userRows[0]?.ver_todos_ministerios);

    const rows = await this.prisma.$queryRaw<
      Array<{
        ministerio_id: string;
        ministerio_nombre: string;
        nivel_acceso: NivelAccesoMinisterioDto;
      }>
    >`
      SELECT
        uma.ministerio_id,
        m.nombre AS ministerio_nombre,
        uma.nivel_acceso
      FROM usuario_ministerios_acceso uma
      INNER JOIN ministerios m ON m.id = uma.ministerio_id
      WHERE uma.usuario_id = ${usuarioId}
        AND m.activo = true
      ORDER BY m.nombre ASC
    `;

    return {
      verTodosMinisterios,
      permisosMinisterios: rows.map((r) => ({
        ministerioId: r.ministerio_id,
        ministerioNombre: r.ministerio_nombre,
        nivelAcceso: r.nivel_acceso
      }))
    };
  }

  public async listarMapaPermisosPorIglesia(iglesiaId: string): Promise<
    Map<
      string,
      {
        verTodosMinisterios: boolean;
        permisosMinisterios: PermisoMinisterioUsuarioDto[];
      }
    >
  > {
    const mapa = new Map<
      string,
      {
        verTodosMinisterios: boolean;
        permisosMinisterios: PermisoMinisterioUsuarioDto[];
      }
    >();

    if (!this.tieneSqlDisponible()) {
      return mapa;
    }

    const users = await this.prisma.$queryRaw<
      Array<{ id: string; ver_todos_ministerios: boolean }>
    >`
      SELECT id, ver_todos_ministerios FROM usuarios WHERE iglesia_id = ${iglesiaId}
    `;
    for (const u of users) {
      mapa.set(u.id, {
        verTodosMinisterios: Boolean(u.ver_todos_ministerios),
        permisosMinisterios: []
      });
    }

    const rows = await this.prisma.$queryRaw<
      Array<{
        usuario_id: string;
        ministerio_id: string;
        ministerio_nombre: string;
        nivel_acceso: NivelAccesoMinisterioDto;
      }>
    >`
      SELECT
        uma.usuario_id,
        uma.ministerio_id,
        m.nombre AS ministerio_nombre,
        uma.nivel_acceso
      FROM usuario_ministerios_acceso uma
      INNER JOIN usuarios u ON u.id = uma.usuario_id
      INNER JOIN ministerios m ON m.id = uma.ministerio_id
      WHERE u.iglesia_id = ${iglesiaId}
        AND m.activo = true
      ORDER BY m.nombre ASC
    `;

    for (const r of rows) {
      const entry = mapa.get(r.usuario_id) ?? {
        verTodosMinisterios: false,
        permisosMinisterios: []
      };
      entry.permisosMinisterios.push({
        ministerioId: r.ministerio_id,
        ministerioNombre: r.ministerio_nombre,
        nivelAcceso: r.nivel_acceso
      });
      mapa.set(r.usuario_id, entry);
    }

    return mapa;
  }

  public async actualizarPermisosUsuario(params: {
    usuarioId: string;
    verTodosMinisterios?: boolean;
    permisosMinisterios: Array<{
      ministerioId: string;
      nivelAcceso: NivelAccesoMinisterioDto;
    }>;
  }): Promise<void> {
    if (!this.tieneSqlDisponible()) return;

    if (params.verTodosMinisterios !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE usuarios
        SET ver_todos_ministerios = ${params.verTodosMinisterios}, actualizado_en = NOW()
        WHERE id = ${params.usuarioId}
      `;
    }

    await this.prisma.$executeRaw`
      DELETE FROM usuario_ministerios_acceso WHERE usuario_id = ${params.usuarioId}
    `;

    for (const item of params.permisosMinisterios) {
      const id = randomUUID();
      await this.prisma.$executeRaw`
        INSERT INTO usuario_ministerios_acceso (
          id, usuario_id, ministerio_id, nivel_acceso, creado_en
        ) VALUES (
          ${id},
          ${params.usuarioId},
          ${item.ministerioId},
          ${item.nivelAcceso}::"NivelAccesoMinisterioDb",
          NOW()
        )
        ON CONFLICT (usuario_id, ministerio_id)
        DO UPDATE SET nivel_acceso = EXCLUDED.nivel_acceso
      `;
    }
  }

  public async resolverAlcanceUsuario(
    usuario: AuthenticatedUser
  ): Promise<AlcanceMinisteriosResuelto> {
    const esAdminGlobal = usuario.rol === RolSistema.ADMIN_PASTOR;
    if (esAdminGlobal) {
      return {
        esAdminGlobal: true,
        verTodosMinisterios: true,
        nivelesPorMinisterio: new Map(),
        idsPermitidos: [],
        puedeVer: () => true,
        puedeGestionar: () => true
      };
    }

    const nivelesPorMinisterio = new Map<string, NivelAccesoMinisterioDto>();
    let verTodosMinisterios = false;

    if (this.tieneSqlDisponible()) {
      const explicitos = await this.obtenerPermisosUsuario(usuario.userId);
      verTodosMinisterios = explicitos.verTodosMinisterios;
      for (const p of explicitos.permisosMinisterios) {
        nivelesPorMinisterio.set(p.ministerioId, p.nivelAcceso);
      }

      // También reconocer ministerios donde el usuario (vía personaId) es titular o servidor activo
      if (usuario.personaId) {
        const propios = await this.prisma.$queryRaw<
          Array<{ ministerio_id: string }>
        >`
          SELECT DISTINCT am.ministerio_id
          FROM asignaciones_ministerio am
          INNER JOIN ministerios m ON m.id = am.ministerio_id
          WHERE am.persona_id = ${usuario.personaId}
            AND am.activa = true
            AND m.activo = true
            AND am.rol_en_ministerio IN ('TITULAR_LIDER', 'SERVIDOR_COLABORADOR')
          UNION
          SELECT id AS ministerio_id
          FROM ministerios
          WHERE titular_id = ${usuario.personaId}
            AND activo = true
        `;
        for (const row of propios) {
          if (!nivelesPorMinisterio.has(row.ministerio_id)) {
            nivelesPorMinisterio.set(row.ministerio_id, "GESTION");
          }
        }
      }
    }

    const idsPermitidos = Array.from(nivelesPorMinisterio.keys());

    return {
      esAdminGlobal: false,
      verTodosMinisterios,
      nivelesPorMinisterio,
      idsPermitidos,
      puedeVer: (ministerioId: string) =>
        verTodosMinisterios || nivelesPorMinisterio.has(ministerioId),
      puedeGestionar: (ministerioId: string) =>
        nivelesPorMinisterio.get(ministerioId) === "GESTION"
    };
  }

  public async obtenerMapaRequiereSeguimiento(): Promise<Map<string, boolean>> {
    const mapa = new Map<string, boolean>();
    if (!this.tieneSqlDisponible()) return mapa;

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; requiere_seguimiento: boolean }>
    >`
      SELECT id, requiere_seguimiento FROM ministerios WHERE activo = true
    `;
    for (const r of rows) {
      mapa.set(r.id, Boolean(r.requiere_seguimiento));
    }
    return mapa;
  }

  public async actualizarRequiereSeguimiento(
    ministerioId: string,
    requiereSeguimiento: boolean
  ): Promise<void> {
    if (!this.tieneSqlDisponible()) return;
    await this.prisma.$executeRaw`
      UPDATE ministerios
      SET requiere_seguimiento = ${requiereSeguimiento}, actualizado_en = NOW()
      WHERE id = ${ministerioId}
    `;
  }
}
