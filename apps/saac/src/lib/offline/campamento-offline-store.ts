import Dexie, { type Table } from "dexie";
import type {
  ActividadCronogramaCampamentoDto,
  CampamentoListItem,
  CategoriaActividadCampamentoDto,
  GrupoConIntegrantes,
  InscripcionDetalle,
  MapaPredioResponseDto,
  ResumenFinancieroCampamentoDto,
  VehiculoConPasajeros
} from "@/types/campamentos";
import {
  OfflinePaseListaQueue,
  type IPaseListaQueueStorage,
  type PaseListaQueueItem
} from "@/lib/offline/offline-sync-queue";

export interface CachedSnapshot<T> {
  key: string;
  campamentoId: string;
  updatedAt: string;
  data: T;
}

class SaacV2OfflineDatabase extends Dexie {
  campamentos!: Table<CampamentoListItem, string>;
  inscripciones!: Table<CachedSnapshot<InscripcionDetalle[]>, string>;
  grupos!: Table<CachedSnapshot<GrupoConIntegrantes[]>, string>;
  vehiculos!: Table<CachedSnapshot<VehiculoConPasajeros[]>, string>;
  cronogramaCategorias!: Table<
    CachedSnapshot<CategoriaActividadCampamentoDto[]>,
    string
  >;
  cronogramaActividades!: Table<
    CachedSnapshot<ActividadCronogramaCampamentoDto[]>,
    string
  >;
  finanzasResumen!: Table<CachedSnapshot<ResumenFinancieroCampamentoDto>, string>;
  mapaPredio!: Table<CachedSnapshot<MapaPredioResponseDto>, string>;
  paseListaQueue!: Table<PaseListaQueueItem, string>;

  constructor() {
    super("saac-v2-db");
    this.version(1).stores({
      campamentos: "id, estado, fechaInicio",
      inscripciones: "key, campamentoId",
      finanzasResumen: "key, campamentoId"
    });
    this.version(2).stores({
      campamentos: "id, estado, fechaInicio",
      inscripciones: "key, campamentoId",
      grupos: "key, campamentoId",
      vehiculos: "key, campamentoId",
      cronogramaCategorias: "key, campamentoId",
      cronogramaActividades: "key, campamentoId",
      finanzasResumen: "key, campamentoId",
      paseListaQueue: "key, campamentoId, seq"
    });
    this.version(3).stores({
      campamentos: "id, estado, fechaInicio",
      inscripciones: "key, campamentoId",
      grupos: "key, campamentoId",
      vehiculos: "key, campamentoId",
      cronogramaCategorias: "key, campamentoId",
      cronogramaActividades: "key, campamentoId",
      finanzasResumen: "key, campamentoId",
      mapaPredio: "key, campamentoId",
      paseListaQueue: "key, campamentoId, seq"
    });
  }
}

export const offlineDb = new SaacV2OfflineDatabase();

export const cacheKeys = {
  inscripciones: (campamentoId: string) => `insc:${campamentoId}`,
  grupos: (campamentoId: string) => `grp:${campamentoId}`,
  vehiculos: (campamentoId: string) => `veh:${campamentoId}`,
  cronogramaCategorias: (campamentoId: string) => `ccat:${campamentoId}`,
  cronogramaActividades: (campamentoId: string) => `cact:${campamentoId}`,
  finanzasResumen: (campamentoId: string) => `fin:${campamentoId}`,
  mapaPredio: (campamentoId: string) => `mapa:${campamentoId}`
};

const dexieQueueStorage: IPaseListaQueueStorage = {
  getAll: () => offlineDb.paseListaQueue.toArray(),
  getByKey: (key) => offlineDb.paseListaQueue.get(key),
  put: async (item) => {
    await offlineDb.paseListaQueue.put(item);
  },
  delete: (key) => offlineDb.paseListaQueue.delete(key),
  clear: () => offlineDb.paseListaQueue.clear()
};

export const paseListaQueue = new OfflinePaseListaQueue(dexieQueueStorage);

/**
 * Repositorio offline encapsulado sobre IndexedDB (Dexie).
 * Particionado estrictamente por `campamentoId`.
 * Seguridad: jamás almacena datos de SAMI Core ni Consejería Confidencial (RN-06).
 */
export const campamentoOfflineStore = {
  async saveCampamentos(items: CampamentoListItem[]): Promise<void> {
    await offlineDb.campamentos.clear();
    if (items.length > 0) {
      await offlineDb.campamentos.bulkPut(items);
    }
  },
  getCampamentos: () => offlineDb.campamentos.toArray(),

  async saveInscripciones(
    campamentoId: string,
    data: InscripcionDetalle[]
  ): Promise<void> {
    await offlineDb.inscripciones.put({
      key: cacheKeys.inscripciones(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getInscripciones(
    campamentoId: string
  ): Promise<InscripcionDetalle[] | null> {
    const snap = await offlineDb.inscripciones.get(
      cacheKeys.inscripciones(campamentoId)
    );
    return snap ? snap.data : null;
  },

  async saveGrupos(
    campamentoId: string,
    data: GrupoConIntegrantes[]
  ): Promise<void> {
    await offlineDb.grupos.put({
      key: cacheKeys.grupos(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getGrupos(campamentoId: string): Promise<GrupoConIntegrantes[] | null> {
    const snap = await offlineDb.grupos.get(cacheKeys.grupos(campamentoId));
    return snap ? snap.data : null;
  },

  async saveVehiculos(
    campamentoId: string,
    data: VehiculoConPasajeros[]
  ): Promise<void> {
    await offlineDb.vehiculos.put({
      key: cacheKeys.vehiculos(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getVehiculos(
    campamentoId: string
  ): Promise<VehiculoConPasajeros[] | null> {
    const snap = await offlineDb.vehiculos.get(
      cacheKeys.vehiculos(campamentoId)
    );
    return snap ? snap.data : null;
  },

  async applyOptimisticPaseLista(
    campamentoId: string,
    vehiculoId: string,
    inscripcionId: string,
    patch: { presenteIda?: boolean; presenteVuelta?: boolean }
  ): Promise<VehiculoConPasajeros[] | null> {
    const current = await this.getVehiculos(campamentoId);
    if (!current) return null;
    const updated = current.map((v) => {
      if (v.id !== vehiculoId) return v;
      return {
        ...v,
        pasajeros: v.pasajeros.map((p) => {
          if (p.inscripcionId !== inscripcionId) return p;
          return {
            ...p,
            ...(patch.presenteIda !== undefined
              ? { presenteIda: patch.presenteIda }
              : {}),
            ...(patch.presenteVuelta !== undefined
              ? { presenteVuelta: patch.presenteVuelta }
              : {})
          };
        })
      };
    });
    await this.saveVehiculos(campamentoId, updated);
    return updated;
  },

  async saveCategorias(
    campamentoId: string,
    data: CategoriaActividadCampamentoDto[]
  ): Promise<void> {
    await offlineDb.cronogramaCategorias.put({
      key: cacheKeys.cronogramaCategorias(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getCategorias(
    campamentoId: string
  ): Promise<CategoriaActividadCampamentoDto[] | null> {
    const snap = await offlineDb.cronogramaCategorias.get(
      cacheKeys.cronogramaCategorias(campamentoId)
    );
    return snap ? snap.data : null;
  },

  async saveActividades(
    campamentoId: string,
    data: ActividadCronogramaCampamentoDto[]
  ): Promise<void> {
    await offlineDb.cronogramaActividades.put({
      key: cacheKeys.cronogramaActividades(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getActividades(
    campamentoId: string
  ): Promise<ActividadCronogramaCampamentoDto[] | null> {
    const snap = await offlineDb.cronogramaActividades.get(
      cacheKeys.cronogramaActividades(campamentoId)
    );
    return snap ? snap.data : null;
  },

  async saveFinanzasResumen(
    campamentoId: string,
    data: ResumenFinancieroCampamentoDto
  ): Promise<void> {
    await offlineDb.finanzasResumen.put({
      key: cacheKeys.finanzasResumen(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getFinanzasResumen(
    campamentoId: string
  ): Promise<ResumenFinancieroCampamentoDto | null> {
    const snap = await offlineDb.finanzasResumen.get(
      cacheKeys.finanzasResumen(campamentoId)
    );
    return snap ? snap.data : null;
  },

  async saveMapaPredio(
    campamentoId: string,
    data: MapaPredioResponseDto
  ): Promise<void> {
    await offlineDb.mapaPredio.put({
      key: cacheKeys.mapaPredio(campamentoId),
      campamentoId,
      updatedAt: new Date().toISOString(),
      data
    });
  },
  async getMapaPredio(
    campamentoId: string
  ): Promise<MapaPredioResponseDto | null> {
    const snap = await offlineDb.mapaPredio.get(
      cacheKeys.mapaPredio(campamentoId)
    );
    return snap ? snap.data : null;
  },

  /**
   * Purga por completo IndexedDB al cerrar sesión para proteger fichas médicas
   * y datos personales en dispositivos compartidos.
   */
  async purgeAll(): Promise<void> {
    await Promise.all([
      offlineDb.campamentos.clear(),
      offlineDb.inscripciones.clear(),
      offlineDb.grupos.clear(),
      offlineDb.vehiculos.clear(),
      offlineDb.cronogramaCategorias.clear(),
      offlineDb.cronogramaActividades.clear(),
      offlineDb.finanzasResumen.clear(),
      offlineDb.mapaPredio.clear(),
      offlineDb.paseListaQueue.clear()
    ]);
  }
};
