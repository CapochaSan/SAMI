import { describe, expect, it } from "vitest";
import {
  buildAnalyticsSummaryCsvRows,
  buildCampDayRange,
  calcCampDurationDaysNights,
  canCollectFromFinancialReport,
  computeInstallmentBreakdown,
  filterBulkPlanAccounts,
  filterCamperRows,
  filterUnassignedForGroups,
  formatDayTabLabel,
  formatScheduleTime,
  getGroupLeaderLabel,
  groupActivitiesIntoClusters,
  toCamperRowVM,
  toDashboardBentoVM,
  toFinanceSummaryVM,
  toReportsAnalyticsVM
} from "@/adapters/campamentos-view.adapter";
import type {
  ActividadCronogramaCampamentoDto,
  EstadoCuentaInscripcionDto,
  GrupoConIntegrantes,
  InscripcionDetalle,
  MovimientoCajaCampamentoDto,
  PlanCuotasCampamentoDto,
  ResumenFinancieroCampamentoDto,
  VehiculoConPasajeros
} from "@/types/campamentos";

function makeInscripcion(overrides: Partial<InscripcionDetalle> = {}): InscripcionDetalle {
  return {
    id: "insc-1",
    campamentoId: "camp-4",
    personaId: "per-1",
    nombre: "Lucía",
    apellido: "Gómez",
    dni: "45123456",
    fechaNacimiento: "2010-05-10",
    sexo: "FEMENINO",
    telefono: "3511111111",
    domicilio: "Calle Falsa 123",
    tutorNombre: "María Gómez",
    telefonoEmergencia: "3512222222",
    rol: "ACAMPANTE",
    estadoInscripcion: "COMPLETADA",
    asiste: true,
    planCuotasId: null,
    costoPersonalizado: null,
    habitacion: "Pieza 1",
    restriccionesAlimentarias: null,
    menuEspecial: null,
    alergias: null,
    medicacion: null,
    obraSocial: "OSDE",
    grupoSanguineo: "O+",
    observacionesMedicas: null,
    contactoEmergenciaNombre: null,
    contactoEmergenciaTelefono: null,
    legacySaacId: null,
    ...overrides
  };
}

function makeResumen(
  overrides: Partial<ResumenFinancieroCampamentoDto> = {}
): ResumenFinancieroCampamentoDto {
  return {
    campamentoId: "camp-4",
    nombre: "Campa ADOS RDV",
    costoBase: "100000.00",
    costoProfe: "50000.00",
    totalInscriptos: 2,
    totalPagos: "3601700.00",
    totalVentas: "1015000.00",
    totalOfrendasPozo: "950000.00",
    totalSubsidiosAsignados: "915000.00",
    saldoDisponiblePozoOfrendas: "35000.00",
    totalEgresos: "500000.00",
    totalAjustesOtros: "0.00",
    saldoCaja: "5066700.00",
    totalPresupuesto: "6000000.00",
    totalRecaudadoImputado: "5531700.00",
    saldoPendienteGlobal: "468300.00",
    totalPagosEfectivo: "2000000.00",
    totalPagosTransferencia: "1601700.00",
    egresosEfectivo: "300000.00",
    egresosTransferencia: "200000.00",
    estadoCuotasResumen: {
      alDia: 10,
      conPagosParciales: 5,
      conCuotasVencidas: 2,
      sinPlanAsignado: 47
    },
    estadosCuenta: [
      {
        inscripcionId: "insc-1",
        personaId: "per-1",
        nombreCompleto: "Gómez Lucía",
        dni: "45123456",
        rol: "ACAMPANTE",
        asiste: true,
        planCuotasId: null,
        tarifaAplicable: "100000.00",
        pagosDirectos: "100000.00",
        ventasAsignadas: "0.00",
        subsidiosOfrendaAsignados: "0.00",
        totalCreditos: "100000.00",
        saldoPendiente: "0.00",
        excedente: "0.00",
        porcentajeCubierto: 100,
        estadoPago: "COMPLETAMENTE_PAGO"
      },
      {
        inscripcionId: "insc-2",
        personaId: "per-2",
        nombreCompleto: "Pérez Juan",
        dni: null,
        rol: "ACAMPANTE",
        asiste: true,
        planCuotasId: "plan-1",
        tarifaAplicable: "100000.00",
        pagosDirectos: "40000.00",
        ventasAsignadas: "0.00",
        subsidiosOfrendaAsignados: "0.00",
        totalCreditos: "40000.00",
        saldoPendiente: "60000.00",
        excedente: "0.00",
        porcentajeCubierto: 40,
        estadoPago: "PARCIALMENTE_PAGO"
      }
    ],
    ...overrides
  };
}

describe("campamentos-view.adapter", () => {
  it("calcula toFinanceSummaryVM con exactitud al centavo y preserva fórmula reconciliada", () => {
    const vm = toFinanceSummaryVM(makeResumen());
    expect(vm.totalIngresos).toBe("5566700.00");
    expect(vm.totalEgresos).toBe("500000.00");
    expect(vm.balanceNetoCaja).toBe("5066700.00");
    expect(vm.cobrosEfectivo).toBe("2000000.00");
    expect(vm.cobrosTransferencias).toBe("1601700.00");
    expect(vm.egresosEfectivo).toBe("300000.00");
    expect(vm.egresosTransferencia).toBe("200000.00");
    expect(vm.cuotasResumen).toEqual({
      alDia: 10,
      conPagosParciales: 5,
      conCuotasVencidas: 2,
      sinPlanAsignado: 47
    });
    expect(vm.distribucionPagos).toEqual({
      COMPLETAMENTE_PAGO: 1,
      PARCIALMENTE_PAGO: 1,
      SIN_SALDO_A_FAVOR: 0
    });
  });

  it("construye toDashboardBentoVM con cocina, transporte y grupos", () => {
    const inscripciones = [
      makeInscripcion({ id: "insc-1", menuEspecial: "Celíaco", alergias: "TACC" }),
      makeInscripcion({ id: "insc-2", nombre: "Juan", apellido: "Pérez", dni: null, obraSocial: null, grupoSanguineo: null, alergias: "Maní" })
    ];
    const grupos: GrupoConIntegrantes[] = [
      {
        id: "g-1",
        campamentoId: "camp-4",
        nombre: "Equipo Rojo",
        tipo: "EQUIPO",
        capacidad: 20,
        restriccionSexo: "MIXTO",
        color: "#c85a32",
        descripcion: "",
        legacySaacId: null,
        integrantesIds: ["insc-1", "insc-2"]
      },
      {
        id: "g-2",
        campamentoId: "camp-4",
        nombre: "Pieza 1",
        tipo: "HABITACION",
        capacidad: 6,
        restriccionSexo: "F",
        color: "#1f5e4b",
        descripcion: "",
        legacySaacId: null,
        integrantesIds: ["insc-1"]
      }
    ];
    const vehiculos: VehiculoConPasajeros[] = [
      {
        id: "v-1",
        campamentoId: "camp-4",
        nombre: "Colectivo Principal",
        tipo: "COLECTIVO",
        capacidadAsientos: 45,
        patente: "AAA111",
        tramo: "AMBOS",
        responsableNombre: "Santi",
        responsableTelefono: "3510000000",
        observaciones: null,
        legacySaacId: null,
        pasajeros: [
          { inscripcionId: "insc-1", viajaIda: true, viajaVuelta: true, presenteIda: true, presenteVuelta: false },
          { inscripcionId: "insc-2", viajaIda: true, viajaVuelta: false, presenteIda: false, presenteVuelta: false }
        ]
      }
    ];

    const bento = toDashboardBentoVM({
      inscripciones,
      resumen: makeResumen(),
      grupos,
      vehiculos
    });

    expect(bento.cocina.totalAlertas).toBe(2);
    expect(bento.cocina.resumenPorCategoria).toEqual({
      Celíaco: 1,
      Alergias: 1
    });
    expect(bento.transporte.totalCapacidad).toBe(45);
    expect(bento.transporte.viajaIda).toBe(2);
    expect(bento.transporte.viajaVuelta).toBe(1);
    expect(bento.transporte.checkInIda).toBe(1);
    expect(bento.gruposStats).toEqual({
      totalEquipos: 1,
      asignadosEquipos: 2,
      totalHabitaciones: 1,
      camasOcupadas: 1
    });
    expect(bento.unpaidCount).toBe(1);
  });

  it("filtra filas en filterCamperRows sin tildes, por DNI real, pago y ficha médica pendiente", () => {
    const resumen = makeResumen();
    const row1 = toCamperRowVM(makeInscripcion(), resumen.estadosCuenta[0]);
    const row2 = toCamperRowVM(
      makeInscripcion({
        id: "insc-2",
        nombre: "Martín",
        apellido: "Pérez",
        dni: "SAMI-99",
        sexo: "M",
        fechaNacimiento: "2000-01-01",
        obraSocial: null,
        grupoSanguineo: null,
        asiste: false
      }),
      resumen.estadosCuenta[1]
    );

    const byAccent = filterCamperRows([row1, row2], {
      search: "lucia gomez",
      rol: "ALL",
      asistencia: "ALL",
      pago: "ALL",
      sexo: "",
      edadMin: "",
      edadMax: "",
      docMedical: "ALL"
    });
    expect(byAccent.map((r) => r.id)).toEqual(["insc-1"]);

    const sinDni = filterCamperRows([row1, row2], {
      search: "",
      rol: "ALL",
      asistencia: "ALL",
      pago: "PARCIAL",
      sexo: "M",
      edadMin: "18",
      edadMax: "40",
      docMedical: "SIN_DNI"
    });
    expect(sinDni.map((r) => r.id)).toEqual(["insc-2"]);

    const medPendiente = filterCamperRows([row1, row2], {
      search: "",
      rol: "ALL",
      asistencia: "NO_ASISTEN",
      pago: "ALL",
      sexo: "",
      edadMin: "",
      edadMax: "",
      docMedical: "MEDICA_PENDIENTE"
    });
    expect(medPendiente.map((r) => r.id)).toEqual(["insc-2"]);
  });

  it("construye toReportsAnalyticsVM con demografía, gastos por categoría y exactitud monetaria", () => {
    const year = new Date().getFullYear();
    const inscripciones = [
      makeInscripcion({
        id: "i-1",
        sexo: "FEMENINO",
        fechaNacimiento: `${year - 10}-01-01`,
        rol: "ACAMPANTE",
        asiste: true
      }),
      makeInscripcion({
        id: "i-2",
        sexo: "MASCULINO",
        fechaNacimiento: `${year - 15}-01-01`,
        rol: "ACAMPANTE",
        asiste: true
      }),
      makeInscripcion({
        id: "i-3",
        sexo: "MASCULINO",
        fechaNacimiento: `${year - 35}-01-01`,
        rol: "PROFE",
        asiste: true
      }),
      makeInscripcion({
        id: "i-4",
        sexo: "FEMENINO",
        fechaNacimiento: `${year - 20}-01-01`,
        rol: "COCINA",
        asiste: false
      })
    ];
    const movimientos: MovimientoCajaCampamentoDto[] = [
      {
        id: "m-1",
        campamentoId: "camp-4",
        tipo: "EGRESO",
        categoria: "Comida",
        descripcion: "Verdulería",
        monto: "150000.25",
        fecha: "2026-01-10",
        medioPago: "Efectivo",
        inscripcionId: null,
        comprobante: null,
        registradoPorUsuarioId: "u-1",
        legacySaacId: null
      },
      {
        id: "m-2",
        campamentoId: "camp-4",
        tipo: "EGRESO",
        categoria: "Comida",
        descripcion: "Carnicería",
        monto: "249999.75",
        fecha: "2026-01-11",
        medioPago: "Transferencia",
        inscripcionId: null,
        comprobante: null,
        registradoPorUsuarioId: "u-1",
        legacySaacId: null
      },
      {
        id: "m-3",
        campamentoId: "camp-4",
        tipo: "EGRESO",
        categoria: "Transporte",
        descripcion: "Combustible",
        monto: "100000.00",
        fecha: "2026-01-11",
        medioPago: "Transferencia",
        inscripcionId: null,
        comprobante: null,
        registradoPorUsuarioId: "u-1",
        legacySaacId: null
      }
    ];

    const vm = toReportsAnalyticsVM({
      inscripciones,
      resumen: makeResumen(),
      movimientos
    });

    expect(vm.totalAsistentes).toBe(3);
    expect(vm.mujeres).toBe(1);
    expect(vm.hombres).toBe(2);
    expect(vm.ninos0a12).toBe(1);
    expect(vm.adolescentes13a17).toBe(1);
    expect(vm.adultos30mas).toBe(1);
    expect(vm.gastosPorCategoria).toHaveLength(2);
    expect(vm.gastosPorCategoria[0]?.label).toBe("Comida");
    expect(vm.gastosPorCategoria[0]?.value).toBe(400000);
    expect(vm.gastosPorCategoria[1]?.label).toBe("Transporte");
    expect(vm.gastosPorCategoria[1]?.value).toBe(100000);
    expect(vm.finanzas?.balanceNetoCaja).toBe("5066700.00");

    const csvNoFin = buildAnalyticsSummaryCsvRows(vm, "Campa ADOS", false);
    expect(csvNoFin.some((r) => r.Seccion === "Finanzas")).toBe(false);
    const csvWithFin = buildAnalyticsSummaryCsvRows(vm, "Campa ADOS", true);
    expect(csvWithFin.some((r) => r.Metrica === "Balance Neto en Caja")).toBe(true);
  });

  it("resuelve rangos de días, formato de hora, clusters paralelos y duración de campamento", () => {
    expect(buildCampDayRange("2026-01-10", "2026-01-12")).toEqual([
      "2026-01-10",
      "2026-01-11",
      "2026-01-12"
    ]);
    expect(calcCampDurationDaysNights("2026-01-10", "2026-01-12")).toEqual({
      days: 3,
      nights: 2
    });
    expect(formatScheduleTime("14:30", "24h")).toBe("14:30");
    expect(formatScheduleTime("14:30", "12h")).toBe("2:30 PM");
    expect(formatScheduleTime("00:05", "12h")).toBe("12:05 AM");
    expect(formatDayTabLabel("2026-01-10", 0).short).toBe("Día 1");

    const acts: ActividadCronogramaCampamentoDto[] = [
      {
        id: "a1",
        campamentoId: "c1",
        categoriaId: null,
        titulo: "Desayuno",
        descripcion: "",
        lugar: "Comedor",
        fecha: "2026-01-10",
        horaInicio: "08:00",
        horaFin: "09:00",
        responsable: null,
        legacySaacId: null
      },
      {
        id: "a2",
        campamentoId: "c1",
        categoriaId: null,
        titulo: "Taller Varones",
        descripcion: "",
        lugar: "Cancha",
        fecha: "2026-01-10",
        horaInicio: "09:30",
        horaFin: "11:00",
        responsable: null,
        legacySaacId: null
      },
      {
        id: "a3",
        campamentoId: "c1",
        categoriaId: null,
        titulo: "Taller Mujeres",
        descripcion: "",
        lugar: "Salón",
        fecha: "2026-01-10",
        horaInicio: "10:00",
        horaFin: "11:30",
        responsable: null,
        legacySaacId: null
      },
      {
        id: "a4",
        campamentoId: "c1",
        categoriaId: null,
        titulo: "Almuerzo",
        descripcion: "",
        lugar: "Comedor",
        fecha: "2026-01-10",
        horaInicio: "12:00",
        horaFin: "13:30",
        responsable: null,
        legacySaacId: null
      }
    ];

    const clusters = groupActivitiesIntoClusters(acts);
    expect(clusters).toHaveLength(3);
    expect(clusters[0]?.items.map((x) => x.id)).toEqual(["a1"]);
    expect(clusters[1]?.items.map((x) => x.id)).toEqual(["a2", "a3"]);
    expect(clusters[1]?.horaFin).toBe("11:30");
    expect(clusters[2]?.items.map((x) => x.id)).toEqual(["a4"]);
  });

  it("filtra asignación masiva de planes por sin-plan, rol, estado de pago y búsqueda sin tildes", () => {
    const accounts: EstadoCuentaInscripcionDto[] = [
      {
        inscripcionId: "a1",
        personaId: "p1",
        nombreCompleto: "Gómez Lucía",
        dni: "45123456",
        rol: "ACAMPANTE",
        asiste: true,
        planCuotasId: null,
        tarifaAplicable: "100000.00",
        pagosDirectos: "0.00",
        ventasAsignadas: "0.00",
        subsidiosOfrendaAsignados: "0.00",
        totalCreditos: "0.00",
        saldoPendiente: "100000.00",
        excedente: "0.00",
        porcentajeCubierto: 0,
        estadoPago: "SIN_SALDO_A_FAVOR"
      },
      {
        inscripcionId: "a2",
        personaId: "p2",
        nombreCompleto: "Pérez Juan",
        dni: "40000111",
        rol: "PROFE",
        asiste: true,
        planCuotasId: "plan-1",
        tarifaAplicable: "50000.00",
        pagosDirectos: "20000.00",
        ventasAsignadas: "0.00",
        subsidiosOfrendaAsignados: "0.00",
        totalCreditos: "20000.00",
        saldoPendiente: "30000.00",
        excedente: "0.00",
        porcentajeCubierto: 40,
        estadoPago: "PARCIALMENTE_PAGO"
      },
      {
        inscripcionId: "a3",
        personaId: "p3",
        nombreCompleto: "Martínez Sofía",
        dni: "44222333",
        rol: "ACAMPANTE",
        asiste: true,
        planCuotasId: null,
        tarifaAplicable: "100000.00",
        pagosDirectos: "100000.00",
        ventasAsignadas: "0.00",
        subsidiosOfrendaAsignados: "0.00",
        totalCreditos: "100000.00",
        saldoPendiente: "0.00",
        excedente: "0.00",
        porcentajeCubierto: 100,
        estadoPago: "COMPLETAMENTE_PAGO"
      }
    ];

    expect(
      filterBulkPlanAccounts(accounts, {
        search: "",
        onlyWithoutPlan: true,
        rol: "ALL",
        estadoPago: "ALL"
      }).map((x) => x.inscripcionId)
    ).toEqual(["a1", "a3"]);

    expect(
      filterBulkPlanAccounts(accounts, {
        search: "lucia gomez",
        onlyWithoutPlan: true,
        rol: "ACAMPANTE",
        estadoPago: "CON_DEUDA"
      }).map((x) => x.inscripcionId)
    ).toEqual(["a1"]);

    expect(
      filterBulkPlanAccounts(accounts, {
        search: "",
        onlyWithoutPlan: false,
        rol: "PROFE",
        estadoPago: "PARCIALMENTE_PAGO"
      }).map((x) => x.inscripcionId)
    ).toEqual(["a2"]);
  });

  it("calcula el estado de cada cuota y valida visibilidad de Cobrar según rol y estado", () => {
    const plan: PlanCuotasCampamentoDto = {
      id: "plan-3",
      campamentoId: "camp-4",
      nombre: "Plan 3 Cuotas",
      descripcion: "",
      cantidadCuotas: 3,
      montoTotal: 150000,
      activo: true,
      detalleCuotas: [
        { numero: 1, descripcion: "Cuota 1", monto: 50000, vencimiento: "2026-01-10" },
        { numero: 2, descripcion: "Cuota 2", monto: 50000, vencimiento: "2026-02-10" },
        { numero: 3, descripcion: "Cuota 3", monto: 50000, vencimiento: "2026-04-10" }
      ]
    };

    const breakdown = computeInstallmentBreakdown(plan, "70000.00", "2026-03-01");
    expect(breakdown.map((b) => b.estado)).toEqual([
      "PAGADA",
      "VENCIDA",
      "PENDIENTE"
    ]);
    expect(breakdown[1]?.cubierto).toBe("20000.00");
    expect(breakdown[1]?.pendiente).toBe("30000.00");

    expect(
      canCollectFromFinancialReport({
        rol: "ADMIN_CAMPAMENTO",
        estadoCampamento: "ACTIVO"
      })
    ).toBe(true);
    expect(
      canCollectFromFinancialReport({
        rol: "TESORERO",
        estadoCampamento: "ACTIVO"
      })
    ).toBe(true);
    expect(
      canCollectFromFinancialReport({
        rol: "TESORERO",
        estadoCampamento: "ARCHIVADO"
      })
    ).toBe(false);
    expect(
      canCollectFromFinancialReport({
        rol: "SOLO_LECTURA",
        estadoCampamento: "ACTIVO"
      })
    ).toBe(false);
    expect(
      canCollectFromFinancialReport({
        rol: "COCINA",
        estadoCampamento: "ACTIVO"
      })
    ).toBe(false);
  });

  it("resuelve etiquetas contextuales de líder en getGroupLeaderLabel", () => {
    expect(getGroupLeaderLabel("EQUIPO").singular).toBe("Capitán");
    expect(getGroupLeaderLabel("EQUIPO").shortPrefix).toBe("Cap.");
    expect(getGroupLeaderLabel("HABITACION").singular).toBe("Encargado de pieza");
    expect(getGroupLeaderLabel("HABITACION").shortPrefix).toBe("Enc.");
    expect(getGroupLeaderLabel("DEVOCIONAL").singular).toBe("Encargado de devocional");
    expect(getGroupLeaderLabel("SERVICIO").singular).toBe("Responsable de turno");
    expect(getGroupLeaderLabel("SERVICIO").shortPrefix).toBe("Resp.");
  });

  it("filtra y ordena sin asignar en filterUnassignedForGroups (400+ escalable)", () => {
    const year = new Date().getFullYear();
    const list = [
      makeInscripcion({
        id: "i-1",
        nombre: "Sofía",
        apellido: "Álvarez",
        rol: "ACAMPANTE",
        sexo: "FEMENINO",
        fechaNacimiento: `${year - 15}-01-01`,
        asiste: true
      }),
      makeInscripcion({
        id: "i-2",
        nombre: "Lucas",
        apellido: "Benítez",
        rol: "PROFE",
        sexo: "MASCULINO",
        fechaNacimiento: `${year - 28}-01-01`,
        asiste: true
      }),
      makeInscripcion({
        id: "i-3",
        nombre: "Camila",
        apellido: "Castro",
        rol: "ACAMPANTE",
        sexo: "FEMENINO",
        fechaNacimiento: `${year - 13}-01-01`,
        asiste: false
      }),
      makeInscripcion({
        id: "i-4",
        nombre: "Mateo",
        apellido: "Díaz",
        rol: "ACAMPANTE",
        sexo: "MASCULINO",
        fechaNacimiento: `${year - 17}-01-01`,
        asiste: true
      })
    ];

    const assigned = new Set<string>(["i-4"]);

    // Por defecto excluye no asistentes y ya asignados
    const base = filterUnassignedForGroups(list, assigned, {
      soloAsisten: true,
      sortBy: "az"
    });
    expect(base.map((x) => x.id)).toEqual(["i-1", "i-2"]);

    // Incluye no asistentes y filtra por rango de edad 13–17 ordenado descendente
    const teensDesc = filterUnassignedForGroups(list, new Set(), {
      rol: "ACAMPANTE",
      edadMin: "13",
      edadMax: "17",
      soloAsisten: false,
      sortBy: "age_desc"
    });
    expect(teensDesc.map((x) => x.id)).toEqual(["i-4", "i-1", "i-3"]);

    // Filtra por sexo y rol
    const profesM = filterUnassignedForGroups(list, new Set(), {
      rol: "PROFE",
      sexo: "M"
    });
    expect(profesM.map((x) => x.id)).toEqual(["i-2"]);
  });
});
