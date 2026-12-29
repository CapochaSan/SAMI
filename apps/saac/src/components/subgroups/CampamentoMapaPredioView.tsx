import {
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bath,
  BedDouble,
  Cross,
  Edit3,
  Flag,
  HeartPulse,
  ImagePlus,
  Map as MapIcon,
  MapPin,
  Minus,
  Move,
  Plus,
  RotateCcw,
  Settings2,
  Sparkles,
  Trash2,
  Trophy,
  Utensils,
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
  useMapaPredioQuery
} from "@/hooks/useCampamentosQueries";
import {
  calcularPorcentajeDesdeRect,
  filtrarPinesMapa,
  PIN_MAPA_TIPOS_LIST,
  PIN_MAPA_TIPOS_META,
  type FiltroMapaPredio
} from "@/lib/mapa-predio.utils";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useSnackbarStore } from "@/store/useSnackbarStore";
import {
  ROL_PARTICIPANTE_LABELS,
  type GrupoConIntegrantes,
  type MapaPredioPinDto,
  type TipoPinMapaPredioDto
} from "@/types/campamentos";

function renderPinIcon(tipo: TipoPinMapaPredioDto, className = "h-4 w-4") {
  switch (tipo) {
    case "HABITACION":
      return <BedDouble className={className} strokeWidth={1.9} />;
    case "COMEDOR":
      return <Utensils className={className} strokeWidth={1.9} />;
    case "BOTIQUIN":
      return <HeartPulse className={className} strokeWidth={1.9} />;
    case "BANOS":
      return <Bath className={className} strokeWidth={1.9} />;
    case "PUNTO_ENCUENTRO":
      return <Flag className={className} strokeWidth={1.9} />;
    case "DEPORTES":
      return <Trophy className={className} strokeWidth={1.9} />;
    case "ACTIVIDAD":
      return <Sparkles className={className} strokeWidth={1.9} />;
    case "RESTRINGIDA":
      return <AlertTriangle className={className} strokeWidth={1.9} />;
    default:
      return <MapPin className={className} strokeWidth={1.9} />;
  }
}

export interface CampamentoMapaPredioViewProps {
  campamentoId: string;
  gruposHabitacion: GrupoConIntegrantes[];
  canEdit: boolean;
  onManageRoom?: (grupoId: string) => void;
}

export function CampamentoMapaPredioView({
  campamentoId,
  gruposHabitacion,
  canEdit,
  onManageRoom
}: CampamentoMapaPredioViewProps) {
  const isOnline = useAppStore((s) => s.isOnline);
  const showSnackbar = useSnackbarStore((s) => s.show);
  const queryClient = useQueryClient();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const { data: mapa, isLoading } = useMapaPredioQuery(campamentoId);
  const pines = useMemo(() => mapa?.pines ?? [], [mapa]);
  const imageUrl = resolveMapaImageUrl(mapa?.mapaPredioUrl);

  const [filtro, setFiltro] = useState<FiltroMapaPredio>("ALL");
  const [zoom, setZoom] = useState(1);
  const [editMode, setEditMode] = useState(false);
  const [movingPinId, setMovingPinId] = useState<string | null>(null);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  // Estado modal subida / reemplazo / eliminación de imagen
  const [uploading, setUploading] = useState(false);
  const [pendingReplaceFile, setPendingReplaceFile] = useState<File | null>(null);
  const [deleteImageOpen, setDeleteImageOpen] = useState(false);
  const [deleteAlsoPins, setDeleteAlsoPins] = useState(false);

  // Modal crear / editar pin
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [editingPin, setEditingPin] = useState<MapaPredioPinDto | null>(null);
  const [pinTipo, setPinTipo] = useState<TipoPinMapaPredioDto>("HABITACION");
  const [pinGrupoId, setPinGrupoId] = useState<string>("");
  const [pinTitulo, setPinTitulo] = useState("");
  const [pinNota, setPinNota] = useState("");
  const [pinCoords, setPinCoords] = useState<{ xPct: number; yPct: number }>({
    xPct: 50,
    yPct: 50
  });
  const [savingPin, setSavingPin] = useState(false);

  const pinesFiltrados = useMemo(
    () => filtrarPinesMapa(pines, filtro),
    [pines, filtro]
  );

  const selectedPin = useMemo(
    () => (selectedPinId ? pines.find((p) => p.id === selectedPinId) ?? null : null),
    [pines, selectedPinId]
  );

  const movingPin = useMemo(
    () => (movingPinId ? pines.find((p) => p.id === movingPinId) ?? null : null),
    [pines, movingPinId]
  );

  const habitacionesDisponibles = useMemo(() => {
    const usadas = new Set(
      pines
        .filter((p) => p.grupoId && (!editingPin || p.id !== editingPin.id))
        .map((p) => p.grupoId!)
    );
    return gruposHabitacion
      .filter((h) => !usadas.has(h.id))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  }, [gruposHabitacion, pines, editingPin]);

  const invalidateMapa = () =>
    queryClient.invalidateQueries({ queryKey: ["mapa-predio", campamentoId] });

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
      await campamentosAdapter.subirMapaImagen(campamentoId, file);
      await invalidateMapa();
      showSnackbar({
        message: "Plano del predio guardado correctamente.",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error
            ? err.message
            : "No se pudo subir la imagen del plano.",
        tone: "error"
      });
    } finally {
      setUploading(false);
      setPendingReplaceFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    if (imageUrl && pines.length > 0) {
      setPendingReplaceFile(file);
      return;
    }
    void uploadFile(file);
  };

  const handleDeleteImage = async () => {
    setUploading(true);
    try {
      await campamentosAdapter.eliminarMapaImagen(campamentoId, deleteAlsoPins);
      await invalidateMapa();
      if (deleteAlsoPins) {
        setSelectedPinId(null);
      }
      setDeleteImageOpen(false);
      setDeleteAlsoPins(false);
      showSnackbar({
        message: deleteAlsoPins
          ? "Se eliminaron el plano y sus pines."
          : "Se eliminó la imagen del plano (se conservaron los pines).",
        tone: "success"
      });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo eliminar el plano.",
        tone: "error"
      });
    } finally {
      setUploading(false);
    }
  };

  const openCreatePinAt = (coords: { xPct: number; yPct: number }) => {
    const usadas = new Set(pines.filter((p) => p.grupoId).map((p) => p.grupoId!));
    const firstRoom = gruposHabitacion.find((h) => !usadas.has(h.id));
    setEditingPin(null);
    setPinCoords(coords);
    if (firstRoom) {
      setPinTipo("HABITACION");
      setPinGrupoId(firstRoom.id);
      setPinTitulo(firstRoom.nombre);
    } else {
      setPinTipo("PUNTO_ENCUENTRO");
      setPinGrupoId("");
      setPinTitulo(PIN_MAPA_TIPOS_META.PUNTO_ENCUENTRO.defaultTitle);
    }
    setPinNota("");
    setPinModalOpen(true);
  };

  const openEditPin = (pin: MapaPredioPinDto) => {
    setEditingPin(pin);
    setPinTipo(pin.tipo);
    setPinGrupoId(pin.grupoId ?? "");
    setPinTitulo(pin.titulo);
    setPinNota(pin.nota ?? "");
    setPinCoords({ xPct: pin.xPct, yPct: pin.yPct });
    setPinModalOpen(true);
  };

  const handleImageClick = async (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!canEdit || !isOnline || !imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    const coords = calcularPorcentajeDesdeRect(e.clientX, e.clientY, rect);

    if (movingPinId) {
      const targetId = movingPinId;
      setMovingPinId(null);
      try {
        await campamentosAdapter.actualizarPinMapa(campamentoId, targetId, coords);
        await invalidateMapa();
        showSnackbar({
          message: "Pin reposicionado correctamente.",
          tone: "success"
        });
      } catch (err) {
        showSnackbar({
          message:
            err instanceof Error ? err.message : "No se pudo mover el pin.",
          tone: "error"
        });
      }
      return;
    }

    if (editMode) {
      openCreatePinAt(coords);
    }
  };

  const handleSavePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinTitulo.trim()) {
      showSnackbar({ message: "Ingresá un título para el pin.", tone: "error" });
      return;
    }
    if (pinTipo === "HABITACION" && !pinGrupoId) {
      showSnackbar({
        message: "Seleccioná la habitación para vincular este pin.",
        tone: "error"
      });
      return;
    }

    setSavingPin(true);
    try {
      if (editingPin) {
        await campamentosAdapter.actualizarPinMapa(campamentoId, editingPin.id, {
          tipo: pinTipo,
          grupoId: pinTipo === "HABITACION" ? pinGrupoId : null,
          titulo: pinTitulo.trim(),
          nota: pinNota.trim() || null,
          xPct: pinCoords.xPct,
          yPct: pinCoords.yPct
        });
        showSnackbar({ message: "Pin actualizado.", tone: "success" });
      } else {
        const created = await campamentosAdapter.crearPinMapa(campamentoId, {
          tipo: pinTipo,
          grupoId: pinTipo === "HABITACION" ? pinGrupoId : null,
          titulo: pinTitulo.trim(),
          nota: pinNota.trim() || null,
          xPct: pinCoords.xPct,
          yPct: pinCoords.yPct
        });
        setSelectedPinId(created.id);
        showSnackbar({ message: "Pin agregado al mapa.", tone: "success" });
      }
      await invalidateMapa();
      setPinModalOpen(false);
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo guardar el pin.",
        tone: "error"
      });
    } finally {
      setSavingPin(false);
    }
  };

  const handleDeletePin = async (pin: MapaPredioPinDto) => {
    try {
      await campamentosAdapter.eliminarPinMapa(campamentoId, pin.id);
      if (selectedPinId === pin.id) setSelectedPinId(null);
      if (movingPinId === pin.id) setMovingPinId(null);
      await invalidateMapa();
      showSnackbar({ message: `Pin "${pin.titulo}" eliminado.`, tone: "success" });
    } catch (err) {
      showSnackbar({
        message:
          err instanceof Error ? err.message : "No se pudo eliminar el pin.",
        tone: "error"
      });
    }
  };

  const renderPinDetailBody = (pin: MapaPredioPinDto) => {
    const meta = PIN_MAPA_TIPOS_META[pin.tipo];
    const hab = pin.habitacion;
    const cap = hab?.capacidad && hab.capacidad > 0 ? hab.capacidad : null;
    const ocup = hab?.ocupantesCount ?? 0;
    const isFull = cap !== null && ocup >= cap;

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {hab ? (
              <RoomKeyTag color={hab.color?.trim() || "#2D6A4F"} />
            ) : (
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.badgeClass}`}
              >
                {renderPinIcon(pin.tipo, "h-5 w-5")}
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
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] lg:inline-flex"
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
                Esta habitación todavía no tiene ocupantes asignados.
              </p>
            )}

            {onManageRoom && (
              <button
                type="button"
                onClick={() => {
                  setSelectedPinId(null);
                  onManageRoom(hab.id);
                }}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--text)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
              >
                <Settings2 className="h-4 w-4" />
                <span>Gestionar integrantes</span>
              </button>
            )}
          </div>
        )}

        {canEdit && isOnline && (
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-3">
            <button
              type="button"
              onClick={() => openEditPin(pin)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 text-[12px] font-semibold text-[var(--text)]"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Editar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMovingPinId(pin.id);
                setEditMode(true);
                setSelectedPinId(null);
                showSnackbar({
                  message: `Tocá la nueva ubicación de "${pin.titulo}" en el mapa.`,
                  tone: "info"
                });
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2 text-[12px] font-semibold text-[var(--text)]"
            >
              <Move className="h-3.5 w-3.5" />
              <span>Mover</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDeletePin(pin)}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-2 text-[12px] font-semibold text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Quitar</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[14px] text-[var(--text-muted)]">
        Cargando mapa del predio...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Input oculto para subir plano */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => handleFileChange(e.target.files?.[0])}
      />

      {/* Aviso offline */}
      {!isOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            Modo sin conexión: viendo la última copia guardada del plano y pines.
          </span>
        </div>
      )}

      {/* Barra de controles */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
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
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold transition-colors ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-[var(--surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {imageUrl && (
            <div className="inline-flex items-center rounded-xl border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                aria-label="Alejar mapa"
                onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text)] hover:bg-[var(--surface)]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="min-w-[52px] px-1.5 text-[12px] font-semibold tabular-nums text-[var(--text)]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Acercar mapa"
                onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text)] hover:bg-[var(--surface)]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          )}

          {canEdit && isOnline && imageUrl && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditMode((v) => !v);
                  setMovingPinId(null);
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold ${
                  editMode
                    ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--primary)]"
                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text)]"
                }`}
              >
                <MapPin className="h-4 w-4" />
                <span>{editMode ? "Editando pines" : "Editar pines"}</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[13px] font-semibold text-[var(--text)] disabled:opacity-60"
              >
                <ImagePlus className="h-4 w-4" />
                <span className="hidden sm:inline">Reemplazar</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => setDeleteImageOpen(true)}
                aria-label="Eliminar imagen del mapa"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Banner guía en modo edición / mover */}
      {canEdit && isOnline && (editMode || movingPin) && imageUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--primary)]/40 bg-[var(--primary-soft)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--text)]">
          <span>
            {movingPin
              ? `Tocá la nueva ubicación en el mapa para mover "${movingPin.titulo}".`
              : "Tocá cualquier punto del plano para agregar una habitación o punto operativo."}
          </span>
          {movingPin && (
            <button
              type="button"
              onClick={() => setMovingPinId(null)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[12px] font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Cancelar</span>
            </button>
          )}
        </div>
      )}

      {/* Estado vacío si no hay imagen */}
      {!imageUrl ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-5 py-12 text-center">
          <span className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]">
            <MapIcon className="h-7 w-7" strokeWidth={1.6} />
          </span>
          <h3 className="text-[17px] font-bold text-[var(--text)]">
            Todavía no hay plano del predio
          </h3>
          <p className="mt-1 max-w-md text-[14px] text-[var(--text-muted)]">
            Subí una foto aérea, croquis o plano (PNG, JPG o WebP hasta 8 MB) para ubicar habitaciones, comedor, botiquín y puntos clave.
          </p>
          {canEdit && isOnline ? (
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[var(--primary)] px-5 text-[14px] font-semibold text-white hover:bg-[var(--primary-hover)] disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4" />
              <span>
                {uploading ? "Subiendo plano..." : "Subir plano o imagen del predio"}
              </span>
            </button>
          ) : (
            <p className="mt-3 text-[12px] text-[var(--text-muted)]">
              Pedile a un Administrador o Logística que cargue el plano.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* Viewport con scroll/zoom aislado de SwipeableTabPager */}
          <div
            data-horizontal-scroll="true"
            data-no-swipe="true"
            className="relative overflow-auto rounded-2xl border border-[var(--border)] bg-[var(--bg)]"
            style={{ maxHeight: "72vh", touchAction: "pan-x pan-y" }}
          >
            <div
              onClick={(e) => void handleImageClick(e)}
              style={{ width: `${Math.round(zoom * 100)}%`, minWidth: "100%" }}
              className={`relative select-none ${
                editMode || movingPin ? "cursor-crosshair" : "cursor-default"
              }`}
            >
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Plano del predio del campamento"
                draggable={false}
                className="block h-auto w-full rounded-2xl"
              />

              {pinesFiltrados.map((pin) => {
                const isRoom = pin.tipo === "HABITACION";
                const isSelected = selectedPinId === pin.id;
                const cap = pin.habitacion?.capacidad ?? null;
                const ocup = pin.habitacion?.ocupantesCount ?? 0;
                const isFull = isRoom && cap !== null && cap > 0 && ocup >= cap;
                const meta = PIN_MAPA_TIPOS_META[pin.tipo];

                return (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      if (movingPinId) return;
                      setSelectedPinId(pin.id);
                    }}
                    style={{
                      left: `${pin.xPct}%`,
                      top: `${pin.yPct}%`
                    }}
                    title={pin.titulo}
                    aria-label={
                      isRoom && cap
                        ? `${pin.titulo}: ${ocup} de ${cap} lugares`
                        : pin.titulo
                    }
                    className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-semibold transition-transform active:scale-95 ${
                      isRoom
                        ? `min-h-[36px] gap-1 px-2.5 text-[12px] tabular-nums ${
                            isFull
                              ? "border-white bg-amber-600 text-white dark:border-[#101412]"
                              : "border-white bg-[#2D6A4F] text-white dark:border-[#101412] dark:bg-[#3A8463]"
                          }`
                        : `h-9 w-9 ${meta.badgeClass}`
                    } ${
                      isSelected
                        ? "z-20 scale-110 ring-4 ring-[var(--primary)]/40"
                        : "z-10 hover:scale-105"
                    }`}
                  >
                    {renderPinIcon(pin.tipo, isRoom ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4")}
                    {isRoom && (
                      <span className="whitespace-nowrap">
                        {cap ? `${ocup}/${cap}` : `${ocup}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Panel lateral desktop */}
          <aside className="hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 lg:block">
            {selectedPin ? (
              renderPinDetailBody(selectedPin)
            ) : (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center text-center">
                <span className="mb-2 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg)] text-[var(--text-muted)]">
                  <Cross className="h-5 w-5" strokeWidth={1.6} />
                </span>
                <p className="text-[14px] font-semibold text-[var(--text)]">
                  Seleccioná un pin
                </p>
                <p className="mt-1 text-[13px] text-[var(--text-muted)]">
                  Tocá una habitación para ver camitas y ocupantes, o un punto operativo para consultar notas.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* BottomSheet mobile para detalle de pin */}
      <div className="lg:hidden">
        <BottomSheet
          open={Boolean(selectedPin)}
          onClose={() => setSelectedPinId(null)}
          title={selectedPin?.titulo ?? "Detalle"}
          subtitle={
            selectedPin ? PIN_MAPA_TIPOS_META[selectedPin.tipo].label : undefined
          }
        >
          {selectedPin && renderPinDetailBody(selectedPin)}
        </BottomSheet>
      </div>

      {/* Confirmación reemplazo de imagen con pines */}
      <BottomSheet
        open={Boolean(pendingReplaceFile)}
        onClose={() => setPendingReplaceFile(null)}
        title="Reemplazar imagen del plano"
        subtitle="Ya hay pines ubicados en este mapa"
      >
        <div className="space-y-4">
          <p className="text-[14px] text-[var(--text)]">
            Al subir una nueva imagen se conservarán los{" "}
            <strong className="tabular-nums">{pines.length} pines</strong> actuales. Si la nueva foto tiene distinto encuadre, podrías necesitar reacomodar algunos puntos.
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
              className="min-h-[44px] flex-1 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {uploading ? "Subiendo..." : "Reemplazar igual"}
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
          <p className="text-[14px] text-[var(--text)]">
            ¿Confirmás que querés quitar la imagen actual del plano del predio?
          </p>
          {pines.length > 0 && (
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[14px]">
              <input
                type="checkbox"
                checked={deleteAlsoPins}
                onChange={(e) => setDeleteAlsoPins(e.target.checked)}
                className="h-5 w-5 accent-red-600"
              />
              <span>Eliminar también los {pines.length} pines ubicados</span>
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
              className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {uploading ? "Eliminando..." : "Eliminar"}
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Modal crear / editar pin */}
      <BottomSheet
        open={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        title={editingPin ? "Editar pin del mapa" : "Nuevo pin en el mapa"}
        subtitle={`Posición: ${pinCoords.xPct.toFixed(1)}% · ${pinCoords.yPct.toFixed(1)}%`}
      >
        <form onSubmit={handleSavePin} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
              Tipo de punto *
            </label>
            <select
              value={pinTipo}
              onChange={(e) => {
                const next = e.target.value as TipoPinMapaPredioDto;
                setPinTipo(next);
                if (next === "HABITACION") {
                  const first = habitacionesDisponibles[0];
                  setPinGrupoId(first?.id ?? "");
                  setPinTitulo(first?.nombre ?? "");
                } else {
                  setPinGrupoId("");
                  if (!editingPin) {
                    setPinTitulo(PIN_MAPA_TIPOS_META[next].defaultTitle);
                  }
                }
              }}
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)]"
            >
              {PIN_MAPA_TIPOS_LIST.map((t) => (
                <option key={t.tipo} value={t.tipo}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {pinTipo === "HABITACION" && (
            <div>
              <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                Habitación vinculada *
              </label>
              {habitacionesDisponibles.length === 0 ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  Todas las habitaciones ya están ubicadas en el mapa o todavía no creaste habitaciones.
                </p>
              ) : (
                <select
                  value={pinGrupoId}
                  onChange={(e) => {
                    const gid = e.target.value;
                    setPinGrupoId(gid);
                    const found = habitacionesDisponibles.find((h) => h.id === gid);
                    if (found) setPinTitulo(found.nombre);
                  }}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)]"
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

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
              Título *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={pinTitulo}
              onChange={(e) => setPinTitulo(e.target.value)}
              placeholder="Ej. Cabaña Los Pinos / Botiquín Principal"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] text-[var(--text)]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
              Nota rápida (opcional)
            </label>
            <textarea
              rows={2}
              maxLength={255}
              value={pinNota}
              onChange={(e) => setPinNota(e.target.value)}
              placeholder="Ej. Llave con encargado · Botiquín abierto 24hs"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[16px] text-[var(--text)]"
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
                savingPin ||
                (pinTipo === "HABITACION" && !pinGrupoId)
              }
              className="min-h-[46px] flex-1 rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white disabled:opacity-60"
            >
              {savingPin ? "Guardando..." : editingPin ? "Guardar cambios" : "Ubicar pin"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
