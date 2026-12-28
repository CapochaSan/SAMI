import { ExecutionContext, INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { RolSistema } from "@sami/contracts";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AuditoriaAlertasService } from "../src/infrastructure/audit/auditoria-alertas.service";
import { AuditoriaSistemaService } from "../src/infrastructure/audit/auditoria-sistema.service";
import { RevertirAuditoriaService } from "../src/infrastructure/audit/revertir-auditoria.service";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { JwtAuthGuard } from "../src/infrastructure/auth/jwt-auth.guard";
import { RolesGuard } from "../src/infrastructure/auth/roles.guard";
import { SuperAdminGuard } from "../src/infrastructure/auth/super-admin.guard";
import { DigestSemanalService } from "../src/infrastructure/notifications/digest-semanal.service";
import { StorageMonitorService } from "../src/infrastructure/storage/storage-monitor.service";
import { AdminController } from "../src/presentation/admin.controller";
import { Reflector } from "@nestjs/core";

describe("GET /admin/auditoria/storage — Exclusivo Super-Admin", () => {
  let app: INestApplication;
  let currentUser = {
    userId: "u-super",
    email: "super@rdv.org",
    rol: RolSistema.ADMIN_PASTOR,
    esSuperAdmin: true,
    iglesiaId: "ig-1"
  };

  const mockObtenerMetricas = vi.fn();

  beforeAll(async () => {
    const fakeAuthGuard = {
      canActivate: (ctx: ExecutionContext) => {
        ctx.switchToHttp().getRequest().user = currentUser;
        return true;
      }
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        Reflector,
        SuperAdminGuard,
        { provide: AuditoriaSistemaService, useValue: { consultar: vi.fn() } },
        { provide: DigestSemanalService, useValue: { enviarDigestPruebaAdmin: vi.fn() } },
        { provide: RevertirAuditoriaService, useValue: { revertir: vi.fn() } },
        {
          provide: AuditoriaAlertasService,
          useValue: { obtenerPreferencias: vi.fn(), actualizarPreferencias: vi.fn() }
        },
        {
          provide: StorageMonitorService,
          useValue: {
            obtenerMetricas: mockObtenerMetricas,
            eliminarArchivoHuerfano: vi.fn()
          }
        }
      ]
    })
      .overrideGuard(JwtAuthGuard)
      .useValue(fakeAuthGuard)
      .overrideGuard(IglesiaActivaGuard)
      .useValue(fakeAuthGuard)
      .overrideGuard(RolesGuard)
      .useValue(fakeAuthGuard)
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockObtenerMetricas.mockResolvedValue({
      usadoBytes: 342_000_000,
      limiteBytes: 1_073_741_824,
      porcentajeUso: 31.9,
      estadoAlerta: "NORMAL",
      fuenteDatos: "ESTIMADO_LOCAL",
      medidoEn: "2026-12-28T12:00:00.000Z",
      porBucket: [
        {
          bucket: "materiales",
          cantidadArchivos: 12,
          bytes: 342_000_000,
          porcentajeDelTotal: 100
        }
      ],
      porTipo: [
        {
          categoria: "PDF",
          cantidadArchivos: 12,
          bytes: 342_000_000,
          porcentajeDelTotal: 100
        }
      ],
      archivosMasPesados: []
    });
  });

  it("rechaza con 403 a un ADMIN_PASTOR que NO es Super-Admin", async () => {
    currentUser = {
      userId: "u-pastor",
      email: "pastor@rdv.org",
      rol: RolSistema.ADMIN_PASTOR,
      esSuperAdmin: false,
      iglesiaId: "ig-1"
    };

    const res = await request(app.getHttpServer()).get("/admin/auditoria/storage");
    expect(res.status).toBe(403);
    expect(mockObtenerMetricas).not.toHaveBeenCalled();
  });

  it("devuelve 200 con métricas estructuradas para Super-Admin", async () => {
    currentUser = {
      userId: "u-super",
      email: "super@rdv.org",
      rol: RolSistema.ADMIN_PASTOR,
      esSuperAdmin: true,
      iglesiaId: "ig-1"
    };

    const res = await request(app.getHttpServer())
      .get("/admin/auditoria/storage")
      .query({ refresh: "true" });

    expect(res.status).toBe(200);
    expect(res.body.estadoAlerta).toBe("NORMAL");
    expect(res.body.porBucket[0].bucket).toBe("materiales");
    expect(mockObtenerMetricas).toHaveBeenCalledWith({
      iglesiaId: "ig-1",
      forceRefresh: true
    });
  });
});
