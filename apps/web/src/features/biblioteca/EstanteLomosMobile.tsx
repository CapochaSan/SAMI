"use client";

import {
  ChevronLeft,
  ChevronRight,
  FileText,
  Headphones,
  Image as ImageIcon,
  Lock,
  Video
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MaterialItemDto } from "../../shared/contracts";

const SPINE_PALETTE: Record<string, string> = {
  ESTUDIO_BIBLICO: "#0F5264",
  DEVOCIONAL: "#2F6B5D",
  GUIA_CELULA: "#8C5338",
  CAPACITACION: "#3E4A6B",
  RECURSO_MINISTERIAL: "#5A6642",
  LIBRO_MEDIA: "#6E3B4B"
};

function getSpineColor(categoria?: string | null): string {
  if (categoria && SPINE_PALETTE[categoria]) {
    return SPINE_PALETTE[categoria]!;
  }
  return "#5A6642";
}

function SpineTopIcon({ item }: { item: MaterialItemDto }) {
  if (item.soloLideres) {
    return <Lock className="h-3 w-3 shrink-0 text-amber-200" strokeWidth={2} aria-hidden="true" />;
  }
  switch (item.formato) {
    case "AUDIO":
      return <Headphones className="h-3 w-3 shrink-0 text-white/85" strokeWidth={2} aria-hidden="true" />;
    case "IMAGEN":
      return <ImageIcon className="h-3 w-3 shrink-0 text-white/85" strokeWidth={2} aria-hidden="true" />;
    case "ENLACE_EXTERNO":
      return <Video className="h-3 w-3 shrink-0 text-white/85" strokeWidth={2} aria-hidden="true" />;
    default:
      return <FileText className="h-3 w-3 shrink-0 text-white/85" strokeWidth={2} aria-hidden="true" />;
  }
}

export interface EstanteLomosMobileProps {
  libros: MaterialItemDto[];
  onSelect: (item: MaterialItemDto) => void;
  ariaLabel: string;
}

export function EstanteLomosMobile({
  libros,
  onSelect,
  ariaLabel
}: EstanteLomosMobileProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll > 4 && el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    if (!el) return;

    const handleScroll = () => updateScrollState();
    el.addEventListener("scroll", handleScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener("scroll", handleScroll);
      ro?.disconnect();
    };
  }, [libros.length, updateScrollState]);

  const scrollByAmount = (delta: number) => {
    trackRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <div className="relative md:hidden">
      {canScrollLeft ? (
        <button
          type="button"
          onClick={() => scrollByAmount(-190)}
          aria-label={`Desplazar ${ariaLabel} a la izquierda`}
          className="absolute left-0.5 top-[74px] z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DDD6C8] bg-[#FCFBF8]/95 text-[#1C1A17] shadow-sm active:scale-95 dark:border-[#342F29] dark:bg-[#1F1D1A]/95 dark:text-[#F4F1EA]"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      {canScrollRight ? (
        <button
          type="button"
          onClick={() => scrollByAmount(190)}
          aria-label={`Desplazar ${ariaLabel} a la derecha`}
          className="absolute right-0.5 top-[74px] z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#DDD6C8] bg-[#FCFBF8]/95 text-[#1C1A17] shadow-sm active:scale-95 dark:border-[#342F29] dark:bg-[#1F1D1A]/95 dark:text-[#F4F1EA]"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}

      <div
        ref={trackRef}
        data-horizontal-scroll="true"
        data-no-swipe="true"
        role="list"
        aria-label={ariaLabel}
        className="no-scrollbar flex items-end gap-1.5 overflow-x-auto overscroll-x-contain px-1 pt-1 pb-0.5 scroll-smooth [touch-action:pan-x_pan-y]"
      >
        {libros.map((item) => {
          const esFavorito = Boolean(item.estadoUsuario?.esFavorito);
          const enLectura = Boolean(item.estadoUsuario?.enLectura);
          const spineColor = getSpineColor(item.categoria);

          return (
            <button
              key={item.id}
              type="button"
              role="listitem"
              onClick={() => onSelect(item)}
              title={item.titulo}
              style={{ backgroundColor: spineColor }}
              className="relative flex h-[180px] w-[56px] shrink-0 flex-col items-center justify-between overflow-hidden rounded-t-md rounded-b-[3px] border border-black/10 px-1 py-2.5 text-white shadow-[inset_3px_0_0_rgba(255,255,255,0.22),inset_-2px_0_0_rgba(0,0,0,0.12)] transition-transform active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] sm:w-[60px] dark:border-white/10"
            >
              <span className="flex h-4 shrink-0 items-center justify-center">
                <SpineTopIcon item={item} />
              </span>

              <span className="flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden py-1">
                <span
                  style={{ writingMode: "vertical-rl" }}
                  className="block max-h-full max-w-[32px] rotate-180 overflow-hidden break-words text-center text-[11.5px] font-semibold leading-[1.2] tracking-tight text-white select-none"
                >
                  {item.titulo}
                </span>
              </span>

              <span className="flex h-3.5 shrink-0 items-center justify-center gap-1">
                {esFavorito ? (
                  <span
                    aria-label="Favorito"
                    className="h-1.5 w-1.5 rounded-full bg-amber-300 ring-1 ring-black/20"
                  />
                ) : null}
                {enLectura ? (
                  <span
                    aria-label="En lectura"
                    className="h-1.5 w-1.5 rounded-full bg-emerald-300 ring-1 ring-black/20"
                  />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {/* Repisa / shelf bar */}
      <div
        aria-hidden="true"
        className="h-2 rounded-full border-t border-stone-300/80 bg-stone-200/90 shadow-sm dark:border-stone-700/80 dark:bg-stone-800/90"
      />
    </div>
  );
}
