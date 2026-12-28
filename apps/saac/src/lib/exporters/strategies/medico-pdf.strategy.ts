import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  ROL_PARTICIPANTE_LABELS,
  type ReporteMedicoDto
} from "@/types/campamentos";
import {
  applyEditorialFooters,
  drawEditorialHeader,
  drawKpiStrip,
  formatGeneratedNow,
  PDF_PALETTES
} from "./pdf-shared";

export function exportMedicoEditorialPdf(
  campamentoNombre: string,
  data: ReporteMedicoDto
): void {
  const palette = PDF_PALETTES.medico;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const marginX = 12;
  const fechaTexto = formatGeneratedNow();

  const conAlergia = data.items.filter((i) => i.alergias?.trim()).length;
  const conMedicacion = data.items.filter((i) => i.medicacion?.trim()).length;

  drawEditorialHeader(doc, {
    title: "Ficha Médica y Emergencias",
    subtitle: "Uso exclusivo de coordinación y enfermería · Información sensible",
    campamentoNombre,
    palette,
    badge: "ALERTA CLÍNICA",
    fechaTexto
  });

  const startY = drawKpiStrip(
    doc,
    [
      { label: "Total Fichas", value: String(data.total) },
      { label: "Con Alergias", value: String(conAlergia) },
      { label: "Con Medicación", value: String(conMedicacion) }
    ],
    23,
    palette,
    marginX
  );

  autoTable(doc, {
    startY,
    margin: { left: marginX, right: marginX, top: 24, bottom: 16 },
    showFoot: "lastPage",
    head: [
      [
        "Participante",
        "Rol",
        "Obra Social",
        "Sangre",
        "Alergias",
        "Medicación",
        "Observaciones",
        "Contacto Emergencia"
      ]
    ],
    body: data.items.map((i) => [
      `${i.apellido} ${i.nombre}`,
      ROL_PARTICIPANTE_LABELS[i.rol],
      i.obraSocial ?? "—",
      i.grupoSanguineo ?? "—",
      i.alergias ?? "—",
      i.medicacion ?? "—",
      i.observacionesMedicas ?? "—",
      [i.contactoEmergenciaNombre, i.contactoEmergenciaTelefono]
        .filter(Boolean)
        .join(" · ") || "—"
    ]),
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 2,
      textColor: palette.text,
      lineColor: palette.border,
      lineWidth: 0.15,
      overflow: "linebreak"
    },
    headStyles: {
      fillColor: palette.primary,
      textColor: [255, 255, 255],
      fontStyle: "bold"
    },
    alternateRowStyles: { fillColor: palette.primarySoft },
    didParseCell: (hookData) => {
      if (hookData.section === "body" && (hookData.column.index === 4 || hookData.column.index === 5)) {
        const raw = String(hookData.cell.raw ?? "").trim();
        if (raw && raw !== "—") {
          hookData.cell.styles.fontStyle = "bold";
          hookData.cell.styles.textColor = [155, 44, 44];
          hookData.cell.styles.fillColor = [253, 232, 232];
        }
      }
    },
    columnStyles: {
      3: { halign: "center", cellWidth: 16 }
    },
    didDrawPage: (d) => {
      if (d.pageNumber > 1) {
        drawEditorialHeader(doc, {
          title: "Ficha Médica y Emergencias",
          subtitle: "Uso exclusivo de coordinación y enfermería",
          campamentoNombre,
          palette,
          badge: "ALERTA CLÍNICA",
          fechaTexto
        });
      }
    }
  });

  applyEditorialFooters(doc, "Reporte Médico", palette);
  doc.save("reporte-medico.pdf");
}
