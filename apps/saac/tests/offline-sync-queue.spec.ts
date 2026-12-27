import { describe, expect, it, vi } from "vitest";
import {
  createMemoryQueueStorage,
  OfflinePaseListaQueue
} from "@/lib/offline/offline-sync-queue";

describe("OfflinePaseListaQueue (FIFO + coalescing + auth safety)", () => {
  it("encola mutaciones y coalesce cambios repetidos sobre el mismo pasajero", async () => {
    const storage = createMemoryQueueStorage();
    const queue = new OfflinePaseListaQueue(storage);

    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "insc-1",
      presenteIda: true
    });
    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "insc-2",
      presenteIda: true
    });
    // Cambio repetido sobre insc-1: actualiza solo presenteIda a false y suma presenteVuelta
    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "insc-1",
      presenteIda: false
    });
    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "insc-1",
      presenteVuelta: true
    });

    const list = await queue.list();
    expect(list).toHaveLength(2);
    // Preserva orden FIFO: insc-1 sigue primero
    expect(list[0]?.inscripcionId).toBe("insc-1");
    expect(list[0]?.presenteIda).toBe(false);
    expect(list[0]?.presenteVuelta).toBe(true);
    expect(list[1]?.inscripcionId).toBe("insc-2");
    expect(list[1]?.presenteIda).toBe(true);
  });

  it("drena la cola en orden FIFO al volver online", async () => {
    const storage = createMemoryQueueStorage();
    const queue = new OfflinePaseListaQueue(storage);
    const ordenEnviado: string[] = [];

    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "p-1",
      presenteIda: true
    });
    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "p-2",
      presenteIda: true
    });

    const res = await queue.flush(async (item) => {
      ordenEnviado.push(item.inscripcionId);
    });

    expect(ordenEnviado).toEqual(["p-1", "p-2"]);
    expect(res).toEqual({
      synced: 2,
      remaining: 0,
      stoppedByAuth: false,
      stoppedByNetwork: false
    });
    expect(await queue.count()).toBe(0);
  });

  it("detiene la cola ante 401/403 sin perder los cambios pendientes", async () => {
    const storage = createMemoryQueueStorage();
    const queue = new OfflinePaseListaQueue(storage);

    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "p-1",
      presenteIda: true
    });
    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "p-2",
      presenteIda: true
    });

    const executor = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce({ status: 401 });

    const res = await queue.flush(executor);
    expect(res).toEqual({
      synced: 1,
      remaining: 1,
      stoppedByAuth: true,
      authStatus: 401,
      stoppedByNetwork: false
    });

    // p-2 permanece intacto en la cola
    const pendientes = await queue.list();
    expect(pendientes).toHaveLength(1);
    expect(pendientes[0]?.inscripcionId).toBe("p-2");
  });

  it("purga completamente la cola al cerrar sesión", async () => {
    const storage = createMemoryQueueStorage();
    const queue = new OfflinePaseListaQueue(storage);

    await queue.enqueue({
      campamentoId: "camp-1",
      vehiculoId: "veh-1",
      inscripcionId: "p-1",
      presenteIda: true
    });
    expect(await queue.count()).toBe(1);

    await queue.clear();
    expect(await queue.count()).toBe(0);
  });
});
