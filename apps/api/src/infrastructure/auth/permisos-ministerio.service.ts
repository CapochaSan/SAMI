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
  puedeModificarPersonas: boolean;
  verTodasCelulas: boolean;
  celulasEncargadoIds: string[];
  puedeAccederCelulas: boolean;
  nivelesPorMinisterio: Map<string, NivelAccesoMinisterioDto>;
  idsPermitidos: string[];
  puedeVer(ministerioId: string): boolean;
  puedeGestionar(ministerioId: string): boolean;
  puedeVerCelula(celulaId: string, ministerioId?: string | null): boolean;
  puedeGestionarCelula(celulaId: string, ministerioId?: string | null): boolean;
  puedeVerEncuentrosCelula(celulaId: string, ministerioId?: string | null): boolean;
  puedeGestionarIntegrantesCelula(celulaId: string, ministerioId?: string | null): boolean;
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
    puedeModificarPersonas: boolean;
    verTodasCelulas: boolean;
    permisosMinisterios: PermisoMinisterioUsuarioDto[];
  }> {
    if (!this.tieneSqlDisponible()) {
      return {
        verTodosMinisterios: false,
        puedeModificarPersonas: false,
        verTodasCelulas: false,
        permisosMinisterios: []
      };
    }

    let verTodosMinisterios = false;
    let puedeModificarPersonas = false;
    let verTodasCelulas = false;

    try {
      const userRows = await this.prisma.$queryRaw<
        Array<{
          ver_todos_ministerios: boolean;
          puede_modificar_personas: boolean;
          ver_todas_celulas: boolean;
        }>
      >`
        SELECT
          ver_todos_ministerios,
          puede_modificar_personas,
          ver_todas_celulas
        FROM usuarios
        WHERE id = ${usuarioId}
        LIMIT 1
      `;
      verTodosMinisterios = Boolean(userRows[0]?.ver_todos_ministerios);
      puedeModificarPersonas = Boolean(userRows[0]?.puede_modificar_personas);
      verTodasCelulas = Boolean(userRows[0]?.ver_todas_celulas);
    } catch {
      const fallback = await this.prisma.$queryRaw<
        Array<{ ver_todos_ministerios: boolean }>
      >`
        SELECT ver_todos_ministerios FROM usuarios WHERE id = ${usuarioId} LIMIT 1
      `;
      verTodosMinisterios = Boolean(fallback[0]?.ver_todos_ministerios);
    }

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
      puedeModificarPersonas,
      verTodasCelulas,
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
        puedeModificarPersonas: boolean;
        verTodasCelulas: boolean;
        permisosMinisterios: PermisoMinisterioUsuarioDto[];
      }
    >
  > {
    const mapa = new Map<
      string,
      {
        verTodosMinisterios: boolean;
        puedeModificarPersonas: boolean;
        verTodasCelulas: boolean;
        permisosMinisterios: PermisoMinisterioUsuarioDto[];
      }
    >();

    if (!this.tieneSqlDisponible()) {
      return mapa;
    }

    try {
      const users = await this.prisma.$queryRaw<
        Array<{
          id: string;
          ver_todos_ministerios: boolean;
          puede_modificar_personas: boolean;
          ver_todas_celulas: boolean;
        }>
      >`
        SELECT
          id,
          ver_todos_ministerios,
          puede_modificar_personas,
          ver_todas_celulas
        FROM usuarios
        WHERE iglesia_id = ${iglesiaId}
      `;
      for (const u of users) {
        mapa.set(u.id, {
          verTodosMinisterios: Boolean(u.ver_todos_ministerios),
          puedeModificarPersonas: Boolean(u.puede_modificar_personas),
          verTodasCelulas: Boolean(u.ver_todas_celulas),
          permisosMinisterios: []
        });
      }
    } catch {
      const users = await this.prisma.$queryRaw<
        Array<{ id: string; ver_todos_ministerios: boolean }>
      >`
        SELECT id, ver_todos_ministerios FROM usuarios WHERE iglesia_id = ${iglesiaId}
      `;
      for (const u of users) {
        mapa.set(u.id, {
          verTodosMinisterios: Boolean(u.ver_todos_ministerios),
          puedeModificarPersonas: false,
          verTodasCelulas: false,
          permisosMinisterios: []
        });
      }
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
        puedeModificarPersonas: false,
        verTodasCelulas: false,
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
    puedeModificarPersonas?: boolean;
    verTodasCelulas?: boolean;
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

    if (params.puedeModificarPersonas !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE usuarios
        SET puede_modificar_personas = ${params.puedeModificarPersonas}, actualizado_en = NOW()
        WHERE id = ${params.usuarioId}
      `;
    }

    if (params.verTodasCelulas !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE usuarios
        SET ver_todas_celulas = ${params.verTodasCelulas}, actualizado_en = NOW()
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
    const esAdminGlobal =
      usuario.rol === RolSistema.ADMIN_PASTOR ||
      usuario.rol === RolSistema.ADMIN_SISTEMA ||
      usuario.rol === RolSistema.PASTOR_ANCIANO;
    if (esAdminGlobal) {
      return {
        esAdminGlobal: true,
        verTodosMinisterios: true,
        puedeModificarPersonas: true,
        verTodasCelulas: true,
        celulasEncargadoIds: [],
        puedeAccederCelulas: true,
        nivelesPorMinisterio: new Map(),
        idsPermitidos: [],
        puedeVer: () => true,
        puedeGestionar: () => true,
        puedeVerCelula: () => true,
        puedeGestionarCelula: () => true,
        puedeVerEncuentrosCelula: () => true,
        puedeGestionarIntegrantesCelula: () => true
      };
    }

    const nivelesPorMinisterio = new Map<string, NivelAccesoMinisterioDto>();
    const ministeriosTitularIds = new Set<string>();
    const ministeriosSiervoIds = new Set<string>();
    let verTodosMinisterios = false;
    let puedeModificarPersonas = !this.tieneSqlDisponible();
    let verTodasCelulas = false;
    const celulasEncargadoIds: string[] = [];

    if (this.tieneSqlDisponible()) {
      const explicitos = await this.obtenerPermisosUsuario(usuario.userId);
      verTodosMinisterios = explicitos.verTodosMinisterios;
      puedeModificarPersonas = explicitos.puedeModificarPersonas;
      verTodasCelulas = explicitos.verTodasCelulas;
      for (const p of explicitos.permisosMinisterios) {
        nivelesPorMinisterio.set(p.ministerioId, p.nivelAcceso);
        if (p.nivelAcceso === "GESTION") {
          ministeriosTitularIds.add(p.ministerioId);
        }
      }

      if (usuario.personaId) {
        // Ministerios propios donde es titular o servidor activo (salvo que tenga explícito SOLO_LECTURA)
        const propios = await this.prisma.$queryRaw<
          Array<{ ministerio_id: string; es_titular: boolean }>
        >`
          SELECT DISTINCT am.ministerio_id, (am.rol_en_ministerio = 'TITULAR_LIDER') AS es_titular
          FROM asignaciones_ministerio am
          INNER JOIN ministerios m ON m.id = am.ministerio_id
          WHERE am.persona_id = ${usuario.personaId}
            AND am.activa = true
            AND m.activo = true
            AND am.rol_en_ministerio IN ('TITULAR_LIDER', 'SERVIDOR_COLABORADOR')
          UNION
          SELECT id AS ministerio_id, true AS es_titular
          FROM ministerios
          WHERE titular_id = ${usuario.personaId}
            AND activo = true
        `;
        for (const row of propios) {
          if (!nivelesPorMinisterio.has(row.ministerio_id)) {
            nivelesPorMinisterio.set(row.ministerio_id, "GESTION");
          }
          if (row.es_titular) {
            ministeriosTitularIds.add(row.ministerio_id);
          } else {
            ministeriosSiervoIds.add(row.ministerio_id);
          }
        }

        // Células donde esta persona es ENCARGADO activo
        try {
          const celRows = await this.prisma.$queryRaw<
            Array<{ celula_id: string }>
          >`
            SELECT DISTINCT ic.celula_id
            FROM integrantes_celula ic
            INNER JOIN celulas c ON c.id = ic.celula_id
            WHERE ic.persona_id = ${usuario.personaId}
              AND ic.activo = true
              AND ic.rol_en_celula = 'ENCARGADO'
              AND c.activa = true
          `;
          for (const cr of celRows) {
            celulasEncargadoIds.push(cr.celula_id);
          }
        } catch {
          // Tolerar entornos donde aún no corrió la migración de células
        }
      }
    }

    const idsPermitidos = Array.from(nivelesPorMinisterio.keys());
    const setCelulasEncargado = new Set(celulasEncargadoIds);
    const puedeAccederCelulas =
      verTodasCelulas ||
      celulasEncargadoIds.length > 0 ||
      ministeriosTitularIds.size > 0 ||
      ministeriosSiervoIds.size > 0;

    return {
      esAdminGlobal: false,
      verTodosMinisterios,
      puedeModificarPersonas,
      verTodasCelulas,
      celulasEncargadoIds,
      puedeAccederCelulas,
      nivelesPorMinisterio,
      idsPermitidos,
      puedeVer: (ministerioId: string) =>
        verTodosMinisterios || nivelesPorMinisterio.has(ministerioId),
      puedeGestionar: (ministerioId: string) =>
        nivelesPorMinisterio.get(ministerioId) === "GESTION",
      puedeVerCelula: (celulaId: string, ministerioId?: string | null) =>
        verTodasCelulas ||
        setCelulasEncargado.has(celulaId) ||
        Boolean(
          ministerioId &&
            (verTodosMinisterios || nivelesPorMinisterio.has(ministerioId))
        ),
      puedeGestionarCelula: (celulaId: string, ministerioId?: string | null) =>
        verTodasCelulas ||
        setCelulasEncargado.has(celulaId) ||
        Boolean(ministerioId && ministeriosTitularIds.has(ministerioId)),
      puedeVerEncuentrosCelula: (celulaId: string, ministerioId?: string | null) =>
        verTodasCelulas ||
        setCelulasEncargado.has(celulaId) ||
        Boolean(ministerioId && ministeriosTitularIds.has(ministerioId)),
      puedeGestionarIntegrantesCelula: (
        celulaId: string,
        ministerioId?: string | null
      ) =>
        verTodasCelulas ||
        setCelulasEncargado.has(celulaId) ||
        Boolean(
          ministerioId &&
            (ministeriosTitularIds.has(ministerioId) ||
              ministeriosSiervoIds.has(ministerioId))
        )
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
