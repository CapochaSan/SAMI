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

  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const indicatorRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);

  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<number | null>(null);
  const programmaticRef = useRef(false);
  const activeTabIdRef = useRef(activeTabId);
  const onTabChangeRef = useRef(onTabChange);
  const tabsRef = useRef(tabs);

  activeTabIdRef.current = activeTabId;
  onTabChangeRef.current = onTabChange;
  tabsRef.current = tabs;

  const activeIdx = useMemo(() => {
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    return idx >= 0 ? idx : 0;
  }, [tabs, activeTabId]);

  const [visitedIds, setVisitedIds] = useState<Set<string>>(
    () => new Set(activeTabId ? [activeTabId] : [])
  );

  // Asegurar que la pestaña activa y sus vecinas inmediatas se registren al visitar
  useEffect(() => {
    if (!tabs[activeIdx]) return;
    setVisitedIds((prev) => {
      if (prev.has(tabs[activeIdx]!.id)) return prev;
      const next = new Set(prev);
      next.add(tabs[activeIdx]!.id);
      return next;
    });
  }, [activeIdx, tabs]);

  // Detectar desktop (>= 768px) con matchMedia
  useEffect(() => {
    setHasMounted(true);
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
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
      behavior: smooth ? "smooth" : "auto",
      inline: "center",
      block: "nearest"
    });
  }, []);

  // Alinear indicador y posición del track cuando cambia activeIdx o viewport
  useIsomorphicLayoutEffect(() => {
    if (!hasMounted) return;
    updateIndicatorByProgress(activeIdx);

    if (isDesktop) return;
    const track = trackRef.current;
    if (!track || track.clientWidth === 0) return;
    const targetLeft = activeIdx * track.clientWidth;
    if (Math.abs(track.scrollLeft - targetLeft) > 4 && !programmaticRef.current) {
      programmaticRef.current = true;
      track.scrollTo({ left: targetLeft, behavior: "auto" });
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
      }, 60);
    }
  }, [hasMounted, isDesktop, activeIdx, tabs.length, updateIndicatorByProgress]);

  // Re-alinear en resize / rotación de pantalla
  useEffect(() => {
    if (!hasMounted) return;
    const handleResize = () => {
      updateIndicatorByProgress(activeIdx);
      const track = trackRef.current;
      if (!isDesktop && track && track.clientWidth > 0) {
        track.scrollTo({
          left: activeIdx * track.clientWidth,
          behavior: "auto"
        });
      }
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [hasMounted, isDesktop, activeIdx, updateIndicatorByProgress]);

  // Prevenir que el pager horizontal capture gestos verticales o de carruseles/estantes internos
  useEffect(() => {
    if (isDesktop || !hasMounted) return;
    const track = trackRef.current;
    if (!track) return;

    let startX = 0;
    let startY = 0;
    let locked: "none" | "vertical" | "horizontal" | "inner" = "none";

    const onTouchStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      startX = t.clientX;
      startY = t.clientY;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-horizontal-scroll="true"], [data-no-swipe="true"]')) {
        locked = "inner";
        track.style.overflowX = "hidden";
      } else {
        locked = "none";
        track.style.overflowX = "";
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (locked === "inner" || locked === "vertical") return;
      const t = e.touches[0];
      if (!t) return;
      const dx = Math.abs(t.clientX - startX);
      const dy = Math.abs(t.clientY - startY);
      if (locked === "none" && (dx > 8 || dy > 8)) {
        if (dx > dy * 1.25) {
          locked = "horizontal";
        } else {
          locked = "vertical";
          track.style.overflowX = "hidden";
        }
      }
    };

    const onTouchEnd = () => {
      const eraBloqueado = locked === "inner" || locked === "vertical";
      locked = "none";
      track.style.overflowX = "";
      if (eraBloqueado && track.clientWidth > 0) {
        const targetLeft = activeIdx * track.clientWidth;
        if (Math.abs(track.scrollLeft - targetLeft) > 2) {
          track.scrollTo({ left: targetLeft, behavior: "auto" });
        }
      }
    };

    track.addEventListener("touchstart", onTouchStart, { passive: true });
    track.addEventListener("touchmove", onTouchMove, { passive: true });
    track.addEventListener("touchend", onTouchEnd, { passive: true });
    track.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      track.removeEventListener("touchstart", onTouchStart);
      track.removeEventListener("touchmove", onTouchMove);
      track.removeEventListener("touchend", onTouchEnd);
      track.removeEventListener("touchcancel", onTouchEnd);
      track.style.overflowX = "";
    };
  }, [isDesktop, hasMounted, activeIdx]);

  // Escuchar scrollend nativo (cuando el navegador lo soporta) para liberar lock inmediatamente
  useEffect(() => {
    if (isDesktop || !hasMounted) return;
    const track = trackRef.current;
    if (!track) return;

    const finalizeScroll = () => {
      const width = track.clientWidth;
      if (width <= 0) return;
      const list = tabsRef.current;
      const settledIdx = Math.max(
        0,
        Math.min(list.length - 1, Math.round(track.scrollLeft / width))
      );
      updateIndicatorByProgress(settledIdx);
      if (programmaticRef.current) {
        programmaticRef.current = false;
        if (programmaticTimerRef.current) {
          window.clearTimeout(programmaticTimerRef.current);
        }
        return;
      }
      const nextTab = list[settledIdx];
      if (nextTab && nextTab.id !== activeTabIdRef.current) {
        onTabChangeRef.current(nextTab.id);
        centerActiveTabButton(settledIdx, true);
      }
    };

    track.addEventListener("scrollend", finalizeScroll);
    return () => {
      track.removeEventListener("scrollend", finalizeScroll);
    };
  }, [isDesktop, hasMounted, updateIndicatorByProgress, centerActiveTabButton]);

  useEffect(() => {
    return () => {
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  const handleTrackScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track || track.clientWidth <= 0) return;

    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!trackRef.current || trackRef.current.clientWidth <= 0) return;
        const progress =
          trackRef.current.scrollLeft / trackRef.current.clientWidth;
        updateIndicatorByProgress(progress);
      });
    }

    // Fallback debounce 100ms para Safari iOS sin scrollend
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      const el = trackRef.current;
      if (!el || el.clientWidth <= 0) return;
      const list = tabsRef.current;
      const settledIdx = Math.max(
        0,
        Math.min(list.length - 1, Math.round(el.scrollLeft / el.clientWidth))
      );
      if (programmaticRef.current) {
        programmaticRef.current = false;
        return;
      }
      const nextTab = list[settledIdx];
      if (nextTab && nextTab.id !== activeTabIdRef.current) {
        onTabChangeRef.current(nextTab.id);
        centerActiveTabButton(settledIdx, true);
      }
    }, 100);
  }, [updateIndicatorByProgress, centerActiveTabButton]);

  const handleTabClick = useCallback(
    (idx: number) => {
      const tab = tabs[idx];
      if (!tab) return;
      centerActiveTabButton(idx, true);

      if (isDesktop) {
        onTabChange(tab.id);
        return;
      }

      const track = trackRef.current;
      if (!track || track.clientWidth <= 0) {
        onTabChange(tab.id);
        return;
      }

      programmaticRef.current = true;
      onTabChange(tab.id);
      track.scrollTo({ left: idx * track.clientWidth, behavior: "smooth" });
      if (programmaticTimerRef.current) {
        window.clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = window.setTimeout(() => {
        programmaticRef.current = false;
        updateIndicatorByProgress(idx);
      }, 450);
    },
    [tabs, isDesktop, onTabChange, centerActiveTabButton, updateIndicatorByProgress]
  );

  const colorLinea = accentColor || "var(--accent)";

  const tabBar = (
    <div
      ref={tabListRef}
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex shrink-0 touch-pan-x items-center gap-0.5 overflow-x-auto overscroll-x-contain border-b border-[var(--border)] bg-[var(--background)] px-2.5 no-scrollbar md:gap-1 md:bg-transparent md:px-0"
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
      <div className={`space-y-4 md:space-y-5 ${className}`}>
        {headerSlot ? <div>{headerSlot}</div> : null}
        {tabBar}
        <div role="tabpanel">{activeTab ? activeTab.render() : null}</div>
      </div>
    );
  }

  // Mobile (< 768px): pager horizontal 1:1 con scroll vertical independiente por pestaña
  return (
    <div
      className={`flex flex-col ${
        disableViewportLock
          ? "min-h-0"
          : "h-[calc(100dvh-var(--mobile-header-h)-env(safe-area-inset-top))] overflow-hidden"
      } ${className}`}
    >
      {headerSlot && !hideHeaderSlotOnMobile ? (
        <div className="shrink-0 bg-[var(--background)] px-3.5 pt-2.5">
          {headerSlot}
        </div>
      ) : null}

      {tabBar}

      <div
        ref={trackRef}
        onScroll={handleTrackScroll}
        style={{
          WebkitOverflowScrolling: "touch",
          scrollSnapStop: "always"
        }}
        className={`flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden no-scrollbar ${
          disableViewportLock ? "overscroll-x-contain" : ""
        }`}
      >
        {tabs.map((tab, idx) => {
          const shouldRender =
            Math.abs(idx - activeIdx) <= 1 || visitedIds.has(tab.id);
          return (
            <div
              key={tab.id}
              role="tabpanel"
              aria-hidden={idx !== activeIdx}
              className={`h-full min-h-0 w-full min-w-0 shrink-0 snap-start snap-always overflow-x-hidden [touch-action:pan-y] ${
                disableViewportLock
                  ? "overflow-visible"
                  : "flex-1 overflow-y-auto overscroll-y-contain px-3.5 pt-3 pb-[calc(92px+env(safe-area-inset-bottom))]"
              }`}
            >
              {shouldRender ? tab.render() : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
