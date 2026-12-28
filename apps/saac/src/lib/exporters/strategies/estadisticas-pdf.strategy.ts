import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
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

export interface EstadisticasPdfInput {
  campamentoNombre: string;
  kpis: Array<{ label: string; value: string }>;
  generoSlices: ChartSliceInput[];
  generoTotalLabel: string;
  gastosBars?: ChartSliceInput[];
  ingresosBars?: ChartSliceInput[];
  breakdownRows: Array<{ grupo: string; cantidad: number; detalle: string }>;
}

export function exportEstadisticasEditorialPdf(
  input: EstadisticasPdfInput
): void {
  const palette = PDF_PALETTES.bosque;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const fechaTexto = formatGeneratedNow();

  drawEditorialHeader(doc, {
    title: "Estadísticas del Campamento",
    subtitle: "Resumen ejecutivo de asistencia, edades, roles y finanzas",
    campamentoNombre: input.campamentoNombre,
    palette,
    fechaTexto
  });

  let cursorY = drawKpiStrip(doc, input.kpis, 24, palette, marginX);

  // Gráficos 1:1 nítidos renderizados en canvas 3x DPR
  const donutGenero = renderDonutChartPng({
    title: "Distribución por Sexo",
    slices: input.generoSlices,
    centerValue: input.generoTotalLabel,
    centerLabel: "Asistentes",
    widthMm: pageWidth - marginX * 2,
    accentColor: "#1B4D3E"
  });

  if (donutGenero) {
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.2);
    doc.roundedRect(
      marginX,
      cursorY,
      donutGenero.widthMm,
      donutGenero.heightMm,
      1.8,
      1.8,
      "S"
    );
    doc.addImage(
      donutGenero.dataUrl,
      "PNG",
      marginX,
      cursorY,
      donutGenero.widthMm,
      donutGenero.heightMm
    );
    cursorY += donutGenero.heightMm + 6;
  }

  const barIngresos =
    input.ingresosBars && input.ingresosBars.length > 0
      ? renderHorizontalBarChartPng({
          title: "Ingresos por Fuente",
          items: input.ingresosBars,
          widthMm: pageWidth - marginX * 2,
          accentColor: "#1B4D3E"
        })
      : null;

  if (barIngresos) {
    if (cursorY + barIngresos.heightMm > pageHeight - 20) {
      doc.addPage();
      drawEditorialHeader(doc, {
        title: "Estadísticas del Campamento",
        subtitle: "Gráficos financieros",
        campamentoNombre: input.campamentoNombre,
        palette,
        fechaTexto
      });
      cursorY = 24;
    }
    doc.setDrawColor(...palette.border);
    doc.roundedRect(
      marginX,
      cursorY,
      barIngresos.widthMm,
      barIngresos.heightMm,
      1.8,
      1.8,
      "S"
    );
    doc.addImage(
      barIngresos.dataUrl,
      "PNG",
      marginX,
      cursorY,
      barIngresos.widthMm,
      barIngresos.heightMm
    );
    cursorY += barIngresos.heightMm + 5;
  }

  const barGastos =
    input.gastosBars && input.gastosBars.length > 0
      ? renderHorizontalBarChartPng({
          title: "Egresos por Categoría",
          items: input.gastosBars,
          widthMm: pageWidth - marginX * 2,
          accentColor: "#8C5A2B"
        })
      : null;

  if (barGastos) {
    if (cursorY + barGastos.heightMm > pageHeight - 20) {
      doc.addPage();
      drawEditorialHeader(doc, {
        title: "Estadísticas del Campamento",
        subtitle: "Egresos y desglose operativo",
        campamentoNombre: input.campamentoNombre,
        palette,
        fechaTexto
      });
      cursorY = 24;
    }
    doc.setDrawColor(...palette.border);
    doc.roundedRect(
      marginX,
      cursorY,
      barGastos.widthMm,
      barGastos.heightMm,
      1.8,
      1.8,
      "S"
    );
    doc.addImage(
      barGastos.dataUrl,
      "PNG",
      marginX,
      cursorY,
      barGastos.widthMm,
      barGastos.heightMm
    );
    cursorY += barGastos.heightMm + 6;
  }

  if (cursorY + 26 > pageHeight - 18) {
    doc.addPage();
    drawEditorialHeader(doc, {
      title: "Estadísticas del Campamento",
      subtitle: "Tabla de desglose",
      campamentoNombre: input.campamentoNombre,
      palette,
      fechaTexto
    });
    cursorY = 24;
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, top: 24, bottom: 16 },
    showFoot: "lastPage",
    head: [["Indicador / Grupo", "Cantidad", "Porcentaje / Detalle"]],
    body: input.breakdownRows.map((r) => [r.grupo, String(r.cantidad), r.detalle]),
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.3,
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
    columnStyles: {
      1: { halign: "right" },
      2: { halign: "right" }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        drawEditorialHeader(doc, {
          title: "Estadísticas del Campamento",
          subtitle: "Resumen ejecutivo",
          campamentoNombre: input.campamentoNombre,
          palette,
          fechaTexto
        });
      }
    }
  });

  applyEditorialFooters(doc, "Estadísticas del Campamento", palette);
  doc.save("estadisticas-campamento.pdf");
}
