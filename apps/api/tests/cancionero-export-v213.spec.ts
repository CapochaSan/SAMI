import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { RolSistema } from "@sami/contracts";
import { EstadoVinculacion } from "@sami/domain";
import { describe, expect, it } from "vitest";
import { IglesiaActivaGuard } from "../src/infrastructure/auth/iglesia-activa.guard";
import type { AuthenticatedUser } from "../src/infrastructure/auth/jwt.strategy";
import {
  CancioneroPdfBuilder,
  resolverLogoPdfPorId,
  sanitizarNombreArchivoPdf
} from "../src/infrastructure/cancionero/cancionero-pdf.builder";

function leerStreamABuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

function extraerNombresEntradasZip(zipBuffer: Buffer): string[] {
  const nombres: string[] = [];
  let pos = 0;
  while (pos + 30 <= zipBuffer.length) {
    const sig = zipBuffer.readUInt32LE(pos);
    if (sig !== 0x04034b50) break; // PK\x03\x04
    const compSize = zipBuffer.readUInt32LE(pos + 18);
    const nameLen = zipBuffer.readUInt16LE(pos + 26);
    const extraLen = zipBuffer.readUInt16LE(pos + 28);
    const name = zipBuffer.toString("utf8", pos + 30, pos + 30 + nameLen);
    nombres.push(name);
    pos += 30 + nameLen + extraLen + compSize;
  }
  return nombres;
}

describe("CancioneroPdfBuilder & Exportación Streaming — Fase 18 (v2.13.0)", () => {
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
        letraLimpia: "Celebramos tu presencia",
        letraConAcordes:
          "Intro | C | % | C/F | % |   T: 136\n| C - G/B- | Am\nCelebramos tu presencia",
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
        artista: null,
        tonalidadBase: "G",
        bpm: 72,
        compas: "4/4",
        letraLimpia: "Fiel eres Tú",
        letraConAcordes: "[G]Fiel eres [D/F#]Tú",
        formatoAcordes: "CHORDPRO" as const,
        notas: null
      }
    }
  ];

  it("formato=UNIDO genera un PDF válido (%PDF-) con portada y contenido transpuesto", async () => {
    const res = await builder.exportarSetlist({
      formato: "UNIDO",
      nombreIglesia: "Iglesia Río de Vida",
      tituloReunion: "Reunión General Domingo",
      fechaReunion: new Date("2027-01-03T10:00:00-03:00"),
      items: itemsEjemplo,
      modo: "ACORDES",
      incluirNotas: true,
      logoId: "rio_cumbre_alba"
    });

    expect(res.contentType).toBe("application/pdf");
    if (!("buffer" in res)) throw new Error("Se esperaba buffer PDF");
    expect(res.buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(res.buffer.length).toBeGreaterThan(1500);
  });

  it("formato=SEPARADOS_ZIP genera un ZIP válido (PK\\x03\\x04) con exactamente 1 PDF por canción y nombres saneados", async () => {
    const res = await builder.exportarSetlist({
      formato: "SEPARADOS_ZIP",
      nombreIglesia: "Iglesia Río de Vida",
      tituloReunion: "Reunión../Domingo",
      fechaReunion: new Date("2027-01-03T10:00:00-03:00"),
      items: itemsEjemplo,
      modo: "ACORDES",
      incluirNotas: true,
      logoId: "circular_petroleo"
    });

    expect(res.contentType).toBe("application/zip");
    expect(res.filename).not.toContain("..");
    expect(res.filename).not.toContain("/");
    if (!("stream" in res)) throw new Error("Se esperaba stream ZIP");

    const zipBuf = await leerStreamABuffer(res.stream);
    expect(zipBuf.readUInt32LE(0)).toBe(0x04034b50); // PK\x03\x04

    const entradas = extraerNombresEntradasZip(zipBuf);
    expect(entradas).toHaveLength(2);
    expect(entradas[0]).toBe("01 - Celebramos tu presencia Vivo (A).pdf");
    expect(entradas[1]).toBe("02 - Fiel (F).pdf");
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

  it("carga correctamente los 4 nuevos logos de Río de Vida en pdfkit sin errores", async () => {
    for (const logoId of [
      "rio_cumbre_alba",
      "rio_gloria_nocturna",
      "rio_aurora",
      "rio_atardecer"
    ] as const) {
      const { buffer, filename } = await builder.generarPdfIndividualCancion({
        cancion: itemsEjemplo[1]!.cancion,
        modo: "ACORDES",
        tonalidadDestino: "A",
        incluirNotas: false,
        logoId
      });
      expect(buffer.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(filename).toBe("Fiel (A).pdf");
    }
  });
});
