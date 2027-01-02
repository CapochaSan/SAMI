import {
  BadRequestException,
  ForbiddenException
} from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import { AcompanamientoPastoralService } from "../src/infrastructure/portal/acompanamiento-pastoral.service";
import {
  MAX_ANUNCIO_IMAGEN_BYTES,
  validarArchivoImagenAnuncio
} from "../src/infrastructure/portal/anuncio-imagen-storage.adapter";
import { PortalService } from "../src/infrastructure/portal/portal.service";
import { Aes256GcmCipherService } from "../src/infrastructure/security/aes-256-gcm-cipher.service";
import { AcompanamientoPastoralController } from "../src/presentation/acompanamiento-pastoral.controller";

const miembroUser: AuthenticatedUser = {
  userId: "u-miembro",
  email: "miembro@rdv.org",
  rol: RolSistema.MIEMBRO,
  personaId: "p-miembro",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const liderUser: AuthenticatedUser = {
  userId: "u-lider",
  email: "lider@rdv.org",
  rol: RolSistema.LIDER_MINISTERIO,
  personaId: "p-lider",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const servidorUser: AuthenticatedUser = {
  userId: "u-serv",
  email: "serv@rdv.org",
  rol: RolSistema.SERVIDOR,
  personaId: "p-serv",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const adminSistemaSinPastoral: AuthenticatedUser = {
  userId: "u-sys",
  email: "sys@rdv.org",
  rol: RolSistema.ADMIN_SISTEMA,
  personaId: null,
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const pastorUser: AuthenticatedUser = {
  userId: "u-pastor",
  email: "pastor@rdv.org",
  rol: RolSistema.ADMIN_PASTOR,
  personaId: "p-pastor",
  iglesiaId: "ig-1",
  estadoVinculacion: "ACTIVO_EN_IGLESIA",
  esSuperAdmin: false
};

const soloCampamentoUser: AuthenticatedUser = {
  userId: "u-camp",
  email: "camp@externo.org",
  rol: RolSistema.SERVIDOR,
  personaId: null,
  iglesiaId: "ig-1",
  estadoVinculacion: "SOLO_CAMPAMENTO",
  esSuperAdmin: false
};

describe("Fase 22 (v2.18.0) — Portal ampliado, Imágenes y Acompañamiento RN-06", () => {
  describe("(a) Suscripciones públicas de Agenda", () => {
    it("permite a MIEMBRO suscribirse a un cronograma PUBLICO_CONGREGACION y bloquea con 403 uno SOLO_MINISTERIO", async () => {
      const upsert = vi.fn().mockResolvedValue({
        claveObjetivo: "CRON:cron-pub",
        recibirPush: true
      });
      const prismaMock = {
        cronogramaActividadRecord: {
          findFirst: vi
            .fn()
            .mockImplementation(({ where }: { where: { id: string } }) => {
              if (where.id === "cron-pub") {
                return Promise.resolve({
                  id: "cron-pub",
                  visibilidad: "PUBLICO_CONGREGACION"
                });
              }
              return Promise.resolve({
                id: "cron-priv",
                visibilidad: "SOLO_MINISTERIO"
              });
            })
        },
        suscripcionAgendaPortalRecord: { upsert, deleteMany: vi.fn() }
      };

      const svc = new PortalService(
        prismaMock as never,
        {} as never,
        {} as never
      );

      const ok = await svc.actualizarSuscripcionAgenda(miembroUser, {
        tipoObjetivo: "CRONOGRAMA",
        objetivoId: "cron-pub",
        suscripto: true,
        recibirPush: true
      });
      expect(ok.suscripto).toBe(true);
      expect(upsert).toHaveBeenCalledTimes(1);

      await expect(
        svc.actualizarSuscripcionAgenda(miembroUser, {
          tipoObjetivo: "CRONOGRAMA",
          objetivoId: "cron-priv",
          suscripto: true,
          recibirPush: true
        })
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe("(b) Solicitudes de Acompañamiento Pastoral — cifrado AES-256-GCM y RN-06", () => {
    it("cifra mensaje en reposo, envía notificación neutra y restringe lectura solo a pastores", async () => {
      process.env["ENCRYPTION_MASTER_KEY"] = randomBytes(32).toString("hex");
      const cipher = new Aes256GcmCipherService();
      const mensajeSecreto = "Estoy atravesando una crisis familiar muy reservada.";

      let storedRow: Record<string, unknown> | null = null;
      const createNotifMany = vi.fn().mockResolvedValue({ count: 1 });
      const pushEnviar = vi.fn().mockResolvedValue(undefined);

      const prismaMock = {
        solicitudAcompanamientoRecord: {
          create: vi.fn().mockImplementation(({ data }) => {
            storedRow = {
              id: "sol-1",
              ...data,
              createdAt: new Date("2027-01-02T12:00:00Z"),
              updatedAt: new Date("2027-01-02T12:00:00Z")
            };
            return Promise.resolve(storedRow);
          }),
          findMany: vi.fn().mockImplementation(() => {
            if (!storedRow) return Promise.resolve([]);
            return Promise.resolve([
              {
                ...storedRow,
                usuario: {
                  email: miembroUser.email,
                  persona: {
                    nombre: "Ana",
                    apellido: "Pérez",
                    telefonoNormalizado: "+5493572123456"
                  }
                },
                persona: null,
                atendidaPor: null
              }
            ]);
          })
        },
        usuarioRecord: {
          findMany: vi.fn().mockResolvedValue([{ id: pastorUser.userId }]),
          findUnique: vi
            .fn()
            .mockImplementation(({ where }: { where: { id: string } }) => {
              if (where.id === adminSistemaSinPastoral.userId) {
                return Promise.resolve({
                  activo: true,
                  esAncianoOPastor: false,
                  esSuperAdmin: false
                });
              }
              return Promise.resolve({
                activo: true,
                esAncianoOPastor: true,
                esSuperAdmin: false
              });
            })
        },
        notificacionUsuarioRecord: { createMany: createNotifMany }
      };

      const svc = new AcompanamientoPastoralService(
        prismaMock as never,
        cipher,
        { enviarAUsuario: pushEnviar } as never
      );

      // Crear solicitud como MIEMBRO
      const creada = await svc.crearSolicitudMiembro(miembroUser, {
        tipo: "CONSEJERIA",
        mensaje: mensajeSecreto,
        preferenciaContacto: "WHATSAPP",
        disponibilidadHoraria: "Después de las 18 hs"
      });
      expect(creada.estado).toBe("PENDIENTE");
      expect(storedRow).not.toBeNull();
      expect(storedRow!["mensajeCifrado"]).toBeDefined();
      expect(storedRow!["mensajeCifrado"]).not.toBe(mensajeSecreto);
      expect(String(storedRow!["mensajeCifrado"])).toMatch(/^v1:/);

      // Esperar microtask del fire-and-forget de notificación
      await new Promise((r) => setTimeout(r, 15));
      expect(createNotifMany).toHaveBeenCalledTimes(1);
      const notifPayload = JSON.stringify(createNotifMany.mock.calls[0]);
      expect(notifPayload).not.toContain(mensajeSecreto);
      expect(notifPayload).not.toContain("CONSEJERIA");
      expect(pushEnviar).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(pushEnviar.mock.calls[0])).not.toContain(mensajeSecreto);

      // Pastor puede leer descifrado
      const listaPastor = await svc.listarSolicitudesPastorales(pastorUser);
      expect(listaPastor).toHaveLength(1);
      expect(listaPastor[0]?.mensaje).toBe(mensajeSecreto);
      expect(listaPastor[0]?.solicitanteNombre).toBe("Ana Pérez");

      // MIEMBRO, LIDER_MINISTERIO, SERVIDOR y ADMIN_SISTEMA sin esAncianoOPastor -> 403
      await expect(svc.listarSolicitudesPastorales(miembroUser)).rejects.toThrow(
        ForbiddenException
      );
      await expect(svc.listarSolicitudesPastorales(liderUser)).rejects.toThrow(
        ForbiddenException
      );
      await expect(svc.listarSolicitudesPastorales(servidorUser)).rejects.toThrow(
        ForbiddenException
      );
      await expect(
        svc.listarSolicitudesPastorales(adminSistemaSinPastoral)
      ).rejects.toThrow(ForbiddenException);

      // SOLO_CAMPAMENTO -> 403 por IglesiaActivaGuard
      const guard = new IglesiaActivaGuard();
      const ctxCamp = {
        switchToHttp: () => ({ getRequest: () => ({ user: soloCampamentoUser }) })
      } as never;
      expect(() => guard.canActivate(ctxCamp)).toThrow(ForbiddenException);

      // Cabecera Cache-Control: no-store presente en el handler
      const headers = Reflect.getMetadata(
        "__headers__",
        AcompanamientoPastoralController.prototype.listar
      ) as Array<{ name: string; value: string }>;
      expect(
        headers?.some(
          (h) =>
            h.name.toLowerCase() === "cache-control" &&
            h.value.includes("no-store")
        )
      ).toBe(true);
    });
  });

  describe("(c) Validación de imágenes de anuncios por magic bytes", () => {
    it("acepta PNG, JPEG y WebP válidos <= 5 MB", () => {
      const png = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d
      ]);
      expect(
        validarArchivoImagenAnuncio({
          originalname: "a.png",
          mimetype: "image/png",
          size: png.length,
          buffer: png
        }).contentType
      ).toBe("image/png");

      const jpg = Buffer.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01
      ]);
      expect(
        validarArchivoImagenAnuncio({
          originalname: "a.jpg",
          mimetype: "image/jpeg",
          size: jpg.length,
          buffer: jpg
        }).contentType
      ).toBe("image/jpeg");

      const webp = Buffer.concat([
        Buffer.from("RIFF", "ascii"),
        Buffer.from([0x00, 0x00, 0x00, 0x00]),
        Buffer.from("WEBP", "ascii"),
        Buffer.from("VP8 ", "ascii")
      ]);
      expect(
        validarArchivoImagenAnuncio({
          originalname: "a.webp",
          mimetype: "image/webp",
          size: webp.length,
          buffer: webp
        }).contentType
      ).toBe("image/webp");
    });

    it("rechaza SVG, HTML malicioso y archivos > 5 MB con 400 BadRequestException", () => {
      const svg = Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
      );
      expect(() =>
        validarArchivoImagenAnuncio({
          originalname: "xss.png",
          mimetype: "image/png",
          size: svg.length,
          buffer: svg
        })
      ).toThrow(BadRequestException);

      const html = Buffer.from("<!DOCTYPE html><html><script>1</script></html>");
      expect(() =>
        validarArchivoImagenAnuncio({
          originalname: "xss.jpg",
          mimetype: "image/jpeg",
          size: html.length,
          buffer: html
        })
      ).toThrow(BadRequestException);

      const gigante = Buffer.alloc(MAX_ANUNCIO_IMAGEN_BYTES + 10);
      expect(() =>
        validarArchivoImagenAnuncio({
          originalname: "big.png",
          mimetype: "image/png",
          size: gigante.length,
          buffer: gigante
        })
      ).toThrow(BadRequestException);
    });
  });

  describe("(d) Contactos vinculados a Persona — sync / override / disciplina", () => {
    it("refleja cambio de teléfono en tiempo real cuando sincronizarConPersona=true y conserva override cuando es false", async () => {
      let telPersona = "+5493572111111";
      let enDisciplina = false;

      const prismaMock = {
        iglesiaRecord: {
          findUnique: vi.fn().mockResolvedValue({
            nombre: "Río de Vida",
            infoPortalJson: null
          })
        },
        contactoIglesiaRecord: {
          findMany: vi.fn().mockImplementation(() =>
            Promise.resolve([
              {
                id: "c-sync",
                iglesiaId: "ig-1",
                area: "Secretaría",
                nombre: "Secretaría · Pr. Roberto",
                telefono: "000",
                whatsapp: "000",
                email: "old@rdv.org",
                descripcion: null,
                orden: 0,
                visible: true,
                personaId: "p-1",
                sincronizarConPersona: true,
                createdAt: new Date(),
                updatedAt: new Date(),
                persona: {
                  id: "p-1",
                  nombre: "Roberto",
                  apellido: "Gómez",
                  telefonoNormalizado: telPersona,
                  email: "roberto@rdv.org",
                  eliminado: false,
                  enDisciplina
                }
              },
              {
                id: "c-override",
                iglesiaId: "ig-1",
                area: "Guardia",
                nombre: "Guardia fija",
                telefono: "+5493572999999",
                whatsapp: "+5493572999999",
                email: "guardia@rdv.org",
                descripcion: null,
                orden: 1,
                visible: true,
                personaId: "p-1",
                sincronizarConPersona: false,
                createdAt: new Date(),
                updatedAt: new Date(),
                persona: {
                  id: "p-1",
                  nombre: "Roberto",
                  apellido: "Gómez",
                  telefonoNormalizado: telPersona,
                  email: "roberto@rdv.org",
                  eliminado: false,
                  enDisciplina
                }
              }
            ])
          )
        }
      };

      const svc = new PortalService(
        prismaMock as never,
        {} as never,
        {} as never
      );

      // Cambio de teléfono en ficha de Persona
      telPersona = "+5493572555555";
      const info1 = await svc.obtenerInfo(miembroUser);
      expect(info1.contactos[0]?.telefono).toBe("+5493572555555");
      expect(info1.contactos[0]?.nombre).toBe("Secretaría · Pr. Roberto");
      expect(info1.contactos[1]?.telefono).toBe("+5493572999999");

      // Persona pasa a enDisciplina -> no expone su teléfono sincronizado ni revela flag
      enDisciplina = true;
      const info2 = await svc.obtenerInfo(miembroUser);
      expect(info2.contactos[0]?.telefono).toBe("000");
      expect(info2.contactos[0]?.personaId).toBeNull();
      expect("enDisciplina" in (info2.contactos[0] ?? {})).toBe(false);
    });
  });
});
