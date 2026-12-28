import type { jsPDF } from "jspdf";

export type RgbTuple = [number, number, number];

export interface PdfThemePalette {
  primary: RgbTuple;
  primarySoft: RgbTuple;
  accent: RgbTuple;
  muted: RgbTuple;
  border: RgbTuple;
  text: RgbTuple;
}

export const PDF_PALETTES = {
  bosque: {
    primary: [27, 77, 62] as RgbTuple, // #1B4D3E
    primarySoft: [242, 246, 243] as RgbTuple,
    accent: [74, 124, 89] as RgbTuple,
    muted: [92, 107, 100] as RgbTuple,
    border: [215, 224, 217] as RgbTuple,
    text: [24, 34, 29] as RgbTuple
  },
  seguro: {
    primary: [34, 58, 52] as RgbTuple, // #223A34 formal
    primarySoft: [244, 246, 245] as RgbTuple,
    accent: [71, 85, 105] as RgbTuple,
    muted: [88, 99, 104] as RgbTuple,
    border: [208, 214, 212] as RgbTuple,
    text: [20, 28, 26] as RgbTuple
  },
  medico: {
    primary: [155, 44, 44] as RgbTuple, // #9B2C2C carmesí clínico
    primarySoft: [253, 242, 242] as RgbTuple, // #FDF2F2
    accent: [185, 28, 28] as RgbTuple,
    muted: [110, 74, 74] as RgbTuple,
    border: [236, 208, 208] as RgbTuple,
    text: [40, 20, 20] as RgbTuple
  },
  cocina: {
    primary: [140, 90, 43] as RgbTuple, // #8C5A2B ámbar editorial
    primarySoft: [252, 247, 239] as RgbTuple,
    accent: [74, 103, 65] as RgbTuple, // oliva
    muted: [112, 95, 76] as RgbTuple,
    border: [232, 220, 202] as RgbTuple,
    text: [42, 32, 22] as RgbTuple
  },
  financiero: {
    primary: [30, 58, 52] as RgbTuple, // #1E3A34 ejecutivo
    primarySoft: [241, 245, 243] as RgbTuple,
    accent: [15, 118, 110] as RgbTuple,
    muted: [86, 102, 96] as RgbTuple,
    border: [210, 220, 215] as RgbTuple,
    text: [20, 32, 28] as RgbTuple
  }
} satisfies Record<string, PdfThemePalette>;

export function hexToRgb(hex: string | null | undefined, fallback: RgbTuple = [27, 77, 62]): RgbTuple {
  if (!hex) return fallback;
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}

export function formatGeneratedNow(): string {
  return new Date().toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function drawEditorialHeader(
  doc: jsPDF,
  opts: {
    title: string;
    subtitle: string;
    campamentoNombre: string;
    palette: PdfThemePalette;
    badge?: string;
    fechaTexto?: string;
  }
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const fechaTexto = opts.fechaTexto ?? formatGeneratedNow();

  doc.setFillColor(...opts.palette.primary);
  doc.rect(0, 0, pageWidth, 18, "F");

  // Línea sutil inferior de acento
  doc.setFillColor(...opts.palette.accent);
  doc.rect(0, 18, pageWidth, 0.8, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12.5);
  doc.text(opts.title, marginX, 8);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.text(
    `Iglesia Río de Vida · Río II · ${opts.campamentoNombre}`,
    pageWidth - marginX,
    8,
    { align: "right" }
  );

  doc.setFontSize(8);
  const leftSub = opts.badge ? `[${opts.badge}]  ${opts.subtitle}` : opts.subtitle;
  doc.text(leftSub, marginX, 13.8);
  doc.text(`Generado: ${fechaTexto}`, pageWidth - marginX, 13.8, {
    align: "right"
  });
}

export function drawKpiStrip(
  doc: jsPDF,
  kpis: Array<{ label: string; value: string }>,
  startY: number,
  palette: PdfThemePalette,
  marginX = 12
): number {
  if (kpis.length === 0) return startY;
  const pageWidth = doc.internal.pageSize.getWidth();
  const count = Math.min(kpis.length, 4);
  const gap = 3;
  const boxW = (pageWidth - marginX * 2 - gap * (count - 1)) / count;

  kpis.slice(0, 4).forEach((kpi, idx) => {
    const x = marginX + idx * (boxW + gap);
    doc.setFillColor(...palette.primarySoft);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, startY, boxW, 13.5, 1.5, 1.5, "FD");
    // Borde superior de acento en cada KPI
    doc.setFillColor(...palette.primary);
    doc.rect(x, startY, boxW, 0.9, "F");

    doc.setTextColor(...palette.muted);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.text(kpi.label.toUpperCase(), x + 3, startY + 5);

    doc.setTextColor(...palette.text);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text(kpi.value, x + 3, startY + 10.6);
  });

  return startY + 18;
}

export function applyEditorialFooters(
  doc: jsPDF,
  label: string,
  palette: PdfThemePalette
): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...palette.border);
    doc.setLineWidth(0.2);
    doc.line(12, pageHeight - 10, pageWidth - 12, pageHeight - 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.4);
    doc.setTextColor(...palette.muted);
    doc.text(
      `SAAC · ${label} · Iglesia Río de Vida (Río II)`,
      12,
      pageHeight - 5.5
    );
    doc.text(`Página ${p} de ${totalPages}`, pageWidth - 12, pageHeight - 5.5, {
      align: "right"
    });
  }
}
