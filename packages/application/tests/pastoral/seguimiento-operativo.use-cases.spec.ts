import { beforeEach, describe, expect, it } from "vitest";
import { Email, EstadoPersona, RolSistema, Usuario } from "@sami/domain";
import {
  ListarBandejaSeguimientoUseCase,
  RegistrarContactoOperativoUseCase,
  RegistrarVisitanteUseCase
} from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

describe("Casos de Uso Operativos Fase 2: Bandeja y Contacto (RN-04)", () => {
  let uow: FakeUnitOfWork;
  let registrarVisitanteUC: RegistrarVisitanteUseCase;
  let listarBandejaUC: ListarBandejaSeguimientoUseCase;
  let registrarContactoUC: RegistrarContactoOperativoUseCase;

  beforeEach(async () => {
    uow = new FakeUnitOfWork();
    registrarVisitanteUC = new RegistrarVisitanteUseCase(uow);
    listarBandejaUC = new ListarBandejaSeguimientoUseCase(uow);
    registrarContactoUC = new RegistrarContactoOperativoUseCase(uow);

    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "pastor-1",
        email: Email.crear("pastor@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.ADMIN_PASTOR,
        activo: true,
        esAncianoOPastor: true
      })
    );
    await uow.repos.usuarioRepository.guardar(
      new Usuario({
        id: "lider-1",
        email: Email.crear("lider@iglesia.org"),
        passwordHash: "hashed::123",
        rol: RolSistema.LIDER_MINISTERIO,
        activo: true
      })
    );
  });

  it("ordena la bandeja de seguimientos pendientes por antigüedad de fecha de visita", async () => {
    const reciente = await registrarVisitanteUC.ejecutar({
      nombre: "Visitante",
      apellido: "Reciente",
      telefono: "+5491155002002",
      fechaVisita: new Date("2026-04-20T10:00:00.000Z"),
      email: null,
      autorId: "pastor-1"
    });

    const antiguo = await registrarVisitanteUC.ejecutar({
      nombre: "Visitante",
      apellido: "Antiguo",
      telefono: "+5491155002001",
      fechaVisita: new Date("2026-04-01T10:00:00.000Z"),
      email: null,
      autorId: "pastor-1"
    });

    const bandeja = await listarBandejaUC.ejecutar({
      actorUsuarioId: "pastor-1"
    });

    expect(bandeja.totalPendientes).toBe(2);
    expect(bandeja.items[0]?.personaId).toBe(antiguo.personaId);
    expect(bandeja.items[1]?.personaId).toBe(reciente.personaId);
  });

  it("registra contacto operativo, cierra la tarea pendiente y transiciona de VISITANTE_NUEVO a ASISTENTE_RECURRENTE", async () => {
    const visitante = await registrarVisitanteUC.ejecutar({
      nombre: "Gabriel",
      apellido: "Paz",
      telefono: "+5491155003001",
      fechaVisita: new Date("2026-04-05T10:00:00.000Z"),
      email: null,
      autorId: "lider-1"
    });

    const contacto = await registrarContactoUC.ejecutar({
      personaId: visitante.personaId,
      actorUsuarioId: "lider-1",
      canalContacto: "LLAMADA",
      nota: "Llamada cálida de bienvenida; confirmó asistencia semanal.",
      confirmarAsistenteRecurrente: true,
      crearProximoSeguimiento: false,
      fechaContacto: new Date("2026-04-12T15:00:00.000Z")
    });

    expect(contacto.estadoAnterior).toBe(EstadoPersona.VISITANTE_NUEVO);
    expect(contacto.estadoActual).toBe(EstadoPersona.ASISTENTE_RECURRENTE);
    expect(contacto.transicionoAAsistenteRecurrente).toBe(true);
    expect(contacto.tareaCerradaId).toBe(visitante.seguimientoId);

    const bandejaDespues = await listarBandejaUC.ejecutar({
      actorUsuarioId: "lider-1"
    });
    expect(bandejaDespues.totalPendientes).toBe(0);
  });
});
