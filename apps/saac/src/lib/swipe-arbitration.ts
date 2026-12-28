/**
 * Helper puro de arbitraje táctil para SwipeableTabPager.
 * - Ignora gestos iniciados dentro de contenedores `[data-horizontal-scroll="true"]` o `[data-no-swipe="true"]`.
 * - Ignora gestos predominantemente verticales (`|deltaX| <= |deltaY| * 1.25`).
 */
export function shouldIgnoreHorizontalSwipe(params: {
  target: EventTarget | null;
  deltaX: number;
  deltaY: number;
}): boolean {
  const { target, deltaX, deltaY } = params;
  if (target && typeof (target as Element).closest === "function") {
    const el = target as Element;
    if (
      el.closest('[data-horizontal-scroll="true"]') ||
      el.closest('[data-no-swipe="true"]')
    ) {
      return true;
    }
  }
  return Math.abs(deltaX) <= Math.abs(deltaY) * 1.25;
}
