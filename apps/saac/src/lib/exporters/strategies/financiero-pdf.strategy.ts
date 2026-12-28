import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatARS, formatDateAR, formatDNI } from "@/lib/format";
import {
  ROL_PARTICIPANTE_LABELS,
  type ReporteFinancieroDto
} from "@/types/campamentos";
import {
  renderDonutChartPng,
  renderHorizontalBarChartPng,
  type ChartSliceInput
} from "../pdf-chart-renderer";
import {
  applyEditorialFooters,
  drawEditorialHeader,
  drawKpiStrip,
  formatGeneratedNow,
  PDF_PALETTES
} from "./pdf-shared";

function parseNum(v: string | number | null | undefined): number {
  if (typeof v === "number") return v;
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function exportFinancieroEditorialPdf(
  campamentoNombre: string,
  data: ReporteFinancieroDto,
  ingresosSlices: ChartSliceInput[] = [],
  gastosBars: ChartSliceInput[] = []
): void {
  const palette = PDF_PALETTES.financiero;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const fechaTexto = formatGeneratedNow();
  const { resumen } = data;

  drawEditorialHeader(doc, {
    title: "Reporte Financiero y Saldos",
    subtitle: `${resumen.totalInscriptos} inscriptos · Saldo en caja ${formatARS(resumen.saldoCaja)}`,
    campamentoNombre,
    palette,
    badge: "EJECUTIVO",
    fechaTexto
  });

  let cursorY = drawKpiStrip(
    doc,
    [
      { label: "Total Pagos", value: formatARS(resumen.totalPagos) },
      { label: "Total Egresos", value: formatARS(resumen.totalEgresos) },
      { label: "Saldo en Caja", value: formatARS(resumen.saldoCaja) },
      { label: "Pendiente Global", value: formatARS(resumen.saldoPendienteGlobal) }
    ],
    23,
    palette,
    marginX
  );

  // Gráficos lado a lado (dona ingresos 1:1 + barras egresos)
  const hasIng = ingresosSlices.some((s) => s.value > 0);
  const hasGas = gastosBars.some((b) => b.value > 0);
  if (hasIng || hasGas) {
    const halfW = (pageWidth - marginX * 2 - 4) / 2;
    let maxH = 0;

    if (hasIng) {
      const d = renderDonutChartPng({
        title: "Ingresos por Fuente",
        slices: ingresosSlices,
        centerValue: formatARS(resumen.totalPagos).replace(/\s/g, ""),
        centerLabel: "Total",
        widthMm: hasGas ? halfW : pageWidth - marginX * 2,
        accentColor: "#1E3A34"
      });
      if (d) {
        doc.setDrawColor(...palette.border);
        doc.roundedRect(marginX, cursorY, d.widthMm, d.heightMm, 1.5, 1.5, "S");
        doc.addImage(d.dataUrl, "PNG", marginX, cursorY, d.widthMm, d.heightMm);
        maxH = Math.max(maxH, d.heightMm);
      }
    }

    if (hasGas) {
      const b = renderHorizontalBarChartPng({
        title: "Egresos por Categoría",
        items: gastosBars,
        widthMm: hasIng ? halfW : pageWidth - marginX * 2,
        accentColor: "#8C5A2B"
      });
      if (b) {
        const bx = hasIng ? marginX + halfW + 4 : marginX;
        doc.setDrawColor(...palette.border);
        doc.roundedRect(bx, cursorY, b.widthMm, b.heightMm, 1.5, 1.5, "S");
        doc.addImage(b.dataUrl, "PNG", bx, cursorY, b.widthMm, b.heightMm);
        maxH = Math.max(maxH, b.heightMm);
      }
    }
    if (maxH > 0) cursorY += maxH + 5;
  }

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

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, top: 24, bottom: 16 },
    showFoot: "lastPage",
    head: [
      [
        "Participante",
        "DNI",
        "Rol",
        "Tarifa",
        "Pagos",
        "Ventas",
        "Subsidio",
        "Saldo",
        "Estado"
      ]
    ],
    body: resumen.estadosCuenta.map((ec) => [
      ec.nombreCompleto,
      formatDNI(ec.dni) || "—",
      ROL_PARTICIPANTE_LABELS[ec.rol],
      formatARS(ec.tarifaAplicable),
      formatARS(ec.pagosDirectos),
      formatARS(ec.ventasAsignadas),
      formatARS(ec.subsidiosOfrendaAsignados),
      formatARS(ec.saldoPendiente),
      ec.estadoPago === "COMPLETAMENTE_PAGO"
        ? "Pago total"
        : ec.estadoPago === "PARCIALMENTE_PAGO"
          ? "Parcial"
          : "Sin pagos"
    ]),
    foot: [
      [
        "TOTALES",
        "",
        "",
        formatARS(totalTarifa),
        formatARS(totalCreditos),
        "",
        "",
        formatARS(totalSaldo),
        ""
      ]
    ],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 1.9,
      textColor: palette.text,
      lineColor: palette.border,
      lineWidth: 0.15
    },
    headStyles: {
      fillColor: palette.primary,
      textColor: [255, 255, 255],
      fontStyle: "bold"
    },
    alternateRowStyles: { fillColor: palette.primarySoft },
    footStyles: {
      fillColor: [228, 236, 232],
      textColor: palette.text,
      fontStyle: "bold"
    },
    columnStyles: {
      1: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right" },
      5: { halign: "right" },
      6: { halign: "right" },
      7: { halign: "right" }
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) {
        drawEditorialHeader(doc, {
          title: "Reporte Financiero y Saldos",
          subtitle: "Cuentas corrientes",
          campamentoNombre,
          palette,
          badge: "EJECUTIVO",
          fechaTexto
        });
      }
    }
  });

  // Página de Movimientos y Pagos si hay registros
  if (data.pagos.length > 0 || data.movimientos.length > 0) {
    doc.addPage();
    drawEditorialHeader(doc, {
      title: "Reporte Financiero — Detalle de Movimientos",
      subtitle: `${data.pagos.length} pagos · ${data.movimientos.length} movimientos de caja`,
      campamentoNombre,
      palette,
      badge: "EJECUTIVO",
      fechaTexto
    });
    autoTable(doc, {
      startY: 24,
      margin: { left: marginX, right: marginX, top: 24, bottom: 16 },
      showFoot: "lastPage",
      head: [["Fecha", "Tipo", "Concepto / Descripción", "Medio", "Monto"]],
      body: [
        ...data.pagos.map((p) => [
          formatDateAR(p.fecha),
          "PAGO",
          p.concepto ?? "Pago inscripción",
          p.medioPago ?? "—",
          formatARS(p.monto)
        ]),
        ...data.movimientos.map((m) => [
          formatDateAR(m.fecha),
          m.tipo,
          m.descripcion,
          m.medioPago ?? "—",
          formatARS(m.monto)
        ])
      ],
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 7.5,
        cellPadding: 1.9,
        textColor: palette.text,
        lineColor: palette.border,
        lineWidth: 0.15
      },
      headStyles: {
        fillColor: palette.primary,
        textColor: [255, 255, 255],
        fontStyle: "bold"
      },
      alternateRowStyles: { fillColor: palette.primarySoft },
      columnStyles: { 4: { halign: "right" } }
    });
  }

  applyEditorialFooters(doc, "Reporte Financiero", palette);
  doc.save("reporte-financiero.pdf");
}
