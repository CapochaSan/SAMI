import { describe, expect, it, vi } from "vitest";
import { RolSistema } from "@sami/contracts";
import { BibliotecaService } from "../src/infrastructure/biblioteca/biblioteca.service";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import type { PermisosMinisterioService } from "../src/infrastructure/auth/permisos-ministerio.service";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";

describe("Biblioteca — Colecciones y Series N:M (materiales_series)", () => {
  const adminUser: AuthenticatedUser = {
    userId: "u-admin",
    email: "admin@rdv.org",
    rol: RolSistema.ADMIN_PASTOR,
    esSuperAdmin: true,
    iglesiaId: "ig-1",
    personaId: "p-1"
  } as AuthenticatedUser;

  const mockPermisos = {
    resolverAlcanceUsuario: vi.fn().mockResolvedValue({
      idsPermitidos: [],
      puedeGestionar: () => true
    })
  } as unknown as PermisosMinisterioService;

  it("permite listar un material vinculado a 2 series y filtrar por cada una", async () => {
    const now = new Date();
    const mockPrisma = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("FROM ministerios")) return [];
        if (sql.includes("FROM materiales_biblioteca_ministerio")) return [];
        if (sql.includes("FROM series_material")) {
          return [
            {
              id: "s-1",
              titulo: "Romanos",
              descripcion: null,
              orden: 1,
              activa: true,
              ministerio_id: null,
              ministerio_nombre: null,
              cantidad_materiales: 1,
              created_at: now,
              updated_at: now
            },
            {
              id: "s-2",
              titulo: "Liderazgo 2026",
              descripcion: null,
              orden: 2,
              activa: true,
              ministerio_id: null,
              ministerio_nombre: null,
              cantidad_materiales: 1,
              created_at: now,
              updated_at: now
            }
          ];
        }
        if (sql.includes("FROM materiales_series")) {
          return [
            {
              material_id: "m-1",
              serie_id: "s-1",
              serie_titulo: "Romanos",
              orden_leccion: 1
            },
            {
              material_id: "m-1",
              serie_id: "s-2",
              serie_titulo: "Liderazgo 2026",
              orden_leccion: 3
            }
          ];
        }
        return [
          {
            id: "m-1",
            iglesia_id: "ig-1",
            serie_id: "s-1",
            serie_titulo: "Romanos",
            titulo: "Gracia Transformadora",
            descripcion: null,
            tipo: "ESTUDIO_BIBLICO",
            tipo_personalizado: null,
            formato: "PDF",
            visibilidad: "PUBLICO_IGLESIA",
            alcance: "GLOBAL_IGLESIA",
            estado_publicacion: "PUBLICADO",
            es_publico_iglesia: true,
            solo_lideres: false,
            categoria: "ESTUDIO_BIBLICO",
            autor_nombre: "Pr. Juan",
            etiquetas: [],
            storage_path: null,
            url_externa: "https://example.com/guia.pdf",
            tamano_bytes: null,
            orden_en_serie: 1,
            creado_por_id: "u-admin",
            evento_id: null,
            evento_titulo: null,
            evento_fecha: null,
            ministerio_id: null,
            ministerio_nombre: null,
            clase_escuela_biblica_id: null,
            clase_escuela_biblica_nombre: null,
            created_at: now,
            updated_at: now
          }
        ];
      })
    } as unknown as PrismaService;

    const svc = new BibliotecaService(mockPrisma, mockPermisos);
    const res = await svc.listarBiblioteca({
      usuario: adminUser,
      serieId: "s-2"
    });

    expect(res.total).toBe(1);
    expect(res.items[0]?.series).toHaveLength(2);
    expect(res.items[0]?.series?.map((s) => s.serieId)).toEqual(["s-1", "s-2"]);
  });

  it("elimina una serie desvinculando materiales_series sin borrar ningún material", async () => {
    const executedSql: string[] = [];
    const tx = {
      $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
        executedSql.push(strings.join("?"));
        return 1;
      })
    };
    const mockPrisma = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("COUNT(DISTINCT")) return [{ total: 3 }];
        return [{ id: "s-1", titulo: "Romanos", ministerio_id: null }];
      }),
      $executeRaw: tx.$executeRaw,
      $transaction: vi.fn(async (fn: (t: unknown) => Promise<void>) => fn(tx))
    } as unknown as PrismaService;

    const svc = new BibliotecaService(mockPrisma, mockPermisos);
    const res = await svc.eliminarSerie({ usuario: adminUser, serieId: "s-1" });

    expect(res.eliminada).toBe(true);
    expect(res.materialesPreservados).toBe(3);
    expect(executedSql.some((s) => s.includes("DELETE FROM materiales_series"))).toBe(true);
    expect(executedSql.some((s) => s.includes("DELETE FROM materiales WHERE"))).toBe(false);
    expect(executedSql.some((s) => s.includes("DELETE FROM series_material"))).toBe(true);
  });
});
