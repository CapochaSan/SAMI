import type { QueryClient, QueryKey } from "@tanstack/react-query";

export interface OptimisticMutationOptions<TData, TResult = unknown> {
  queryClient: QueryClient;
  queryKey: QueryKey;
  /** Pure transform producing the optimistic next snapshot. */
  updater: (previous: TData) => TData;
  /** Network (or offline-queue) execution. */
  mutationFn: () => Promise<TResult>;
  /** Optional rollback callback for error notification. */
  onError?: (error: unknown) => void;
  /** Optional success callback. */
  onSuccess?: (result: TResult) => void;
  /** Whether to invalidate the query once all queued mutations for this key settle. Defaults to true. */
  invalidateOnSettle?: boolean;
}

/**
 * Serializes rapid optimistic updates per query key while updating the React Query
 * cache synchronously (zero perceived delay). On error, rolls back to the snapshot
 * taken before the failed mutation and invokes `onError`.
 */
const keyQueues = new Map<string, Promise<unknown>>();
const pendingCounts = new Map<string, number>();

function serializeKey(queryKey: QueryKey): string {
  return JSON.stringify(queryKey);
}

export function runOptimisticMutation<TData, TResult = unknown>(
  options: OptimisticMutationOptions<TData, TResult>
): Promise<TResult> {
  const {
    queryClient,
    queryKey,
    updater,
    mutationFn,
    onError,
    onSuccess,
    invalidateOnSettle = true
  } = options;

  const queueId = serializeKey(queryKey);

  // Apply optimistic cache update synchronously so the UI responds immediately
  void queryClient.cancelQueries({ queryKey });
  const snapshotBefore = queryClient.getQueryData<TData>(queryKey);
  if (snapshotBefore !== undefined) {
    queryClient.setQueryData<TData>(queryKey, updater(snapshotBefore));
  }

  pendingCounts.set(queueId, (pendingCounts.get(queueId) ?? 0) + 1);

  const prev = keyQueues.get(queueId) ?? Promise.resolve();
  const next = prev
    .catch(() => undefined)
    .then(async () => {
      try {
        const result = await mutationFn();
        onSuccess?.(result);
        return result;
      } catch (err) {
        if (snapshotBefore !== undefined) {
          queryClient.setQueryData<TData>(queryKey, snapshotBefore);
        }
        onError?.(err);
        throw err;
      } finally {
        const remaining = (pendingCounts.get(queueId) ?? 1) - 1;
        if (remaining <= 0) {
          pendingCounts.delete(queueId);
          keyQueues.delete(queueId);
          if (invalidateOnSettle) {
            void queryClient.invalidateQueries({ queryKey });
          }
        } else {
          pendingCounts.set(queueId, remaining);
        }
      }
    });

  keyQueues.set(queueId, next);
  return next;
}

const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Applies an optimistic cache update immediately and debounces the persistence
 * call so rapid successive edits (e.g., typing hito labels) send one request.
 */
export function runDebouncedOptimisticMutation<TData>(
  options: Omit<OptimisticMutationOptions<TData, unknown>, "invalidateOnSettle"> & {
    debounceMs?: number;
  }
): void {
  const {
    queryClient,
    queryKey,
    updater,
    mutationFn,
    onError,
    onSuccess,
    debounceMs = 300
  } = options;

  const queueId = `debounced:${serializeKey(queryKey)}`;
  const prevTimer = debounceTimers.get(queueId);
  if (prevTimer) {
    clearTimeout(prevTimer);
  }

  void queryClient.cancelQueries({ queryKey });
  const snapshotBefore = queryClient.getQueryData<TData>(queryKey);
  if (snapshotBefore !== undefined) {
    queryClient.setQueryData<TData>(queryKey, updater(snapshotBefore));
  }

  const timer = setTimeout(() => {
    debounceTimers.delete(queueId);
    void mutationFn()
      .then((res) => {
        onSuccess?.(res);
      })
      .catch((err) => {
        if (snapshotBefore !== undefined) {
          queryClient.setQueryData<TData>(queryKey, snapshotBefore);
        }
        onError?.(err);
      });
  }, debounceMs);

  debounceTimers.set(queueId, timer);
}

export function __resetOptimisticQueueForTests(): void {
  for (const t of debounceTimers.values()) clearTimeout(t);
  debounceTimers.clear();
  keyQueues.clear();
  pendingCounts.clear();
}
