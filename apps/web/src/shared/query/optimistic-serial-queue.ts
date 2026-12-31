"use client";

import { useEffect, useState } from "react";

export type OptimisticSyncStatus = "idle" | "saving" | "saved";

export interface OptimisticQueueContext {
  registerId(tempId: string, realId: string): void;
  resolveId(id: string): string;
  getValue<T = unknown>(key: string): T | undefined;
  setValue<T = unknown>(key: string, value: T): void;
}

export interface EnqueueOptimisticTaskOptions<T = unknown> {
  task: (ctx: OptimisticQueueContext) => Promise<T>;
  onSuccess?: (result: T, ctx: OptimisticQueueContext) => void;
  onError?: (error: unknown, ctx: OptimisticQueueContext) => void;
  onSettledAll?: () => void;
}

interface QueueEntry {
  task: (ctx: OptimisticQueueContext) => Promise<unknown>;
  onSuccess?: (result: unknown, ctx: OptimisticQueueContext) => void;
  onError?: (error: unknown, ctx: OptimisticQueueContext) => void;
  onSettledAll?: () => void;
}

interface ScopeState {
  running: boolean;
  pendingCount: number;
  status: OptimisticSyncStatus;
  queue: QueueEntry[];
  tempIdMap: Map<string, string>;
  contextData: Map<string, unknown>;
  savedTimer: ReturnType<typeof setTimeout> | null;
  listeners: Set<() => void>;
}

/**
 * Cola FIFO serializada por ámbito para mutaciones verdaderamente optimistas (0 ms).
 * - Ejecuta operaciones en orden estricto dentro de cada `scope`.
 * - Reconcilia IDs temporales (`tmp-...`) con IDs reales antes de correr operaciones dependientes.
 * - Comparte contexto mutable por ámbito (ej. `reunionAgendaId` tras Lazy Materialization).
 * - Dispara `onSettledAll` exclusivamente cuando `pendingCount === 0` para no pisar clics en curso.
 */
export class OptimisticMutationQueue {
  private readonly scopes = new Map<string, ScopeState>();
  private readonly savedFadeMs: number;

  constructor(options?: { savedFadeMs?: number }) {
    this.savedFadeMs = options?.savedFadeMs ?? 2400;
  }

  private getOrCreateScope(scope: string): ScopeState {
    let state = this.scopes.get(scope);
    if (!state) {
      state = {
        running: false,
        pendingCount: 0,
        status: "idle",
        queue: [],
        tempIdMap: new Map(),
        contextData: new Map(),
        savedTimer: null,
        listeners: new Set()
      };
      this.scopes.set(scope, state);
    }
    return state;
  }

  private notify(state: ScopeState): void {
    for (const listener of state.listeners) {
      listener();
    }
  }

  public getStatus(scope: string): {
    pendingCount: number;
    status: OptimisticSyncStatus;
  } {
    const state = this.scopes.get(scope);
    if (!state) {
      return { pendingCount: 0, status: "idle" };
    }
    return { pendingCount: state.pendingCount, status: state.status };
  }

  public subscribe(scope: string, listener: () => void): () => void {
    const state = this.getOrCreateScope(scope);
    state.listeners.add(listener);
    return () => {
      state.listeners.delete(listener);
    };
  }

  public getResolvedId(scope: string, id: string): string {
    const state = this.scopes.get(scope);
    if (!state) return id;
    let current = id;
    const seen = new Set<string>();
    while (state.tempIdMap.has(current) && !seen.has(current)) {
      seen.add(current);
      current = state.tempIdMap.get(current)!;
    }
    return current;
  }

  public enqueue<T = unknown>(
    scope: string,
    options: EnqueueOptimisticTaskOptions<T>
  ): void {
    const state = this.getOrCreateScope(scope);
    if (state.savedTimer) {
      clearTimeout(state.savedTimer);
      state.savedTimer = null;
    }
    state.pendingCount += 1;
    state.status = "saving";
    state.queue.push({
      task: options.task as QueueEntry["task"],
      onSuccess: options.onSuccess as QueueEntry["onSuccess"],
      onError: options.onError,
      onSettledAll: options.onSettledAll
    });
    this.notify(state);

    if (!state.running) {
      void this.drain(scope, state);
    }
  }

  private async drain(scope: string, state: ScopeState): Promise<void> {
    state.running = true;

    const ctx: OptimisticQueueContext = {
      registerId: (tempId: string, realId: string) => {
        state.tempIdMap.set(tempId, realId);
      },
      resolveId: (id: string) => this.getResolvedId(scope, id),
      getValue: <T = unknown>(key: string) =>
        state.contextData.get(key) as T | undefined,
      setValue: <T = unknown>(key: string, value: T) => {
        state.contextData.set(key, value);
      }
    };

    const settledCallbacks: Array<() => void> = [];

    while (state.queue.length > 0) {
      const entry = state.queue.shift()!;
      if (entry.onSettledAll) {
        settledCallbacks.push(entry.onSettledAll);
      }

      try {
        const result = await entry.task(ctx);
        entry.onSuccess?.(result, ctx);
      } catch (err) {
        entry.onError?.(err, ctx);
      } finally {
        state.pendingCount = Math.max(0, state.pendingCount - 1);
        this.notify(state);
      }
    }

    state.running = false;
    state.status = "saved";
    this.notify(state);

    // Disparar onSettledAll únicamente cuando toda la cola quedó drenada
    if (state.pendingCount === 0 && settledCallbacks.length > 0) {
      const lastCb = settledCallbacks[settledCallbacks.length - 1]!;
      lastCb();
    }

    state.savedTimer = setTimeout(() => {
      if (state.pendingCount === 0) {
        state.status = "idle";
        state.savedTimer = null;
        this.notify(state);
      }
    }, this.savedFadeMs);
  }
}

export const samiOptimisticQueue = new OptimisticMutationQueue();

export function useOptimisticQueueStatus(scope: string): {
  pendingCount: number;
  status: OptimisticSyncStatus;
} {
  const [snap, setSnap] = useState(() => samiOptimisticQueue.getStatus(scope));

  useEffect(() => {
    setSnap(samiOptimisticQueue.getStatus(scope));
    return samiOptimisticQueue.subscribe(scope, () => {
      setSnap(samiOptimisticQueue.getStatus(scope));
    });
  }, [scope]);

  return snap;
}
