"use client";

import { useEffect, useRef, useState } from "react";

export type ScrollDirection = "up" | "down";

interface UseScrollDirectionOptions {
  thresholdPx?: number;
  resetKey?: string;
}

export function useScrollDirection(
  options: UseScrollDirectionOptions = {}
): ScrollDirection {
  const { thresholdPx = 12, resetKey } = options;
  const [direction, setDirection] = useState<ScrollDirection>("up");
  const lastScrollYRef = useRef(0);
  const tickingRef = useRef(false);

  useEffect(() => {
    setDirection("up");
    lastScrollYRef.current =
      typeof window !== "undefined" ? window.scrollY : 0;
  }, [resetKey]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;
      window.requestAnimationFrame(() => {
        const currentY = Math.max(0, window.scrollY);
        const delta = currentY - lastScrollYRef.current;

        if (currentY < 24) {
          setDirection("up");
          lastScrollYRef.current = currentY;
        } else if (Math.abs(delta) >= thresholdPx) {
          setDirection(delta > 0 ? "down" : "up");
          lastScrollYRef.current = currentY;
        }
        tickingRef.current = false;
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, [thresholdPx]);

  return direction;
}
