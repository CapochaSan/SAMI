export type ReportColumnAlign = "left" | "center" | "right";
export type ReportColumnFormat = "text" | "number" | "currency" | "date";

export interface ReportColumnDef {
  key: string;
  header: string;
  width?: number;
  align?: ReportColumnAlign;
  format?: ReportColumnFormat;
}

export interface ReportKpiItem {
  label: string;
  value: string;
}

export interface ReportChartImage {
  title: string;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

export interface ReportSheetDef {
  name: string;
  title?: string;
  columns: ReportColumnDef[];
  rows: Array<Record<string, string | number | null | undefined>>;
  totalsRow?: Record<string, string | number | null | undefined>;
  kpis?: ReportKpiItem[];
  charts?: ReportChartImage[];
}

export interface StructuredReportDocument {
  fileNameBase: string;
  title: string;
  subtitle: string;
  campamentoNombre: string;
  fechaGeneracion?: Date;
  sheets: ReportSheetDef[];
  orientation?: "portrait" | "landscape";
}
