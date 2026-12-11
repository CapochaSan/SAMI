import { beforeEach, describe, expect, it } from "vitest";
import {
  BusinessRuleViolationError,
  DomainError,
  Email,
  EstadoPersona,
  InvalidStateTransitionError,
  PermisoDenegadoError,
  Persona,
  PersonaFactory,
  RolSistema,
  TipoSeguimiento,
  Usuario,
  UsuarioInactivoError
} from "@sami/domain";
import { PromoverAMiembroUseCase } from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

function crearUsuario(
  id: string,
  rol: RolSistema,
  activo = true
): Usuario {
  return new Usuario({
    id,
    email: Email.crear(`${id}@iglesia.org`),
    passwordHash: "hashed::secret",
    rol,
    activo
  });
}

function crearPersonaEnEstado(estado: EstadoPersona): Persona {
  const { persona } = PersonaFactory.crearVisitanteNuevo({
    id: `persona-${estado.toLowerCase()}`,
    nombre: "Elena",
    apellido: "Morales",
    telefono: "+54 11 4555-7788",
    fechaVisita: new Date("2026-01-05T10:00:00.000Z")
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
    nota: "Comenzó discipulado.",
    fecha: new Date("2026-03-01T10:00:00.000Z")
  });
  if (estado === EstadoPersona.EN_DISCIPULADO) return persona;

  if (estado === EstadoPersona.INACTIVO) {
    persona.transicionarEstado({
      destino: EstadoPersona.INACTIVO,
      autorId: "pastor-1",
      nota: "Ausencia prolongada.",
      fecha: new Date("2026-04-01T10:00:00.000Z")
    });
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.MIEMBRO_BAUTIZADO,
    autorId: "pastor-1",
    nota: "Bautismo local.",
    fecha: new Date("2026-04-15T10:00:00.000Z"),
    fechaBautismo: new Date("2026-04-15T09:00:00.000Z"),
    bautismoAprobadoPorId: "pastor-1"
  });
  return persona;
}

describe("PromoverAMiembroUseCase (RN-02 + RN-04)", () => {
  let uow: FakeUnitOfWork;
  let useCase: PromoverAMiembroUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    useCase = new PromoverAMiembroUseCase(uow);

    await uow.repos.usuarioRepository.guardar(
      crearUsuario("pastor-1", RolSistema.ADMIN_PASTOR, true)
    );
    await uow.repos.usuarioRepository.guardar(
      crearUsuario("lider-1", RolSistema.LIDER_MINISTERIO, true)
    );
    await uow.repos.usuarioRepository.guardar(
      crearUsuario("servidor-1", RolSistema.SERVIDOR, true)
    );
    await uow.repos.usuarioRepository.guardar(
      crearUsuario("pastor-inactivo", RolSistema.ADMIN_PASTOR, false)
    );
  });

  it("promueve por BAUTISMO_LOCAL desde EN_DISCIPULADO persistiendo persona y seguimiento auditado en UnitOfWork", async () => {
    const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(persona);

    const resultado = await useCase.ejecutar({
      personaId: persona.id,
      aprobadorUsuarioId: "pastor-1",
      tipoIncorporacion: "BAUTISMO_LOCAL",
      fechaBautismo: new Date("2026-05-10T11:00:00.000Z"),
      notaPastoral: "Completó el discipulado y se bautizó con testimonio público.",
      fechaRegistro: new Date("2026-05-10T12:00:00.000Z")
    });

    expect(resultado.estadoAnterior).toBe(EstadoPersona.EN_DISCIPULADO);
    expect(resultado.estadoNuevo).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(resultado.tipoIncorporacion).toBe("BAUTISMO_LOCAL");
    expect(resultado.iglesiaOrigen).toBeNull();
    expect(uow.transaccionesConfirmadas).toBe(1);

    const actualizada = await uow.repos.personaRepository.buscarPorId(persona.id);
    expect(actualizada?.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(actualizada?.bautismoAprobadoPorId).toBe("pastor-1");

    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      persona.id
    );
    expect(seguimientos).toHaveLength(1);
    expect(seguimientos[0]?.tipo).toBe(TipoSeguimiento.CAMBIO_ESTADO);
    expect(seguimientos[0]?.autorId).toBe("pastor-1");
  });

  it("permite promover por TRASLADO_CERTIFICADO aprobado por LIDER_MINISTERIO cuando se indica iglesiaOrigen", async () => {
    const persona = crearPersonaEnEstado(EstadoPersona.ASISTENTE_RECURRENTE);
    await uow.repos.personaRepository.guardar(persona);

    const resultado = await useCase.ejecutar({
      personaId: persona.id,
      aprobadorUsuarioId: "lider-1",
      tipoIncorporacion: "TRASLADO_CERTIFICADO",
      fechaBautismo: new Date("2021-08-20T00:00:00.000Z"),
      iglesiaOrigen: "Iglesia Bautista Central de Córdoba",
      notaPastoral: "Presentó carta de traslado certificada por su pastor anterior.",
      fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
    });

    expect(resultado.estadoNuevo).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(resultado.iglesiaOrigen).toBe("Iglesia Bautista Central de Córdoba");
  });

  it("permite TRASLADO_CERTIFICADO omitiendo iglesiaOrigen (editable luego)", async () => {
    const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(persona);

    const resultado = await useCase.ejecutar({
      personaId: persona.id,
      aprobadorUsuarioId: "pastor-1",
      tipoIncorporacion: "TRASLADO_CERTIFICADO",
      fechaBautismo: new Date("2022-01-10T00:00:00.000Z"),
      iglesiaOrigen: "   ",
      notaPastoral: "Traslado ágil sin especificar iglesia aún.",
      fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
    });

    expect(resultado.estadoNuevo).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(resultado.iglesiaOrigen).toBeNull();
  });

  it("bloquea si la fecha de bautismo es futura", async () => {
    const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(persona);

    await expect(
      useCase.ejecutar({
        personaId: persona.id,
        aprobadorUsuarioId: "pastor-1",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-07-01T00:00:00.000Z"),
        notaPastoral: "Bautismo futuro.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(/no puede ser posterior/i);
  });

  it("bloquea la promoción desde INACTIVO o si la persona ya es MIEMBRO_BAUTIZADO", async () => {
    const inactiva = crearPersonaEnEstado(EstadoPersona.INACTIVO);
    const yaMiembro = crearPersonaEnEstado(EstadoPersona.MIEMBRO_BAUTIZADO);
    await uow.repos.personaRepository.guardar(inactiva);
    await uow.repos.personaRepository.guardar(yaMiembro);

    await expect(
      useCase.ejecutar({
        personaId: inactiva.id,
        aprobadorUsuarioId: "pastor-1",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-05-01T00:00:00.000Z"),
        notaPastoral: "Intento sobre persona inactiva.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(InvalidStateTransitionError);

    await expect(
      useCase.ejecutar({
        personaId: yaMiembro.id,
        aprobadorUsuarioId: "pastor-1",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-05-01T00:00:00.000Z"),
        notaPastoral: "Ya es miembro.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(BusinessRuleViolationError);
  });

  it("bloquea si el aprobador tiene rol SERVIDOR, está inactivo o no existe", async () => {
    const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);
    await uow.repos.personaRepository.guardar(persona);

    await expect(
      useCase.ejecutar({
        personaId: persona.id,
        aprobadorUsuarioId: "servidor-1",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-05-01T00:00:00.000Z"),
        notaPastoral: "Aprobación sin rol suficiente.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(PermisoDenegadoError);

    await expect(
      useCase.ejecutar({
        personaId: persona.id,
        aprobadorUsuarioId: "pastor-inactivo",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-05-01T00:00:00.000Z"),
        notaPastoral: "Aprobador inactivo.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(UsuarioInactivoError);

    await expect(
      useCase.ejecutar({
        personaId: "no-existe",
        aprobadorUsuarioId: "pastor-1",
        tipoIncorporacion: "BAUTISMO_LOCAL",
        fechaBautismo: new Date("2026-05-01T00:00:00.000Z"),
        notaPastoral: "Persona inexistente.",
        fechaRegistro: new Date("2026-05-15T10:00:00.000Z")
      })
    ).rejects.toThrowError(DomainError);
  });
});
