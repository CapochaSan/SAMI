import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateAR, formatDNI } from "@/lib/format";
import {
  ROL_PARTICIPANTE_LABELS,
  type ReporteSeguroDto
} from "@/types/campamentos";
import {
  applyEditorialFooters,
  drawEditorialHeader,
  formatGeneratedNow,
  PDF_PALETTES
} from "./pdf-shared";

export function exportSeguroEditorialPdf(
  campamentoNombre: string,
  data: ReporteSeguroDto
): void {
  const palette = PDF_PALETTES.seguro;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const fechaTexto = formatGeneratedNow();

  drawEditorialHeader(doc, {
    title: "Nómina Oficial para Seguro",
    subtitle: `${data.totalAsistentes} asegurados confirmados · Declaración jurada`,
    campamentoNombre,
    palette,
    badge: "DOCUMENTO FORMAL",
    fechaTexto
  });

  autoTable(doc, {
    startY: 24,
    margin: { left: marginX, right: marginX, top: 24, bottom: 18 },
    showFoot: "lastPage",
    head: [["N.°", "Apellido", "Nombre", "DNI", "F. Nac.", "Edad", "Sexo", "Rol"]],
    body: data.items.map((i, idx) => [
      String(idx + 1),
      i.apellido,
      i.nombre,
      formatDNI(i.dni) || "—",
      i.fechaNacimiento ? formatDateAR(i.fechaNacimiento) : "—",
      i.edad !== null && i.edad !== undefined ? String(i.edad) : "—",
      i.sexo ?? "—",
      ROL_PARTICIPANTE_LABELS[i.rol]
    ]),
    foot: [
      [
        "",
        "TOTAL ASEGURADOS",
        `${data.items.length}`,
        "",
        "",
        "",
        "",
        ""
      ]
    ],
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: palette.text,
      lineColor: palette.border,
      lineWidth: 0.15
    },
    headStyles: {
      fillColor: palette.primary,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 7.8
    },
    alternateRowStyles: { fillColor: palette.primarySoft },
    footStyles: {
      fillColor: [230, 236, 233],
      textColor: palette.text,
      fontStyle: "bold"
    },
    columnStyles: {
      0: { halign: "center", cellWidth: 9 },
      3: { halign: "right" },
      4: { halign: "center" },
      5: { halign: "center", cellWidth: 11 },
      6: { halign: "center", cellWidth: 11 }
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) {
        drawEditorialHeader(doc, {
          title: "Nómina Oficial para Seguro",
          subtitle: `${data.totalAsistentes} asegurados confirmados`,
          campamentoNombre,
          palette,
          badge: "DOCUMENTO FORMAL",
          fechaTexto
        });
      }
    }
  });

  // Recuadro formal de firma, DNI y sello del responsable
  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 40) + 10;
  let sigY = finalY;
  if (sigY + 34 > pageHeight - 16) {
    doc.addPage();
    drawEditorialHeader(doc, {
      title: "Nómina Oficial para Seguro",
      subtitle: "Validación y firma del responsable",
      campamentoNombre,
      palette,
      badge: "DOCUMENTO FORMAL",
      fechaTexto
    });
    sigY = 28;
  }

  doc.setDrawColor(...palette.border);
  doc.setFillColor(...palette.primarySoft);
  doc.roundedRect(marginX, sigY, pageWidth - marginX * 2, 32, 1.5, 1.5, "FD");

  doc.setTextColor(...palette.muted);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.2);
  doc.text(
    "DECLARACIÓN Y FIRMA DEL RESPONSABLE DEL CAMPAMENTO",
    marginX + 4,
    sigY + 6
  );

  const lineY = sigY + 23;
  const colW = (pageWidth - marginX * 2 - 24) / 3;
  ["Firma del responsable", "Aclaración y DNI", "Sello / Fecha"].forEach(
    (label, idx) => {
      const lx = marginX + 6 + idx * (colW + 6);
      doc.setDrawColor(...palette.primary);
      doc.setLineWidth(0.25);
      doc.line(lx, lineY, lx + colW, lineY);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.setTextColor(...palette.muted);
      doc.text(label, lx + colW / 2, lineY + 4, { align: "center" });
    }
  );

  applyEditorialFooters(doc, "Nómina para Seguro", palette);
  doc.save("nomina-seguro.pdf");
}
