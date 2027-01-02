export interface DashboardWidgetConfigItem<TId extends string = string> {
  id: TId;
  visible: boolean;
  compacto?: boolean;
}

export interface WidgetOrdenadoDashboard<
  T extends DashboardWidgetConfigItem<TId>,
  TId extends string = T["id"]
> {
  widget: T;
  spanClass: "col-span-full" | "lg:col-span-6";
}

export const WIDGETS_ANCHO_COMPLETO = new Set<string>([
  "PORTADA_IGLESIA",
  "USUARIOS_EN_LINEA",
  "EMBUDO",
  "ACCESOS_RAPIDOS",
  "PLAN_LECTURA_HOY"
]);

/**
 * Devuelve todos los widgets visibles y autorizados en el ORDEN EXACTO 1:1
 * configurado en Personalizar Inicio, asignando a cada uno su span en desktop
 * (12 columnas) sin separar tiras arriba ni usar masonry/grid-flow-dense.
 */
export function resolverWidgetsOrdenadosDashboard<
  T extends DashboardWidgetConfigItem<TId>,
  TId extends string = T["id"]
>(
  widgets: readonly T[],
  estaAutorizado: (id: TId) => boolean
): Array<WidgetOrdenadoDashboard<T, TId>> {
  const resultado: Array<WidgetOrdenadoDashboard<T, TId>> = [];
  for (const w of widgets) {
    if (!w.visible || !estaAutorizado(w.id)) continue;
    resultado.push({
      widget: w,
      spanClass: WIDGETS_ANCHO_COMPLETO.has(w.id)
        ? "col-span-full"
        : "lg:col-span-6"
    });
  }
  return resultado;
}
