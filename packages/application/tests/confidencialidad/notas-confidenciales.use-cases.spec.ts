import { beforeEach, describe, expect, it } from "vitest";
import {
  AccesoConfidencialDenegadoError,
  ComparticionInvalidaError,
  Email,
  EstadoPersona,
  MinisterioFactory,
  Persona,
  PersonaFactory,
  RolEnMinisterio,
  RolSistema,
  Sexo,
  Telefono,
  TipoEventoAuditoriaConfidencial,
  Usuario
} from "@sami/domain";
import {
  AceptarConfidencialidadCompartidaUseCase,
  ArchivarNotasConfidencialesUseCase,
  CompartirLoteNotasConfidencialesUseCase,
  CompartirNotaPastoralUseCase,
  ConsultarNotasConfidencialesPersonaUseCase,
  CrearNotaPastoralConfidencialUseCase,
  ListarNotasConfidencialesUsuarioUseCase,
  RevocarAccesoNotaPastoralUseCase,
  RevocarReglaComparticionUseCase
} from "../../src";
import {
  FakeCipherService,
  InMemoryNotaPastoralRepository
} from "../helpers/in-memory-nota-pastoral";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("Casos de Uso RN-06: Confidencialidad y Secreto Pastoral (Bloque 3 completo)", () => {
  let uow: FakeUnitOfWork;
  let notasRepo: InMemoryNotaPastoralRepository;
  let cipherService: FakeCipherService;

  let crearNotaUC: CrearNotaPastoralConfidencialUseCase;
  let compartirNotaUC: CompartirNotaPastoralUseCase;
  let revocarAccesoUC: RevocarAccesoNotaPastoralUseCase;
  let consultarNotasUC: ConsultarNotasConfidencialesPersonaUseCase;
  let listarNotasUsuarioUC: ListarNotasConfidencialesUsuarioUseCase;
  let compartirLoteUC: CompartirLoteNotasConfidencialesUseCase;
  let revocarReglaUC: RevocarReglaComparticionUseCase;
  let aceptarConfidencialidadUC: AceptarConfidencialidadCompartidaUseCase;
  let archivarNotasUC: ArchivarNotasConfidencialesUseCase;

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
    listarNotasUsuarioUC = new ListarNotasConfidencialesUsuarioUseCase(
      uow,
      cipherService
    );
    compartirLoteUC = new CompartirLoteNotasConfidencialesUseCase(uow);
    revocarReglaUC = new RevocarReglaComparticionUseCase(uow);
    aceptarConfidencialidadUC = new AceptarConfidencialidadCompartidaUseCase(
      uow
    );
    archivarNotasUC = new ArchivarNotasConfidencialesUseCase(uow);

    const persona1 = new Persona({
      id: "persona-1",
      nombre: "Lucía",
      apellido: "Romero",
      telefono: Telefono.crear("+54 11 4777-8899"),
      fechaVisita: new Date("2026-01-10T10:00:00.000Z"),
      fechaNacimiento: new Date("2001-05-10T00:00:00.000Z"), // ~25 años
      sexo: Sexo.FEMENINO,
      estado: EstadoPersona.MIEMBRO_BAUTIZADO,
      fechaBautismo: new Date("2024-03-10T00:00:00.000Z"),
      bautismoAprobadoPorId: "pastor-autor"
    });
    const { persona: persona2 } = PersonaFactory.crearVisitanteNuevo({
      id: "persona-2",
      nombre: "Tomás",
      apellido: "Peralta",
      telefono: "+54 11 4777-8800",
      fechaVisita: new Date("2026-02-10T10:00:00.000Z"),
      fechaNacimiento: new Date("1985-08-20T00:00:00.000Z") // ~41 años
    });
    await uow.repos.personaRepository.guardar(persona1);
    await uow.repos.personaRepository.guardar(persona2);

    const minAdos = MinisterioFactory.crear({
      id: "min-ados",
      nombre: "Ministerio Adolescentes"
    });
    minAdos.incorporarMiembro(persona1, {
      rolEnMinisterio: RolEnMinisterio.SERVIDOR_COLABORADOR,
      asignadoPorId: "pastor-autor"
    });
    await uow.repos.ministerioRepository.guardar(minAdos);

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

    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "lider-consejero",
        email: Email.crear("lider.consejero@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.LIDER_MINISTERIO,
        activo: true,
        esAncianoOPastor: false
      })
    );

    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "miembro-comun",
        email: Email.crear("miembro@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.MIEMBRO,
        activo: true,
        esAncianoOPastor: false
      })
    );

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

  it("crea una nota confidencial cifrada, registra CREACION en auditoría ciega y NO escribe en Seguimiento público (RN-04)", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "ACOMPANAMIENTO",
      fechaCreacion: new Date("2026-04-01T12:00:00.000Z")
    });

    expect(creada.autorUsuarioId).toBe("pastor-autor");
    expect(creada.categoria).toBe("ACOMPANAMIENTO");

    const persistida = await notasRepo.buscarPorId(creada.notaId);
    expect(persistida?.contenidoCifrado).not.toContain("crisis familiar");
    expect(persistida?.contenidoCifrado.startsWith("CIPHER_V1::")).toBe(true);

    const seguimientosPublicos =
      await uow.repos.seguimientoRepository.listarPorPersona("persona-1");
    expect(seguimientosPublicos).toHaveLength(0);

    const auditorias = await notasRepo.listarAuditoriaPorNota(creada.notaId);
    expect(auditorias[0]?.tipoEvento).toBe(
      TipoEventoAuditoriaConfidencial.CREACION
    );
  });

  it("impide crear notas confidenciales a un ADMIN_PASTOR técnico sin esAncianoOPastor", async () => {
    await expect(
      crearNotaUC.ejecutar({
        personaId: "persona-1",
        autorUsuarioId: "admin-tecnico",
        contenido: TEXTO_SENSIBLE,
        categoria: "ACOMPANAMIENTO"
      })
    ).rejects.toThrowError(AccesoConfidencialDenegadoError);
  });

  it("devuelve lista vacía a un ADMIN_PASTOR técnico que NO es autor sin revelar notas ocultas", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "MATRIMONIAL_FAMILIAR"
    });

    const consultaAdminTecnico = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "admin-tecnico"
    });

    expect(consultaAdminTecnico.notas).toEqual([]);
    const auditorias = await notasRepo.listarAuditoriaPorNota(creada.notaId);
    expect(
      auditorias.filter(
        (a) => a.tipoEvento === TipoEventoAuditoriaConfidencial.LECTURA_CONSULTADA
      )
    ).toHaveLength(0);
  });

  it("exige compromiso de confidencialidad antes de descifrar notas compartidas y revoca en el acto", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "CRISIS_SALUD",
      fechaCreacion: new Date("2026-04-01T10:00:00.000Z")
    });

    const compartida = await compartirNotaUC.ejecutar({
      notaId: creada.notaId,
      actorUsuarioId: "pastor-autor",
      destinatarioUsuarioId: "lider-consejero",
      motivo: "Acompañamiento pastoral conjunto autorizado.",
      fecha: new Date("2026-04-02T10:00:00.000Z")
    });
    expect(compartida.activo).toBe(true);

    // Antes de aceptar confidencialidad: el servidor NO entrega contenido ni audita lectura
    const sinAceptar = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "lider-consejero"
    });
    expect(sinAceptar.notas).toHaveLength(1);
    expect(sinAceptar.notas[0]?.requiereAceptacionConfidencialidad).toBe(true);
    expect(sinAceptar.notas[0]?.contenido).toBe("");

    // Acepta compromiso explícito de confidencialidad
    await aceptarConfidencialidadUC.ejecutar({
      actorUsuarioId: "lider-consejero",
      datos: { accesoId: compartida.accesoId }
    });

    const consultaAutorizada = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "lider-consejero"
    });
    expect(consultaAutorizada.notas[0]?.requiereAceptacionConfidencialidad).toBe(
      false
    );
    expect(consultaAutorizada.notas[0]?.contenido).toBe(TEXTO_SENSIBLE);

    // Bloquea re-compartición transitiva
    await expect(
      compartirNotaUC.ejecutar({
        notaId: creada.notaId,
        actorUsuarioId: "lider-consejero",
        destinatarioUsuarioId: "lider-tercero",
        motivo: "Intento de re-compartir"
      })
    ).rejects.toThrowError(AccesoConfidencialDenegadoError);

    // Revocación inmediata
    await revocarAccesoUC.ejecutar({
      notaId: creada.notaId,
      actorUsuarioId: "pastor-autor",
      destinatarioUsuarioId: "lider-consejero",
      motivo: "Cierre de acompañamiento."
    });

    const consultaPosterior = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "lider-consejero"
    });
    expect(consultaPosterior.notas).toEqual([]);
  });

  it("comparte por lote filtrado de un ministerio, aísla el resto de notas, propaga futuras notas y revoca regla completa", async () => {
    const notaMin1 = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: "Nota 1 de persona en Ministerio Adolescentes",
      categoria: "DISCIPLINA",
      fechaCreacion: new Date("2026-06-01T10:00:00.000Z")
    });
    const notaOtraPersona = await crearNotaUC.ejecutar({
      personaId: "persona-2",
      autorUsuarioId: "pastor-autor",
      contenido: "Nota privada de otra persona fuera del ministerio",
      categoria: "SEGUIMIENTO_PASTORAL",
      fechaCreacion: new Date("2026-06-02T10:00:00.000Z")
    });

    // Compartir solo nota de persona-1 (Ministerio Adolescentes) con opción incluirFuturasNotas
    const lote = await compartirLoteUC.ejecutar({
      actorUsuarioId: "pastor-autor",
      datos: {
        notaIds: [notaMin1.notaId],
        destinatarioUsuarioId: "lider-consejero",
        tipoAlcance: "LOTE_FILTRO",
        personaId: "persona-1",
        ministerioId: "min-ados",
        etiquetaResumen: "Ministerio Adolescentes (1 nota)",
        incluirFuturasNotas: true,
        motivo: "Traspaso pastoral de ministerio"
      }
    });
    expect(lote.notasCompartidasCount).toBe(1);

    // Aceptar confidencialidad sobre la regla
    await aceptarConfidencialidadUC.ejecutar({
      actorUsuarioId: "lider-consejero",
      datos: { reglaComparticionId: lote.regla.id }
    });

    // Crear nueva nota sobre persona-1: debe compartirse automáticamente
    const notaFutura = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: "Nota futura sobre persona-1 incluida automáticamente",
      categoria: "ACOMPANAMIENTO",
      fechaCreacion: new Date("2026-06-05T10:00:00.000Z")
    });

    const vistaLider = await listarNotasUsuarioUC.ejecutar({
      solicitanteUsuarioId: "lider-consejero"
    });
    expect(vistaLider.misNotas).toEqual([]);
    expect(vistaLider.compartidasConmigo.map((n) => n.notaId)).toEqual(
      expect.arrayContaining([notaMin1.notaId, notaFutura.notaId])
    );
    expect(
      vistaLider.compartidasConmigo.some(
        (n) => n.notaId === notaOtraPersona.notaId
      )
    ).toBe(false);

    // Revocar regla completa: pierde acceso a ambas notas en el acto
    const rev = await revocarReglaUC.ejecutar({
      actorUsuarioId: "pastor-autor",
      datos: { reglaId: lote.regla.id, motivo: "Fin de traspaso" }
    });
    expect(rev.notasRevocadasCount).toBe(2);

    const vistaTrasRevocar = await listarNotasUsuarioUC.ejecutar({
      solicitanteUsuarioId: "lider-consejero"
    });
    expect(vistaTrasRevocar.compartidasConmigo).toEqual([]);
  });

  it("filtra simultáneamente con operador AND (Ministerio + Edad + Categoría) y separa Notas Activas de Archivo", async () => {
    const n1 = await crearNotaUC.ejecutar({
      personaId: "persona-1", // min-ados, edad ~25, FEMENINO
      autorUsuarioId: "pastor-autor",
      contenido: "Nota activa que coincide con todo",
      categoria: "DISCIPLINA",
      fechaCreacion: new Date("2026-07-01T10:00:00.000Z")
    });
    const n2 = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: "Nota que será archivada",
      categoria: "DISCIPLINA",
      fechaCreacion: new Date("2026-07-02T10:00:00.000Z")
    });
    await crearNotaUC.ejecutar({
      personaId: "persona-2",
      autorUsuarioId: "pastor-autor",
      contenido: "Nota de persona fuera de filtros",
      categoria: "ACOMPANAMIENTO",
      fechaCreacion: new Date("2026-07-03T10:00:00.000Z")
    });

    await archivarNotasUC.ejecutar({
      actorUsuarioId: "pastor-autor",
      datos: { notaIds: [n2.notaId], archivar: true }
    });

    const filtrado = await listarNotasUsuarioUC.ejecutar({
      solicitanteUsuarioId: "pastor-autor",
      filtros: {
        ministerioId: "min-ados",
        edadMin: 18,
        edadMax: 29,
        categoria: "DISCIPLINA"
      },
      fechaConsulta: new Date("2026-12-01T00:00:00.000Z")
    });

    expect(filtrado.misNotas.map((n) => n.notaId)).toEqual([n1.notaId]);
    expect(filtrado.archivadas.map((n) => n.notaId)).toEqual([n2.notaId]);

    // En Ficha de Persona también separa activas vs archivadasCount
    const fichaPersona = await consultarNotasUC.ejecutar({
      personaId: "persona-1",
      solicitanteUsuarioId: "pastor-autor"
    });
    expect(fichaPersona.notas.map((n) => n.notaId)).toEqual([n1.notaId]);
    expect(fichaPersona.archivadasCount).toBe(1);
    expect(fichaPersona.notasArchivadas?.map((n) => n.notaId)).toEqual([
      n2.notaId
    ]);
  });

  it("impide compartir con usuario inactivo o con rol sin privilegios de liderazgo/pastoral", async () => {
    const creada = await crearNotaUC.ejecutar({
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenido: TEXTO_SENSIBLE,
      categoria: "SEGUIMIENTO_PASTORAL"
    });

    await expect(
      compartirNotaUC.ejecutar({
        notaId: creada.notaId,
        actorUsuarioId: "pastor-autor",
        destinatarioUsuarioId: "usuario-inactivo",
        motivo: "Intento con usuario inactivo."
      })
    ).rejects.toThrowError(ComparticionInvalidaError);

    await expect(
      compartirNotaUC.ejecutar({
        notaId: creada.notaId,
        actorUsuarioId: "pastor-autor",
        destinatarioUsuarioId: "miembro-comun",
        motivo: "Intento hacia cuenta MIEMBRO."
      })
    ).rejects.toThrowError(ComparticionInvalidaError);
  });
});
