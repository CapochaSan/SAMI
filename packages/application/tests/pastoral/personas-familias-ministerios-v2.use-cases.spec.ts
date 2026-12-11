import { describe, expect, it } from "vitest";
import {
  EstadoCivil,
  EstadoPersona,
  MinisterioFactory,
  PersonaFactory,
  RolEnMinisterio,
  RolSistema,
  Sexo,
  TipoIncorporacion,
  Usuario
} from "@sami/domain";
import {
  ActualizarDatosPersonaUseCase,
  AdministrarUsuarioUseCase,
  AsignarIntegrantesMasivoUseCase,
  AvanzarEtapaPersonaUseCase,
  EliminarPersonaPorErrorUseCase,
  GestionarGrupoFamiliarUseCase,
  ObtenerDetalleMinisterioUseCase,
  RegistrarMiembroDirectoUseCase
} from "../../src";
import { FakePasswordHasher } from "../helpers/in-memory-auth.fakes";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("Casos de uso evolución Personas, Familias y Ministerios (3 niveles)", () => {
  async function prepararEscenario() {
    const uow = new FakeUnitOfWork();
    const pastor = new Usuario({
      id: "pastor-1",
      email: "pastor@riodevida.org",
      passwordHash: "hash",
      rol: RolSistema.ADMIN_PASTOR,
      activo: true
    });
    await uow.repos.usuarioRepository.guardar(pastor);

    const { persona: visitante } = PersonaFactory.crearVisitanteNuevo({
      nombre: "Juan",
      apellido: "Pérez",
      telefono: "+54 9 351 500-0001",
      fechaVisita: new Date("2026-01-15T10:00:00Z"),
      autorId: pastor.id
    });

    const { persona: miembro } = PersonaFactory.crearVisitanteNuevo({
      nombre: "María",
      apellido: "Pérez",
      telefono: "+54 9 351 500-0002",
      fechaVisita: new Date("2025-05-01T10:00:00Z"),
      fechaNacimiento: new Date("1992-12-10T12:00:00Z"),
      autorId: pastor.id
    });
    miembro.promoverAMiembro({
      tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
      fechaBautismo: new Date("2025-10-01T10:00:00Z"),
      aprobadorId: pastor.id,
      notaPastoral: "Bautismo local"
    });

    await uow.repos.personaRepository.guardar(visitante);
    await uow.repos.personaRepository.guardar(miembro);

    return { uow, pastor, visitante, miembro };
  }

  it("actualiza datos personales y avanza etapa intermedia con trazabilidad RN-04", async () => {
    const { uow, pastor, visitante } = await prepararEscenario();
    const actualizarUC = new ActualizarDatosPersonaUseCase(uow);
    const avanzarUC = new AvanzarEtapaPersonaUseCase(uow);

    const resEdit = await actualizarUC.ejecutar({
      personaId: visitante.id,
      actorUsuarioId: pastor.id,
      datos: {
        email: "juan.perez@ejemplo.com",
        sexo: Sexo.MASCULINO,
        estadoCivil: EstadoCivil.CASADO,
        fechaNacimiento: new Date("1988-08-20T12:00:00Z")
      }
    });

    expect(resEdit.sexo).toBe("MASCULINO");
    expect(resEdit.estadoCivil).toBe("CASADO");
    expect(resEdit.email).toBe("juan.perez@ejemplo.com");

    const resEtapa = await avanzarUC.ejecutar({
      personaId: visitante.id,
      actorUsuarioId: pastor.id,
      datos: {
        destino: "ASISTENTE_RECURRENTE",
        nota: "Viene todos los domingos."
      }
    });

    expect(resEtapa.estadoActual).toBe(EstadoPersona.ASISTENTE_RECURRENTE);
    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      visitante.id
    );
    expect(seguimientos.length).toBeGreaterThanOrEqual(2);
  });

  it("crea un grupo familiar, vincula integrantes y permite desvincular", async () => {
    const { uow, pastor, visitante, miembro } = await prepararEscenario();
    const familiaUC = new GestionarGrupoFamiliarUseCase(uow);

    const creada = await familiaUC.ejecutar({
      personaId: miembro.id,
      actorUsuarioId: pastor.id,
      operacion: {
        accion: "CREAR_GRUPO",
        apellidoFamilia: "Familia Pérez",
        rolInicial: "MADRE"
      }
    });

    expect(creada.grupoFamiliar?.integrantes).toHaveLength(1);

    const vinculada = await familiaUC.ejecutar({
      personaId: miembro.id,
      actorUsuarioId: pastor.id,
      operacion: {
        accion: "AGREGAR_INTEGRANTE",
        grupoFamiliarId: creada.grupoFamiliar!.id,
        personaVinculadaId: visitante.id,
        rolFamiliar: "PADRE"
      }
    });

    expect(vinculada.grupoFamiliar?.integrantes).toHaveLength(2);

    const desvinculada = await familiaUC.ejecutar({
      personaId: miembro.id,
      actorUsuarioId: pastor.id,
      operacion: {
        accion: "QUITAR_INTEGRANTE",
        grupoFamiliarId: creada.grupoFamiliar!.id,
        personaVinculadaId: visitante.id
      }
    });

    expect(desvinculada.grupoFamiliar?.integrantes).toHaveLength(1);
  });

  it("asigna masivamente aplicando RN-03 e hidrata el portal /ministerios/[id] con 3 niveles y cumpleaños", async () => {
    const { uow, pastor, visitante, miembro } = await prepararEscenario();
    const ministerio = MinisterioFactory.crear({
      nombre: "Jóvenes",
      descripcion: "Reuniones de sábados",
      esSensible: true
    });
    await uow.repos.ministerioRepository.guardar(ministerio);

    const masivoUC = new AsignarIntegrantesMasivoUseCase(uow);

    // Intento masivo como TITULAR_LIDER: miembro pasa, visitante se omite por RN-03
    const resTitulares = await masivoUC.ejecutar({
      ministerioId: ministerio.id,
      actorUsuarioId: pastor.id,
      personaIds: [miembro.id, visitante.id],
      rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
      esExcepcionAutorizada: false
    });

    expect(resTitulares.totalAsignados).toBe(1);
    expect(resTitulares.totalOmitidos).toBe(1);

    // Visitante SÍ puede sumarse como ASISTENTE_MINISTERIO sin bautismo
    const resAsistentes = await masivoUC.ejecutar({
      ministerioId: ministerio.id,
      actorUsuarioId: pastor.id,
      personaIds: [visitante.id],
      rolEnMinisterio: RolEnMinisterio.ASISTENTE_MINISTERIO,
      esExcepcionAutorizada: false
    });

    expect(resAsistentes.totalAsignados).toBe(1);
    expect(resAsistentes.totalOmitidos).toBe(0);

    const detalleUC = new ObtenerDetalleMinisterioUseCase(
      uow.repos.ministerioRepository,
      uow.repos.personaRepository
    );
    const detalle = await detalleUC.ejecutar({
      ministerioId: ministerio.id,
      fechaReferencia: new Date("2026-12-10T12:00:00Z")
    });

    expect(detalle.kpis.totalTitulares).toBe(1);
    expect(detalle.kpis.totalAsistentes).toBe(1);
    expect(detalle.kpis.totalCumpleanosDelMes).toBe(1);
    expect(detalle.cumpleanosDelMes[0]?.esHoy).toBe(true);
  });

  it("registra un miembro bautizado directamente sin fecha de bautismo y permite eliminarlo por error con nota obligatoria", async () => {
    const { uow, pastor } = await prepararEscenario();
    const altaMiembroUC = new RegistrarMiembroDirectoUseCase(uow);
    const eliminarUC = new EliminarPersonaPorErrorUseCase(uow);

    const creado = await altaMiembroUC.ejecutar({
      nombre: "Esteban",
      apellido: "Ríos",
      telefono: "+54 9 351 888-1000",
      tipoIncorporacion: "BAUTISMO_LOCAL",
      fechaBautismo: null,
      notaPastoral: "Bautizado en 2010, fecha exacta no recordada.",
      aprobadorUsuarioId: pastor.id
    });

    expect(creado.estado).toBe("MIEMBRO_BAUTIZADO");
    expect(creado.fechaBautismo).toBeNull();

    const eliminado = await eliminarUC.ejecutar({
      personaId: creado.personaId,
      actorUsuarioId: pastor.id,
      motivo: "Se cargó por error con otro apellido."
    });

    expect(eliminado.personaId).toBe(creado.personaId);
    const recargada = await uow.repos.personaRepository.buscarPorId(
      creado.personaId
    );
    expect(recargada?.eliminado).toBe(true);
  });

  it("permite a ADMIN_PASTOR resetear contraseña, desactivar y cambiar rol de otro usuario", async () => {
    const { uow, pastor } = await prepararEscenario();
    const hasher = new FakePasswordHasher();
    const otro = new Usuario({
      id: "user-servidor-1",
      email: "servidor@riodevida.org",
      passwordHash: await hasher.hash("claveInicial123"),
      rol: RolSistema.SERVIDOR,
      activo: true
    });
    await uow.repos.usuarioRepository.guardar(otro);

    const adminUC = new AdministrarUsuarioUseCase(
      uow.repos.usuarioRepository,
      hasher
    );

    await adminUC.resetearPassword({
      actorUsuarioId: pastor.id,
      objetivoUsuarioId: otro.id,
      nuevaPassword: "NuevaClave2026!"
    });
    const actualizado1 = await uow.repos.usuarioRepository.buscarPorId(otro.id);
    expect(
      await hasher.comparar("NuevaClave2026!", actualizado1!.passwordHash)
    ).toBe(true);

    await adminUC.actualizarRol({
      actorUsuarioId: pastor.id,
      objetivoUsuarioId: otro.id,
      rol: RolSistema.LIDER_MINISTERIO,
      esAncianoOPastor: true
    });
    const actualizado2 = await uow.repos.usuarioRepository.buscarPorId(otro.id);
    expect(actualizado2?.rol).toBe(RolSistema.LIDER_MINISTERIO);
    expect(actualizado2?.esAncianoOPastor).toBe(true);

    await adminUC.cambiarEstado({
      actorUsuarioId: pastor.id,
      objetivoUsuarioId: otro.id,
      activo: false
    });
    const actualizado3 = await uow.repos.usuarioRepository.buscarPorId(otro.id);
    expect(actualizado3?.activo).toBe(false);
  });
});
