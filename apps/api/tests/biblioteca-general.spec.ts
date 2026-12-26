import { ForbiddenException } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  BibliotecaService,
  evaluarAccesoMaterialBiblioteca
} from "../src/infrastructure/biblioteca/biblioteca.service";

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    userId: "u-1",
    email: "user@rdv.org",
    rol: RolSistema.SERVIDOR,
    esSuperAdmin: false,
    iglesiaId: "ig-1",
    personaId: "p-1",
    ...overrides
  };
}

describe("Biblioteca General — Permisos y Auditoría", () => {
  it("SERVIDOR ve públicos (no soloLideres) y sus ministerios, pero NO soloLideres ni ministerios ajenos", () => {
    const serverUser = makeUser({ rol: RolSistema.SERVIDOR });
    const misMins = new Set(["min-propio"]);

    expect(
      evaluarAccesoMaterialBiblioteca({
        usuario: serverUser as never,
        ministeriosUsuarioIds: misMins,
        material: { esPublicoIglesia: true, soloLideres: false, ministerioIds: [] }
      })
    ).toBe(true);

    expect(
      evaluarAccesoMaterialBiblioteca({
        usuario: serverUser as never,
        ministeriosUsuarioIds: misMins,
        material: { esPublicoIglesia: true, soloLideres: true, ministerioIds: [] }
      })
    ).toBe(false);

    expect(
      evaluarAccesoMaterialBiblioteca({
        usuario: serverUser as never,
        ministeriosUsuarioIds: misMins,
        material: {
          esPublicoIglesia: false,
          soloLideres: false,
          ministerioIds: ["min-propio"]
        }
      })
    ).toBe(true);

    expect(
      evaluarAccesoMaterialBiblioteca({
        usuario: serverUser as never,
        ministeriosUsuarioIds: misMins,
        material: {
          esPublicoIglesia: false,
          soloLideres: false,
          ministerioIds: ["min-ajeno"]
        }
      })
    ).toBe(false);
  });

  it("LIDER_MINISTERIO puede asignar material a su ministerio pero recibe 403 en ministerio ajeno", async () => {
    const lider = makeUser({ rol: RolSistema.LIDER_MINISTERIO });
    const prismaMock = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "mat-1", titulo: "Guía 1" }]),
      $executeRaw: vi.fn().mockResolvedValue(1)
    };
    const permisosMock = {
      resolverAlcanceUsuario: vi.fn().mockResolvedValue({
        esAdminGlobal: false,
        idsPermitidos: ["min-propio"],
        puedeVer: (id: string) => id === "min-propio",
        puedeGestionar: (id: string) => id === "min-propio"
      })
    };
    const auditoriaMock = { registrar: vi.fn().mockResolvedValue("aud-1") };

    const service = new BibliotecaService(
      prismaMock as never,
      permisosMock as never,
      undefined,
      auditoriaMock as never
    );

    await expect(
      service.asignarAMinisterio({
        usuario: lider as never,
        materialId: "mat-1",
        ministerioId: "min-ajeno"
      })
    ).rejects.toBeInstanceOf(ForbiddenException);

    const ok = await service.asignarAMinisterio({
      usuario: lider as never,
      materialId: "mat-1",
      ministerioId: "min-propio"
    });
    expect(ok.ok).toBe(true);
    expect(auditoriaMock.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        modulo: "BIBLIOTECA",
        accion: "BIBLIOTECA_MATERIAL_ASIGNADO_MINISTERIO"
      })
    );
  });

  it("promover un material a Biblioteca General audita el evento y jamás consulta RN-06", async () => {
    const admin = makeUser({ rol: RolSistema.ADMIN_PASTOR });
    const queryRaw = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: "mat-1",
          titulo: "Estudio Romanos",
          creado_por_id: "u-1",
          ministerio_id: "min-1",
          es_publico_iglesia: false,
          solo_lideres: false
        }
      ])
      .mockResolvedValueOnce([{ ministerio_id: "min-1" }]);
    const prismaMock = {
      $queryRaw: queryRaw,
      $executeRaw: vi.fn().mockResolvedValue(1)
    };
    const permisosMock = {
      resolverAlcanceUsuario: vi.fn().mockResolvedValue({
        esAdminGlobal: true,
        idsPermitidos: [],
        puedeVer: () => true,
        puedeGestionar: () => true
      })
    };
    const auditoriaMock = { registrar: vi.fn().mockResolvedValue("aud-2") };

    const service = new BibliotecaService(
      prismaMock as never,
      permisosMock as never,
      undefined,
      auditoriaMock as never
    );

    const res = await service.cambiarVisibilidad({
      usuario: admin as never,
      materialId: "mat-1",
      esPublicoIglesia: true
    });
    expect(res.esPublicoIglesia).toBe(true);
    expect(auditoriaMock.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        modulo: "BIBLIOTECA",
        accion: "BIBLIOTECA_MATERIAL_PUBLICADO_GENERAL"
      })
    );
    const allSql = queryRaw.mock.calls.map((c) => JSON.stringify(c)).join(" ");
    expect(allSql).not.toContain("notas_pastorales_confidenciales");
  });
});
