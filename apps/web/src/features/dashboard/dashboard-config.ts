import type {
  ConfiguracionDashboardDto,
  PortadaAjusteModoDto,
  WidgetDashboardIdDto
} from "../../shared/contracts";

export const PORTADA_AJUSTE_STORAGE_KEY = "sami_portada_ajuste";
export const DEFAULT_PORTADA_AJUSTE: PortadaAjusteModoDto = "blur";

const PORTADA_AJUSTE_SET = new Set<string>([
  "cover",
  "blur",
  "solid",
  "natural"
]);

export function esPortadaAjusteValido(
  valor: unknown
): valor is PortadaAjusteModoDto {
  return typeof valor === "string" && PORTADA_AJUSTE_SET.has(valor);
}

export function leerPortadaAjusteLocal(): PortadaAjusteModoDto {
  if (typeof window === "undefined") return DEFAULT_PORTADA_AJUSTE;
  try {
    const raw = window.localStorage.getItem(PORTADA_AJUSTE_STORAGE_KEY);
    return esPortadaAjusteValido(raw) ? raw : DEFAULT_PORTADA_AJUSTE;
  } catch {
    return DEFAULT_PORTADA_AJUSTE;
  }
}

export function guardarPortadaAjusteLocal(modo: PortadaAjusteModoDto): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PORTADA_AJUSTE_STORAGE_KEY, modo);
  } catch {
    // Ignorar errores de cuota / modo privado
  }
}

export function moverWidgetAlPrincipio(
  widgets: DashboardWidgetConfigItem[],
  id: WidgetDashboardIdDto
): DashboardWidgetConfigItem[] {
  const idx = widgets.findIndex((w) => w.id === id);
  if (idx <= 0) return widgets;
  const item = widgets[idx]!;
  return [item, ...widgets.slice(0, idx), ...widgets.slice(idx + 1)];
}

export function moverWidgetAlFinal(
  widgets: DashboardWidgetConfigItem[],
  id: WidgetDashboardIdDto
): DashboardWidgetConfigItem[] {
  const idx = widgets.findIndex((w) => w.id === id);
  if (idx < 0 || idx === widgets.length - 1) return widgets;
  const item = widgets[idx]!;
  return [...widgets.slice(0, idx), ...widgets.slice(idx + 1), item];
}

export interface DashboardWidgetConfigItem {
  id: WidgetDashboardIdDto;
  visible: boolean;
  compacto?: boolean;
}

export const DEFAULT_WIDGETS_DASHBOARD: DashboardWidgetConfigItem[] = [
  { id: "PORTADA_IGLESIA", visible: true, compacto: false },
  { id: "USUARIOS_EN_LINEA", visible: true, compacto: true },
  { id: "EMBUDO", visible: true, compacto: true },
  { id: "SEGUIMIENTOS", visible: true, compacto: true },
  { id: "CUMPLEANOS", visible: true, compacto: true },
  { id: "MINISTERIOS_FIJADOS", visible: true, compacto: true },
  { id: "MIS_TAREAS", visible: true, compacto: true },
  { id: "ACCESOS_RAPIDOS", visible: true, compacto: true },
  { id: "ASISTENCIA_CELULAS", visible: true, compacto: true },
  { id: "ESCUELA_BIBLICA", visible: true, compacto: true },
  { id: "PLAN_LECTURA_HOY", visible: true, compacto: true },
  { id: "MIS_LECTURAS_FAVORITOS", visible: true, compacto: true },
  { id: "ALERTAS_RECESOS", visible: true, compacto: true },
  { id: "PROXIMA_AGENDA", visible: true, compacto: true },
  { id: "SIN_SERVICIO", visible: true, compacto: true },
  { id: "NUEVOS_VISITANTES_SEMANA", visible: false, compacto: true },
  { id: "BAUTISMOS_RECIENTES", visible: false, compacto: true },
  { id: "PROXIMOS_CUMPLEANOS_MINISTERIO", visible: false, compacto: true },
  { id: "CELULAS_SIN_ENCARGADO", visible: false, compacto: true },
  { id: "ESPACIOS_RESERVADOS_HOY", visible: false, compacto: true },
  { id: "DISCIPULADO_EN_CURSO", visible: false, compacto: true },
  { id: "MIS_CLASES_ESCUELA_BIBLICA", visible: false, compacto: true },
  { id: "RESUMEN_FAMILIAS", visible: false, compacto: true },
  { id: "EQUIPOS_CON_VACANTES", visible: false, compacto: true },
  { id: "RECORDATORIOS_ACTAS_PENDIENTES", visible: false, compacto: true },
  { id: "MIS_PROXIMOS_TURNOS", visible: true, compacto: true },
  { id: "ALERTAS_AUSENCIAS", visible: true, compacto: true }
];

const DEFAULT_WIDGET_IDS = new Set<WidgetDashboardIdDto>(
  DEFAULT_WIDGETS_DASHBOARD.map((w) => w.id)
);

export interface NormalizarConfigDashboardOptions {
  esSuperAdmin?: boolean;
}

export function normalizarConfigDashboard(
  raw?: ConfiguracionDashboardDto | null,
  options?: NormalizarConfigDashboardOptions
): ConfiguracionDashboardDto {
  const esSuperAdmin = options?.esSuperAdmin === true;
  const base = raw?.widgets ?? [];
  const seen = new Set<WidgetDashboardIdDto>();

  const guardados: DashboardWidgetConfigItem[] = [];
  for (const w of base) {
    if (!DEFAULT_WIDGET_IDS.has(w.id) || seen.has(w.id)) continue;
    if (!esSuperAdmin && w.id === "USUARIOS_EN_LINEA") continue;
    seen.add(w.id);
    guardados.push({
      id: w.id,
      visible: w.visible,
      ...(w.compacto !== undefined ? { compacto: w.compacto } : {})
    });
  }

  const faltantes: DashboardWidgetConfigItem[] = [];
  for (const d of DEFAULT_WIDGETS_DASHBOARD) {
    if (seen.has(d.id)) continue;
    if (!esSuperAdmin && d.id === "USUARIOS_EN_LINEA") continue;
    faltantes.push({ ...d });
  }

  // 1) Retrocompatibilidad USUARIOS_EN_LINEA (v2.13.2): si Super-Admin no lo tenía guardado,
  //    lo agregamos sin pisar orden/visibilidad de sus widgets existentes.
  const tieneUsuariosEnLineaGuardado = seen.has("USUARIOS_EN_LINEA");
  let widgets: DashboardWidgetConfigItem[] =
    esSuperAdmin && !tieneUsuariosEnLineaGuardado
      ? [
          ...faltantes.filter((w) => w.id === "USUARIOS_EN_LINEA"),
          ...guardados,
          ...faltantes.filter((w) => w.id !== "USUARIOS_EN_LINEA")
        ]
      : [...guardados, ...faltantes];

  // 2) Promoción ÚNICA (One-Time) de PORTADA_IGLESIA (v2.14.0):
  //    - Si raw no tiene portadaPromovidaV214: true, movemos PORTADA_IGLESIA al índice 0 (visible).
  //    - Si raw YA tiene portadaPromovidaV214: true, respetamos estrictamente su posición y visibilidad.
  const yaPromovida = raw?.portadaPromovidaV214 === true;
  if (!yaPromovida) {
    const sinPortada = widgets.filter((w) => w.id !== "PORTADA_IGLESIA");
    widgets = [
      { id: "PORTADA_IGLESIA", visible: true, compacto: false },
      ...sinPortada
    ];
  }

  return {
    widgets,
    ministeriosFijadosIds: raw?.ministeriosFijadosIds ?? [],
    portadaPromovidaV214: true,
    portadaAjuste: esPortadaAjusteValido(raw?.portadaAjuste)
      ? raw.portadaAjuste
      : DEFAULT_PORTADA_AJUSTE
  };
}
