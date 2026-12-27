export interface PaseListaQueueItem {
  key: string;
  campamentoId: string;
  vehiculoId: string;
  inscripcionId: string;
  presenteIda?: boolean;
  presenteVuelta?: boolean;
  updatedAt: string;
  seq: number;
}

export type PaseListaQueueInput = {
  campamentoId: string;
  vehiculoId: string;
  inscripcionId: string;
  presenteIda?: boolean;
  presenteVuelta?: boolean;
};

export interface IPaseListaQueueStorage {
  getAll(): Promise<PaseListaQueueItem[]>;
  getByKey(key: string): Promise<PaseListaQueueItem | undefined>;
  put(item: PaseListaQueueItem): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

export interface FlushQueueResult {
  synced: number;
  remaining: number;
  stoppedByAuth: boolean;
  authStatus?: 401 | 403;
  stoppedByNetwork: boolean;
}

export interface QueueErrorLike {
  status?: number;
  name?: string;
}

export function buildPaseListaKey(
  campamentoId: string,
  vehiculoId: string,
  inscripcionId: string
): string {
  return `${campamentoId}:${vehiculoId}:${inscripcionId}`;
}

/**
 * Cola FIFO idempotente (Queue / Command Pattern) para mutaciones offline de Pase de Lista.
 * Coalesce múltiples toggles sobre el mismo `campamentoId:vehiculoId:inscripcionId`
 * para enviar únicamente el último estado real al servidor al recuperar señal.
 */
export class OfflinePaseListaQueue {
  private seqCounter = Date.now();

  constructor(private readonly storage: IPaseListaQueueStorage) {}

  public async enqueue(input: PaseListaQueueInput): Promise<PaseListaQueueItem> {
    const key = buildPaseListaKey(
      input.campamentoId,
      input.vehiculoId,
      input.inscripcionId
    );
    const existing = await this.storage.getByKey(key);
    const next: PaseListaQueueItem = {
      key,
      campamentoId: input.campamentoId,
      vehiculoId: input.vehiculoId,
      inscripcionId: input.inscripcionId,
      presenteIda:
        input.presenteIda !== undefined
          ? input.presenteIda
          : existing?.presenteIda,
      presenteVuelta:
        input.presenteVuelta !== undefined
          ? input.presenteVuelta
          : existing?.presenteVuelta,
      updatedAt: new Date().toISOString(),
      // Preserva el orden FIFO de inserción si ya existía en la cola
      seq: existing ? existing.seq : ++this.seqCounter
    };
    await this.storage.put(next);
    return next;
  }

  public async list(): Promise<PaseListaQueueItem[]> {
    const all = await this.storage.getAll();
    return all.sort((a, b) => a.seq - b.seq);
  }

  public async count(): Promise<number> {
    const all = await this.storage.getAll();
    return all.length;
  }

  public async clear(): Promise<void> {
    await this.storage.clear();
  }

  public async flush(
    executor: (item: PaseListaQueueItem) => Promise<void>
  ): Promise<FlushQueueResult> {
    const items = await this.list();
    let synced = 0;

    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      try {
        await executor(item);
        await this.storage.delete(item.key);
        synced++;
      } catch (err) {
        const errorObj = (err ?? {}) as QueueErrorLike;
        const status = errorObj.status;
        if (status === 401 || status === 403) {
          return {
            synced,
            remaining: items.length - i,
            stoppedByAuth: true,
            authStatus: status,
            stoppedByNetwork: false
          };
        }
        return {
          synced,
          remaining: items.length - i,
          stoppedByAuth: false,
          stoppedByNetwork: true
        };
      }
    }

    return {
      synced,
      remaining: 0,
      stoppedByAuth: false,
      stoppedByNetwork: false
    };
  }
}

/**
 * Adaptador en memoria para pruebas unitarias Vitest (sin dependencia de IndexedDB real).
 */
export function createMemoryQueueStorage(): IPaseListaQueueStorage {
  const map = new Map<string, PaseListaQueueItem>();
  return {
    async getAll() {
      return Array.from(map.values());
    },
    async getByKey(key) {
      return map.get(key);
    },
    async put(item) {
      map.set(item.key, item);
    },
    async delete(key) {
      map.delete(key);
    },
    async clear() {
      map.clear();
    }
  };
}
