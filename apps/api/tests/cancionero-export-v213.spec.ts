import { BadRequestException, ForbiddenException } from "@nestjs/common";
import {
  RolSistema,
  TAMANOS_FUENTE_PDF,
  TIPOGRAFIAS_PDF
} from "@sami/contracts";
import { EstadoVinculacion } from "@sami/domain";
import { describe, expect, it } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import {
  CancioneroPdfBuilder,
  resolverLogoPdfPorId,
  sanitizarNombreArchivoPdf,
  sanitizarTextoParaPdf,
  validarTamanoFuentePdf,
  validarTipografiaPdf
} from "../src/infrastructure/cancionero/cancionero-pdf.builder";

function leerStreamABuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

function extraerEntradasZip(
  zipBuffer: Buffer
): Array<{ name: string; data: Buffer }> {
  const entradas: Array<{ name: string; data: Buffer }> = [];
  let pos = 0;
  while (pos + 30 <= zipBuffer.length) {
    const sig = zipBuffer.readUInt32LE(pos);
    if (sig !== 0x04034b50) break; // PK\x03\x04
    const compSize = zipBuffer.readUInt32LE(pos + 18);
    const nameLen = zipBuffer.readUInt16LE(pos + 26);
    const extraLen = zipBuffer.readUInt16LE(pos + 28);
    const name = zipBuffer.toString("utf8", pos + 30, pos + 30 + nameLen);
    const dataStart = pos + 30 + nameLen + extraLen;
    const data = zipBuffer.subarray(dataStart, dataStart + compSize);
    entradas.push({ name, data });
    pos = dataStart + compSize;
  }
  return entradas;
}

function contarPaginasPdf(pdfBuffer: Buffer): number {
  // Contar objetos reales de página (/Type /Page sin /Pages)
  const latin1 = pdfBuffer.toString("latin1");
  const matches = latin1.match(/\/Type\s*\/Page\b/g);
  return matches ? matches.length : 0;
}

describe("CancioneroPdfBuilder & Exportación Editorial — v2.13.1", () => {
  const builder = new CancioneroPdfBuilder();

  const itemsEjemplo = [
    {
      id: "i-1",
      orden: 0,
      tonalidadFecha: "A",
      notasEquipo: "Entrar suave con pad",
      cancion: {
        id: "c-1",
        titulo: "Celebramos tu presencia / Vivo",
        artista: "Río de Vida",
        tonalidadBase: "C",
        bpm: 136,
        compas: "4/4",
        letraLimpia: "Celebramos tu presencia\nPor siempre eres fiel",
        letraConAcordes:
          "Intro │ C ┃ % │ C/F │ % │   T: 136\n│ C - G/B- │ Am\nCelebramos tu presencia\nPor siempre eres fiel\n\n\n",
        formatoAcordes: "LINEAS" as const,
        notas: "Pad cálido"
      }
    },
    {
      id: "i-2",
      orden: 1,
      tonalidadFecha: "F",
      notasEquipo: null,
      cancion: {
        id: "c-2",
        titulo: "Fiel",
        artista: "Adoración",
        tonalidadBase: "G",
        bpm: 72,
        compas: "4/4",
        letraLimpia: "Fiel eres Tú",
        letraConAcordes: "[G]Fiel eres [D/F#]Tú\nPor siempre [Em]bueno",
        formatoAcordes: "CHORDPRO" as const,
        notas: null
      }
    },
    {
      id: "i-3",
      orden: 2,
      tonalidadFecha: "D",
      notasEquipo: "Subir intensidad en el coro",
      cancion: {
        id: "c-3",
        titulo: "La bondad de Dios",
        artista: "Bethel",
        tonalidadBase: "D",
        bpm: 64,
        compas: "4/4",
        letraLimpia: "Te amo Dios\nTu amor nunca me falla",
        letraConAcordes: "  D       G      D\nTe amo Dios\n  Bm      G      A\nTu amor nunca me falla",
        formatoAcordes: "LINEAS" as const,
        notas: null
      }
    }
  ];

  it("formato=UNIDO con 3 canciones cortas genera EXACTAMENTE 4 páginas (0 páginas fantasma)", async () => {
    const res = await builder.exportarSetlist({
      formato: "UNIDO",
      nombreIglesia: "Iglesia Cristiana Evangélica Río de Vida · Río II",
      tituloReunion: "Reunión de estudio y oración",
      fechaReunion: new Date("2026-12-30T20:00:00-03:00"),
      items: itemsEjemplo,
      modo: "ACORDES",
      incluirNotas: true,
      logoId: "rio_cumbre_alba",
      tipografia: "moderna",
      tamanoFuente: "NORMAL",
      ajustarUnaPagina: true
    });

    expect(res.contentType).toBe("application/pdf");
    if (!("buffer" in res)) throw new Error("Se esperaba buffer PDF");
    expect(res.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(contarPaginasPdf(res.buffer)).toBe(4);
  });

  it("formato=SEPARADOS_ZIP genera ZIP válido con exactamente 1 PDF de 1 página por canción y nombres saneados", async () => {
    const res = await builder.exportarSetlist({
      formato: "SEPARADOS_ZIP",
      nombreIglesia: "Iglesia Río de Vida",
      tituloReunion: "Reunión../Domingo",
      fechaReunion: new Date("2027-01-03T10:00:00-03:00"),
      items: itemsEjemplo,
      modo: "ACORDES",
      incluirNotas: true,
      logoId: "circular_petroleo",
      tipografia: "editorial",
      tamanoFuente: "NORMAL",
      ajustarUnaPagina: true
    });

    expect(res.contentType).toBe("application/zip");
    expect(res.filename).not.toContain("..");
    expect(res.filename).not.toContain("/");
    if (!("stream" in res)) throw new Error("Se esperaba stream ZIP");

    const zipBuf = await leerStreamABuffer(res.stream);
    expect(zipBuf.readUInt32LE(0)).toBe(0x04034b50); // PK\x03\x04

    const entradas = extraerEntradasZip(zipBuf);
    expect(entradas).toHaveLength(3);
    expect(entradas[0]!.name).toBe("01 - Celebramos tu presencia Vivo (A).pdf");
    expect(entradas[1]!.name).toBe("02 - Fiel (F).pdf");
    expect(entradas[2]!.name).toBe("03 - La bondad de Dios (D).pdf");

    for (const entrada of entradas) {
      expect(entrada.data.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(contarPaginasPdf(entrada.data)).toBe(1);
    }
  });

  it("sanitiza barras Unicode (│, ┃, ⅼ, ¦) a '|' sin generar '%' ni dejar líneas vacías finales", () => {
    const crudo = "Intro │ C ┃ D/F# ⅼ Em ¦ C │\u00A0T: 136\n\n   \n";
    expect(sanitizarTextoParaPdf(crudo)).toBe("Intro | C | D/F# | Em | C | T: 136");
    expect(sanitizarTextoParaPdf("Intro │ G │ % │ C │")).toBe(
      "Intro | G | % | C |"
    );
  });

  it("los 4 presets de tipografía y 3 tamaños generan PDFs válidos y rechaza valores fuera de whitelist", async () => {
    for (const tipografia of TIPOGRAFIAS_PDF) {
      for (const tamanoFuente of TAMANOS_FUENTE_PDF) {
        const { buffer } = await builder.generarPdfIndividualCancion({
          cancion: itemsEjemplo[0]!.cancion,
          modo: "ACORDES",
          tonalidadDestino: "A",
          incluirNotas: true,
          logoId: "circular_petroleo",
          tipografia,
          tamanoFuente,
          ajustarUnaPagina: true
        });
        expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
        expect(contarPaginasPdf(buffer)).toBe(1);
      }
    }

    expect(() => validarTipografiaPdf("comic-sans")).toThrow(
      BadRequestException
    );
    expect(() => validarTipografiaPdf("../font.ttf")).toThrow(
      BadRequestException
    );
    expect(() => validarTamanoFuentePdf("GIGANTE")).toThrow(
      BadRequestException
    );
  });

  it("rechaza con 400 BadRequestException ante logoId inválido o Path Traversal", () => {
    expect(() => resolverLogoPdfPorId("../secret.png")).toThrow(
      BadRequestException
    );
    expect(() => resolverLogoPdfPorId("logos/evil.png")).toThrow(
      BadRequestException
    );
    expect(() => resolverLogoPdfPorId("no-existe-en-whitelist")).toThrow(
      BadRequestException
    );
    expect(sanitizarNombreArchivoPdf("..//Mi:Canción?*<>|")).toBe("Mi Canción");
  });

  it("bloquea con 403 ForbiddenException a cuentas SOLO_CAMPAMENTO", () => {
    const guard = new IglesiaActivaGuard();
    const ctx: any = {
      switchToHttp: () => ({
        getRequest: () => ({
          user: {
            userId: "ext-1",
            email: "ext@saac.local",
            rol: RolSistema.SERVIDOR,
            iglesiaId: null,
            estadoVinculacion: EstadoVinculacion.SOLO_CAMPAMENTO
          } as AuthenticatedUser
        })
      })
    };
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});
