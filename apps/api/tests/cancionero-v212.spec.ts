import { ForbiddenException } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { EstadoVinculacion } from "@sami/domain";
import { describe, expect, it, vi } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import { CancioneroService } from "../src/infrastructure/cancionero/cancionero.service";

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    userId: "user-1",
    email: "test@sami.local",
    rol: RolSistema.ADMIN_PASTOR,
    iglesiaId: "iglesia-1",
    personaId: "persona-1",
    esAncianoOPastor: true,
    esSuperAdmin: false,
    estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA,
    ...overrides
  } as AuthenticatedUser;
}

function makePrismaMock(initialSongs: any[] = []) {
  const songs = [...initialSongs];
  const setlist: any[] = [];
  let seq = 1;

  const prisma: any = {
    cancionRecord: {
      findMany: vi.fn(async () => [...songs]),
      findFirst: vi.fn(async ({ where }: any) => {
        return (
          songs.find(
            (s) =>
              s.id === where.id &&
              s.iglesiaId === where.iglesiaId &&
              s.activa === true
          ) ?? null
        );
      }),
      create: vi.fn(async ({ data }: any) => {
        const created = {
          id: `c-${seq++}`,
          activa: true,
          creadoEn: new Date("2026-12-31T00:00:00Z"),
          actualizadoEn: new Date("2026-12-31T00:00:00Z"),
          ...data
        };
        songs.push(created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = songs.findIndex((s) => s.id === where.id);
        songs[idx] = { ...songs[idx], ...data, actualizadoEn: new Date() };
        return songs[idx];
      })
    },
    personaRecord: {
      findUnique: vi.fn(async () => ({ eliminado: false, enDisciplina: false }))
    },
    asignacionMinisterioRecord: {
      findFirst: vi.fn(async () => null)
    },
    reunionAgendaRecord: {
      findFirst: vi.fn(async ({ where }: any) =>
        where.id === "reu-mat-1" && where.iglesiaId === "iglesia-1"
          ? { id: "reu-mat-1" }
          : null
      )
    },
    reunionCancionRecord: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where.id) {
          return setlist.find((r) => r.id === where.id) ?? null;
        }
        const deReu = setlist
          .filter((r) => r.reunionAgendaId === where.reunionAgendaId)
          .sort((a, b) => b.orden - a.orden);
        return deReu[0] ?? null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const cancion = songs.find((s) => s.id === data.cancionId);
        const row = {
          id: `rc-${seq++}`,
          ...data,
          cancion
        };
        setlist.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const idx = setlist.findIndex((r) => r.id === where.id);
        setlist[idx] = {
          ...setlist[idx],
          ...data,
          cancion: songs.find((s) => s.id === setlist[idx].cancionId)
        };
        return setlist[idx];
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        const item = setlist.find(
          (r) =>
            r.id === where.id && r.reunionAgendaId === where.reunionAgendaId
        );
        if (item) item.orden = data.orden;
        return { count: item ? 1 : 0 };
      }),
      delete: vi.fn(async ({ where }: any) => {
        const idx = setlist.findIndex((r) => r.id === where.id);
        if (idx >= 0) setlist.splice(idx, 1);
      })
    },
    $transaction: vi.fn(async (ops: Array<Promise<any>>) => Promise.all(ops))
  };

  return { prisma, songs, setlist };
}

describe("CancioneroService — Fase 17 (v2.12.0)", () => {
  it("deduplica importarLote por origenExternoId y luego tituloNormalizado sin pisar acordes ni tonalidad", async () => {
    const { prisma, songs } = makePrismaMock([
      {
        id: "exist-1",
        iglesiaId: "iglesia-1",
        origenExternoId: "hol-100",
        titulo: "A Ti el Alfa y la Omega",
        tituloNormalizado: "a ti el alfa y la omega",
        artista: null,
        autor: null,
        tonalidadBase: "E",
        bpm: null,
        compas: null,
        letraLimpia: "Letra vieja",
        letraConAcordes: "    E   A\nA ti el alfa",
        formatoAcordes: "LINEAS",
        urlYoutube: null,
        urlSpotify: null,
        notas: null,
        etiquetas: ["Adoración"],
        activa: true
      }
    ]);
    const turnosMock: any = { materializarOcurrencia: vi.fn() };
    const auditoriaMock: any = { registrar: vi.fn() };
    const service = new CancioneroService(prisma, turnosMock, {} as any, auditoriaMock);

    // COMPLETAR_VACIOS completa artista/etiquetas pero NO pisa letraConAcordes, tonalidadBase ni letraLimpia existente
    const res1 = await service.importarLote(makeUser(), {
      modoDuplicados: "COMPLETAR_VACIOS",
      canciones: [
        {
          origenExternoId: "hol-100",
          titulo: "A Ti el Alfa y la Omega",
          artista: "Marcos Witt",
          tonalidadBase: "G",
          letraLimpia: "Letra nueva",
          letraConAcordes: "OTROS ACORDES",
          formatoAcordes: "LINEAS",
          etiquetas: ["Clásica"]
        },
        {
          origenExternoId: "hol-200",
          titulo: "Cuán Grande Es Él",
          letraLimpia: "Señor mi Dios",
          formatoAcordes: "LINEAS",
          etiquetas: ["Himno"]
        }
      ]
    });

    expect(res1.creadas).toBe(1);
    expect(res1.actualizadas).toBe(1);
    const alfa1 = songs.find((s) => s.id === "exist-1")!;
    expect(alfa1.artista).toBe("Marcos Witt");
    expect(alfa1.tonalidadBase).toBe("E");
    expect(alfa1.letraConAcordes).toBe("    E   A\nA ti el alfa");
    expect(alfa1.letraLimpia).toBe("Letra vieja");
    expect(alfa1.etiquetas).toEqual(["Adoración", "Clásica"]);

    // ACTUALIZAR_LETRA cruza por tituloNormalizado, actualiza letraLimpia pero preserva acordes y tonalidad
    const res2 = await service.importarLote(makeUser(), {
      modoDuplicados: "ACTUALIZAR_LETRA",
      canciones: [
        {
          origenExternoId: null,
          titulo: "a ti el alfa y la omega",
          tonalidadBase: "D",
          letraLimpia: "Letra oficial corregida",
          letraConAcordes: "NO DEBE PISAR",
          formatoAcordes: "LINEAS",
          etiquetas: []
        }
      ]
    });

    expect(res2.actualizadas).toBe(1);
    const alfa2 = songs.find((s) => s.id === "exist-1")!;
    expect(alfa2.letraLimpia).toBe("Letra oficial corregida");
    expect(alfa2.tonalidadBase).toBe("E");
    expect(alfa2.letraConAcordes).toBe("    E   A\nA ti el alfa");
  });

  it("aplica RBAC estricto: 403 para SOLO_CAMPAMENTO y SERVIDOR no delegado; permite SERVIDOR delegado", async () => {
    // SOLO_CAMPAMENTO bloqueado por IglesiaActivaGuard
    const guard = new IglesiaActivaGuard();
    const ctxSoloCampamento: any = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: makeUser({
            estadoVinculacion: EstadoVinculacion.SOLO_CAMPAMENTO
          })
        })
      })
    };
    expect(() => guard.canActivate(ctxSoloCampamento)).toThrow(ForbiddenException);

    // SERVIDOR sin delegación recibe 403 al intentar crear canción
    const { prisma } = makePrismaMock();
    const service = new CancioneroService(
      prisma,
      { materializarOcurrencia: vi.fn() } as any,
      {} as any
    );

    const servidor = makeUser({
      rol: RolSistema.SERVIDOR,
      esAncianoOPastor: false
    });
    await expect(
      service.crear(servidor, {
        titulo: "Prueba RBAC",
        letraLimpia: "Hola",
        formatoAcordes: "LINEAS",
        etiquetas: []
      })
    ).rejects.toThrow(ForbiddenException);

    // SERVIDOR con puedeGestionarTurnos = true puede crear
    prisma.asignacionMinisterioRecord.findFirst.mockResolvedValueOnce({
      id: "asig-1"
    });
    const creada = await service.crear(servidor, {
      titulo: "Permitida por delegación",
      letraLimpia: "Letra",
      formatoAcordes: "LINEAS",
      etiquetas: []
    });
    expect(creada.titulo).toBe("Permitida por delegación");
  });

  it("materializa perezosamente una ocurrencia fija al agregar canción y persiste tonalidadFecha y reorden", async () => {
    const { prisma, setlist } = makePrismaMock([
      {
        id: "song-1",
        iglesiaId: "iglesia-1",
        titulo: "Santo",
        artista: null,
        tonalidadBase: "G",
        bpm: 72,
        compas: "4/4",
        formatoAcordes: "LINEAS",
        letraConAcordes: "G C",
        urlYoutube: null,
        urlSpotify: null,
        etiquetas: [],
        activa: true
      },
      {
        id: "song-2",
        iglesiaId: "iglesia-1",
        titulo: "Digno",
        artista: null,
        tonalidadBase: "D",
        bpm: 68,
        compas: "4/4",
        formatoAcordes: "LINEAS",
        letraConAcordes: null,
        urlYoutube: null,
        urlSpotify: null,
        etiquetas: [],
        activa: true
      }
    ]);

    const materializarOcurrencia = vi.fn(async () => ({
      id: "reu-mat-1",
      creada: true
    }));
    const service = new CancioneroService(
      prisma,
      { materializarOcurrencia } as any,
      {} as any
    );

    const added1 = await service.agregarCancionAOcurrencia(makeUser(), {
      cancionId: "song-1",
      cronogramaId: "cron-domingo",
      fecha: "2027-01-03",
      tonalidadFecha: "A",
      notasEquipo: "Subir un tono para el domingo"
    });

    expect(materializarOcurrencia).toHaveBeenCalledWith(
      expect.anything(),
      "cron-domingo",
      "2027-01-03"
    );
    expect(added1.reunionAgendaId).toBe("reu-mat-1");
    expect(added1.item.tonalidadFecha).toBe("A");
    expect(added1.item.orden).toBe(0);

    const added2 = await service.agregarCancionAReunion(
      makeUser(),
      "reu-mat-1",
      { cancionId: "song-2" }
    );
    expect(added2.item.orden).toBe(1);

    await service.reordenarSetlist(makeUser(), "reu-mat-1", [
      added2.item.id,
      added1.item.id
    ]);
    expect(setlist.find((r) => r.id === added2.item.id)!.orden).toBe(0);
    expect(setlist.find((r) => r.id === added1.item.id)!.orden).toBe(1);
  });

  it("prioriza coincidencias en Título > Artista/Autor > Letra y devuelve extractoCoincidencia (v2.16.0)", async () => {
    const canciones = [
      {
        id: "c-letra",
        iglesiaId: "iglesia-1",
        titulo: "Cántico de Fe",
        tituloNormalizado: "cantico de fe",
        artista: "Banda Local",
        autor: null,
        tonalidadBase: "G",
        bpm: 70,
        compas: "4/4",
        formatoAcordes: "LINEAS",
        letraLimpia: "En medio de la tormenta clamamos gracia sublime sobre nosotros",
        letraConAcordes: null,
        urlYoutube: null,
        urlSpotify: null,
        etiquetas: [],
        activa: true,
        actualizadoEn: new Date("2027-01-01T00:00:00Z"),
        usosEnReunion: []
      },
      {
        id: "c-artista",
        iglesiaId: "iglesia-1",
        titulo: "Alabad al Rey",
        tituloNormalizado: "alabad al rey",
        artista: "Gracia Worship",
        autor: null,
        tonalidadBase: "D",
        bpm: 80,
        compas: "4/4",
        formatoAcordes: "LINEAS",
        letraLimpia: "Honor y gloria por siempre",
        letraConAcordes: null,
        urlYoutube: null,
        urlSpotify: null,
        etiquetas: [],
        activa: true,
        actualizadoEn: new Date("2027-01-01T00:00:00Z"),
        usosEnReunion: []
      },
      {
        id: "c-titulo",
        iglesiaId: "iglesia-1",
        titulo: "Sublime Gracia",
        tituloNormalizado: "sublime gracia",
        artista: "Tradicional",
        autor: null,
        tonalidadBase: "E",
        bpm: 64,
        compas: "3/4",
        formatoAcordes: "LINEAS",
        letraLimpia: "Sublime gracia del Señor",
        letraConAcordes: null,
        urlYoutube: null,
        urlSpotify: null,
        etiquetas: [],
        activa: true,
        actualizadoEn: new Date("2027-01-01T00:00:00Z"),
        usosEnReunion: []
      }
    ];

    const prismaMock: any = {
      $queryRaw: vi.fn(async () => {
        throw new Error("no pg_trgm in unit test");
      }),
      cancionRecord: {
        findMany: vi.fn(async ({ where }: any) => {
          if (where?.id?.in) {
            return canciones.filter((c) => where.id.in.includes(c.id));
          }
          return canciones;
        }),
        count: vi.fn(async ({ where }: any) =>
          where?.id?.in
            ? canciones.filter((c) => where.id.in.includes(c.id)).length
            : 0
        )
      }
    };

    const service = new CancioneroService(
      prismaMock,
      { materializarOcurrencia: vi.fn() } as any,
      {} as any
    );

    const res = await service.listarCanciones(makeUser(), { q: "gracia" });
    expect(res.items.map((i) => i.id)).toEqual([
      "c-titulo",
      "c-artista",
      "c-letra"
    ]);
    expect(res.items[0]?.coincidenciaEn).toBe("TITULO");
    expect(res.items[1]?.coincidenciaEn).toBe("ARTISTA");
    expect(res.items[2]?.coincidenciaEn).toBe("LETRA");
    expect(res.items[2]?.extractoCoincidencia).toContain("gracia sublime");
  });
});
