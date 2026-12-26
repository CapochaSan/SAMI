"use client";

import type { PersonaListaItemDto } from "../../shared/contracts";

export const PERSONAS_CACHE_STALE_MS = 60_000;
const LAST_STATE_KEY = "sami:personas:lastState";

export interface PersonasCacheEntry {
  items: PersonaListaItemDto[];
  usandoBusquedaDifusa: boolean;
  fetchedAt: number;
}

export interface PersonasLastState {
  queryString: string;
  scrollY: number;
  updatedAt: number;
}

const memoryCache = new Map<string, PersonasCacheEntry>();

export function getCachedPersonas(
  cacheKey: string
): { entry: PersonasCacheEntry; isFresh: boolean } | null {
  const entry = memoryCache.get(cacheKey);
  if (!entry) return null;
  const isFresh = Date.now() - entry.fetchedAt < PERSONAS_CACHE_STALE_MS;
  return { entry, isFresh };
}

export function setCachedPersonas(
  cacheKey: string,
  data: { items: PersonaListaItemDto[]; usandoBusquedaDifusa: boolean }
): void {
  memoryCache.set(cacheKey, {
    items: data.items,
    usandoBusquedaDifusa: data.usandoBusquedaDifusa,
    fetchedAt: Date.now()
  });
}

export function invalidatePersonasCache(): void {
  memoryCache.clear();
}

export function savePersonasLastState(state: {
  queryString: string;
  scrollY: number;
}): void {
  if (typeof window === "undefined") return;
  try {
    const payload: PersonasLastState = {
      queryString: state.queryString,
      scrollY: Math.max(0, Math.round(state.scrollY)),
      updatedAt: Date.now()
    };
    window.sessionStorage.setItem(LAST_STATE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

export function readPersonasLastState(): PersonasLastState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersonasLastState>;
    if (typeof parsed.queryString !== "string") return null;
    return {
      queryString: parsed.queryString,
      scrollY: typeof parsed.scrollY === "number" ? parsed.scrollY : 0,
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0
    };
  } catch {
    return null;
  }
}

export function clearPersonasLastState(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(LAST_STATE_KEY);
  } catch {
    // Ignore
  }
}
