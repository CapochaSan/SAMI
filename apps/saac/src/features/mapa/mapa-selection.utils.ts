export const DRAG_THRESHOLD_PX = 3;
export const LABEL_FLIP_BOTTOM_THRESHOLD_PCT = 88;

/**
 * Determina si el puntero se desplazó lo suficiente como para considerarse un drag
 * real en lugar de un tap/click limpio.
 */
export function hasExceededDragThreshold(
  dx: number,
  dy: number,
  thresholdPx = DRAG_THRESHOLD_PX
): boolean {
  return Math.hypot(dx, dy) > thresholdPx;
}

/**
 * Determina si un evento `click` sobre el contenedor del lienzo debe limpiar la selección.
 * Nunca limpia si acaba de ocurrir una interacción (drag/resize/rotate) o si el click
 * no impactó directamente sobre el fondo vacío.
 */
export function shouldClearSelectionOnCanvasClick(params: {
  didInteract: boolean;
  isDirectBackgroundClick: boolean;
}): boolean {
  if (params.didInteract) return false;
  return params.isDirectBackgroundClick;
}

/**
 * Calcula si la etiqueta de un elemento debe renderizarse arriba (`"top"`) o abajo (`"bottom"`)
 * para evitar que se recorte contra el borde inferior del lienzo.
 */
export function computeElementLabelPlacement(
  yPct: number,
  heightPct: number,
  thresholdPct = LABEL_FLIP_BOTTOM_THRESHOLD_PCT
): "top" | "bottom" {
  return yPct + heightPct / 2 > thresholdPct ? "top" : "bottom";
}

/**
 * Calcula la distancia euclidiana entre dos puntos táctiles (pinch-to-zoom).
 */
export function pointerPairDistance(
  p1: { clientX: number; clientY: number },
  p2: { clientX: number; clientY: number }
): number {
  return Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY);
}
