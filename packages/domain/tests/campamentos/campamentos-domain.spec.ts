import { describe, expect, it } from "vitest";
import {
  ActividadCronogramaCampamento,
  CampamentoFactory,
  calcularBalanceCampamento,
  DomainError,
  EstadoCampamento,
  InscripcionCampamentoFactory,
  InvalidStateTransitionError,
  InvalidValueObjectError,
  InvitacionExternaCampamento,
  MontoMonetario,
  MovimientoCajaCampamento,
  PagoCampamento,
  RangoHorario,
  RolEquipoCampamento,
  RolParticipanteCampamento,
  SolapamientoEstrictoStrategy,
  SolapamientoPermitidoStrategy,
  TipoMovimientoCajaCampamento
} from "../../src";

describe("Bounded Context: campamentos — Dominio puro", () => {
  describe("MontoMonetario", () => {
    it("opera en centavos evitando errores de punto flotante (0.1 + 0.2 === 0.3)", () => {
      const a = MontoMonetario.desdeDecimal(0.1);
      const b = MontoMonetario.desdeDecimal(0.2);
      const suma = a.sumar(b);

      expect(suma.centavos).toBe(30);
      expect(suma.aDecimal()).toBe(0.3);

      const resta = MontoMonetario.desdeDecimal(1000.5).restar(
        MontoMonetario.desdeDecimal(250.25)
      );
      expect(resta.aDecimal()).toBe(750.25);
      expect(resta.esNegativo()).toBe(false);
    });

    it("rechaza más de 2 decimales y montos negativos cuando no están permitidos", () => {
      expect(() => MontoMonetario.desdeDecimal(10.123)).toThrow(
        InvalidValueObjectError
      );
      expect(() => MontoMonetario.desdeDecimal(-1)).toThrow(
        InvalidValueObjectError
      );
      expect(
        MontoMonetario.desdeDecimal(-50.25, { permitirNegativo: true }).esNegativo()
      ).toBe(true);
    });
  });

  describe("RangoHorario y IPoliticaSolapamientoStrategy", () => {
    it("valida HH:MM y exige horaFin > horaInicio", () => {
      const r1 = RangoHorario.crear("09:00", "10:30");
      const r2 = RangoHorario.crear("10:30", "12:00");
      const r3 = RangoHorario.crear("10:00", "11:00");

      expect(r1.seSolapaCon(r2)).toBe(false);
      expect(r1.seSolapaCon(r3)).toBe(true);
      expect(r1.duracionMinutos()).toBe(90);

      expect(() => RangoHorario.crear("14:00", "14:00")).toThrow(
        InvalidValueObjectError
      );
      expect(() => RangoHorario.crear("15:00", "14:00")).toThrow(
        InvalidValueObjectError
      );
      expect(() => RangoHorario.crear("25:00", "26:00")).toThrow(
        InvalidValueObjectError
      );
    });

    it("permite o rechaza solapamientos según estrategia y rechaza fechas fuera de rango", () => {
      const campEstricto = CampamentoFactory.crear({
        iglesiaId: "ig-1",
        nombre: "Campa ADOS 2026",
        fechaInicio: "2026-12-05",
        fechaFin: "2026-12-08",
        costoBase: 50000,
        costoProfe: 25000,
        permitirSolapamientoCronograma: false
      });

      const existente = new ActividadCronogramaCampamento({
        id: "act-1",
        campamentoId: campEstricto.id,
        titulo: "Devocional",
        fecha: "2026-12-06",
        rangoHorario: RangoHorario.crear("09:00", "10:30")
      });

      const choque = new ActividadCronogramaCampamento({
        id: "act-2",
        campamentoId: campEstricto.id,
        titulo: "Juego en cancha",
        fecha: "2026-12-06",
        rangoHorario: RangoHorario.crear("10:00", "11:30")
      });

      expect(() =>
        new SolapamientoPermitidoStrategy().validar(choque.comoItemHorario(), [
          existente.comoItemHorario()
        ])
      ).not.toThrow();

      expect(() =>
        new SolapamientoEstrictoStrategy().validar(choque.comoItemHorario(), [
          existente.comoItemHorario()
        ])
      ).toThrow(DomainError);

      expect(() =>
        choque.validarParaCampamento(campEstricto, [existente])
      ).toThrow(DomainError);

      campEstricto.actualizarPermitirSolapamiento(true);
      expect(() =>
        choque.validarParaCampamento(campEstricto, [existente])
      ).not.toThrow();

      const fueraDeRango = new ActividadCronogramaCampamento({
        id: "act-3",
        campamentoId: campEstricto.id,
        titulo: "Actividad inválida",
        fecha: "2026-12-09",
        rangoHorario: RangoHorario.crear("10:00", "11:00")
      });
      expect(() =>
        fueraDeRango.validarParaCampamento(campEstricto, [])
      ).toThrow(/fuera del rango/i);
    });
  });

  describe("InscripcionCampamento", () => {
    it("nace sin plan de cuotas y calcula tarifa base, profe, personalizada y saldo pendiente", () => {
      const camp = CampamentoFactory.crear({
        iglesiaId: "ig-1",
        nombre: "Campa Verano",
        fechaInicio: "2027-01-10",
        fechaFin: "2027-01-14",
        costoBase: 140000,
        costoProfe: 70000
      });

      const acampante = InscripcionCampamentoFactory.crear({
        campamentoId: camp.id,
        personaId: "p-1",
        rol: RolParticipanteCampamento.ACAMPANTE
      });
      const profe = InscripcionCampamentoFactory.crear({
        campamentoId: camp.id,
        personaId: "p-2",
        rol: RolParticipanteCampamento.PROFE
      });
      const becado = InscripcionCampamentoFactory.crear({
        campamentoId: camp.id,
        personaId: "p-3",
        rol: RolParticipanteCampamento.ACAMPANTE,
        costoPersonalizado: 95000.5
      });

      expect(acampante.planCuotasId).toBeNull();
      expect(profe.planCuotasId).toBeNull();
      expect(becado.planCuotasId).toBeNull();

      expect(acampante.calcularTarifaAplicable(camp).aDecimal()).toBe(140000);
      expect(profe.calcularTarifaAplicable(camp).aDecimal()).toBe(70000);
      expect(becado.calcularTarifaAplicable(camp).aDecimal()).toBe(95000.5);

      const saldo = becado.calcularSaldoPendiente(
        camp,
        MontoMonetario.desdeDecimal(45000.25)
      );
      expect(saldo.aDecimal()).toBe(50000.25);
    });
  });

  describe("EstadoCampamento (State Pattern)", () => {
    it("valida transiciones y bloquea modificaciones cuando está ARCHIVADO", () => {
      const camp = CampamentoFactory.crear({
        iglesiaId: "ig-1",
        nombre: "Retiro Jóvenes",
        fechaInicio: "2026-11-01",
        fechaFin: "2026-11-03",
        costoBase: 60000,
        costoProfe: 30000
      });

      expect(camp.estado).toBe(EstadoCampamento.BORRADOR);
      expect(() => camp.transicionarA(EstadoCampamento.FINALIZADO)).toThrow(
        InvalidStateTransitionError
      );

      camp.transicionarA(EstadoCampamento.ACTIVO);
      camp.transicionarA(EstadoCampamento.FINALIZADO);
      camp.transicionarA(EstadoCampamento.ARCHIVADO);

      expect(camp.permiteModificacionesOperativas()).toBe(false);
      expect(() => camp.actualizarDatos({ nombre: "Nuevo nombre" })).toThrow(
        DomainError
      );
      expect(() => camp.transicionarA(EstadoCampamento.ACTIVO)).toThrow(
        InvalidStateTransitionError
      );
    });
  });

  describe("Finanzas e Invitación Externa", () => {
    it("calcula balance = pagos + ventas + ofrendas - egresos + ajustes", () => {
      const pagos = [
        new PagoCampamento({
          campamentoId: "c-1",
          inscripcionId: "i-1",
          monto: MontoMonetario.desdeDecimal(1000.1),
          fecha: new Date("2026-12-01"),
          registradoPorUsuarioId: "u-1"
        })
      ];
      const movs = [
        new MovimientoCajaCampamento({
          campamentoId: "c-1",
          tipo: TipoMovimientoCajaCampamento.VENTA,
          descripcion: "Venta empanadas",
          monto: MontoMonetario.desdeDecimal(500.2),
          fecha: new Date("2026-12-02"),
          registradoPorUsuarioId: "u-1"
        }),
        new MovimientoCajaCampamento({
          campamentoId: "c-1",
          tipo: TipoMovimientoCajaCampamento.OFRENDA,
          descripcion: "Ofrenda especial",
          monto: MontoMonetario.desdeDecimal(200),
          fecha: new Date("2026-12-02"),
          registradoPorUsuarioId: "u-1"
        }),
        new MovimientoCajaCampamento({
          campamentoId: "c-1",
          tipo: TipoMovimientoCajaCampamento.EGRESO,
          descripcion: "Compra leña",
          monto: MontoMonetario.desdeDecimal(300.05),
          fecha: new Date("2026-12-03"),
          registradoPorUsuarioId: "u-1"
        }),
        new MovimientoCajaCampamento({
          campamentoId: "c-1",
          tipo: TipoMovimientoCajaCampamento.AJUSTE,
          descripcion: "Redondeo de caja",
          monto: MontoMonetario.desdeDecimal(10.05),
          fecha: new Date("2026-12-03"),
          registradoPorUsuarioId: "u-1"
        })
      ];

      const balance = calcularBalanceCampamento(pagos, movs);
      expect(balance.balanceTotal.aDecimal()).toBe(1410.3);
    });

    it("valida vigencia, uso único y revocación en InvitacionExternaCampamento", () => {
      const ahora = new Date("2026-12-26T12:00:00Z");
      const inv = new InvitacionExternaCampamento({
        campamentoId: "c-1",
        email: "externo@gmail.com",
        rolCampamento: RolEquipoCampamento.COCINA,
        token: "tok-seguro-123456",
        expiraEn: new Date("2027-01-02T12:00:00Z"),
        creadaPorUsuarioId: "u-admin"
      });

      expect(inv.estaVigente(ahora)).toBe(true);
      inv.marcarComoUsada(ahora);
      expect(() => inv.validarParaAceptar(ahora)).toThrow(/ya fue utilizada/i);
    });
  });
});
