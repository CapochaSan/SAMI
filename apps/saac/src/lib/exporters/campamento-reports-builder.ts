import { formatARS, formatDateAR, formatDNI } from "@/lib/format";
import {
  ROL_PARTICIPANTE_LABELS,
  type InscripcionDetalle,
  type ReporteCocinaDto,
  type ReporteFinancieroDto,
  type ReporteHabitacionesDto,
  type ReporteMedicoDto,
  type ReporteSeguroDto,
  type VehiculoConPasajeros
} from "@/types/campamentos";
import type {
  ReportChartImage,
  StructuredReportDocument
} from "./report-types";

function parseNum(v: string | number | null | undefined): number {
  if (typeof v === "number") return v;
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function buildSeguroReport(
  campamentoNombre: string,
  data: ReporteSeguroDto
): StructuredReportDocument {
  return {
    fileNameBase: "nomina-seguro",
    title: "Nómina para Seguro",
    subtitle: `${data.totalAsistentes} asistentes confirmados`,
    campamentoNombre,
    sheets: [
      {
        name: "Seguro",
        columns: [
          { key: "apellido", header: "Apellido" },
          { key: "nombre", header: "Nombre" },
          { key: "dni", header: "DNI", align: "right" },
          { key: "fechaNacimiento", header: "Nacimiento", align: "center" },
          { key: "edad", header: "Edad", format: "number" },
          { key: "sexo", header: "Sexo", align: "center" },
          { key: "rol", header: "Rol" }
        ],
        rows: data.items.map((i) => ({
          apellido: i.apellido,
          nombre: i.nombre,
          dni: formatDNI(i.dni),
          fechaNacimiento: i.fechaNacimiento ? formatDateAR(i.fechaNacimiento) : "—",
          edad: i.edad ?? "",
          sexo: i.sexo ?? "—",
          rol: ROL_PARTICIPANTE_LABELS[i.rol]
        })),
        totalsRow: {
          apellido: "TOTAL ASISTENTES",
          nombre: `${data.items.length}`
        }
      }
    ]
  };
}

export function buildMedicoReport(
  campamentoNombre: string,
  data: ReporteMedicoDto
): StructuredReportDocument {
  return {
    fileNameBase: "reporte-medico",
    title: "Reporte Médico",
    subtitle: `${data.total} participantes con ficha`,
    campamentoNombre,
    orientation: "landscape",
    sheets: [
      {
        name: "Médico",
        columns: [
          { key: "participante", header: "Participante" },
          { key: "rol", header: "Rol" },
          { key: "obraSocial", header: "Obra Social" },
          { key: "grupoSanguineo", header: "Sangre", align: "center" },
          { key: "alergias", header: "Alergias" },
          { key: "medicacion", header: "Medicación" },
          { key: "observaciones", header: "Observaciones" },
          { key: "contacto", header: "Contacto Emergencia" }
        ],
        rows: data.items.map((i) => ({
          participante: `${i.apellido} ${i.nombre}`,
          rol: ROL_PARTICIPANTE_LABELS[i.rol],
          obraSocial: i.obraSocial ?? "—",
          grupoSanguineo: i.grupoSanguineo ?? "—",
          alergias: i.alergias ?? "—",
          medicacion: i.medicacion ?? "—",
          observaciones: i.observacionesMedicas ?? "—",
          contacto: [i.contactoEmergenciaNombre, i.contactoEmergenciaTelefono]
            .filter(Boolean)
            .join(" · ") || "—"
        }))
      }
    ]
  };
}

export function buildCocinaReport(
  campamentoNombre: string,
  data: ReporteCocinaDto
): StructuredReportDocument {
  const summaryRows = Object.entries(data.conteoPorMenuEspecial).map(
    ([menu, cantidad]) => ({ menu, cantidad })
  );
  return {
    fileNameBase: "reporte-cocina",
    title: "Reporte de Cocina y Dietas",
    subtitle: `${data.totalComensales} comensales · ${data.totalConRestriccion} con dieta especial`,
    campamentoNombre,
    sheets: [
      {
        name: "Comensales",
        kpis: [
          { label: "Total Comensales", value: String(data.totalComensales) },
          { label: "Dietas Especiales", value: String(data.totalConRestriccion) }
        ],
        columns: [
          { key: "participante", header: "Participante" },
          { key: "rol", header: "Rol" },
          { key: "menuEspecial", header: "Menú Especial" },
          { key: "restricciones", header: "Restricciones" },
          { key: "alergias", header: "Alergias" }
        ],
        rows: data.items.map((i) => ({
          participante: `${i.apellido} ${i.nombre}`,
          rol: ROL_PARTICIPANTE_LABELS[i.rol],
          menuEspecial: i.menuEspecial ?? "Estándar",
          restricciones: i.restriccionesAlimentarias ?? "—",
          alergias: i.alergias ?? "—"
        }))
      },
      {
        name: "Resumen Menús",
        columns: [
          { key: "menu", header: "Menú / Restricción" },
          { key: "cantidad", header: "Cantidad", format: "number" }
        ],
        rows: summaryRows
      }
    ]
  };
}

export function buildFinancieroReport(
  campamentoNombre: string,
  data: ReporteFinancieroDto,
  charts: ReportChartImage[] = []
): StructuredReportDocument {
  const { resumen } = data;
  const totalTarifa = resumen.estadosCuenta.reduce(
    (acc, ec) => acc + parseNum(ec.tarifaAplicable),
    0
  );
  const totalCreditos = resumen.estadosCuenta.reduce(
    (acc, ec) => acc + parseNum(ec.totalCreditos),
    0
  );
  const totalSaldo = resumen.estadosCuenta.reduce(
    (acc, ec) => acc + parseNum(ec.saldoPendiente),
    0
  );

  return {
    fileNameBase: "reporte-financiero",
    title: "Reporte Financiero y Saldos",
    subtitle: `${resumen.totalInscriptos} inscriptos · Saldo caja ${formatARS(resumen.saldoCaja)}`,
    campamentoNombre,
    orientation: "landscape",
    sheets: [
      {
        name: "Saldos",
        kpis: [
          { label: "Total Pagos", value: formatARS(resumen.totalPagos) },
          { label: "Total Egresos", value: formatARS(resumen.totalEgresos) },
          { label: "Saldo Caja", value: formatARS(resumen.saldoCaja) },
          { label: "Pendiente Global", value: formatARS(resumen.saldoPendienteGlobal) }
        ],
        charts,
        columns: [
          { key: "nombre", header: "Participante" },
          { key: "dni", header: "DNI", align: "right" },
          { key: "rol", header: "Rol" },
          { key: "tarifa", header: "Tarifa", format: "currency" },
          { key: "pagos", header: "Pagos", format: "currency" },
          { key: "ventas", header: "Ventas", format: "currency" },
          { key: "subsidios", header: "Subsidio", format: "currency" },
          { key: "saldo", header: "Saldo", format: "currency" },
          { key: "estado", header: "Estado" }
        ],
        rows: resumen.estadosCuenta.map((ec) => ({
          nombre: ec.nombreCompleto,
          dni: formatDNI(ec.dni),
          rol: ROL_PARTICIPANTE_LABELS[ec.rol],
          tarifa: parseNum(ec.tarifaAplicable),
          pagos: parseNum(ec.pagosDirectos),
          ventas: parseNum(ec.ventasAsignadas),
          subsidios: parseNum(ec.subsidiosOfrendaAsignados),
          saldo: parseNum(ec.saldoPendiente),
          estado:
            ec.estadoPago === "COMPLETAMENTE_PAGO"
              ? "Pago total"
              : ec.estadoPago === "PARCIALMENTE_PAGO"
                ? "Parcial"
                : "Sin pagos"
        })),
        totalsRow: {
          nombre: "TOTALES",
          tarifa: totalTarifa,
          pagos: totalCreditos,
          saldo: totalSaldo
        }
      },
      {
        name: "Pagos",
        columns: [
          { key: "fecha", header: "Fecha", align: "center" },
          { key: "concepto", header: "Concepto" },
          { key: "medio", header: "Medio" },
          { key: "monto", header: "Monto", format: "currency" }
        ],
        rows: data.pagos.map((p) => ({
          fecha: formatDateAR(p.fecha),
          concepto: p.concepto ?? "Pago inscripción",
          medio: p.medioPago ?? "—",
          monto: p.monto
        }))
      },
      {
        name: "Movimientos",
        columns: [
          { key: "fecha", header: "Fecha", align: "center" },
          { key: "tipo", header: "Tipo" },
          { key: "descripcion", header: "Descripción" },
          { key: "medio", header: "Medio" },
          { key: "monto", header: "Monto", format: "currency" }
        ],
        rows: data.movimientos.map((m) => ({
          fecha: formatDateAR(m.fecha),
          tipo: m.tipo,
          descripcion: m.descripcion,
          medio: m.medioPago ?? "—",
          monto: m.monto
        }))
      }
    ]
  };
}

export function buildHabitacionesReport(
  campamentoNombre: string,
  data: ReporteHabitacionesDto
): StructuredReportDocument {
  const rows: Array<Record<string, string | number>> = [];
  for (const h of data.habitaciones) {
    for (const i of h.integrantes) {
      rows.push({
        habitacion: h.habitacion,
        capacidad: h.cantidad,
        participante: `${i.apellido} ${i.nombre}`,
        sexo: i.sexo ?? "—",
        rol: ROL_PARTICIPANTE_LABELS[i.rol]
      });
    }
  }
  for (const i of data.sinAsignar) {
    rows.push({
      habitacion: "SIN ASIGNAR",
      capacidad: data.sinAsignar.length,
      participante: `${i.apellido} ${i.nombre}`,
      sexo: i.sexo ?? "—",
      rol: ROL_PARTICIPANTE_LABELS[i.rol]
    });
  }
  return {
    fileNameBase: "reporte-habitaciones",
    title: "Distribución de Habitaciones",
    subtitle: `${data.habitaciones.length} habitaciones · ${data.sinAsignar.length} sin asignar`,
    campamentoNombre,
    sheets: [
      {
        name: "Habitaciones",
        columns: [
          { key: "habitacion", header: "Habitación" },
          { key: "capacidad", header: "Ocupantes", format: "number" },
          { key: "participante", header: "Participante" },
          { key: "sexo", header: "Sexo", align: "center" },
          { key: "rol", header: "Rol" }
        ],
        rows
      }
    ]
  };
}

export function buildTransporteVehicleReport(
  campamentoNombre: string,
  vehiculo: VehiculoConPasajeros,
  inscripciones: InscripcionDetalle[]
): StructuredReportDocument {
  const inscById = new Map(inscripciones.map((i) => [i.id, i]));
  const slug = vehiculo.nombre.toLowerCase().replace(/\s+/g, "-");
  const rows = vehiculo.pasajeros
    .map((p) => {
      const insc = inscById.get(p.inscripcionId);
      if (!insc) return null;
      return {
        participante: `${insc.apellido} ${insc.nombre}`,
        dni: formatDNI(insc.dni),
        rol: ROL_PARTICIPANTE_LABELS[insc.rol],
        viajaIda: p.viajaIda ? "Sí" : "No",
        subioIda: p.presenteIda ? "Sí" : "No",
        viajaVuelta: p.viajaVuelta ? "Sí" : "No",
        subioVuelta: p.presenteVuelta ? "Sí" : "No",
        emergencia:
          insc.telefonoEmergencia ?? insc.contactoEmergenciaTelefono ?? "—"
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.participante.localeCompare(b.participante));

  return {
    fileNameBase: `transporte-${slug}`,
    title: `Transporte — ${vehiculo.nombre}`,
    subtitle: `${vehiculo.tipo} · Cap. ${vehiculo.capacidadAsientos}${
      vehiculo.responsableNombre ? ` · Resp.: ${vehiculo.responsableNombre}` : ""
    }`,
    campamentoNombre,
    orientation: "landscape",
    sheets: [
      {
        name: vehiculo.nombre,
        kpis: [
          { label: "Capacidad", value: String(vehiculo.capacidadAsientos) },
          { label: "Pasajeros", value: String(rows.length) }
        ],
        columns: [
          { key: "participante", header: "Participante" },
          { key: "dni", header: "DNI", align: "right" },
          { key: "rol", header: "Rol" },
          { key: "viajaIda", header: "IDA", align: "center" },
          { key: "subioIda", header: "Subió IDA", align: "center" },
          { key: "viajaVuelta", header: "VTA", align: "center" },
          { key: "subioVuelta", header: "Subió VTA", align: "center" },
          { key: "emergencia", header: "Tel. Emergencia" }
        ],
        rows
      }
    ]
  };
}

export function buildEstadisticasReport(
  campamentoNombre: string,
  kpis: Array<{ label: string; value: string }>,
  breakdownRows: Array<{ grupo: string; cantidad: number; detalle: string }>,
  charts: ReportChartImage[] = []
): StructuredReportDocument {
  return {
    fileNameBase: "estadisticas-campamento",
    title: "Estadísticas del Campamento",
    subtitle: "Resumen ejecutivo de asistencia, edades, roles y finanzas",
    campamentoNombre,
    sheets: [
      {
        name: "Estadísticas",
        kpis,
        charts,
        columns: [
          { key: "grupo", header: "Indicador / Grupo" },
          { key: "cantidad", header: "Cantidad", format: "number" },
          { key: "detalle", header: "Detalle" }
        ],
        rows: breakdownRows
      }
    ]
  };
}

export function buildGruposExcelReport(opts: {
  fileNameBase: string;
  title: string;
  campamentoNombre: string;
  grupos: Array<{
    nombre: string;
    reglaSexo: string;
    capacidad?: number | null;
    integrantes: Array<{
      apellido: string;
      nombre: string;
      dni: string | null;
      rol: string;
      esReferente: boolean;
    }>;
  }>;
}): StructuredReportDocument {
  const rows: Array<Record<string, string | number>> = [];
  for (const g of opts.grupos) {
    if (g.integrantes.length === 0) {
      rows.push({
        grupo: g.nombre,
        regla: g.reglaSexo,
        capacidad: g.capacidad ?? "Sin límite",
        apellido: "—",
        nombre: "Sin integrantes",
        dni: "—",
        rol: "—",
        referente: "No"
      });
      continue;
    }
    for (const m of g.integrantes) {
      rows.push({
        grupo: g.nombre,
        regla: g.reglaSexo,
        capacidad: g.capacidad ?? "Sin límite",
        apellido: m.apellido,
        nombre: m.nombre,
        dni: formatDNI(m.dni) || "—",
        rol: m.rol,
        referente: m.esReferente ? "Sí" : "No"
      });
    }
  }
  return {
    fileNameBase: opts.fileNameBase,
    title: opts.title,
    subtitle: `${opts.grupos.length} grupos · ${rows.length} filas`,
    campamentoNombre: opts.campamentoNombre,
    sheets: [
      {
        name: "Grupos",
        columns: [
          { key: "grupo", header: "Grupo" },
          { key: "regla", header: "Regla", align: "center" },
          { key: "capacidad", header: "Capacidad", align: "center" },
          { key: "apellido", header: "Apellido" },
          { key: "nombre", header: "Nombre" },
          { key: "dni", header: "DNI", align: "right" },
          { key: "rol", header: "Rol" },
          { key: "referente", header: "Referente", align: "center" }
        ],
        rows
      }
    ]
  };
}
