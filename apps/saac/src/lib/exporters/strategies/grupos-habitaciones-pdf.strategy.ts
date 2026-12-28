import { jsPDF } from "jspdf";
import {
  applyEditorialFooters,
  drawEditorialHeader,
  formatGeneratedNow,
  hexToRgb,
  PDF_PALETTES
} from "./pdf-shared";

export interface GrupoCardPdfItem {
  nombre: string;
  colorHex?: string | null;
  reglaSexo: string;
  capacidad?: number | null;
  referentes: string[];
  resumenDemografico?: string;
  integrantes: Array<{
    nombreCompleto: string;
    rolLabel: string;
    edad?: number | null;
    esReferente?: boolean;
    alertaMedica?: boolean;
  }>;
}

/**
 * Grilla editorial en 2 columnas para Grupos (Equipos, Devocionales, Servicio)
 * y Habitaciones. Reemplaza el volcado de texto plano por tarjetas estructuradas
 * con barra de color real, referentes, resumen demográfico y lista numerada.
 */
export function exportGruposEditorialPdf(opts: {
  fileNameBase: string;
  title: string;
  subtitle: string;
  campamentoNombre: string;
  badge?: string;
  cards: GrupoCardPdfItem[];
  sinAsignar?: Array<{ nombreCompleto: string; rolLabel: string }>;
}): void {
  const palette = PDF_PALETTES.bosque;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const gapX = 5;
  const gapY = 5;
  const colW = (pageWidth - marginX * 2 - gapX) / 2;
  const fechaTexto = formatGeneratedNow();

  const header = () =>
    drawEditorialHeader(doc, {
      title: opts.title,
      subtitle: opts.subtitle,
      campamentoNombre: opts.campamentoNombre,
      palette,
      badge: opts.badge,
      fechaTexto
    });

  header();

  let colIdx = 0;
  let rowTopY = 24;
  let rowMaxH = 0;

  const estimateCardHeight = (c: GrupoCardPdfItem): number => {
    const headerBlock = 15;
    const refBlock = c.referentes.length > 0 ? 5.5 : 0;
    const demoBlock = c.resumenDemografico ? 5 : 0;
    const rowsBlock = Math.max(1, c.integrantes.length) * 4.5 + 4;
    return headerBlock + refBlock + demoBlock + rowsBlock;
  };

  for (const card of opts.cards) {
    const cardH = estimateCardHeight(card);

    // Si es la columna izquierda y no entra, saltar página
    if (colIdx === 0 && rowTopY + cardH > pageHeight - 16) {
      doc.addPage();
      header();
      rowTopY = 24;
      rowMaxH = 0;
    }

    // Si es columna derecha y no entra en la página actual, cerrar fila y saltar página
    if (colIdx === 1 && rowTopY + cardH > pageHeight - 16) {
      doc.addPage();
      header();
      colIdx = 0;
      rowTopY = 24;
      rowMaxH = 0;
    }

    const x = marginX + colIdx * (colW + gapX);
    const y = rowTopY;
    const barRgb = hexToRgb(card.colorHex, palette.primary);

    // Marco tarjeta
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, colW, cardH, 1.5, 1.5, "FD");

    // Barra superior de color real
    doc.setFillColor(...barRgb);
    doc.roundedRect(x, y, colW, 3.2, 1.2, 1.2, "F");
    doc.rect(x, y + 1.8, colW, 1.4, "F");

    // Cabecera de tarjeta
    let cy = y + 8;
    doc.setTextColor(...palette.text);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(card.nombre.toUpperCase(), x + 3, cy, {
      maxWidth: colW - 28
    });

    const capText = card.capacidad
      ? `${card.integrantes.length}/${card.capacidad}`
      : String(card.integrantes.length);
    doc.setFillColor(...palette.primarySoft);
    doc.roundedRect(x + colW - 24, y + 4.8, 21, 5, 1, 1, "F");
    doc.setTextColor(...barRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.3);
    doc.text(`${capText} · ${card.reglaSexo}`, x + colW - 13.5, y + 8.3, {
      align: "center"
    });

    cy += 4;
    if (card.resumenDemografico) {
      doc.setTextColor(...palette.muted);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.2);
      doc.text(card.resumenDemografico, x + 3, cy);
      cy += 4.5;
    }

    if (card.referentes.length > 0) {
      doc.setTextColor(...barRgb);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.3);
      doc.text(`Ref.: ${card.referentes.join(", ")}`, x + 3, cy, {
        maxWidth: colW - 6
      });
      cy += 5;
    }

    // Separador fino
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.15);
    doc.line(x + 3, cy - 1.5, x + colW - 3, cy - 1.5);
    cy += 2.2;

    if (card.integrantes.length === 0) {
      doc.setTextColor(...palette.muted);
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.5);
      doc.text("Sin integrantes asignados.", x + 3, cy);
    } else {
      card.integrantes.forEach((m, idx) => {
        doc.setTextColor(...palette.muted);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.1);
        doc.text(`${idx + 1}.`, x + 3, cy);

        doc.setTextColor(...palette.text);
        doc.setFont("helvetica", m.esReferente ? "bold" : "normal");
        doc.setFontSize(7.6);
        const prefix = m.esReferente ? "[Ref] " : "";
        const ageSuffix = m.edad !== null && m.edad !== undefined ? ` (${m.edad})` : "";
        doc.text(`${prefix}${m.nombreCompleto}${ageSuffix}`, x + 7.5, cy, {
          maxWidth: colW - 31
        });

        doc.setTextColor(...(m.alertaMedica ? [155, 44, 44] as [number, number, number] : palette.muted));
        doc.setFont("helvetica", m.alertaMedica ? "bold" : "normal");
        doc.setFontSize(6.8);
        doc.text(
          m.alertaMedica ? `${m.rolLabel} · (!)` : m.rolLabel,
          x + colW - 3,
          cy,
          { align: "right" }
        );
        cy += 4.5;
      });
    }

    rowMaxH = Math.max(rowMaxH, cardH);
    if (colIdx === 0) {
      colIdx = 1;
    } else {
      colIdx = 0;
      rowTopY += rowMaxH + gapY;
      rowMaxH = 0;
    }
  }

  // Bloque final de Sin Asignar si corresponde
  if (opts.sinAsignar && opts.sinAsignar.length > 0) {
    let startY = colIdx === 1 ? rowTopY + rowMaxH + gapY : rowTopY;
    if (startY + 24 > pageHeight - 16) {
      doc.addPage();
      header();
      startY = 24;
    }
    doc.setDrawColor(...palette.border);
    doc.setFillColor(...palette.primarySoft);
    const lines = opts.sinAsignar.map(
      (u) => `${u.nombreCompleto} (${u.rolLabel})`
    );
    const joined = lines.join("  ·  ");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    const wrapped = doc.splitTextToSize(joined, pageWidth - marginX * 2 - 6) as string[];
    const boxH = Math.max(14, 10 + wrapped.length * 4);
    doc.roundedRect(marginX, startY, pageWidth - marginX * 2, boxH, 1.5, 1.5, "FD");
    doc.setTextColor(...palette.primary);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(
      `SIN ASIGNAR (${opts.sinAsignar.length})`,
      marginX + 3,
      startY + 5.5
    );
    doc.setTextColor(...palette.text);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.text(wrapped, marginX + 3, startY + 10);
  }

  applyEditorialFooters(doc, opts.title, palette);
  doc.save(`${opts.fileNameBase}.pdf`);
}
