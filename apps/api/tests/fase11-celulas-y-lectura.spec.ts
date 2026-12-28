import { describe, expect, it, vi } from "vitest";
import { ForbiddenException } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import type { ICipherService } from "@sami/application";
import { CelulasController } from "../src/presentation/celulas.controller";
import { MaterialesController } from "../src/presentation/materiales.controller";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import type { PermisosMinisterioService } from "../src/infrastructure/auth/permisos-ministerio.service";
import type { PrismaService } from "../src/infrastructure/prisma/prisma.service";
import type { SupabaseStorageService } from "../src/infrastructure/storage/supabase-storage.service";
import type { CelulaAsistenciaRecordatorioService } from "../src/infrastructure/celulas/celula-asistencia-recordatorio.service";

describe("Fase 11 — Células (colorHex + Biblioteca curada) y Estado de lectura por usuario", () => {
  const adminUser: AuthenticatedUser = {
    userId: "u-admin",
    email: "admin@rdv.org",
    rol: RolSistema.ADMIN_PASTOR,
    esSuperAdmin: true,
    iglesiaId: "ig-1",
    personaId: "p-1"
  } as AuthenticatedUser;

  const servidorUser: AuthenticatedUser = {
    userId: "u-serv",
    email: "serv@rdv.org",
    rol: RolSistema.SERVIDOR,
    esSuperAdmin: false,
    iglesiaId: "ig-1",
    personaId: "p-2"
  } as AuthenticatedUser;

  const mockPermisos = {
    resolverAlcanceUsuario: vi.fn().mockResolvedValue({
      idsPermitidos: ["min-1"],
      puedeGestionar: () => true,
      puedeVerCelula: () => true,
      puedeGestionarCelula: () => true
    })
  } as unknown as PermisosMinisterioService;

  const mockCipher = {
    decrypt: (v: string) => v,
    encrypt: (v: string) => v
  } as unknown as ICipherService;

  const mockStorage = {
    crearUrlFirmadaMaterial: vi.fn().mockResolvedValue("https://signed.example/doc.pdf")
  } as unknown as SupabaseStorageService;

  it("(a) PATCH /celulas/:id persiste colorHex en color_acento", async () => {
    const executedValues: unknown[][] = [];
    const mockPrisma = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("FROM celulas c")) {
          return [
            {
              id: "cel-1",
              iglesia_id: "ig-1",
              ministerio_id: "min-1",
              ministerio_nombre: "Jóvenes",
              ministerio_color: "#005A70",
              nombre: "Célula Centro",
              descripcion: "Desc",
              dia_semana: 1,
              horario: "19:00",
              hora_fin: "21:00",
              frecuencia: "SEMANAL",
              lugar: "Casa Centro",
              color_acento: "#1F5E4B",
              activa: true
            }
          ];
        }
        return [];
      }),
      $executeRaw: vi.fn(
        async (_strings: TemplateStringsArray, ...values: unknown[]) => {
          executedValues.push(values);
          return 1;
        }
      )
    } as unknown as PrismaService;

    const ctrl = new CelulasController(
      mockPrisma,
      mockPermisos,
      mockCipher,
      {} as CelulaAsistenciaRecordatorioService,
      undefined,
      mockStorage
    );

    const res = await ctrl.actualizar(adminUser, "cel-1", {
      colorHex: "#C85A32"
    });

    expect(executedValues[0]).toContain("#C85A32");
    expect(res.celula?.id).toBe("cel-1");
  });

  it("(b) Biblioteca por célula devuelve solo curados, vincula idempotente y desvincula sin borrar Material", async () => {
    const now = new Date();
    const executedSql: string[] = [];
    const mockPrisma = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("FROM celulas c")) {
          return [
            {
              id: "cel-1",
              iglesia_id: "ig-1",
              ministerio_id: "min-1",
              ministerio_nombre: "Jóvenes",
              ministerio_color: "#005A70",
              nombre: "Célula Norte",
              descripcion: "",
              dia_semana: 2,
              horario: "20:00",
              hora_fin: null,
              frecuencia: "SEMANAL",
              lugar: "Casa Norte",
              color_acento: "#005A70",
              activa: true
            }
          ];
        }
        if (sql.includes("FROM materiales_celula mc")) {
          return [
            {
              id: "mat-curado",
              serie_id: null,
              serie_titulo: null,
              titulo: "Guía Curada",
              descripcion: null,
              tipo: "GUIA_CELULA",
              tipo_personalizado: null,
              formato: "PDF",
              visibilidad: "PUBLICO_IGLESIA",
              alcance: "GLOBAL_IGLESIA",
              estado_publicacion: "PUBLICADO",
              es_publico_iglesia: true,
              solo_lideres: false,
              categoria: "GUIA_CELULA",
              autor_nombre: "Pr. Juan",
              etiquetas: [],
              storage_path: null,
              url_externa: "https://example.com/guia.pdf",
              tamano_bytes: null,
              orden_en_serie: 0,
              creado_por_id: "u-admin",
              evento_id: null,
              ministerio_id: "min-1",
              ministerio_nombre: "Jóvenes",
              created_at: now,
              updated_at: now
            }
          ];
        }
        if (sql.includes("SELECT id FROM materiales")) {
          return [{ id: "mat-curado" }];
        }
        return [];
      }),
      $executeRaw: vi.fn(async (strings: TemplateStringsArray) => {
        executedSql.push(strings.join("?"));
        return 1;
      })
    } as unknown as PrismaService;

    const ctrl = new CelulasController(
      mockPrisma,
      mockPermisos,
      mockCipher,
      {} as CelulaAsistenciaRecordatorioService,
      undefined,
      mockStorage
    );

    const list = await ctrl.listarMaterialesCurados(adminUser, "cel-1");
    expect(list.total).toBe(1);
    expect(list.items[0]?.id).toBe("mat-curado");
    expect(
      (mockPrisma.$queryRaw as ReturnType<typeof vi.fn>).mock.calls.some(
        (c) => String((c[0] as TemplateStringsArray).join(" ")).includes("FROM materiales_celula mc")
      )
    ).toBe(true);

    const vinc = await ctrl.vincularMateriales(adminUser, "cel-1", {
      materialIds: ["mat-curado"]
    });
    expect(vinc.vinculados).toBe(1);
    expect(executedSql.some((s) => s.includes("ON CONFLICT (material_id, celula_id) DO NOTHING"))).toBe(true);

    const desv = await ctrl.desvincularMaterial(adminUser, "cel-1", "mat-curado");
    expect(desv.desvinculado).toBe(true);
    expect(desv.materialPreservado).toBe(true);
    expect(executedSql.some((s) => s.includes("DELETE FROM materiales_celula"))).toBe(true);
    expect(executedSql.some((s) => s.includes("DELETE FROM materiales WHERE"))).toBe(false);
  });

  it("(c) PUT /materiales/:id/estado-lectura y GET /materiales/mis-guardados respetan RBAC soloLideres y aislamiento", async () => {
    const now = new Date();
    const mockPrisma = {
      $queryRaw: vi.fn(async (strings: TemplateStringsArray) => {
        const sql = strings.join(" ");
        if (sql.includes("FROM materiales_usuario_estado ue")) {
          return [
            {
              id: "m-publico",
              iglesia_id: "ig-1",
              serie_id: null,
              serie_titulo: null,
              titulo: "Devocional Diario",
              descripcion: null,
              tipo: "ESTUDIO_BIBLICO",
              tipo_personalizado: null,
              formato: "PDF",
              visibilidad: "PUBLICO_IGLESIA",
              alcance: "GLOBAL_IGLESIA",
              estado_publicacion: "PUBLICADO",
              es_publico_iglesia: true,
              solo_lideres: false,
              categoria: "DEVOCIONAL",
              autor_nombre: null,
              etiquetas: [],
              storage_path: null,
              url_externa: "https://example.com/dev.pdf",
              tamano_bytes: null,
              orden_en_serie: 0,
              creado_por_id: "u-admin",
              evento_id: null,
              evento_titulo: null,
              evento_fecha: null,
              ministerio_id: "min-1",
              ministerio_nombre: "General",
              clase_escuela_biblica_id: null,
              clase_escuela_biblica_nombre: null,
              clase_ministerio_id: null,
              encuentros_count: 0,
              created_at: now,
              updated_at: now,
              ue_es_favorito: true,
              ue_en_lectura: true,
              ue_ministerio_id: "min-1",
              ue_actualizado_en: now
            },
            {
              id: "m-lideres",
              iglesia_id: "ig-1",
              serie_id: null,
              serie_titulo: null,
              titulo: "Manual Solo Líderes",
              descripcion: null,
              tipo: "ESTUDIO_BIBLICO",
              tipo_personalizado: null,
              formato: "PDF",
              visibilidad: "PUBLICO_IGLESIA",
              alcance: "GLOBAL_IGLESIA",
              estado_publicacion: "PUBLICADO",
              es_publico_iglesia: true,
              solo_lideres: true,
              categoria: "CAPACITACION",
              autor_nombre: null,
              etiquetas: [],
              storage_path: null,
              url_externa: "https://example.com/lid.pdf",
              tamano_bytes: null,
              orden_en_serie: 0,
              creado_por_id: "u-admin",
              evento_id: null,
              evento_titulo: null,
              evento_fecha: null,
              ministerio_id: "min-1",
              ministerio_nombre: "General",
              clase_escuela_biblica_id: null,
              clase_escuela_biblica_nombre: null,
              clase_ministerio_id: null,
              encuentros_count: 0,
              created_at: now,
              updated_at: now,
              ue_es_favorito: true,
              ue_en_lectura: false,
              ue_ministerio_id: "min-1",
              ue_actualizado_en: now
            }
          ];
        }
        if (sql.includes("SELECT id, visibilidad::text")) {
          return [
            {
              id: "m-lideres",
              visibilidad: "PUBLICO_IGLESIA",
              solo_lideres: true,
              ministerio_id: "min-1"
            }
          ];
        }
        return [];
      }),
      $executeRaw: vi.fn().mockResolvedValue(1)
    } as unknown as PrismaService;

    const ctrl = new MaterialesController(mockPrisma, mockStorage);

    // Servidor no puede marcar un material soloLideres
    await expect(
      ctrl.actualizarEstadoLectura(servidorUser, "m-lideres", {
        esFavorito: true
      })
    ).rejects.toThrow(ForbiddenException);

    // Servidor solo ve el público en mis-guardados (el soloLideres se filtra)
    const guardadosServ = await ctrl.listarMisGuardados(servidorUser);
    expect(guardadosServ.items.map((i) => i.id)).toEqual(["m-publico"]);

    // Admin sí ve ambos y puede marcar
    const guardadosAdmin = await ctrl.listarMisGuardados(adminUser);
    expect(guardadosAdmin.items.map((i) => i.id)).toEqual([
      "m-publico",
      "m-lideres"
    ]);
  });
});
