import { Injectable } from "@nestjs/common";
import {
  ArchivoExportadoReporte,
  DocumentoReporteExportable,
  IReporteFormatter,
  SeccionReporteExportable
} from "@sami/application";
import { FormatoReporteExportableDto } from "@sami/contracts";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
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

function normalizarHexColor(color?: string): string {
  if (color && /^#[0-9A-Fa-f]{6}$/.test(color.trim())) {
    return color.trim();
  }
  return "#005A70";
}

function obtenerIniciales(texto: string): string {
  const partes = texto.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "MN";
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ""}${partes[1]![0] ?? ""}`.toUpperCase();
}

/**
 * Convierte un logo PNG/JPEG en Buffer embebible por PDFKit.
 * Soporta data URIs raster (PNG/JPEG) y archivos locales seguros bajo /images/.
 */
function resolverBufferLogoPdf(logoUrl?: string | null): Buffer | null {
  if (!logoUrl || typeof logoUrl !== "string") return null;
  const limpio = logoUrl.trim();

  const matchBase64 = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i.exec(
    limpio
  );
  if (matchBase64 && matchBase64[2]) {
    try {
      return Buffer.from(matchBase64[2], "base64");
    } catch {
      return null;
    }
  }

  if (
    limpio.startsWith("/images/") &&
    !limpio.includes("..") &&
    /\.(png|jpe?g)$/i.test(limpio)
  ) {
    const candidatos = [
      resolve(process.cwd(), "..", "web", "public", limpio.slice(1)),
      resolve(process.cwd(), "apps", "web", "public", limpio.slice(1))
    ];
    for (const ruta of candidatos) {
      if (existsSync(ruta)) {
        try {
          return readFileSync(ruta);
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function calcularAnchosColumnas(
  pageWidth: number,
  numCols: number,
  proporciones?: number[]
): number[] {
  if (proporciones && proporciones.length === numCols) {
    const suma = proporciones.reduce((acc, p) => acc + p, 0);
    if (suma > 0) {
      return proporciones.map((p) => (p / suma) * pageWidth);
    }
  }
  const uniforme = pageWidth / Math.max(1, numCols);
  return Array.from({ length: Math.max(1, numCols) }, () => uniforme);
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
    return new Promise((resolvePromise, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        margin: 40,
        bufferPages: true,
        info: {
          Title: documento.titulo,
          Author: "SAMI · Iglesia Río de Vida (Río II)"
        }
      });

      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => {
        resolvePromise({
          buffer: Buffer.concat(chunks),
          contentType: "application/pdf",
          filename: `${documento.nombreArchivoBase}.pdf`
        });
      });
      doc.on("error", reject);

      const left = doc.page.margins.left;
      const pageWidth = doc.page.width - left - doc.page.margins.right;
      const bottomLimit = doc.page.height - 60;

      // Encabezado institucional "Iglesia Río de Vida (Río II)"
      doc.rect(left, 36, pageWidth, 64).fill("#005A70");

      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(16)
        .text("IGLESIA RÍO DE VIDA (RÍO II)", left + 16, 48);

      doc
        .fillColor("#D8F3F5")
        .font("Helvetica")
        .fontSize(10)
        .text(
          `SAMI · Reporte Oficial · Emitido el ${formatearFechaHora(documento.fechaGeneracion)}`,
          left + 16,
          70
        );

      // Franja de acento turquesa
      doc.rect(left, 100, pageWidth, 4).fill("#33A1A6");

      // Título y subtítulo
      doc
        .fillColor("#18181B")
        .font("Helvetica-Bold")
        .fontSize(15)
        .text(documento.titulo, left, 118);

      doc
        .fillColor("#57534E")
        .font("Helvetica")
        .fontSize(10)
        .text(documento.subtitulo, left, 138);

      let y = 160;

      // Tarjetas KPI ejecutivas (si existen)
      if (documento.kpiCards && documento.kpiCards.length > 0) {
        const cards = documento.kpiCards.slice(0, 4);
        const gap = 8;
        const cardWidth = (pageWidth - gap * (cards.length - 1)) / cards.length;
        const cardHeight = 56;

        if (y + cardHeight > bottomLimit) {
          doc.addPage();
          y = doc.page.margins.top;
        }

        cards.forEach((card, idx) => {
          const cx = left + idx * (cardWidth + gap);
          const color = normalizarHexColor(card.color);
          doc
            .roundedRect(cx, y, cardWidth, cardHeight, 6)
            .fill("#F7F5F0")
            .strokeColor("#E6E3DC")
            .lineWidth(0.6)
            .stroke();
          doc.rect(cx, y, cardWidth, 3).fill(color);

          doc
            .fillColor("#6E6B63")
            .font("Helvetica-Bold")
            .fontSize(7)
            .text(card.etiqueta.toUpperCase(), cx + 8, y + 9, {
              width: cardWidth - 16,
              ellipsis: true,
              lineBreak: false
            });

          doc
            .fillColor("#1C1B18")
            .font("Helvetica-Bold")
            .fontSize(15)
            .text(card.valor, cx + 8, y + 21, {
              width: cardWidth - 16,
              ellipsis: true,
              lineBreak: false
            });

          if (card.detalle) {
            doc
              .fillColor("#78746C")
              .font("Helvetica")
              .fontSize(7)
              .text(card.detalle, cx + 8, y + 41, {
                width: cardWidth - 16,
                ellipsis: true,
                lineBreak: false
              });
          }
        });

        y += cardHeight + 14;
      }

      // Gráficos vectoriales de barras horizontales (para toma de decisiones)
      if (documento.graficos && documento.graficos.length > 0) {
        for (const grafico of documento.graficos) {
          if (!grafico.barras || grafico.barras.length === 0) continue;
          const barras = grafico.barras.slice(0, 12);
          const rowH = 19;
          const headerH = grafico.subtitulo ? 34 : 22;
          const blockH = headerH + barras.length * rowH + 14;

          if (y + blockH > bottomLimit) {
            doc.addPage();
            y = doc.page.margins.top;
          }

          doc
            .roundedRect(left, y, pageWidth, blockH, 6)
            .fill("#FFFFFF")
            .strokeColor("#E6E3DC")
            .lineWidth(0.7)
            .stroke();

          doc
            .fillColor("#1C1B18")
            .font("Helvetica-Bold")
            .fontSize(10)
            .text(grafico.titulo, left + 12, y + 8, {
              width: pageWidth - 24
            });

          if (grafico.subtitulo) {
            doc
              .fillColor("#6E6B63")
              .font("Helvetica")
              .fontSize(8)
              .text(grafico.subtitulo, left + 12, y + 21, {
                width: pageWidth - 24
              });
          }

          const maxVal =
            grafico.maxValor && grafico.maxValor > 0
              ? grafico.maxValor
              : Math.max(1, ...barras.map((b) => b.valor));

          const labelW = 148;
          const valueW = 62;
          const trackX = left + 12 + labelW + 8;
          const trackW = Math.max(80, pageWidth - 24 - labelW - valueW - 16);
          let by = y + headerH + 4;

          for (const b of barras) {
            const pct = Math.max(0, Math.min(1, b.valor / maxVal));
            const fillW = Math.max(pct > 0 ? 4 : 0, Math.round(trackW * pct));
            const barColor = normalizarHexColor(b.color);

            doc
              .fillColor("#1C1B18")
              .font("Helvetica")
              .fontSize(8.2)
              .text(b.etiqueta, left + 12, by + 2, {
                width: labelW,
                ellipsis: true,
                lineBreak: false
              });

            doc
              .roundedRect(trackX, by + 2, trackW, 10, 4)
              .fill("#EFECE6");

            if (fillW > 0) {
              doc
                .roundedRect(trackX, by + 2, fillW, 10, 4)
                .fill(barColor);
            }

            const valorTxt =
              b.etiquetaValor ?? `${b.valor}${grafico.unidad ?? ""}`;
            doc
              .fillColor("#1C1B18")
              .font("Helvetica-Bold")
              .fontSize(8.2)
              .text(valorTxt, trackX + trackW + 8, by + 2, {
                width: valueW,
                align: "right",
                lineBreak: false
              });

            by += rowH;
          }

          y += blockH + 14;
        }
      }

      // Resumen superior
      if (documento.resumen.length > 0) {
        const alturaResumen = 18 + documento.resumen.length * 14;
        doc
          .roundedRect(left, y, pageWidth, alturaResumen, 6)
          .fill("#F7F5F0");

        doc.fillColor("#1C1B18").font("Helvetica-Bold").fontSize(9);
        let ry = y + 9;
        for (const linea of documento.resumen) {
          doc.text(`• ${linea}`, left + 12, ry, {
            width: pageWidth - 24
          });
          ry += 14;
        }
        y += alturaResumen + 16;
      }

      const dibujarTabla = (params: {
        columnas: string[];
        proporciones?: number[];
        filas: string[][];
        colorHeader: string;
        mensajeVacio?: string;
        onNewPageHeader?: () => void;
      }) => {
        const anchos = calcularAnchosColumnas(
          pageWidth,
          params.columnas.length,
          params.proporciones
        );

        const dibujarCabeceraTabla = () => {
          doc.rect(left, y, pageWidth, 24).fill(params.colorHeader);
          doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(8.5);
          let cx = left;
          params.columnas.forEach((col, i) => {
            const w = anchos[i] ?? 80;
            doc.text(col, cx + 8, y + 7, {
              width: w - 16,
              ellipsis: true,
              lineBreak: false
            });
            cx += w;
          });
          y += 24;
        };

        dibujarCabeceraTabla();

        if (params.filas.length === 0) {
          doc
            .rect(left, y, pageWidth, 28)
            .fill("#FAF8F4")
            .strokeColor("#E6E3DC")
            .lineWidth(0.5)
            .stroke();
          doc
            .fillColor("#6E6B63")
            .font("Helvetica-Oblique")
            .fontSize(9)
            .text(
              params.mensajeVacio ??
                "No se encontraron registros para los criterios seleccionados.",
              left + 10,
              y + 9,
              { width: pageWidth - 20 }
            );
          y += 28;
          return;
        }

        params.filas.forEach((fila, rowIdx) => {
          doc.font("Helvetica").fontSize(8.8);
          let maxAlturaTexto = 12;
          fila.forEach((celda, colIdx) => {
            const w = (anchos[colIdx] ?? 80) - 16;
            const h = doc.heightOfString(String(celda ?? "-"), { width: w });
            if (h > maxAlturaTexto) maxAlturaTexto = h;
          });
          const rowHeight = Math.max(24, Math.ceil(maxAlturaTexto) + 12);

          if (y + rowHeight > bottomLimit) {
            doc.addPage();
            y = doc.page.margins.top;
            if (params.onNewPageHeader) {
              params.onNewPageHeader();
            }
            dibujarCabeceraTabla();
          }

          if (rowIdx % 2 === 1) {
            doc.rect(left, y, pageWidth, rowHeight).fill("#FAF8F4");
          }

          doc.fillColor("#1C1B18").font("Helvetica").fontSize(8.8);
          let cx = left;
          fila.forEach((celda, colIdx) => {
            const w = anchos[colIdx] ?? 80;
            doc.text(String(celda ?? "-"), cx + 8, y + 6, {
              width: w - 16
            });
            cx += w;
          });

          doc
            .moveTo(left, y + rowHeight)
            .lineTo(left + pageWidth, y + rowHeight)
            .strokeColor("#E6E3DC")
            .lineWidth(0.5)
            .stroke();

          y += rowHeight;
        });
      };

      const dibujarCabeceraSeccion = (seccion: SeccionReporteExportable) => {
        const acento = normalizarHexColor(seccion.colorAcento);
        const headerHeight = 46;

        // Franja superior de color del ministerio
        doc.rect(left, y, pageWidth, 4).fill(acento);
        // Contenedor suave de cabecera de sección
        doc
          .rect(left, y + 4, pageWidth, headerHeight - 4)
          .fill("#F7F5F0");

        // Logo (PNG/JPG embebido) o Monograma con el color del ministerio
        const logoBuffer = resolverBufferLogoPdf(seccion.logoUrl);
        const boxX = left + 10;
        const boxY = y + 9;
        const boxSize = 30;

        if (logoBuffer) {
          try {
            doc.save();
            doc.roundedRect(boxX, boxY, boxSize, boxSize, 6).clip();
            doc.image(logoBuffer, boxX, boxY, {
              fit: [boxSize, boxSize],
              align: "center",
              valign: "center"
            });
            doc.restore();
            doc
              .roundedRect(boxX, boxY, boxSize, boxSize, 6)
              .strokeColor("#E6E3DC")
              .lineWidth(0.6)
              .stroke();
          } catch {
            doc.roundedRect(boxX, boxY, boxSize, boxSize, 6).fill(acento);
            doc
              .fillColor("#FFFFFF")
              .font("Helvetica-Bold")
              .fontSize(10)
              .text(obtenerIniciales(seccion.titulo), boxX, boxY + 9, {
                width: boxSize,
                align: "center"
              });
          }
        } else {
          doc.roundedRect(boxX, boxY, boxSize, boxSize, 6).fill(acento);
          doc
            .fillColor("#FFFFFF")
            .font("Helvetica-Bold")
            .fontSize(10)
            .text(obtenerIniciales(seccion.titulo), boxX, boxY + 9, {
              width: boxSize,
              align: "center"
            });
        }

        // Título y subtítulo del ministerio
        const textX = boxX + boxSize + 10;
        doc
          .fillColor("#1C1B18")
          .font("Helvetica-Bold")
          .fontSize(11.5)
          .text(seccion.titulo, textX, y + 10, {
            width: pageWidth - 170,
            ellipsis: true,
            lineBreak: false
          });

        if (seccion.subtitulo) {
          doc
            .fillColor("#6E6B63")
            .font("Helvetica")
            .fontSize(8.5)
            .text(seccion.subtitulo, textX, y + 26, {
              width: pageWidth - 170,
              ellipsis: true,
              lineBreak: false
            });
        }

        // Badge a la derecha (Ministerio Sensible / Área de Apoyo)
        if (seccion.badge) {
          const esSensible = seccion.badge.toLowerCase().includes("sensible");
          const badgeWidth = 104;
          const badgeX = left + pageWidth - badgeWidth - 10;
          const badgeY = y + 15;
          doc
            .roundedRect(badgeX, badgeY, badgeWidth, 18, 9)
            .fill(esSensible ? "#FDECEC" : "#E6F2F4");
          doc
            .fillColor(esSensible ? "#B91C1C" : "#005A70")
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .text(seccion.badge, badgeX, badgeY + 5, {
              width: badgeWidth,
              align: "center"
            });
        }

        y += headerHeight;
      };

      if (documento.secciones && documento.secciones.length > 0) {
        documento.secciones.forEach((seccion) => {
          const acento = normalizarHexColor(seccion.colorAcento);
          // Evitar dejar el encabezado de un ministerio huérfano al final de una hoja
          if (y + 105 > bottomLimit) {
            doc.addPage();
            y = doc.page.margins.top;
          }

          dibujarCabeceraSeccion(seccion);

          dibujarTabla({
            columnas: seccion.columnas,
            proporciones: seccion.proporcionesColumnas,
            filas: seccion.filas,
            colorHeader: acento,
            mensajeVacio: seccion.mensajeVacio,
            onNewPageHeader: () => {
              doc
                .fillColor(acento)
                .font("Helvetica-Bold")
                .fontSize(10)
                .text(`${seccion.titulo} (continuación)`, left, y);
              y += 16;
            }
          });

          y += 18;
        });
      } else {
        dibujarTabla({
          columnas: documento.columnas,
          proporciones: documento.proporcionesColumnas,
          filas: documento.filas,
          colorHeader: "#005A70"
        });
      }

      // Pie de página en todas las páginas
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i += 1) {
        doc.switchToPage(i);
        doc
          .fillColor("#6E6B63")
          .font("Helvetica")
          .fontSize(7.8)
          .text(
            `SAMI · Iglesia Río de Vida (Río II) — Reporte operativo sin datos confidenciales (RN-06) · Página ${i + 1} de ${range.count}`,
            left,
            doc.page.height - 32,
            { width: pageWidth, align: "center" }
          );
      }

      doc.end();
    });
  }
}
