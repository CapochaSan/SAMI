import { QueryClient } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addPinOptimistic,
  crearEmptyMapaResponse,
  mapaQueryKey,
  movePinDebouncedOptimistic
} from "../src/features/mapa/mapa-optimistic";
import {
  CANVAS_CLICK_SUPPRESS_MS,
  computeElementLabelPlacement,
  DRAG_THRESHOLD_PX,
  hasExceededDragThreshold,
  isWithinCanvasClickSuppression,
  reconcileSelectedElementId,
  shouldClearSelectionOnCanvasClick
} from "../src/features/mapa/mapa-selection.utils";
import { ELEMENTOS_SVG_CATALOG } from "../src/features/mapa/svg-elements/types";
import {
  calcularPorcentajeDesdeRect,
  filtrarPinesMapa
} from "../src/lib/mapa-predio.utils";
import { campamentosAdapter } from "../src/services/campamentos.adapter";
import {
  TIPOS_ELEMENTO_MAPA_SVG,
  type MapaPredioPinDto,
  type MapaPredioResponseDto
} from "../src/types/campamentos";

const mockPines: MapaPredioPinDto[] = [
  {
    id: "p1",
    campamentoId: "c1",
    tipo: "HABITACION",
    grupoId: "g1",
    titulo: "Cabaña 1",
    nota: null,
    xPct: 25,
    yPct: 50,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    habitacion: null
  },
  {
    id: "p2",
    campamentoId: "c1",
    tipo: "BOTIQUIN",
    grupoId: null,
    titulo: "Botiquín",
    nota: "Guardia",
    xPct: 75,
    yPct: 20,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    habitacion: null
  }
];

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("mapa-predio.utils y constructor SVG (SAAC Fase 13)", () => {
  it("calcula coordenadas porcentuales relativas y acota entre 0 y 100", () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };
    expect(calcularPorcentajeDesdeRect(300, 150, rect)).toEqual({
      xPct: 50,
      yPct: 50
    });
    expect(calcularPorcentajeDesdeRect(50, 300, rect)).toEqual({
      xPct: 0,
      yPct: 100
    });
  });

  it("filtra pines por Todos, Habitaciones y Operativos", () => {
    expect(filtrarPinesMapa(mockPines, "ALL")).toHaveLength(2);
    expect(filtrarPinesMapa(mockPines, "HABITACION").map((p) => p.id)).toEqual([
      "p1"
    ]);
    expect(filtrarPinesMapa(mockPines, "OPERATIVO").map((p) => p.id)).toEqual([
      "p2"
    ]);
  });

  it("el catálogo SVG contiene exactamente los 19 tipos definidos en el contrato", () => {
    const catalogTypes = ELEMENTOS_SVG_CATALOG.map((el) => el.tipo);
    expect(catalogTypes).toHaveLength(19);
    expect(new Set(catalogTypes)).toEqual(new Set(TIPOS_ELEMENTO_MAPA_SVG));
  });

  it("addPinOptimistic agrega en 0 ms y hace rollback si la API falla", async () => {
    const qc = new QueryClient();
    const initial: MapaPredioResponseDto = {
      ...crearEmptyMapaResponse(),
      pines: [...mockPines]
    };
    qc.setQueryData(mapaQueryKey("c1"), initial);

    vi.spyOn(campamentosAdapter, "crearPinMapa").mockRejectedValueOnce(
      new Error("Network error")
    );

    const onError = vi.fn();
    addPinOptimistic({
      queryClient: qc,
      campamentoId: "c1",
      datos: {
        tipo: "PERSONALIZADO",
        titulo: "Generador",
        iconoPersonalizado: "Zap",
        colorHex: "#D97706",
        xPct: 40,
        yPct: 40
      },
      onError
    });

    // 0 ms: aparece inmediatamente en caché
    const optimistic = qc.getQueryData<MapaPredioResponseDto>(
      mapaQueryKey("c1")
    );
    expect(optimistic?.pines).toHaveLength(3);

    // Esperar settlement del promise y rollback
    await new Promise((resolve) => setTimeout(resolve, 25));

    const rolledBack = qc.getQueryData<MapaPredioResponseDto>(
      mapaQueryKey("c1")
    );
    expect(rolledBack?.pines).toHaveLength(2);
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("movePinDebouncedOptimistic actualiza posición en 0 ms y envía un único PATCH tras 350ms", async () => {
    vi.useFakeTimers();
    const qc = new QueryClient();
    qc.setQueryData(mapaQueryKey("c1"), {
      ...crearEmptyMapaResponse(),
      pines: [...mockPines]
    });

    const spy = vi
      .spyOn(campamentosAdapter, "actualizarPinMapa")
      .mockResolvedValue({ ...mockPines[0]!, xPct: 60, yPct: 70 });

    movePinDebouncedOptimistic({
      queryClient: qc,
      campamentoId: "c1",
      pinId: "p1",
      xPct: 35,
      yPct: 55
    });
    movePinDebouncedOptimistic({
      queryClient: qc,
      campamentoId: "c1",
      pinId: "p1",
      xPct: 60,
      yPct: 70
    });

    // En caché ya está la última posición al instante
    const cachedNow = qc.getQueryData<MapaPredioResponseDto>(
      mapaQueryKey("c1")
    );
    const p1Now = cachedNow?.pines.find((p) => p.id === "p1");
    expect(p1Now?.xPct).toBe(60);
    expect(p1Now?.yPct).toBe(70);
    expect(spy).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(360);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("c1", "p1", { xPct: 60, yPct: 70 });
  });

  it("mantiene selectedElementId tras drag/resize (didInteract=true) y solo deselecciona en click limpio de fondo", () => {
    expect(hasExceededDragThreshold(1, 2)).toBe(false);
    expect(hasExceededDragThreshold(3, 4)).toBe(true);

    // Finalizar un drag/resize dispara un click sintético => NO debe deseleccionar
    expect(
      shouldClearSelectionOnCanvasClick({
        didInteract: true,
        isDirectBackgroundClick: true
      })
    ).toBe(false);

    // Click en un hijo del lienzo (no el fondo directo) => NO debe deseleccionar
    expect(
      shouldClearSelectionOnCanvasClick({
        didInteract: false,
        isDirectBackgroundClick: false
      })
    ).toBe(false);

    // Click limpio sobre el pasto vacío => SÍ deselecciona
    expect(
      shouldClearSelectionOnCanvasClick({
        didInteract: false,
        isDirectBackgroundClick: true
      })
    ).toBe(true);
  });

  it("posiciona automáticamente la etiqueta arriba cuando el elemento está cerca del borde inferior", () => {
    expect(computeElementLabelPlacement(30, 12)).toBe("bottom");
    expect(computeElementLabelPlacement(80, 12)).toBe("bottom");
    expect(computeElementLabelPlacement(84, 12)).toBe("top");
  });
});

describe("mapa-selection.utils v2.11.0 — Blindaje de selección persistente y Floating Toolbar", () => {
  it("(a) clic simple selecciona y el click sintético posterior dentro de la ventana de supresión mantiene selectedElementId", () => {
    expect(DRAG_THRESHOLD_PX).toBe(4);
    expect(hasExceededDragThreshold(2, 2)).toBe(false);
    expect(hasExceededDragThreshold(4, 3)).toBe(true);

    const pointerDownMs = 1000;
    const suppressUntilMs = pointerDownMs + CANVAS_CLICK_SUPPRESS_MS;
    expect(isWithinCanvasClickSuppression(1120, suppressUntilMs)).toBe(true);

    // El click sintético del navegador puede apuntar a stageRef (isDirectBackgroundClick: true)
    expect(
      shouldClearSelectionOnCanvasClick({
        nowMs: 1120,
        suppressUntilMs,
        didPan: false,
        isDirectBackgroundClick: true,
        isInteractiveTarget: false
      })
    ).toBe(false);
  });

  it("(b) drag > 4px + pointerup + click sintético en fondo dentro de 250ms mantiene selectedElementId y reconcilia tmpId", () => {
    const pointerUpMs = 2000;
    const suppressUntilMs = pointerUpMs + CANVAS_CLICK_SUPPRESS_MS;

    // 1. Click sintético a los 80ms sobre el pasto tras soltar drag -> NO limpia
    expect(
      shouldClearSelectionOnCanvasClick({
        nowMs: 2080,
        suppressUntilMs,
        didPan: false,
        isDirectBackgroundClick: true,
        isInteractiveTarget: false
      })
    ).toBe(false);

    // 2. Reconciliación optimista de ID temporal tmp-... -> ID real del backend
    const prev = [
      {
        id: "tmp-el-123",
        tipo: "CABANA" as const,
        xPct: 20,
        yPct: 30,
        widthPct: 12,
        heightPct: 10,
        rotation: 0,
        zIndex: 1,
        etiqueta: "Cabaña Norte"
      }
    ];
    const next = [{ ...prev[0]!, id: "el-real-999" }];
    expect(reconcileSelectedElementId("tmp-el-123", prev, next)).toBe(
      "el-real-999"
    );
    expect(reconcileSelectedElementId("el-real-999", next, next)).toBe(
      "el-real-999"
    );
    expect(reconcileSelectedElementId("el-borrado", next, [])).toBeNull();
  });

  it("(c) clic limpio en pasto vacío tras expirar la ventana deselecciona, pero no si hubo pan", () => {
    const suppressUntilMs = 1250;
    expect(
      shouldClearSelectionOnCanvasClick({
        nowMs: 1300,
        suppressUntilMs,
        didPan: false,
        isDirectBackgroundClick: true,
        isInteractiveTarget: false
      })
    ).toBe(true);

    expect(
      shouldClearSelectionOnCanvasClick({
        nowMs: 1300,
        suppressUntilMs,
        didPan: true,
        isDirectBackgroundClick: true,
        isInteractiveTarget: false
      })
    ).toBe(false);
  });

  it("(d) acciones dentro de la Floating Toolbar (data-map-interactive) jamás propagan deselección", () => {
    expect(
      shouldClearSelectionOnCanvasClick({
        nowMs: 5000,
        suppressUntilMs: 1000,
        didPan: false,
        isDirectBackgroundClick: true,
        isInteractiveTarget: true
      })
    ).toBe(false);
  });
});
