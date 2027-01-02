import {
  BadRequestException,
  ExecutionContext,
  ForbiddenException
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  CrearAnuncioIglesiaSchema,
  InfoPortalIglesiaSchema,
  RolSistema
} from "@sami/contracts";
import { LoginUseCase } from "@sami/application";
import {
  Email,
  EstadoVinculacion,
  PermisoDenegadoError,
  Usuario,
  UsuarioInactivoError
} from "@sami/domain";
import { describe, expect, it, vi } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import { RolesGuard } from "../src/infrastructure/auth/roles.guard";
import {
  BibliotecaService,
  evaluarAccesoMaterialBiblioteca
} from "../src/infrastructure/biblioteca/biblioteca.service";
import { PortalService } from "../src/infrastructure/portal/portal.service";
import {
  AdminController,
  AdminNotificacionesController
} from "../src/presentation/admin.controller";
import { AgendaController } from "../src/presentation/agenda.controller";
import { AlertasAusenciasController } from "../src/presentation/alertas-ausencias.controller";
import { BusquedaController } from "../src/presentation/busqueda.controller";
import { CancionesController } from "../src/presentation/canciones.controller";
import { CelulasController } from "../src/presentation/celulas.controller";
import { FamiliasController } from "../src/presentation/familias.controller";
import { MinisteriosController } from "../src/presentation/ministerios.controller";
import { NotasConfidencialesController } from "../src/presentation/notas-confidenciales.controller";
import { PersonasController } from "../src/presentation/personas.controller";
import { PlantillasTurnosController } from "../src/presentation/plantillas-turnos.controller";
import { PortalController } from "../src/presentation/portal.controller";
import { ReportesController } from "../src/presentation/reportes.controller";
import { TurnosAgendaController } from "../src/presentation/turnos-agenda.controller";

const reflector = new Reflector();
const rolesGuard = new RolesGuard(reflector);
const iglesiaGuard = new IglesiaActivaGuard();

const miembroUser: AuthenticatedUser = {
  userId: "usr-miembro",
  email: "miembro@riodevida.org",
  rol: RolSistema.MIEMBRO,
  personaId: "per-miembro",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const soloCampamentoUser: AuthenticatedUser = {
  userId: "usr-camp",
  email: "cocina@externo.org",
  rol: RolSistema.SERVIDOR,
  personaId: null,
  iglesiaId: "ig-1",
  estadoVinculacion: "SOLO_CAMPAMENTO",
  esSuperAdmin: false
};

const adminUser: AuthenticatedUser = {
  userId: "usr-admin",
  email: "pastor@riodevida.org",
  rol: RolSistema.ADMIN_PASTOR,
  personaId: "per-admin",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

function makeContext(
  cls: new (...args: never[]) => unknown,
  handlerName: string,
  user: AuthenticatedUser
): ExecutionContext {
  const proto = cls.prototype as Record<string, unknown>;
  const handler = proto[handlerName];
  if (!handler) {
    throw new Error(`Handler ${handlerName} no existe en ${cls.name}`);
  }
  return {
    getClass: () => cls,
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => ({ user })
    })
  } as unknown as ExecutionContext;
}

describe("Fase 21 (v2.17.0) — Portal de Miembros y Blindaje RBAC", () => {
  describe("Autenticación controlada para RolSistema.MIEMBRO", () => {
    it("permite login de MIEMBRO activo vinculado a iglesia (ACTIVO_EN_IGLESIA)", async () => {
      const usuario = new Usuario({
        id: "usr-m1",
        email: Email.crear("m1@riodevida.org"),
        passwordHash: "hash",
        rol: RolSistema.MIEMBRO,
        activo: true,
        iglesiaId: "ig-1",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      });
      const useCase = new LoginUseCase(
        { buscarPorEmail: vi.fn().mockResolvedValue(usuario) } as never,
        { comparar: vi.fn().mockResolvedValue(true) } as never,
        {
          generarTokens: vi.fn().mockResolvedValue({
            accessToken: "jwt-acc",
            refreshToken: "jwt-ref",
            expiresIn: 900
          })
        } as never
      );

      const res = await useCase.ejecutar({
        email: "m1@riodevida.org",
        password: "secret"
      });
      expect(res.usuario.rol).toBe(RolSistema.MIEMBRO);
      expect(res.accessToken).toBe("jwt-acc");
    });

    it("bloquea login de MIEMBRO inactivo o SIN_IGLESIA", async () => {
      const inactivo = new Usuario({
        email: Email.crear("m-off@riodevida.org"),
        passwordHash: "hash",
        rol: RolSistema.MIEMBRO,
        activo: false,
        iglesiaId: "ig-1",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      });
      const sinIglesia = new Usuario({
        email: Email.crear("m-sin@riodevida.org"),
        passwordHash: "hash",
        rol: RolSistema.MIEMBRO,
        activo: true,
        iglesiaId: null,
        estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
      });
      const useCaseOff = new LoginUseCase(
        { buscarPorEmail: vi.fn().mockResolvedValue(inactivo) } as never,
        { comparar: vi.fn().mockResolvedValue(true) } as never,
        { generarTokens: vi.fn() } as never
      );
      const useCaseSin = new LoginUseCase(
        { buscarPorEmail: vi.fn().mockResolvedValue(sinIglesia) } as never,
        { comparar: vi.fn().mockResolvedValue(true) } as never,
        { generarTokens: vi.fn() } as never
      );

      await expect(
        useCaseOff.ejecutar({ email: "m-off@riodevida.org", password: "x" })
      ).rejects.toThrow(UsuarioInactivoError);
      await expect(
        useCaseSin.ejecutar({ email: "m-sin@riodevida.org", password: "x" })
      ).rejects.toThrow(PermisoDenegadoError);
    });
  });

  describe("Defensa en profundidad RBAC: 403 Forbidden para MIEMBRO en rutas internas", () => {
    const casosBloqueados: Array<[new (...args: never[]) => unknown, string]> = [
      [PersonasController, "listar"],
      [FamiliasController, "listar"],
      [NotasConfidencialesController, "listarMias"],
      [NotasConfidencialesController, "listarProcesos"],
      [AdminController, "listarAuditoria"],
      [AlertasAusenciasController, "listarAlertas"],
      [MinisteriosController, "listar"],
      [CelulasController, "listar"],
      [CelulasController, "listarMaterialesCurados"],
      [ReportesController, "obtenerResumen"],
      [BusquedaController, "buscar"],
      [PlantillasTurnosController, "listarPlantillas"],
      [CancionesController, "crear"],
      [CancionesController, "actualizar"],
      [CancionesController, "eliminar"],
      [CancionesController, "importarLote"],
      [AgendaController, "crearReunion"],
      [AgendaController, "obtenerCalendario"],
      [TurnosAgendaController, "obtenerDetalleOcurrencia"],
      [TurnosAgendaController, "crearTurno"],
      [TurnosAgendaController, "agregarCancionAReunion"],
      [PortalController, "listarAnunciosAdmin"],
      [PortalController, "crearAnuncio"],
      [PortalController, "actualizarAnuncio"],
      [PortalController, "eliminarAnuncio"],
      [PortalController, "listarContactosAdmin"],
      [PortalController, "crearContacto"],
      [PortalController, "actualizarInfoPortal"]
    ];

    it.each(casosBloqueados)(
      "bloquea %s.%s para rol MIEMBRO con 403 Forbidden",
      (ctrl, method) => {
        const ctx = makeContext(ctrl, method, miembroUser);
        expect(() => rolesGuard.canActivate(ctx)).toThrow(ForbiddenException);
      }
    );

    it("permite a MIEMBRO endpoints del Portal, lectura de canciones y sus turnos propios", () => {
      expect(
        rolesGuard.canActivate(
          makeContext(PortalController, "obtenerInicio", miembroUser)
        )
      ).toBe(true);
      expect(
        rolesGuard.canActivate(
          makeContext(PortalController, "obtenerAgenda", miembroUser)
        )
      ).toBe(true);
      expect(
        rolesGuard.canActivate(
          makeContext(PortalController, "obtenerInfo", miembroUser)
        )
      ).toBe(true);
      expect(
        rolesGuard.canActivate(
          makeContext(CancionesController, "listar", miembroUser)
        )
      ).toBe(true);
      expect(
        rolesGuard.canActivate(
          makeContext(TurnosAgendaController, "listarMisTurnos", miembroUser)
        )
      ).toBe(true);
      expect(
        rolesGuard.canActivate(
          makeContext(TurnosAgendaController, "responderMiTurno", miembroUser)
        )
      ).toBe(true);
    });

    it("bloquea a SOLO_CAMPAMENTO en Portal con 403 Forbidden", () => {
      const ctx = makeContext(PortalController, "obtenerInicio", soloCampamentoUser);
      expect(() => iglesiaGuard.canActivate(ctx)).toThrow(ForbiddenException);
    });

    it("AdminNotificacionesController está protegido por SuperAdminGuard (clase)", () => {
      const meta = Reflect.getMetadata(
        "__guards__",
        AdminNotificacionesController
      );
      expect(Array.isArray(meta) && meta.length >= 2).toBe(true);
    });
  });

  describe("Biblioteca estrictamente pública para MIEMBRO", () => {
    it("evaluarAccesoMaterialBiblioteca solo permite esPublicoIglesia=true && soloLideres=false", () => {
      const mins = new Set<string>(["min-1"]);
      expect(
        evaluarAccesoMaterialBiblioteca({
          usuario: miembroUser,
          ministeriosUsuarioIds: mins,
          material: {
            esPublicoIglesia: true,
            soloLideres: false,
            ministerioIds: []
          }
        })
      ).toBe(true);
      expect(
        evaluarAccesoMaterialBiblioteca({
          usuario: miembroUser,
          ministeriosUsuarioIds: mins,
          material: {
            esPublicoIglesia: true,
            soloLideres: true,
            ministerioIds: []
          }
        })
      ).toBe(false);
      expect(
        evaluarAccesoMaterialBiblioteca({
          usuario: miembroUser,
          ministeriosUsuarioIds: mins,
          material: {
            esPublicoIglesia: false,
            soloLideres: false,
            ministerioIds: ["min-1"]
          }
        })
      ).toBe(false);
    });

    it("listarBiblioteca fuerza alcance público y oculta ministerios internos a MIEMBRO", async () => {
      const now = new Date();
      const rows = [
        {
          id: "m-pub",
          iglesia_id: "ig-1",
          serie_id: null,
          serie_titulo: null,
          titulo: "Estudio público",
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
          autor_nombre: null,
          etiquetas: [],
          storage_path: null,
          url_externa: "https://example.com/estudio.pdf",
          tamano_bytes: null,
          orden_en_serie: 0,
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
        },
        {
          id: "m-priv",
          iglesia_id: "ig-1",
          serie_id: null,
          serie_titulo: null,
          titulo: "Documento interno de líderes",
          descripcion: null,
          tipo: "ESTUDIO_BIBLICO",
          tipo_personalizado: null,
          formato: "PDF",
          visibilidad: "SOLO_LIDERES_CELULA",
          alcance: "MINISTERIO",
          estado_publicacion: "PUBLICADO",
          es_publico_iglesia: false,
          solo_lideres: true,
          categoria: "CAPACITACION",
          autor_nombre: null,
          etiquetas: [],
          storage_path: null,
          url_externa: "https://example.com/interno.pdf",
          tamano_bytes: null,
          orden_en_serie: 0,
          creado_por_id: "u-admin",
          evento_id: null,
          evento_titulo: null,
          evento_fecha: null,
          ministerio_id: "min-1",
          ministerio_nombre: "Alabanza",
          clase_escuela_biblica_id: null,
          clase_escuela_biblica_nombre: null,
          created_at: now,
          updated_at: now
        }
      ];

      const prismaMock = {
        $queryRaw: vi.fn().mockImplementation((strings: TemplateStringsArray) => {
          const sql = strings.join(" ");
          if (sql.includes("FROM materiales m")) return Promise.resolve(rows);
          if (sql.includes("FROM ministerios")) {
            return Promise.resolve([{ id: "min-1", nombre: "Alabanza" }]);
          }
          return Promise.resolve([]);
        })
      };
      const permisosMock = {
        resolverAlcanceUsuario: vi.fn().mockResolvedValue({
          idsPermitidos: ["min-1"],
          puedeGestionar: () => false
        })
      };

      const svc = new BibliotecaService(
        prismaMock as never,
        permisosMock as never
      );
      const res = await svc.listarBiblioteca({
        usuario: miembroUser,
        ministerioId: "min-1",
        alcance: "MIS_MINISTERIOS"
      });

      expect(res.items.map((i) => i.id)).toEqual(["m-pub"]);
      expect(res.ministeriosVisibles).toEqual([]);
      expect(res.ministeriosGestionables).toEqual([]);
    });
  });

  describe("PortalService — anuncios, expiración, contactos, mapaUrl https:// y RN-06", () => {
    it("rechaza javascript: y http:// en mapaUrl y acepta https://", async () => {
      const prismaMock = {
        iglesiaRecord: {
          update: vi.fn().mockResolvedValue({})
        }
      };
      const svc = new PortalService(
        prismaMock as never,
        {} as never,
        {} as never
      );

      expect(
        InfoPortalIglesiaSchema.safeParse({
          mapaUrl: "javascript:alert(1)",
          horariosHabituales: []
        }).success
      ).toBe(false);
      expect(
        InfoPortalIglesiaSchema.safeParse({
          mapaUrl: "http://maps.google.com/?q=x",
          horariosHabituales: []
        }).success
      ).toBe(false);
      expect(
        CrearAnuncioIglesiaSchema.safeParse({
          titulo: "Aviso",
          cuerpo: "Texto",
          enlaceRuta: "/consejeria"
        }).success
      ).toBe(false);

      await expect(
        svc.actualizarInfoPortal(adminUser, {
          direccion: "Av. Principal 123",
          mapaUrl: "javascript:alert(1)",
          horariosHabituales: []
        })
      ).rejects.toThrow(BadRequestException);

      const ok = await svc.actualizarInfoPortal(adminUser, {
        direccion: "Av. Principal 123",
        mapaUrl: "https://maps.google.com/?q=Rio+Segundo",
        horariosHabituales: [
          { dia: "Domingo", horario: "19:00", titulo: "Reunión General" }
        ]
      });
      expect(ok.mapaUrl).toBe("https://maps.google.com/?q=Rio+Segundo");
    });

    it("filtra anuncios vencidos y oculta turnos si la persona está enDisciplina", async () => {
      const now = new Date();
      const findAnuncios = vi.fn().mockResolvedValue([
        {
          id: "an-1",
          iglesiaId: "ig-1",
          titulo: "Fijado",
          cuerpo: "Bienvenidos",
          fijado: true,
          visible: true,
          expiraEn: null,
          enlaceRuta: "/portal/agenda",
          createdAt: now,
          updatedAt: now
        }
      ]);
      const listarMisTurnos = vi.fn().mockResolvedValue([
        { turnoId: "t1", estado: "PENDIENTE" }
      ]);
      const prismaMock = {
        iglesiaRecord: {
          findUnique: vi.fn().mockResolvedValue({
            nombre: "Río de Vida",
            infoPortalJson: null
          })
        },
        anuncioIglesiaRecord: { findMany: findAnuncios },
        personaRecord: {
          findUnique: vi.fn().mockResolvedValue({
            eliminado: false,
            enDisciplina: true
          })
        }
      };
      const agendaMock = {
        obtenerCalendario: vi.fn().mockResolvedValue({
          ocurrencias: [
            {
              clave: "pub-1",
              origen: "CRONOGRAMA",
              fecha: "2027-01-05",
              horaInicio: "19:00",
              horaFin: "21:00",
              titulo: "Reunión General",
              descripcion: "Abierta a todos",
              lugar: "Templo",
              tipo: "REUNION_GENERAL",
              estado: "PROGRAMADA",
              suspendido: false,
              motivoEstado: null,
              ministerioId: null,
              ministerioNombre: null,
              colorAcento: "#0F4C5C",
              visibilidad: "PUBLICO_CONGREGACION",
              cronogramaId: "c1",
              reunionId: null,
              rolServicio: null,
              cantidadNotas: 3,
              ministeriosSuscriptos: []
            },
            {
              clave: "priv-1",
              origen: "EVENTO",
              fecha: "2027-01-06",
              horaInicio: "20:00",
              titulo: "Reunión interna líderes",
              descripcion: "Solo equipo",
              lugar: "Oficina",
              tipo: "REUNION_EQUIPO",
              estado: "PROGRAMADA",
              suspendido: false,
              motivoEstado: null,
              ministerioId: "m1",
              ministerioNombre: "Liderazgo",
              colorAcento: "#0F4C5C",
              visibilidad: "SOLO_MINISTERIO",
              cronogramaId: null,
              reunionId: "r1",
              rolServicio: null,
              cantidadNotas: 1,
              ministeriosSuscriptos: []
            }
          ]
        })
      };

      const svc = new PortalService(
        prismaMock as never,
        agendaMock as never,
        { listarMisTurnos } as never
      );
      const inicio = await svc.obtenerInicio(miembroUser);

      expect(findAnuncios).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            visible: true,
            OR: [{ expiraEn: null }, { expiraEn: { gt: expect.any(Date) } }]
          }),
          orderBy: [{ fijado: "desc" }, { createdAt: "desc" }]
        })
      );
      expect(inicio.anuncios).toHaveLength(1);
      expect(inicio.proximasActividades.map((a) => a.titulo)).toEqual([
        "Reunión General"
      ]);
      expect(inicio.misTurnos).toEqual([]);
      expect(listarMisTurnos).not.toHaveBeenCalled();
    });
  });
});
