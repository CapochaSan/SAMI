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

describe("POST /materiales — Carga multipart/form-data y enlaces externos", () => {
  let app: INestApplication;
  const mockSubir = vi.fn();
  const mockCrearUrlFirmada = vi.fn();
  const mockExecuteRaw = vi.fn();
  const mockQueryRaw = vi.fn();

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
            $queryRaw: mockQueryRaw
          }
        },
        {
          provide: SupabaseStorageService,
          useValue: {
            subirMaterialPrivado: mockSubir,
            crearUrlFirmadaMaterial: mockCrearUrlFirmada,
            eliminarMaterialPrivado: vi.fn()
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
    mockSubir.mockResolvedValue({ storagePath: "ig-1/mat-1.pdf" });
    mockCrearUrlFirmada.mockResolvedValue("https://signed.example.com/mat.pdf");
    mockExecuteRaw.mockResolvedValue(1);
    const now = new Date();
    mockQueryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      const sql = strings.join(" ");
      if (sql.includes("FROM materiales_celula")) {
        return [];
      }
      return [
        {
          id: "mat-1",
          iglesia_id: "ig-1",
          serie_id: null,
          serie_titulo: null,
          titulo: "Estudio Romanos",
          descripcion: null,
          tipo: "ESTUDIO_BIBLICO",
          tipo_personalizado: null,
          formato: "PDF",
          visibilidad: "PUBLICO_IGLESIA",
          alcance: "GLOBAL_IGLESIA",
          estado_publicacion: "PUBLICADO",
          etiquetas: [],
          storage_path: "ig-1/mat-1.pdf",
          url_externa: null,
          tamano_bytes: 128,
          orden_en_serie: 0,
          creado_por_id: "u-admin-1",
          evento_id: null,
          evento_titulo: null,
          evento_fecha: null,
          ministerio_id: null,
          ministerio_nombre: null,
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

  it("acepta multipart/form-data con campo 'file' (PDF) sin Unexpected field", async () => {
    const res = await request(app.getHttpServer())
      .post("/materiales")
      .field("titulo", "Estudio Romanos")
      .field("tipo", "ESTUDIO_BIBLICO")
      .field("categoria", "ESTUDIO_BIBLICO")
      .field("autorNombre", "Pr. Juan")
      .field("esPublicoIglesia", "true")
      .field("soloLideres", "false")
      .field("visibilidad", "PUBLICO_IGLESIA")
      .field("alcance", "GLOBAL_IGLESIA")
      .attach("file", Buffer.from("%PDF-1.4 test"), {
        filename: "romanos.pdf",
        contentType: "application/pdf"
      });

    expect(res.status).toBe(201);
    expect(mockSubir).toHaveBeenCalledTimes(1);
    expect(mockSubir).toHaveBeenCalledWith(
      expect.objectContaining({
        iglesiaId: "ig-1",
        contentType: "application/pdf",
        extension: "pdf"
      })
    );
  });

  it("mantiene retrocompatibilidad con campo 'archivo' (imagen PNG)", async () => {
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const res = await request(app.getHttpServer())
      .post("/materiales")
      .field("titulo", "Afiche Encuentro")
      .field("tipo", "GUIA_CELULA")
      .field("visibilidad", "PUBLICO_IGLESIA")
      .field("alcance", "GLOBAL_IGLESIA")
      .attach("archivo", pngHeader, {
        filename: "afiche.png",
        contentType: "image/png"
      });

    expect(res.status).toBe(201);
    expect(mockSubir).toHaveBeenCalledTimes(1);
    expect(mockSubir).toHaveBeenCalledWith(
      expect.objectContaining({
        contentType: "image/png",
        extension: "png"
      })
    );
  });

  it("permite crear material solo con enlace externo JSON", async () => {
    const res = await request(app.getHttpServer())
      .post("/materiales")
      .send({
        titulo: "Video Capacitación",
        tipo: "ESTUDIO_BIBLICO",
        formato: "ENLACE_EXTERNO",
        urlExterna: "https://example.com/video",
        visibilidad: "PUBLICO_IGLESIA",
        alcance: "GLOBAL_IGLESIA"
      });

    expect(res.status).toBe(201);
    expect(mockSubir).not.toHaveBeenCalled();
  });

  it("rechaza formatos no permitidos con mensaje claro en español", async () => {
    const res = await request(app.getHttpServer())
      .post("/materiales")
      .field("titulo", "Archivo ejecutable")
      .field("tipo", "GUIA_CELULA")
      .attach("file", Buffer.from("MZ"), {
        filename: "setup.exe",
        contentType: "application/x-msdownload"
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Formato de archivo no permitido/i);
    expect(mockSubir).not.toHaveBeenCalled();
  });
});
