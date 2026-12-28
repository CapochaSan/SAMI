import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  ROL_PARTICIPANTE_LABELS,
  type ReporteCocinaDto
} from "@/types/campamentos";
import { renderHorizontalBarChartPng } from "../pdf-chart-renderer";
import {
  applyEditorialFooters,
  drawEditorialHeader,
  drawKpiStrip,
  formatGeneratedNow,
  PDF_PALETTES
} from "./pdf-shared";

export function exportCocinaEditorialPdf(
  campamentoNombre: string,
  data: ReporteCocinaDto
): void {
  const palette = PDF_PALETTES.cocina;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const fechaTexto = formatGeneratedNow();

  drawEditorialHeader(doc, {
    title: "Reporte de Cocina y Dietas",
    subtitle: `${data.totalComensales} comensales · ${data.totalConRestriccion} con menú o restricción especial`,
    campamentoNombre,
    palette,
    badge: "NUTRICIÓN",
    fechaTexto
  });

  let cursorY = drawKpiStrip(
    doc,
    [
      { label: "Total Comensales", value: String(data.totalComensales) },
      { label: "Dietas Especiales", value: String(data.totalConRestriccion) },
      {
        label: "Menú Estándar",
        value: String(Math.max(0, data.totalComensales - data.totalConRestriccion))
      }
    ],
    23,
    palette,
    marginX
  );

  const summaryEntries = Object.entries(data.conteoPorMenuEspecial).sort(
    (a, b) => b[1] - a[1]
  );

  if (summaryEntries.length > 0) {
    const barChart = renderHorizontalBarChartPng({
      title: "Distribución de Menús Especiales",
      items: summaryEntries.map(([label, value], idx) => ({
        label,
        value,
        color: idx % 2 === 0 ? "#8C5A2B" : "#4A6741"
      })),
      widthMm: pageWidth - marginX * 2,
      accentColor: "#8C5A2B",
      trackColor: "#F5ECE0"
    });
    if (barChart) {
      doc.setDrawColor(...palette.border);
      doc.roundedRect(
        marginX,
        cursorY,
        barChart.widthMm,
        barChart.heightMm,
        1.8,
        1.8,
        "S"
      );
      doc.addImage(
        barChart.dataUrl,
        "PNG",
        marginX,
        cursorY,
        barChart.widthMm,
        barChart.heightMm
      );
      cursorY += barChart.heightMm + 6;
    }
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, top: 24, bottom: 16 },
    showFoot: "lastPage",
    head: [["Participante", "Rol", "Menú Especial", "Restricciones", "Alergias"]],
    body: data.items.map((i) => [
      `${i.apellido} ${i.nombre}`,
      ROL_PARTICIPANTE_LABELS[i.rol],
      i.menuEspecial ?? "Estándar",
      i.restriccionesAlimentarias ?? "—",
      i.alergias ?? "—"
    ]),
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.2,
      cellPadding: 2.1,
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
    didParseCell: (h) => {
      if (h.section === "body" && h.column.index === 2) {
        const raw = String(h.cell.raw ?? "");
        if (raw && raw !== "Estándar") {
          h.cell.styles.fontStyle = "bold";
          h.cell.styles.textColor = [120, 66, 18];
        }
      }
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) {
        drawEditorialHeader(doc, {
          title: "Reporte de Cocina y Dietas",
          subtitle: "Comensales y restricciones",
          campamentoNombre,
          palette,
          badge: "NUTRICIÓN",
          fechaTexto
        });
      }
    }
  });

  applyEditorialFooters(doc, "Reporte de Cocina", palette);
  doc.save("reporte-cocina.pdf");
}
