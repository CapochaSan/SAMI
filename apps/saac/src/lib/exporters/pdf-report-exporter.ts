import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type {
  ReportColumnDef,
  StructuredReportDocument
} from "./report-types";

const BRAND_PRIMARY: [number, number, number] = [27, 77, 62]; // #1B4D3E
const BRAND_MUTED: [number, number, number] = [92, 107, 100];
const ZEBRA_BG: [number, number, number] = [245, 247, 244];
const BORDER_COLOR: [number, number, number] = [218, 224, 219];

function formatCellValue(
  value: string | number | null | undefined,
  col: ReportColumnDef
): string {
  if (value === null || value === undefined || value === "") return "—";
  if (col.format === "currency") {
    const num = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(num)) {
      return new Intl.NumberFormat("es-AR", {
        style: "currency",
        currency: "ARS",
        minimumFractionDigits: 2
      }).format(num);
    }
  }
  return String(value);
}

export function buildReportPdf(docDef: StructuredReportDocument): jsPDF {
  const orientation =
    docDef.orientation ??
    (docDef.sheets.some((s) => s.columns.length >= 7) ? "landscape" : "portrait");

  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: "a4"
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const generatedAt = docDef.fechaGeneracion ?? new Date();
  const fechaTexto = generatedAt.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  const drawHeader = (sheetTitle?: string) => {
    doc.setFillColor(...BRAND_PRIMARY);
    doc.rect(0, 0, pageWidth, 16, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(docDef.title, marginX, 7.5);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    const rightText = `Iglesia Río de Vida · Río II · ${docDef.campamentoNombre}`;
    doc.text(rightText, pageWidth - marginX, 7.5, { align: "right" });

    doc.setFontSize(8);
    const subLine = sheetTitle ? `${docDef.subtitle} · ${sheetTitle}` : docDef.subtitle;
    doc.text(subLine, marginX, 12.5);
    doc.text(`Generado: ${fechaTexto}`, pageWidth - marginX, 12.5, {
      align: "right"
    });
  };

  docDef.sheets.forEach((sheet, sheetIdx) => {
    if (sheetIdx > 0) {
      doc.addPage();
    }
    drawHeader(docDef.sheets.length > 1 ? sheet.title ?? sheet.name : undefined);

    let cursorY = 22;

    if (sheet.kpis && sheet.kpis.length > 0) {
      const count = Math.min(sheet.kpis.length, 4);
      const gap = 3;
      const boxW = (pageWidth - marginX * 2 - gap * (count - 1)) / count;
      sheet.kpis.slice(0, 4).forEach((kpi, idx) => {
        const x = marginX + idx * (boxW + gap);
        doc.setFillColor(...ZEBRA_BG);
        doc.setDrawColor(...BORDER_COLOR);
        doc.roundedRect(x, cursorY, boxW, 13, 1.5, 1.5, "FD");
        doc.setTextColor(...BRAND_MUTED);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7);
        doc.text(kpi.label.toUpperCase(), x + 3, cursorY + 4.8);
        doc.setTextColor(25, 35, 30);
        doc.setFontSize(10.5);
        doc.text(kpi.value, x + 3, cursorY + 10.2);
      });
      cursorY += 18;
    }

    if (sheet.charts && sheet.charts.length > 0) {
      for (const chart of sheet.charts) {
        const maxW = pageWidth - marginX * 2;
        const aspect = chart.heightPx / Math.max(1, chart.widthPx);
        const targetH = Math.min(72, Math.max(42, maxW * aspect));
        if (cursorY + targetH + 10 > pageHeight - 16) {
          doc.addPage();
          drawHeader(sheet.title ?? sheet.name);
          cursorY = 22;
        }
        doc.setTextColor(...BRAND_PRIMARY);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.text(chart.title, marginX, cursorY + 3.5);
        doc.addImage(
          chart.dataUrl,
          "PNG",
          marginX,
          cursorY + 5,
          maxW,
          targetH
        );
        cursorY += targetH + 10;
      }
    }

    const bodyRows = sheet.rows.map((r) =>
      sheet.columns.map((c) => formatCellValue(r[c.key], c))
    );

    const footRows = sheet.totalsRow
      ? [
          sheet.columns.map((c) =>
            sheet.totalsRow?.[c.key] !== undefined
              ? formatCellValue(sheet.totalsRow[c.key], c)
              : ""
          )
        ]
      : undefined;

    const columnStyles: Record<number, { halign?: "left" | "center" | "right" }> =
      {};
    sheet.columns.forEach((c, idx) => {
      if (c.align) {
        columnStyles[idx] = { halign: c.align };
      } else if (c.format === "currency" || c.format === "number") {
        columnStyles[idx] = { halign: "right" };
      }
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX, top: 21, bottom: 14 },
      showFoot: "lastPage",
      head: [sheet.columns.map((c) => c.header)],
      body:
        bodyRows.length > 0
          ? bodyRows
          : [[{ content: "Sin registros para mostrar.", colSpan: sheet.columns.length }]],
      foot: footRows,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: sheet.columns.length >= 8 ? 7.5 : 8.5,
        cellPadding: 2.2,
        textColor: [28, 36, 32],
        lineColor: BORDER_COLOR,
        lineWidth: 0.15,
        overflow: "linebreak"
      },
      headStyles: {
        fillColor: BRAND_PRIMARY,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: sheet.columns.length >= 8 ? 7.5 : 8.2
      },
      alternateRowStyles: {
        fillColor: ZEBRA_BG
      },
      footStyles: {
        fillColor: [232, 238, 233],
        textColor: [20, 40, 32],
        fontStyle: "bold"
      },
      columnStyles,
      didDrawPage: (data) => {
        if (data.pageNumber > 1) {
          drawHeader(docDef.sheets.length > 1 ? sheet.title ?? sheet.name : undefined);
        }
      }
    });
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...BRAND_MUTED);
    doc.text(
      `SAAC · Sistema de Administración de Campamentos · Página ${p} de ${totalPages}`,
      pageWidth / 2,
      pageHeight - 6,
      { align: "center" }
    );
  }

  return doc;
}

export function exportReportToPdf(docDef: StructuredReportDocument): void {
  const doc = buildReportPdf(docDef);
  doc.save(`${docDef.fileNameBase}.pdf`);
}
