import type { StructuredReportDocument } from "./report-types";

const BRAND_HEADER_FILL = "FF1B4D3E";
const ZEBRA_FILL = "FFF5F7F4";
const TOTAL_FILL = "FFE8EEE9";

function sanitizeSheetName(raw: string, fallbackIdx: number): string {
  const cleaned = raw.replace(/[\\/*?:[\]]/g, " ").trim();
  const safe = cleaned.slice(0, 31);
  return safe || `Hoja ${fallbackIdx + 1}`;
}

export async function buildReportExcelBuffer(
  docDef: StructuredReportDocument
): Promise<ArrayBuffer> {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SAAC · Iglesia Río de Vida (Río II)";
  workbook.created = docDef.fechaGeneracion ?? new Date();

  const fechaTexto = (docDef.fechaGeneracion ?? new Date()).toLocaleString(
    "es-AR",
    {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }
  );

  docDef.sheets.forEach((sheetDef, sIdx) => {
    const ws = workbook.addWorksheet(sanitizeSheetName(sheetDef.name, sIdx));
    const colCount = Math.max(1, sheetDef.columns.length);

    // Row 1: Institutional title banner
    ws.mergeCells(1, 1, 1, colCount);
    const titleCell = ws.getCell(1, 1);
    titleCell.value = `${docDef.title} — ${docDef.campamentoNombre}`;
    titleCell.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND_HEADER_FILL }
    };
    titleCell.alignment = { vertical: "middle", horizontal: "left" };
    ws.getRow(1).height = 24;

    // Row 2: Subtitle + timestamp
    ws.mergeCells(2, 1, 2, colCount);
    const subCell = ws.getCell(2, 1);
    subCell.value = `Iglesia Río de Vida · Río II · ${docDef.subtitle} · Generado: ${fechaTexto}`;
    subCell.font = { italic: true, size: 9, color: { argb: "FF4B5563" } };
    subCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: ZEBRA_FILL }
    };
    ws.getRow(2).height = 18;

    // Row 3: spacer
    ws.getRow(3).height = 8;

    // Row 4: Table headers
    const headerRowIndex = 4;
    const headerRow = ws.getRow(headerRowIndex);
    sheetDef.columns.forEach((col, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.value = col.header;
      cell.font = { bold: true, size: 10, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: BRAND_HEADER_FILL }
      };
      cell.alignment = {
        vertical: "middle",
        horizontal:
          col.align ??
          (col.format === "currency" || col.format === "number"
            ? "right"
            : "left")
      };
      cell.border = {
        bottom: { style: "thin", color: { argb: "FF11352A" } }
      };
    });
    headerRow.height = 22;

    // Data rows
    sheetDef.rows.forEach((rowObj, rIdx) => {
      const row = ws.getRow(headerRowIndex + 1 + rIdx);
      const isZebra = rIdx % 2 === 1;
      sheetDef.columns.forEach((col, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        const raw = rowObj[col.key];
        if (col.format === "currency" || col.format === "number") {
          const num =
            typeof raw === "number"
              ? raw
              : raw !== null && raw !== undefined && raw !== ""
                ? Number(raw)
                : null;
          cell.value = num !== null && Number.isFinite(num) ? num : "";
          if (col.format === "currency") {
            cell.numFmt = '"$"#,##0.00';
          } else {
            cell.numFmt = "#,##0";
          }
          cell.alignment = { horizontal: "right", vertical: "middle" };
        } else {
          cell.value = raw === null || raw === undefined ? "" : String(raw);
          cell.alignment = {
            horizontal: col.align ?? "left",
            vertical: "middle",
            wrapText: true
          };
        }
        if (isZebra) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: ZEBRA_FILL }
          };
        }
        cell.border = {
          bottom: { style: "hair", color: { argb: "FFDADFD9" } }
        };
      });
    });

    // Optional totals row
    if (sheetDef.totalsRow) {
      const totalRow = ws.getRow(headerRowIndex + 1 + sheetDef.rows.length);
      sheetDef.columns.forEach((col, cIdx) => {
        const cell = totalRow.getCell(cIdx + 1);
        const raw = sheetDef.totalsRow?.[col.key];
        if (raw !== undefined && raw !== null) {
          if (col.format === "currency" || col.format === "number") {
            const num = typeof raw === "number" ? raw : Number(raw);
            cell.value = Number.isFinite(num) ? num : "";
            cell.numFmt =
              col.format === "currency" ? '"$"#,##0.00' : "#,##0";
            cell.alignment = { horizontal: "right", vertical: "middle" };
          } else {
            cell.value = String(raw);
          }
        }
        cell.font = { bold: true };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: TOTAL_FILL }
        };
        cell.border = {
          top: { style: "thin", color: { argb: BRAND_HEADER_FILL } },
          bottom: { style: "double", color: { argb: BRAND_HEADER_FILL } }
        };
      });
    }

    // Freeze header rows and enable autoFilter
    ws.views = [{ state: "frozen", ySplit: headerRowIndex }];
    if (sheetDef.columns.length > 0) {
      ws.autoFilter = {
        from: { row: headerRowIndex, column: 1 },
        to: {
          row: Math.max(headerRowIndex, headerRowIndex + sheetDef.rows.length),
          column: colCount
        }
      };
    }

    // Auto-width
    sheetDef.columns.forEach((col, cIdx) => {
      let maxLen = col.header.length;
      for (const r of sheetDef.rows) {
        const txt = String(r[col.key] ?? "");
        if (txt.length > maxLen) maxLen = txt.length;
      }
      const computed = Math.min(48, Math.max(11, maxLen + 3));
      ws.getColumn(cIdx + 1).width = col.width ?? computed;
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

export async function exportReportToExcel(
  docDef: StructuredReportDocument
): Promise<void> {
  const buffer = await buildReportExcelBuffer(docDef);
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${docDef.fileNameBase}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
