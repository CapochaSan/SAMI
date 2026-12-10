import { beforeEach, describe, expect, it } from "vitest";
import {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError,
  Email,
  PersonaFactory,
  RolSistema,
  TipoEventoAuditoriaConfidencial,
  Usuario
} from "@sami/domain";
import {
  CompartirNotaPastoralUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  RevocarAccesoNotaPastoralUseCase
} from "../../src";
import {
  FakeCipherService,
  InMemoryNotaPastoralRepository
} from "../helpers/in-memory-nota-pastoral";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("Casos de Uso RN-06: Confidencialidad y Secreto Pastoral (ACL individual revocable)", () => {
  let uow: FakeUnitOfWork;
  let notasRepo: InMemoryNotaPastoralRepository;
  let cipherService: FakeCipherService;

  let crearNotaUC: CrearNotaPastoralConfidencialUseCase;
  let compartirNotaUC: CompartirNotaPastoralUseCase;
  let revocarAccesoUC: RevocarAccesoNotaPastoralUseCase;
  let consultarNotasUC: ConsultarNotasConfidencialesPersonaUseCase;

  const TEXTO_SENSIBLE =
    "Conversación privada sobre crisis familiar y proceso de restauración espiritual.";

  beforeEach(async () => {
    notasRepo = new InMemoryNotaPastoralRepository();
    uow = new FakeUnitOfWork({ notasPastorales: notasRepo });
    cipherService = new FakeCipherService();

    crearNotaUC = new CrearNotaPastoralConfidencialUseCase(uow, cipherService);
    compartirNotaUC = new CompartirNotaPastoralUseCase(uow);
    revocarAccesoUC = new RevocarAccesoNotaPastoralUseCase(uow);
    consultarNotasUC = new ConsultarNotasConfidencialesPersonaUseCase(
      uow,
      cipherService
    );

    const { persona } = PersonaFactory.crearVisitanteNuevo({
      id: "persona-1",
      nombre: "Lucía",
      apellido: "Romero",
      telefono: "+54 11 4777-8899",
      fechaVisita: new Date("2026-01-10T10:00:00.000Z")
    });
    await uow.repos.personaRepository.guardar(persona);

    // Pastor / Anciano con habilitación pastoral
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "pastor-autor",
        email: Email.crear("pastor.juan@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true
      })
    );

    // Administrador técnico SIN habilitación pastoral y que NO es autor
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "admin-tecnico",
        email: Email.crear("soporte.admin@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: false
      })
    );

    // Usuario/miembro destinatario activo (ej. consejero o miembro designado)
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "miembro-consejero",
        email: Email.crear("consejero@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.MIEMBRO,
        activo: true,
        esAncianoOPastor: false
      })
    );

    // Tercero no autorizado
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "lider-tercero",
        email: Email.crear("lider.tercero@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.LIDER_MINISTERIO,
        activo: true,
        esAncianoOPastor: false
      })
    );

    // Usuario inactivo
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "usuario-inactivo",
        email: Email.crear("inactivo@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.LIDER_MINISTERIO,
        activo: false,
        esAncianoOPastor: false
      })
    );
  });

  it("crea una nota confidencial cifrada, registra CREACION en auditoría ciega y NO escribe en la tabla pública de Seguimiento (RN-04)", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "CONSEJERIA_PASTORAL",
      fechaCreacion: new Date("2026-04-01T12:00:00.000Z")
    });

    expect(creada.autorUsuarioId).toBe("pastor-autor");
    expect(uow.transaccionesConfirmadas).toBe(1);

    // Verificar cifrado en reposo
    const persistida = await notasRepo.buscarPorId(creada.notaId);
    expect(persistida).not.toBeNull();
    expect(persistida?.contenidoCifrado).not.toContain("crisis familiar");
    expect(persistida?.contenidoCifrado.startsWith("CIPHER_V1::")).toBe(true);

    // Verificar aislamiento total respecto de Seguimiento público (RN-04)
    const seguimientosPublicos =
      await uow.repos.seguimientoRepository.listarPorPersona("persona-1");
    expect(seguimientosPublicos).toHaveLength(0);

    // Verificar auditoría ciega CREACION sin texto plano
    const auditorias = await notasRepo.listarAuditoriaPorNota(creada.notaId);
    expect(auditorias).toHaveLength(1);
    expect(auditorias[0]?.tipoEvento).toBe(
      TipoEventoAuditoriaConfidencial.CREACION
    );
    expect(JSON.stringify(auditorias[0])).not.toContain("crisis familiar");
  });

  it("impide crear notas confidenciales a un ADMIN_PASTOR técnico sin habilitación pastoral (esAncianoOPastor = false)", async () => {
    await expect(
      crearNotaUC.ejecutar({
        personaId: "persona-1",
        autorUsuarioId: "admin-tecnico",
        contenido: TEXTO_SENSIBLE,
        categoria: "CONSEJERIA_PASTORAL"
      })
    ).rejects.toThrowError(AccesoConfidencialDenegadoError);
  });

  it("devuelve lista vacía a un ADMIN_PASTOR técnico que NO es autor sin revelar la existencia de notas ocultas", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "FAMILIAR"
    });

    const consultaAdminTecnico = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "admin-tecnico"
    });

    expect(consultaAdminTecnico.notas).toEqual([]);

    // No debe haberse registrado ningún evento LECTURA_CONSULTADA para el admin técnico
    const auditorias = await notasRepo.listarAuditoriaPorNota(creada.notaId);
    expect(
      auditorias.filter(
        (a) => a.tipoEvento === TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA
      )
    ).toHaveLength(0);
  });

  it("cubre el ciclo completo: compartición con usuario/miembro, lectura descifrada, bloqueo de re-compartición, revocación inmediata y bloqueo posterior", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "SALUD_EMOCIONAL",
      fechaCreacion: new Date("2026-04-01T10:00:00.000Z")
    });

    // 1. Antes de compartir, el consejero recibe lista vacía
    const consultaPrevia = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "miembro-consejero"
    });
    expect(consultaPrevia.notas).toHaveLength(0);

    // 2. El autor comparte la nota con el consejero
    const compartida = await compartirNotaUC.ejecutar({
      notaId: creada.notaId,
      actorUsuarioId: "pastor-autor",
      destinatarioUsuarioId: "miembro-consejero",
      motivo: "Acompañamiento pastoral conjunto autorizado por la familia.",
      fecha: new Date("2026-04-02T10:00:00.000Z")
    });
    expect(compartida.activo).toBe(true);

    // 3. El consejero ahora puede leer el contenido descifrado
    const consultaAutorizada = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "miembro-consejero",
      fechaConsulta: new Date("2026-04-03T09:00:00.000Z")
    });
    expect(consultaAutorizada.notas).toHaveLength(1);
    expect(consultaAutorizada.notas[0]?.contenido).toBe(TEXTO_SENSIBLE);
    expect(consultaAutorizada.notas[0]?.esAutor).toBe(false);

    // 4. Bloqueo de re-compartición transitiva por parte del destinatario
    await expect(
      compartirNotaUC.ejecutar({
        notaId: creada.notaId,
        actorUsuarioId: "miembro-consejero",
        destinatarioUsuarioId: "lider-tercero",
        motivo: "Intento de re-compartir con un tercero."
      })
    ).rejects.toThrowError(AccesoConfidencialDenegadoError);

    // 5. Revocación inmediata por el autor
    const revocada = await revocarAccesoUC.ejecutar({
      notaId: creada.notaId,
      actorUsuarioId: "pastor-autor",
      destinatarioUsuarioId: "miembro-consejero",
      motivo: "Concluyó el período de acompañamiento conjunto.",
      fecha: new Date("2026-04-10T18:00:00.000Z")
    });
    expect(revocada.activo).toBe(false);
    expect(revocada.fechaRevocacion).toBe("2026-04-10T18:00:00.000Z");

    // 6. Bloqueo posterior inmediato de lectura para el ex-destinatario
    const consultaPosterior = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "miembro-consejero"
    });
    expect(consultaPosterior.notas).toEqual([]);

    // 7. El autor conserva acceso completo en todo momento
    const consultaAutor = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "pastor-autor"
    });
    expect(consultaAutor.notas).toHaveLength(1);
    expect(consultaAutor.notas[0]?.contenido).toBe(TEXTO_SENSIBLE);
    expect(consultaAutor.notas[0]?.esAutor).toBe(true);

    // 8. Verificar secuencia completa de auditoría ciega sin fugas de texto plano
    const auditorias = await notasRepo.listarAuditoriaPorNota(creada.notaId);
    expect(auditorias.map((a) => a.tipoEvento)).toEqual([
      TipoEventoAuditoriaConfidencial.CREACION,
      TipoEventoAuditoriaConfidencial.ACCESO_OTORGADO,
      TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA,
      TipoEventoAuditoriaConfidencial.ACCESO_REVOCADO,
      TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA
    ]);
    for (const evento of auditorias) {
      expect(JSON.stringify(evento)).not.toContain("crisis familiar");
      expect(JSON.stringify(evento)).not.toContain("CIPHER_V1::");
    }
  });

  it("impide compartir con un usuario inactivo", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "OTRA"
    });

    await expect(
      compartirNotaUC.ejecutar({
        notaId: creada.notaId,
        actorUsuarioId: "pastor-autor",
        destinatarioUsuarioId: "usuario-inactivo",
        motivo: "Intento con usuario inactivo."
      })
    ).rejects.toThrowError(ComparticionInvalidaError);
  });
});
