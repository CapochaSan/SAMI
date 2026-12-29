import { ExecutionContext, ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { describe, expect, it, vi } from "vitest";
import {
  EquipoInvitacionesCampamentoUseCases,
  FinanzasCampamentoUseCases,
  GestionCampamentosUseCases,
  ICampamentosAgendaSyncPort,
  ICampamentosBackendUnitOfWork,
  ICampamentosStorePort,
  InscripcionDetallePersistida,
  InvitacionExternaPersistida,
  LogisticaCronogramaUseCases,
  MovimientoPersistido,
  PagoPersistido
} from "@sami/application";
import { RolSistema } from "@sami/contracts";
import { Campamento, DomainError, EstadoCampamento, MontoMonetario } from "@sami/domain";
import { AuthController } from "../src/infrastructure/auth/auth.controller";
import {
  CampamentoAccesoGuard,
  ROLES_CAMPAMENTO_KEY
} from "../src/infrastructure/auth/campamento-acceso.guard";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { CampamentosModule } from "../src/infrastructure/campamentos/campamentos.module";
import { CampamentosController } from "../src/presentation/campamentos/campamentos.controller";
import { CampamentosInvitacionesPublicasController } from "../src/presentation/campamentos/campamentos-invitaciones-publicas.controller";

function makeExecutionContext(req: Record<string, unknown>, handler?: unknown, cls?: unknown): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => req }),
    getHandler: () => handler ?? (() => undefined),
    getClass: () => cls ?? class Dummy {}
  } as unknown as ExecutionContext;
}

function makeFakeCampamento(overrides?: Partial<{
  id: string;
  iglesiaId: string;
  estado: EstadoCampamento;
  sincronizarAgendaSami: boolean;
  reunionAgendaId: string | null;
  permitirSolapamientoCronograma: boolean;
  fechaInicio: string;
  fechaFin: string;
}>): Campamento {
  return new Campamento({
    id: overrides?.id ?? "camp-a",
    iglesiaId: overrides?.iglesiaId ?? "iglesia-1",
    nombre: "Campa ADOS 2026",
    fechaInicio: overrides?.fechaInicio ?? "2026-01-10",
    fechaFin: overrides?.fechaFin ?? "2026-01-14",
    costoBase: MontoMonetario.desdeDecimal(100000),
    costoProfe: MontoMonetario.desdeDecimal(50000),
    estado: overrides?.estado ?? EstadoCampamento.ACTIVO,
    sincronizarAgendaSami: overrides?.sincronizarAgendaSami ?? false,
    reunionAgendaId: overrides?.reunionAgendaId ?? null,
    permitirSolapamientoCronograma: overrides?.permitirSolapamientoCronograma ?? true
  });
}

function createMemoryUow(initial?: {
  campamento?: Campamento;
  inscripciones?: InscripcionDetallePersistida[];
  pagos?: PagoPersistido[];
  movimientos?: MovimientoPersistido[];
  invitacion?: InvitacionExternaPersistida;
  usuarioPorEmail?: { id: string; email: string } | null;
}) {
  let campamento = initial?.campamento ?? makeFakeCampamento();
  const inscripciones = [...(initial?.inscripciones ?? [])];
  const pagos = [...(initial?.pagos ?? [])];
  const movimientos = [...(initial?.movimientos ?? [])];
  const actividades: Array<{
    id: string;
    campamentoId: string;
    categoriaId: string | null;
    titulo: string;
    descripcion: string;
    lugar: string;
    fecha: string;
    horaInicio: string;
    horaFin: string;
    responsable: string | null;
    legacySaacId: number | null;
  }> = [];

  const syncCalls: Array<{ action: "sync" | "cancel" | "unlink"; id?: string }> = [];

  const toDto = (c: Campamento) => ({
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
    legacySaacId: c.legacySaacId,
    creadoEn: c.creadoEn.toISOString(),
    actualizadoEn: c.creadoEn.toISOString()
  });

  const agendaSync: ICampamentosAgendaSyncPort = {
    async sincronizarActividadEspecial({ campamento: c }) {
      const id = c.reunionAgendaId ?? "reunion-agenda-1";
      syncCalls.push({ action: "sync", id });
      return id;
    },
    async desvincularOCancelar({ reunionAgendaId, cancelar }) {
      syncCalls.push({ action: cancelar ? "cancel" : "unlink", id: reunionAgendaId });
    }
  };

  const store = {
    obtenerCampamentoDominio: async (id: string) =>
      id === campamento.id ? campamento : null,
    obtenerCampamentoDto: async (id: string) =>
      id === campamento.id ? toDto(campamento) : null,
    crearCampamento: async (c: Campamento) => {
      campamento = c;
      return toDto(c);
    },
    actualizarCampamento: async (c: Campamento) => {
      campamento = c;
      return toDto(c);
    },
    eliminarCampamento: async () => undefined,
    listarInscripcionesDetalle: async () => inscripciones,
    listarPagos: async () => pagos,
    listarMovimientos: async () => movimientos,
    listarPlanesCuotas: async () => [],
    listarTarifasDiferenciadas: async () => [],
    crearMovimiento: async (params: {
      campamentoId: string;
      datos: {
        tipo: "VENTA" | "OFRENDA" | "EGRESO" | "AJUSTE";
        categoria?: string | null;
        descripcion: string;
        monto: number;
      };
      registradoPorUsuarioId: string;
    }) => {
      const mov = {
        id: `mov-${movimientos.length + 1}`,
        campamentoId: params.campamentoId,
        inscripcionId: null,
        tipo: params.datos.tipo,
        categoria: params.datos.categoria ?? null,
        descripcion: params.datos.descripcion,
        monto: params.datos.monto.toFixed(2),
        fecha: "2026-01-11",
        medioPago: "EFECTIVO",
        registradoPorUsuarioId: params.registradoPorUsuarioId,
        legacyTabla: null,
        legacySaacId: null
      };
      movimientos.push(mov);
      return { ...mov, monto: params.datos.monto };
    },
    listarActividadesCronograma: async (_campId: string, fecha?: string) =>
      fecha ? actividades.filter((a) => a.fecha === fecha) : actividades,
    crearActividadCronograma: async (
      campamentoId: string,
      datos: {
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
        id: `act-${actividades.length + 1}`,
        campamentoId,
        categoriaId: datos.categoriaId ?? null,
        titulo: datos.titulo,
        descripcion: datos.descripcion ?? "",
        lugar: datos.lugar ?? "",
        fecha: datos.fecha,
        horaInicio: datos.horaInicio,
        horaFin: datos.horaFin,
        responsable: datos.responsable ?? null,
        legacySaacId: null
      };
      actividades.push(a);
      return a;
    },
    obtenerInvitacionPorToken: async (token: string) =>
      initial?.invitacion && initial.invitacion.token === token
        ? initial.invitacion
        : null,
    buscarUsuarioPorEmail: async () => initial?.usuarioPorEmail ?? null,
    aceptarInvitacionYRegistrarStaff: async (params: {
      email: string;
      iglesiaId: string;
      usuarioExistenteId?: string | null;
    }) => ({
      usuarioId: params.usuarioExistenteId ?? "nuevo-solo-camp",
      email: params.email,
      rol: params.usuarioExistenteId ? RolSistema.LIDER_MINISTERIO : RolSistema.MIEMBRO,
      personaId: null,
      iglesiaId: params.iglesiaId,
      estadoVinculacion: params.usuarioExistenteId
        ? "ACTIVO_EN_IGLESIA"
        : "SOLO_CAMPAMENTO",
      esSuperAdmin: false
    })
  } as unknown as ICampamentosStorePort;

  const uow: ICampamentosBackendUnitOfWork = {
    ejecutarEnTransaccion: (work) => work({ store, agendaSync })
  };

  return { uow, syncCalls, getCampamento: () => campamento };
}

describe("SAMI v2.0.0 Fase 3 — Campamentos Backend", () => {
  it("registra CampamentosInvitacionesPublicasController antes que CampamentosController", () => {
    const controllers: unknown[] = Reflect.getMetadata(
      "controllers",
      CampamentosModule
    );
    const idxPublic = controllers.indexOf(CampamentosInvitacionesPublicasController);
    const idxMain = controllers.indexOf(CampamentosController);
    expect(idxPublic).toBeGreaterThanOrEqual(0);
    expect(idxMain).toBeGreaterThan(idxPublic);
  });

  it("bloquea con 403 a usuarios SOLO_CAMPAMENTO en el Core de SAMI (IglesiaActivaGuard)", () => {
    const guard = new IglesiaActivaGuard();
    const ctx = makeExecutionContext({
      user: {
        userId: "ext-1",
        rol: RolSistema.MIEMBRO,
        iglesiaId: "iglesia-1",
        estadoVinculacion: "SOLO_CAMPAMENTO",
        esSuperAdmin: false
      }
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it("aplica anti-IDOR y matriz de roles en CampamentoAccesoGuard (COCINA, MEDICO, TESORERO)", async () => {
    const prisma = {
      campamento: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
          where.id === "camp-a" ? { id: "camp-a", iglesiaId: "iglesia-1" } : null
        )
      },
      equipoCampamento: {
        findUnique: vi.fn(
          async ({
            where
          }: {
            where: { campamentoId_usuarioId: { campamentoId: string; usuarioId: string } };
          }) => {
            if (
              where.campamentoId_usuarioId.campamentoId === "camp-a" &&
              where.campamentoId_usuarioId.usuarioId === "cocinero-1"
            ) {
              return { activo: true, rolCampamento: "COCINA" };
            }
            if (
              where.campamentoId_usuarioId.campamentoId === "camp-a" &&
              where.campamentoId_usuarioId.usuarioId === "medico-1"
            ) {
              return { activo: true, rolCampamento: "MEDICO" };
            }
            return null;
          }
        )
      }
    };

    const reflector = new Reflector();
    const guard = new CampamentoAccesoGuard(reflector, prisma as never);

    // Usuario asignado a camp-a NO accede a camp-b (anti-IDOR)
    await expect(
      guard.canActivate(
        makeExecutionContext({
          user: {
            userId: "cocinero-1",
            rol: RolSistema.MIEMBRO,
            iglesiaId: "iglesia-1",
            estadoVinculacion: "SOLO_CAMPAMENTO",
            esSuperAdmin: false
          },
          params: { campamentoId: "camp-b" }
        })
      )
    ).rejects.toThrow(ForbiddenException);

    // COCINA no puede acceder a endpoint exclusivo TESORERO
    vi.spyOn(reflector, "getAllAndOverride").mockImplementation((key) =>
      key === ROLES_CAMPAMENTO_KEY ? ["ADMIN_CAMPAMENTO", "TESORERO"] : undefined
    );
    await expect(
      guard.canActivate(
        makeExecutionContext({
          user: {
            userId: "cocinero-1",
            rol: RolSistema.MIEMBRO,
            iglesiaId: "iglesia-1",
            estadoVinculacion: "SOLO_CAMPAMENTO",
            esSuperAdmin: false
          },
          params: { campamentoId: "camp-a" }
        })
      )
    ).rejects.toThrow(ForbiddenException);

    // MEDICO sí accede a endpoint MEDICO
    vi.spyOn(reflector, "getAllAndOverride").mockImplementation((key) =>
      key === ROLES_CAMPAMENTO_KEY ? ["ADMIN_CAMPAMENTO", "MEDICO"] : undefined
    );
    await expect(
      guard.canActivate(
        makeExecutionContext({
          user: {
            userId: "medico-1",
            rol: RolSistema.MIEMBRO,
            iglesiaId: "iglesia-1",
            estadoVinculacion: "SOLO_CAMPAMENTO",
            esSuperAdmin: false
          },
          params: { campamentoId: "camp-a" }
        })
      )
    ).resolves.toBe(true);
  });

  it("calcula el resumen financiero exacto y rechaza subsidio que excede el pozo de ofrendas", async () => {
    const { uow } = createMemoryUow({
      inscripciones: [
        {
          id: "i-1",
          campamentoId: "camp-a",
          personaId: "p-1",
          nombre: "Ana",
          apellido: "Perez",
          dni: "40111222",
          fechaNacimiento: "2008-05-10",
          sexo: "FEMENINO",
          telefono: "3511234567",
          domicilio: null,
          tutorNombre: null,
          telefonoEmergencia: null,
          rol: "ACAMPANTE",
          estadoInscripcion: "CONFIRMADA",
          asiste: true,
          planCuotasId: null,
          costoPersonalizado: null,
          habitacion: null,
          restriccionesAlimentarias: null,
          menuEspecial: null,
          alergias: null,
          medicacion: null,
          obraSocial: null,
          grupoSanguineo: null,
          observacionesMedicas: null,
          contactoEmergenciaNombre: null,
          contactoEmergenciaTelefono: null,
          legacySaacId: null
        }
      ],
      pagos: [
        {
          id: "pay-1",
          campamentoId: "camp-a",
          inscripcionId: "i-1",
          monto: "50000.00",
          fecha: "2026-01-05",
          medioPago: "EFECTIVO",
          concepto: "Seña",
          cuotaNumero: 1,
          comprobante: null,
          registradoPorUsuarioId: "u-admin",
          legacySaacId: null
        }
      ],
      movimientos: [
        {
          id: "m-1",
          campamentoId: "camp-a",
          inscripcionId: "i-1",
          tipo: "VENTA",
          categoria: "VENTA",
          descripcion: "Venta rifa",
          monto: "20000.00",
          fecha: "2026-01-06",
          medioPago: "EFECTIVO",
          registradoPorUsuarioId: "u-admin",
          legacyTabla: null,
          legacySaacId: null
        },
        {
          id: "m-2",
          campamentoId: "camp-a",
          inscripcionId: null,
          tipo: "OFRENDA",
          categoria: "OFRENDA",
          descripcion: "Ofrenda domingo",
          monto: "30000.00",
          fecha: "2026-01-07",
          medioPago: "EFECTIVO",
          registradoPorUsuarioId: "u-admin",
          legacyTabla: null,
          legacySaacId: null
        },
        {
          id: "m-3",
          campamentoId: "camp-a",
          inscripcionId: null,
          tipo: "EGRESO",
          categoria: "COMIDA",
          descripcion: "Supermercado",
          monto: "15000.00",
          fecha: "2026-01-08",
          medioPago: "TRANSFERENCIA",
          registradoPorUsuarioId: "u-admin",
          legacyTabla: null,
          legacySaacId: null
        }
      ]
    });

    const finanzas = new FinanzasCampamentoUseCases(uow);
    const resumen = await finanzas.obtenerResumen("camp-a");
    // saldoCaja = 50000 + 20000 + 30000 - 15000 = 85000.00
    expect(resumen.saldoCaja).toBe("85000.00");
    expect(resumen.saldoDisponiblePozoOfrendas).toBe("30000.00");
    expect(resumen.estadosCuenta[0]?.saldoPendiente).toBe("30000.00");

    // Intentar subsidiar 35000 cuando pozo disponible es 30000 -> POZO_OFRENDAS_INSUFICIENTE
    await expect(
      finanzas.registrarMovimiento({
        campamentoId: "camp-a",
        actorUsuarioId: "u-admin",
        datos: {
          tipo: "AJUSTE",
          esSubsidioOfrenda: true,
          descripcion: "Subsidio beca",
          monto: 35000
        }
      })
    ).rejects.toMatchObject({
      codigo: "POZO_OFRENDAS_INSUFICIENTE"
    });
  });

  it("sincroniza nativamente 1:1 con ReunionAgendaRecord al crear, editar, desactivar y archivar", async () => {
    const { uow, syncCalls } = createMemoryUow();
    const gestion = new GestionCampamentosUseCases(uow);

    const creado = await gestion.crear({
      iglesiaId: "iglesia-1",
      actorUsuarioId: "u-admin",
      datos: {
        nombre: "Retiro Jóvenes 2026",
        descripcion: "Retiro anual",
        lugar: "La Bolsa",
        esGeneralIglesia: true,
        sincronizarAgendaSami: true,
        fechaInicio: "2026-07-10",
        fechaFin: "2026-07-12",
        costoBase: 80000,
        costoProfe: 40000,
        permitirSolapamientoCronograma: true
      }
    });
    expect(creado.reunionAgendaId).toBe("reunion-agenda-1");
    expect(syncCalls[0]).toEqual({ action: "sync", id: "reunion-agenda-1" });

    await gestion.actualizar({
      campamentoId: creado.id,
      actorUsuarioId: "u-admin",
      datos: { sincronizarAgendaSami: false }
    });
    expect(syncCalls[1]).toEqual({ action: "unlink", id: "reunion-agenda-1" });

    await gestion.actualizar({
      campamentoId: creado.id,
      actorUsuarioId: "u-admin",
      datos: { sincronizarAgendaSami: true }
    });
    await gestion.cambiarEstado({
      campamentoId: creado.id,
      actorUsuarioId: "u-admin",
      estado: "ACTIVO"
    });
    await gestion.cambiarEstado({
      campamentoId: creado.id,
      actorUsuarioId: "u-admin",
      estado: "FINALIZADO"
    });
    await gestion.cambiarEstado({
      campamentoId: creado.id,
      actorUsuarioId: "u-admin",
      estado: "ARCHIVADO"
    });
    expect(syncCalls[syncCalls.length - 1]).toEqual({
      action: "cancel",
      id: "reunion-agenda-1"
    });
  });

  it("valida cronograma fuera de rango y solapamiento estricto nombrando la actividad en conflicto", async () => {
    const { uow } = createMemoryUow({
      campamento: makeFakeCampamento({ permitirSolapamientoCronograma: false })
    });
    const logistica = new LogisticaCronogramaUseCases(uow);

    await expect(
      logistica.crearActividad("camp-a", {
        titulo: "Actividad fuera de fecha",
        descripcion: "",
        lugar: "",
        fecha: "2026-01-20",
        horaInicio: "10:00",
        horaFin: "11:00"
      })
    ).rejects.toMatchObject({
      codigo: "ACTIVIDAD_FUERA_DE_RANGO"
    });

    await logistica.crearActividad("camp-a", {
      titulo: "Reunión Apertura",
      descripcion: "",
      lugar: "Salón",
      fecha: "2026-01-10",
      horaInicio: "10:00",
      horaFin: "12:00"
    });

    await expect(
      logistica.crearActividad("camp-a", {
        titulo: "Taller Paralelo",
        descripcion: "",
        lugar: "Patio",
        fecha: "2026-01-10",
        horaInicio: "11:00",
        horaFin: "13:00"
      })
    ).rejects.toThrow(/Reunión Apertura/);
  });

  it("acepta invitación externa creando SOLO_CAMPAMENTO o reutilizando cuenta sin degradar rol", async () => {
    const inv: InvitacionExternaPersistida = {
      id: "inv-1",
      campamentoId: "camp-a",
      campamentoNombre: "Campa ADOS 2026",
      email: "externo@ejemplo.com",
      rolCampamento: "COCINA",
      token: "token-valido-123456",
      expiraEn: new Date(Date.now() + 86_400_000),
      usadaEn: null,
      revocada: false,
      creadaPorUsuarioId: "u-admin"
    };

    const hasher = {
      hash: vi.fn(async () => "hashed-pass"),
      compare: vi.fn(async () => true)
    };
    const tokenService = {
      generarTokens: vi.fn(async () => ({
        accessToken: "jwt-acc",
        refreshToken: "jwt-ref",
        expiresIn: 3600
      })),
      verificarAccessToken: vi.fn()
    };

    // Caso 1: cuenta nueva -> SOLO_CAMPAMENTO
    const mem1 = createMemoryUow({ invitacion: inv, usuarioPorEmail: null });
    const uc1 = new EquipoInvitacionesCampamentoUseCases(mem1.uow, hasher, tokenService);
    const res1 = await uc1.aceptarInvitacion({
      token: inv.token,
      datos: { token: inv.token, password: "PasswordSegura123" }
    });
    expect(res1.usuario.estadoVinculacion).toBe("SOLO_CAMPAMENTO");
    expect(res1.usuario.rol).toBe(RolSistema.MIEMBRO);

    // Caso 2: cuenta existente -> conserva su rol y ACTIVO_EN_IGLESIA
    const mem2 = createMemoryUow({
      invitacion: inv,
      usuarioPorEmail: { id: "lider-1", email: "externo@ejemplo.com" }
    });
    const uc2 = new EquipoInvitacionesCampamentoUseCases(mem2.uow, hasher, tokenService);
    const res2 = await uc2.aceptarInvitacion({
      token: inv.token,
      datos: { token: inv.token }
    });
    expect(res2.usuario.estadoVinculacion).toBe("ACTIVO_EN_IGLESIA");
    expect(res2.usuario.rol).toBe(RolSistema.LIDER_MINISTERIO);
  });

  it("GET /auth/me devuelve estadoVinculacion, accesoTotalCampamentos y campamentosAsignados", async () => {
    const obtenerPerfil = {
      ejecutar: vi.fn(async () => ({
        id: "user-1",
        email: "admin@iglesia.org",
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true,
        esSuperAdmin: true,
        personaId: null,
        iglesiaId: "iglesia-1",
        proveedorAuth: "LOCAL" as const,
        estadoVinculacion: "ACTIVO_EN_IGLESIA" as const,
        avatarUrl: null
      }))
    };

    const prisma = {
      equipoCampamento: {
        findMany: vi.fn(async () => [
          {
            campamentoId: "camp-a",
            rolCampamento: "ADMIN_CAMPAMENTO",
            campamento: {
              nombre: "Campa ADOS 2026",
              fechaInicio: new Date("2026-01-10T00:00:00.000Z"),
              estado: "ACTIVO"
            }
          }
        ])
      }
    };

    const controller = new AuthController(
      {} as never,
      {} as never,
      obtenerPerfil as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      prisma as never
    );

    const perfil = await controller.me({
      userId: "user-1",
      email: "admin@iglesia.org",
      rol: RolSistema.ADMIN_PASTOR,
      iglesiaId: "iglesia-1",
      estadoVinculacion: "ACTIVO_EN_IGLESIA",
      esSuperAdmin: true
    } as never);

    expect(perfil.estadoVinculacion).toBe("ACTIVO_EN_IGLESIA");
    expect(perfil.accesoTotalCampamentos).toBe(true);
    expect(perfil.campamentosAsignados).toEqual([
      {
        campamentoId: "camp-a",
        nombre: "Campa ADOS 2026",
        anio: 2026,
        estado: "ACTIVO",
        rolCampamento: "ADMIN_CAMPAMENTO"
      }
    ]);
  });
});
