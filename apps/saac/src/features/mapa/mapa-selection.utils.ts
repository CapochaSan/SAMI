import type { MapElementDto } from "@/types/campamentos";

export const DRAG_THRESHOLD_PX = 4;
export const CANVAS_CLICK_SUPPRESS_MS = 250;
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
 * Indica si aún estamos dentro de la ventana de supresión de `click` sintético
 * tras un `pointerdown` / drag / resize / rotate sobre el lienzo.
 */
export function isWithinCanvasClickSuppression(
  nowMs: number,
  suppressUntilMs: number
): boolean {
  return nowMs <= suppressUntilMs;
}

/**
 * Determina si un evento `click` sobre el contenedor del lienzo debe limpiar la selección.
 * Nunca limpia si estamos dentro de la ventana de supresión post-interacción, si hubo
 * drag/pan o si el click impactó sobre un elemento interactivo (`data-map-interactive`).
 */
export function shouldClearSelectionOnCanvasClick(params: {
  nowMs?: number;
  suppressUntilMs?: number;
  didInteract?: boolean;
  didPan?: boolean;
  isDirectBackgroundClick: boolean;
  isInteractiveTarget?: boolean;
}): boolean {
  if (params.didInteract) return false;
  if (params.didPan) return false;
  if (params.isInteractiveTarget) return false;
  if (
    params.nowMs !== undefined &&
    params.suppressUntilMs !== undefined &&
    isWithinCanvasClickSuppression(params.nowMs, params.suppressUntilMs)
  ) {
    return false;
  }
  return params.isDirectBackgroundClick;
}

/**
 * Protege la selección cuando un elemento temporal (`tmp-...`) se reconcilia con su
 * ID real devuelto por el backend.
 */
export function reconcileSelectedElementId(
  currentSelectedId: string | null,
  prevElements: MapElementDto[],
  nextElements: MapElementDto[]
): string | null {
  if (!currentSelectedId) return null;
  if (nextElements.some((el) => el.id === currentSelectedId)) {
    return currentSelectedId;
  }
  if (currentSelectedId.startsWith("tmp-")) {
    const prevEl = prevElements.find((el) => el.id === currentSelectedId);
    if (prevEl) {
      const matched = nextElements.find(
        (el) =>
          el.tipo === prevEl.tipo &&
          Math.abs(el.xPct - prevEl.xPct) < 0.05 &&
          Math.abs(el.yPct - prevEl.yPct) < 0.05
      );
      if (matched) return matched.id;
    }
  }
  return null;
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
