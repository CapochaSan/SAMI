import { beforeEach, describe, expect, it } from "vitest";
import {
  Email,
  EstadoPersona,
  InvalidStateTransitionError,
  MinisterioFactory,
  PermisoDenegadoError,
  Persona,
  RolEnMinisterio,
  RolSistema,
  Telefono,
  Usuario
} from "@sami/domain";
import {
  ActualizarDisciplinaPersonaUseCase,
  CambiarEstadoPersonaUseCase
} from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("CambiarEstadoPersonaUseCase y ActualizarDisciplinaPersonaUseCase", () => {
  let uow: FakeUnitOfWork;
  let cambiarEstadoUseCase: CambiarEstadoPersonaUseCase;
  let disciplinaUseCase: ActualizarDisciplinaPersonaUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    cambiarEstadoUseCase = new CambiarEstadoPersonaUseCase(uow);
    disciplinaUseCase = new ActualizarDisciplinaPersonaUseCase(uow);

    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "u-pastor",
        email: Email.crear("pastor@iglesia.org"),
        passwordHash: "hash",
        rol: RolSistema.ADMIN_PASTOR,
        esAncianoOPastor: true,
        activo: true
      })
    );
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "u-lider",
        email: Email.crear("lider@iglesia.org"),
        passwordHash: "hash",
        rol: RolSistema.LIDER_MINISTERIO,
        esAncianoOPastor: false,
        activo: true
      })
    );

    const miembro = new Persona({
      id: "p-1",
      nombre: "Matías",
      apellido: "Sosa",
      telefono: Telefono.crear("+5493572111222"),
      estado: EstadoPersona.MIEMBRO_BAUTIZADO,
      fechaBautismo: new Date("2024-04-01T00:00:00.000Z"),
      bautismoAprobadoPorId: "u-pastor"
    });
    await uow.repos.personaRepository.guardar(miembro);

    const min = MinisterioFactory.crear({
      id: "min-1",
      nombre: "Alabanza"
    });
    min.incorporarMiembro(miembro, {
      rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
      asignadoPorId: "u-pastor"
    });
    await uow.repos.ministerioRepository.guardar(min);
  });

  it("cierra automáticamente asignaciones activas en ministerios al pasar a TRASLADADO y permite retornar a MIEMBRO_BAUTIZADO", async () => {
    const resTraslado = await cambiarEstadoUseCase.ejecutar({
      personaId: "p-1",
      actorUsuarioId: "u-pastor",
      datos: {
        destino: "TRASLADADO",
        nota: "Se mudó a Córdoba capital con carta de traslado."
      }
    });

    expect(resTraslado.estadoActual).toBe("TRASLADADO");
    expect(resTraslado.ministeriosCerrados).toEqual(["Alabanza"]);

    const min = await uow.repos.ministerioRepository.buscarPorId("min-1");
    expect(min?.tieneIntegranteActivo("p-1")).toBe(false);

    const resRetorno = await cambiarEstadoUseCase.ejecutar({
      personaId: "p-1",
      actorUsuarioId: "u-pastor",
      datos: {
        destino: "MIEMBRO_BAUTIZADO",
        nota: "Retornó a la congregación local."
      }
    });

    expect(resRetorno.estadoActual).toBe("MIEMBRO_BAUTIZADO");
  });

  it("cierra asignaciones activas al pasar a FALLECIDO e impide cambios posteriores", async () => {
    const res = await cambiarEstadoUseCase.ejecutar({
      personaId: "p-1",
      actorUsuarioId: "u-pastor",
      datos: {
        destino: "FALLECIDO",
        nota: "Partió con el Señor."
      }
    });

    expect(res.estadoActual).toBe("FALLECIDO");
    expect(res.ministeriosCerrados).toEqual(["Alabanza"]);

    await expect(
      cambiarEstadoUseCase.ejecutar({
        personaId: "p-1",
        actorUsuarioId: "u-pastor",
        datos: {
          destino: "MIEMBRO_BAUTIZADO",
          nota: "No debería permitirse."
        }
      })
    ).rejects.toThrowError(InvalidStateTransitionError);
  });

  it("restringe la disciplina pastoral a ADMIN_PASTOR / Ancianos y permite cerrar asignaciones activas", async () => {
    await expect(
      disciplinaUseCase.ejecutar({
        personaId: "p-1",
        actorUsuarioId: "u-lider",
        datos: {
          enDisciplina: true,
          motivoDisciplina: "Intento no autorizado",
          cerrarAsignacionesActivas: false
        }
      })
    ).rejects.toThrowError(PermisoDenegadoError);

    const res = await disciplinaUseCase.ejecutar({
      personaId: "p-1",
      actorUsuarioId: "u-pastor",
      datos: {
        enDisciplina: true,
        motivoDisciplina: "Proceso de restauración pastoral en curso.",
        cerrarAsignacionesActivas: true
      }
    });

    expect(res.enDisciplina).toBe(true);
    expect(res.ministeriosCerrados).toEqual(["Alabanza"]);

    const min = await uow.repos.ministerioRepository.buscarPorId("min-1");
    expect(min?.tieneIntegranteActivo("p-1")).toBe(false);
  });
});
