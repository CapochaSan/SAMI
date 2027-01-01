"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";

export interface SwipeTabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  badgeCount?: number;
  render: () => ReactNode;
}

export interface SwipeableTabPagerProps {
  tabs: SwipeTabItem[];
  activeTabId: string;
  onTabChange: (tabId: string) => void;
  /** Contenido opcional fijo arriba de la barra de pestañas (ej. resumen / controles) */
  headerSlot?: ReactNode;
  accentColor?: string;
  ariaLabel?: string;
  /** Desactivar viewport-lock cuando el pager vive embebido dentro de otro scroll (ej. DetalleMinisterio) */
  disableViewportLock?: boolean;
  /** Ocultar wrapper de headerSlot en mobile cuando los controles de cabecera viven solo en desktop */
  hideHeaderSlotOnMobile?: boolean;
  className?: string;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

const EDGE_GUARD_PX = 28;
const TRANSITION_SPEC = "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)";

export function SwipeableTabPager({
  tabs,
  activeTabId,
  onTabChange,
  headerSlot,
  accentColor,
  ariaLabel = "Pestañas",
  disableViewportLock = false,
  hideHeaderSlotOnMobile = false,
  className = ""
}: SwipeableTabPagerProps) {
  const { setPagerModeMobile } = useMobileHeader();
  const [isDesktop, setIsDesktop] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const activeIdxRef = useRef(0);
  const activeTabIdRef = useRef(activeTabId);
  const onTabChangeRef = useRef(onTabChange);
  const tabsRef = useRef(tabs);
  const prefersReducedMotionRef = useRef(false);

  activeTabIdRef.current = activeTabId;
  onTabChangeRef.current = onTabChange;
  tabsRef.current = tabs;
  prefersReducedMotionRef.current = prefersReducedMotion;

  const activeIdx = useMemo(() => {
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    return idx >= 0 ? idx : 0;
  }, [tabs, activeTabId]);
  activeIdxRef.current = activeIdx;

  const [visitedIds, setVisitedIds] = useState<Set<string>>(
    () => new Set(activeTabId ? [activeTabId] : [])
  );

  useEffect(() => {
    if (!tabs[activeIdx]) return;
    setVisitedIds((prev) => {
      if (prev.has(tabs[activeIdx]!.id)) return prev;
      const next = new Set(prev);
      next.add(tabs[activeIdx]!.id);
      return next;
    });
  }, [activeIdx, tabs]);

  useEffect(() => {
    setHasMounted(true);
    const mqDesktop = window.matchMedia("(min-width: 768px)");
    const syncDesktop = () => setIsDesktop(mqDesktop.matches);
    syncDesktop();
    mqDesktop.addEventListener("change", syncDesktop);

    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => setPrefersReducedMotion(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener("change", syncMotion);

    return () => {
      mqDesktop.removeEventListener("change", syncDesktop);
      mqMotion.removeEventListener("change", syncMotion);
    };
  }, []);

  // Registrar modo viewport-lock en el shell para evitar doble scroll vertical en mobile
  useEffect(() => {
    if (disableViewportLock) return;
    if (!hasMounted || isDesktop) {
      setPagerModeMobile(false);
      return;
    }
    setPagerModeMobile(true);
    return () => {
      setPagerModeMobile(false);
    };
  }, [hasMounted, isDesktop, disableViewportLock, setPagerModeMobile]);

  const updateIndicatorByProgress = useCallback((progress: number) => {
    const indicator = indicatorRef.current;
    const list = tabsRef.current;
    if (!indicator || list.length === 0) return;

    const clamped = Math.max(0, Math.min(list.length - 1, progress));
    const fromIdx = Math.floor(clamped);
    const toIdx = Math.min(list.length - 1, Math.ceil(clamped));
    const t = clamped - fromIdx;

    const fromBtn = tabButtonRefs.current[fromIdx];
    const toBtn = tabButtonRefs.current[toIdx];
    if (!fromBtn || !toBtn) return;

    const x = fromBtn.offsetLeft + (toBtn.offsetLeft - fromBtn.offsetLeft) * t;
    const w =
      fromBtn.offsetWidth + (toBtn.offsetWidth - fromBtn.offsetWidth) * t;

    indicator.style.transform = `translate3d(${x}px, 0, 0)`;
    indicator.style.width = `${w}px`;
    indicator.style.opacity = "1";
  }, []);

  const centerActiveTabButton = useCallback((idx: number, smooth = true) => {
    const btn = tabButtonRefs.current[idx];
    if (!btn) return;
    btn.scrollIntoView({
      behavior: smooth && !prefersReducedMotionRef.current ? "smooth" : "auto",
      inline: "center",
      block: "nearest"
    });
  }, []);

  const applyTrackPosition = useCallback((idx: number, offsetPx = 0, animate = true) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition =
      animate && !prefersReducedMotionRef.current ? TRANSITION_SPEC : "none";
    track.style.transform = `translate3d(calc(-${idx * 100}% + ${offsetPx}px), 0, 0)`;
  }, []);

  // Alinear indicador y posición del track cuando cambia activeIdx o viewport
  useIsomorphicLayoutEffect(() => {
    if (!hasMounted) return;
    updateIndicatorByProgress(activeIdx);

    if (isDesktop) return;
    applyTrackPosition(activeIdx, 0, true);
  }, [hasMounted, isDesktop, activeIdx, tabs.length, updateIndicatorByProgress, applyTrackPosition]);

  // Re-alinear en resize / rotación de pantalla
  useEffect(() => {
    if (!hasMounted) return;
    const handleResize = () => {
      updateIndicatorByProgress(activeIdxRef.current);
      if (!isDesktop) {
        applyTrackPosition(activeIdxRef.current, 0, false);
      }
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [hasMounted, isDesktop, updateIndicatorByProgress, applyTrackPosition]);

  // Gestos táctiles 1:1 con axis-lock estricto y respeto a carruseles/estantes/modales internos
  useEffect(() => {
    if (isDesktop || !hasMounted) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastDx = 0;
    let locked: "none" | "vertical" | "horizontal" | "inner" = "none";

    const resetVisualToActive = () => {
      applyTrackPosition(activeIdxRef.current, 0, true);
      updateIndicatorByProgress(activeIdxRef.current);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        locked = "inner";
        return;
      }
      const t = e.touches[0];
      if (!t) return;

      // Reservar franja derecha para EdgeSwipeDrawer
      if (t.clientX >= window.innerWidth - EDGE_GUARD_PX) {
        locked = "inner";
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target?.closest('[data-horizontal-scroll="true"], [data-no-swipe="true"]')
      ) {
        locked = "inner";
        return;
      }

      startX = t.clientX;
      startY = t.clientY;
      startTime = Date.now();
      lastDx = 0;
      locked = "none";
    };

    const onTouchMove = (e: TouchEvent) => {
      if (locked === "inner" || locked === "vertical") return;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      if (!t) return;

      const rawDx = t.clientX - startX;
      const rawDy = t.clientY - startY;
      const absDx = Math.abs(rawDx);
      const absDy = Math.abs(rawDy);

      if (locked === "none" && (absDx > 8 || absDy > 8)) {
        if (absDx > absDy * 1.25) {
          locked = "horizontal";
          setIsDragging(true);
        } else {
          locked = "vertical";
          return;
        }
      }

      if (locked !== "horizontal") return;

      if (e.cancelable) {
        e.preventDefault();
      }

      const idx = activeIdxRef.current;
      const total = tabsRef.current.length;
      const width = viewport.clientWidth || window.innerWidth || 390;

      // Resistencia suave (damping 0.25) en el primer y último slide
      const atLeftEdge = idx === 0 && rawDx > 0;
      const atRightEdge = idx === total - 1 && rawDx < 0;
      const dampedDx = atLeftEdge || atRightEdge ? rawDx * 0.25 : rawDx;

      lastDx = rawDx;
      applyTrackPosition(idx, dampedDx, false);
      updateIndicatorByProgress(idx - dampedDx / width);
    };

    const onTouchEnd = () => {
      if (locked !== "horizontal") {
        locked = "none";
        lastDx = 0;
        return;
      }

      const idx = activeIdxRef.current;
      const list = tabsRef.current;
      const width = viewport.clientWidth || window.innerWidth || 390;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = Math.abs(lastDx) / elapsed;

      let targetIdx = idx;
      const shouldAdvance =
        Math.abs(lastDx) > width * 0.22 ||
        (Math.abs(lastDx) > 36 && velocity > 0.35);

      if (shouldAdvance) {
        if (lastDx < 0 && idx < list.length - 1) {
          targetIdx = idx + 1;
        } else if (lastDx > 0 && idx > 0) {
          targetIdx = idx - 1;
        }
      }

      locked = "none";
      lastDx = 0;
      setIsDragging(false);

      if (targetIdx !== idx) {
        const nextTab = list[targetIdx];
        if (nextTab && nextTab.id !== activeTabIdRef.current) {
          applyTrackPosition(targetIdx, 0, true);
          updateIndicatorByProgress(targetIdx);
          centerActiveTabButton(targetIdx, true);
          onTabChangeRef.current(nextTab.id);
          return;
        }
      }

      resetVisualToActive();
    };

    viewport.addEventListener("touchstart", onTouchStart, { passive: true });
    viewport.addEventListener("touchmove", onTouchMove, { passive: false });
    viewport.addEventListener("touchend", onTouchEnd, { passive: true });
    viewport.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      viewport.removeEventListener("touchstart", onTouchStart);
      viewport.removeEventListener("touchmove", onTouchMove);
      viewport.removeEventListener("touchend", onTouchEnd);
      viewport.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [isDesktop, hasMounted, applyTrackPosition, updateIndicatorByProgress, centerActiveTabButton]);

  const handleTabClick = useCallback(
    (idx: number) => {
      const tab = tabs[idx];
      if (!tab) return;
      centerActiveTabButton(idx, true);
      updateIndicatorByProgress(idx);
      if (!isDesktop) {
        applyTrackPosition(idx, 0, true);
      }
      onTabChange(tab.id);
    },
    [tabs, isDesktop, onTabChange, centerActiveTabButton, updateIndicatorByProgress, applyTrackPosition]
  );

  const colorLinea = accentColor || "var(--accent)";

  const tabBar = (
    <div
      ref={tabListRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex w-full max-w-full shrink-0 touch-pan-x items-center gap-0.5 overflow-x-auto overscroll-x-contain border-b border-[var(--border)] bg-[var(--background)] px-2.5 no-scrollbar md:gap-1 md:bg-transparent md:px-0"
    >
      {tabs.map((tab, idx) => {
        const activo = idx === activeIdx;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabButtonRefs.current[idx] = el;
            }}
            type="button"
            role="tab"
            aria-selected={activo}
            onClick={() => handleTabClick(idx)}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap px-2.5 py-2.5 text-[14px] transition-colors md:gap-1.5 md:px-3.5 md:text-[15px] ${
              activo
                ? "font-semibold text-[var(--text)]"
                : "font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            {tab.icon ? (
              <span
                className={`shrink-0 ${activo ? "opacity-100" : "opacity-70"}`}
              >
                {tab.icon}
              </span>
            ) : null}
            <span>{tab.label}</span>
            {typeof tab.badgeCount === "number" ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  activo
                    ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    : "bg-[var(--surface-soft)] text-[var(--text-muted)]"
                }`}
              >
                {tab.badgeCount}
              </span>
            ) : null}
          </button>
        );
      })}
      <div
        ref={indicatorRef}
        aria-hidden="true"
        style={{
          backgroundColor: colorLinea,
          opacity: 0
        }}
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] will-change-[transform,width]"
      />
    </div>
  );

  // Desktop o SSR inicial: flujo normal sin bloqueo de altura
  if (!hasMounted || isDesktop) {
    const activeTab = tabs[activeIdx];
    return (
      <div className={`w-full min-w-0 max-w-full space-y-4 md:space-y-5 ${className}`}>
        {headerSlot ? <div>{headerSlot}</div> : null}
        {tabBar}
        <div role="tabpanel" className="w-full min-w-0">
          {activeTab ? activeTab.render() : null}
        </div>
      </div>
    );
  }

  // Mobile (< 768px): pager horizontal 1:1 con translate3d y ancho estricto 100% por slide
  return (
    <div
      className={`flex w-full min-w-0 max-w-full flex-col overflow-hidden ${
        disableViewportLock
          ? "min-h-0"
          : "h-[calc(100dvh-var(--mobile-header-h)-env(safe-area-inset-top))]"
      } ${className}`}
    >
      {headerSlot && !hideHeaderSlotOnMobile ? (
        <div className="shrink-0 bg-[var(--background)] px-3.5 pt-2.5">
          {headerSlot}
        </div>
      ) : null}

      {tabBar}

      <div
        ref={viewportRef}
        className={`relative w-full max-w-full overflow-hidden ${
          disableViewportLock ? "" : "min-h-0 flex-1"
        }`}
      >
        <div
          ref={trackRef}
          style={{
            transform: `translate3d(-${activeIdx * 100}%, 0, 0)`,
            transition: isDragging || prefersReducedMotion ? "none" : TRANSITION_SPEC
          }}
          className={`flex w-full items-start will-change-transform ${
            disableViewportLock ? "" : "h-full"
          }`}
        >
          {tabs.map((tab, idx) => {
            const isActive = idx === activeIdx;
            const shouldRender =
              Math.abs(idx - activeIdx) <= 1 || visitedIds.has(tab.id);
            const collapseInactive = disableViewportLock && !isDragging && !isActive;

            return (
              <div
                key={tab.id}
                role="tabpanel"
                aria-hidden={!isActive}
                className={`w-full min-w-full max-w-full basis-full shrink-0 min-h-0 overflow-x-hidden [touch-action:pan-y] ${
                  disableViewportLock
                    ? collapseInactive
                      ? "h-0 max-h-0 overflow-hidden"
                      : "overflow-visible"
                    : "h-full overflow-y-auto overscroll-y-contain px-3.5 pt-3 pb-[calc(92px+env(safe-area-inset-bottom))]"
                }`}
              >
                {shouldRender ? tab.render() : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
