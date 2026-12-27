import type {
  ActividadCronogramaCampamentoDto,
  CampamentoListItem,
  EstadoCampamentoDto,
  EstadoCuentaInscripcionDto,
  GrupoConIntegrantes,
  InscripcionDetalle,
  MovimientoCajaCampamentoDto,
  PagoCampamentoDto,
  PlanCuotasCampamentoDto,
  ResumenFinancieroCampamentoDto,
  RolEquipoCampamentoDto,
  RolParticipanteCampamentoDto,
  VehiculoConPasajeros
} from "@/types/campamentos";
import { ROL_PARTICIPANTE_LABELS } from "@/types/campamentos";
import { campPermisos } from "@/lib/permissions";
import type { DonutSegment } from "@/components/ui/DonutChart";

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function calcAgeFromIso(birthIso?: string | null): number | null {
  if (!birthIso) return null;
  const datePart = birthIso.split("T")[0];
  const dob = new Date(`${datePart}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function hasRealDni(dni?: string | null): boolean {
  if (!dni) return false;
  const trimmed = dni.trim();
  if (!trimmed || trimmed.startsWith("SAMI-")) return false;
  return /^\d+$/.test(trimmed.replace(/\./g, ""));
}

export function extractCampYear(camp: Pick<CampamentoListItem, "fechaInicio">): string {
  const raw = camp.fechaInicio?.split("T")[0] ?? "";
  const year = raw.split("-")[0];
  return year && /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
}

/** Aritmética entera en centavos para evitar imprecisiones de punto flotante. */
function parseToCents(raw: string | number | null | undefined): number {
  if (raw === null || raw === undefined) return 0;
  const cleaned = String(raw).trim();
  if (!cleaned) return 0;
  const match = /^(-)?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) {
    const n = Number(cleaned);
    return Number.isFinite(n) ? Math.round(n * 100) : 0;
  }
  const neg = Boolean(match[1]);
  const intPart = Number(match[2] ?? "0");
  const fracPart = Number(((match[3] ?? "") + "00").slice(0, 2));
  const total = intPart * 100 + fracPart;
  return neg && total !== 0 ? -total : total;
}

function centsToDecimal(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

function isTransferencia(medioPago?: string | null): boolean {
  return (medioPago ?? "").trim().toLowerCase().includes("transf");
}

function normalizeSexoShort(sexo?: string | null): "M" | "F" | null {
  const v = (sexo ?? "").trim().toUpperCase();
  if (v === "M" || v === "MASCULINO") return "M";
  if (v === "F" || v === "FEMENINO") return "F";
  return null;
}

export interface FinanceSummaryVM {
  totalIngresos: string;
  totalEgresos: string;
  balanceNetoCaja: string;
  totalPresupuesto: string;
  totalRecaudadoImputado: string;
  saldoPendienteGlobal: string;
  cobrosEfectivo: string;
  cobrosTransferencias: string;
  egresosEfectivo: string;
  egresosTransferencia: string;
  creditoVentas: string;
  ofrendasPozoTotal: string;
  ofrendasAsignadas: string;
  ofrendasDisponibles: string;
  pagosDirectos: string;
  ejecucionGlobalPct: number;
  distribucionPagos: Record<EstadoCuentaInscripcionDto["estadoPago"], number>;
  cuotasResumen: {
    alDia: number;
    conPagosParciales: number;
    conCuotasVencidas: number;
    sinPlanAsignado: number;
  };
}

export function toFinanceSummaryVM(
  resumen: ResumenFinancieroCampamentoDto,
  pagos?: PagoCampamentoDto[],
  movimientos?: MovimientoCajaCampamentoDto[]
): FinanceSummaryVM {
  const pagosCents = parseToCents(resumen.totalPagos);
  const ventasCents = parseToCents(resumen.totalVentas);
  const ofrendasPozoCents = parseToCents(resumen.totalOfrendasPozo);
  const totalIngresosCents = pagosCents + ventasCents + ofrendasPozoCents;

  let cobrosEfCents =
    resumen.totalPagosEfectivo !== undefined
      ? parseToCents(resumen.totalPagosEfectivo)
      : -1;
  let cobrosTrCents =
    resumen.totalPagosTransferencia !== undefined
      ? parseToCents(resumen.totalPagosTransferencia)
      : -1;

  if (cobrosEfCents < 0 || cobrosTrCents < 0) {
    if (pagos && pagos.length > 0) {
      cobrosEfCents = 0;
      cobrosTrCents = 0;
      for (const p of pagos) {
        const c = parseToCents(p.monto);
        if (isTransferencia(p.medioPago)) cobrosTrCents += c;
        else cobrosEfCents += c;
      }
    } else {
      cobrosEfCents = 0;
      cobrosTrCents = 0;
    }
  }

  let egresosEfCents =
    resumen.egresosEfectivo !== undefined
      ? parseToCents(resumen.egresosEfectivo)
      : -1;
  let egresosTrCents =
    resumen.egresosTransferencia !== undefined
      ? parseToCents(resumen.egresosTransferencia)
      : -1;

  if (egresosEfCents < 0 || egresosTrCents < 0) {
    if (movimientos && movimientos.length > 0) {
      egresosEfCents = 0;
      egresosTrCents = 0;
      for (const m of movimientos) {
        if (m.tipo !== "EGRESO") continue;
        const c = parseToCents(m.monto);
        if (isTransferencia(m.medioPago)) egresosTrCents += c;
        else egresosEfCents += c;
      }
    } else {
      egresosEfCents = 0;
      egresosTrCents = 0;
    }
  }

  const presupuestoCents = parseToCents(resumen.totalPresupuesto);
  const recaudadoCents = parseToCents(resumen.totalRecaudadoImputado);
  const ejecucionGlobalPct =
    presupuestoCents > 0
      ? Number(((recaudadoCents / presupuestoCents) * 100).toFixed(1))
      : 0;

  const distribucionPagos: Record<EstadoCuentaInscripcionDto["estadoPago"], number> = {
    COMPLETAMENTE_PAGO: 0,
    PARCIALMENTE_PAGO: 0,
    SIN_SALDO_A_FAVOR: 0
  };
  let sinPlanFallback = 0;
  let alDiaFallback = 0;
  let parcialFallback = 0;

  for (const ec of resumen.estadosCuenta) {
    distribucionPagos[ec.estadoPago] += 1;
    if (!ec.planCuotasId) {
      sinPlanFallback += 1;
    } else if (ec.estadoPago === "COMPLETAMENTE_PAGO") {
      alDiaFallback += 1;
    } else if (ec.estadoPago === "PARCIALMENTE_PAGO") {
      parcialFallback += 1;
    }
  }

  return {
    totalIngresos: centsToDecimal(totalIngresosCents),
    totalEgresos: resumen.totalEgresos,
    balanceNetoCaja: resumen.saldoCaja,
    totalPresupuesto: resumen.totalPresupuesto,
    totalRecaudadoImputado: resumen.totalRecaudadoImputado,
    saldoPendienteGlobal: resumen.saldoPendienteGlobal,
    cobrosEfectivo: centsToDecimal(cobrosEfCents),
    cobrosTransferencias: centsToDecimal(cobrosTrCents),
    egresosEfectivo: centsToDecimal(egresosEfCents),
    egresosTransferencia: centsToDecimal(egresosTrCents),
    creditoVentas: resumen.totalVentas,
    ofrendasPozoTotal: resumen.totalOfrendasPozo,
    ofrendasAsignadas: resumen.totalSubsidiosAsignados,
    ofrendasDisponibles: resumen.saldoDisponiblePozoOfrendas,
    pagosDirectos: resumen.totalPagos,
    ejecucionGlobalPct,
    distribucionPagos,
    cuotasResumen: resumen.estadoCuotasResumen ?? {
      alDia: alDiaFallback,
      conPagosParciales: parcialFallback,
      conCuotasVencidas: 0,
      sinPlanAsignado: sinPlanFallback
    }
  };
}

export interface KitchenAlertItemVM {
  inscripcionId: string;
  nombreCompleto: string;
  rol: RolParticipanteCampamentoDto;
  menuEspecial: string | null;
  restriccionesAlimentarias: string | null;
  alergias: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
}

export interface KitchenAlertsVM {
  totalAlertas: number;
  totalInscriptos: number;
  resumenPorCategoria: Record<string, number>;
  participantes: KitchenAlertItemVM[];
}

export function toKitchenAlertsVM(
  inscripciones: InscripcionDetalle[]
): KitchenAlertsVM {
  const asistentes = inscripciones.filter((i) => i.asiste);
  const resumenPorCategoria: Record<string, number> = {};
  const participantes: KitchenAlertItemVM[] = [];

  for (const i of asistentes) {
    const menu = i.menuEspecial?.trim() || null;
    const rest = i.restriccionesAlimentarias?.trim() || null;
    const alerg = i.alergias?.trim() || null;
    if (!menu && !rest && !alerg) continue;

    if (menu) {
      resumenPorCategoria[menu] = (resumenPorCategoria[menu] ?? 0) + 1;
    } else if (rest) {
      resumenPorCategoria["Restricciones"] =
        (resumenPorCategoria["Restricciones"] ?? 0) + 1;
    } else if (alerg) {
      resumenPorCategoria["Alergias"] =
        (resumenPorCategoria["Alergias"] ?? 0) + 1;
    }

    participantes.push({
      inscripcionId: i.id,
      nombreCompleto: `${i.apellido} ${i.nombre}`.trim(),
      rol: i.rol,
      menuEspecial: menu,
      restriccionesAlimentarias: rest,
      alergias: alerg,
      tutorNombre: i.tutorNombre ?? i.contactoEmergenciaNombre ?? null,
      telefonoEmergencia:
        i.telefonoEmergencia ?? i.contactoEmergenciaTelefono ?? null
    });
  }

  return {
    totalAlertas: participantes.length,
    totalInscriptos: asistentes.length,
    resumenPorCategoria,
    participantes
  };
}

export interface MedicalRecordRowVM {
  inscripcionId: string;
  nombreCompleto: string;
  dni: string | null;
  edad: number | null;
  rol: RolParticipanteCampamentoDto;
  obraSocial: string | null;
  grupoSanguineo: string | null;
  alergias: string | null;
  restriccionesAlimentarias: string | null;
  menuEspecial: string | null;
  medicacion: string | null;
  observacionesMedicas: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
  tieneRestriccionAlimentaria: boolean;
  tieneAlertaMedica: boolean;
  tieneCualquierAlerta: boolean;
  raw: InscripcionDetalle;
}

export function toMedicalRecordsVM(
  inscripciones: InscripcionDetalle[]
): MedicalRecordRowVM[] {
  return inscripciones
    .filter((i) => i.asiste)
    .map((i) => {
      const tieneRestriccionAlimentaria = Boolean(
        i.menuEspecial?.trim() || i.restriccionesAlimentarias?.trim()
      );
      const tieneAlertaMedica = Boolean(
        i.alergias?.trim() ||
          i.medicacion?.trim() ||
          i.observacionesMedicas?.trim()
      );
      return {
        inscripcionId: i.id,
        nombreCompleto: `${i.apellido} ${i.nombre}`.trim(),
        dni: i.dni,
        edad: calcAgeFromIso(i.fechaNacimiento),
        rol: i.rol,
        obraSocial: i.obraSocial?.trim() || null,
        grupoSanguineo: i.grupoSanguineo?.trim() || null,
        alergias: i.alergias?.trim() || null,
        restriccionesAlimentarias: i.restriccionesAlimentarias?.trim() || null,
        menuEspecial: i.menuEspecial?.trim() || null,
        medicacion: i.medicacion?.trim() || null,
        observacionesMedicas: i.observacionesMedicas?.trim() || null,
        tutorNombre: i.tutorNombre ?? i.contactoEmergenciaNombre ?? null,
        telefonoEmergencia:
          i.telefonoEmergencia ?? i.contactoEmergenciaTelefono ?? null,
        tieneRestriccionAlimentaria,
        tieneAlertaMedica,
        tieneCualquierAlerta: tieneRestriccionAlimentaria || tieneAlertaMedica,
        raw: i
      };
    });
}

export interface CamperRowVM {
  id: string;
  personaId: string;
  nombreCompleto: string;
  apellido: string;
  nombre: string;
  dni: string | null;
  tieneDniReal: boolean;
  fechaNacimiento: string | null;
  edad: number | null;
  sexo: "M" | "F" | null;
  rol: RolParticipanteCampamentoDto;
  asiste: boolean;
  telefonoPersonal: string | null;
  tutorNombre: string | null;
  telefonoEmergencia: string | null;
  habitacion: string | null;
  tieneFichaMedica: boolean;
  tieneAlertaSalud: boolean;
  estadoPago: EstadoCuentaInscripcionDto["estadoPago"] | null;
  tarifaAplicable: string | null;
  totalCreditos: string | null;
  saldoPendiente: string | null;
  raw: InscripcionDetalle;
}

export interface CamperFiltersInput {
  search: string;
  rol: string;
  asistencia: "ALL" | "ASISTEN" | "NO_ASISTEN";
  pago: "ALL" | "PAGO" | "PARCIAL" | "PENDIENTE";
  sexo: "" | "M" | "F";
  edadMin: string;
  edadMax: string;
  docMedical: "ALL" | "CON_DNI" | "SIN_DNI" | "MEDICA_PENDIENTE";
}

export function toCamperRowVM(
  i: InscripcionDetalle,
  cuenta?: EstadoCuentaInscripcionDto
): CamperRowVM {
  const tieneFichaMedica = Boolean(
    i.obraSocial?.trim() ||
      i.grupoSanguineo?.trim() ||
      i.alergias?.trim() ||
      i.restriccionesAlimentarias?.trim() ||
      i.menuEspecial?.trim() ||
      i.medicacion?.trim() ||
      i.observacionesMedicas?.trim()
  );
  const tieneAlertaSalud = Boolean(
    i.alergias?.trim() ||
      i.restriccionesAlimentarias?.trim() ||
      i.menuEspecial?.trim() ||
      i.medicacion?.trim()
  );

  return {
    id: i.id,
    personaId: i.personaId,
    nombreCompleto: `${i.apellido} ${i.nombre}`.trim(),
    apellido: i.apellido,
    nombre: i.nombre,
    dni: i.dni,
    tieneDniReal: hasRealDni(i.dni),
    fechaNacimiento: i.fechaNacimiento,
    edad: calcAgeFromIso(i.fechaNacimiento),
    sexo: normalizeSexoShort(i.sexo),
    rol: i.rol,
    asiste: i.asiste,
    telefonoPersonal: i.telefono?.trim() || null,
    tutorNombre: i.tutorNombre?.trim() || i.contactoEmergenciaNombre?.trim() || null,
    telefonoEmergencia:
      i.telefonoEmergencia?.trim() ||
      i.contactoEmergenciaTelefono?.trim() ||
      null,
    habitacion: i.habitacion?.trim() || null,
    tieneFichaMedica,
    tieneAlertaSalud,
    estadoPago: cuenta?.estadoPago ?? null,
    tarifaAplicable: cuenta?.tarifaAplicable ?? null,
    totalCreditos: cuenta?.totalCreditos ?? null,
    saldoPendiente: cuenta?.saldoPendiente ?? null,
    raw: i
  };
}

export function filterCamperRows(
  rows: CamperRowVM[],
  filters: CamperFiltersInput
): CamperRowVM[] {
  const q = normalizeSearchText(filters.search);
  const minAge = filters.edadMin.trim() ? Number(filters.edadMin) : null;
  const maxAge = filters.edadMax.trim() ? Number(filters.edadMax) : null;

  return rows.filter((row) => {
    if (filters.rol !== "ALL" && row.rol !== filters.rol) return false;
    if (filters.asistencia === "ASISTEN" && !row.asiste) return false;
    if (filters.asistencia === "NO_ASISTEN" && row.asiste) return false;

    if (filters.pago !== "ALL") {
      if (filters.pago === "PAGO" && row.estadoPago !== "COMPLETAMENTE_PAGO") {
        return false;
      }
      if (filters.pago === "PARCIAL" && row.estadoPago !== "PARCIALMENTE_PAGO") {
        return false;
      }
      if (
        filters.pago === "PENDIENTE" &&
        row.estadoPago !== "SIN_SALDO_A_FAVOR"
      ) {
        return false;
      }
    }

    if (filters.sexo && row.sexo !== filters.sexo) return false;

    if (minAge !== null && Number.isFinite(minAge)) {
      if (row.edad === null || row.edad < minAge) return false;
    }
    if (maxAge !== null && Number.isFinite(maxAge)) {
      if (row.edad === null || row.edad > maxAge) return false;
    }

    if (filters.docMedical === "CON_DNI" && !row.tieneDniReal) return false;
    if (filters.docMedical === "SIN_DNI" && row.tieneDniReal) return false;
    if (filters.docMedical === "MEDICA_PENDIENTE" && row.tieneFichaMedica) {
      return false;
    }

    if (!q) return true;
    const haystack = normalizeSearchText(
      `${row.apellido} ${row.nombre} ${row.dni ?? ""} ${row.telefonoPersonal ?? ""} ${row.tutorNombre ?? ""} ${row.telefonoEmergencia ?? ""}`
    );
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export interface DashboardBentoVM {
  balance: {
    presupuestoTotal: string;
    recaudadoImputado: string;
    porcentajeEjecucion: number;
    efectivo: string;
    transferencias: string;
    ventas: string;
    ofrendasAsignadas: string;
    ofrendasDisponibles: string;
    saldoCaja: string;
  } | null;
  distribucionPagos: Record<EstadoCuentaInscripcionDto["estadoPago"], number>;
  unpaidCount: number;
  cocina: KitchenAlertsVM;
  transporte: {
    totalCapacidad: number;
    viajaIda: number;
    viajaVuelta: number;
    checkInIda: number;
    checkInVuelta: number;
    ocupacionPct: number;
    vehiculosCount: number;
  };
  inscripcionesStats: {
    total: number;
    asisten: number;
    completas: number;
    pctCompletas: number;
  };
  gruposStats: {
    totalEquipos: number;
    asignadosEquipos: number;
    totalHabitaciones: number;
    camasOcupadas: number;
  };
}

export function toDashboardBentoVM(params: {
  inscripciones: InscripcionDetalle[];
  resumen?: ResumenFinancieroCampamentoDto;
  grupos?: GrupoConIntegrantes[];
  vehiculos?: VehiculoConPasajeros[];
}): DashboardBentoVM {
  const { inscripciones, resumen, grupos = [], vehiculos = [] } = params;
  const finanzas = resumen ? toFinanceSummaryVM(resumen) : null;
  const cocina = toKitchenAlertsVM(inscripciones);

  const asisten = inscripciones.filter((i) => i.asiste);
  const completas = inscripciones.filter(
    (i) =>
      i.estadoInscripcion === "COMPLETADA" ||
      (hasRealDni(i.dni) &&
        Boolean(i.obraSocial?.trim() || i.grupoSanguineo?.trim() || i.telefonoEmergencia?.trim()))
  ).length;
  const pctCompletas =
    inscripciones.length > 0
      ? Math.round((completas / inscripciones.length) * 100)
      : 0;

  let totalCapacidad = 0;
  let viajaIda = 0;
  let viajaVuelta = 0;
  let checkInIda = 0;
  let checkInVuelta = 0;
  for (const v of vehiculos) {
    totalCapacidad += v.capacidadAsientos;
    for (const p of v.pasajeros) {
      if (p.viajaIda) viajaIda += 1;
      if (p.viajaVuelta) viajaVuelta += 1;
      if (p.presenteIda) checkInIda += 1;
      if (p.presenteVuelta) checkInVuelta += 1;
    }
  }
  const effectiveCapacity = totalCapacidad > 0 ? totalCapacidad : 60;
  const ocupacionPct = Math.min(
    100,
    Math.round((viajaIda / effectiveCapacity) * 100)
  );

  const equipos = grupos.filter((g) => g.tipo !== "HABITACION");
  const habitacionesGrupos = grupos.filter((g) => g.tipo === "HABITACION");
  const assignedEquiposIds = new Set<string>();
  for (const eq of equipos) {
    eq.integrantesIds.forEach((id) => assignedEquiposIds.add(id));
  }
  const occupiedRoomMembers = new Set<string>();
  for (const room of habitacionesGrupos) {
    room.integrantesIds.forEach((id) => occupiedRoomMembers.add(id));
  }

  let totalHabitaciones = habitacionesGrupos.length;
  let camasOcupadas = occupiedRoomMembers.size;
  if (totalHabitaciones === 0) {
    const roomsFromText = new Set<string>();
    let countFromText = 0;
    for (const i of asisten) {
      const h = i.habitacion?.trim();
      if (h) {
        roomsFromText.add(normalizeSearchText(h));
        countFromText += 1;
      }
    }
    totalHabitaciones = roomsFromText.size;
    camasOcupadas = countFromText;
  }

  const distribucionPagos = finanzas?.distribucionPagos ?? {
    COMPLETAMENTE_PAGO: 0,
    PARCIALMENTE_PAGO: 0,
    SIN_SALDO_A_FAVOR: 0
  };

  return {
    balance: finanzas
      ? {
          presupuestoTotal: finanzas.totalPresupuesto,
          recaudadoImputado: finanzas.totalRecaudadoImputado,
          porcentajeEjecucion: finanzas.ejecucionGlobalPct,
          efectivo: finanzas.cobrosEfectivo,
          transferencias: finanzas.cobrosTransferencias,
          ventas: finanzas.creditoVentas,
          ofrendasAsignadas: finanzas.ofrendasAsignadas,
          ofrendasDisponibles: finanzas.ofrendasDisponibles,
          saldoCaja: finanzas.balanceNetoCaja
        }
      : null,
    distribucionPagos,
    unpaidCount:
      distribucionPagos.PARCIALMENTE_PAGO + distribucionPagos.SIN_SALDO_A_FAVOR,
    cocina,
    transporte: {
      totalCapacidad: effectiveCapacity,
      viajaIda,
      viajaVuelta,
      checkInIda,
      checkInVuelta,
      ocupacionPct,
      vehiculosCount: vehiculos.length
    },
    inscripcionesStats: {
      total: inscripciones.length,
      asisten: asisten.length,
      completas,
      pctCompletas
    },
    gruposStats: {
      totalEquipos: equipos.length,
      asignadosEquipos: assignedEquiposIds.size,
      totalHabitaciones,
      camasOcupadas
    }
  };
}

// --- Fase 4C-2: Reportes / Estadísticas, Cronograma y Duración ---

const EXPENSE_PALETTE = [
  "#B45309",
  "#9A3412",
  "#2D6A4F",
  "#3B82F6",
  "#7C3AED",
  "#64748B",
  "#D97706",
  "#0F766E"
];

export interface ReportsAnalyticsVM {
  totalAsistentes: number;
  promedioEdad: number | null;
  hombres: number;
  mujeres: number;
  sinSexo: number;
  ninos0a12: number;
  adolescentes13a17: number;
  jovenes18a29: number;
  adultos30mas: number;
  sinEdad: number;
  genderSegments: DonutSegment[];
  porRol: Array<{
    rol: RolParticipanteCampamentoDto;
    label: string;
    count: number;
    pct: number;
  }>;
  porFranjaEtaria: Array<{
    id: string;
    label: string;
    count: number;
    pct: number;
  }>;
  finanzas: FinanceSummaryVM | null;
  gastosPorCategoria: DonutSegment[];
  ingresosPorFuente: DonutSegment[];
  recaudacionSegments: DonutSegment[];
}

export function toReportsAnalyticsVM(params: {
  inscripciones: InscripcionDetalle[];
  resumen?: ResumenFinancieroCampamentoDto;
  pagos?: PagoCampamentoDto[];
  movimientos?: MovimientoCajaCampamentoDto[];
}): ReportsAnalyticsVM {
  const { inscripciones, resumen, pagos, movimientos = [] } = params;
  const asistenOnly = inscripciones.filter((i) => i.asiste);
  const base = asistenOnly.length > 0 ? asistenOnly : inscripciones;
  const totalAsistentes = base.length;

  let ageSum = 0;
  let ageCount = 0;
  let hombres = 0;
  let mujeres = 0;
  let sinSexo = 0;
  let ninos0a12 = 0;
  let adolescentes13a17 = 0;
  let jovenes18a29 = 0;
  let adultos30mas = 0;
  let sinEdad = 0;

  const roleCounts = new Map<RolParticipanteCampamentoDto, number>();

  for (const item of base) {
    roleCounts.set(item.rol, (roleCounts.get(item.rol) ?? 0) + 1);

    const sx = normalizeSexoShort(item.sexo);
    if (sx === "M") hombres += 1;
    else if (sx === "F") mujeres += 1;
    else sinSexo += 1;

    const age = calcAgeFromIso(item.fechaNacimiento);
    if (age === null) {
      sinEdad += 1;
    } else {
      ageSum += age;
      ageCount += 1;
      if (age <= 12) ninos0a12 += 1;
      else if (age <= 17) adolescentes13a17 += 1;
      else if (age <= 29) jovenes18a29 += 1;
      else adultos30mas += 1;
    }
  }

  const pctOf = (count: number) =>
    totalAsistentes > 0 ? Number(((count / totalAsistentes) * 100).toFixed(1)) : 0;

  const promedioEdad =
    ageCount > 0 ? Number((ageSum / ageCount).toFixed(1)) : null;

  const genderSegments: DonutSegment[] = [
    { id: "F", label: "Mujeres", value: mujeres, color: "#B45309" },
    { id: "M", label: "Hombres", value: hombres, color: "#2D6A4F" }
  ];
  if (sinSexo > 0) {
    genderSegments.push({
      id: "N",
      label: "Sin especificar",
      value: sinSexo,
      color: "#94A3B8"
    });
  }

  const porRol = Array.from(roleCounts.entries())
    .map(([rol, count]) => ({
      rol,
      label: ROL_PARTICIPANTE_LABELS[rol] ?? rol,
      count,
      pct: pctOf(count)
    }))
    .sort((a, b) => b.count - a.count);

  const porFranjaEtaria: ReportsAnalyticsVM["porFranjaEtaria"] = [
    { id: "0-12", label: "0–12 años", count: ninos0a12, pct: pctOf(ninos0a12) },
    {
      id: "13-17",
      label: "13–17 años",
      count: adolescentes13a17,
      pct: pctOf(adolescentes13a17)
    },
    {
      id: "18-29",
      label: "18–29 años",
      count: jovenes18a29,
      pct: pctOf(jovenes18a29)
    },
    { id: "30+", label: "30+ años", count: adultos30mas, pct: pctOf(adultos30mas) }
  ];
  if (sinEdad > 0) {
    porFranjaEtaria.push({
      id: "sin-edad",
      label: "Sin fecha",
      count: sinEdad,
      pct: pctOf(sinEdad)
    });
  }

  const finanzas = resumen
    ? toFinanceSummaryVM(resumen, pagos, movimientos)
    : null;

  const gastosMap = new Map<string, number>();
  for (const m of movimientos) {
    if (m.tipo !== "EGRESO") continue;
    const cat = m.categoria?.trim() || "General";
    gastosMap.set(cat, (gastosMap.get(cat) ?? 0) + parseToCents(m.monto));
  }

  const gastosPorCategoria: DonutSegment[] = Array.from(gastosMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, cents], idx) => ({
      id: `gasto-${idx}-${label}`,
      label,
      value: Number(centsToDecimal(cents)),
      color: EXPENSE_PALETTE[idx % EXPENSE_PALETTE.length]!
    }));

  const ingresosPorFuente: DonutSegment[] = finanzas
    ? [
        {
          id: "efectivo",
          label: "Efectivo",
          value: Number(centsToDecimal(parseToCents(finanzas.cobrosEfectivo))),
          color: "#2D6A4F"
        },
        {
          id: "transferencias",
          label: "Transferencias",
          value: Number(centsToDecimal(parseToCents(finanzas.cobrosTransferencias))),
          color: "#0F766E"
        },
        {
          id: "ventas",
          label: "Crédito Ventas",
          value: Number(centsToDecimal(parseToCents(finanzas.creditoVentas))),
          color: "#D97706"
        },
        {
          id: "ofrendas",
          label: "Ofrendas (Pozo)",
          value: Number(centsToDecimal(parseToCents(finanzas.ofrendasPozoTotal))),
          color: "#7C3AED"
        }
      ]
    : [];

  const recaudacionSegments: DonutSegment[] = finanzas
    ? [
        {
          id: "recaudado",
          label: "Recaudado imputado",
          value: Number(
            centsToDecimal(parseToCents(finanzas.totalRecaudadoImputado))
          ),
          color: "#2D6A4F"
        },
        {
          id: "pendiente",
          label: "Saldo pendiente",
          value: Number(centsToDecimal(Math.max(0, parseToCents(finanzas.saldoPendienteGlobal)))),
          color: "#D97706"
        }
      ]
    : [];

  return {
    totalAsistentes,
    promedioEdad,
    hombres,
    mujeres,
    sinSexo,
    ninos0a12,
    adolescentes13a17,
    jovenes18a29,
    adultos30mas,
    sinEdad,
    genderSegments,
    porRol,
    porFranjaEtaria,
    finanzas,
    gastosPorCategoria,
    ingresosPorFuente,
    recaudacionSegments
  };
}

export function buildAnalyticsSummaryCsvRows(
  vm: ReportsAnalyticsVM,
  campName: string,
  includeFinance: boolean
): Array<{ Seccion: string; Metrica: string; Valor: string }> {
  const rows: Array<{ Seccion: string; Metrica: string; Valor: string }> = [
    { Seccion: "General", Metrica: "Campamento", Valor: campName },
    {
      Seccion: "Demografía",
      Metrica: "Total asistentes",
      Valor: String(vm.totalAsistentes)
    },
    {
      Seccion: "Demografía",
      Metrica: "Promedio de edad",
      Valor: vm.promedioEdad !== null ? `${vm.promedioEdad} años` : "Sin datos"
    },
    { Seccion: "Demografía", Metrica: "Mujeres", Valor: String(vm.mujeres) },
    { Seccion: "Demografía", Metrica: "Hombres", Valor: String(vm.hombres) },
    {
      Seccion: "Demografía",
      Metrica: "Niños (0-12)",
      Valor: String(vm.ninos0a12)
    },
    {
      Seccion: "Demografía",
      Metrica: "Adolescentes (13-17)",
      Valor: String(vm.adolescentes13a17)
    },
    {
      Seccion: "Demografía",
      Metrica: "Jóvenes (18-29)",
      Valor: String(vm.jovenes18a29)
    },
    {
      Seccion: "Demografía",
      Metrica: "Adultos (30+)",
      Valor: String(vm.adultos30mas)
    }
  ];

  for (const r of vm.porRol) {
    rows.push({
      Seccion: "Roles",
      Metrica: r.label,
      Valor: `${r.count} (${r.pct}%)`
    });
  }

  if (includeFinance && vm.finanzas) {
    rows.push(
      {
        Seccion: "Finanzas",
        Metrica: "Presupuesto Total",
        Valor: vm.finanzas.totalPresupuesto
      },
      {
        Seccion: "Finanzas",
        Metrica: "Recaudado Imputado",
        Valor: vm.finanzas.totalRecaudadoImputado
      },
      {
        Seccion: "Finanzas",
        Metrica: "Saldo Pendiente",
        Valor: vm.finanzas.saldoPendienteGlobal
      },
      {
        Seccion: "Finanzas",
        Metrica: "Total Ingresos",
        Valor: vm.finanzas.totalIngresos
      },
      {
        Seccion: "Finanzas",
        Metrica: "Total Egresos",
        Valor: vm.finanzas.totalEgresos
      },
      {
        Seccion: "Finanzas",
        Metrica: "Balance Neto en Caja",
        Valor: vm.finanzas.balanceNetoCaja
      }
    );
    for (const g of vm.gastosPorCategoria) {
      rows.push({
        Seccion: "Gastos por Categoría",
        Metrica: g.label,
        Valor: g.value.toFixed(2)
      });
    }
    for (const ing of vm.ingresosPorFuente) {
      rows.push({
        Seccion: "Ingresos por Fuente",
        Metrica: ing.label,
        Valor: ing.value.toFixed(2)
      });
    }
  }

  return rows;
}

const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS_SHORT = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic"
];

export function buildCampDayRange(startIso: string, endIso: string): string[] {
  const days: string[] = [];
  const startPart = (startIso || "").split("T")[0] ?? "";
  const endPart = (endIso || startPart).split("T")[0] ?? startPart;
  const [sy, sm, sd] = startPart.split("-").map(Number);
  const [ey, em, ed] = endPart.split("-").map(Number);
  const cur = new Date(Date.UTC(sy ?? 2026, (sm ?? 1) - 1, sd ?? 1));
  const end = new Date(Date.UTC(ey ?? 2026, (em ?? 1) - 1, ed ?? 1));
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) {
    return startPart ? [startPart] : [];
  }
  while (cur <= end && days.length < 31) {
    days.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return days.length > 0 ? days : [startPart];
}

export function formatScheduleTime(
  hhmm: string,
  format: "24h" | "12h" = "24h"
): string {
  const match = /^(\d{1,2}):(\d{2})/.exec((hhmm ?? "").trim());
  if (!match) return hhmm;
  const h = Number(match[1]);
  const m = match[2] ?? "00";
  if (!Number.isFinite(h) || h < 0 || h > 23) return hhmm;
  if (format === "24h") {
    return `${String(h).padStart(2, "0")}:${m}`;
  }
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatDayTabLabel(
  iso: string,
  index: number
): { short: string; dateLabel: string; full: string } {
  const clean = (iso || "").split("T")[0] ?? "";
  const [y, m, d] = clean.split("-").map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  if (Number.isNaN(dt.getTime())) {
    const label = `Día ${index + 1}`;
    return { short: label, dateLabel: clean, full: label };
  }
  const w = WEEKDAYS_SHORT[dt.getUTCDay()] ?? "";
  const dayNum = dt.getUTCDate();
  const mon = MONTHS_SHORT[dt.getUTCMonth()] ?? "";
  const short = `Día ${index + 1}`;
  const dateLabel = `${w} ${dayNum}`;
  return { short, dateLabel, full: `${short} · ${dateLabel} ${mon}` };
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || "00:00").split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export interface ActivityCluster {
  id: string;
  horaInicio: string;
  horaFin: string;
  items: ActividadCronogramaCampamentoDto[];
}

export function groupActivitiesIntoClusters(
  activities: ActividadCronogramaCampamentoDto[]
): ActivityCluster[] {
  const sorted = [...activities].sort((a, b) => {
    const s = a.horaInicio.localeCompare(b.horaInicio);
    if (s !== 0) return s;
    return a.horaFin.localeCompare(b.horaFin);
  });

  const clusters: ActivityCluster[] = [];
  let current: ActivityCluster | null = null;
  let currentMaxEndMin = -1;

  for (const act of sorted) {
    const startMin = hhmmToMinutes(act.horaInicio);
    const endMin = hhmmToMinutes(act.horaFin);
    if (!current || startMin >= currentMaxEndMin) {
      current = {
        id: act.id,
        horaInicio: act.horaInicio,
        horaFin: act.horaFin,
        items: [act]
      };
      clusters.push(current);
      currentMaxEndMin = endMin;
    } else {
      current.items.push(act);
      if (endMin > currentMaxEndMin) {
        currentMaxEndMin = endMin;
        current.horaFin = act.horaFin;
      }
    }
  }

  return clusters;
}

export function calcCampDurationDaysNights(
  startIso: string,
  endIso: string
): { days: number; nights: number } {
  const startPart = (startIso || "").split("T")[0] ?? "";
  const endPart = (endIso || startPart).split("T")[0] ?? startPart;
  const [sy, sm, sd] = startPart.split("-").map(Number);
  const [ey, em, ed] = endPart.split("-").map(Number);
  const s = Date.UTC(sy ?? 2026, (sm ?? 1) - 1, sd ?? 1);
  const e = Date.UTC(ey ?? 2026, (em ?? 1) - 1, ed ?? 1);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) {
    return { days: 1, nights: 0 };
  }
  const diffDays = Math.round((e - s) / 86_400_000);
  return { days: diffDays + 1, nights: diffDays };
}

// --- Fase 4D-1: Asignación masiva de planes, cuotas y permisos de cobro ---

export interface BulkPlanFiltersInput {
  search: string;
  onlyWithoutPlan: boolean;
  rol: string;
  estadoPago: "ALL" | "CON_DEUDA" | "PARCIALMENTE_PAGO" | "SIN_SALDO_A_FAVOR";
}

export function filterBulkPlanAccounts(
  accounts: EstadoCuentaInscripcionDto[],
  filters: BulkPlanFiltersInput
): EstadoCuentaInscripcionDto[] {
  const q = normalizeSearchText(filters.search);
  return accounts.filter((c) => {
    if (filters.onlyWithoutPlan && c.planCuotasId) return false;
    if (filters.rol !== "ALL" && c.rol !== filters.rol) return false;
    if (filters.estadoPago === "CON_DEUDA") {
      if (parseToCents(c.saldoPendiente) <= 0) return false;
    } else if (filters.estadoPago !== "ALL") {
      if (c.estadoPago !== filters.estadoPago) return false;
    }
    if (!q) return true;
    const haystack = normalizeSearchText(`${c.nombreCompleto} ${c.dni ?? ""}`);
    return q.split(/\s+/).every((token) => haystack.includes(token));
  });
}

export type InstallmentComputedStatus =
  | "PAGADA"
  | "PARCIAL"
  | "VENCIDA"
  | "PENDIENTE";

export interface InstallmentBreakdownItem {
  numero: number;
  descripcion: string;
  vencimiento: string;
  monto: string;
  cubierto: string;
  pendiente: string;
  estado: InstallmentComputedStatus;
}

export function computeInstallmentBreakdown(
  plan: PlanCuotasCampamentoDto,
  totalCreditos: string | number,
  todayIso?: string
): InstallmentBreakdownItem[] {
  const today = (todayIso || new Date().toISOString()).slice(0, 10);
  const detalle = Array.isArray(plan.detalleCuotas)
    ? [...plan.detalleCuotas].sort((a, b) => a.numero - b.numero)
    : [];

  let remainingCreditsCents = Math.max(0, parseToCents(totalCreditos));

  return detalle.map((cuota) => {
    const montoCents = Math.max(0, parseToCents(cuota.monto));
    const cubiertoCents = Math.min(montoCents, remainingCreditsCents);
    remainingCreditsCents -= cubiertoCents;
    const pendienteCents = Math.max(0, montoCents - cubiertoCents);

    let estado: InstallmentComputedStatus;
    if (pendienteCents === 0) {
      estado = "PAGADA";
    } else if (cuota.vencimiento < today) {
      estado = "VENCIDA";
    } else if (cubiertoCents > 0) {
      estado = "PARCIAL";
    } else {
      estado = "PENDIENTE";
    }

    return {
      numero: cuota.numero,
      descripcion: cuota.descripcion,
      vencimiento: cuota.vencimiento,
      monto: centsToDecimal(montoCents),
      cubierto: centsToDecimal(cubiertoCents),
      pendiente: centsToDecimal(pendienteCents),
      estado
    };
  });
}

export function canCollectFromFinancialReport(params: {
  rol?: RolEquipoCampamentoDto | null;
  accesoTotal?: boolean;
  estadoCampamento?: EstadoCampamentoDto | null;
}): boolean {
  if (!params.estadoCampamento || params.estadoCampamento === "ARCHIVADO") {
    return false;
  }
  return campPermisos.operarFinanzas(params.rol, Boolean(params.accesoTotal));
}

export interface GroupLeaderLabels {
  singular: string;
  plural: string;
  shortPrefix: string;
  actionAdd: string;
  actionRemove: string;
}

export function getGroupLeaderLabel(tipo?: string | null): GroupLeaderLabels {
  const norm = (tipo ?? "EQUIPO").toUpperCase();
  if (norm === "HABITACION") {
    return {
      singular: "Encargado de pieza",
      plural: "Encargados",
      shortPrefix: "Enc.",
      actionAdd: "Marcar como encargado de pieza",
      actionRemove: "Quitar encargado de pieza"
    };
  }
  if (norm === "DEVOCIONAL") {
    return {
      singular: "Encargado de devocional",
      plural: "Encargados",
      shortPrefix: "Enc.",
      actionAdd: "Marcar como encargado de devocional",
      actionRemove: "Quitar encargado de devocional"
    };
  }
  if (norm === "SERVICIO") {
    return {
      singular: "Responsable de turno",
      plural: "Responsables",
      shortPrefix: "Resp.",
      actionAdd: "Marcar como responsable de turno",
      actionRemove: "Quitar responsable de turno"
    };
  }
  return {
    singular: "Capitán",
    plural: "Capitanes",
    shortPrefix: "Cap.",
    actionAdd: "Marcar como capitán",
    actionRemove: "Quitar capitán"
  };
}

export type GroupUnassignedSort = "az" | "age_asc" | "age_desc";

export interface GroupUnassignedFilters {
  query?: string;
  sexo?: "ALL" | "F" | "M";
  rol?: "ALL" | RolParticipanteCampamentoDto;
  edadMin?: string | number | null;
  edadMax?: string | number | null;
  soloAsisten?: boolean;
  sortBy?: GroupUnassignedSort;
}

function normGroupSexoShort(sexo: string | null | undefined): "M" | "F" | null {
  const s = (sexo ?? "").trim().toUpperCase();
  if (s === "M" || s === "MASCULINO") return "M";
  if (s === "F" || s === "FEMENINO") return "F";
  return null;
}

export function filterUnassignedForGroups(
  inscripciones: InscripcionDetalle[],
  assignedIds: Set<string>,
  filters: GroupUnassignedFilters
): InscripcionDetalle[] {
  const q = normalizeSearchText(filters.query ?? "");
  const sexo = filters.sexo ?? "ALL";
  const rol = filters.rol ?? "ALL";
  const soloAsisten = filters.soloAsisten ?? true;
  const sortBy = filters.sortBy ?? "az";

  const minRaw =
    filters.edadMin !== null && filters.edadMin !== undefined && String(filters.edadMin).trim() !== ""
      ? Number(filters.edadMin)
      : null;
  const maxRaw =
    filters.edadMax !== null && filters.edadMax !== undefined && String(filters.edadMax).trim() !== ""
      ? Number(filters.edadMax)
      : null;
  const edadMin = minRaw !== null && Number.isFinite(minRaw) ? minRaw : null;
  const edadMax = maxRaw !== null && Number.isFinite(maxRaw) ? maxRaw : null;

  const filtered = inscripciones.filter((i) => {
    if (soloAsisten && !i.asiste) return false;
    if (assignedIds.has(i.id)) return false;
    if (sexo !== "ALL" && normGroupSexoShort(i.sexo) !== sexo) return false;
    if (rol !== "ALL" && i.rol !== rol) return false;
    if (edadMin !== null || edadMax !== null) {
      const age = calcAgeFromIso(i.fechaNacimiento);
      if (age === null) return false;
      if (edadMin !== null && age < edadMin) return false;
      if (edadMax !== null && age > edadMax) return false;
    }
    if (!q) return true;
    return normalizeSearchText(
      `${i.apellido} ${i.nombre} ${i.dni ?? ""} ${i.habitacion ?? ""}`
    ).includes(q);
  });

  return filtered.sort((a, b) => {
    if (sortBy === "age_asc" || sortBy === "age_desc") {
      const ageA = calcAgeFromIso(a.fechaNacimiento);
      const ageB = calcAgeFromIso(b.fechaNacimiento);
      if (ageA === null && ageB !== null) return 1;
      if (ageA !== null && ageB === null) return -1;
      if (ageA !== null && ageB !== null && ageA !== ageB) {
        return sortBy === "age_asc" ? ageA - ageB : ageB - ageA;
      }
    }
    return `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`);
  });
}
