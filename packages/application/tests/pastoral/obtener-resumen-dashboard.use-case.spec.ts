import { beforeEach, describe, expect, it } from "vitest";
import { Email, PersonaFactory, RolSistema, Usuario } from "@sami/domain";
import { ObtenerResumenDashboardUseCase } from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("ObtenerResumenDashboardUseCase (Fase 3A - KPIs y Cumpleaños del Mes)", () => {
  let uow: FakeUnitOfWork;
  let useCase: ObtenerResumenDashboardUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    useCase = new ObtenerResumenDashboardUseCase(uow);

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
  });

  it("calcula contadores del embudo, seguimientos pendientes y cumpleaños del mes ordenados por día marcando esHoy", async () => {
    const fechaReferencia = new Date("2026-12-10T12:00:00.000Z");

    const { persona: pHoy, seguimientoInicial: s1 } =
      PersonaFactory.crearVisitanteNuevo({
        id: "p-hoy",
        nombre: "Ana",
        apellido: "Gómez",
        telefono: "+5493572551001",
        fechaVisita: new Date("2026-12-01T10:00:00.000Z"),
        fechaNacimiento: new Date("1986-12-10T00:00:00.000Z")
      });

    const { persona: pAntes, seguimientoInicial: s2 } =
      PersonaFactory.crearVisitanteNuevo({
        id: "p-antes",
        nombre: "Pedro",
        apellido: "López",
        telefono: "+5493572551002",
        fechaVisita: new Date("2026-11-01T10:00:00.000Z"),
        fechaNacimiento: new Date("1991-12-03T00:00:00.000Z")
      });
    pAntes.transicionarEstado({
      destino: "ASISTENTE_RECURRENTE",
      autorId: "pastor-1",
      nota: "Asiste todos los domingos.",
      fecha: new Date("2026-11-20T10:00:00.000Z")
    });

    const { persona: pOtroMes } = PersonaFactory.crearVisitanteNuevo({
      id: "p-otro-mes",
      nombre: "Juan",
      apellido: "Pérez",
      telefono: "+5493572551003",
      fechaVisita: new Date("2026-10-01T10:00:00.000Z"),
      fechaNacimiento: new Date("1990-05-15T00:00:00.000Z")
    });

    await uow.repos.personaRepository.guardar(pHoy);
    await uow.repos.personaRepository.guardar(pAntes);
    await uow.repos.personaRepository.guardar(pOtroMes);
    await uow.repos.seguimientoRepository.guardar(s1);
    await uow.repos.seguimientoRepository.guardar(s2);

    const resumen = await useCase.ejecutar({
      actorUsuarioId: "pastor-1",
      fechaReferencia
    });

    expect(resumen.mesActualNumero).toBe(12);
    expect(resumen.mesActualNombre).toBe("Diciembre");
    expect(resumen.embudo.VISITANTE_NUEVO).toBe(2);
    expect(resumen.embudo.ASISTENTE_RECURRENTE).toBe(1);
    expect(resumen.embudo.totalActivos).toBe(3);
    expect(resumen.totalSeguimientosPendientes).toBe(2);

    expect(resumen.cumpleanosDelMes).toHaveLength(2);
    expect(resumen.cumpleanosDelMes[0]).toEqual(
      expect.objectContaining({
        personaId: "p-antes",
        diaDelMes: 3,
        edadQueCumple: 35,
        esHoy: false
      })
    );
    expect(resumen.cumpleanosDelMes[1]).toEqual(
      expect.objectContaining({
        personaId: "p-hoy",
        diaDelMes: 10,
        edadQueCumple: 40,
        esHoy: true
      })
    );
  });
});
