import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { MaterialItemDto } from "../src/shared/contracts";
import {
  applyEstadoLecturaToMaterialList,
  applyEstadoLecturaToMisGuardados,
  prefetchRutaSami
} from "../src/shared/query/biblioteca-optimistic";
import {
  clearSamiQueryClient,
  createSamiQueryClient,
  isRn06QueryKey,
  isRn06Route,
  samiQueryKeys
} from "../src/shared/query/sami-query-client";

const sampleMaterial: MaterialItemDto = {
  id: "mat-1",
  titulo: "Guía de Estudio 1",
  descripcion: "Introducción",
  tipo: "PDF",
  formato: "PDF",
  categoria: "ESTUDIO_BIBLICO",
  etiquetas: [],
  esPublicoIglesia: true,
  soloLideres: false,
  estadoUsuario: { esFavorito: false, enLectura: false },
  ministerios: [],
  series: [],
  creadoEn: "2026-01-01T00:00:00.000Z",
  actualizadoEn: "2026-01-01T00:00:00.000Z"
} as unknown as MaterialItemDto;

describe("SAMI Bloque 4 — SWR cache, exclusión RN-06 y biblioteca optimista", () => {
  it("excluye estrictamente cualquier ruta o queryKey RN-06", () => {
    expect(isRn06Route("/consejeria")).toBe(true);
    expect(isRn06Route("/consejeria/procesos/123")).toBe(true);
    expect(isRn06Route("/personas/1/notas-confidenciales")).toBe(true);
    expect(isRn06Route("/biblioteca")).toBe(false);
    expect(isRn06Route("/dashboard")).toBe(false);

    expect(isRn06QueryKey(["notas-confidenciales", "p1"])).toBe(true);
    expect(isRn06QueryKey(["consejeria", "list"])).toBe(true);
    expect(isRn06QueryKey(["procesos-pastorales"])).toBe(true);
    expect(isRn06QueryKey(["materiales", "biblioteca"])).toBe(false);
    expect(isRn06QueryKey(samiQueryKeys.dashboard())).toBe(false);
  });

  it("prefetchRutaSami nunca dispara prefetch para rutas RN-06", () => {
    const qc = createSamiQueryClient();
    const prefetchSpy = vi.spyOn(qc, "prefetchQuery");

    prefetchRutaSami(qc, "/consejeria");
    prefetchRutaSami(qc, "/consejeria/procesos/abc");
    prefetchRutaSami(qc, "/personas/1/notas-confidenciales");
    expect(prefetchSpy).not.toHaveBeenCalled();
  });

  it("clearSamiQueryClient limpia toda la caché al cerrar sesión o recibir 401", () => {
    const qc = new QueryClient();
    qc.setQueryData(samiQueryKeys.dashboard(), { total: 42 });
    qc.setQueryData(samiQueryKeys.misMaterialesGuardados(), {
      total: 1,
      items: [sampleMaterial]
    });

    expect(qc.getQueryData(samiQueryKeys.dashboard())).toBeDefined();
    clearSamiQueryClient(qc);
    expect(qc.getQueryData(samiQueryKeys.dashboard())).toBeUndefined();
    expect(
      qc.getQueryData(samiQueryKeys.misMaterialesGuardados())
    ).toBeUndefined();
  });

  it("actualiza Favorito / En lectura en 0 ms en listas y sincroniza mis-guardados", () => {
    const nextFav = { esFavorito: true, enLectura: false };
    const updatedList = applyEstadoLecturaToMaterialList(
      [sampleMaterial],
      "mat-1",
      nextFav
    );
    expect(updatedList[0]!.estadoUsuario).toEqual(nextFav);

    const addedGuardados = applyEstadoLecturaToMisGuardados(
      [],
      sampleMaterial,
      nextFav
    );
    expect(addedGuardados).toHaveLength(1);
    expect(addedGuardados[0]!.id).toBe("mat-1");
    expect(addedGuardados[0]!.estadoUsuario).toEqual(nextFav);

    const removedGuardados = applyEstadoLecturaToMisGuardados(
      addedGuardados,
      sampleMaterial,
      { esFavorito: false, enLectura: false }
    );
    expect(removedGuardados).toHaveLength(0);
  });
});
