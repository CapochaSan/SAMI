import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Trash2
} from "lucide-react";
import type { MapElementDto } from "@/types/campamentos";
import { ELEMENTOS_SVG_MAP } from "./svg-elements/types";

export interface MapaElementFloatingToolbarProps {
  element: MapElementDto;
  onChangeLabel: (etiqueta: string) => void;
  onRotate: (rotation: number) => void;
  onScale: (dir: -1 | 1) => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDone: () => void;
  className?: string;
}

function normalizeDeg(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function MapaElementFloatingToolbar({
  element,
  onChangeLabel,
  onRotate,
  onScale,
  onBringFront,
  onSendBack,
  onDuplicate,
  onDelete,
  onDone,
  className = ""
}: MapaElementFloatingToolbarProps) {
  const meta = ELEMENTOS_SVG_MAP[element.tipo];
  const baseWidth = meta?.defaultWidthPct || 10;
  const scalePct = Math.round((element.widthPct / baseWidth) * 100);
  const rotation = normalizeDeg(element.rotation);

  return (
    <div
      data-map-interactive="true"
      data-testid="mapa-floating-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`w-fit max-w-[92vw] rounded-2xl border border-[var(--border)] bg-[var(--surface)]/95 px-3 py-2.5 shadow-lg backdrop-blur-md ${className}`}
    >
      {/* Fila superior: etiqueta inline + capas/duplicar/eliminar + Listo */}
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          maxLength={60}
          value={element.etiqueta ?? ""}
          onChange={(e) => onChangeLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          placeholder={meta?.label || "Etiqueta"}
          aria-label="Nombre del elemento"
          className="min-h-[36px] w-[180px] max-w-[200px] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-2.5 text-[13px] font-medium text-[var(--text)] placeholder:text-[var(--text-muted)] focus:border-[var(--primary)] focus:outline-none"
        />

        <span className="mx-0.5 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <button
          type="button"
          onClick={onBringFront}
          title="Traer al frente"
          aria-label="Traer al frente"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onSendBack}
          title="Enviar atrás"
          aria-label="Enviar atrás"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
        >
          <ArrowDown className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicar elemento"
          aria-label="Duplicar elemento"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] transition hover:border-[var(--primary)]/50 hover:text-[var(--primary)]"
        >
          <Copy className="h-4 w-4" strokeWidth={1.75} />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Eliminar elemento"
          aria-label="Eliminar elemento"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200/80 bg-red-50/70 text-red-700 transition hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
        >
          <Trash2 className="h-4 w-4" strokeWidth={1.75} />
        </button>

        <span className="mx-0.5 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <button
          type="button"
          onClick={onDone}
          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-[var(--primary)] px-3 text-[12.5px] font-semibold text-white transition hover:opacity-95"
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
          <span>Listo</span>
        </button>
      </div>

      {/* Fila inferior: rotación agrupada + escala */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border)]/70 pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onRotate(normalizeDeg(rotation - 90))}
            title="Rotar -90°"
            aria-label="Rotar -90 grados"
            className="inline-flex min-h-[34px] items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11.5px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.9} />
            <span>90°</span>
          </button>
          <button
            type="button"
            onClick={() => onRotate(normalizeDeg(rotation - 45))}
            title="Rotar -45°"
            aria-label="Rotar -45 grados"
            className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11.5px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            -45°
          </button>
          <input
            type="range"
            min={0}
            max={360}
            value={rotation}
            aria-label="Ángulo de rotación"
            onChange={(e) => onRotate(normalizeDeg(Number(e.target.value)))}
            className="mx-1 w-24 accent-[var(--primary)]"
          />
          <button
            type="button"
            onClick={() => onRotate(normalizeDeg(rotation + 45))}
            title="Rotar +45°"
            aria-label="Rotar +45 grados"
            className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11.5px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            +45°
          </button>
          <button
            type="button"
            onClick={() => onRotate(normalizeDeg(rotation + 90))}
            title="Rotar +90°"
            aria-label="Rotar +90 grados"
            className="inline-flex min-h-[34px] items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11.5px] font-semibold tabular-nums text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            <span>90°</span>
            <RotateCw className="h-3 w-3" strokeWidth={1.9} />
          </button>
          <span className="min-w-[36px] text-center text-[11.5px] font-semibold tabular-nums text-[var(--text-muted)]">
            {rotation}°
          </span>
          {rotation !== 0 && (
            <button
              type="button"
              onClick={() => onRotate(0)}
              title="Resetear rotación a 0°"
              className="inline-flex min-h-[34px] items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2 text-[11px] font-semibold tabular-nums text-[var(--primary)] hover:bg-[var(--primary-soft)]"
            >
              0°
            </button>
          )}
        </div>

        <span className="mx-0.5 h-5 w-px bg-[var(--border)]" aria-hidden="true" />

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onScale(-1)}
            title="Reducir tamaño"
            aria-label="Reducir tamaño"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            <Minus className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
          <span className="min-w-[44px] text-center text-[11.5px] font-semibold tabular-nums text-[var(--text)]">
            {scalePct}%
          </span>
          <button
            type="button"
            onClick={() => onScale(1)}
            title="Aumentar tamaño"
            aria-label="Aumentar tamaño"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--primary)]/50"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        </div>
      </div>
    </div>
  );
}
