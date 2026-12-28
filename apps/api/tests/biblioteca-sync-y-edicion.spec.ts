import { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { RolSistema } from "@sami/contracts";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../src/infrastructure/auth/jwt-auth.guard";
import { RolesGuard } from "../src/infrastructure/auth/roles.guard";
import { PrismaService } from "../src/infrastructure/prisma/prisma.service";
import { SupabaseStorageService } from "../src/infrastructure/storage/supabase-storage.service";
import { MaterialesController } from "../src/presentation/materiales.controller";

describe("Biblioteca General ↔ Ministerio sync y edición completa (PATCH /materiales/:id)", () => {
  let app: INestApplication;
  const mockSubir = vi.fn();
  const mockEliminar = vi.fn();
  const mockCrearUrlFirmada = vi.fn();
  const executedQueries: Array<{ sql: string; values: unknown[] }> = [];
  const mockExecuteRaw = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    executedQueries.push({ sql: strings.join("?"), values });
    return 1;
  });
  const mockQueryRaw = vi.fn();
  const mockTransaction = vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
    cb({ $executeRaw: mockExecuteRaw, $queryRaw: mockQueryRaw })
  );

  const adminUser = {
    userId: "u-admin-1",
    email: "admin@rdv.org",
    rol: RolSistema.ADMIN_PASTOR,
    esSuperAdmin: true,
    iglesiaId: "ig-1",
    personaId: "p-1"
  };

  const fakeGuard = {
    canActivate: (ctx: ExecutionContext) => {
      const req = ctx.switchToHttp().getRequest();
      req.user = adminUser;
      return true;
    }
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MaterialesController],
      providers: [
        {
          provide: PrismaService,
          useValue: {
            $executeRaw: mockExecuteRaw,
            $queryRaw: mockQueryRaw,
            $transaction: mockTransaction
          }
        },
        {
          provide: SupabaseStorageService,
          useValue: {
            subirMaterialPrivado: mockSubir,
            crearUrlFirmadaMaterial: mockCrearUrlFirmada,
            eliminarMaterialPrivado: mockEliminar
          }
        }
      ]
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeGuard)
      .overrideGuard(IglesiaActivaGuard)
      .useValue(fakeGuard)
      .overrideGuard(RolesGuard)
      .useValue(fakeGuard)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    executedQueries.length = 0;
    mockSubir.mockResolvedValue({ storagePath: "ig-1/mat-nuevo.pdf" });
    mockEliminar.mockResolvedValue(undefined);
    mockCrearUrlFirmada.mockResolvedValue("https://signed.example.com/mat.pdf");
    const now = new Date();
    mockQueryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("FROM materiales_celula")) return [];
      if (sql.includes("FROM materiales_biblioteca_ministerio")) {
        return [
          {
            material_id: "mat-sync-1",
            ministerio_id: "min-jovenes",
            ministerio_nombre: "Jóvenes"
          }
        ];
      }
      return [
        {
          id: "mat-sync-1",
          iglesia_id: "ig-1",
          serie_id: null,
          serie_titulo: null,
          titulo: "Manual de Jóvenes",
          descripcion: "Desc",
          tipo: "ESTUDIO_BIBLICO",
          tipo_personalizado: null,
          formato: "PDF",
          visibilidad: "PUBLICO_IGLESIA",
          alcance: "GLOBAL_IGLESIA",
          estado_publicacion: "PUBLICADO",
          es_publico_iglesia: true,
          solo_lideres: false,
          categoria: "ESTUDIO_BIBLICO",
          autor_nombre: "Pr. Lucas",
          etiquetas: ["jovenes"],
          storage_path: "ig-1/mat-old.pdf",
          url_externa: null,
          tamano_bytes: 512,
          orden_en_serie: 0,
          creado_por_id: "u-admin-1",
          evento_id: null,
          evento_titulo: null,
          evento_fecha: null,
          ministerio_id: "min-jovenes",
          ministerio_nombre: "Jóvenes",
          clase_escuela_biblica_id: null,
          clase_escuela_biblica_nombre: null,
          clase_ministerio_id: null,
          encuentros_count: 0,
          created_at: now,
          updated_at: now
        }
      ];
    });
  });

  it("POST preserva ministerio_id e inserta en pivote cuando esPublicoIglesia=true", async () => {
    const res = await request(app.getHttpServer())
      .post("/materiales")
      .field("titulo", "Manual de Jóvenes")
      .field("tipo", "ESTUDIO_BIBLICO")
      .field("categoria", "ESTUDIO_BIBLICO")
      .field("autorNombre", "Pr. Lucas")
      .field("esPublicoIglesia", "true")
      .field("visibilidad", "PUBLICO_IGLESIA")
      .field("alcance", "GLOBAL_IGLESIA")
      .field("ministerioId", "min-jovenes")
      .attach("file", Buffer.from("%PDF-1.4 ok"), {
        filename: "manual.pdf",
        contentType: "application/pdf"
      });

    expect(res.status).toBe(201);
    expect(mockTransaction).toHaveBeenCalledTimes(1);
    const insertMat = executedQueries.find((q) =>
      q.sql.includes("INSERT INTO materiales (")
    );
    expect(insertMat?.values).toContain("min-jovenes");
    const insertPivot = executedQueries.find((q) =>
      q.sql.includes("INSERT INTO materiales_biblioteca_ministerio")
    );
    expect(insertPivot?.values).toContain("min-jovenes");
  });

  it("GET /materiales?contexto=ministerio encuentra materiales vía tabla pivote", async () => {
    const res = await request(app.getHttpServer())
      .get("/materiales")
      .query({ contexto: "ministerio", ministerioId: "min-jovenes" });

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].esPublicoIglesia).toBe(true);
    expect(res.body.items[0].ministerios).toEqual([
      { id: "min-jovenes", nombre: "Jóvenes" }
    ]);
  });

  it("PATCH /materiales/:id edita campos, reemplaza archivo y preserva ministerio", async () => {
    const res = await request(app.getHttpServer())
      .patch("/materiales/mat-sync-1")
      .field("titulo", "Manual de Jóvenes v2")
      .field("autorNombre", "Pr. Lucas M.")
      .field("esPublicoIglesia", "true")
      .field("ministerioIds", JSON.stringify(["min-jovenes", "min-musica"]))
      .attach("file", Buffer.from("%PDF-1.4 v2"), {
        filename: "manual-v2.pdf",
        contentType: "application/pdf"
      });

    expect(res.status).toBe(200);
    expect(mockSubir).toHaveBeenCalledTimes(1);
    expect(mockEliminar).toHaveBeenCalledWith("ig-1/mat-old.pdf");
    const pivotInserts = executedQueries.filter((q) =>
      q.sql.includes("INSERT INTO materiales_biblioteca_ministerio")
    );
    expect(pivotInserts).toHaveLength(2);
  });
});
