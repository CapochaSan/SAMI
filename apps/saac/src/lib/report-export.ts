import { jsPDF } from "jspdf";
import * as XLSX from "xlsx";

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number | null | undefined>>
): void {
  const clean = rows.map((r) => {
    const out: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(r)) {
      out[k] = v ?? "";
    }
    return out;
  });
  const ws = XLSX.utils.json_to_sheet(clean);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportRowsToPdf(
  filename: string,
  title: string,
  subtitle: string,
  lines: string[]
): void {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageH = pdf.internal.pageSize.getHeight();
  let y = 16;

  pdf.setFontSize(14);
  pdf.text(title, 12, y);
  y += 6;
  pdf.setFontSize(9);
  pdf.setTextColor(90);
  pdf.text(subtitle, 12, y);
  pdf.setTextColor(20);
  y += 8;

  pdf.setFontSize(8.5);
  for (const line of lines) {
    const wrapped = pdf.splitTextToSize(line, 186) as string[];
    for (const part of wrapped) {
      if (y > pageH - 12) {
        pdf.addPage();
        y = 14;
      }
      pdf.text(part, 12, y);
      y += 4.5;
    }
  }
  pdf.save(`${filename}.pdf`);
}
