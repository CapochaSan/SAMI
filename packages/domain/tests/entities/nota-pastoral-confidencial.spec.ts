import { describe, expect, it } from "vitest";
import {
  AccesoConfidencialDenegadoError,
  CategoriaNotaConfidencial,
  ComparticionInvalidaError,
  NotaPastoralConfidencial,
  ReglaComparticionConsejeria,
  TipoAlcanceComparticion
} from "../../src";

describe("Agregado NotaPastoralConfidencial (RN-06 - ACL individual revocable)", () => {
  const crearNotaBase = () =>
    new NotaPastoralConfidencial({
      id: "nota-1",
      personaId: "persona-1",
      autorUsuarioId: "pastor-autor",
      contenidoCifrado: "ENC::contenido-altamente-sensible-cifrado",
      categoria: CategoriaNotaConfidencial.ACOMPANAMIENTO,
      fechaCreacion: new Date("2026-04-01T10:00:00.000Z")
    });

  it("otorga lectura únicamente al autor al crearse y niega a terceros sin acceso explícito", () => {
    const nota = crearNotaBase();

    expect(nota.puedeLeer("pastor-autor")).toBe(true);
    expect(nota.puedeLeer("admin-tecnico")).toBe(false);
    expect(nota.puedeLeer("otro-pastor")).toBe(false);
    expect(nota.puedeLeer("")).toBe(false);
  });

  it("permite al autor compartir con un destinatario exigiendo motivo y habilita su lectura inmediata", () => {
    const nota = crearNotaBase();

    const acceso = nota.compartirCon(
      "pastor-autor",
      "consejero-1",
      "Acompañamiento conjunto en consejería matrimonial.",
      new Date("2026-04-02T10:00:00.000Z")
    );

    expect(acceso.activo).toBe(true);
    expect(acceso.destinatarioUsuarioId).toBe("consejero-1");
    expect(acceso.motivo).toBe(
      "Acompañamiento conjunto en consejería matrimonial."
    );
    expect(nota.puedeLeer("consejero-1")).toBe(true);
    expect(nota.accesosActivos).toHaveLength(1);
  });

  it("bloquea la re-compartición transitiva por un destinatario autorizado y la compartición por terceros", () => {
    const nota = crearNotaBase();
    nota.compartirCon("pastor-autor", "consejero-1", "Seguimiento compartido.");

    expect(() =>
      nota.compartirCon(
        "consejero-1",
        "tercero-2",
        "Intento de re-compartir."
      )
    ).toThrowError(AccesoConfidencialDenegadoError);

    expect(() =>
      nota.compartirCon(
        "admin-tecnico",
        "tercero-2",
        "Intento desde administrador técnico."
      )
    ).toThrowError(/Solo el pastor o anciano que creó esta nota/i);

    expect(nota.puedeLeer("tercero-2")).toBe(false);
  });

  it("bloquea auto-compartición, motivo vacío y acceso activo duplicado", () => {
    const nota = crearNotaBase();

    expect(() =>
      nota.compartirCon("pastor-autor", "pastor-autor", "Auto-compartición")
    ).toThrowError(ComparticionInvalidaError);

    expect(() =>
      nota.compartirCon("pastor-autor", "consejero-1", "   ")
    ).toThrowError(/motivo pastoral/i);

    nota.compartirCon("pastor-autor", "consejero-1", "Motivo válido.");

    expect(() =>
      nota.compartirCon("pastor-autor", "consejero-1", "Duplicado activo.")
    ).toThrowError(/ya cuenta con acceso activo/i);
  });

  it("permite al autor revocar el acceso de forma inmediata sellando fechaRevocacion y bloquea revocación por terceros", () => {
    const nota = crearNotaBase();
    nota.compartirCon("pastor-autor", "consejero-1", "Motivo válido.");
    const fechaRevocacion = new Date("2026-04-10T15:00:00.000Z");

    expect(() =>
      nota.revocarAcceso("consejero-1", "consejero-1", "Intento no autorizado")
    ).toThrowError(AccesoConfidencialDenegadoError);

    const revocado = nota.revocarAcceso(
      "pastor-autor",
      "consejero-1",
      "Finalizó el acompañamiento conjunto.",
      fechaRevocacion
    );

    expect(revocado.activo).toBe(false);
    expect(revocado.fechaRevocacion?.getTime()).toBe(fechaRevocacion.getTime());
    expect(nota.puedeLeer("consejero-1")).toBe(false);
    expect(nota.accesosActivos).toHaveLength(0);
  });

  it("si se vuelve a compartir tras una revocación, crea un nuevo AccesoCompartido conservando íntegro el historial anterior", () => {
    const nota = crearNotaBase();
    const primero = nota.compartirCon(
      "pastor-autor",
      "consejero-1",
      "Primera etapa.",
      new Date("2026-04-02T10:00:00.000Z")
    );
    nota.revocarAcceso(
      "pastor-autor",
      "consejero-1",
      "Cierre primera etapa.",
      new Date("2026-04-05T10:00:00.000Z")
    );

    const segundo = nota.compartirCon(
      "pastor-autor",
      "consejero-1",
      "Retoma acompañamiento en segunda etapa.",
      new Date("2026-04-20T10:00:00.000Z")
    );

    expect(segundo.id).not.toBe(primero.id);
    expect(segundo.activo).toBe(true);
    expect(nota.puedeLeer("consejero-1")).toBe(true);
    expect(nota.accesosCompartidos).toHaveLength(2);
    expect(nota.accesosCompartidos[0]?.activo).toBe(false);
    expect(nota.accesosCompartidos[1]?.activo).toBe(true);
  });

  it("nunca expone el contenido de la nota en los mensajes de error", () => {
    const nota = crearNotaBase();
    try {
      nota.compartirCon("intruso", "otro", "motivo");
      expect.fail("Debió lanzar AccesoConfidencialDenegadoError");
    } catch (error) {
      expect((error as Error).message).not.toContain(nota.contenidoCifrado);
    }
  });

  it("permite archivar y desarchivar únicamente al autor original", () => {
    const nota = crearNotaBase();
    expect(nota.archivada).toBe(false);
    expect(nota.fechaArchivado).toBeNull();

    expect(() => nota.archivar("otro-pastor")).toThrowError(
      AccesoConfidencialDenegadoError
    );

    const fechaArchivo = new Date("2026-05-01T10:00:00.000Z");
    nota.archivar("pastor-autor", fechaArchivo);
    expect(nota.archivada).toBe(true);
    expect(nota.fechaArchivado?.getTime()).toBe(fechaArchivo.getTime());

    expect(() => nota.desarchivar("otro-pastor")).toThrowError(
      AccesoConfidencialDenegadoError
    );

    nota.desarchivar("pastor-autor");
    expect(nota.archivada).toBe(false);
    expect(nota.fechaArchivado).toBeNull();
  });

  it("gobierna ReglaComparticionConsejeria con compromiso de confidencialidad y revocación por autor o ADMIN_PASTOR", () => {
    const regla = new ReglaComparticionConsejeria({
      autorUsuarioId: "pastor-autor",
      destinatarioUsuarioId: "lider-1",
      tipoAlcance: TipoAlcanceComparticion.LOTE_FILTRO,
      ministerioId: "min-ados",
      etiquetaResumen: "Ministerio Adolescentes (5 notas)",
      incluirFuturasNotas: false,
      motivo: "Traspaso de acompañamiento ministerial"
    });

    expect(regla.activa).toBe(true);
    expect(regla.fechaAceptacionConfidencialidad).toBeNull();

    expect(() => regla.aceptarConfidencialidad("intruso")).toThrowError(
      AccesoConfidencialDenegadoError
    );
    regla.aceptarConfidencialidad(
      "lider-1",
      new Date("2026-05-02T12:00:00.000Z")
    );
    expect(regla.fechaAceptacionConfidencialidad).not.toBeNull();

    expect(() => regla.revocar("lider-1", false, "No puede")).toThrowError(
      AccesoConfidencialDenegadoError
    );

    regla.revocar("admin-auditor", true, "Auditoría pastoral");
    expect(regla.activa).toBe(false);
    expect(regla.revocadoPorUsuarioId).toBe("admin-auditor");
  });
});
