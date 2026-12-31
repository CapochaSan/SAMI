"use client";

import { useEffect, useRef } from "react";
import { samiWebApi } from "../api/sami-api";
import type { AppPresenciaDto } from "../contracts";

const HEARTBEAT_INTERVAL_MS = 45_000;
const VISIBILITY_DEBOUNCE_MS = 20_000;

export function usePresenceHeartbeat(
  app: AppPresenciaDto,
  enabled: boolean
): void {
  const lastSentRef = useRef(0);

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const enviar = (force = false) => {
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastSentRef.current < VISIBILITY_DEBOUNCE_MS) return;
      lastSentRef.current = now;
      void samiWebApi.enviarHeartbeat(app).catch(() => {
        // Silencioso: la presencia nunca bloquea ni muestra errores
      });
    };

    enviar(true);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        enviar(true);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        enviar(false);
      }
    };

    const handleOnline = () => {
      enviar(false);
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
    };
  }, [app, enabled]);
}
