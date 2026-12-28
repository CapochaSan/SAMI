import { describe, expect, it } from "vitest";
import { buildSeguroReport } from "../src/lib/exporters/campamento-reports-builder";
import { buildReportExcelBuffer } from "../src/lib/exporters/excel-report-exporter";
import { buildReportPdf } from "../src/lib/exporters/pdf-report-exporter";

describe("report-exporters (PDF & Excel)", () => {
  const sampleDoc = buildSeguroReport("Campa ADOS RDV 2026", {
    campamentoId: "camp-1",
    nombre: "Campa ADOS RDV 2026",
    totalAsistentes: 2,
    items: [
      {
        inscripcionId: "i1",
        personaId: "p1",
        apellido: "Pérez",
        nombre: "Juan",
        dni: "40123456",
        fechaNacimiento: "2008-05-10",
        edad: 18,
        sexo: "M",
        rol: "ACAMPANTE"
      },
      {
        inscripcionId: "i2",
        personaId: "p2",
        apellido: "Gómez",
        nombre: "Ana",
        dni: "42999888",
        fechaNacimiento: "2010-03-01",
        edad: 16,
        sexo: "F",
        rol: "ACAMPANTE"
      }
    ]
  });

  it("genera un documento PDF válido con tablas reales", () => {
    const doc = buildReportPdf(sampleDoc);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const out = doc.output("arraybuffer");
    expect(out.byteLength).toBeGreaterThan(1000);
  });

  it("genera un archivo XLSX válido con ExcelJS", async () => {
    const buffer = await buildReportExcelBuffer(sampleDoc);
    expect(buffer.byteLength).toBeGreaterThan(1000);
    // ZIP magic bytes "PK"
    const bytes = new Uint8Array(buffer);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });
});
