import { describe, expect, it, vi } from "vitest";
import { OptimisticMutationQueue } from "../src/shared/query/optimistic-serial-queue";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("OptimisticMutationQueue", () => {
  it("ejecuta operaciones en orden FIFO estricto aunque la #1 tarde más que la #2", async () => {
    const queue = new OptimisticMutationQueue({ savedFadeMs: 50 });
    const order: string[] = [];

    const done = new Promise<void>((resolve) => {
      queue.enqueue("scope-a", {
        task: async () => {
          order.push("start-1");
          await delay(40);
          order.push("end-1");
        },
        onSettledAll: resolve
      });

      queue.enqueue("scope-a", {
        task: async () => {
          order.push("start-2");
          await delay(5);
          order.push("end-2");
        },
        onSettledAll: resolve
      });
    });

    await done;
    expect(order).toEqual(["start-1", "end-1", "start-2", "end-2"]);
    expect(queue.getStatus("scope-a").pendingCount).toBe(0);
    expect(queue.getStatus("scope-a").status).toBe("saved");
  });

  it("reconcilia tmpId -> realId entre tareas encadenadas y ejecuta onSettledAll solo al final", async () => {
    const queue = new OptimisticMutationQueue({ savedFadeMs: 50 });
    const onSettledSpy = vi.fn();
    let updatedId = "";

    const done = new Promise<void>((resolve) => {
      queue.enqueue("plantillas", {
        task: async (ctx) => {
          await delay(15);
          ctx.registerId("tmp-task-1", "real-task-99");
          return "real-task-99";
        },
        onSettledAll: () => {
          onSettledSpy();
          resolve();
        }
      });

      queue.enqueue("plantillas", {
        task: async (ctx) => {
          updatedId = ctx.resolveId("tmp-task-1");
          return updatedId;
        },
        onSettledAll: () => {
          onSettledSpy();
          resolve();
        }
      });
    });

    await done;
    expect(updatedId).toBe("real-task-99");
    expect(onSettledSpy).toHaveBeenCalledTimes(1);
  });

  it("invoca onError en una falla sin romper la cola ni perder la tarea siguiente", async () => {
    const queue = new OptimisticMutationQueue({ savedFadeMs: 50 });
    const onErrorSpy = vi.fn();
    const afterFailureSpy = vi.fn();

    const done = new Promise<void>((resolve) => {
      queue.enqueue("reunion:1", {
        task: async () => {
          throw new Error("CONFLICTO");
        },
        onError: (err) => onErrorSpy(err),
        onSettledAll: resolve
      });

      queue.enqueue("reunion:1", {
        task: async () => {
          afterFailureSpy("ok");
        },
        onSettledAll: resolve
      });
    });

    await done;
    expect(onErrorSpy).toHaveBeenCalledTimes(1);
    expect(afterFailureSpy).toHaveBeenCalledWith("ok");
    expect(queue.getStatus("reunion:1").pendingCount).toBe(0);
  });
});
