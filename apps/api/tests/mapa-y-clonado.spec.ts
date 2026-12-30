import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import {
  ClonarEstructuraCampamentoUseCase,
  ICampamentoMapaStoragePort,
  ICampamentosBackendUnitOfWork,
  ICampamentosStorePort,
  MapaPredioCampamentoUseCases
} from "@sami/application";
import { RolSistema } from "@sami/contracts";
import { Campamento, EstadoCampamento, MontoMonetario } from "@sami/domain";
import {
  CampamentoAccesoGuard,
  ROLES_CAMPAMENTO_KEY
} from "../src/infrastructure/auth/campamento-acceso.guard";
import {
  MAX_MAPA_IMAGEN_BYTES,
  validarArchivoImagenMapa
} from "../src/infrastructure/campamentos/campamento-mapa-storage.adapter";
import { CampamentosMapaController } from "../src/presentation/campamentos/campamentos-mapa.controller";

function makeExecutionContext(
  req: Record<string, unknown>,
  handler?: unknown,
  cls?: unknown
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler ?? (() => undefined),
    getClass: () => cls ?? class Dummy {}
  } as unknown as ExecutionContext;
}

describe("Pasada A v2.6.0 — Mapa del Predio y Clonar Estructura", () => {
  it("RBAC en mapa: COCINA puede leer (GET) pero recibe 403 al crear/editar pines; ADMIN_CAMPAMENTO puede crear (POST)", async () => {
    const prisma = {
      campamento: {
        findUnique: vi.fn(async () => ({ id: "camp-1", iglesiaId: "ig-1" }))
      },
      equipoCampamento: {
        findUnique: vi.fn(
          async ({
            where
          }: {
            where: {
              campamentoId_usuarioId: {
                campamentoId: string;
                usuarioId: string;
              };
            };
          }) => {
            if (where.campamentoId_usuarioId.usuarioId === "cocina-1") {
              return { activo: true, rolCampamento: "COCINA" };
            }
            if (where.campamentoId_usuarioId.usuarioId === "admin-camp-1") {
              return { activo: true, rolCampamento: "ADMIN_CAMPAMENTO" };
            }
            return null;
          }
        )
      }
    };

    const reflector = new Reflector();
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);

    // 1. GET /mapa no tiene @RolesCampamento => COCINA pasa
    const getHandler = CampamentosMapaController.prototype.obtener;
    await expect(
      guard.canActivate(
        makeExecutionContext(
          {
            user: {
              userId: "cocina-1",
              rol: RolSistema.MIEMBRO,
              iglesiaId: "ig-1",
              estadoVinculacion: "SOLO_CAMPAMENTO",
              esSuperAdmin: false
            },
            params: { campamentoId: "camp-1" }
          },
          getHandler,
          CampamentosMapaController
        )
      )
    ).resolves.toBe(true);

    // 2. POST /mapa/pines exige ADMIN_CAMPAMENTO o LOGISTICA => COCINA recibe 403
    const postPinHandler = CampamentosMapaController.prototype.crearPin;
    const rolesPost = reflector.get<string[]>(
      ROLES_CAMPAMENTO_KEY,
      postPinHandler
    );
    expect(rolesPost).toEqual(["ADMIN_CAMPAMENTO", "LOGISTICA"]);

    await expect(
      guard.canActivate(
        makeExecutionContext(
          {
            user: {
              userId: "cocina-1",
              rol: RolSistema.MIEMBRO,
              iglesiaId: "ig-1",
              estadoVinculacion: "SOLO_CAMPAMENTO",
              esSuperAdmin: false
            },
            params: { campamentoId: "camp-1" }
          },
          postPinHandler,
          CampamentosMapaController
        )
      )
    ).rejects.toThrow(ForbiddenException);

    // 3. ADMIN_CAMPAMENTO sí pasa y puede crear el pin
    await expect(
      guard.canActivate(
        makeExecutionContext(
          {
            user: {
              userId: "admin-camp-1",
              rol: RolSistema.MIEMBRO,
              iglesiaId: "ig-1",
              estadoVinculacion: "SOLO_CAMPAMENTO",
              esSuperAdmin: false
            },
            params: { campamentoId: "camp-1" }
          },
          postPinHandler,
          CampamentosMapaController
        )
      )
    ).resolves.toBe(true);
  });

  it("valida imágenes por magic bytes: acepta PNG/JPEG/WebP y rechaza SVG, HTML, falsos y > 8 MB", () => {
    const pngBuf = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
    ]);
    expect(
      validarArchivoImagenMapa({
        originalname: "plano.png",
        mimetype: "image/png",
        size: pngBuf.length,
        buffer: pngBuf
      })
    ).toMatchObject({ contentType: "image/png", extension: "png" });

    const jpgBuf = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01
    ]);
    expect(
      validarArchivoImagenMapa({
        originalname: "plano.jpg",
        mimetype: "image/jpeg",
        size: jpgBuf.length,
        buffer: jpgBuf
      })
    ).toMatchObject({ contentType: "image/jpeg", extension: "jpg" });

    const webpBuf = Buffer.concat([
      Buffer.from("RIFF", "ascii"),
      Buffer.from([0x00, 0x00, 0x00, 0x00]),
      Buffer.from("WEBP", "ascii"),
      Buffer.from([0x56, 0x50, 0x38, 0x20])
    ]);
    expect(
      validarArchivoImagenMapa({
        originalname: "plano.webp",
        mimetype: "image/webp",
        size: webpBuf.length,
        buffer: webpBuf
      })
    ).toMatchObject({ contentType: "image/webp", extension: "webp" });

    const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(() =>
      validarArchivoImagenMapa({
        originalname: "malicioso.png",
        mimetype: "image/png",
        size: svgBuf.length,
        buffer: svgBuf
      })
    ).toThrow(BadRequestException);

    const fakeBuf = Buffer.from("not-an-image-at-all-123456");
    expect(() =>
      validarArchivoImagenMapa({
        originalname: "fake.jpg",
        mimetype: "image/jpeg",
        size: fakeBuf.length,
        buffer: fakeBuf
      })
    ).toThrow(BadRequestException);

    expect(() =>
      validarArchivoImagenMapa({
        originalname: "gigante.png",
        mimetype: "image/png",
        size: MAX_MAPA_IMAGEN_BYTES + 1,
        buffer: pngBuf
      })
    ).toThrow(BadRequestException);
  });

  it("clonar estructura remapea grupoId en pines, copia tarifas/grupos/actividades y garantiza 0 inscriptos, 0 pagos y 0 movimientos", async () => {
    const origen = new Campamento({
      id: "camp-orig",
      iglesiaId: "ig-1",
      nombre: "Campa ADOS 2026",
      lugar: "La Bolsa",
      fechaInicio: "2026-01-10",
      fechaFin: "2026-01-14",
      costoBase: MontoMonetario.desdeDecimal(100000),
      costoProfe: MontoMonetario.desdeDecimal(50000),
      estado: EstadoCampamento.FINALIZADO
    });

    const campamentos = new Map<string, Campamento>([[origen.id, origen]]);
    const clonadoDesde = new Map<string, string>();
    const gruposPorCamp = new Map<
      string,
      Array<{
        id: string;
        campamentoId: string;
        nombre: string;
        tipo: string;
        capacidad: number | null;
        restriccionSexo: string | null;
        color: string | null;
        descripcion: string;
        integrantesIds: string[];
      }>
    >([
      [
        origen.id,
        [
          {
            id: "old-hab-1",
            campamentoId: origen.id,
            nombre: "Cabaña Pinos",
            tipo: "HABITACION",
            capacidad: 10,
            restriccionSexo: "F",
            color: "#2D6A4F",
            descripcion: "",
            integrantesIds: ["insc-1", "insc-2"]
          }
        ]
      ]
    ]);
    const pinesPorCamp = new Map<
      string,
      Array<{
        id: string;
        campamentoId: string;
        tipo: "HABITACION" | "BOTIQUIN" | "PERSONALIZADO";
        grupoId: string | null;
        titulo: string;
        nota: string | null;
        iconoPersonalizado: string | null;
        colorHex: string | null;
        xPct: number;
        yPct: number;
      }>
    >([
      [
        origen.id,
        [
          {
            id: "pin-o-1",
            campamentoId: origen.id,
            tipo: "HABITACION",
            grupoId: "old-hab-1",
            titulo: "Cabaña Pinos",
            nota: null,
            iconoPersonalizado: null,
            colorHex: null,
            xPct: 30,
            yPct: 40
          },
          {
            id: "pin-o-2",
            campamentoId: origen.id,
            tipo: "BOTIQUIN",
            grupoId: null,
            titulo: "Botiquín",
            nota: "24hs",
            iconoPersonalizado: null,
            colorHex: null,
            xPct: 70,
            yPct: 20
          },
          {
            id: "pin-o-3",
            campamentoId: origen.id,
            tipo: "PERSONALIZADO",
            grupoId: null,
            titulo: "Generador",
            nota: "Tablero principal",
            iconoPersonalizado: "Zap",
            colorHex: "#D97706",
            xPct: 82,
            yPct: 68
          }
        ]
      ]
    ]);
    const lienzoPorCamp = new Map<
      string,
      {
        mapaModo: "IMAGEN" | "LIENZO";
        mapaElementos: Array<Record<string, unknown>>;
        mapaConfig: Record<string, unknown> | null;
      }
    >([
      [
        origen.id,
        {
          mapaModo: "LIENZO",
          mapaElementos: [
            {
              id: "el-1",
              tipo: "salon_sum",
              xPct: 20,
              yPct: 25,
              widthPct: 22,
              heightPct: 16,
              rotacion: 0,
              etiqueta: "SUM Principal",
              zIndex: 1
            }
          ],
          mapaConfig: { gridSize: 20, mostrarGrilla: true, colorFondo: "#DCE5D2" }
        }
      ]
    ]);
    const tarifasPorCamp = new Map([
      [
        origen.id,
        [
          {
            id: "t-1",
            campamentoId: origen.id,
            nombre: "Hermanos",
            descripcion: "Descuento",
            monto: 85000,
            activa: true
          }
        ]
      ]
    ]);
    const categoriasPorCamp = new Map([
      [
        origen.id,
        [
          {
            id: "old-cat-1",
            campamentoId: origen.id,
            nombre: "Reunión General",
            color: "#2D6A4F",
            icono: "sparkles",
            orden: 1
          }
        ]
      ]
    ]);
    const actividadesPorCamp = new Map([
      [
        origen.id,
        [
          {
            id: "old-act-1",
            campamentoId: origen.id,
            categoriaId: "old-cat-1",
            titulo: "Fogón",
            descripcion: "",
            lugar: "Patio",
            fecha: "2026-01-12",
            horaInicio: "21:00",
            horaFin: "23:00",
            responsable: null
          }
        ]
      ]
    ]);

    let seq = 1;
    const crearInscripcionSpy = vi.fn();
    const crearPagoSpy = vi.fn();
    const crearMovSpy = vi.fn();

    const store = {
      obtenerCampamentoDominio: async (id: string) => campamentos.get(id) ?? null,
      obtenerCampamentoDto: async (id: string) => {
        const c = campamentos.get(id);
        if (!c) return null;
        return {
          id: c.id,
          iglesiaId: c.iglesiaId,
          ministerioId: c.ministerioId,
          reunionAgendaId: c.reunionAgendaId,
          nombre: c.nombre,
          descripcion: c.descripcion,
          lugar: c.lugar,
          ubicacionUrl: c.ubicacionUrl,
          coordenadas: c.coordenadas,
          esGeneralIglesia: c.esGeneralIglesia,
          sincronizarAgendaSami: c.sincronizarAgendaSami,
          emergenciaInfo: c.emergenciaInfo,
          fechaInicio: c.fechaInicio,
          fechaFin: c.fechaFin,
          horaInicio: c.horaInicio,
          horaFin: c.horaFin,
          costoBase: c.costoBase.aDecimal(),
          costoProfe: c.costoProfe.aDecimal(),
          estado: c.estado,
          permitirSolapamientoCronograma: c.permitirSolapamientoCronograma,
          hitosCronogramaPorDia: c.hitosCronogramaPorDia,
          clonadoDesdeCampamentoId: clonadoDesde.get(c.id) ?? null,
          legacySaacId: null,
          creadoEn: c.creadoEn.toISOString(),
          actualizadoEn: c.creadoEn.toISOString()
        };
      },
      crearCampamento: async (c: Campamento) => {
        campamentos.set(c.id, c);
      },
      marcarClonadoDesde: async (id: string, from: string) => {
        clonadoDesde.set(id, from);
      },
      listarGrupos: async (id: string) => gruposPorCamp.get(id) ?? [],
      crearGrupo: async (campId: string, d: Record<string, unknown>) => {
        const nuevo = {
          id: `new-hab-${seq++}`,
          campamentoId: campId,
          nombre: String(d.nombre),
          tipo: String(d.tipo),
          capacidad: (d.capacidad as number | null) ?? null,
          restriccionSexo: (d.restriccionSexo as string | null) ?? null,
          color: (d.color as string | null) ?? null,
          descripcion: String(d.descripcion ?? ""),
          integrantesIds: []
        };
        gruposPorCamp.set(campId, [...(gruposPorCamp.get(campId) ?? []), nuevo]);
        return nuevo;
      },
      obtenerMapaPredio: async (id: string) => {
        const lienzo = lienzoPorCamp.get(id) ?? {
          mapaModo: "IMAGEN" as const,
          mapaElementos: [],
          mapaConfig: null
        };
        return {
          mapaModo: lienzo.mapaModo,
          mapaPredioUrl: id === origen.id ? "https://cdn/orig.png" : null,
          mapaPredioPath: id === origen.id ? "bucket:campamentos/orig.png" : null,
          mapaPredioActualizadoEn: null,
          mapaElementos: lienzo.mapaElementos,
          mapaConfig: lienzo.mapaConfig,
          pines: (pinesPorCamp.get(id) ?? []).map((p) => ({
            ...p,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            habitacion: null
          }))
        };
      },
      actualizarMapaImagen: async () => undefined,
      actualizarMapaLienzo: async (
        id: string,
        datos: {
          mapaModo?: "IMAGEN" | "LIENZO";
          mapaElementos?: Array<Record<string, unknown>>;
          mapaConfig?: Record<string, unknown> | null;
        }
      ) => {
        const prev = lienzoPorCamp.get(id) ?? {
          mapaModo: "IMAGEN" as const,
          mapaElementos: [],
          mapaConfig: null
        };
        lienzoPorCamp.set(id, {
          mapaModo: datos.mapaModo ?? prev.mapaModo,
          mapaElementos: datos.mapaElementos ?? prev.mapaElementos,
          mapaConfig: datos.mapaConfig !== undefined ? datos.mapaConfig : prev.mapaConfig
        });
      },
      crearPinMapa: async (
        campId: string,
        d: {
          tipo: "HABITACION" | "BOTIQUIN" | "PERSONALIZADO";
          grupoId: string | null;
          titulo: string;
          nota: string | null;
          iconoPersonalizado?: string | null;
          colorHex?: string | null;
          xPct: number;
          yPct: number;
        }
      ) => {
        const nuevo = {
          id: `new-pin-${seq++}`,
          campamentoId: campId,
          ...d,
          iconoPersonalizado: d.iconoPersonalizado ?? null,
          colorHex: d.colorHex ?? null
        };
        pinesPorCamp.set(campId, [...(pinesPorCamp.get(campId) ?? []), nuevo]);
        return {
          ...nuevo,
          createdAt: "2027-01-01T00:00:00.000Z",
          updatedAt: "2027-01-01T00:00:00.000Z",
          habitacion: null
        };
      },
      listarTarifasDiferenciadas: async (id: string) =>
        tarifasPorCamp.get(id) ?? [],
      crearTarifaDiferenciada: async (
        campId: string,
        d: { nombre: string; descripcion?: string | null; monto: number; activa: boolean }
      ) => {
        const t = {
          id: `new-tar-${seq++}`,
          campamentoId: campId,
          nombre: d.nombre,
          descripcion: d.descripcion ?? null,
          monto: d.monto,
          activa: d.activa
        };
        tarifasPorCamp.set(campId, [...(tarifasPorCamp.get(campId) ?? []), t]);
        return t;
      },
      listarCategoriasCronograma: async (id: string) =>
        categoriasPorCamp.get(id) ?? [],
      crearCategoriaCronograma: async (
        campId: string,
        d: { nombre: string; color: string; icono?: string; orden: number }
      ) => {
        const c = {
          id: `new-cat-${seq++}`,
          campamentoId: campId,
          nombre: d.nombre,
          color: d.color,
          icono: d.icono ?? null,
          orden: d.orden
        };
        categoriasPorCamp.set(campId, [
          ...(categoriasPorCamp.get(campId) ?? []),
          c
        ]);
        return c;
      },
      listarActividadesCronograma: async (id: string) =>
        actividadesPorCamp.get(id) ?? [],
      crearActividadCronograma: async (
        campId: string,
        d: {
          categoriaId?: string | null;
          titulo: string;
          descripcion?: string;
          lugar?: string;
          fecha: string;
          horaInicio: string;
          horaFin: string;
          responsable?: string | null;
        }
      ) => {
        const a = {
          id: `new-act-${seq++}`,
          campamentoId: campId,
          categoriaId: d.categoriaId ?? null,
          titulo: d.titulo,
          descripcion: d.descripcion ?? "",
          lugar: d.lugar ?? "",
          fecha: d.fecha,
          horaInicio: d.horaInicio,
          horaFin: d.horaFin,
          responsable: d.responsable ?? null
        };
        actividadesPorCamp.set(campId, [
          ...(actividadesPorCamp.get(campId) ?? []),
          a
        ]);
        return a;
      },
      listarEquipo: async () => [],
      crearInscripcionYPersonaOpcional: crearInscripcionSpy,
      crearPago: crearPagoSpy,
      crearMovimiento: crearMovSpy
    } as unknown as ICampamentosStorePort;

    const uow: ICampamentosBackendUnitOfWork = {
      ejecutarEnTransaccion: (work) =>
        work({
          store,
          agendaSync: {
            sincronizarActividadEspecial: async () => "reunion-1",
            desvincularOCancelar: async () => undefined
          }
        })
    };

    const storage: ICampamentoMapaStoragePort = {
      subirImagenMapa: async () => ({ url: "", path: "" }),
      eliminarImagenMapa: async () => undefined,
      copiarImagenMapa: vi.fn(async ({ destinoCampamentoId }) => ({
        url: `https://cdn/${destinoCampamentoId}/mapa.png`,
        path: `bucket:campamentos/${destinoCampamentoId}/mapa.png`
      }))
    };

    const useCase = new ClonarEstructuraCampamentoUseCase(uow, storage);
    const res = await useCase.ejecutar({
      campamentoOrigenId: origen.id,
      actorUsuarioId: "admin-1",
      datos: {
        nombre: "Campa ADOS 2027",
        descripcion: "",
        lugar: "",
        esGeneralIglesia: true,
        sincronizarAgendaSami: false,
        fechaInicio: "2027-01-15",
        fechaFin: "2027-01-19",
        costoBase: 120000,
        costoProfe: 60000,
        permitirSolapamientoCronograma: true,
        opcionesClonado: {
          clonarGrupos: true,
          clonarMapaYPines: true,
          clonarTarifasDiferenciadas: true,
          clonarCronogramaCategorias: true,
          clonarCronogramaActividades: true,
          clonarStaff: false
        }
      }
    });

    expect(res.campamento.clonadoDesdeCampamentoId).toBe(origen.id);
    expect(res.resumen).toEqual({
      gruposClonados: 1,
      pinesClonados: 3,
      mapaImagenCopiada: true,
      tarifasClonadas: 1,
      categoriasClonadas: 1,
      actividadesClonadas: 1,
      staffClonado: 0
    });

    const newGrupos = gruposPorCamp.get(res.campamento.id)!;
    const newPines = pinesPorCamp.get(res.campamento.id)!;
    const pinHab = newPines.find((p) => p.tipo === "HABITACION")!;
    const pinCustom = newPines.find((p) => p.tipo === "PERSONALIZADO")!;
    // Remapeo exacto al nuevo grupoId (no al viejo)
    expect(pinHab.grupoId).toBe(newGrupos[0]!.id);
    expect(pinHab.grupoId).not.toBe("old-hab-1");
    // Pin personalizado conserva icono y colorHex
    expect(pinCustom.iconoPersonalizado).toBe("Zap");
    expect(pinCustom.colorHex).toBe("#D97706");
    // Habitaciones vacías
    expect(newGrupos[0]!.integrantesIds).toEqual([]);
    // Fecha de actividad desplazada +5 días respecto al inicio (12 - 10 = +2 => 15 + 2 = 17)
    expect(actividadesPorCamp.get(res.campamento.id)![0]!.fecha).toBe(
      "2027-01-17"
    );
    // Invariante inviolable: 0 inscriptos, 0 pagos, 0 movimientos clonados
    expect(crearInscripcionSpy).not.toHaveBeenCalled();
    expect(crearPagoSpy).not.toHaveBeenCalled();
    expect(crearMovSpy).not.toHaveBeenCalled();

    // Smoke: MapaPredioCampamentoUseCases lee lienzo y pines clonados
    const mapaUc = new MapaPredioCampamentoUseCases(uow, storage);
    const mapaNuevo = await mapaUc.obtenerMapa(res.campamento.id);
    expect(mapaNuevo.pines).toHaveLength(3);
    expect(mapaNuevo.mapaModo).toBe("LIENZO");
    expect(mapaNuevo.mapaElementos).toHaveLength(1);
    expect(mapaNuevo.mapaConfig).toMatchObject({ gridSize: 20, mostrarGrilla: true });

    // Fase 13: PATCH /mapa/lienzo y validación de pines custom (whitelist icono + colorHex)
    const patchLienzoHandler = CampamentosMapaController.prototype.actualizarLienzo;
    expect(
      new Reflector().get<string[]>(ROLES_CAMPAMENTO_KEY, patchLienzoHandler)
    ).toEqual(["ADMIN_CAMPAMENTO", "LOGISTICA"]);

    const lienzoActualizado = await mapaUc.actualizarLienzo({
      campamentoId: res.campamento.id,
      actorUsuarioId: "admin-1",
      datos: {
        mapaModo: "IMAGEN",
        mapaElementos: [
          {
            id: "el-2",
            tipo: "pileta",
            xPct: 50,
            yPct: 50,
            widthPct: 20,
            heightPct: 13,
            rotacion: 90,
            etiqueta: "Pileta",
            zIndex: 2
          }
        ],
        mapaConfig: { gridSize: 10, mostrarGrilla: false }
      }
    });
    expect(lienzoActualizado.mapaModo).toBe("IMAGEN");
    expect(lienzoActualizado.mapaElementos).toHaveLength(1);

    await expect(
      mapaUc.crearPin({
        campamentoId: res.campamento.id,
        actorUsuarioId: "admin-1",
        datos: {
          tipo: "PERSONALIZADO",
          titulo: "Pin inválido icono",
          iconoPersonalizado: "HackIcon" as never,
          colorHex: "#1B4D3E",
          xPct: 10,
          yPct: 10
        }
      })
    ).rejects.toThrow();

    await expect(
      mapaUc.crearPin({
        campamentoId: res.campamento.id,
        actorUsuarioId: "admin-1",
        datos: {
          tipo: "PERSONALIZADO",
          titulo: "Pin inválido color",
          iconoPersonalizado: "Zap",
          colorHex: "red",
          xPct: 10,
          yPct: 10
        }
      })
    ).rejects.toThrow();
  });
});
