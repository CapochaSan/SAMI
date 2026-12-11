import { describe, expect, it } from "vitest";
import {
  BusinessRuleViolationError,
  DomainError,
  Email,
  EstadoCivil,
  EstadoPersona,
  GrupoFamiliar,
  MinisterioFactory,
  PersonaFactory,
  RolEnMinisterio,
  RolFamiliar,
  Sexo,
  Telefono,
  TipoIncorporacion
} from "../../src";

describe("Evolución de Dominio: Persona editable, Familias y Ministerios (3 niveles)", () => {
  it("permite promover directamente desde VISITANTE_NUEVO a MIEMBRO_BAUTIZADO si cumple RN-02", () => {
    const { persona } = PersonaFactory.crearVisitanteNuevo({
      nombre: "Lucía",
      apellido: "Paz",
      telefono: "+54 9 351 600-1111",
      fechaVisita: new Date("2026-01-10T10:00:00Z"),
      autorId: "recepcion-1"
    });

    const seg = persona.promoverAMiembro({
      tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
      fechaBautismo: new Date("2025-11-20T10:00:00Z"),
      aprobadorId: "pastor-1",
      notaPastoral: "Ya venía bautizada y confirmó su membresía."
    });

    expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(seg.estadoAnterior).toBe(EstadoPersona.VISITANTE_NUEVO);
    expect(seg.estadoNuevo).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
  });

  it("actualiza datos personales (sexo, estadoCivil, nacimiento, email) dejando trazabilidad RN-04", () => {
    const { persona } = PersonaFactory.crearVisitanteNuevo({
      nombre: "Carlos",
      apellido: "Vera",
      telefono: "+54 9 351 600-2222",
      fechaVisita: new Date("2026-02-01T10:00:00Z"),
      autorId: "recepcion-1"
    });

    const seg = persona.actualizarDatosPersonales({
      email: Email.crear("carlos@ejemplo.com"),
      telefono: Telefono.crear("+54 9 351 600-9999"),
      fechaNacimiento: new Date("1990-05-15T12:00:00Z"),
      sexo: Sexo.MASCULINO,
      estadoCivil: EstadoCivil.CASADO,
      autorId: "pastor-1"
    });

    expect(persona.sexo).toBe(Sexo.MASCULINO);
    expect(persona.estadoCivil).toBe(EstadoCivil.CASADO);
    expect(persona.email?.valor).toBe("carlos@ejemplo.com");
    expect(seg.nota).toContain("sexo");
    expect(seg.nota).toContain("estado civil");
  });

  it("gestiona GrupoFamiliar evitando integrantes duplicados", () => {
    const familia = new GrupoFamiliar({ apellidoFamilia: "Vagni" });
    familia.agregarIntegrante("p-1", RolFamiliar.PADRE);
    familia.agregarIntegrante("p-2", RolFamiliar.MADRE);
    familia.agregarIntegrante("p-3", RolFamiliar.HIJO);

    expect(familia.integrantes).toHaveLength(3);
    expect(() =>
      familia.agregarIntegrante("p-1", RolFamiliar.INTEGRANTE)
    ).toThrow(DomainError);

    familia.actualizarRolIntegrante("p-3", RolFamiliar.INTEGRANTE);
    expect(
      familia.integrantes.find((i) => i.personaId === "p-3")?.rolFamiliar
    ).toBe(RolFamiliar.INTEGRANTE);

    familia.quitarIntegrante("p-3");
    expect(familia.integrantes).toHaveLength(2);
  });

  it("permite múltiples TITULAR_LIDER y ASISTENTE_MINISTERIO sin bautismo", () => {
    const ministerio = MinisterioFactory.crear({
      nombre: "Jóvenes Río de Vida",
      esSensible: true
    });

    const crearMiembro = (nombre: string, tel: string) => {
      const { persona } = PersonaFactory.crearVisitanteNuevo({
        nombre,
        apellido: "Gómez",
        telefono: tel,
        fechaVisita: new Date("2025-01-01T10:00:00Z"),
        autorId: "admin-1"
      });
      persona.promoverAMiembro({
        tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
        fechaBautismo: new Date("2024-01-01T10:00:00Z"),
        aprobadorId: "pastor-1",
        notaPastoral: "Bautismo verificado"
      });
      return persona;
    };

    const lider1 = crearMiembro("Ana", "+54 9 351 700-0001");
    const lider2 = crearMiembro("Pedro", "+54 9 351 700-0002");
    const { persona: visitante } = PersonaFactory.crearVisitanteNuevo({
      nombre: "Sofía",
      apellido: "Nueva",
      telefono: "+54 9 351 700-0003",
      fechaVisita: new Date("2026-03-01T10:00:00Z"),
      autorId: "admin-1"
    });

    ministerio.incorporarMiembro(lider1, {
      rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
      asignadoPorId: "pastor-1"
    });
    ministerio.incorporarMiembro(lider2, {
      rolEnMinisterio: RolEnMinisterio.TITULAR_LIDER,
      asignadoPorId: "pastor-1"
    });
    expect(ministerio.titularesIds).toEqual([lider1.id, lider2.id]);

    // Visitante Nuevo SÍ puede ser ASISTENTE_MINISTERIO aunque el ministerio sea sensible
    const asigAsistente = ministerio.incorporarMiembro(visitante, {
      rolEnMinisterio: RolEnMinisterio.ASISTENTE_MINISTERIO,
      asignadoPorId: "pastor-1"
    });
    expect(asigAsistente.rolEnMinisterio).toBe(
      RolEnMinisterio.ASISTENTE_MINISTERIO
    );

    // Visitante Nuevo NO puede ser SERVIDOR_COLABORADOR
    const { persona: visitante2 } = PersonaFactory.crearVisitanteNuevo({
      nombre: "Diego",
      apellido: "Nuevo",
      telefono: "+54 9 351 700-0004",
      fechaVisita: new Date("2026-03-01T10:00:00Z"),
      autorId: "admin-1"
    });
    expect(() =>
      ministerio.incorporarMiembro(visitante2, {
        rolEnMinisterio: RolEnMinisterio.SERVIDOR_COLABORADOR,
        asignadoPorId: "pastor-1"
      })
    ).toThrow(BusinessRuleViolationError);
  });

  it("permite crear un miembro bautizado directamente sin fecha de bautismo y eliminarlo por error con nota obligatoria", () => {
    const { persona } = PersonaFactory.crearMiembroDirecto({
      nombre: "Roberto",
      apellido: "Lagos",
      telefono: "+54 9 351 777-0011",
      tipoIncorporacion: TipoIncorporacion.BAUTISMO_LOCAL,
      fechaBautismo: null,
      aprobadorId: "pastor-1",
      notaPastoral: "Miembro histórico de la iglesia."
    });

    expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
    expect(persona.fechaBautismo).toBeNull();

    expect(() =>
      persona.marcarEliminadaPorError({
        actorId: "pastor-1",
        motivo: "x"
      })
    ).toThrow(BusinessRuleViolationError);

    const seg = persona.marcarEliminadaPorError({
      actorId: "pastor-1",
      motivo: "Registro duplicado cargado por error."
    });

    expect(persona.eliminado).toBe(true);
    expect(seg.nota).toContain("duplicado");
  });
});
