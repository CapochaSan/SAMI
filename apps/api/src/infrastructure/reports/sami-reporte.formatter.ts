import { Injectable } from "@nestjs/common";
import {
  ArchivoExportadoReporte,
  DocumentoReporteExportable,
  IReporteFormatter
} from "@sami/application";
import { FormatoReporteExportableDto } from "@sami/contracts";
import PDFDocument from "pdfkit";

function escaparCsv(celda: string): string {
  const texto = String(celda ?? "").replace(/\r?\n/g, " ");
  if (texto.includes(",") || texto.includes('"') || texto.includes(";")) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

function formatearFechaHora(fecha: Date): string {
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  });
}

@Injectable()
export class SamiReporteFormatter implements IReporteFormatter {
  public async generar(
    documento: DocumentoReporteExportable,
    formato: FormatoReporteExportableDto
  ): Promise<ArchivoExportadoReporte> {
    if (formato === "csv") {
      return this.generarCsv(documento);
    }
    return this.generarPdf(documento);
  }

  private generarCsv(
    documento: DocumentoReporteExportable
  ): ArchivoExportadoReporte {
    const lineas: string[] = [];
    lineas.push(documento.columnas.map(escaparCsv).join(","));
    for (const fila of documento.filas) {
      lineas.push(fila.map(escaparCsv).join(","));
    }

    // BOM UTF-8 (\uFEFF) para que Microsoft Excel abra correctamente acentos y eñes
    const contenido = `\uFEFF${lineas.join("\r\n")}\r\n`;
    return {
      buffer: Buffer.from(contenido, "utf8"),
      contentType: "text/csv; charset=utf-8",
      filename: `${documento.nombreArchivoBase}.csv`
    };
  }

  private generarPdf(
    documento: DocumentoReporteExportable
  ): Promise<ArchivoExportadoReporte> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        margin: 40,
        info: {
          Title: documento.titulo,
          Author: "SAMI · Iglesia Río de Vida (Río II)"
        }
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => {
        resolve({
          buffer: Buffer.concat(chunks),
          contentType: "application/pdf",
          filename: `${documento.nombreArchivoBase}.pdf`
        });
      });
      doc.on("error", reject);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

      // Encabezado institucional "Iglesia Río de Vida (Río II)"
      doc
        .rect(doc.page.margins.left, 36, pageWidth, 64)
        .fill("#005A70");

      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(16)
        .text("IGLESIA RÍO DE VIDA (RÍO II)", doc.page.margins.left + 16, 48);

      doc
        .fillColor("#D8F3F5")
        .font("Helvetica")
        .fontSize(10)
        .text(
          `SAMI · Reporte Oficial · Emitido el ${formatearFechaHora(documento.fechaGeneracion)}`,
          doc.page.margins.left + 16,
          70
        );

      // Franja de acento turquesa
      doc
        .rect(doc.page.margins.left, 100, pageWidth, 4)
        .fill("#33A1A6");

      // Título y subtítulo
      doc
        .fillColor("#18181B")
        .font("Helvetica-Bold")
        .fontSize(15)
        .text(documento.titulo, doc.page.margins.left, 118);

      doc
        .fillColor("#57534E")
        .font("Helvetica")
        .fontSize(10)
        .text(documento.subtitulo, doc.page.margins.left, 138);

      let y = 162;

      // Resumen superior
      if (documento.resumen.length > 0) {
        doc
          .roundedRect(
            doc.page.margins.left,
            y,
            pageWidth,
            18 + documento.resumen.length * 14,
            6
          )
          .fill("#F9F7F3");

        doc.fillColor("#18181B").font("Helvetica-Bold").fontSize(9);
        let ry = y + 9;
        for (const linea of documento.resumen) {
          doc.text(`• ${linea}`, doc.page.margins.left + 10, ry, {
            width: pageWidth - 20
          });
          ry += 14;
        }
        y += 28 + documento.resumen.length * 14;
      }

      // Tabla de datos
      const numCols = Math.max(1, documento.columnas.length);
      const colWidth = pageWidth / numCols;

      const dibujarCabeceraTabla = () => {
        doc
          .rect(doc.page.margins.left, y, pageWidth, 24)
          .fill("#005A70");

        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5);
        documento.columnas.forEach((col, i) => {
          doc.text(col, doc.page.margins.left + i * colWidth + 6, y + 7, {
            width: colWidth - 12,
            ellipsis: true,
            lineBreak: false
          });
        });
        y += 24;
      };

      dibujarCabeceraTabla();

      if (documento.filas.length === 0) {
        doc
          .fillColor("#57534E")
          .font("Helvetica-Oblique")
          .fontSize(10)
          .text(
            "No se encontraron registros para los criterios seleccionados.",
            doc.page.margins.left + 8,
            y + 12
          );
      } else {
        documento.filas.forEach((fila, rowIdx) => {
          if (y > doc.page.height - 80) {
            doc.addPage();
            y = doc.page.margins.top;
            dibujarCabeceraTabla();
          }

          if (rowIdx % 2 === 1) {
            doc
              .rect(doc.page.margins.left, y, pageWidth, 22)
              .fill("#F9F7F3");
          }

          doc.fillColor("#18181B").font("Helvetica").fontSize(8.5);
          fila.forEach((celda, colIdx) => {
            doc.text(
              String(celda ?? "-"),
              doc.page.margins.left + colIdx * colWidth + 6,
              y + 6,
              {
                width: colWidth - 12,
                ellipsis: true,
                lineBreak: false
              }
            );
          });

          doc
            .moveTo(doc.page.margins.left, y + 22)
            .lineTo(doc.page.margins.left + pageWidth, y + 22)
            .strokeColor("#E7E5E0")
            .lineWidth(0.5)
            .stroke();

          y += 22;
        });
      }

      // Pie de página RN-06
      doc
        .fillColor("#57534E")
        .font("Helvetica")
        .fontSize(8)
        .text(
          "SAMI · Iglesia Río de Vida (Río II) — Reporte operativo sin datos confidenciales de consejería (RN-06).",
          doc.page.margins.left,
          doc.page.height - 32,
          { width: pageWidth, align: "center" }
        );

      doc.end();
    });
  }
}
