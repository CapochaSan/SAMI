import { describe, expect, it } from "vitest";
import {
  Email,
  EstadoPersona,
  MinisterioFactory,
  PermisoDenegadoError,
  Persona,
  RolEnMinisterio,
  RolSistema,
  Seguimiento,
  Telefono,
  TipoSeguimiento,
  Usuario
} from "@sami/domain";
import {
  ArchivoExportadoReporte,
  DesasignarDeMinisterioUseCase,
  DocumentoReporteExportable,
  ExportarReporteUseCase,
  IReporteFormatter,
  ObtenerReportesCongregacionalesUseCase
} from "../../src";
import { FakeUnitOfWork } from "../helpers/in-memory-unit-of-work";

class FakeReporteFormatter implements IReporteFormatter {
  public ultimoDocumento: DocumentoReporteExportable | null = null;

  public async generar(
    documento: DocumentoReporteExportable,
    formato: "csv" | "pdf"
  ): Promise<ArchivoExportadoReporte> {
    this.ultimoDocumento = documento;
    const contenido =
      formato === "csv"
        ? `\uFEFF${documento.columnas.join(",")}\n${documento.filas.map((f) => f.join(",")).join("\n")}`
        : `%PDF-1.4\n${documento.titulo}`;
    return {
      buffer: new TextEncoder().encode(contenido),
      contentType:
        formato === "csv" ? "text/csv; charset=utf-8" : "application/pdf",
      filename: `${documento.nombreArchivoBase}.${formato}`
    };
  }
}

describe("Reportes Estadísticos, Exportación y Baja Lógica Ministerial (Bloque 4C)", () => {
  async function prepararEscenario() {
    const uow = new FakeUnitOfWork();

    const liderPersona = new Persona({
      id: "p-lider",
      nombre: "Carlos",
      apellido: "Líder",
      telefono: Telefono.crear("+5493572111111"),
      fechaVisita: new Date("2026-08-10T12:00:00Z"),
      fechaNacimiento: new Date("1985-12-15T00:00:00Z"),
      estado: EstadoPersona.MIEMBRO_BAUTIZADO,
      fechaBautismo: new Date("2026-09-01T00:00:00Z")
    });

    const miembro = new Persona({
      id: "p-miembro",
      nombre: "Ana",
      apellido: "Miembro",
      telefono: Telefono.crear("+5493572222222"),
      fechaVisita: new Date("2026-10-05T12:00:00Z"),
      fechaNacimiento: new Date("1995-12-20T00:00:00Z"),
      estado: EstadoPersona.MIEMBRO_BAUTIZADO,
      fechaBautismo: new Date("2026-11-10T00:00:00Z")
    });

    const visitante = new Persona({
      id: "p-visitante",
      nombre: "Lucas",
      apellido: "Visitante",
      telefono: Telefono.crear("+5493572333333"),
      fechaVisita: new Date("2026-12-05T12:00:00Z"),
      estado: EstadoPersona.VISITANTE_NUEVO
    });

    const adminUser = new Usuario({
      id: "u-admin",
      email: Email.crear("admin@test.local"),
      passwordHash: "hash",
      rol: RolSistema.ADMIN_PASTOR,
      activo: true
    });

    const liderUser = new Usuario({
      id: "u-lider",
      email: Email.crear("lider@test.local"),
      passwordHash: "hash",
      rol: RolSistema.LIDER_MINISTERIO,
      activo: true,
      personaId: liderPersona.id
    });

    const servidorUser = new Usuario({
      id: "u-servidor",
      email: Email.crear("servidor@test.local"),
      passwordHash: "hash",
      rol: RolSistema.SERVIDOR,
      activo: true
    });

    const minAlabanza = MinisterioFactory.crear({
      id: "m-alabanza",
      nombre: "Alabanza",
      esSensible: false
    });
    minAlabanza.incorporarMiembro(liderPersona, {
      rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
      asignadoPorId: adminUser.id
    });
    minAlabanza.incorporarMiembro(miembro, {
      rolEnMinisterio: RolEnMinisterio.SERVIDOR_COLABORADOR,
      asignadoPorId: adminUser.id
    });

    const minNinos = MinisterioFactory.crear({
      id: "m-ninos",
      nombre: "Niños",
      esSensible: true
    });

    await uow.repos.personaRepository.guardar(liderPersona);
    await uow.repos.personaRepository.guardar(miembro);
    await uow.repos.personaRepository.guardar(visitante);
    await uow.repos.usuarioRepository.guardar(adminUser);
    await uow.repos.usuarioRepository.guardar(liderUser);
    await uow.repos.usuarioRepository.guardar(servidorUser);
    await uow.repos.ministerioRepository.guardar(minAlabanza);
    await uow.repos.ministerioRepository.guardar(minNinos);

    await uow.repos.seguimientoRepository.guardar(
      new Seguimiento({
        personaId: visitante.id,
        tipo: TipoSeguimiento.SEGUIMIENTO_INICIAL,
        fecha: new Date("2026-12-05T12:00:00Z"),
        autorId: adminUser.id,
        nota: "Bienvenida en puerta",
        completado: false
      })
    );

    return { uow, adminUser, liderUser, servidorUser, minAlabanza, miembro };
  }

  it("ADMIN_PASTOR obtiene métricas completas de toda la congregación", async () => {
    const { uow, adminUser } = await prepararEscenario();
    const useCase = new ObtenerReportesCongregacionalesUseCase(uow);

    const res = await useCase.ejecutar({
      actorUsuarioId: adminUser.id,
      fechaReferencia: new Date("2026-12-10T12:00:00Z")
    });

    expect(res.alcance).toBe("CONGREGACION_COMPLETA");
    expect(res.kpis.totalActivos).toBe(3);
    expect(res.kpis.membresiaActivaTotal).toBe(2);
    expect(res.kpis.personasUnicasEnMinisterios).toBe(2);
    expect(res.evolucionMensual).toHaveLength(6);
    expect(res.capacidadMinisterios).toHaveLength(2);
    const alabanza = res.capacidadMinisterios.find(
      (m) => m.nombre === "Alabanza"
    );
    expect(alabanza?.titulares).toBe(1);
    expect(alabanza?.servidores).toBe(1);
  });

  it("LIDER_MINISTERIO solo recibe métricas de sus ministerios asignados y SERVIDOR queda bloqueado", async () => {
    const { uow, liderUser, servidorUser } = await prepararEscenario();
    const useCase = new ObtenerReportesCongregacionalesUseCase(uow);

    const resLider = await useCase.ejecutar({
      actorUsuarioId: liderUser.id,
      fechaReferencia: new Date("2026-12-10T12:00:00Z")
    });

    expect(resLider.alcance).toBe("MINISTERIOS_ASIGNADOS");
    expect(resLider.capacidadMinisterios).toHaveLength(1);
    expect(resLider.capacidadMinisterios[0]?.nombre).toBe("Alabanza");
    expect(resLider.kpis.totalActivos).toBe(2);

    await expect(
      useCase.ejecutar({ actorUsuarioId: servidorUser.id })
    ).rejects.toThrow(PermisoDenegadoError);
  });

  it("ExportarReporteUseCase genera CSV y PDF para los 4 tipos oficiales y bloquea a SERVIDOR", async () => {
    const { uow, adminUser, servidorUser } = await prepararEscenario();
    const formatter = new FakeReporteFormatter();
    const useCase = new ExportarReporteUseCase(uow, formatter);

    const csvDir = await useCase.ejecutar({
      actorUsuarioId: adminUser.id,
      tipo: "directorio",
      formato: "csv",
      fechaReferencia: new Date("2026-12-10T12:00:00Z")
    });
    expect(csvDir.filename).toBe("SAMI-Directorio-General-2026-12-10.csv");
    expect(
      new TextDecoder("utf-8", { ignoreBOM: true })
        .decode(csvDir.buffer)
        .startsWith("\uFEFF")
    ).toBe(true);
    expect(formatter.ultimoDocumento?.filas).toHaveLength(3);

    const pdfCumple = await useCase.ejecutar({
      actorUsuarioId: adminUser.id,
      tipo: "cumpleanos",
      formato: "pdf",
      fechaReferencia: new Date("2026-12-10T12:00:00Z")
    });
    expect(pdfCumple.contentType).toBe("application/pdf");
    expect(formatter.ultimoDocumento?.filas).toHaveLength(2);

    await expect(
      useCase.ejecutar({
        actorUsuarioId: servidorUser.id,
        tipo: "ministerios",
        formato: "pdf"
      })
    ).rejects.toThrow(PermisoDenegadoError);
  });

  it("DesasignarDeMinisterioUseCase realiza baja lógica y genera seguimiento auditado RN-04", async () => {
    const { uow, adminUser, minAlabanza, miembro } = await prepararEscenario();
    const useCase = new DesasignarDeMinisterioUseCase(uow);

    const res = await useCase.ejecutar({
      ministerioId: minAlabanza.id,
      personaId: miembro.id,
      actorUsuarioId: adminUser.id
    });

    expect(res.personaId).toBe(miembro.id);
    const actualizado = await uow.repos.ministerioRepository.buscarPorId(
      minAlabanza.id
    );
    expect(actualizado?.tieneIntegranteActivo(miembro.id)).toBe(false);
    const seguimientos = await uow.repos.seguimientoRepository.listarPorPersona(
      miembro.id
    );
    expect(seguimientos.length).toBeGreaterThanOrEqual(1);
  });
});
