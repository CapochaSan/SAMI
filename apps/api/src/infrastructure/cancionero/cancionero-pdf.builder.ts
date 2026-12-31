import { BadRequestException, Injectable } from "@nestjs/common";
import {
  CANCIONERO_PDF_LOGO_IDS,
  CancioneroPdfLogoIdDto,
  FormatoAcordesDto,
  FormatoExportacionSetlistDto,
  ModoExportacionPdfDto,
  TAMANOS_FUENTE_PDF,
  TIPOGRAFIAS_PDF,
  TamanoFuentePdfDto,
  TipografiaPdfDto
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
const COLOR_TEXTO = "#111827";
const COLOR_MUTED = "#4B5563";
const COLOR_MUTED_LIGHT = "#6B7280";
const COLOR_LINEA = "#E5E7EB";
const COLOR_CAJA_NOTA_EQUIPO = "#F0F7F8";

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
const VALID_TIPOGRAFIA_SET = new Set<string>(TIPOGRAFIAS_PDF);
const VALID_TAMANO_SET = new Set<string>(TAMANOS_FUENTE_PDF);

interface PresetTipograficoArchivos {
  bodyRegular: string;
  bodyBold: string;
  monoRegular: string;
  monoBold: string;
  fallbackBodyRegular: string;
  fallbackBodyBold: string;
  fallbackMonoRegular: string;
  fallbackMonoBold: string;
  ajustePt: number;
  lineRatioAcordes: number;
  lineRatioLetra: number;
}

const PRESETS_TIPOGRAFICOS: Record<
  TipografiaPdfDto,
  PresetTipograficoArchivos
> = {
  moderna: {
    bodyRegular: "Inter-Regular.ttf",
    bodyBold: "Inter-Bold.ttf",
    monoRegular: "JetBrainsMono-Regular.ttf",
    monoBold: "JetBrainsMono-Bold.ttf",
    fallbackBodyRegular: "Helvetica",
    fallbackBodyBold: "Helvetica-Bold",
    fallbackMonoRegular: "Courier",
    fallbackMonoBold: "Courier-Bold",
    ajustePt: 0,
    lineRatioAcordes: 1.32,
    lineRatioLetra: 1.38
  },
  editorial: {
    bodyRegular: "Lora-Regular.ttf",
    bodyBold: "Lora-Bold.ttf",
    monoRegular: "JetBrainsMono-Regular.ttf",
    monoBold: "JetBrainsMono-Bold.ttf",
    fallbackBodyRegular: "Times-Roman",
    fallbackBodyBold: "Times-Bold",
    fallbackMonoRegular: "Courier",
    fallbackMonoBold: "Courier-Bold",
    ajustePt: 0,
    lineRatioAcordes: 1.32,
    lineRatioLetra: 1.42
  },
  clasica: {
    bodyRegular: "EBGaramond-Regular.ttf",
    bodyBold: "EBGaramond-Bold.ttf",
    monoRegular: "CourierPrime-Regular.ttf",
    monoBold: "CourierPrime-Bold.ttf",
    fallbackBodyRegular: "Times-Roman",
    fallbackBodyBold: "Times-Bold",
    fallbackMonoRegular: "Courier",
    fallbackMonoBold: "Courier-Bold",
    ajustePt: 0.25,
    lineRatioAcordes: 1.3,
    lineRatioLetra: 1.38
  },
  compacta: {
    bodyRegular: "RobotoCondensed-Regular.ttf",
    bodyBold: "RobotoCondensed-Bold.ttf",
    monoRegular: "JetBrainsMono-Regular.ttf",
    monoBold: "JetBrainsMono-Bold.ttf",
    fallbackBodyRegular: "Helvetica",
    fallbackBodyBold: "Helvetica-Bold",
    fallbackMonoRegular: "Courier",
    fallbackMonoBold: "Courier-Bold",
    ajustePt: -0.5,
    lineRatioAcordes: 1.2,
    lineRatioLetra: 1.26
  }
};

interface ResolvedFonts {
  body: string;
  bodyBold: string;
  mono: string;
  monoBold: string;
  preset: PresetTipograficoArchivos;
}

const FONT_FILE_CACHE = new Map<string, string | null>();

function resolverRutaFuenteLocal(filename: string): string | null {
  if (FONT_FILE_CACHE.has(filename)) {
    return FONT_FILE_CACHE.get(filename) ?? null;
  }
  const candidatos = [
    resolve(process.cwd(), "assets", "fonts", filename),
    resolve(process.cwd(), "apps", "api", "assets", "fonts", filename),
    resolve(__dirname, "..", "..", "..", "assets", "fonts", filename)
  ];
  for (const ruta of candidatos) {
    if (existsSync(ruta)) {
      FONT_FILE_CACHE.set(filename, ruta);
      return ruta;
    }
  }
  FONT_FILE_CACHE.set(filename, null);
  return null;
}

function registrarFuentesDocumento(
  doc: PDFKit.PDFDocument,
  tipografia: TipografiaPdfDto
): ResolvedFonts {
  const preset = PRESETS_TIPOGRAFICOS[tipografia];

  const reg = (alias: string, file: string, fallback: string): string => {
    const path = resolverRutaFuenteLocal(file);
    if (!path) return fallback;
    try {
      doc.registerFont(alias, path);
      return alias;
    } catch {
      return fallback;
    }
  };

  return {
    body: reg("sami-body", preset.bodyRegular, preset.fallbackBodyRegular),
    bodyBold: reg(
      "sami-body-bold",
      preset.bodyBold,
      preset.fallbackBodyBold
    ),
    mono: reg("sami-mono", preset.monoRegular, preset.fallbackMonoRegular),
    monoBold: reg(
      "sami-mono-bold",
      preset.monoBold,
      preset.fallbackMonoBold
    ),
    preset
  };
}

export function validarTipografiaPdf(raw?: string | null): TipografiaPdfDto {
  const limpio = (raw ?? "").trim().toLowerCase();
  if (!limpio) return "moderna";
  if (!VALID_TIPOGRAFIA_SET.has(limpio)) {
    throw new BadRequestException("La tipografía seleccionada no es válida.");
  }
  return limpio as TipografiaPdfDto;
}

export function validarTamanoFuentePdf(
  raw?: string | null
): TamanoFuentePdfDto {
  const limpio = (raw ?? "").trim().toUpperCase();
  if (!limpio) return "NORMAL";
  if (!VALID_TAMANO_SET.has(limpio)) {
    throw new BadRequestException(
      "El tamaño de fuente seleccionado no es válido."
    );
  }
  return limpio as TamanoFuentePdfDto;
}

export function sanitizarTextoParaPdf(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Barras de dibujo de caja / Unicode problemáticas -> "|"
    .replace(/[│┃ⅼ¦║▏▎]/g, "|")
    // Espacios no separables -> espacio ASCII normal
    .replace(/[\u00A0\u2007\u202F]/g, " ")
    // Guiones largos -> guión estándar compatible con fuentes mono
    .replace(/[\u2013\u2014]/g, "-")
    // Eliminar caracteres de control invisibles / BOM / zero-width
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, "")
    // Quitar espacios sobrantes al final de cada línea
    .replace(/[ \t]+$/gm, "")
    // Evitar saltos vacíos fantasma al final de la canción
    .trimEnd();
}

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

export interface OpcionesEstiloPdf {
  tipografia?: TipografiaPdfDto;
  tamanoFuente?: TamanoFuentePdfDto;
  ajustarUnaPagina?: boolean;
}

export interface OpcionesRenderCancionPdf extends OpcionesEstiloPdf {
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
  const txt = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Cordoba",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  }).format(fecha);
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

/**
 * Valida estrictamente `logoId` contra la whitelist cerrada (anti-Path Traversal)
 * y resuelve el Buffer raster desde `apps/api/assets/logos/` o `apps/web/public/images/`.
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
    resolve(__dirname, "..", "..", "..", "assets", "logos", baseName),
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
  const esPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const esJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return esPng || esJpeg;
}

function obtenerTamanoBasePt(
  tamanoFuente: TamanoFuentePdfDto,
  esAcordes: boolean,
  ajustePreset: number
): number {
  if (esAcordes) {
    if (tamanoFuente === "COMPACTO") return Math.max(7.5, 8.5 + ajustePreset);
    if (tamanoFuente === "GRANDE") return Math.max(8, 11 + ajustePreset);
    return Math.max(8, 9.5 + ajustePreset);
  }
  if (tamanoFuente === "COMPACTO") return Math.max(8.5, 10 + ajustePreset);
  if (tamanoFuente === "GRANDE") return Math.max(9.5, 12.5 + ajustePreset);
  return Math.max(9, 11 + ajustePreset);
}

function estamparPiesDePagina(
  doc: PDFKit.PDFDocument,
  fonts: ResolvedFonts
): void {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const lineY = doc.page.height - 36;
    const textY = doc.page.height - 28;

    doc
      .moveTo(left, lineY)
      .lineTo(left + contentW, lineY)
      .strokeColor(COLOR_LINEA)
      .lineWidth(0.6)
      .stroke();

    doc
      .font(fonts.body)
      .fontSize(7.5)
      .fillColor(COLOR_MUTED_LIGHT)
      .text("Salmos 103:1 · Generado desde SAMI Cancionero", left, textY, {
        width: contentW * 0.72,
        lineBreak: false
      });

    doc
      .font(fonts.body)
      .fontSize(7.5)
      .fillColor(COLOR_MUTED_LIGHT)
      .text(`Página ${i + 1} de ${range.count}`, left, textY, {
        width: contentW,
        align: "right",
        lineBreak: false
      });

    doc.page.margins.bottom = prevBottom;
  }
}

function convertirDocumentoABuffer(
  tipografia: TipografiaPdfDto,
  renderFn: (doc: PDFKit.PDFDocument, fonts: ResolvedFonts) => void
): Promise<Buffer> {
  return new Promise((resolvePromise, rejectPromise) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 46, bottom: 44, left: 36, right: 36 },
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
      const fonts = registrarFuentesDocumento(doc, tipografia);
      renderFn(doc, fonts);
      estamparPiesDePagina(doc, fonts);
      doc.end();
    } catch (err) {
      rejectPromise(err);
    }
  });
}

function esNotaTecnicaDuplicadaDeCuerpo(
  notas: string,
  cuerpo: string
): boolean {
  const n = notas.trim();
  if (!n) return true;
  // Evitar mostrar bloques de acordes ("Intro | C | % |") dentro de "Notas técnicas"
  if (/^intro\s*[|:]/i.test(n) && cuerpo.includes(n.slice(0, 24))) {
    return true;
  }
  return false;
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
  const acordesRaw = sanitizarTextoParaPdf(cancion.letraConAcordes ?? "");
  const letraRaw = sanitizarTextoParaPdf(cancion.letraLimpia ?? "");
  const tieneAcordes = Boolean(acordesRaw.trim());

  const formatoDetectado: FormatoAcordesDto =
    cancion.formatoAcordes === "CHORDPRO" ||
    (acordesRaw && esTextoChordPro(acordesRaw))
      ? "CHORDPRO"
      : "LINEAS";

  if (modo === "LETRA" || !tieneAcordes) {
    const soloLetra = letraRaw.trim()
      ? letraRaw
      : acordesRaw
        ? sanitizarTextoParaPdf(extraerSoloLetra(acordesRaw, formatoDetectado))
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

  let textoAcordes = acordesRaw;
  let tonalidadOriginalMostrada: string | null = null;
  const base = cancion.tonalidadBase?.trim() ?? "";
  const destino = tonalidadDestino?.trim() ?? "";

  if (base && destino && base !== destino) {
    const delta = TranspositorAcordesService.calcularDeltaSemitonos(
      base,
      destino
    );
    if (delta !== 0) {
      textoAcordes = sanitizarTextoParaPdf(
        TranspositorAcordesService.transponerTexto(textoAcordes, delta, {
          formato: formatoDetectado,
          tonalidadBase: base,
          tonalidadDestino: destino
        })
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

interface PlaceholderPaginaIndice {
  pageIndex: number;
  y: number;
  rowHeight: number;
  colX: number;
  colW: number;
  targetPage?: number;
}

@Injectable()
export class CancioneroPdfBuilder {
  public renderPortadaInstitucional(
    doc: PDFKit.PDFDocument,
    fonts: ResolvedFonts,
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

    doc.rect(0, 0, pageW, 6).fill(COLOR_PETROLEO);

    let y = 170;
    if (esBufferImagenLegiblePdfkit(opts.logoBuffer)) {
      try {
        doc.image(opts.logoBuffer, centerX - 54, y, {
          fit: [108, 108],
          align: "center",
          valign: "center"
        });
        y += 132;
      } catch {
        y += 16;
      }
    }

    doc
      .fillColor(COLOR_PETROLEO)
      .font(fonts.bodyBold)
      .fontSize(10)
      .text(opts.nombreIglesia.toUpperCase(), 50, y, {
        width: pageW - 100,
        align: "center",
        characterSpacing: 1.5
      });

    y = doc.y + 12;
    doc
      .fillColor(COLOR_TEXTO)
      .font(fonts.bodyBold)
      .fontSize(26)
      .text(opts.titulo, 50, y, {
        width: pageW - 100,
        align: "center"
      });

    y = doc.y + 10;
    if (opts.subtitulo) {
      doc
        .fillColor(COLOR_MUTED)
        .font(fonts.body)
        .fontSize(12)
        .text(opts.subtitulo, 60, y, {
          width: pageW - 120,
          align: "center"
        });
      y = doc.y + 18;
    }

    doc
      .moveTo(centerX - 52, y)
      .lineTo(centerX + 52, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1.2)
      .stroke();

    y += 18;
    doc
      .fillColor(COLOR_MUTED)
      .font(fonts.body)
      .fontSize(10.5)
      .text(`${opts.totalCanciones} canciones · ${opts.fechaTexto}`, 50, y, {
        width: pageW - 100,
        align: "center"
      });
  }

  public renderIndiceAlfabetico(
    doc: PDFKit.PDFDocument,
    fonts: ResolvedFonts,
    canciones: CancionParaPdf[]
  ): PlaceholderPaginaIndice[] {
    doc.addPage();
    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const colGap = 24;
    const colW = (contentW - colGap) / 2;
    const placeholders: PlaceholderPaginaIndice[] = [];

    doc
      .fillColor(COLOR_PETROLEO)
      .font(fonts.bodyBold)
      .fontSize(15)
      .text("Índice alfabético", left, 46);
    doc
      .moveTo(left, doc.y + 6)
      .lineTo(left + contentW, doc.y + 6)
      .strokeColor(COLOR_LINEA)
      .lineWidth(0.8)
      .stroke();

    let y = doc.y + 14;
    let col = 0;

    for (const c of canciones) {
      if (y > doc.page.height - 54) {
        if (col === 0) {
          col = 1;
          y = 76;
        } else {
          doc.addPage();
          col = 0;
          y = 50;
        }
      }
      const x = left + col * (colW + colGap);
      const tono = c.tonalidadBase ? ` (${c.tonalidadBase})` : "";
      const pageIndex = doc.bufferedPageRange().count - 1;

      doc
        .fillColor(COLOR_TEXTO)
        .font(fonts.body)
        .fontSize(9)
        .text(`${sanitizarTextoParaPdf(c.titulo)}${tono}`, x, y, {
          width: colW - 34,
          ellipsis: true,
          lineBreak: false
        });

      placeholders.push({
        pageIndex,
        y,
        rowHeight: 14,
        colX: x + colW - 32,
        colW: 32
      });

      doc
        .moveTo(x, y + 12.5)
        .lineTo(x + colW, y + 12.5)
        .strokeColor("#F1F3F5")
        .lineWidth(0.4)
        .stroke();

      y += 15;
    }

    return placeholders;
  }

  public renderOrdenDelDiaSetlist(
    doc: PDFKit.PDFDocument,
    fonts: ResolvedFonts,
    opts: {
      tituloReunion: string;
      fechaTexto: string;
      nombreIglesia: string;
      modo: ModoExportacionPdfDto;
      logoBuffer: Buffer | null;
      items: ItemSetlistParaPdf[];
    }
  ): PlaceholderPaginaIndice[] {
    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const placeholders: PlaceholderPaginaIndice[] = [];

    // Cabecera editorial limpia (logo izq + iglesia & título der)
    const topY = 48;
    const hasLogo = esBufferImagenLegiblePdfkit(opts.logoBuffer);
    if (hasLogo && opts.logoBuffer) {
      try {
        doc.image(opts.logoBuffer, left, topY + 2, {
          fit: [44, 44]
        });
      } catch {
        // continuar sin logo
      }
    }

    const textX = hasLogo ? left + 56 : left;
    const textW = hasLogo ? contentW - 56 : contentW;

    doc
      .fillColor(COLOR_PETROLEO)
      .font(fonts.bodyBold)
      .fontSize(8.5)
      .text(
        `${opts.nombreIglesia.toUpperCase()}  ·  SETLIST`,
        textX,
        topY,
        {
          width: textW,
          characterSpacing: 1.1,
          lineBreak: false
        }
      );

    doc
      .fillColor(COLOR_TEXTO)
      .font(fonts.bodyBold)
      .fontSize(22)
      .text(sanitizarTextoParaPdf(opts.tituloReunion), textX, topY + 14, {
        width: textW
      });

    const modoTxt =
      opts.modo === "ACORDES" ? "Modo Músicos (con acordes)" : "Solo letra";
    doc
      .fillColor(COLOR_MUTED)
      .font(fonts.body)
      .fontSize(10)
      .text(
        `${opts.fechaTexto} · ${opts.items.length} ${
          opts.items.length === 1 ? "canción" : "canciones"
        } · ${modoTxt}`,
        textX,
        doc.y + 3,
        { width: textW }
      );

    let y = Math.max(doc.y + 16, topY + 62);
    doc
      .moveTo(left, y)
      .lineTo(left + contentW, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1.2)
      .stroke();

    y += 22;

    // Título de tabla tipográfica (sin tarjetas)
    doc
      .fillColor(COLOR_TEXTO)
      .font(fonts.bodyBold)
      .fontSize(11)
      .text("Orden del día", left, y, { lineBreak: false });
    y += 20;

    // Columnas: # | CANCIÓN | TONO | PÁG.
    const colNumX = left;
    const colNumW = 28;
    const colPagW = 42;
    const colPagX = left + contentW - colPagW;
    const colTonoW = 92;
    const colTonoX = colPagX - colTonoW - 8;
    const colCancionX = colNumX + colNumW + 6;
    const colCancionW = colTonoX - colCancionX - 10;

    const dibujarEncabezadoTabla = (yy: number) => {
      doc
        .fillColor(COLOR_MUTED_LIGHT)
        .font(fonts.bodyBold)
        .fontSize(7.5)
        .text("#", colNumX, yy, { width: colNumW, lineBreak: false })
        .text("CANCIÓN", colCancionX, yy, {
          width: colCancionW,
          lineBreak: false
        })
        .text("TONO", colTonoX, yy, {
          width: colTonoW,
          align: "right",
          lineBreak: false
        })
        .text("PÁG.", colPagX, yy, {
          width: colPagW,
          align: "right",
          lineBreak: false
        });

      doc
        .moveTo(left, yy + 13)
        .lineTo(left + contentW, yy + 13)
        .strokeColor(COLOR_MUTED_LIGHT)
        .lineWidth(0.7)
        .stroke();

      return yy + 20;
    };

    y = dibujarEncabezadoTabla(y);

    opts.items.forEach((item, idx) => {
      const metaParts: string[] = [];
      if (item.cancion.artista?.trim()) {
        metaParts.push(sanitizarTextoParaPdf(item.cancion.artista));
      }
      if (item.cancion.bpm) metaParts.push(`${item.cancion.bpm} BPM`);
      if (item.cancion.compas?.trim()) {
        metaParts.push(sanitizarTextoParaPdf(item.cancion.compas));
      }
      const metaLinea = metaParts.join(" · ");
      const notaLinea = item.notasEquipo?.trim()
        ? sanitizarTextoParaPdf(item.notasEquipo)
        : "";

      const extraAlto = (metaLinea ? 12 : 0) + (notaLinea ? 12 : 0);
      const rowHeight = 28 + extraAlto;

      if (y + rowHeight > doc.page.height - 54) {
        doc.addPage();
        y = dibujarEncabezadoTabla(50);
      }

      const pageIndex = doc.bufferedPageRange().count - 1;
      const numStr = String(idx + 1).padStart(2, "0");

      doc
        .fillColor(COLOR_MUTED_LIGHT)
        .font(fonts.mono)
        .fontSize(9.5)
        .text(numStr, colNumX, y + 3, { width: colNumW, lineBreak: false });

      doc
        .fillColor(COLOR_TEXTO)
        .font(fonts.bodyBold)
        .fontSize(11.5)
        .text(sanitizarTextoParaPdf(item.cancion.titulo), colCancionX, y + 1, {
          width: colCancionW,
          ellipsis: true,
          lineBreak: false
        });

      let subY = y + 16;
      if (metaLinea) {
        doc
          .fillColor(COLOR_MUTED)
          .font(fonts.body)
          .fontSize(8.5)
          .text(metaLinea, colCancionX, subY, {
            width: colCancionW,
            ellipsis: true,
            lineBreak: false
          });
        subY += 12;
      }
      if (notaLinea) {
        doc
          .fillColor(COLOR_PETROLEO)
          .font(fonts.body)
          .fontSize(8.3)
          .text(`Nota: ${notaLinea}`, colCancionX, subY, {
            width: colCancionW,
            ellipsis: true,
            lineBreak: false
          });
      }

      const tono = item.tonalidadFecha ?? item.cancion.tonalidadBase;
      const orig =
        item.tonalidadFecha &&
        item.cancion.tonalidadBase &&
        item.tonalidadFecha !== item.cancion.tonalidadBase
          ? ` (orig. ${item.cancion.tonalidadBase})`
          : "";

      if (tono) {
        doc
          .fillColor(COLOR_PETROLEO)
          .font(fonts.bodyBold)
          .fontSize(9.5)
          .text(`Tono ${tono}${orig}`, colTonoX, y + 3, {
            width: colTonoW,
            align: "right",
            lineBreak: false
          });
      } else {
        doc
          .fillColor(COLOR_MUTED_LIGHT)
          .font(fonts.body)
          .fontSize(8.5)
          .text("—", colTonoX, y + 3, {
            width: colTonoW,
            align: "right",
            lineBreak: false
          });
      }

      placeholders.push({
        pageIndex,
        y: y + 3,
        rowHeight,
        colX: colPagX,
        colW: colPagW
      });

      const lineY = y + rowHeight - 4;
      doc
        .moveTo(left, lineY)
        .lineTo(left + contentW, lineY)
        .strokeColor(COLOR_LINEA)
        .lineWidth(0.5)
        .stroke();

      y += rowHeight + 4;
    });

    return placeholders;
  }

  private estamparNumerosDePaginaEnIndice(
    doc: PDFKit.PDFDocument,
    fonts: ResolvedFonts,
    placeholders: PlaceholderPaginaIndice[]
  ): void {
    for (const ph of placeholders) {
      if (!ph.targetPage) continue;
      doc.switchToPage(ph.pageIndex);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      doc
        .fillColor(COLOR_MUTED)
        .font(fonts.mono)
        .fontSize(8.5)
        .text(`p. ${ph.targetPage}`, ph.colX, ph.y, {
          width: ph.colW,
          align: "right",
          lineBreak: false
        });

      doc.page.margins.bottom = prevBottom;
    }
  }

  public renderCancion(
    doc: PDFKit.PDFDocument,
    fonts: ResolvedFonts,
    cancion: CancionParaPdf,
    opts: OpcionesRenderCancionPdf
  ): number {
    if (opts.agregarSaltoPagina) {
      doc.addPage();
    }
    const paginaInicio = doc.bufferedPageRange().count;

    const left = doc.page.margins.left;
    const contentW = doc.page.width - left - doc.page.margins.right;
    const tamanoFuente = opts.tamanoFuente ?? "NORMAL";
    const ajustarUnaPagina = opts.ajustarUnaPagina !== false;

    const {
      texto,
      esAcordes,
      tonalidadMostrada,
      tonalidadOriginalMostrada,
      formatoDetectado
    } = obtenerTextoYTonalidad(cancion, opts.modo, opts.tonalidadDestino);

    const headerY = 44;
    const hasLogo = esBufferImagenLegiblePdfkit(opts.logoBuffer);
    if (hasLogo && opts.logoBuffer) {
      try {
        doc.image(opts.logoBuffer, left + contentW - 38, headerY, {
          fit: [36, 36],
          align: "right"
        });
      } catch {
        // continuar sin logo
      }
    }

    const titleW = hasLogo ? contentW - 50 : contentW;

    doc
      .fillColor(COLOR_TEXTO)
      .font(fonts.bodyBold)
      .fontSize(17)
      .text(sanitizarTextoParaPdf(cancion.titulo), left, headerY, {
        width: titleW
      });

    const metaParts: string[] = [];
    if (cancion.artista?.trim()) {
      metaParts.push(sanitizarTextoParaPdf(cancion.artista));
    }
    if (tonalidadMostrada) {
      metaParts.push(
        tonalidadOriginalMostrada
          ? `Tono ${tonalidadMostrada} (orig. ${tonalidadOriginalMostrada})`
          : `Tono ${tonalidadMostrada}`
      );
    }
    if (cancion.bpm) metaParts.push(`${cancion.bpm} BPM`);
    if (cancion.compas?.trim()) {
      metaParts.push(sanitizarTextoParaPdf(cancion.compas));
    }

    doc
      .fillColor(COLOR_PETROLEO)
      .font(fonts.bodyBold)
      .fontSize(9.5)
      .text(
        metaParts.length > 0
          ? metaParts.join(" · ")
          : "Cancionero congregacional",
        left,
        doc.y + 2,
        { width: titleW }
      );

    let y = Math.max(doc.y + 8, headerY + 42);
    doc
      .moveTo(left, y)
      .lineTo(left + contentW, y)
      .strokeColor(COLOR_PETROLEO)
      .lineWidth(1)
      .stroke();
    y += 10;

    // Caja sutil de nota para esta fecha (setlist)
    if (opts.notasEquipo?.trim()) {
      const notaTxt = `Nota para esta fecha: ${sanitizarTextoParaPdf(opts.notasEquipo)}`;
      doc.font(fonts.body).fontSize(8.8);
      const alto = doc.heightOfString(notaTxt, { width: contentW - 18 }) + 12;
      doc
        .roundedRect(left, y, contentW, alto, 4)
        .fillAndStroke(COLOR_CAJA_NOTA_EQUIPO, "#C5E0E5");
      doc
        .fillColor("#004657")
        .font(fonts.bodyBold)
        .fontSize(8.8)
        .text(notaTxt, left + 9, y + 6, { width: contentW - 18 });
      y += alto + 8;
    }

    // Notas técnicas (solo en modo ACORDES y sin duplicar el cuerpo)
    const notasLimpias = sanitizarTextoParaPdf(cancion.notas ?? "");
    if (
      opts.incluirNotas &&
      esAcordes &&
      notasLimpias &&
      !esNotaTecnicaDuplicadaDeCuerpo(notasLimpias, texto)
    ) {
      const notaTec = `Notas técnicas: ${notasLimpias}`;
      doc.font(fonts.body).fontSize(8.3);
      const alto = doc.heightOfString(notaTec, { width: contentW - 18 }) + 10;
      doc
        .roundedRect(left, y, contentW, alto, 4)
        .fillAndStroke("#F8F9FA", COLOR_LINEA);
      doc
        .fillColor(COLOR_MUTED)
        .font(fonts.body)
        .fontSize(8.3)
        .text(notaTec, left + 9, y + 5, { width: contentW - 18 });
      y += alto + 9;
    }

    const bottomLimit = doc.page.height - 46;
    const espacioDisponible = bottomLimit - y;
    const lineasRaw = (texto || "Sin letra registrada.").split("\n");
    // Quitar líneas vacías finales para no disparar páginas fantasma
    while (lineasRaw.length > 1 && !lineasRaw[lineasRaw.length - 1]!.trim()) {
      lineasRaw.pop();
    }

    if (esAcordes) {
      let fontSize = obtenerTamanoBasePt(
        tamanoFuente,
        true,
        fonts.preset.ajustePt
      );

      // Auto-fit horizontal: medir con fuente monoespaciada negrita
      doc.font(fonts.monoBold).fontSize(fontSize);
      const maxWidth = lineasRaw.reduce(
        (max, l) => Math.max(max, doc.widthOfString(l)),
        0
      );
      if (maxWidth > contentW) {
        const escala = (contentW - 2) / maxWidth;
        fontSize = Math.max(7.5, Number((fontSize * escala).toFixed(2)));
      }

      let lineHeight = fontSize * fonts.preset.lineRatioAcordes;

      // Auto-fit vertical leve si excede por pocas líneas (evita 2 renglones huérfanos)
      const alturaNecesaria = lineasRaw.length * lineHeight;
      if (
        ajustarUnaPagina &&
        alturaNecesaria > espacioDisponible &&
        alturaNecesaria <= espacioDisponible * 1.28
      ) {
        const ratioAjuste = espacioDisponible / alturaNecesaria;
        const nuevoLH = Math.max(fontSize * 1.12, lineHeight * ratioAjuste);
        if (lineasRaw.length * nuevoLH <= espacioDisponible) {
          lineHeight = nuevoLH;
        } else {
          const reducedFs = Math.max(7.5, fontSize - 0.5);
          fontSize = reducedFs;
          lineHeight = Math.max(
            fontSize * 1.1,
            espacioDisponible / lineasRaw.length
          );
        }
      }

      doc.fontSize(fontSize);
      for (const linea of lineasRaw) {
        if (y + lineHeight > bottomLimit) {
          doc.addPage();
          y = 44;
        }
        const resaltar =
          formatoDetectado === "LINEAS" && esLineaDeAcordes(linea);
        doc
          .font(resaltar ? fonts.monoBold : fonts.mono)
          .fillColor(resaltar ? COLOR_PETROLEO : COLOR_TEXTO)
          .text(linea.length > 0 ? linea : " ", left, y, {
            width: contentW,
            lineBreak: false
          });
        y += lineHeight;
      }
    } else {
      let fontSize = obtenerTamanoBasePt(
        tamanoFuente,
        false,
        fonts.preset.ajustePt
      );
      let lineRatio = fonts.preset.lineRatioLetra;

      doc.font(fonts.body).fontSize(fontSize);
      const medirAlturaTotal = (fs: number, lr: number) => {
        doc.fontSize(fs);
        const minH = fs * lr;
        let total = 0;
        for (const l of lineasRaw) {
          if (!l.trim()) {
            total += minH * 0.65;
          } else {
            total += Math.max(
              minH,
              doc.heightOfString(l, { width: contentW }) + (lr - 1.15) * fs * 0.4
            );
          }
        }
        return total;
      };

      const altoInicial = medirAlturaTotal(fontSize, lineRatio);
      if (
        ajustarUnaPagina &&
        altoInicial > espacioDisponible &&
        altoInicial <= espacioDisponible * 1.25
      ) {
        fontSize = Math.max(8.5, fontSize - 0.5);
        lineRatio = Math.max(1.16, lineRatio - 0.12);
      }

      doc.font(fonts.body).fontSize(fontSize).fillColor(COLOR_TEXTO);
      const minLineH = fontSize * lineRatio;

      for (const linea of lineasRaw) {
        if (!linea.trim()) {
          y += minLineH * 0.6;
          continue;
        }
        const alto = Math.max(
          minLineH,
          doc.heightOfString(linea, { width: contentW })
        );
        if (y + alto > bottomLimit) {
          doc.addPage();
          y = 44;
        }
        doc.text(linea, left, y, { width: contentW });
        y += alto;
      }
    }

    return paginaInicio;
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
    tipografia?: TipografiaPdfDto | string | null;
    tamanoFuente?: TamanoFuentePdfDto | string | null;
    ajustarUnaPagina?: boolean;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const logoBuffer = resolverLogoPdfPorId(opts.logoId);
    const tipografia = validarTipografiaPdf(opts.tipografia);
    const tamanoFuente = validarTamanoFuentePdf(opts.tamanoFuente);

    const buffer = await convertirDocumentoABuffer(tipografia, (doc, fonts) => {
      this.renderCancion(doc, fonts, opts.cancion, {
        modo: opts.modo,
        tonalidadDestino: opts.tonalidadDestino,
        notasEquipo: opts.notasEquipo,
        incluirNotas: opts.incluirNotas,
        logoBuffer,
        agregarSaltoPagina: false,
        tipografia,
        tamanoFuente,
        ajustarUnaPagina: opts.ajustarUnaPagina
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
    tipografia?: TipografiaPdfDto | string | null;
    tamanoFuente?: TamanoFuentePdfDto | string | null;
    ajustarUnaPagina?: boolean;
  }): Promise<{ buffer: Buffer; filename: string }> {
    const logoBuffer = resolverLogoPdfPorId(opts.logoId);
    const tipografia = validarTipografiaPdf(opts.tipografia);
    const tamanoFuente = validarTamanoFuentePdf(opts.tamanoFuente);
    const fechaTexto = formatearFechaCordobaPdf(new Date());

    const buffer = await convertirDocumentoABuffer(tipografia, (doc, fonts) => {
      this.renderPortadaInstitucional(doc, fonts, {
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

      const placeholders =
        opts.incluirIndice && opts.canciones.length > 0
          ? this.renderIndiceAlfabetico(doc, fonts, opts.canciones)
          : [];

      opts.canciones.forEach((c, idx) => {
        const pageNum = this.renderCancion(doc, fonts, c, {
          modo: opts.modo,
          incluirNotas: opts.incluirNotas,
          logoBuffer,
          agregarSaltoPagina: true,
          tipografia,
          tamanoFuente,
          ajustarUnaPagina: opts.ajustarUnaPagina
        });
        if (placeholders[idx]) {
          placeholders[idx]!.targetPage = pageNum;
        }
      });

      if (placeholders.length > 0) {
        this.estamparNumerosDePaginaEnIndice(doc, fonts, placeholders);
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
    tipografia?: TipografiaPdfDto | string | null;
    tamanoFuente?: TamanoFuentePdfDto | string | null;
    ajustarUnaPagina?: boolean;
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
    const tipografia = validarTipografiaPdf(opts.tipografia);
    const tamanoFuente = validarTamanoFuentePdf(opts.tamanoFuente);
    const fechaTexto = formatearFechaCordobaPdf(opts.fechaReunion);
    const slugReunion = sanitizarNombreArchivoPdf(opts.tituloReunion, "Setlist");

    if (opts.formato === "UNIDO") {
      const buffer = await convertirDocumentoABuffer(
        tipografia,
        (doc, fonts) => {
          const placeholders = this.renderOrdenDelDiaSetlist(doc, fonts, {
            tituloReunion: opts.tituloReunion,
            fechaTexto,
            nombreIglesia: opts.nombreIglesia,
            modo: opts.modo,
            logoBuffer,
            items: opts.items
          });

          opts.items.forEach((item, idx) => {
            const pageNum = this.renderCancion(doc, fonts, item.cancion, {
              modo: opts.modo,
              tonalidadDestino: item.tonalidadFecha,
              notasEquipo: item.notasEquipo,
              incluirNotas: opts.incluirNotas,
              logoBuffer,
              agregarSaltoPagina: true,
              tipografia,
              tamanoFuente,
              ajustarUnaPagina: opts.ajustarUnaPagina
            });
            if (placeholders[idx]) {
              placeholders[idx]!.targetPage = pageNum;
            }
          });

          this.estamparNumerosDePaginaEnIndice(doc, fonts, placeholders);
        }
      );

      return {
        contentType: "application/pdf",
        filename: `${slugReunion} - Setlist.pdf`,
        buffer
      };
    }

    // ZipMultiplePdfExportStrategy (streaming secuencial: 1 PDF a la vez en memoria)
    const zip = new ZipStreamWriter();
    const readable = zip.getReadable();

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

          const singlePdf = await convertirDocumentoABuffer(
            tipografia,
            (doc, fonts) => {
              this.renderCancion(doc, fonts, item.cancion, {
                modo: opts.modo,
                tonalidadDestino: item.tonalidadFecha,
                notasEquipo: item.notasEquipo,
                incluirNotas: opts.incluirNotas,
                logoBuffer,
                agregarSaltoPagina: false,
                tipografia,
                tamanoFuente,
                ajustarUnaPagina: opts.ajustarUnaPagina
              });
            }
          );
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
