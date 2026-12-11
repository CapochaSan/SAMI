import { FormatoReporteExportableDto } from "@sami/contracts";

export interface DocumentoReporteExportable {
  titulo: string;
  subtitulo: string;
  nombreArchivoBase: string;
  fechaGeneracion: Date;
  columnas: string[];
  filas: string[][];
  resumen: string[];
}

export interface ArchivoExportadoReporte {
  buffer: Uint8Array;
  contentType: string;
  filename: string;
}

export interface IReporteFormatter {
  generar(
    documento: DocumentoReporteExportable,
    formato: FormatoReporteExportableDto
  ): Promise<ArchivoExportadoReporte>;
}
