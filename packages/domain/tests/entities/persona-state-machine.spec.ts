import { describe, expect, it } from "vitest";
import {
  BusinessRuleViolationError,
  DomainError,
  EstadoPersona,
  InvalidStateTransitionError,
  Persona,
  PersonaFactory,
  TipoSeguimiento
} from "../../src";

function crearVisitanteBase() {
  return PersonaFactory.crearVisitanteNuevo({
    nombre: "Carlos",
    apellido: "Gómez",
    telefono: "+54 9 11 4567-8901",
    fechaVisita: new Date("2026-01-10T10:00:00.000Z")
  });
}

function crearPersonaEnEstado(estadoObjetivo: EstadoPersona): Persona {
  const { persona } = crearVisitanteBase();

  if (estadoObjetivo === EstadoPersona.VISITANTE_NUEVO) {
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.ASISTENTE_RECURRENTE,
    autorId: "lider-1",
    nota: "Asistió tres domingos consecutivos.",
    fecha: new Date("2026-02-01T10:00:00.000Z")
  });

  if (estadoObjetivo === EstadoPersona.ASISTENTE_RECURRENTE) {
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.EN_DISCIPULADO,
    autorId: "lider-1",
    nota: "Se inscribió al grupo de discipulado inicial.",
    fecha: new Date("2026-03-01T10:00:00.000Z")
  });

  if (estadoObjetivo === EstadoPersona.EN_DISCIPULADO) {
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.MIEMBRO_BAUTIZADO,
    autorId: "pastor-1",
    nota: "Completó el discipulado y se bautizó en el culto dominical.",
    fecha: new Date("2026-05-10T12:00:00.000Z"),
    fechaBautismo: new Date("2026-05-10T11:00:00.000Z"),
    bautismoAprobadoPorId: "pastor-1"
  });

  if (estadoObjetivo === EstadoPersona.MIEMBRO_BAUTIZADO) {
    return persona;
  }

  if (estadoObjetivo === EstadoPersona.TRASLADADO) {
    persona.transicionarEstado({
      destino: EstadoPersona.TRASLADADO,
      autorId: "pastor-1",
      nota: "Se mudó a otra ciudad con carta de traslado.",
      fecha: new Date("2026-06-15T12:00:00.000Z")
    });
    return persona;
  }

  if (estadoObjetivo === EstadoPersona.FALLECIDO) {
    persona.transicionarEstado({
      destino: EstadoPersona.FALLECIDO,
      autorId: "pastor-1",
      nota: "Partió con el Señor.",
      fecha: new Date("2026-07-15T12:00:00.000Z")
    });
    return persona;
  }

  persona.transicionarEstado({
    destino: EstadoPersona.INACTIVO,
    autorId: "pastor-1",
    nota: "Se mudó temporalmente a otra ciudad.",
    fecha: new Date("2026-07-01T12:00:00.000Z")
  });

  return persona;
}

describe("Entidad Persona y Máquina de Estados (Patrón State + Factory)", () => {
  describe("RN-01: Alta rápida de Visitante Nuevo", () => {
    it("crea un VISITANTE_NUEVO solo con nombre, apellido, teléfono y fecha de visita, adjuntando seguimiento inicial pendiente", () => {
      const { persona, seguimientoInicial } = crearVisitanteBase();

      expect(persona.estado).toBe(EstadoPersona.VISITANTE_NUEVO);
      expect(persona.nombreCompleto).toBe("Carlos Gómez");
      expect(persona.telefono?.valor).toBe("+5491145678901");
      expect(persona.email).toBeNull();
      expect(persona.fechaNacimiento).toBeNull();
      expect(persona.estadoPrevio).toBeNull();

      expect(seguimientoInicial.tipo).toBe(TipoSeguimiento.SEGUIMIENTO_INICIAL);
      expect(seguimientoInicial.completado).toBe(false);
      expect(seguimientoInicial.personaId).toBe(persona.id);
      expect(seguimientoInicial.estadoNuevo).toBe(EstadoPersona.VISITANTE_NUEVO);
      expect(persona.historialSeguimientos).toHaveLength(1);
    });

    it("rechaza crear una persona si faltan nombre, apellido o fecha de visita válida", () => {
      expect(() =>
        PersonaFactory.crearVisitanteNuevo({
          nombre: "   ",
          apellido: "Gómez",
          telefono: "1145678901",
          fechaVisita: new Date("2026-01-10")
        })
      ).toThrowError(BusinessRuleViolationError);

      expect(() =>
        PersonaFactory.crearVisitanteNuevo({
          nombre: "Carlos",
          apellido: "",
          telefono: "1145678901",
          fechaVisita: new Date("2026-01-10")
        })
      ).toThrowError(BusinessRuleViolationError);

      expect(() =>
        PersonaFactory.crearVisitanteNuevo({
          nombre: "Carlos",
          apellido: "Gómez",
          telefono: "1145678901",
          fechaVisita: new Date("fecha-invalida")
        })
      ).toThrowError(BusinessRuleViolationError);
    });
  });

  describe("Transiciones válidas del ciclo de vida completo (7 estados)", () => {
    it("permite recorrer VISITANTE_NUEVO -> ASISTENTE_RECURRENTE -> EN_DISCIPULADO -> MIEMBRO_BAUTIZADO -> TRASLADADO -> MIEMBRO_BAUTIZADO", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.MIEMBRO_BAUTIZADO);

      expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(persona.fechaBautismo).not.toBeNull();
      expect(persona.bautismoAprobadoPorId).toBe("pastor-1");
      // 1 seguimiento inicial + 3 transiciones
      expect(persona.historialSeguimientos).toHaveLength(4);

      const traslado = persona.transicionarEstado({
        destino: EstadoPersona.TRASLADADO,
        autorId: "pastor-1",
        nota: "Traslado certificado a congregación hermana en otra ciudad.",
        fecha: new Date("2026-08-01T10:00:00.000Z")
      });

      expect(persona.estado).toBe(EstadoPersona.TRASLADADO);
      expect(persona.estadoPrevio).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(traslado.estadoAnterior).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(traslado.estadoNuevo).toBe(EstadoPersona.TRASLADADO);

      const retorno = persona.transicionarEstado({
        destino: EstadoPersona.MIEMBRO_BAUTIZADO,
        autorId: "pastor-1",
        nota: "Retornó a la congregación local.",
        fecha: new Date("2026-10-01T10:00:00.000Z")
      });

      expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(persona.estadoPrevio).toBeNull();
      expect(retorno.tipo).toBe(TipoSeguimiento.REACTIVACION);
      expect(persona.historialSeguimientos).toHaveLength(6);
    });

    it("permite pasar de ASISTENTE_RECURRENTE a MIEMBRO_BAUTIZADO cumpliendo RN-02", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.ASISTENTE_RECURRENTE);

      const registro = persona.transicionarEstado({
        destino: EstadoPersona.MIEMBRO_BAUTIZADO,
        autorId: "pastor-2",
        nota: "Acreditó bautismo previo y fue aprobado por el pastor.",
        fecha: new Date("2026-04-01T10:00:00.000Z"),
        fechaBautismo: new Date("2025-11-20T10:00:00.000Z"),
        bautismoAprobadoPorId: "pastor-2"
      });

      expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(registro.tipo).toBe(TipoSeguimiento.CAMBIO_ESTADO);
    });
  });

  describe("RN-02: Requisitos obligatorios para MIEMBRO_BAUTIZADO", () => {
    it("permite la transición sin fecha de bautismo si se cuenta con el Líder/Pastor aprobador", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);

      persona.transicionarEstado({
        destino: EstadoPersona.MIEMBRO_BAUTIZADO,
        autorId: "pastor-1",
        nota: "Bautizado hace varios años, fecha exacta desconocida.",
        bautismoAprobadoPorId: "pastor-1"
      });

      expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(persona.fechaBautismo).toBeNull();
    });

    it("bloquea la transición si falta el ID del Líder/Pastor aprobador", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.MIEMBRO_BAUTIZADO,
          autorId: "secretaria-1",
          nota: "Intento sin aprobador.",
          fechaBautismo: new Date("2026-05-01T10:00:00.000Z")
        })
      ).toThrowError(/Pastor o Encargado que aprueba/i);

      expect(persona.estado).toBe(EstadoPersona.EN_DISCIPULADO);
    });

    it("bloquea la transición si la fecha de bautismo es posterior a la fecha de registro", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.EN_DISCIPULADO);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.MIEMBRO_BAUTIZADO,
          autorId: "pastor-1",
          nota: "Fecha futura inválida.",
          fecha: new Date("2026-05-01T10:00:00.000Z"),
          fechaBautismo: new Date("2026-06-01T10:00:00.000Z"),
          bautismoAprobadoPorId: "pastor-1"
        })
      ).toThrowError(/no puede ser posterior/i);
    });
  });

  describe("RN-04: Auditoría obligatoria en toda transición de estado", () => {
    it("bloquea cualquier transición si falta el ID de usuario autor o la nota obligatoria", () => {
      const { persona } = crearVisitanteBase();

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.ASISTENTE_RECURRENTE,
          autorId: "   ",
          nota: "Nota presente pero sin autor."
        })
      ).toThrowError(BusinessRuleViolationError);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.ASISTENTE_RECURRENTE,
          autorId: "lider-1",
          nota: "   "
        })
      ).toThrowError(/agregá una nota/i);

      expect(persona.estado).toBe(EstadoPersona.VISITANTE_NUEVO);
      expect(persona.historialSeguimientos).toHaveLength(1);
    });

    it("adjunta registro de seguimiento auditado con fecha, autorId, nota y estados", () => {
      const { persona } = crearVisitanteBase();
      const fechaCambio = new Date("2026-02-15T14:30:00.000Z");

      const auditado = persona.transicionarEstado({
        destino: EstadoPersona.ASISTENTE_RECURRENTE,
        autorId: "lider-bienvenida",
        nota: "Participó en tres reuniones seguidas.",
        fecha: fechaCambio
      });

      expect(auditado.tipo).toBe(TipoSeguimiento.CAMBIO_ESTADO);
      expect(auditado.autorId).toBe("lider-bienvenida");
      expect(auditado.nota).toBe("Participó en tres reuniones seguidas.");
      expect(auditado.fecha.getTime()).toBe(fechaCambio.getTime());
      expect(auditado.estadoAnterior).toBe(EstadoPersona.VISITANTE_NUEVO);
      expect(auditado.estadoNuevo).toBe(EstadoPersona.ASISTENTE_RECURRENTE);
      expect(auditado.completado).toBe(true);
      expect(persona.historialSeguimientos[1]).toBe(auditado);
    });
  });

  describe("Transiciones inválidas y estado terminal FALLECIDO", () => {
    it("bloquea cualquier transición desde FALLECIDO (estado terminal irreversible)", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.FALLECIDO);

      expect(persona.estado).toBe(EstadoPersona.FALLECIDO);
      expect(persona.obtenerTransicionesDisponibles()).toEqual([]);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.MIEMBRO_BAUTIZADO,
          autorId: "pastor-1",
          nota: "Intento de reactivar estado terminal"
        })
      ).toThrowError(InvalidStateTransitionError);
    });

    it("impide pasar de TRASLADADO a estados que no sean MIEMBRO_BAUTIZADO", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.TRASLADADO);

      expect(persona.obtenerTransicionesDisponibles()).toEqual([
        EstadoPersona.MIEMBRO_BAUTIZADO
      ]);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.ASISTENTE_RECURRENTE,
          autorId: "pastor-1",
          nota: "Retorno a estado no permitido desde trasladado"
        })
      ).toThrowError(InvalidStateTransitionError);
    });

    it("impide transicionar hacia el mismo estado actual", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.ASISTENTE_RECURRENTE);

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.ASISTENTE_RECURRENTE,
          autorId: "lider-1",
          nota: "Mismo estado"
        })
      ).toThrowError(InvalidStateTransitionError);
    });
  });

  describe("Transición a INACTIVO y reactivación pastoral", () => {
    it("permite pasar a INACTIVO desde cualquier estado activo guardando el estado previo", () => {
      const estadosActivos: EstadoPersona[] = [
        EstadoPersona.VISITANTE_NUEVO,
        EstadoPersona.ASISTENTE_RECURRENTE,
        EstadoPersona.EN_DISCIPULADO,
        EstadoPersona.MIEMBRO_BAUTIZADO
      ];

      for (const estadoOrigen of estadosActivos) {
        const persona = crearPersonaEnEstado(estadoOrigen);

        persona.transicionarEstado({
          destino: EstadoPersona.INACTIVO,
          autorId: "pastor-1",
          nota: "Dejó de asistir por viaje prolongado.",
          fecha: new Date("2026-08-10T10:00:00.000Z")
        });

        expect(persona.estado).toBe(EstadoPersona.INACTIVO);
        expect(persona.estadoPrevio).toBe(estadoOrigen);
      }
    });

    it("permite reactivar pastoralmente volviendo al estado previo y limpiando estadoPrevio", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.MIEMBRO_BAUTIZADO);

      persona.transicionarEstado({
        destino: EstadoPersona.INACTIVO,
        autorId: "pastor-1",
        nota: "Ausencia temporal por motivos laborales.",
        fecha: new Date("2026-07-01T10:00:00.000Z")
      });

      expect(persona.estado).toBe(EstadoPersona.INACTIVO);
      expect(persona.estadoPrevio).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);

      const registroReactivacion = persona.reactivar({
        autorId: "pastor-1",
        nota: "Retomó la asistencia regular luego de conversar con su pastor.",
        fecha: new Date("2026-09-15T10:00:00.000Z")
      });

      expect(persona.estado).toBe(EstadoPersona.MIEMBRO_BAUTIZADO);
      expect(persona.estadoPrevio).toBeNull();
      expect(registroReactivacion.tipo).toBe(TipoSeguimiento.REACTIVACION);
      expect(registroReactivacion.estadoAnterior).toBe(EstadoPersona.INACTIVO);
      expect(registroReactivacion.estadoNuevo).toBe(
        EstadoPersona.MIEMBRO_BAUTIZADO
      );
    });

    it("bloquea reactivar hacia MIEMBRO_BAUTIZADO desde INACTIVO si el estado previo no era MIEMBRO_BAUTIZADO", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.ASISTENTE_RECURRENTE);

      persona.transicionarEstado({
        destino: EstadoPersona.INACTIVO,
        autorId: "lider-1",
        nota: "Sin contacto en los últimos meses.",
        fecha: new Date("2026-07-01T10:00:00.000Z")
      });

      expect(() =>
        persona.transicionarEstado({
          destino: EstadoPersona.MIEMBRO_BAUTIZADO,
          autorId: "pastor-1",
          nota: "Intento de reactivar como miembro sin haberlo sido."
        })
      ).toThrowError(InvalidStateTransitionError);
    });

    it("permite activar y levantar la bandera pastoral de disciplina sin exponer el motivo en seguimiento operativo", () => {
      const persona = crearPersonaEnEstado(EstadoPersona.MIEMBRO_BAUTIZADO);
      const seguimientosAntes = persona.historialSeguimientos.length;

      persona.actualizarDisciplinaPastoral({
        enDisciplina: true,
        motivoDisciplina: "Acompañamiento pastoral en proceso de restauración.",
        autorId: "pastor-1",
        fecha: new Date("2026-08-01T10:00:00.000Z")
      });

      expect(persona.enDisciplina).toBe(true);
      expect(persona.motivoDisciplina).toContain("restauración");
      expect(persona.fechaInicioDisciplina).not.toBeNull();
      // Nunca filtra motivo sensible en seguimientos operativos públicos
      expect(persona.historialSeguimientos).toHaveLength(seguimientosAntes);

      persona.actualizarDisciplinaPastoral({
        enDisciplina: false,
        notaLevantamiento: "Proceso de restauración concluido con el consejo.",
        autorId: "pastor-1"
      });
      expect(persona.enDisciplina).toBe(false);
      expect(persona.motivoDisciplina).toBeNull();
      expect(persona.fechaInicioDisciplina).toBeNull();
    });

    it("impide invocar reactivar() sobre una persona que no está INACTIVA ni TRASLADADA", () => {
      const { persona } = crearVisitanteBase();

      expect(() =>
        persona.reactivar({
          autorId: "pastor-1",
          nota: "No corresponde"
        })
      ).toThrowError(DomainError);
    });
  });
});
