import { beforeEach, describe, expect, it, vi } from "vitest";
import { Email, PersonaFactory, RolSistema, Usuario } from "@sami/domain";
import {
  INotificationStrategy,
  ProcesarRecordatoriosCumpleanosUseCase
} from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("ProcesarRecordatoriosCumpleanosUseCase (Strategy Pattern)", () => {
  let uow: FakeUnitOfWork;
  let strategyMock: INotificationStrategy;
  let enviarSpy: ReturnType<typeof vi.fn>;
  let useCase: ProcesarRecordatoriosCumpleanosUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    enviarSpy = vi.fn().mockResolvedValue(undefined);
    strategyMock = {
      enviarRecordatorioCumpleanos: enviarSpy
    };
    useCase = new ProcesarRecordatoriosCumpleanosUseCase(uow, strategyMock);

    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "pastor-1",
        email: Email.crear("pastor@riodevida.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true
      })
    );
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "lider-1",
        email: Email.crear("lider@riodevida.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.LIDER_MINISTERIO,
        activo: true
      })
    );
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "servidor-1",
        email: Email.crear("servidor@riodevida.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.SERVIDOR,
        activo: true
      })
    );
  });

  it("finaliza silenciosamente sin invocar la estrategia si no hay cumpleaños hoy", async () => {
    const { persona } = PersonaFactory.crearVisitanteNuevo({
      id: "p-otro-dia",
      nombre: "Juan",
      apellido: "Pérez",
      telefono: "+5493572551100",
      fechaVisita: new Date("2026-01-10T10:00:00.000Z"),
      fechaNacimiento: new Date("1990-05-15T00:00:00.000Z")
    });
    await uow.repos.personaRepository.guardar(persona);

    const resultado = await useCase.ejecutar({
      fechaReferencia: new Date("2026-12-10T08:00:00.000Z")
    });

    expect(resultado.totalCumpleaneros).toBe(0);
    expect(resultado.notificacionesEnviadas).toBe(0);
    expect(enviarSpy).not.toHaveBeenCalled();
  });

  it("envía recordatorio a pastores y líderes activos (excluyendo servidores) cuando hay cumpleaños hoy", async () => {
    const { persona } = PersonaFactory.crearVisitanteNuevo({
      id: "p-hoy",
      nombre: "Lucía",
      apellido: "Peralta",
      telefono: "+5493572551101",
      fechaVisita: new Date("2026-01-10T10:00:00.000Z"),
      fechaNacimiento: new Date("1986-12-10T00:00:00.000Z")
    });
    await uow.repos.personaRepository.guardar(persona);

    const resultado = await useCase.ejecutar({
      fechaReferencia: new Date("2026-12-10T08:00:00.000Z")
    });

    expect(resultado.totalCumpleaneros).toBe(1);
    expect(resultado.notificacionesEnviadas).toBe(2);
    expect(enviarSpy).toHaveBeenCalledTimes(2);
    expect(enviarSpy).toHaveBeenCalledWith(
      expect.objectContaining({ email: "pastor@riodevida.org" }),
      [
        expect.objectContaining({
          personaId: "p-hoy",
          nombreCompleto: "Lucía Peralta",
          edadQueCumple: 40
        })
      ]
    );
  });
});
