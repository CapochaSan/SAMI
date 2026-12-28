import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetOptimisticQueueForTests,
  runDebouncedOptimisticMutation,
  runOptimisticMutation
} from "../src/lib/optimistic-queue";

describe("optimistic-queue", () => {
  beforeEach(() => {
    __resetOptimisticQueueForTests();
    vi.useRealTimers();
  });

  it("aplica la actualización optimista sincrónicamente antes de resolver la promesa", async () => {
    const qc = new QueryClient();
    const key = ["vehiculos", "c-1"];
    qc.setQueryData<string[]>(key, ["a"]);

    let resolveFn!: () => void;
    const promise = runOptimisticMutation<string[]>({
      queryClient: qc,
      queryKey: key,
      updater: (prev) => [...prev, "b"],
      mutationFn: () =>
        new Promise<void>((res) => {
          resolveFn = res;
        }),
      invalidateOnSettle: false
    });

    expect(qc.getQueryData<string[]>(key)).toEqual(["a", "b"]);
    await Promise.resolve();
    await Promise.resolve();
    resolveFn();
    await promise;
    expect(qc.getQueryData<string[]>(key)).toEqual(["a", "b"]);
  });

  it("revierte al snapshot anterior y notifica onError si la mutación falla", async () => {
    const qc = new QueryClient();
    const key = ["vehiculos", "c-2"];
    qc.setQueryData<string[]>(key, ["inicial"]);
    const onError = vi.fn();

    await expect(
      runOptimisticMutation<string[]>({
        queryClient: qc,
        queryKey: key,
        updater: (prev) => [...prev, "fallido"],
        mutationFn: async () => {
          throw new Error("red caída");
        },
        onError,
        invalidateOnSettle: false
      })
    ).rejects.toThrow("red caída");

    expect(qc.getQueryData<string[]>(key)).toEqual(["inicial"]);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("agrupa múltiples ediciones rápidas con debounce (300ms)", async () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    const key = ["campamentos"];
    qc.setQueryData<{ label: string }>(key, { label: "" });
    const mutationFn = vi.fn(async () => undefined);

    runDebouncedOptimisticMutation<{ label: string }>({
      queryClient: qc,
      queryKey: key,
      updater: () => ({ label: "F" }),
      mutationFn,
      debounceMs: 300
    });
    runDebouncedOptimisticMutation<{ label: string }>({
      queryClient: qc,
      queryKey: key,
      updater: () => ({ label: "Fogón" }),
      mutationFn,
      debounceMs: 300
    });

    expect(qc.getQueryData<{ label: string }>(key)).toEqual({ label: "Fogón" });
    expect(mutationFn).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(310);
    expect(mutationFn).toHaveBeenCalledTimes(1);
  });
});
