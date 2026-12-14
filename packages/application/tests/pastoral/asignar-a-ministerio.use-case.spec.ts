import { beforeEach, describe, expect, it } from "vitest";
import {
  BusinessRuleViolationError,
  Email,
  EstadoPersona,
  MinisterioFactory,
  PermisoDenegadoError,
  Persona,
  PersonaFactory,
  RolSistema,
  TipoSeguimiento,
  Usuario
} from "@sami/domain";
import { AsignarAMinisterioUseCase } from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

function crearUsuario(id: string, rol: RolSistema, activo = true): Usuario {
  return new Usuario({
    id,
    email: Email.crear(`${id}@iglesia.org`),
    passwordHash: "hashed::secret",
    rol,
    activo
  });
}

function crearPersona(id: string, estado: EstadoPersona): Persona {
  const { persona } = PersonaFactory.crearVisitanteNuevo({
    id,
    nombre: "Diego",
    apellido: "Castro",
    telefono: "+54 11 4999-1122",
    fechaVisita: new Date("2026-01-10T10:00:00.000Z")
  });

  if (estado === EstadoPersona.VISITANTE_NUEVO) return persona;

  persona.transicionarEstado({
    destino: EstadoPersona.ASISTENTE_RECURRENTE,
    autorId: "lider-1",
    nota: "Asistencia regular.",
    fecha: new Date("2026-02-01T10:00:00.000Z")
  });
  if (estado === EstadoPersona.ASISTENTE_RECURRENTE) return persona;

  persona.transicionarEstado({
    destino: EstadoPersona.EN_DISCIPULADO,
    autorId: "lider-1",
    nota: "En discipulado.",
    fecha: new Date("2026-03-01T10:00:00.000Z")
  });
  if (estado === EstadoPersona.EN_DISCIPULADO) return persona;

  if (estado === EstadoPersona.INACTIVO) {
    persona.transicionarEstado({
      destino: EstadoPersona.INACTIVO,
      autorId: "pastor-1",
      nota: "Ausente temporalmente.",
      fecha: new Date("2026-04-01T10:00:00.000Z")
    });
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.MIEMBRO_BAUTIZADO,
    autorId: "pastor-1",
    nota: "Bautismo local.",
    fecha: new Date("2026-04-10T10:00:00.000Z"),
    fechaBautismo: new Date("2026-04-10T09:00:00.000Z"),
    bautismoAprobadoPorId: "pastor-1"
  });
  if (estado === EstadoPersona.MIEMBRO_BAUTIZADO) return persona;

  if (estado === EstadoPersona.TRASLADADO) {
    persona.transicionarEstado({
      destino: EstadoPersona.TRASLADADO,
      autorId: "pastor-1",
      nota: "Trasladado a otra congregación.",
      fecha: new Date("2026-05-01T10:00:00.000Z")
    });
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.FALLECIDO,
    autorId: "pastor-1",
    nota: "Fallecimiento registrado.",
    fecha: new Date("2026-05-15T10:00:00.000Z")
  });
  return persona;
}

describe("AsignarAMinisterioUseCase (RN-03 + RN-04)", () => {
  let uow: FakeUnitOfWork;
  let useCase: AsignarAMinisterioUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    useCase = new AsignarAMinisterioUseCase(uow);

    await uow.repos.usuarioRepository.guardar(
      crearUsuario("admin-1", RolSistema.ADMIN_PASTOR, true)
    );
    await uow.repos.usuarioRepository.guardar(
      crearUsuario("lider-1", RolSistema.LIDER_MINISTERIO, true)
    );
    await uow.repos.usuarioRepository.guardar(
      crearUsuario("servidor-1", RolSistema.SERVIDOR, true)
    );

    await uow.repos.ministerioRepository.guardar(
      MinisterioFactory.crear({
        id: "min-multimedia",
        nombre: "Multimedia",
        esSensible: false
      })
    );
    await uow.repos.ministerioRepository.guardar(
      MinisterioFactory.crear({
        id: "min-ninos",
        nombre: "Ministerio de Niños",
        esSensible: true
      })
    );
  });

  it("asigna un MIEMBRO_BAUTIZADO como TITULAR_LIDER y registra traza de auditoría RN-04 en UnitOfWork", async () => {
    const miembro = crearPersona("p-miembro", EstadoPersona.MIEMBRO_BAUTIZADO);
    await uow.repos.personaRepository.guardar(miembro);

    const resultado = await useCase.ejecutar({
      personaId: miembro.id,
      ministerioId: "min-multimedia",
      actorUsuarioId: "lider-1",
      rolEnMinisterio: "TITULAR_LIDER",
      esExcepcionAutorizada: false,
      fechaAsignacion: new Date("2026-06-01T10:00:00.000Z")
    });

    expect(resultado.rolEnMinisterio).toBe("TITULAR_LIDER");
    expect(resultado.esExcepcionAutorizada).toBe(false);
    expect(uow.transaccionesConfirmadas).toBe(1);

    const ministerio =
      await uow.repos.ministerioRepository.buscarPorId("min-multimedia");
    expect(ministerio?.titularId).toBe(miembro.id);
    expect(ministerio?.tieneIntegranteActivo(miembro.id)).toBe(true);

    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      miembro.id
    );
    expect(seguimientos).toHaveLength(1);
    expect(seguimientos[0]?.tipo).toBe(TipoSeguimiento.ASIGNACION_MINISTERIO);
  });

  it("permite asignar EN_DISCIPULADO como SERVIDOR_COLABORADOR en ministerio NO sensible únicamente con excepción autorizada por ADMIN_PASTOR", async () => {
    const discipulo = crearPersona("p-disc", EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(discipulo);

    // Sin excepción debe bloquear
    await expect(
      useCase.ejecutar({
        personaId: discipulo.id,
        ministerioId: "min-multimedia",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: false
      })
    ).rejects.toThrowError(BusinessRuleViolationError);

    // Con excepción autorizada por ADMIN_PASTOR debe permitir
    const resultado = await useCase.ejecutar({
      personaId: discipulo.id,
      ministerioId: "min-multimedia",
      actorUsuarioId: "admin-1",
      rolEnMinisterio: "SERVIDOR_COLABORADOR",
      esExcepcionAutorizada: true,
      justificacionExcepcion:
        "Apoya con operación de consola mientras completa el curso de bautismo."
    });

    expect(resultado.esExcepcionAutorizada).toBe(true);
    expect(resultado.justificacionExcepcion).toContain("consola");
  });

  it("bloquea con PermisoDenegadoError cuando un LIDER_MINISTERIO intenta autorizar una excepción RN-03", async () => {
    const asistente = crearPersona(
      "p-asist",
      EstadoPersona.ASISTENTE_RECURRENTE
    );
    await uow.repos.personaRepository.guardar(asistente);

    await expect(
      useCase.ejecutar({
        personaId: asistente.id,
        ministerioId: "min-multimedia",
        actorUsuarioId: "lider-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: true,
        justificacionExcepcion: "Intento de excepción desde rol líder."
      })
    ).rejects.toThrowError(PermisoDenegadoError);
  });

  it("bloquea ministerio sensible (esSensible = true) o rol TITULAR_LIDER sin membresía incluso con excepción de ADMIN_PASTOR", async () => {
    const discipulo = crearPersona("p-disc-2", EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(discipulo);

    await expect(
      useCase.ejecutar({
        personaId: discipulo.id,
        ministerioId: "min-ninos",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: true,
        justificacionExcepcion: "Intento sobre ministerio sensible."
      })
    ).rejects.toThrowError(/sin excepciones/i);

    await expect(
      useCase.ejecutar({
        personaId: discipulo.id,
        ministerioId: "min-multimedia",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "TITULAR_LIDER",
        esExcepcionAutorizada: true,
        justificacionExcepcion: "Intento de titular sin membresía."
      })
    ).rejects.toThrowError(/encargado.*sin excepciones/i);
  });

  it("bloquea siempre VISITANTE_NUEVO e INACTIVO, incluso con excepción de ADMIN_PASTOR", async () => {
    const visitante = crearPersona("p-vis", EstadoPersona.VISITANTE_NUEVO);
    const inactivo = crearPersona("p-inac", EstadoPersona.INACTIVO);
    await uow.repos.personaRepository.guardar(visitante);
    await uow.repos.personaRepository.guardar(inactivo);

    await expect(
      useCase.ejecutar({
        personaId: visitante.id,
        ministerioId: "min-multimedia",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: true,
        justificacionExcepcion: "Intento sobre visitante nuevo."
      })
    ).rejects.toThrowError(/Visitante Nuevo/i);

    await expect(
      useCase.ejecutar({
        personaId: inactivo.id,
        ministerioId: "min-multimedia",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: true,
        justificacionExcepcion: "Intento sobre persona inactiva."
      })
    ).rejects.toThrowError(/estado actual es Inactivo/i);
  });

  it("evita asignaciones duplicadas activas al mismo ministerio", async () => {
    const miembro = crearPersona("p-miembro-dup", EstadoPersona.MIEMBRO_BAUTIZADO);
    await uow.repos.personaRepository.guardar(miembro);

    await useCase.ejecutar({
      personaId: miembro.id,
      ministerioId: "min-ninos",
      actorUsuarioId: "admin-1",
      rolEnMinisterio: "SERVIDOR_COLABORADOR",
      esExcepcionAutorizada: false
    });

    await expect(
      useCase.ejecutar({
        personaId: miembro.id,
        ministerioId: "min-ninos",
        actorUsuarioId: "admin-1",
        rolEnMinisterio: "SERVIDOR_COLABORADOR",
        esExcepcionAutorizada: false
      })
    ).rejects.toThrowError(/ya tiene una asignación activa/i);
  });
});
