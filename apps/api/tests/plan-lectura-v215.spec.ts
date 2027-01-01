import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { RolSistema } from "@sami/contracts";
import { PLAN_LECTURA_365_DIAS } from "../prisma/seeds/reading-plan-seed";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import { PlanLecturaRecordatorioCron } from "../src/infrastructure/lectura-biblica/plan-lectura-recordatorio.cron";
import { PlanLecturaService } from "../src/infrastructure/lectura-biblica/plan-lectura.service";
import { PlanLecturaController } from "../src/presentation/plan-lectura.controller";

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    userId: "u-lector-1",
    email: "lector@rdv.org",
    rol: RolSistema.SERVIDOR,
    iglesiaId: "ig-1",
    personaId: "p-1",
    esAncianoOPastor: false,
    esSuperAdmin: false,
    estadoVinculacion: "ACTIVO_EN_IGLESIA",
    verTodosMinisterios: false,
    puedeModificarPersonas: false,
    verTodasCelulas: false,
    ...overrides
  };
}

describe("Fase 20 (v2.15.0) — Plan de Lectura Anual Personal", () => {
  it("seed reading-plan-seed.ts tiene exactamente 365 registros válidos y fechas clave exactas", () => {
    expect(PLAN_LECTURA_365_DIAS).toHaveLength(365);

    const ids = new Set(PLAN_LECTURA_365_DIAS.map((d) => d.diaDelAnio));
    expect(ids.size).toBe(365);
    expect(PLAN_LECTURA_365_DIAS[0]?.diaDelAnio).toBe(1);
    expect(PLAN_LECTURA_365_DIAS[364]?.diaDelAnio).toBe(365);

    const conteoPorMes = Array<number>(12).fill(0);
    for (const d of PLAN_LECTURA_365_DIAS) {
      expect(d.mes).toBeGreaterThanOrEqual(1);
      expect(d.mes).toBeLessThanOrEqual(12);
      expect(d.pasajeNt.trim().length).toBeGreaterThan(0);
      expect(d.pasajeAt.trim().length).toBeGreaterThan(0);
      expect(d.pasajeComplementario.trim().length).toBeGreaterThan(0);
      conteoPorMes[d.mes - 1] = (conteoPorMes[d.mes - 1] ?? 0) + 1;
    }

    expect(conteoPorMes).toEqual([
      31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31
    ]);

    expect(PLAN_LECTURA_365_DIAS[0]).toMatchObject({
      mes: 1,
      dia: 1,
      pasajeNt: "Lc. 5:27-39",
      pasajeAt: "Gn. 1-2",
      pasajeComplementario: "Sal. 1"
    });
    expect(PLAN_LECTURA_365_DIAS[3]).toMatchObject({
      mes: 1,
      dia: 4,
      pasajeNt: "Lc. 7:1-17",
      pasajeAt: "Gn. 8-10",
      pasajeComplementario: "Sal. 4"
    });
    expect(PLAN_LECTURA_365_DIAS[364]).toMatchObject({
      mes: 12,
      dia: 31,
      pasajeNt: "Lc. 5:1-26",
      pasajeAt: "Ez. 48",
      pasajeComplementario: "Is. 66"
    });
  });

  it("bloquea con 403 a SOLO_CAMPAMENTO y opera estrictamente sobre req.user.userId (anti-IDOR)", async () => {
    const guard = new IglesiaActivaGuard();
    expect(() =>
      guard.canActivate({
        switchToHttp: () => ({
          getRequest: () => ({
            user: makeUser({ estadoVinculacion: "SOLO_CAMPAMENTO" })
          })
        }),
        getHandler: () => PlanLecturaController.prototype.obtenerResumen,
        getClass: () => PlanLecturaController
      } as unknown as ExecutionContext)
    ).toThrow(ForbiddenException);

    const store = new Map<
      string,
      {
        ntLeido: boolean;
        atLeido: boolean;
        complementarioLeido: boolean;
        completadoEn: Date | null;
      }
    >();
    const upsertSpy = vi.fn(
      async ({
        where,
        create,
        update
      }: {
        where: { usuarioId_anio_diaDelAnio: { usuarioId: string; anio: number; diaDelAnio: number } };
        create: { ntLeido: boolean; atLeido: boolean; complementarioLeido: boolean; completadoEn: Date | null };
        update: { ntLeido: boolean; atLeido: boolean; complementarioLeido: boolean; completadoEn: Date | null };
      }) => {
        const key = `${where.usuarioId_anio_diaDelAnio.usuarioId}:${where.usuarioId_anio_diaDelAnio.anio}:${where.usuarioId_anio_diaDelAnio.diaDelAnio}`;
        const val = store.has(key) ? update : create;
        store.set(key, val);
        return val;
      }
    );
    const deleteManySpy = vi.fn(
      async ({
        where
      }: {
        where: { usuarioId: string; anio: number; diaDelAnio: number };
      }) => {
        store.delete(`${where.usuarioId}:${where.anio}:${where.diaDelAnio}`);
        return { count: 1 };
      }
    );

    const prismaMock = {
      planLecturaDiaRecord: { count: vi.fn(async () => 365) },
      planLecturaProgresoRecord: {
        findUnique: vi.fn(async () => null),
        upsert: upsertSpy,
        deleteMany: deleteManySpy,
        findMany: vi.fn(async ({ where }: { where: { usuarioId: string; anio: number } }) => {
          const out: Array<{
            diaDelAnio: number;
            ntLeido: boolean;
            atLeido: boolean;
            complementarioLeido: boolean;
          }> = [];
          for (const [k, v] of store.entries()) {
            const [uid, y, d] = k.split(":");
            if (uid === where.usuarioId && Number(y) === where.anio) {
              out.push({
                diaDelAnio: Number(d),
                ntLeido: v.ntLeido,
                atLeido: v.atLeido,
                complementarioLeido: v.complementarioLeido
              });
            }
          }
          return out;
        })
      }
    };

    const service = new PlanLecturaService(prismaMock as never);
    const userA = makeUser({ userId: "u-a" });
    const userB = makeUser({ userId: "u-b" });

    // 1) Lectura parcial 1/3
    const r1 = await service.actualizarProgreso(userA, {
      anio: 2027,
      diaDelAnio: 1,
      ntLeido: true,
      atLeido: false,
      complementarioLeido: false
    });
    expect(r1.progreso.estado).toBe("PARCIAL");
    expect(r1.estadisticas.parciales).toBe(1);
    expect(r1.estadisticas.completados).toBe(0);

    // 2) Completo 3/3 para u-a (no afecta u-b)
    const r2 = await service.actualizarProgreso(userA, {
      anio: 2027,
      diaDelAnio: 1,
      ntLeido: true,
      atLeido: true,
      complementarioLeido: true
    });
    expect(r2.progreso.estado).toBe("COMPLETO");
    expect(r2.estadisticas.completados).toBe(1);

    const rB = await service.actualizarProgreso(userB, {
      anio: 2027,
      diaDelAnio: 2,
      ntLeido: false,
      atLeido: false,
      complementarioLeido: false
    });
    expect(deleteManySpy).toHaveBeenCalledWith({
      where: { usuarioId: "u-b", anio: 2027, diaDelAnio: 2 }
    });
    expect(rB.estadisticas.completados).toBe(0);
  });

  it("cron diario envía push solo con pasajes faltantes y omite a quien ya leyó 3/3 o ya fue notificado hoy", async () => {
    const pushEnviar = vi.fn(async () => undefined);
    const prefUpdate = vi.fn(async () => ({}));

    const prismaMock = {
      planLecturaPreferenciaRecord: {
        findMany: vi.fn(async () => [
          { id: "pref-parcial", usuarioId: "u-parcial" },
          { id: "pref-ok", usuarioId: "u-ok" },
          { id: "pref-cero", usuarioId: "u-cero" }
        ]),
        update: prefUpdate
      },
      planLecturaDiaRecord: {
        findUnique: vi.fn(async () => ({
          diaDelAnio: 1,
          mes: 1,
          dia: 1,
          pasajeNt: "Lc. 5:27-39",
          pasajeAt: "Gn. 1-2",
          pasajeComplementario: "Sal. 1"
        }))
      },
      planLecturaProgresoRecord: {
        findMany: vi.fn(async () => [
          {
            usuarioId: "u-parcial",
            ntLeido: true,
            atLeido: false,
            complementarioLeido: false
          },
          {
            usuarioId: "u-ok",
            ntLeido: true,
            atLeido: true,
            complementarioLeido: true
          }
        ])
      }
    };

    const cron = new PlanLecturaRecordatorioCron(
      prismaMock as never,
      { enviarAUsuario: pushEnviar } as never
    );

    const ahora = new Date("2027-01-01T08:00:00-03:00");
    const enviados = await cron.procesarRecordatoriosHora(ahora);

    expect(enviados).toBe(2);
    expect(pushEnviar).toHaveBeenCalledTimes(2);
    expect(pushEnviar).toHaveBeenCalledWith(
      "u-parcial",
      expect.objectContaining({
        body: "Te faltan 2 lecturas hoy: Gn. 1-2 · Sal. 1",
        url: "/biblioteca?tab=plan-lectura"
      })
    );
    expect(pushEnviar).toHaveBeenCalledWith(
      "u-cero",
      expect.objectContaining({
        body: "Tu lectura de hoy: Lc. 5:27-39 · Gn. 1-2 · Sal. 1"
      })
    );
    expect(prefUpdate).toHaveBeenCalledTimes(2);
    expect(prefUpdate).toHaveBeenCalledWith({
      where: { id: "pref-parcial" },
      data: { ultimoRecordatorioFecha: "2027-01-01" }
    });
  });

  it("soporta modo from_day_1 con fecha personalizada en servicio y cron Push diario (v2.16.0)", async () => {
    const pushEnviar = vi.fn(async () => undefined);
    const prefUpdate = vi.fn(async () => ({}));
    const prefUpsert = vi.fn(async ({ create }: any) => create);

    const diasDb = new Map([
      [
        1,
        {
          diaDelAnio: 1,
          mes: 1,
          dia: 1,
          pasajeNt: "Lc. 5:27-39",
          pasajeAt: "Gn. 1-2",
          pasajeComplementario: "Sal. 1"
        }
      ],
      [
        64,
        {
          diaDelAnio: 64,
          mes: 3,
          dia: 5,
          pasajeNt: "Hch. 2:1-21",
          pasajeAt: "Lv. 11",
          pasajeComplementario: "Pr. 4"
        }
      ]
    ]);

    const prismaMock = {
      planLecturaDiaRecord: {
        count: vi.fn(async () => 365),
        findUnique: vi.fn(async ({ where }: any) => diasDb.get(where.diaDelAnio) ?? null),
        findMany: vi.fn(async ({ where }: any) =>
          (where.diaDelAnio?.in ?? [])
            .map((d: number) => diasDb.get(d))
            .filter(Boolean)
        )
      },
      planLecturaProgresoRecord: {
        findMany: vi.fn(async () => [])
      },
      planLecturaPreferenciaRecord: {
        findUnique: vi.fn(async () => ({
          recordatorioActivo: true,
          horaRecordatorio: "08:00",
          modoInicio: "from_day_1",
          fechaInicioPersonalizada: "2027-03-05"
        })),
        upsert: prefUpsert,
        findMany: vi.fn(async () => [
          {
            id: "pref-cal",
            usuarioId: "u-cal",
            modoInicio: "calendar",
            fechaInicioPersonalizada: null
          },
          {
            id: "pref-d1",
            usuarioId: "u-d1",
            modoInicio: "from_day_1",
            fechaInicioPersonalizada: "2027-03-05"
          },
          {
            id: "pref-futuro",
            usuarioId: "u-futuro",
            modoInicio: "from_day_1",
            fechaInicioPersonalizada: "2027-03-20"
          }
        ]),
        update: prefUpdate
      }
    };

    const service = new PlanLecturaService(prismaMock as never);
    const savedPref = await service.actualizarPreferencias(makeUser(), {
      recordatorioActivo: true,
      horaRecordatorio: "08:00",
      readingPlanMode: "from_day_1",
      readingPlanStartDate: "2027-03-05"
    });
    expect(savedPref).toMatchObject({
      readingPlanMode: "from_day_1",
      readingPlanStartDate: "2027-03-05"
    });

    const resumen = await service.obtenerResumen(
      makeUser(),
      undefined,
      new Date("2027-03-05T10:00:00-03:00")
    );
    expect(resumen.hoy.diaDelAnio).toBe(1);
    expect(resumen.hoy.estadoCiclo).toBe("EN_CURSO");
    expect(resumen.hoy.fechaAsignadaIso).toBe("2027-03-05");
    expect(resumen.estadisticas.diasAtrasadosCount).toBe(0);

    // Cron del 5 de marzo 2027: u-cal recibe Día 64, u-d1 recibe Día 1, u-futuro se omite
    const cron = new PlanLecturaRecordatorioCron(
      prismaMock as never,
      { enviarAUsuario: pushEnviar } as never
    );
    const enviados = await cron.procesarRecordatoriosHora(
      new Date("2027-03-05T08:00:00-03:00")
    );
    expect(enviados).toBe(2);
    expect(pushEnviar).toHaveBeenCalledWith(
      "u-cal",
      expect.objectContaining({
        body: "Tu lectura de hoy: Hch. 2:1-21 · Lv. 11 · Pr. 4"
      })
    );
    expect(pushEnviar).toHaveBeenCalledWith(
      "u-d1",
      expect.objectContaining({
        body: "Tu lectura de hoy (Día 1): Lc. 5:27-39 · Gn. 1-2 · Sal. 1"
      })
    );
  });
});
