import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent
} from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Grid,
  ImagePlus,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  RotateCw,
  Settings2,
  Trash2,
  WifiOff,
  X
} from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import {
  RoomBedsIllustration,
  RoomKeyTag
} from "@/components/ui/EditorialIllustrations";
import {
  resolveMapaImageUrl,
  useGruposQuery,
  useMapaPredioQuery
} from "@/hooks/useCampamentosQueries";
import {
  calcularPorcentajeDesdeRect,
  filtrarPinesMapa,
  type FiltroMapaPredio
} from "@/lib/mapa-predio.utils";
import { campPermisos, canEditCampamentoContent } from "@/lib/permissions";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type CampamentoListItem,
  type IconoPinMapaDto,
  type MapElementDto,
  type MapaPredioPinDto,
  type ModoMapaPredioDto,
  type TipoElementoMapaSvgDto,
  type TipoPinMapaPredioDto
} from "@/types/campamentos";
import {
  ICON_CATEGORIES,
  ICON_REGISTRY,
  PRESET_PIN_META,
  QUICK_PRESET_TYPES,
  resolvePinVisual,
  SAAC_MAP_PALETTE
} from "./icon-registry";
import {
  addPinOptimistic,
  crearEmptyMapaResponse,
  deletePinOptimistic,
  mapaQueryKey,
  movePinDebouncedOptimistic,
  saveLienzoDebouncedOptimistic,
  updatePinOptimistic
} from "./mapa-optimistic";
import { MapaElementFloatingToolbar } from "./MapaElementFloatingToolbar";
import {
  CANVAS_CLICK_SUPPRESS_MS,
  computeElementLabelPlacement,
  hasExceededDragThreshold,
  pointerPairDistance,
  reconcileSelectedElementId,
  shouldClearSelectionOnCanvasClick
} from "./mapa-selection.utils";
import { SvgMapElement } from "./svg-elements/SvgMapElements";
import {
  CATEGORIAS_ELEMENTO_SVG,
  ELEMENTOS_SVG_CATALOG,
  ELEMENTOS_SVG_MAP
} from "./svg-elements/types";

type EditToolMode = "view" | "elements" | "pins";

type ActiveDragState =
  | {
      kind: "element-move";
      id: string;
      startClientX: number;
      startClientY: number;
      originX: number;
      originY: number;
    }
  | {
      kind: "element-resize";
      id: string;
      startClientX: number;
      startClientY: number;
      originW: number;
      originH: number;
    }
  | {
      kind: "pin-move";
      id: string;
      startClientX: number;
      startClientY: number;
      originX: number;
      originY: number;
      moved: boolean;
    };

function snapValue(val: number, enabled: boolean, gridSize = 2.5): number {
  if (!enabled) return Math.round(val * 100) / 100;
  return Math.round(Math.round(val / gridSize) * gridSize * 100) / 100;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function MapaPredioPage({
  activeCampamento
}: {
  activeCampamento: CampamentoListItem;
}) {
  const user = useAuthStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const openGroupsTab = useAppStore((s) => s.openGroupsTab);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();

  const accesoTotal = Boolean(user?.accesoTotalCampamentos);
  const rol = activeCampamento.rolCampamento;
  const editable = canEditCampamentoContent(activeCampamento.estado);
  const canEdit =
    campPermisos.editarMapaPredio(rol, accesoTotal) && editable && isOnline;

  const { data: mapaData, isLoading } = useMapaPredioQuery(activeCampamento.id);
  const { data: grupos = [] } = useGruposQuery(activeCampamento.id);

  const gruposHabitacion = useMemo(
    () =>
      grupos
        .filter((g) => g.tipo === "HABITACION")
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [grupos]
  );

  const mapa = mapaData ?? crearEmptyMapaResponse();
  const modo: ModoMapaPredioDto = mapa.mapaModo ?? "IMAGEN";
  const imageUrl = resolveMapaImageUrl(mapa.mapaPredioUrl);
  const gridSnap = Boolean(mapa.mapaConfig?.gridSnap);
  const gridSize = mapa.mapaConfig?.gridSize ?? 2.5;
  const pines = mapa.pines ?? [];

  // Estado local fluido para drag/resize 60fps sin saturar cache/API
  const [localElementos, setLocalElementos] = useState<MapElementDto[]>(
    mapa.mapaElementos ?? []
  );
  const localElementosRef = useRef<MapElementDto[]>(localElementos);
  localElementosRef.current = localElementos;
  const prevElementosRef = useRef<MapElementDto[]>(mapa.mapaElementos ?? []);
  const [localPinPositions, setLocalPinPositions] = useState<
    Record<string, { xPct: number; yPct: number }>
  >({});

  useEffect(() => {
    const incoming = mapa.mapaElementos ?? [];
    const prev = prevElementosRef.current;
    prevElementosRef.current = incoming;
    setLocalElementos(incoming);
    setSelectedElementId((curr) =>
      reconcileSelectedElementId(curr, prev, incoming)
    );
  }, [mapa.mapaElementos]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasBgRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const didDragRef = useRef<boolean>(false);
  const didPanRef = useRef<boolean>(false);
  const suppressCanvasClickUntilRef = useRef<number>(0);
  const lastTapRef = useRef<number>(0);
  const activePointersRef = useRef<
    Map<number, { clientX: number; clientY: number }>
  >(new Map());
  const pinchStateRef = useRef<{ startDist: number; startZoom: number } | null>(
    null
  );
  const panStateRef = useRef<{
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  const suppressCanvasClick = useCallback((ms = CANVAS_CLICK_SUPPRESS_MS) => {
    suppressCanvasClickUntilRef.current = performance.now() + ms;
  }, []);

  const [toolMode, setToolMode] = useState<EditToolMode>("view");
  const [filtro, setFiltro] = useState<FiltroMapaPredio>("ALL");
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsInspectorCollapsed, setFsInspectorCollapsed] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [paletteOpenMobile, setPaletteOpenMobile] = useState(false);

  // Bloqueo de scroll del body en modo Pantalla Completa
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  // Reset del pan al volver a 100% fuera de fullscreen
  useEffect(() => {
    if (!isFullscreen) {
      setPan({ x: 0, y: 0 });
      activePointersRef.current.clear();
      pinchStateRef.current = null;
      panStateRef.current = null;
    }
  }, [isFullscreen]);

  // Cuando se selecciona un elemento nuevo en fullscreen, expandir inspector
  useEffect(() => {
    if (selectedElementId) setFsInspectorCollapsed(false);
  }, [selectedElementId]);

  // Imagen upload / replace / delete
  const [uploading, setUploading] = useState(false);
  const [pendingReplaceFile, setPendingReplaceFile] = useState<File | null>(null);
  const [deleteImageOpen, setDeleteImageOpen] = useState(false);
  const [deleteAlsoPins, setDeleteAlsoPins] = useState(false);

  // Modal crear / editar pin (Preset + Personalizado)
  const [pinModalOpen, setPinModalOpen] = useState(false);

  // Tecla Escape: deselecciona elemento/pin o sale de fullscreen si no hay selección
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      if (pinModalOpen || paletteOpenMobile || deleteImageOpen || pendingReplaceFile) {
        return;
      }
      if (selectedElementId) {
        setSelectedElementId(null);
      } else if (selectedPinId) {
        setSelectedPinId(null);
      } else if (isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    deleteImageOpen,
    isFullscreen,
    paletteOpenMobile,
    pendingReplaceFile,
    pinModalOpen,
    selectedElementId,
    selectedPinId
  ]);
  const [pinModalTab, setPinModalTab] = useState<"preset" | "custom">("preset");
  const [editingPin, setEditingPin] = useState<MapaPredioPinDto | null>(null);
  const [pinTipo, setPinTipo] = useState<TipoPinMapaPredioDto>("HABITACION");
  const [pinGrupoId, setPinGrupoId] = useState("");
  const [pinTitulo, setPinTitulo] = useState("");
  const [pinNota, setPinNota] = useState("");
  const [pinIcono, setPinIcono] = useState<IconoPinMapaDto>("MapPin");
  const [pinColor, setPinColor] = useState<string>(SAAC_MAP_PALETTE[0].hex);
  const [pinCoords, setPinCoords] = useState<{ xPct: number; yPct: number }>({
    xPct: 50,
    yPct: 50
  });

  const markSaving = useCallback((saving: boolean) => {
    setSaveState(saving ? "saving" : "saved");
  }, []);

  useEffect(() => {
    if (saveState !== "saved") return;
    const t = window.setTimeout(() => setSaveState("idle"), 1800);
    return () => window.clearTimeout(t);
  }, [saveState]);

  const pinesFiltrados = useMemo(
    () => filtrarPinesMapa(pines, filtro),
    [pines, filtro]
  );

  const selectedPin = useMemo(
    () => (selectedPinId ? pines.find((p) => p.id === selectedPinId) ?? null : null),
    [pines, selectedPinId]
  );

  const selectedElement = useMemo(
    () =>
      selectedElementId
        ? localElementos.find((el) => el.id === selectedElementId) ?? null
        : null,
    [localElementos, selectedElementId]
  );

  const habitacionesDisponibles = useMemo(() => {
    const usadas = new Set(
      pines
        .filter((p) => p.grupoId && (!editingPin || p.id !== editingPin.id))
        .map((p) => p.grupoId!)
    );
    return gruposHabitacion.filter((h) => !usadas.has(h.id));
  }, [gruposHabitacion, pines, editingPin]);

  const handleSwitchMode = (nextModo: ModoMapaPredioDto) => {
    if (!canEdit || nextModo === modo) return;
    setSelectedElementId(null);
    if (nextModo === "IMAGEN" && toolMode === "elements") {
      setToolMode("view");
    }
    saveLienzoDebouncedOptimistic({
      queryClient,
      campamentoId: activeCampamento.id,
      patch: { mapaModo: nextModo },
      debounceMs: 250,
      onSavingChange: markSaving,
      onError: () =>
        showSnackbar({
          message: "No pudimos cambiar el modo del mapa. Intentá de nuevo.",
          tone: "error"
        })
    });
  };

  const persistElementos = useCallback(
    (nextElementos: MapElementDto[], debounceMs = 350) => {
      setLocalElementos(nextElementos);
      saveLienzoDebouncedOptimistic({
        queryClient,
        campamentoId: activeCampamento.id,
        patch: { mapaElementos: nextElementos },
        debounceMs,
        onSavingChange: markSaving,
        onError: () =>
          showSnackbar({
            message: "No se pudo guardar el plano. Se revirtió el último cambio.",
            tone: "error"
          })
      });
    },
    [activeCampamento.id, markSaving, queryClient, showSnackbar]
  );

  const handleToggleGridSnap = () => {
    if (!canEdit) return;
    saveLienzoDebouncedOptimistic({
      queryClient,
      campamentoId: activeCampamento.id,
      patch: {
        mapaConfig: {
          ...(mapa.mapaConfig ?? {}),
          gridSnap: !gridSnap,
          gridSize
        }
      },
      debounceMs: 200,
      onSavingChange: markSaving
    });
  };

  const handleAddElement = (tipo: TipoElementoMapaSvgDto) => {
    if (!canEdit) return;
    if (localElementos.length >= 150) {
      showSnackbar({
        message: "Alcanzaste el límite de 150 elementos en el plano.",
        tone: "warning"
      });
      return;
    }
    const meta = ELEMENTOS_SVG_MAP[tipo];
    const maxZ = localElementos.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const offset = (localElementos.length % 5) * 2.2;
    const nuevo: MapElementDto = {
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tipo,
      xPct: snapValue(clamp(42 + offset, 5, 85), gridSnap, gridSize),
      yPct: snapValue(clamp(38 + offset, 5, 80), gridSnap, gridSize),
      widthPct: meta.defaultWidthPct,
      heightPct: meta.defaultHeightPct,
      rotation: 0,
      zIndex: Math.min(500, maxZ + 1),
      etiqueta: meta.defaultEtiqueta || null
    };
    const next = [...localElementos, nuevo];
    persistElementos(next, 250);
    setSelectedElementId(nuevo.id);
    setSelectedPinId(null);
    setPaletteOpenMobile(false);
    setToolMode("elements");
  };

  const handleDuplicateSelected = () => {
    if (!selectedElement || !canEdit) return;
    const maxZ = localElementos.reduce((m, e) => Math.max(m, e.zIndex), 0);
    const copy: MapElementDto = {
      ...selectedElement,
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      xPct: clamp(selectedElement.xPct + 4, 0, 100 - selectedElement.widthPct),
      yPct: clamp(selectedElement.yPct + 4, 0, 100 - selectedElement.heightPct),
      zIndex: Math.min(500, maxZ + 1)
    };
    persistElementos([...localElementos, copy], 250);
    setSelectedElementId(copy.id);
  };

  const handleReorderSelected = (dir: "front" | "back") => {
    if (!selectedElement || !canEdit) return;
    const nextZ =
      dir === "front"
        ? Math.min(
            500,
            localElementos.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1
          )
        : Math.max(
            0,
            localElementos.reduce((m, e) => Math.min(m, e.zIndex), 10) - 1
          );
    persistElementos(
      localElementos.map((e) =>
        e.id === selectedElement.id ? { ...e, zIndex: nextZ } : e
      ),
      250
    );
  };

  const handleDeleteSelectedElement = () => {
    if (!selectedElement || !canEdit) return;
    const next = localElementos.filter((e) => e.id !== selectedElement.id);
    setSelectedElementId(null);
    persistElementos(next, 200);
  };

  // --- Pointer Events (Mouse + Touch iPhone) ---
  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const rawDx = e.clientX - drag.startClientX;
    const rawDy = e.clientY - drag.startClientY;
    const dxPct = (rawDx / rect.width) * 100;
    const dyPct = (rawDy / rect.height) * 100;

    if (drag.kind === "element-move") {
      const start = pointerStartRef.current;
      const effDx = start ? e.clientX - start.x : rawDx;
      const effDy = start ? e.clientY - start.y : rawDy;
      if (!didDragRef.current) {
        if (!hasExceededDragThreshold(effDx, effDy)) {
          return;
        }
        didDragRef.current = true;
      }
      setLocalElementos((curr) => {
        const next = curr.map((el) => {
          if (el.id !== drag.id) return el;
          const x = clamp(drag.originX + dxPct, 0, 100 - el.widthPct);
          const y = clamp(drag.originY + dyPct, 0, 100 - el.heightPct);
          return {
            ...el,
            xPct: snapValue(x, gridSnap, gridSize),
            yPct: snapValue(y, gridSnap, gridSize)
          };
        });
        localElementosRef.current = next;
        return next;
      });
    } else if (drag.kind === "element-resize") {
      didDragRef.current = true;
      setLocalElementos((curr) => {
        const next = curr.map((el) => {
          if (el.id !== drag.id) return el;
          const w = clamp(drag.originW + dxPct, 4, 100 - el.xPct);
          const h = clamp(drag.originH + dyPct, 4, 100 - el.yPct);
          return {
            ...el,
            widthPct: snapValue(w, gridSnap, gridSize),
            heightPct: snapValue(h, gridSnap, gridSize)
          };
        });
        localElementosRef.current = next;
        return next;
      });
    } else if (drag.kind === "pin-move") {
      if (hasExceededDragThreshold(rawDx, rawDy, 4)) {
        drag.moved = true;
        didDragRef.current = true;
      }
      const x = clamp(drag.originX + dxPct, 0, 100);
      const y = clamp(drag.originY + dyPct, 0, 100);
      setLocalPinPositions((curr) => ({
        ...curr,
        [drag.id]: {
          xPct: Math.round(x * 100) / 100,
          yPct: Math.round(y * 100) / 100
        }
      }));
    }
  };

  const handleStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const huboDrag = didDragRef.current;
    dragRef.current = null;
    pointerStartRef.current = null;
    didDragRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // noop
    }

    if (drag.kind === "element-move" || drag.kind === "element-resize") {
      // Siempre suprimir el click sintético posterior (incluso si el puntero soltó sobre el pasto)
      suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
      if (huboDrag) {
        persistElementos(localElementosRef.current, 350);
      }
      setSelectedElementId(drag.id);
    } else if (drag.kind === "pin-move") {
      const movedPos = localPinPositions[drag.id];
      setLocalPinPositions((curr) => {
        const next = { ...curr };
        delete next[drag.id];
        return next;
      });
      suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
      if (drag.moved && movedPos) {
        movePinDebouncedOptimistic({
          queryClient,
          campamentoId: activeCampamento.id,
          pinId: drag.id,
          xPct: movedPos.xPct,
          yPct: movedPos.yPct,
          debounceMs: 350,
          onSavingChange: markSaving,
          onError: () =>
            showSnackbar({
              message: "No se pudo mover el pin. Se restauró su posición.",
              tone: "error"
            })
        });
      } else {
        setSelectedPinId(drag.id);
        setSelectedElementId(null);
      }
    }
  };

  // --- Fullscreen pinch-to-zoom (2 dedos) + pan fluido (1 dedo) ---
  const handleFsViewportPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY
    });
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchStateRef.current = {
        startDist: Math.max(10, pointerPairDistance(pts[0], pts[1])),
        startZoom: zoom
      };
      panStateRef.current = null;
      didPanRef.current = true;
      suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
    } else if (
      activePointersRef.current.size === 1 &&
      !dragRef.current &&
      (e.target === e.currentTarget ||
        e.target === stageRef.current ||
        e.target === canvasBgRef.current)
    ) {
      didPanRef.current = false;
      panStateRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: pan.x,
        originY: pan.y,
        moved: false
      };
    }
  };

  const handleFsViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, {
        clientX: e.clientX,
        clientY: e.clientY
      });
    }
    if (activePointersRef.current.size === 2 && pinchStateRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = pointerPairDistance(pts[0], pts[1]);
      const ratio = dist / pinchStateRef.current.startDist;
      const nextZoom = clamp(
        Math.round(pinchStateRef.current.startZoom * ratio * 100) / 100,
        0.6,
        3
      );
      setZoom(nextZoom);
      didPanRef.current = true;
      return;
    }
    if (panStateRef.current && !dragRef.current) {
      const dx = e.clientX - panStateRef.current.startClientX;
      const dy = e.clientY - panStateRef.current.startClientY;
      if (hasExceededDragThreshold(dx, dy, 4)) {
        panStateRef.current.moved = true;
        didPanRef.current = true;
      }
      setPan({
        x: Math.round(panStateRef.current.originX + dx),
        y: Math.round(panStateRef.current.originY + dy)
      });
    }
  };

  const handleFsViewportPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchStateRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      if (panStateRef.current?.moved || didPanRef.current) {
        suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
      }
      panStateRef.current = null;
      setTimeout(() => {
        didPanRef.current = false;
      }, 0);
    }
  };

  // --- Pines: crear / editar ---
  const openCreatePinAt = (coords: { xPct: number; yPct: number }) => {
    const usadas = new Set(pines.filter((p) => p.grupoId).map((p) => p.grupoId!));
    const firstRoom = gruposHabitacion.find((h) => !usadas.has(h.id));
    setEditingPin(null);
    setPinCoords(coords);
    setPinModalTab("preset");
    if (firstRoom) {
      setPinTipo("HABITACION");
      setPinGrupoId(firstRoom.id);
      setPinTitulo(firstRoom.nombre);
      setPinIcono("BedDouble");
      setPinColor("#1B4D3E");
    } else {
      setPinTipo("PUNTO_ENCUENTRO");
      setPinGrupoId("");
      setPinTitulo(PRESET_PIN_META.PUNTO_ENCUENTRO.defaultTitle);
      setPinIcono(PRESET_PIN_META.PUNTO_ENCUENTRO.defaultIcon);
      setPinColor(PRESET_PIN_META.PUNTO_ENCUENTRO.defaultColor);
    }
    setPinNota("");
    setPinModalOpen(true);
  };

  const openEditPin = (pin: MapaPredioPinDto) => {
    setEditingPin(pin);
    setPinTipo(pin.tipo);
    setPinModalTab(
      pin.tipo === "PERSONALIZADO" || pin.iconoPersonalizado ? "custom" : "preset"
    );
    setPinGrupoId(pin.grupoId ?? "");
    setPinTitulo(pin.titulo);
    setPinNota(pin.nota ?? "");
    setPinIcono(
      pin.iconoPersonalizado ?? PRESET_PIN_META[pin.tipo]?.defaultIcon ?? "MapPin"
    );
    setPinColor(
      pin.colorHex ?? PRESET_PIN_META[pin.tipo]?.defaultColor ?? "#1B4D3E"
    );
    setPinCoords({ xPct: pin.xPct, yPct: pin.yPct });
    setPinModalOpen(true);
  };

  const handleStageClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const targetEl = e.target as HTMLElement | null;
    const isInteractiveTarget = Boolean(
      targetEl?.closest?.('[data-map-interactive="true"]')
    );
    const isDirectBg =
      !isInteractiveTarget &&
      (e.target === stageRef.current || e.target === canvasBgRef.current);

    const canClear = shouldClearSelectionOnCanvasClick({
      nowMs: performance.now(),
      suppressUntilMs: suppressCanvasClickUntilRef.current,
      didPan: didPanRef.current,
      isDirectBackgroundClick: isDirectBg,
      isInteractiveTarget
    });

    // Doble toque rápido en lectura -> toggle zoom 100% / 150%
    if (toolMode === "view") {
      if (canClear) setSelectedPinId(null);
      const now = Date.now();
      if (now - lastTapRef.current < 280 && isDirectBg) {
        setZoom((z) => (z > 1.1 ? 1 : 1.5));
      }
      lastTapRef.current = now;
      return;
    }

    if (!canEdit || !stageRef.current) return;
    if (toolMode === "elements") {
      if (canClear) {
        setSelectedElementId(null);
      }
      return;
    }
    if (toolMode === "pins" && canClear) {
      const rect = stageRef.current.getBoundingClientRect();
      const coords = calcularPorcentajeDesdeRect(e.clientX, e.clientY, rect);
      openCreatePinAt(coords);
    }
  };

  const handleSavePin = (e: FormEvent) => {
    e.preventDefault();
    if (!pinTitulo.trim()) {
      showSnackbar({ message: "Ingresá un título para el pin.", tone: "error" });
      return;
    }
    const effectiveTipo: TipoPinMapaPredioDto =
      pinModalTab === "custom" ? "PERSONALIZADO" : pinTipo;

    if (effectiveTipo === "HABITACION" && !pinGrupoId) {
      showSnackbar({
        message: "Seleccioná la habitación que querés vincular.",
        tone: "error"
      });
      return;
    }

    const payload = {
      tipo: effectiveTipo,
      grupoId: effectiveTipo === "HABITACION" ? pinGrupoId : null,
      titulo: pinTitulo.trim(),
      nota: pinNota.trim() || null,
      iconoPersonalizado: pinModalTab === "custom" ? pinIcono : null,
      colorHex: pinModalTab === "custom" ? pinColor : null,
      xPct: pinCoords.xPct,
      yPct: pinCoords.yPct
    };

    if (editingPin) {
      updatePinOptimistic({
        queryClient,
        campamentoId: activeCampamento.id,
        pinId: editingPin.id,
        patch: payload,
        onSavingChange: markSaving,
        onError: () =>
          showSnackbar({
            message: "No se pudo actualizar el pin. Se restauró el valor anterior.",
            tone: "error"
          })
      });
    } else {
      addPinOptimistic({
        queryClient,
        campamentoId: activeCampamento.id,
        datos: payload,
        onSavingChange: markSaving,
        onCreated: (created) => setSelectedPinId(created.id),
        onError: (err) =>
          showSnackbar({
            message:
              err instanceof Error
                ? err.message
                : "No se pudo agregar el pin al mapa.",
            tone: "error"
          })
      });
    }
    setPinModalOpen(false);
  };

  const handleDeletePin = (pin: MapaPredioPinDto) => {
    if (selectedPinId === pin.id) setSelectedPinId(null);
    deletePinOptimistic({
      queryClient,
      campamentoId: activeCampamento.id,
      pinId: pin.id,
      onSavingChange: markSaving,
      onError: () =>
        showSnackbar({
          message: "No se pudo eliminar el pin. Se restauró en el mapa.",
          tone: "error"
        })
    });
  };

  // --- Imagen subida ---
  const uploadFile = async (file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      showSnackbar({
        message: "La imagen del mapa no puede superar los 8 MB.",
        tone: "error"
      });
      return;
    }
    setUploading(true);
    try {
      const updated = await campamentosAdapter.subirMapaImagen(
        activeCampamento.id,
        file
      );
      queryClient.setQueryData(mapaQueryKey(activeCampamento.id), updated);
      showSnackbar({ message: "Plano del predio actualizado.", tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo subir la imagen.",
        tone: "error"
      });
    } finally {
      setUploading(false);
      setPendingReplaceFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteImage = async () => {
    setUploading(true);
    try {
      const updated = await campamentosAdapter.eliminarMapaImagen(
        activeCampamento.id,
        deleteAlsoPins
      );
      queryClient.setQueryData(mapaQueryKey(activeCampamento.id), updated);
      if (deleteAlsoPins) setSelectedPinId(null);
      setDeleteImageOpen(false);
      setDeleteAlsoPins(false);
      showSnackbar({
        message: deleteAlsoPins
          ? "Imagen y pines eliminados."
          : "Imagen eliminada (se conservaron los pines).",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo eliminar la imagen.",
        tone: "error"
      });
    } finally {
      setUploading(false);
    }
  };

  const renderPaletteContent = () => (
    <div className="space-y-4">
      {CATEGORIAS_ELEMENTO_SVG.map((cat) => {
        const items = ELEMENTOS_SVG_CATALOG.filter(
          (i) => i.categoria === cat.id
        );
        return (
          <div key={cat.id} className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {cat.label}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {items.map((item) => (
                <button
                  key={item.tipo}
                  type="button"
                  onClick={() => handleAddElement(item.tipo)}
                  className="flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 text-center transition hover:border-[var(--primary)]/60 active:scale-[0.98]"
                >
                  <div className="h-8 w-12">
                    <SvgMapElement tipo={item.tipo} />
                  </div>
                  <span className="truncate text-[11px] font-medium text-[var(--text)]">
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderPinInspector = (pin: MapaPredioPinDto) => {
    const { Icon, color, meta } = resolvePinVisual(pin);
    const hab = pin.habitacion;
    const cap = hab?.capacidad && hab.capacidad > 0 ? hab.capacidad : null;
    const ocup = hab?.ocupantesCount ?? 0;
    const isFull = cap !== null && ocup >= cap;

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {hab ? (
              <RoomKeyTag color={hab.color?.trim() || color} />
            ) : (
              <span
                style={{ backgroundColor: color }}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/80 text-white"
              >
                <Icon className="h-5 w-5" strokeWidth={1.85} />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {meta.label}
              </p>
              <h3 className="truncate text-[17px] font-bold text-[var(--text)]">
                {pin.titulo}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedPinId(null)}
            aria-label="Cerrar detalle"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] lg:inline-flex"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {pin.nota && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[14px] text-[var(--text)]">
            {pin.nota}
          </div>
        )}

        {hab && (
          <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--bg)]/60 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold tabular-nums text-[var(--text)]">
                {cap
                  ? `${ocup} / ${cap} camas ocupadas`
                  : `${ocup} ocupante${ocup === 1 ? "" : "s"}`}
              </span>
              {isFull && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  Completa
                </span>
              )}
            </div>
            <RoomBedsIllustration occupied={ocup} capacity={cap} />
            {hab.encargados.length > 0 && (
              <p className="text-[12px] text-[var(--text-muted)]">
                <strong className="text-[var(--text)]">Encargado/a:</strong>{" "}
                {hab.encargados.join(", ")}
              </p>
            )}
            {hab.integrantes.length > 0 ? (
              <div className="max-h-56 divide-y divide-[var(--border)] overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                {hab.integrantes.map((m) => (
                  <div
                    key={m.inscripcionId}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"
                  >
                    <span className="truncate font-medium text-[var(--text)]">
                      {m.apellido} {m.nombre}
                      {m.esEncargado && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                          Enc.
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                      {ROL_PARTICIPANTE_LABELS[m.rol]}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[13px] italic text-[var(--text-muted)]">
                Todavía no tiene ocupantes asignados.
              </p>
            )}
            <button
              type="button"
              onClick={() => openGroupsTab("HABITACION")}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
            >
              <Settings2 className="h-4 w-4" />
              <span>Gestionar en Habitaciones</span>
            </button>
          </div>
        )}

        {canEdit && (
          <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => openEditPin(pin)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] text-[13px] font-semibold text-[var(--text)]"
            >
              <Edit3 className="h-4 w-4" />
              <span>Editar</span>
            </button>
            <button
              type="button"
              onClick={() => handleDeletePin(pin)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 text-[13px] font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              <Trash2 className="h-4 w-4" />
              <span>Eliminar</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[14px] text-[var(--text-muted)]">
        Cargando mapa del predio...
      </div>
    );
  }

  const hayImagen = Boolean(imageUrl);
  const hayFondoLienzo = modo === "LIENZO";

  const renderInteractiveStage = (inFullscreen: boolean) => (
    <div
      ref={stageRef}
      onClick={handleStageClick}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      style={{
        width: inFullscreen ? "100%" : `${Math.round(zoom * 100)}%`,
        minWidth: inFullscreen ? undefined : "100%",
        aspectRatio: hayFondoLienzo ? "16 / 10" : undefined,
        transform: inFullscreen
          ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
          : undefined,
        transformOrigin: inFullscreen ? "center center" : undefined,
        touchAction: inFullscreen || toolMode !== "view" ? "none" : "pan-x pan-y",
        backgroundImage: hayFondoLienzo
          ? `linear-gradient(to right, rgba(45,106,79,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(45,106,79,0.09) 1px, transparent 1px)`
          : undefined,
        backgroundSize: hayFondoLienzo ? "4% 6.4%" : undefined
      }}
      className={`relative select-none ${
        hayFondoLienzo
          ? "bg-[#E9F0E4] dark:bg-[#19241D]"
          : "bg-[var(--bg)]"
      } ${inFullscreen ? "max-w-[1200px] rounded-2xl shadow-lg" : ""} ${
        toolMode === "pins" ? "cursor-crosshair" : "cursor-default"
      }`}
    >
      {/* Capa de fondo directa para validar clicks limpios fuera de elementos/pines */}
      <div
        ref={canvasBgRef}
        aria-hidden="true"
        className="absolute inset-0 z-0"
      />

      {!hayFondoLienzo && imageUrl && (
        <img
          src={imageUrl}
          alt="Plano del predio"
          draggable={false}
          className="pointer-events-none relative z-[1] block h-auto w-full rounded-2xl"
        />
      )}

      {/* Elementos SVG en modo Lienzo */}
      {hayFondoLienzo &&
        localElementos
          .slice()
          .sort((a, b) => a.zIndex - b.zIndex)
          .map((el) => {
            const isSel = selectedElementId === el.id && toolMode === "elements";
            const labelPlacement = computeElementLabelPlacement(
              el.yPct,
              el.heightPct
            );
            return (
              <div
                key={el.id}
                data-map-interactive="true"
                style={{
                  left: `${el.xPct}%`,
                  top: `${el.yPct}%`,
                  width: `${el.widthPct}%`,
                  height: `${el.heightPct}%`,
                  zIndex: isSel ? 490 : el.zIndex,
                  transform: `rotate(${el.rotation}deg)`
                }}
                onMouseDown={(ev) => ev.stopPropagation()}
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (toolMode === "elements" && canEdit) {
                    suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
                    setSelectedElementId(el.id);
                    setSelectedPinId(null);
                  }
                }}
                onPointerDown={(ev) => {
                  if (toolMode !== "elements" || !canEdit) return;
                  ev.stopPropagation();
                  pointerStartRef.current = { x: ev.clientX, y: ev.clientY };
                  didDragRef.current = false;
                  suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
                  setSelectedElementId(el.id);
                  setSelectedPinId(null);
                  stageRef.current?.setPointerCapture(ev.pointerId);
                  dragRef.current = {
                    kind: "element-move",
                    id: el.id,
                    startClientX: ev.clientX,
                    startClientY: ev.clientY,
                    originX: el.xPct,
                    originY: el.yPct
                  };
                }}
                className={`absolute flex flex-col items-center justify-center overflow-visible ${
                  toolMode === "elements" && canEdit
                    ? "cursor-move"
                    : "pointer-events-none"
                } ${
                  isSel
                    ? "rounded-lg ring-2 ring-[var(--primary)] ring-offset-2 ring-offset-transparent"
                    : ""
                }`}
              >
                <SvgMapElement
                  tipo={el.tipo}
                  colorOverride={el.colorOverride}
                  className="pointer-events-none h-full w-full"
                />
                {el.etiqueta && (
                  <span
                    style={{ transform: `rotate(${-el.rotation}deg)` }}
                    className={`pointer-events-none absolute left-1/2 -translate-x-1/2 select-none whitespace-nowrap rounded border border-[var(--border)] bg-[var(--surface)]/95 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-[var(--text)] shadow-sm ${
                      labelPlacement === "top"
                        ? "bottom-full mb-1"
                        : "top-full mt-1"
                    }`}
                  >
                    {el.etiqueta}
                  </span>
                )}
                {isSel && (
                  <button
                    type="button"
                    data-map-interactive="true"
                    aria-label="Redimensionar elemento"
                    onMouseDown={(ev) => ev.stopPropagation()}
                    onClick={(ev) => ev.stopPropagation()}
                    onPointerDown={(ev) => {
                      ev.stopPropagation();
                      pointerStartRef.current = { x: ev.clientX, y: ev.clientY };
                      didDragRef.current = true;
                      suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
                      stageRef.current?.setPointerCapture(ev.pointerId);
                      dragRef.current = {
                        kind: "element-resize",
                        id: el.id,
                        startClientX: ev.clientX,
                        startClientY: ev.clientY,
                        originW: el.widthPct,
                        originH: el.heightPct
                      };
                    }}
                    className="absolute -bottom-3 -right-3 z-20 h-7 w-7 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--primary)] shadow"
                  />
                )}
              </div>
            );
          })}

      {/* Pines (disponibles en ambos modos) */}
      {pinesFiltrados.map((pin) => {
        const isRoom = pin.tipo === "HABITACION";
        const pos = localPinPositions[pin.id] ?? {
          xPct: pin.xPct,
          yPct: pin.yPct
        };
        const { Icon, color } = resolvePinVisual(pin);
        const cap = pin.habitacion?.capacidad ?? null;
        const ocup = pin.habitacion?.ocupantesCount ?? 0;
        const isFull = isRoom && cap !== null && cap > 0 && ocup >= cap;
        const isSel = selectedPinId === pin.id;

        return (
          <button
            key={pin.id}
            type="button"
            data-map-interactive="true"
            style={{
              left: `${pos.xPct}%`,
              top: `${pos.yPct}%`,
              backgroundColor: isRoom && isFull ? "#D97706" : color,
              zIndex: isSel ? 600 : 520
            }}
            title={pin.titulo}
            onMouseDown={(ev) => ev.stopPropagation()}
            onClick={(ev) => {
              ev.stopPropagation();
              if (toolMode === "pins" && canEdit) return; // handled on pointerUp
              setSelectedPinId(pin.id);
              setSelectedElementId(null);
            }}
            onPointerDown={(ev) => {
              if (toolMode !== "pins" || !canEdit) return;
              ev.stopPropagation();
              didDragRef.current = false;
              suppressCanvasClick(CANVAS_CLICK_SUPPRESS_MS);
              stageRef.current?.setPointerCapture(ev.pointerId);
              dragRef.current = {
                kind: "pin-move",
                id: pin.id,
                startClientX: ev.clientX,
                startClientY: ev.clientY,
                originX: pos.xPct,
                originY: pos.yPct,
                moved: false
              };
            }}
            className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white font-semibold text-white shadow-sm transition-transform dark:border-[#101412] ${
              isRoom
                ? "min-h-[38px] gap-1 px-2.5 text-[12px] tabular-nums"
                : "h-10 w-10"
            } ${
              toolMode === "pins" && canEdit
                ? "cursor-grab active:cursor-grabbing"
                : "active:scale-95"
            } ${
              isSel
                ? "scale-110 ring-4 ring-[var(--primary)]/40"
                : "hover:scale-105"
            }`}
          >
            <Icon
              className={isRoom ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4"}
              strokeWidth={1.9}
            />
            {isRoom && (
              <span className="whitespace-nowrap">
                {cap ? `${ocup}/${cap}` : `${ocup}`}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  const renderFullscreenPortal = () => {
    if (!isFullscreen || typeof document === "undefined") return null;

    return createPortal(
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Mapa del Predio en pantalla completa"
        className="fixed inset-0 z-[80] flex flex-col bg-[var(--bg)] text-[var(--text)]"
      >
        {/* Barra superior flotante mínima */}
        <div
          style={{
            paddingTop: "max(0.5rem, env(safe-area-inset-top))"
          }}
          className="relative z-20 flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)]/95 px-2.5 pb-2 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setIsFullscreen(false)}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-semibold text-[var(--text)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            <span>Salir</span>
          </button>

          {canEdit ? (
            <div className="inline-flex min-w-0 items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setToolMode("view");
                  setSelectedElementId(null);
                }}
                className={`min-h-[34px] rounded-lg px-2.5 text-[12px] font-semibold ${
                  toolMode === "view"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Lectura
              </button>
              {hayFondoLienzo && (
                <button
                  type="button"
                  onClick={() => {
                    setToolMode("elements");
                    setSelectedPinId(null);
                  }}
                  className={`min-h-[34px] rounded-lg px-2.5 text-[12px] font-semibold ${
                    toolMode === "elements"
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  Elementos
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setToolMode("pins");
                  setSelectedElementId(null);
                }}
                className={`min-h-[34px] rounded-lg px-2.5 text-[12px] font-semibold ${
                  toolMode === "pins"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Pines
              </button>
            </div>
          ) : (
            <div className="flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto">
              {(
                [
                  { id: "ALL", label: "Todos" },
                  { id: "HABITACION", label: "Hab." },
                  { id: "OPERATIVO", label: "Op." }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltro(opt.id)}
                  className={`min-h-[34px] shrink-0 rounded-lg px-2.5 text-[12px] font-semibold ${
                    filtro === opt.id
                      ? "bg-[var(--primary)] text-white"
                      : "bg-[var(--bg)] text-[var(--text-muted)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {canEdit && toolMode !== "view" ? (
            <button
              type="button"
              aria-label={
                toolMode === "elements"
                  ? "Abrir catálogo de elementos"
                  : "Nuevo pin en el centro"
              }
              onClick={() => {
                if (toolMode === "elements") {
                  setPaletteOpenMobile(true);
                } else {
                  openCreatePinAt({ xPct: 50, yPct: 50 });
                }
              }}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary)] text-white"
            >
              <Plus className="h-5 w-5" strokeWidth={2.2} />
            </button>
          ) : (
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center">
              {saveState === "saving" ? (
                <Loader2 className="h-4 w-4 animate-spin text-[var(--primary)]" />
              ) : saveState === "saved" ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : null}
            </span>
          )}
        </div>

        {/* Área interactiva fullscreen (pinch-to-zoom + pan) */}
        <div
          onPointerDown={handleFsViewportPointerDown}
          onPointerMove={handleFsViewportPointerMove}
          onPointerUp={handleFsViewportPointerUp}
          onPointerCancel={handleFsViewportPointerUp}
          className="relative flex flex-1 items-center justify-center overflow-hidden p-3 [touch-action:none]"
        >
          {renderInteractiveStage(true)}

          {/* Controles discretos de zoom */}
          <div
            style={{
              bottom:
                selectedElement && canEdit && hayFondoLienzo && toolMode === "elements"
                  ? "calc(env(safe-area-inset-bottom) + 12px)"
                  : "max(0.75rem, env(safe-area-inset-bottom))"
            }}
            className={`absolute right-3 z-20 inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--surface)]/95 p-0.5 shadow-sm backdrop-blur-sm ${
              selectedElement && canEdit && hayFondoLienzo && toolMode === "elements"
                ? "top-3 bottom-auto"
                : ""
            }`}
          >
            <button
              type="button"
              aria-label="Alejar"
              onClick={(e) => {
                e.stopPropagation();
                setZoom((z) => Math.max(0.6, Math.round((z - 0.2) * 100) / 100));
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="min-w-[46px] text-[11.5px] font-semibold tabular-nums"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="Acercar"
              onClick={(e) => {
                e.stopPropagation();
                setZoom((z) => Math.min(3, Math.round((z + 0.2) * 100) / 100));
              }}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop (>= md): Floating Toolbar compacta estilo Figma/Excalidraw */}
        {canEdit && hayFondoLienzo && toolMode === "elements" && selectedElement && (
          <div className="pointer-events-none fixed bottom-4 left-1/2 z-[85] hidden -translate-x-1/2 md:block">
            <div className="pointer-events-auto">
              <MapaElementFloatingToolbar
                element={selectedElement}
                onChangeLabel={(etiqueta) =>
                  persistElementos(
                    localElementosRef.current.map((el) =>
                      el.id === selectedElement.id ? { ...el, etiqueta } : el
                    ),
                    350
                  )
                }
                onRotate={(rotation) =>
                  persistElementos(
                    localElementosRef.current.map((el) =>
                      el.id === selectedElement.id ? { ...el, rotation } : el
                    ),
                    250
                  )
                }
                onScale={(dir) =>
                  persistElementos(
                    localElementosRef.current.map((el) =>
                      el.id === selectedElement.id
                        ? {
                            ...el,
                            widthPct: clamp(el.widthPct + dir * 2, 4, 100 - el.xPct),
                            heightPct: clamp(el.heightPct + dir * 1.5, 4, 100 - el.yPct)
                          }
                        : el
                    ),
                    250
                  )
                }
                onBringFront={() => handleReorderSelected("front")}
                onSendBack={() => handleReorderSelected("back")}
                onDuplicate={handleDuplicateSelected}
                onDelete={handleDeleteSelectedElement}
                onDone={() => setSelectedElementId(null)}
              />
            </div>
          </div>
        )}

        {/* Mobile (< md): Bottom Sheet colapsable integrado para Inspector de Elemento seleccionado */}
        {canEdit && hayFondoLienzo && toolMode === "elements" && selectedElement && (
          <div
            data-map-interactive="true"
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))"
            }}
            className="relative z-[85] rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] px-3.5 pt-2 shadow-[0_-8px_24px_rgba(0,0,0,0.12)] md:hidden"
          >
            <button
              type="button"
              onClick={() => setFsInspectorCollapsed((v) => !v)}
              className="mb-2 flex w-full items-center justify-between gap-2 py-1 text-left"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-1 w-7 rounded-full bg-[var(--border)]" />
                <span className="truncate text-[13px] font-semibold text-[var(--text)]">
                  {selectedElement.etiqueta || ELEMENTOS_SVG_MAP[selectedElement.tipo]?.label || "Elemento"}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--text-muted)]">
                {fsInspectorCollapsed ? (
                  <>
                    Expandir <ChevronUp className="h-4 w-4" />
                  </>
                ) : (
                  <>
                    Ocultar <ChevronDown className="h-4 w-4" />
                  </>
                )}
              </span>
            </button>

            {!fsInspectorCollapsed && (
              <div className="space-y-2.5 pb-1">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={60}
                    value={selectedElement.etiqueta ?? ""}
                    onChange={(e) => {
                      const etiqueta = e.target.value;
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id ? { ...el, etiqueta } : el
                        ),
                        350
                      );
                    }}
                    placeholder="Etiqueta (ej. Cancha 1)"
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedElementId(null)}
                    className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12.5px] font-semibold"
                  >
                    <X className="h-4 w-4" />
                    <span>Listo</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id
                            ? { ...el, rotation: (el.rotation + 270) % 360 }
                            : el
                        ),
                        250
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-semibold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>-90°</span>
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={selectedElement.rotation}
                    aria-label="Rotación"
                    onChange={(e) => {
                      const rotation = Number(e.target.value);
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id ? { ...el, rotation } : el
                        ),
                        350
                      );
                    }}
                    className="min-w-0 flex-1 accent-[var(--primary)]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id
                            ? { ...el, rotation: (el.rotation + 90) % 360 }
                            : el
                        ),
                        250
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[12px] font-semibold"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>+90°</span>
                  </button>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  <button
                    type="button"
                    aria-label="Reducir tamaño"
                    onClick={() =>
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id
                            ? {
                                ...el,
                                widthPct: clamp(el.widthPct - 2, 4, 100 - el.xPct),
                                heightPct: clamp(el.heightPct - 1.5, 4, 100 - el.yPct)
                              }
                            : el
                        ),
                        250
                      )
                    }
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Aumentar tamaño"
                    onClick={() =>
                      persistElementos(
                        localElementos.map((el) =>
                          el.id === selectedElement.id
                            ? {
                                ...el,
                                widthPct: clamp(el.widthPct + 2, 4, 100 - el.xPct),
                                heightPct: clamp(el.heightPct + 1.5, 4, 100 - el.yPct)
                              }
                            : el
                        ),
                        250
                      )
                    }
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReorderSelected("front")}
                    title="Traer al frente"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReorderSelected("back")}
                    title="Enviar atrás"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    title="Duplicar"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelectedElement}
                    title="Eliminar"
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-900/60 dark:bg-red-950/30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>,
      document.body
    );
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          if (imageUrl && pines.length > 0) setPendingReplaceFile(f);
          else void uploadFile(f);
        }}
      />

      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[var(--text)] md:text-[22px]">
            Mapa del Predio
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[13px] text-[var(--text-muted)]">
            <span className="tabular-nums">
              {pines.filter((p) => p.tipo === "HABITACION").length} habitaciones ·{" "}
              {pines.filter((p) => p.tipo !== "HABITACION").length} puntos operativos
            </span>
            {saveState === "saving" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                <Loader2 className="h-3 w-3 animate-spin" />
                Guardando...
              </span>
            )}
            {saveState === "saved" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Check className="h-3 w-3" />
                Guardado
              </span>
            )}
          </div>
        </div>

        {(hayFondoLienzo || hayImagen) && (
          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3.5 text-[13px] font-semibold text-white transition hover:opacity-95"
          >
            <Maximize2 className="h-4 w-4" strokeWidth={2} />
            <span>Pantalla completa</span>
          </button>
        )}

        {/* Selector Imagen subida <-> Diseñar mapa (Lienzo) */}
        {canEdit && (
          <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            {(
              [
                { id: "IMAGEN", label: "Imagen subida" },
                { id: "LIENZO", label: "Diseñar mapa (Lienzo)" }
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSwitchMode(m.id)}
                className={`min-h-[38px] rounded-lg px-3 text-[13px] font-semibold transition ${
                  modo === m.id
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)] hover:text-[var(--text)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Modo sin conexión: viendo la copia offline del plano y pines.</span>
        </div>
      )}

      {/* Barra de herramientas */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
        {/* Filtros de pines */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: "ALL", label: "Todos" },
              { id: "HABITACION", label: "Habitaciones" },
              { id: "OPERATIVO", label: "Operativos" }
            ] as const
          ).map((opt) => {
            const count = filtrarPinesMapa(pines, opt.id).length;
            const active = filtro === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFiltro(opt.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? "bg-white/20" : "bg-[var(--surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Modos de edición + Zoom */}
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <div className="inline-flex rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setToolMode("view");
                  setSelectedElementId(null);
                }}
                className={`min-h-[36px] rounded-lg px-2.5 text-[12px] font-semibold ${
                  toolMode === "view"
                    ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                    : "text-[var(--text-muted)]"
                }`}
              >
                Lectura
              </button>
              {hayFondoLienzo && (
                <button
                  type="button"
                  onClick={() => {
                    setToolMode("elements");
                    setSelectedPinId(null);
                  }}
                  className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold ${
                    toolMode === "elements"
                      ? "bg-[var(--primary)] text-white"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Elementos</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setToolMode("pins");
                  setSelectedElementId(null);
                }}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold ${
                  toolMode === "pins"
                    ? "bg-[var(--primary)] text-white"
                    : "text-[var(--text-muted)]"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>Editar pines</span>
              </button>
            </div>
          )}

          {canEdit && hayFondoLienzo && toolMode === "elements" && (
            <>
              <button
                type="button"
                onClick={handleToggleGridSnap}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold ${
                  gridSnap
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                }`}
              >
                <Grid className="h-3.5 w-3.5" />
                <span>Snap grilla</span>
              </button>
              <button
                type="button"
                onClick={() => setPaletteOpenMobile(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--primary)] px-3 text-[12px] font-semibold text-white lg:hidden"
              >
                <Plus className="h-4 w-4" />
                <span>Agregar bloque</span>
              </button>
            </>
          )}

          {canEdit && !hayFondoLienzo && hayImagen && (
            <>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[12px] font-semibold text-[var(--text)] disabled:opacity-60"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reemplazar</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => setDeleteImageOpen(true)}
                aria-label="Eliminar imagen"
                className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-red-200 text-red-600 dark:border-red-900/60"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}

          {(hayFondoLienzo || hayImagen) && (
            <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                aria-label="Alejar"
                onClick={() =>
                  setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="min-w-[48px] text-[12px] font-semibold tabular-nums"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Acercar"
                onClick={() =>
                  setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))
                }
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Guía contextual */}
      {canEdit && toolMode === "pins" && (hayFondoLienzo || hayImagen) && (
        <div className="rounded-xl border border-[var(--primary)]/35 bg-[var(--primary-soft)] px-3.5 py-2 text-[13px] text-[var(--text)]">
          Tocá cualquier punto libre para agregar un pin, o <strong>arrastrá</strong> los pines existentes para moverlos.
        </div>
      )}

      {/* Mobile (< md) fuera de fullscreen: barra compacta de edición */}
      {canEdit && hayFondoLienzo && toolMode === "elements" && selectedElement && !isFullscreen && (
        <div
          data-map-interactive="true"
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="space-y-2 rounded-2xl border border-[var(--primary)]/35 bg-[var(--surface)] p-2.5 md:hidden"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={60}
              value={selectedElement.etiqueta ?? ""}
              onChange={(e) => {
                const etiqueta = e.target.value;
                persistElementos(
                  localElementosRef.current.map((el) =>
                    el.id === selectedElement.id ? { ...el, etiqueta } : el
                  ),
                  350
                );
              }}
              placeholder="Etiqueta (ej. Cancha 1)"
              className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
            <button
              type="button"
              onClick={() => setSelectedElementId(null)}
              className="inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-[12.5px] font-semibold text-white"
            >
              <Check className="h-4 w-4" />
              <span>Listo</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Rotar -90 grados"
                onClick={() =>
                  persistElementos(
                    localElementosRef.current.map((el) =>
                      el.id === selectedElement.id
                        ? { ...el, rotation: (el.rotation + 270) % 360 }
                        : el
                    ),
                    250
                  )
                }
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Rotar +90 grados"
                onClick={() =>
                  persistElementos(
                    localElementosRef.current.map((el) =>
                      el.id === selectedElement.id
                        ? { ...el, rotation: (el.rotation + 90) % 360 }
                        : el
                    ),
                    250
                  )
                }
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDuplicateSelected}
                aria-label="Duplicar"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <Copy className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleReorderSelected("front")}
                aria-label="Traer al frente"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => handleReorderSelected("back")}
                aria-label="Enviar atrás"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--bg)]"
              >
                <ArrowDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleDeleteSelectedElement}
                aria-label="Eliminar elemento"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 dark:border-red-900/60 dark:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cuerpo principal: estado vacío (modo IMAGEN sin foto) o editor/visor */}
      {!hayFondoLienzo && !hayImagen ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-5 py-14 text-center">
          <span className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <MapIcon className="h-7 w-7" strokeWidth={1.6} />
          </span>
          <h2 className="text-[18px] font-bold text-[var(--text)]">
            Configurá el mapa del predio
          </h2>
          <p className="mt-1 max-w-md text-[14px] text-[var(--text-muted)]">
            Podés subir una foto/croquis del lugar (PNG, JPG o WebP hasta 8 MB) o diseñar un plano 2D propio con bloques de cabañas, canchas, pileta y pinos.
          </p>
          {canEdit && (
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-[14px] font-semibold text-white"
              >
                <ImagePlus className="h-4 w-4" />
                <span>{uploading ? "Subiendo..." : "Subir imagen del predio"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSwitchMode("LIENZO");
                  setToolMode("elements");
                }}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-5 text-[14px] font-semibold text-[var(--text)]"
              >
                <Layers className="h-4 w-4 text-[var(--primary)]" />
                <span>Diseñar mapa (Lienzo 2D)</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 ${
            canEdit && hayFondoLienzo && toolMode === "elements"
              ? "lg:grid-cols-[260px_minmax(0,1fr)_300px]"
              : "lg:grid-cols-[minmax(0,1fr)_320px]"
          }`}
        >
          {/* Paleta lateral desktop en modo Elementos */}
          {canEdit && hayFondoLienzo && toolMode === "elements" && (
            <aside className="hidden max-h-[75vh] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 pb-4 pt-4 lg:block">
              <p className="mb-3 pt-0.5 text-[13px] font-bold leading-snug text-[var(--text)]">
                Catálogo de elementos
              </p>
              {renderPaletteContent()}
            </aside>
          )}

          {/* Lienzo / Imagen interactiva */}
          <div className="relative min-w-0">
            <div
              className="relative overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-2"
              style={{ maxHeight: "75vh" }}
            >
              {isFullscreen ? (
                <div className="flex min-h-[260px] items-center justify-center rounded-xl text-[13px] text-[var(--text-muted)]">
                  Mapa abierto en pantalla completa...
                </div>
              ) : (
                renderInteractiveStage(false)
              )}
            </div>

            {canEdit &&
              hayFondoLienzo &&
              toolMode === "elements" &&
              selectedElement &&
              !isFullscreen && (
                <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 hidden -translate-x-1/2 md:block">
                  <div className="pointer-events-auto">
                    <MapaElementFloatingToolbar
                      element={selectedElement}
                      onChangeLabel={(etiqueta) =>
                        persistElementos(
                          localElementosRef.current.map((el) =>
                            el.id === selectedElement.id ? { ...el, etiqueta } : el
                          ),
                          350
                        )
                      }
                      onRotate={(rotation) =>
                        persistElementos(
                          localElementosRef.current.map((el) =>
                            el.id === selectedElement.id ? { ...el, rotation } : el
                          ),
                          250
                        )
                      }
                      onScale={(dir) =>
                        persistElementos(
                          localElementosRef.current.map((el) =>
                            el.id === selectedElement.id
                              ? {
                                  ...el,
                                  widthPct: clamp(el.widthPct + dir * 2, 4, 100 - el.xPct),
                                  heightPct: clamp(el.heightPct + dir * 1.5, 4, 100 - el.yPct)
                                }
                              : el
                          ),
                          250
                        )
                      }
                      onBringFront={() => handleReorderSelected("front")}
                      onSendBack={() => handleReorderSelected("back")}
                      onDuplicate={handleDuplicateSelected}
                      onDelete={handleDeleteSelectedElement}
                      onDone={() => setSelectedElementId(null)}
                    />
                  </div>
                </div>
              )}
          </div>

          {/* Panel lateral inspector desktop */}
          <aside className="hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:block">
            {selectedPin ? (
              renderPinInspector(selectedPin)
            ) : (
              <div className="flex min-h-[220px] flex-col items-center justify-center text-center">
                <MapPin className="mb-2 h-8 w-8 text-[var(--text-muted)]" strokeWidth={1.5} />
                <p className="text-[14px] font-semibold text-[var(--text)]">
                  Inspector del predio
                </p>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  Tocá una habitación para ver camitas y ocupantes en vivo, o un punto operativo para consultar su nota.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {renderFullscreenPortal()}

      {/* BottomSheet mobile de detalle de pin */}
      <div className={isFullscreen ? "" : "lg:hidden"}>
        <BottomSheet
          open={Boolean(selectedPin)}
          onClose={() => setSelectedPinId(null)}
          title={selectedPin?.titulo ?? "Detalle"}
          zIndexClass={isFullscreen ? "z-[95]" : "z-50"}
        >
          {selectedPin && renderPinInspector(selectedPin)}
        </BottomSheet>
      </div>

      {/* BottomSheet mobile paleta de bloques SVG */}
      <BottomSheet
        open={paletteOpenMobile}
        onClose={() => setPaletteOpenMobile(false)}
        title="Agregar elemento al plano"
        subtitle="Tocá un bloque para colocarlo en el lienzo"
        zIndexClass={isFullscreen ? "z-[95]" : "z-50"}
      >
        {renderPaletteContent()}
      </BottomSheet>

      {/* Confirmación reemplazo imagen */}
      <BottomSheet
        open={Boolean(pendingReplaceFile)}
        onClose={() => setPendingReplaceFile(null)}
        title="Reemplazar imagen del plano"
        zIndexClass={isFullscreen ? "z-[95]" : "z-50"}
      >
        <div className="space-y-4">
          <p className="text-[14px]">
            Se conservarán los <strong className="tabular-nums">{pines.length} pines</strong>. Si cambia el encuadre, arrastralos a su nueva ubicación.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPendingReplaceFile(null)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] text-[14px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => pendingReplaceFile && void uploadFile(pendingReplaceFile)}
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white"
            >
              Reemplazar
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Confirmación eliminar imagen */}
      <BottomSheet
        open={deleteImageOpen}
        onClose={() => setDeleteImageOpen(false)}
        title="Eliminar imagen del plano"
      >
        <div className="space-y-4">
          <p className="text-[14px]">¿Querés quitar la imagen subida del predio?</p>
          {pines.length > 0 && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[14px]">
              <input
                type="checkbox"
                checked={deleteAlsoPins}
                onChange={(e) => setDeleteAlsoPins(e.target.checked)}
                className="h-5 w-5 accent-red-600"
              />
              <span>Eliminar también los {pines.length} pines</span>
            </label>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeleteImageOpen(false)}
              className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] text-[14px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => void handleDeleteImage()}
              className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-[14px] font-semibold text-white"
            >
              Eliminar
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Modal Crear / Editar Pin (Predeterminados + Personalizado) */}
      <BottomSheet
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={editingPin ? "Editar pin" : "Nuevo pin en el mapa"}
        subtitle={`Posición: ${pinCoords.xPct.toFixed(1)}% · ${pinCoords.yPct.toFixed(1)}%`}
        zIndexClass={isFullscreen ? "z-[95]" : "z-50"}
      >
        <form onSubmit={handleSavePin} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1">
            <button
              type="button"
              onClick={() => setPinModalTab("preset")}
              className={`min-h-[38px] rounded-lg text-[13px] font-semibold ${
                pinModalTab === "preset"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                  : "text-[var(--text-muted)]"
              }`}
            >
              Predeterminado
            </button>
            <button
              type="button"
              onClick={() => setPinModalTab("custom")}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg text-[13px] font-semibold ${
                pinModalTab === "custom"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-sm"
                  : "text-[var(--text-muted)]"
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Personalizado</span>
            </button>
          </div>

          {pinModalTab === "preset" ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_PRESET_TYPES.map((t) => {
                  const meta = PRESET_PIN_META[t];
                  const Icon = ICON_REGISTRY[meta.defaultIcon];
                  const active = pinTipo === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setPinTipo(t);
                        if (t === "HABITACION") {
                          const first = habitacionesDisponibles[0];
                          setPinGrupoId(first?.id ?? "");
                          setPinTitulo(first?.nombre ?? "");
                        } else {
                          setPinGrupoId("");
                          if (!editingPin) setPinTitulo(meta.defaultTitle);
                        }
                      }}
                      className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center text-[11px] font-semibold ${
                        active
                          ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                          : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span className="truncate">{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>

              {pinTipo === "HABITACION" && (
                <div>
                  <label className="mb-1 block text-[13px] font-semibold">
                    Habitación vinculada *
                  </label>
                  {habitacionesDisponibles.length === 0 ? (
                    <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                      Todas las habitaciones ya están ubicadas o no creaste habitaciones aún.
                    </p>
                  ) : (
                    <select
                      value={pinGrupoId}
                      onChange={(e) => {
                        const gid = e.target.value;
                        setPinGrupoId(gid);
                        const h = habitacionesDisponibles.find((x) => x.id === gid);
                        if (h) setPinTitulo(h.nombre);
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
                    >
                      <option value="">Seleccioná una habitación...</option>
                      {habitacionesDisponibles.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.nombre} ({h.integrantesIds.length}
                          {h.capacidad ? `/${h.capacidad}` : ""})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {/* Galería curada de íconos Lucide */}
              <div className="max-h-48 space-y-2.5 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2.5">
                {ICON_CATEGORIES.map((cat) => (
                  <div key={cat.id}>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {cat.label}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {cat.icons.map((iconName) => {
                        const IconComp = ICON_REGISTRY[iconName];
                        const active = pinIcono === iconName;
                        return (
                          <button
                            key={iconName}
                            type="button"
                            onClick={() => setPinIcono(iconName)}
                            title={iconName}
                            style={
                              active
                                ? { backgroundColor: pinColor, borderColor: pinColor }
                                : undefined
                            }
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border ${
                              active
                                ? "text-white"
                                : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                            }`}
                          >
                            <IconComp className="h-4 w-4" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Paleta sobria de 12 colores + color libre */}
              <div>
                <p className="mb-1.5 text-[12px] font-semibold text-[var(--text)]">
                  Color del pin
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {SAAC_MAP_PALETTE.map((swatch) => (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.label}
                      aria-label={swatch.label}
                      onClick={() => setPinColor(swatch.hex)}
                      style={{ backgroundColor: swatch.hex }}
                      className={`h-8 w-8 rounded-full border-2 ${
                        pinColor.toUpperCase() === swatch.hex
                          ? "scale-110 border-[var(--text)] ring-2 ring-[var(--primary)]/30"
                          : "border-white dark:border-[#101412]"
                      }`}
                    />
                  ))}
                  <label className="inline-flex h-8 w-8 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface)]">
                    <input
                      type="color"
                      value={pinColor}
                      aria-label="Color personalizado"
                      onChange={(e) => setPinColor(e.target.value)}
                      className="h-10 w-10 cursor-pointer border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Título / Etiqueta *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={pinTitulo}
              onChange={(e) => setPinTitulo(e.target.value)}
              placeholder="Ej. Generador · Carpa Juvenil"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px]"
            />
          </div>

          <div>
            <label className="mb-1 block text-[13px] font-semibold">
              Nota operativa (opcional)
            </label>
            <textarea
              rows={2}
              maxLength={255}
              value={pinNota}
              onChange={(e) => setPinNota(e.target.value)}
              placeholder="Ej. Encargado: Marcos · Abierto 24hs"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px]"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPinModalOpen(false)}
              className="min-h-[46px] flex-1 rounded-xl border border-[var(--border)] text-[14px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                pinModalTab === "preset" && pinTipo === "HABITACION" && !pinGrupoId
              }
              className="min-h-[46px] flex-1 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {editingPin ? "Guardar" : "Ubicar pin"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
