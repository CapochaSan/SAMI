import { BadRequestException, Injectable } from "@nestjs/common";
import {
  CANCIONERO_PDF_LOGO_IDS,
  CancioneroPdfLogoIdDto,
  FormatoAcordesDto,
  FormatoExportacionSetlistDto,
  ModoExportacionPdfDto
} from "@sami/contracts";
import {
  TranspositorAcordesService,
  esLineaDeAcordes,
  esTextoChordPro,
  extraerSoloLetra
} from "@sami/domain";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import PDFDocument from "pdfkit";
import { ZipStreamWriter } from "./zip-stream-writer";

const COLOR_PETROLEO = "#005A70";
const COLOR_TEXTO = "#1C1B18";
const COLOR_MUTED = "#6E6B63";
const COLOR_BORDE = "#DCD8CE";
const COLOR_CAJA = "#F7F5F0";
const COLOR_CAJA_NOTA_EQUIPO = "#E6F2F4";

const WHITELIST_LOGO_ARCHIVOS: Record<CancioneroPdfLogoIdDto, string> = {
  circular_petroleo: "logo-riodevida-circular.png",
  circular_turquesa: "logo-riodevida-circular-turquesa.png",
  circular_byn: "logo-riodevida-circular-byn.png",
  horizontal_color: "logo-riodevida-horizontal.png",
  horizontal_byn: "logo-riodevida-byn.jpg",
  blanco_isotipo: "logo-riodevida-blanco.png",
  rio_cumbre_alba: "logos/rio-cumbre-alba.jpg",
  rio_gloria_nocturna: "logos/rio-gloria-nocturna.jpeg",
  rio_aurora: "logos/rio-aurora.jpg",
  rio_atardecer: "logos/rio-atardecer.jpg"
};

const VALID_LOGO_ID_SET = new Set<string>(CANCIONERO_PDF_LOGO_IDS);

export interface CancionParaPdf {
  id: string;
  titulo: string;
  artista?: string | null;
  tonalidadBase?: string | null;
  bpm?: number | null;
  compas?: string | null;
  letraLimpia: string;
  letraConAcordes?: string | null;
  formatoAcordes: FormatoAcordesDto;
  notas?: string | null;
}

export interface ItemSetlistParaPdf {
  id: string;
  orden: number;
  tonalidadFecha?: string | null;
  notasEquipo?: string | null;
  cancion: CancionParaPdf;
}

export interface OpcionesRenderCancionPdf {
  modo: ModoExportacionPdfDto;
  tonalidadDestino?: string | null;
  notasEquipo?: string | null;
  incluirNotas: boolean;
  logoBuffer: Buffer | null;
  agregarSaltoPagina: boolean;
}

export function sanitizarNombreArchivoPdf(
  raw: string,
  fallback = "cancion"
): string {
  const limpio = String(raw ?? "")
    .replace(/\.\./g, "")
    .replace(/[\/\\:*?"<>|\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);
  return limpio.length > 0 ? limpio : fallback;
}

export function formatearFechaCordobaPdf(fecha: Date): string {
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(fecha);
}

/**
 * Valida estrictamente `logoId` contra la whitelist cerrada (anti-Path Traversal)
 * y resuelve el Buffer raster desde `apps/web/public/images/` o `apps/api/assets/logos/`.
 */
export function resolverLogoPdfPorId(logoId?: string | null): Buffer | null {
  const raw = (logoId ?? "").trim();
  const idElegido: CancioneroPdfLogoIdDto = raw
    ? (() => {
        if (
          raw.includes("/") ||
          raw.includes("\\") ||
          raw.includes("..") ||
          !VALID_LOGO_ID_SET.has(raw)
        ) {
          throw new BadRequestException(
            "El logotipo seleccionado no es válido."
          );
        }
        return raw as CancioneroPdfLogoIdDto;
      })()
    : "circular_petroleo";

  const relativo = WHITELIST_LOGO_ARCHIVOS[idElegido];
  const baseName = relativo.includes("/")
    ? relativo.split("/").pop()!
    : relativo;

  const candidatos = [
    resolve(process.cwd(), "assets", "logos", baseName),
    resolve(process.cwd(), "apps", "api", "assets", "logos", baseName),
    resolve(process.cwd(), "..", "web", "public", "images", relativo),
    resolve(process.cwd(), "apps", "web", "public", "images", relativo)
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

  return null;
}

function esBufferImagenLegiblePdfkit(buf: Buffer | null): buf is Buffer {
  if (!buf || buf.length < 4) return false;
  // PNG: 89 50 4E 47
  const esPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  // JPEG: FF D8 FF
  const esJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return esPng || esJpeg;
}

function convertirDocumentoABuffer(
  renderFn: (doc: PDFKit.PDFDocument) => void
): Promise<Buffer> {
  return new Promise((resolvePromise, rejectPromise) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: 44,
      bufferPages: true,
      info: {
        Producer: "SAMI · Cancionero Congregacional",
        Creator: "SAMI"
      }
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolvePromise(Buffer.concat(chunks)));
    doc.on("error", rejectPromise);

    try {
      renderFn(doc);
      doc.end();
    } catch (err) {
      rejectPromise(err);
    }
  });
}

function obtenerTextoYTonalidad(
  cancion: CancionParaPdf,
  modo: ModoExportacionPdfDto,
  tonalidadDestino?: string | null
): {
  texto: string;
  esAcordes: boolean;
  tonalidadMostrada: string | null;
  tonalidadOriginalMostrada: string | null;
  formatoDetectado: FormatoAcordesDto;
} {
  const tieneAcordes = Boolean(cancion.letraConAcordes?.trim());
  const formatoDetectado: FormatoAcordesDto =
    cancion.formatoAcordes === "CHORDPRO" ||
    (cancion.letraConAcordes && esTextoChordPro(cancion.letraConAcordes))
      ? "CHORDPRO"
      : "LINEAS";

  if (modo === "LETRA" || !tieneAcordes) {
    const soloLetra = cancion.letraLimpia?.trim()
      ? cancion.letraLimpia
      : cancion.letraConAcordes
        ? extraerSoloLetra(cancion.letraConAcordes, formatoDetectado)
        : "";
    return {
      texto: soloLetra,
      esAcordes: false,
      tonalidadMostrada: tonalidadDestino ?? cancion.tonalidadBase ?? null,
      tonalidadOriginalMostrada:
        tonalidadDestino &&
        cancion.tonalidadBase &&
        tonalidadDestino !== cancion.tonalidadBase
          ? cancion.tonalidadBase
          : null,
      formatoDetectado
    };
  }

  let textoAcordes = cancion.letraConAcordes ?? "";
  let tonalidadOriginalMostrada: string | null = null;
  const base = cancion.tonalidadBase?.trim() ?? "";
  const destino = tonalidadDestino?.trim() ?? "";

  if (base && destino && base !== destino) {
    const delta = TranspositorAcordesService.calcularDeltaSemitonos(
      base,
      destino
    );
    if (delta !== 0) {
      textoAcordes = TranspositorAcordesService.transponerTexto(
        textoAcordes,
        delta,
        {
          formato: formatoDetectado,
          tonalidadBase: base,
          tonalidadDestino: destino
        }
      );
      tonalidadOriginalMostrada = base;
    }
  }

  return {
    texto: textoAcordes,
    esAcordes: true,
    tonalidadMostrada: destino || base || null,
    tonalidadOriginalMostrada,
    formatoDetectado
  };
}

@Injectable()
export class CancioneroPdfBuilder {
  public renderPortadaInstitucional(
    doc: PDFKit.PDFDocument,
    opts: {
      titulo: string;
      subtitulo?: string;
      nombreIglesia: string;
      fechaTexto: string;
      totalCanciones: number;
      logoBuffer: Buffer | null;
      cita?: string;
    }
  ): void {
    const pageW = doc.page.width;
    const centerX = pageW / 2;

    // Acento superior sobrio
    doc.rect(0, 0, pageW, 10).fill(COLOR_PETROLEO);

    let y = 160;
    if (esBufferImagenLegiblePdfkit(opts.logoBuffer)) {
      try {
        doc.image(opts.logoBuffer, centerX - 58, y, {
          fit: [116, 116],
          align: "center",
          valign: "center"
        });
        y += 140;
      } catch {
        y += 20;
      }
    }

    doc
      .fillColor(COLOR_PETROLEO)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(opts.nombreIglesia.toUpperCase(), 50, y, {
        width: pageW - 100,
        align: "center",
        characterSpacing: 1.5
      });

    y += 26;
    doc
      .fillColor(COLOR_TEXTO)
      .font("Helvetica-Bold")
      .fontSize(28)
      .text(opts.titulo, 50, y, {
        width: pageW - 100,
        align: "center"
      });

    y = doc.y + 12;
    if (opts.subtitulo) {
      doc
        .fillColor(COLOR_MUTED)
        .font("Helvetica")
        .fontSize(13)
        .text(opts.subtitulo, 60, y, {
          width: pageW - 120,
          align: "center"
        });
      y = doc.y + 20;
    }

    doc
      .moveTo(centerX - 60, y)
      .lineTo(centerX + 60, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1.5)
      .stroke();

    y += 20;
    doc
      .fillColor(COLOR_TEXTO)
      .font("Helvetica")
      .fontSize(11)
      .text(`${opts.totalCanciones} canciones · ${opts.fechaTexto}`, 50, y, {
        width: pageW - 100,
        align: "center"
      });

    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica-Oblique")
      .fontSize(10)
      .text(
        opts.cita ?? "«Bendice, alma mía, a Jehová...» — Salmos 103:1",
        60,
        doc.page.height - 96,
        { width: pageW - 120, align: "center" }
      );
  }

  public renderIndiceAlfabetico(
    doc: PDFKit.PDFDocument,
    canciones: CancionParaPdf[]
  ): void {
    doc.addPage();
    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const colGap = 24;
    const colW = (contentW - colGap) / 2;

    doc
      .fillColor(COLOR_PETROLEO)
      .font("Helvetica-Bold")
      .fontSize(16)
      .text("Índice alfabético", left, 48);
    doc
      .moveTo(left, doc.y + 6)
      .lineTo(left + contentW, doc.y + 6)
      .strokeColor(COLOR_BORDE)
      .lineWidth(1)
      .stroke();

    let y = doc.y + 18;
    let col = 0;

    for (const c of canciones) {
      if (y > doc.page.height - 64) {
        if (col === 0) {
          col = 1;
          y = 92;
        } else {
          doc.addPage();
          col = 0;
          y = 56;
        }
      }
      const x = left + col * (colW + colGap);
      const tono = c.tonalidadBase ? ` (${c.tonalidadBase})` : "";
      doc
        .fillColor(COLOR_TEXTO)
        .font("Helvetica")
        .fontSize(9.5)
        .text(`${c.titulo}${tono}`, x, y, {
          width: colW,
          ellipsis: true,
          lineBreak: false
        });
      y += 16;
    }
  }

  public renderOrdenDelDiaSetlist(
    doc: PDFKit.PDFDocument,
    opts: {
      tituloReunion: string;
      fechaTexto: string;
      nombreIglesia: string;
      modo: ModoExportacionPdfDto;
      logoBuffer: Buffer | null;
      items: ItemSetlistParaPdf[];
    }
  ): void {
    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;

    doc.rect(0, 0, doc.page.width, 8).fill(COLOR_PETROLEO);

    let y = 44;
    if (esBufferImagenLegiblePdfkit(opts.logoBuffer)) {
      try {
        doc.image(opts.logoBuffer, left + contentW - 56, y - 4, {
          fit: [52, 52],
          align: "right"
        });
      } catch {
        // continuar sin logo si el archivo no se puede decodificar
      }
    }

    doc
      .fillColor(COLOR_PETROLEO)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(`${opts.nombreIglesia.toUpperCase()} · SETLIST`, left, y, {
        width: contentW - 68
      });

    doc
      .fillColor(COLOR_TEXTO)
      .font("Helvetica-Bold")
      .fontSize(22)
      .text(opts.tituloReunion, left, doc.y + 4, {
        width: contentW - 68
      });

    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica")
      .fontSize(10.5)
      .text(
        `${opts.fechaTexto} · ${opts.items.length} canciones · Modo ${
          opts.modo === "ACORDES" ? "Músicos (con acordes)" : "Solo letra"
        }`,
        left,
        doc.y + 4,
        { width: contentW - 68 }
      );

    y = Math.max(doc.y + 18, 114);
    doc
      .moveTo(left, y)
      .lineTo(left + contentW, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1.2)
      .stroke();

    y += 16;
    doc
      .fillColor(COLOR_TEXTO)
      .font("Helvetica-Bold")
      .fontSize(12)
      .text("Orden del día", left, y);
    y = doc.y + 12;

    opts.items.forEach((item, idx) => {
      if (y > doc.page.height - 90) {
        doc.addPage();
        y = 52;
      }

      const tono = item.tonalidadFecha ?? item.cancion.tonalidadBase;
      const orig =
        item.tonalidadFecha &&
        item.cancion.tonalidadBase &&
        item.tonalidadFecha !== item.cancion.tonalidadBase
          ? ` (orig. ${item.cancion.tonalidadBase})`
          : "";

      doc
        .roundedRect(left, y, contentW, item.notasEquipo ? 46 : 32, 6)
        .fillAndStroke(COLOR_CAJA, COLOR_BORDE);

      doc
        .fillColor(COLOR_PETROLEO)
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(String(idx + 1).padStart(2, "0"), left + 12, y + 10, {
          width: 24
        });

      doc
        .fillColor(COLOR_TEXTO)
        .font("Helvetica-Bold")
        .fontSize(11)
        .text(item.cancion.titulo, left + 40, y + 9, {
          width: contentW - 150,
          ellipsis: true,
          lineBreak: false
        });

      if (tono) {
        doc
          .fillColor(COLOR_PETROLEO)
          .font("Helvetica-Bold")
          .fontSize(9.5)
          .text(`Tono ${tono}${orig}`, left + contentW - 110, y + 10, {
            width: 98,
            align: "right"
          });
      }

      if (item.notasEquipo) {
        doc
          .fillColor(COLOR_MUTED)
          .font("Helvetica-Oblique")
          .fontSize(9)
          .text(item.notasEquipo, left + 40, y + 25, {
            width: contentW - 56,
            ellipsis: true,
            lineBreak: false
          });
      }

      y += item.notasEquipo ? 54 : 40;
    });

    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica-Oblique")
      .fontSize(9)
      .text(
        "Salmos 103:1 · Generado desde SAMI Cancionero",
        left,
        doc.page.height - 54,
        { width: contentW, align: "center" }
      );
  }

  public renderCancion(
    doc: PDFKit.PDFDocument,
    cancion: CancionParaPdf,
    opts: OpcionesRenderCancionPdf
  ): void {
    if (opts.agregarSaltoPagina) {
      doc.addPage();
    }

    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const {
      texto,
      esAcordes,
      tonalidadMostrada,
      tonalidadOriginalMostrada,
      formatoDetectado
    } = obtenerTextoYTonalidad(cancion, opts.modo, opts.tonalidadDestino);

    const headerY = 40;
    const hasLogo = esBufferImagenLegiblePdfkit(opts.logoBuffer);
    if (hasLogo && opts.logoBuffer) {
      try {
        doc.image(opts.logoBuffer, left + contentW - 44, headerY, {
          fit: [42, 42],
          align: "right"
        });
      } catch {
        // continuar sin logo
      }
    }

    const titleW = hasLogo ? contentW - 56 : contentW;

    doc
      .fillColor(COLOR_TEXTO)
      .font("Helvetica-Bold")
      .fontSize(18)
      .text(cancion.titulo, left, headerY, { width: titleW });

    const metaParts: string[] = [];
    if (cancion.artista) metaParts.push(cancion.artista);
    if (tonalidadMostrada) {
      metaParts.push(
        tonalidadOriginalMostrada
          ? `Tono ${tonalidadMostrada} (orig. ${tonalidadOriginalMostrada})`
          : `Tono ${tonalidadMostrada}`
      );
    }
    if (cancion.bpm) metaParts.push(`${cancion.bpm} BPM`);
    if (cancion.compas) metaParts.push(cancion.compas);

    doc
      .fillColor(COLOR_PETROLEO)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(
        metaParts.length > 0 ? metaParts.join(" · ") : "Cancionero congregacional",
        left,
        doc.y + 3,
        { width: titleW }
      );

    let y = Math.max(doc.y + 8, headerY + 46);
    doc
      .moveTo(left, y)
      .lineTo(left + contentW, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1)
      .stroke();
    y += 10;

    // Caja sutil de notas de equipo (setlist)
    if (opts.notasEquipo?.trim()) {
      const notaTxt = `Nota para esta fecha: ${opts.notasEquipo.trim()}`;
      doc.font("Helvetica").fontSize(9.2);
      const alto = doc.heightOfString(notaTxt, { width: contentW - 20 }) + 14;
      doc
        .roundedRect(left, y, contentW, alto, 5)
        .fillAndStroke(COLOR_CAJA_NOTA_EQUIPO, "#BFE0E5");
      doc
        .fillColor("#004657")
        .font("Helvetica-Bold")
        .fontSize(9.2)
        .text(notaTxt, left + 10, y + 7, { width: contentW - 20 });
      y += alto + 8;
    }

    // Caja de notas técnicas (solo en modo ACORDES)
    if (opts.incluirNotas && esAcordes && cancion.notas?.trim()) {
      const notaTec = `Notas técnicas: ${cancion.notas.trim()}`;
      doc.font("Helvetica").fontSize(8.8);
      const alto = doc.heightOfString(notaTec, { width: contentW - 20 }) + 12;
      doc
        .roundedRect(left, y, contentW, alto, 5)
        .fillAndStroke(COLOR_CAJA, COLOR_BORDE);
      doc
        .fillColor(COLOR_MUTED)
        .font("Helvetica")
        .fontSize(8.8)
        .text(notaTec, left + 10, y + 6, { width: contentW - 20 });
      y += alto + 10;
    }

    // Cuerpo principal
    const bottomLimit = doc.page.height - 52;
    const lineas = (texto || "Sin letra registrada.").split(/\r?\n/);

    if (esAcordes) {
      const lineHeight = 12.2;
      doc.fontSize(9.5);
      for (const linea of lineas) {
        if (y + lineHeight > bottomLimit) {
          doc.addPage();
          y = 44;
        }
        const resaltar =
          formatoDetectado === "LINEAS" && esLineaDeAcordes(linea);
        doc
          .font(resaltar ? "Courier-Bold" : "Courier")
          .fillColor(resaltar ? COLOR_PETROLEO : COLOR_TEXTO)
          .text(linea.length > 0 ? linea : " ", left, y, {
            width: contentW,
            lineBreak: false
          });
        y += lineHeight;
      }
    } else {
      const lineHeight = 15;
      doc.font("Helvetica").fontSize(11).fillColor(COLOR_TEXTO);
      for (const linea of lineas) {
        if (y + lineHeight > bottomLimit) {
          doc.addPage();
          y = 44;
        }
        const alto = Math.max(
          lineHeight,
          doc.heightOfString(linea.length > 0 ? linea : " ", {
            width: contentW
          })
        );
        doc.text(linea.length > 0 ? linea : " ", left, y, {
          width: contentW
        });
        y += alto;
      }
    }

    // Pie discreto
    doc
      .fillColor(COLOR_MUTED)
      .font("Helvetica-Oblique")
      .fontSize(8)
      .text("Salmos 103:1", left, doc.page.height - 34, {
        width: contentW,
        align: "right"
      });
  }

  // =========================================================================
  // Strategies de empaquetado (UNIDO vs SEPARADOS_ZIP en streaming)
  // =========================================================================

  public async generarPdfIndividualCancion(opts: {
    cancion: CancionParaPdf;
    modo: ModoExportacionPdfDto;
    tonalidadDestino?: string | null;
    notasEquipo?: string | null;
    incluirNotas: boolean;
    logoId?: string | null;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const logoBuffer = resolverLogoPdfPorId(opts.logoId);
    const buffer = await convertirDocumentoABuffer((doc) => {
      this.renderCancion(doc, opts.cancion, {
        modo: opts.modo,
        tonalidadDestino: opts.tonalidadDestino,
        notasEquipo: opts.notasEquipo,
        incluirNotas: opts.incluirNotas,
        logoBuffer,
        agregarSaltoPagina: false
      });
    });
    const tono = opts.tonalidadDestino ?? opts.cancion.tonalidadBase;
    const baseName = sanitizarNombreArchivoPdf(
      `${opts.cancion.titulo}${tono ? ` (${tono})` : ""}`
    );
    return { buffer, filename: `${baseName}.pdf` };
  }

  public async exportarCancioneroPdf(opts: {
    nombreIglesia: string;
    tituloPortada?: string;
    subtitulo?: string;
    canciones: CancionParaPdf[];
    modo: ModoExportacionPdfDto;
    incluirIndice: boolean;
    incluirNotas: boolean;
    logoId?: string | null;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const logoBuffer = resolverLogoPdfPorId(opts.logoId);
    const fechaTexto = formatearFechaCordobaPdf(new Date());

    const buffer = await convertirDocumentoABuffer((doc) => {
      this.renderPortadaInstitucional(doc, {
        titulo: opts.tituloPortada ?? "Cancionero Congregacional",
        subtitulo:
          opts.subtitulo ??
          (opts.modo === "ACORDES"
            ? "Edición para músicos (con acordes)"
            : "Edición de letras"),
        nombreIglesia: opts.nombreIglesia,
        fechaTexto,
        totalCanciones: opts.canciones.length,
        logoBuffer
      });

      if (opts.incluirIndice && opts.canciones.length > 0) {
        this.renderIndiceAlfabetico(doc, opts.canciones);
      }

      for (const c of opts.canciones) {
        this.renderCancion(doc, c, {
          modo: opts.modo,
          incluirNotas: opts.incluirNotas,
          logoBuffer,
          agregarSaltoPagina: true
        });
      }
    });

    const filename = `${sanitizarNombreArchivoPdf(`Cancionero-${opts.nombreIglesia}`)}.pdf`;
    return { buffer, filename };
  }

  public async exportarSetlist(opts: {
    formato: FormatoExportacionSetlistDto;
    nombreIglesia: string;
    tituloReunion: string;
    fechaReunion: Date;
    items: ItemSetlistParaPdf[];
    modo: ModoExportacionPdfDto;
    incluirNotas: boolean;
    logoId?: string | null;
  }): Promise<
    | {
        contentType: "application/pdf";
        filename: string;
        buffer: Buffer;
      }
    | {
        contentType: "application/zip";
        filename: string;
        stream: NodeJS.ReadableStream;
      }
  > {
    if (!opts.items || opts.items.length === 0) {
      throw new BadRequestException(
        "El setlist de esta reunión no tiene canciones para exportar."
      );
    }

    const logoBuffer = resolverLogoPdfPorId(opts.logoId);
    const fechaTexto = formatearFechaCordobaPdf(opts.fechaReunion);
    const slugReunion = sanitizarNombreArchivoPdf(opts.tituloReunion, "Setlist");

    if (opts.formato === "UNIDO") {
      // SinglePdfExportStrategy
      const buffer = await convertirDocumentoABuffer((doc) => {
        this.renderOrdenDelDiaSetlist(doc, {
          tituloReunion: opts.tituloReunion,
          fechaTexto,
          nombreIglesia: opts.nombreIglesia,
          modo: opts.modo,
          logoBuffer,
          items: opts.items
        });

        for (const item of opts.items) {
          this.renderCancion(doc, item.cancion, {
            modo: opts.modo,
            tonalidadDestino: item.tonalidadFecha,
            notasEquipo: item.notasEquipo,
            incluirNotas: opts.incluirNotas,
            logoBuffer,
            agregarSaltoPagina: true
          });
        }
      });

      return {
        contentType: "application/pdf",
        filename: `${slugReunion} - Setlist.pdf`,
        buffer
      };
    }

    // ZipMultiplePdfExportStrategy (secuencial en streaming: 1 PDF a la vez en memoria)
    const zip = new ZipStreamWriter();
    const readable = zip.getReadable();

    // Construimos los PDFs secuencialmente en micro-bucle asíncrono para no bloquear ni acumular buffers
    void (async () => {
      try {
        for (let i = 0; i < opts.items.length; i += 1) {
          const item = opts.items[i]!;
          const num = String(i + 1).padStart(2, "0");
          const tono = item.tonalidadFecha ?? item.cancion.tonalidadBase;
          const tituloLimpio = sanitizarNombreArchivoPdf(
            item.cancion.titulo,
            `Cancion-${num}`
          );
          const tonoLimpio = tono
            ? ` (${sanitizarNombreArchivoPdf(tono, "")})`
            : "";
          const entryName = `${num} - ${tituloLimpio}${tonoLimpio}.pdf`;

          const singlePdf = await convertirDocumentoABuffer((doc) => {
            this.renderCancion(doc, item.cancion, {
              modo: opts.modo,
              tonalidadDestino: item.tonalidadFecha,
              notasEquipo: item.notasEquipo,
              incluirNotas: opts.incluirNotas,
              logoBuffer,
              agregarSaltoPagina: false
            });
          });
          zip.appendFile(entryName, singlePdf, opts.fechaReunion);
        }
        zip.finalize();
      } catch (err) {
        zip.stream.destroy(err instanceof Error ? err : new Error(String(err)));
      }
    })();

    return {
      contentType: "application/zip",
      filename: `${slugReunion} - Setlist PDFs.zip`,
      stream: readable
    };
  }
}
