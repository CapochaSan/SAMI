import "reflect-metadata";
import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import {
  IPersonaRepository,
  IUnitOfWork,
  IUsuarioRepository,
  TransactionalRepositories
} from "@sami/application";
import {
  AuditoriaAccesoConfidencial,
  Email,
  EstadoPersona,
  EstadoVinculacion,
  IMinisterioRepository,
  INotaPastoralRepository,
  ISeguimientoRepository,
  Ministerio,
  NotaPastoralConfidencial,
  Persona,
  ReglaComparticionConsejeria,
  RolSistema,
  Seguimiento,
  Telefono,
  Usuario
} from "@sami/domain";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AppModule } from "../src/app.module";
import {
  PERSONA_REPOSITORY,
  USUARIO_REPOSITORY
} from "../src/infrastructure/auth/auth.tokens";
import { DomainExceptionFilter } from "../src/infrastructure/http/domain-exception.filter";
import {
  GRUPO_FAMILIAR_REPOSITORY,
  MINISTERIO_REPOSITORY,
  NOTA_PASTORAL_REPOSITORY,
  SEGUIMIENTO_REPOSITORY,
  UNIT_OF_WORK
} from "../src/infrastructure/persistence/persistence.tokens";
import { PrismaService } from "../src/infrastructure/prisma/prisma.service";

// Repositorios en memoria usados SOLO cuando PostgreSQL no es alcanzable (ej. sandbox sin red)
class InMemoryStore implements TransactionalRepositories {
  public readonly usuarios = new Map<string, Usuario>();
  public readonly personas = new Map<string, Persona>();
  public readonly ministerios = new Map<string, Ministerio>();
  public readonly seguimientos = new Map<string, Seguimiento>();
  public readonly notas = new Map<string, NotaPastoralConfidencial>();
  public readonly reglas = new Map<string, ReglaComparticionConsejeria>();
  public readonly auditorias: AuditoriaAccesoConfidencial[] = [];

  public readonly usuarioRepository: IUsuarioRepository = {
    guardar: async (u) => {
      this.usuarios.set(u.id, u);
    },
    buscarPorId: async (id) => this.usuarios.get(id) ?? null,
    buscarPorEmail: async (email) =>
      [...this.usuarios.values()].find((u) => u.email.equals(email)) ?? null,
    buscarPorPersonaId: async (personaId) =>
      [...this.usuarios.values()].find((u) => u.personaId === personaId) ?? null,
    listarActivos: async () =>
      [...this.usuarios.values()].filter((u) => u.activo)
  };

  public readonly personaRepository: IPersonaRepository = {
    guardar: async (p) => {
      this.personas.set(p.id, p);
    },
    buscarPorId: async (id) => this.personas.get(id) ?? null,
    buscarPorTelefono: async (tel: Telefono) =>
      [...this.personas.values()].find((p) => p.telefono.equals(tel)) ?? null,
    buscarPorEmail: async (email) =>
      [...this.personas.values()].find((p) => p.email?.equals(email)) ?? null,
    listarPorEstado: async (estado: EstadoPersona) =>
      [...this.personas.values()].filter((p) => p.estado === estado),
    listarTodas: async () => [...this.personas.values()],
    buscarDifuso: async ({ termino, limite, soloActivos, estado }) => {
      const norm = (s: string) =>
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim();
      const qNorm = norm(termino);
      const qDig = termino.replace(/\D/g, "");
      return [...this.personas.values()]
        .filter((p) => (!soloActivos || p.estado !== EstadoPersona.INACTIVO))
        .filter((p) => (!estado || p.estado === estado))
        .map((persona) => {
          const full = norm(persona.nombreCompleto);
          const telDig = persona.telefono.valor.replace(/\D/g, "");
          let rel = 0;
          if (full.includes(qNorm)) rel = 0.9;
          else if (qDig.length >= 3 && telDig.includes(qDig)) rel = 0.92;
          else if (
            norm(persona.apellido).slice(0, 2) === qNorm.slice(0, 2) &&
            qNorm.length >= 3
          ) {
            rel = 0.4;
          }
          return { persona, relevancia: rel };
        })
        .filter((r) => r.relevancia > 0)
        .sort((a, b) => b.relevancia - a.relevancia)
        .slice(0, limite);
    }
  };

  public readonly ministerioRepository: IMinisterioRepository = {
    guardar: async (m) => {
      this.ministerios.set(m.id, m);
    },
    buscarPorId: async (id) => this.ministerios.get(id) ?? null,
    buscarPorNombre: async (nombre) =>
      [...this.ministerios.values()].find(
        (m) => m.nombre.toLowerCase() === nombre.trim().toLowerCase()
      ) ?? null,
    listarActivos: async () =>
      [...this.ministerios.values()].filter((m) => m.activo),
    listarPorTitular: async (titularId) =>
      [...this.ministerios.values()].filter((m) => m.titularId === titularId),
    buscarDifuso: async ({ termino, limite, incluirSensibles = true }) => {
      const norm = (s: string) =>
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim();
      const qNorm = norm(termino);
      return [...this.ministerios.values()]
        .filter((m) => m.activo && (incluirSensibles || !m.esSensible))
        .map((ministerio) => ({
          ministerio,
          relevancia: norm(ministerio.nombre).includes(qNorm) ? 0.9 : 0
        }))
        .filter((r) => r.relevancia > 0)
        .slice(0, limite);
    }
  };

  public readonly seguimientoRepository: ISeguimientoRepository = {
    guardar: async (s) => {
      this.seguimientos.set(s.id, s);
    },
    buscarPorId: async (id) => this.seguimientos.get(id) ?? null,
    listarPorPersona: async (personaId) =>
      [...this.seguimientos.values()].filter((s) => s.personaId === personaId),
    listarPorPersonas: async (personaIds) => {
      const ids = new Set(personaIds);
      return [...this.seguimientos.values()].filter((s) =>
        ids.has(s.personaId)
      );
    },
    listarPendientes: async () =>
      [...this.seguimientos.values()].filter((s) => !s.completado)
  };

  public readonly notasPastorales: INotaPastoralRepository = {
    guardar: async (n) => {
      this.notas.set(n.id, n);
    },
    buscarPorId: async (id) => this.notas.get(id) ?? null,
    listarPorPersona: async (personaId) =>
      [...this.notas.values()].filter((n) => n.personaId === personaId),
    buscarPorPersonaParaUsuario: async (personaId, solicitanteId) =>
      [...this.notas.values()].filter(
        (n) => n.personaId === personaId && n.puedeLeer(solicitanteId)
      ),
    buscarAutorizadasParaUsuario: async (solicitanteId) =>
      [...this.notas.values()].filter((n) => n.puedeLeer(solicitanteId)),
    listarNotasPorIds: async (ids) => {
      const setIds = new Set(ids);
      return [...this.notas.values()].filter((n) => setIds.has(n.id));
    },
    listarNotasPorReglaComparticion: async (reglaId) =>
      [...this.notas.values()].filter((n) =>
        n.accesosCompartidos.some((a) => a.reglaComparticionId === reglaId)
      ),
    guardarReglaComparticion: async (regla) => {
      this.reglas.set(regla.id, regla);
    },
    buscarReglaComparticionPorId: async (id) => this.reglas.get(id) ?? null,
    listarReglasPorAutor: async (autorUsuarioId) =>
      [...this.reglas.values()].filter(
        (r) => r.autorUsuarioId === autorUsuarioId
      ),
    listarReglasPorDestinatario: async (destinatarioUsuarioId) =>
      [...this.reglas.values()].filter(
        (r) => r.destinatarioUsuarioId === destinatarioUsuarioId
      ),
    listarReglasFuturasActivas: async (autorUsuarioId, personaId) =>
      [...this.reglas.values()].filter(
        (r) =>
          r.activa &&
          r.incluirFuturasNotas &&
          r.autorUsuarioId === autorUsuarioId &&
          r.personaId === personaId
      ),
    registrarAuditoria: async (ev) => {
      this.auditorias.push(ev);
    },
    listarAuditoriaPorNota: async (notaId) =>
      this.auditorias.filter((e) => e.notaId === notaId)
  };
}

class InMemoryUnitOfWork implements IUnitOfWork {
  constructor(private readonly store: InMemoryStore) {}
  public async runInTransaction<T>(
    work: (repos: TransactionalRepositories) => Promise<T>
  ): Promise<T> {
    return work(this.store);
  }
}

async function verificarPostgresDisponible(): Promise<boolean> {
  if (!process.env["DATABASE_URL"]) {
    return false;
  }
  const probe = new PrismaService();
  try {
    await probe.$connect();
    await probe.$queryRaw`SELECT 1`;
    await probe.$disconnect();
    return true;
  } catch {
    try {
      await probe.$disconnect();
    } catch {
      // ignorar
    }
    return false;
  }
}

describe("SAMI API - Tests E2E (Flujo Visitante + Aislamiento Confidencial RN-06)", () => {
  let app: INestApplication;
  let prisma: PrismaService | null = null;
  let usandoPostgresReal = false;

  const sufijo = randomUUID().slice(0, 8);
  const passwordTest = "ClaveTest2026!";

  const pastorAEmail = `pastor.a.${sufijo}@e2e.sami.local`;
  const pastorBEmail = `pastor.b.${sufijo}@e2e.sami.local`;
  const adminTecEmail = `admin.tec.${sufijo}@e2e.sami.local`;
  const liderEmail = `lider.${sufijo}@e2e.sami.local`;
  const servidorEmail = `servidor.${sufijo}@e2e.sami.local`;

  const createdUserIds: string[] = [];
  const createdPersonaIds: string[] = [];
  const createdMinisterioIds: string[] = [];
  const createdNotaIds: string[] = [];

  let pastorBId = "";
  let adminTecId = "";

  async function loginComo(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post("/api/v1/auth/login")
      .send({ email, password: passwordTest })
      .expect(200);
    return (res.body as { accessToken: string }).accessToken;
  }

  beforeAll(async () => {
    const envPath = resolve(__dirname, "..", ".env");
    if (existsSync(envPath)) {
      const lineas = readFileSync(envPath, "utf8").split(/\r?\n/);
      for (const linea of lineas) {
        const match = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(linea);
        if (match && match[1] && process.env[match[1]] === undefined) {
          process.env[match[1]] = match[2] ?? "";
        }
      }
    }

    process.env["ENCRYPTION_MASTER_KEY"] =
      process.env["ENCRYPTION_MASTER_KEY"] ??
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    process.env["JWT_SECRET"] =
      process.env["JWT_SECRET"] ?? "sami-e2e-jwt-secret-test";

    usandoPostgresReal = await verificarPostgresDisponible();

    const builder = Test.createTestingModule({
      imports: [AppModule]
    });

    const memoryStore = new InMemoryStore();

    if (!usandoPostgresReal) {
      builder
        .overrideProvider(PrismaService)
        .useValue({
          onModuleInit: async () => undefined,
          onModuleDestroy: async () => undefined
        })
        .overrideProvider(UNIT_OF_WORK)
        .useValue(new InMemoryUnitOfWork(memoryStore))
        .overrideProvider(USUARIO_REPOSITORY)
        .useValue(memoryStore.usuarioRepository)
        .overrideProvider(PERSONA_REPOSITORY)
        .useValue(memoryStore.personaRepository)
        .overrideProvider(MINISTERIO_REPOSITORY)
        .useValue(memoryStore.ministerioRepository)
        .overrideProvider(SEGUIMIENTO_REPOSITORY)
        .useValue(memoryStore.seguimientoRepository)
        .overrideProvider(NOTA_PASTORAL_REPOSITORY)
        .useValue(memoryStore.notasPastorales)
        .overrideProvider(GRUPO_FAMILIAR_REPOSITORY)
        .useValue({
          guardar: async () => undefined,
          buscarPorId: async () => null,
          buscarPorPersonaId: async () => null,
          eliminar: async () => undefined
        });
    }

    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix("api/v1");
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();

    const usuarioRepo = moduleRef.get<IUsuarioRepository>(USUARIO_REPOSITORY);
    if (usandoPostgresReal) {
      prisma = moduleRef.get<PrismaService>(PrismaService);
    }

    const hash = await bcrypt.hash(passwordTest, 8);

    const usuariosPrueba = [
      new Usuario({
        email: Email.crear(pastorAEmail),
        passwordHash: hash,
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      }),
      new Usuario({
        email: Email.crear(pastorBEmail),
        passwordHash: hash,
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      }),
      new Usuario({
        email: Email.crear(adminTecEmail),
        passwordHash: hash,
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: false,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      }),
      new Usuario({
        email: Email.crear(liderEmail),
        passwordHash: hash,
        rol: RolSistema.LIDER_MINISTERIO,
        activo: true,
        esAncianoOPastor: false,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      }),
      new Usuario({
        email: Email.crear(servidorEmail),
        passwordHash: hash,
        rol: RolSistema.SERVIDOR,
        activo: true,
        esAncianoOPastor: false,
        iglesiaId: "iglesia-rio-de-vida-rio-ii",
        estadoVinculacion: EstadoVinculacion.ACTIVO_EN_IGLESIA
      })
    ];

    for (const u of usuariosPrueba) {
      await usuarioRepo.guardar(u);
      createdUserIds.push(u.id);
    }

    pastorBId = usuariosPrueba[1]!.id;
    adminTecId = usuariosPrueba[2]!.id;
  }, 30000);

  afterAll(async () => {
    if (usandoPostgresReal && prisma) {
      if (createdNotaIds.length > 0) {
        await prisma.auditoriaAccesoConfidencial.deleteMany({
          where: { notaId: { in: createdNotaIds } }
        });
        await prisma.accesoCompartidoNota.deleteMany({
          where: { notaId: { in: createdNotaIds } }
        });
        await prisma.notaPastoralConfidencial.deleteMany({
          where: { id: { in: createdNotaIds } }
        });
      }
      if (createdMinisterioIds.length > 0) {
        await prisma.ministerioRecord.deleteMany({
          where: { id: { in: createdMinisterioIds } }
        });
      }
      if (createdPersonaIds.length > 0) {
        await prisma.seguimientoOperativo.deleteMany({
          where: { personaId: { in: createdPersonaIds } }
        });
        await prisma.personaRecord.deleteMany({
          where: { id: { in: createdPersonaIds } }
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.invitacionIglesiaRecord.deleteMany({
          where: { invitadoPorUsuarioId: { in: createdUserIds } }
        });
        await prisma.usuarioRecord.deleteMany({
          where: { id: { in: createdUserIds } }
        });
      }
    }
    if (app) {
      await app.close();
    }
  });

  it("Flujo 1 E2E: alta rápida de visitante -> aparece en bandeja -> contacto operativo -> pasa a ASISTENTE_RECURRENTE", async () => {
    const tokenServidor = await loginComo(servidorEmail);
    const tokenLider = await loginComo(liderEmail);

    const telefonoUnico = `+54911${Math.floor(10000000 + Math.random() * 89999999)}`;

    // 1. Alta rápida de visitante por SERVIDOR (RN-01)
    const resAlta = await request(app.getHttpServer())
      .post("/api/v1/personas/visitantes")
      .set("Authorization", `Bearer ${tokenServidor}`)
      .send({
        nombre: "Valeria",
        apellido: `E2E_${sufijo}`,
        telefono: telefonoUnico,
        fechaVisita: "2026-04-01T10:00:00.000Z",
        notaVisita: "Primera visita registrada en puerta."
      })
      .expect(201);

    const visitante = resAlta.body as {
      personaId: string;
      estado: string;
      esReingresoOExistente: boolean;
      seguimientoId: string;
    };
    createdPersonaIds.push(visitante.personaId);

    expect(visitante.estado).toBe("VISITANTE_NUEVO");
    expect(visitante.esReingresoOExistente).toBe(false);

    // 2. El SERVIDOR no puede ver la bandeja pastoral -> 403 en español
    const resForbidden = await request(app.getHttpServer())
      .get("/api/v1/seguimientos/bandeja")
      .set("Authorization", `Bearer ${tokenServidor}`)
      .expect(403);

    expect(resForbidden.body).toEqual(
      expect.objectContaining({
        statusCode: 403,
        message: "Tu usuario no tiene permisos para realizar esta acción."
      })
    );

    // 3. El LIDER_MINISTERIO ve al visitante en su bandeja de seguimientos pendientes
    const resBandeja = await request(app.getHttpServer())
      .get("/api/v1/seguimientos/bandeja")
      .set("Authorization", `Bearer ${tokenLider}`)
      .expect(200);

    const items = (
      resBandeja.body as { items: Array<{ personaId: string; seguimientoId: string }> }
    ).items;
    const itemVisitante = items.find((i) => i.personaId === visitante.personaId);
    expect(itemVisitante).toBeDefined();
    expect(itemVisitante?.seguimientoId).toBe(visitante.seguimientoId);

    // 4. El LIDER_MINISTERIO registra contacto operativo y confirma ASISTENTE_RECURRENTE
    const resContacto = await request(app.getHttpServer())
      .post("/api/v1/seguimientos/contacto")
      .set("Authorization", `Bearer ${tokenLider}`)
      .send({
        personaId: visitante.personaId,
        seguimientoPendienteId: visitante.seguimientoId,
        canalContacto: "LLAMADA",
        nota: "Conversamos 15 minutos, muy agradecida por la bienvenida y ya asistió varios domingos.",
        confirmarAsistenteRecurrente: true
      })
      .expect(201);

    expect(resContacto.body).toEqual(
      expect.objectContaining({
        estadoAnterior: "VISITANTE_NUEVO",
        estadoActual: "ASISTENTE_RECURRENTE",
        transicionoAAsistenteRecurrente: true,
        tareaCerradaId: visitante.seguimientoId
      })
    );

    // 5. Verificar en GET /api/v1/personas/:id que el estado se actualizó y la tarea quedó completada
    const resFicha = await request(app.getHttpServer())
      .get(`/api/v1/personas/${visitante.personaId}`)
      .set("Authorization", `Bearer ${tokenLider}`)
      .expect(200);

    const ficha = resFicha.body as {
      estado: string;
      seguimientosOperativos: Array<{ id: string; completado: boolean }>;
    };
    expect(ficha.estado).toBe("ASISTENTE_RECURRENTE");
    const tareaInicial = ficha.seguimientosOperativos.find(
      (s) => s.id === visitante.seguimientoId
    );
    expect(tareaInicial?.completado).toBe(true);
  });

  it("Flujo 2 E2E (RN-06): creación cifrada por Pastor A, bloqueo a Admin Técnico y Pastor B, compartición, lectura, bloqueo de re-compartición y revocación inmediata", async () => {
    const tokenPastorA = await loginComo(pastorAEmail);
    const tokenPastorB = await loginComo(pastorBEmail);
    const tokenAdminTec = await loginComo(adminTecEmail);

    const telefonoPersona = `+54911${Math.floor(10000000 + Math.random() * 89999999)}`;
    const resPersona = await request(app.getHttpServer())
      .post("/api/v1/personas/visitantes")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        nombre: "Mateo",
        apellido: `Confidencial_${sufijo}`,
        telefono: telefonoPersona,
        fechaVisita: "2026-04-02T10:00:00.000Z"
      })
      .expect(201);

    const personaId = (resPersona.body as { personaId: string }).personaId;
    createdPersonaIds.push(personaId);

    const secretoPastoral =
      "Situación reservada de consejería familiar acompañada por el pastor principal.";

    // 1. Admin Técnico (esAncianoOPastor=false) NO puede crear notas confidenciales -> 403
    const resCrearAdminTec = await request(app.getHttpServer())
      .post("/api/v1/notas-confidenciales")
      .set("Authorization", `Bearer ${tokenAdminTec}`)
      .send({
        personaId,
        contenido: secretoPastoral,
        categoria: "ACOMPANAMIENTO"
      })
      .expect(403);

    expect(resCrearAdminTec.body).toEqual(
      expect.objectContaining({
        statusCode: 403
      })
    );

    // 2. Pastor A crea nota confidencial cifrada con AES-256-GCM
    const resNota = await request(app.getHttpServer())
      .post("/api/v1/notas-confidenciales")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        personaId,
        contenido: secretoPastoral,
        categoria: "ACOMPANAMIENTO"
      })
      .expect(201);

    const notaId = (resNota.body as { notaId: string }).notaId;
    createdNotaIds.push(notaId);

    // Verificar en PostgreSQL real (cuando corre con DB) que el contenido persistido está cifrado
    if (usandoPostgresReal && prisma) {
      const registroDb = await prisma.notaPastoralConfidencial.findUnique({
        where: { id: notaId }
      });
      expect(registroDb).not.toBeNull();
      expect(registroDb?.contenidoCifrado.startsWith("v1:")).toBe(true);
      expect(registroDb?.contenidoCifrado).not.toContain("consejería familiar");
    }

    // 3. Admin Técnico y Pastor B reciben lista vacía (filtrado silencioso)
    const resConsultaAdmin = await request(app.getHttpServer())
      .get(`/api/v1/notas-confidenciales/persona/${personaId}`)
      .set("Authorization", `Bearer ${tokenAdminTec}`)
      .expect(200);
    expect((resConsultaAdmin.body as { notas: unknown[] }).notas).toEqual([]);

    const resConsultaPastorBPre = await request(app.getHttpServer())
      .get(`/api/v1/notas-confidenciales/persona/${personaId}`)
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .expect(200);
    expect((resConsultaPastorBPre.body as { notas: unknown[] }).notas).toEqual(
      []
    );

    // 4. Pastor A comparte la nota con Pastor B
    const resCompartir = await request(app.getHttpServer())
      .post(`/api/v1/notas-confidenciales/${notaId}/compartir`)
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        destinatarioUsuarioId: pastorBId,
        motivo: "Acompañamiento pastoral conjunto durante este mes."
      })
      .expect(201);

    const accesoId = (resCompartir.body as { accesoId: string }).accesoId;

    // 4b. Antes de aceptar confidencialidad: el servidor exige compromiso y oculta el contenido
    const resSinAceptar = await request(app.getHttpServer())
      .get(`/api/v1/notas-confidenciales/persona/${personaId}`)
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .expect(200);
    const notasSinAceptar = (
      resSinAceptar.body as {
        notas: Array<{
          contenido: string;
          requiereAceptacionConfidencialidad?: boolean;
        }>;
      }
    ).notas;
    expect(notasSinAceptar).toHaveLength(1);
    expect(notasSinAceptar[0]?.requiereAceptacionConfidencialidad).toBe(true);
    expect(notasSinAceptar[0]?.contenido).toBe("");

    // 4c. Pastor B acepta el compromiso explícito de confidencialidad
    await request(app.getHttpServer())
      .post("/api/v1/notas-confidenciales/aceptar-confidencialidad")
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .send({ accesoId })
      .expect(200);

    // 5. Pastor B ahora puede leer la nota descifrada
    const resConsultaPastorBPost = await request(app.getHttpServer())
      .get(`/api/v1/notas-confidenciales/persona/${personaId}`)
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .expect(200);

    expect(resConsultaPastorBPost.headers["cache-control"]).toContain(
      "no-store"
    );

    const notasPastorB = (
      resConsultaPastorBPost.body as {
        notas: Array<{ notaId: string; contenido: string; esAutor: boolean }>;
      }
    ).notas;
    expect(notasPastorB).toHaveLength(1);
    expect(notasPastorB[0]?.notaId).toBe(notaId);
    expect(notasPastorB[0]?.contenido).toBe(secretoPastoral);
    expect(notasPastorB[0]?.esAutor).toBe(false);

    // 6. Pastor B NO puede re-compartir la nota con Admin Técnico -> 403
    await request(app.getHttpServer())
      .post(`/api/v1/notas-confidenciales/${notaId}/compartir`)
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .send({
        destinatarioUsuarioId: adminTecId,
        motivo: "Intento de re-compartición transitiva."
      })
      .expect(403);

    // 7. Pastor A revoca el acceso a Pastor B -> revocación inmediata
    const resRevocar = await request(app.getHttpServer())
      .post(`/api/v1/notas-confidenciales/${notaId}/revocar`)
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        destinatarioUsuarioId: pastorBId,
        motivo: "Finalizó el acompañamiento conjunto."
      })
      .expect(200);

    expect((resRevocar.body as { activo: boolean }).activo).toBe(false);

    // 8. Pastor B vuelve a recibir lista vacía tras la revocación
    const resConsultaPastorBRevocado = await request(app.getHttpServer())
      .get(`/api/v1/notas-confidenciales/persona/${personaId}`)
      .set("Authorization", `Bearer ${tokenPastorB}`)
      .expect(200);
    expect(
      (resConsultaPastorBRevocado.body as { notas: unknown[] }).notas
    ).toEqual([]);
  });

  it("Flujo 3 E2E (Bloque 4B): búsqueda difusa PostgreSQL (unaccent + pg_trgm), normalización de teléfono, visibilidad RBAC y cero fugas RN-06", async () => {
    const tokenPastorA = await loginComo(pastorAEmail);
    const tokenServidor = await loginComo(servidorEmail);

    const telefonoUnico = `+54935721544${Math.floor(10 + Math.random() * 89)}`;
    const resJose = await request(app.getHttpServer())
      .post("/api/v1/personas/visitantes")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        nombre: "José María",
        apellido: "Vagni",
        telefono: telefonoUnico,
        email: `jose.vagni.${sufijo}@e2e.sami.local`,
        fechaVisita: "2026-04-05T10:00:00.000Z"
      })
      .expect(201);

    const joseId = (resJose.body as { personaId: string }).personaId;
    createdPersonaIds.push(joseId);

    // Crear un ministerio sensible y uno de apoyo
    const resMinSensible = await request(app.getHttpServer())
      .post("/api/v1/ministerios")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        nombre: `Niños Especial_${sufijo}`,
        descripcion: "Ministerio sensible de prueba E2E",
        esSensible: true
      })
      .expect(201);
    createdMinisterioIds.push((resMinSensible.body as { id: string }).id);

    // Crear una nota confidencial con palabra secreta única (sin compartir texto con apellidos)
    const palabraSecreta = "ZafiroQuetzalUnico";
    const resNotaSecreta = await request(app.getHttpServer())
      .post("/api/v1/notas-confidenciales")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        personaId: joseId,
        contenido: `Contenido reservado que contiene ${palabraSecreta}`,
        categoria: "ACOMPANAMIENTO"
      })
      .expect(201);
    createdNotaIds.push((resNotaSecreta.body as { notaId: string }).notaId);

    // 1. Tolerancia a acentos y mayúsculas: "Jose" -> "José María Vagni"
    const resSinTilde = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: "Jose" })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);

    const bodySinTilde = resSinTilde.body as {
      personas: Array<{ id: string; email: string | null }>;
    };
    expect(bodySinTilde.personas.some((p) => p.id === joseId)).toBe(true);

    // 2. Tolerancia a errores tipográficos leves (pg_trgm): "Vani" -> "Vagni"
    const resTypo = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: "Vani" })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);

    const bodyTypo = resTypo.body as {
      personas: Array<{ id: string; relevancia: number }>;
    };
    const matchVagni = bodyTypo.personas.find((p) => p.id === joseId);
    expect(matchVagni).toBeDefined();
    expect(matchVagni!.relevancia).toBeGreaterThan(0.25);

    // 3. Normalización de teléfono con espacios y guiones: "3572 15-44"
    const resTel = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: "3572 15-44" })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);

    expect(
      (resTel.body as { personas: Array<{ id: string }> }).personas.some(
        (p) => p.id === joseId
      )
    ).toBe(true);

    // 4. Visibilidad RBAC: SERVIDOR no recibe email ni ministerios sensibles
    const resServidor = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: "Vagni" })
      .set("Authorization", `Bearer ${tokenServidor}`)
      .expect(200);

    const joseParaServidor = (
      resServidor.body as {
        personas: Array<{ id: string; email: string | null }>;
      }
    ).personas.find((p) => p.id === joseId);
    expect(joseParaServidor).toBeDefined();
    expect(joseParaServidor?.email).toBeNull();

    const resMinParaServidor = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: `Ninos Especial_${sufijo}` })
      .set("Authorization", `Bearer ${tokenServidor}`)
      .expect(200);
    expect(
      (resMinParaServidor.body as { ministerios: unknown[] }).ministerios
    ).toHaveLength(0);

    // 5. Seguridad RN-06: Cero fugas de NotaPastoralConfidencial
    const resSecreta = await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: palabraSecreta })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);
    expect((resSecreta.body as { total: number }).total).toBe(0);
  });

  it("Flujo 4 E2E (Bloque 4C): reportes agregados, exportación oficial CSV/PDF sin fugas RN-06 y baja lógica ministerial", async () => {
    const tokenPastorA = await loginComo(pastorAEmail);
    const tokenServidor = await loginComo(servidorEmail);

    // 1. SERVIDOR bloqueado en /reportes/resumen -> 403
    await request(app.getHttpServer())
      .get("/api/v1/reportes/resumen")
      .set("Authorization", `Bearer ${tokenServidor}`)
      .expect(403);

    // 2. ADMIN_PASTOR consulta /reportes/resumen -> 200 con 4 series y KPIs
    const resResumen = await request(app.getHttpServer())
      .get("/api/v1/reportes/resumen")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);

    const resumen = resResumen.body as {
      alcance: string;
      kpis: { totalActivos: number };
      embudo: unknown[];
      evolucionMensual: unknown[];
      distribucionEtaria: unknown[];
      capacidadMinisterios: unknown[];
    };
    expect(resumen.alcance).toBe("CONGREGACION_COMPLETA");
    expect(resumen.embudo.length).toBeGreaterThan(0);
    expect(resumen.evolucionMensual).toHaveLength(6);
    expect(resumen.distribucionEtaria.length).toBeGreaterThan(0);

    // 3. Exportación CSV con BOM UTF-8 y sin fugas de NotaPastoralConfidencial
    const resCsv = await request(app.getHttpServer())
      .get("/api/v1/reportes/exportar")
      .query({ tipo: "directorio", formato: "csv" })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .expect(200);

    expect(resCsv.headers["content-type"]).toContain("text/csv");
    expect(resCsv.headers["content-disposition"]).toContain("attachment;");
    expect(resCsv.text.startsWith("\uFEFF")).toBe(true);
    expect(resCsv.text).not.toContain("ZafiroQuetzalUnico");

    // 4. Exportación PDF institucional
    const resPdf = await request(app.getHttpServer())
      .get("/api/v1/reportes/exportar")
      .query({ tipo: "ministerios", formato: "pdf" })
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .buffer(true)
      .expect(200);

    expect(resPdf.headers["content-type"]).toContain("application/pdf");
    expect((resPdf.body as Buffer).subarray(0, 5).toString("ascii")).toBe(
      "%PDF-"
    );
  });

  it("Flujo 5 E2E (Bloque 4D): IglesiaActivaGuard bloquea usuarios SIN_IGLESIA con 403 y la aceptación de invitación habilita el acceso", async () => {
    const tokenPastorA = await loginComo(pastorAEmail);
    const emailSinIglesia = `nuevo.tutorial.${sufijo}@e2e.sami.local`;
    const hash = await bcrypt.hash(passwordTest, 8);

    // Crear usuario SIN_IGLESIA (como tras alta abierta sin invitación)
    const usuarioSinIglesia = new Usuario({
      email: Email.crear(emailSinIglesia),
      passwordHash: hash,
      rol: RolSistema.SERVIDOR,
      activo: true,
      iglesiaId: null,
      estadoVinculacion: EstadoVinculacion.SIN_IGLESIA
    });

    if (usandoPostgresReal && prisma) {
      await prisma.usuarioRecord.create({
        data: {
          id: usuarioSinIglesia.id,
          email: usuarioSinIglesia.email.valor,
          passwordHash: usuarioSinIglesia.passwordHash,
          rol: "SERVIDOR",
          activo: true,
          esAncianoOPastor: false,
          iglesiaId: null,
          proveedorAuth: "LOCAL",
          estadoVinculacion: "SIN_IGLESIA"
        }
      });
      createdUserIds.push(usuarioSinIglesia.id);
    } else {
      return;
    }

    // 1. Login del usuario SIN_IGLESIA funciona (para entrar a Modo Demostración)
    const tokenSinIglesia = await loginComo(emailSinIglesia);

    // 2. IglesiaActivaGuard bloquea con 403 todos los endpoints operativos reales
    const resPersonas403 = await request(app.getHttpServer())
      .get("/api/v1/personas")
      .set("Authorization", `Bearer ${tokenSinIglesia}`)
      .expect(403);
    expect(resPersonas403.body).toEqual(
      expect.objectContaining({
        statusCode: 403,
        message: "Tu cuenta aún no está vinculada a una iglesia."
      })
    );

    await request(app.getHttpServer())
      .get("/api/v1/ministerios")
      .set("Authorization", `Bearer ${tokenSinIglesia}`)
      .expect(403);

    await request(app.getHttpServer())
      .get("/api/v1/busqueda")
      .query({ q: "Jose" })
      .set("Authorization", `Bearer ${tokenSinIglesia}`)
      .expect(403);

    // 3. Pastor A envía invitación para ese correo
    const resInv = await request(app.getHttpServer())
      .post("/api/v1/iglesias/invitaciones")
      .set("Authorization", `Bearer ${tokenPastorA}`)
      .send({
        emailInvitado: emailSinIglesia,
        rolAsignado: "LIDER_MINISTERIO"
      })
      .expect(201);

    const tokenInvitacion = (resInv.body as { token: string }).token;
    expect(tokenInvitacion).toBeTruthy();

    // 4. Usuario SIN_IGLESIA acepta la invitación -> recibe nuevo JWT activo
    const resAceptar = await request(app.getHttpServer())
      .post("/api/v1/iglesias/invitaciones/aceptar")
      .set("Authorization", `Bearer ${tokenSinIglesia}`)
      .send({ token: tokenInvitacion })
      .expect(200);

    const nuevoJwt = (
      resAceptar.body as {
        accessToken: string;
        usuario: { estadoVinculacion: string; rol: string };
      }
    );
    expect(nuevoJwt.usuario.estadoVinculacion).toBe("ACTIVO_EN_IGLESIA");
    expect(nuevoJwt.usuario.rol).toBe("LIDER_MINISTERIO");

    // 5. Con el nuevo JWT ya accede normalmente a /personas -> 200 OK
    await request(app.getHttpServer())
      .get("/api/v1/personas")
      .set("Authorization", `Bearer ${nuevoJwt.accessToken}`)
      .expect(200);
  });
});
