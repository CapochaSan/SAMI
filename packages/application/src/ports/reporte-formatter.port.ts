import {
  FormatoReporteExportableDto,
  GraficoBarrasPdfDto,
  KpiCardPdfDto
} from "@sami/contracts";

export interface SeccionReporteExportable {
  titulo: string;
  subtitulo?: string;
  badge?: string;
  colorAcento?: string;
  logoUrl?: string | null;
  columnas: string[];
  proporcionesColumnas?: number[];
  filas: string[][];
  mensajeVacio?: string;
}

export interface DocumentoReporteExportable {
  titulo: string;
  subtitulo: string;
  nombreArchivoBase: string;
  fechaGeneracion: Date;
  columnas: string[];
  proporcionesColumnas?: number[];
  filas: string[][];
  secciones?: SeccionReporteExportable[];
  resumen: string[];
  kpiCards?: KpiCardPdfDto[];
  graficos?: GraficoBarrasPdfDto[];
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
