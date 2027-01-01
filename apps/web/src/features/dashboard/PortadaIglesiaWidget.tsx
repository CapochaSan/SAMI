"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { TouchEvent, useCallback, useEffect, useRef, useState } from "react";
import type { PortadaAjusteModoDto } from "../../shared/contracts";
import {
  DEFAULT_PORTADA_AJUSTE,
  guardarPortadaAjusteLocal,
  leerPortadaAjusteLocal
} from "./dashboard-config";

interface PortadaItem {
  id: string;
  src: string;
  filename: string;
}

interface PortadasManifest {
  generatedAt: string;
  count: number;
  items: PortadaItem[];
}

export interface PortadaIglesiaWidgetProps {
  ajuste?: PortadaAjusteModoDto;
}

const ROTACION_INTERVALO_MS = 30_000;
const CROSSFADE_MS = 700;

function obtenerIndiceInicialPorDia(total: number): number {
  if (total <= 1) return 0;
  const hoy = new Date();
  const inicioAnio = new Date(hoy.getFullYear(), 0, 0);
  const diaDelAnio = Math.floor(
    (hoy.getTime() - inicioAnio.getTime()) / 86_400_000
  );
  return Math.abs(diaDelAnio) % total;
}

export function PortadaIglesiaWidget({ ajuste }: PortadaIglesiaWidgetProps = {}) {
  const [items, setItems] = useState<PortadaItem[]>([]);
  const [index, setIndex] = useState(0);
  const [previousItem, setPreviousItem] = useState<PortadaItem | null>(null);
  const [fadeOutPrev, setFadeOutPrev] = useState(false);
  const [pausadoManual, setPausadoManual] = useState(false);
  const [hover, setHover] = useState(false);
  const [docOculto, setDocOculto] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [modoLocal, setModoLocal] = useState<PortadaAjusteModoDto>(
    DEFAULT_PORTADA_AJUSTE
  );
  const touchStartXRef = useRef<number | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setModoLocal(leerPortadaAjusteLocal());
  }, []);

  useEffect(() => {
    if (ajuste) {
      setModoLocal(ajuste);
      guardarPortadaAjusteLocal(ajuste);
    }
  }, [ajuste]);

  const modoEfectivo: PortadaAjusteModoDto = ajuste ?? modoLocal;

  useEffect(() => {
    let cancelado = false;
    fetch("/images/portadas-inicio/manifest.json", { cache: "no-cache" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PortadasManifest | null) => {
        if (cancelado || !data || !Array.isArray(data.items)) return;
        setItems(data.items);
        if (data.items.length > 0) {
          setIndex(obtenerIndiceInicialPorDia(data.items.length));
        }
      })
      .catch(() => {
        // Silencioso: si no hay manifiesto no se renderiza el banner
      });
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onMq = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.("change", onMq);

    const onVis = () => setDocOculto(document.hidden);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      mq.removeEventListener?.("change", onMq);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const total = items.length;

  const cambiarAIndice = useCallback(
    (resolver: (prev: number) => number) => {
      if (total <= 1) return;
      setIndex((prevIdx) => {
        const nextIdx = resolver(prevIdx);
        if (nextIdx === prevIdx) return prevIdx;
        const saliente = items[prevIdx] ?? null;
        if (!reducedMotion && saliente) {
          setPreviousItem(saliente);
          setFadeOutPrev(false);
          if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
          if (fadeTimerRef.current) window.clearTimeout(fadeTimerRef.current);
          rafRef.current = window.requestAnimationFrame(() => {
            setFadeOutPrev(true);
          });
          fadeTimerRef.current = window.setTimeout(() => {
            setPreviousItem(null);
            setFadeOutPrev(false);
          }, CROSSFADE_MS);
        } else {
          setPreviousItem(null);
          setFadeOutPrev(false);
        }
        return nextIdx;
      });
    },
    [items, reducedMotion, total]
  );

  const irA = useCallback(
    (delta: number) => {
      cambiarAIndice((prev) => (prev + delta + total) % total);
    },
    [cambiarAIndice, total]
  );

  // Precarga discreta únicamente de la siguiente portada
  useEffect(() => {
    if (total <= 1) return;
    const nextIdx = (index + 1) % total;
    const nextItem = items[nextIdx];
    if (!nextItem) return;
    const img = new window.Image();
    img.src = nextItem.src;
  }, [index, items, total]);

  const rotacionActiva =
    total > 1 && !pausadoManual && !hover && !docOculto && !reducedMotion;

  useEffect(() => {
    if (!rotacionActiva) return;
    const timer = window.setInterval(() => {
      cambiarAIndice((prev) => (prev + 1) % total);
    }, ROTACION_INTERVALO_MS);
    return () => window.clearInterval(timer);
  }, [cambiarAIndice, rotacionActiva, total]);

  if (total === 0) return null;

  const actual = items[index] ?? items[0]!;
  const siguiente = total > 1 ? items[(index + 1) % total] : null;
  const esNatural = modoEfectivo === "natural";

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    if (touchStartXRef.current === null || total <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const diff = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(diff) > 42) {
      irA(diff < 0 ? 1 : -1);
    }
  };

  const alturaPanoramica =
    "h-[145px] sm:h-[175px] md:h-[185px] lg:h-[205px] xl:h-[235px] [@media(max-height:780px)]:lg:h-[185px]";

  const sectionBgClass =
    modoEfectivo === "blur"
      ? "bg-[#1C1B18]/5 dark:bg-[var(--surface)]"
      : "bg-[var(--surface)]";

  const sectionClass = esNatural
    ? "group relative h-auto w-full select-none overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm"
    : `group relative w-full select-none overflow-hidden rounded-2xl border border-[var(--border)] shadow-sm ${alturaPanoramica} ${sectionBgClass}`;

  return (
    <section
      aria-label="Portadas institucionales de Iglesia Río de Vida"
      data-horizontal-scroll="true"
      data-portada-ajuste={modoEfectivo}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={sectionClass}
    >
      {/* Modo blur: capa fondo decorativa difuminada */}
      {modoEfectivo === "blur" ? (
        <img
          key={`${actual.id}-bg`}
          src={actual.src}
          alt=""
          aria-hidden="true"
          decoding="async"
          className={`pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover object-center opacity-75 blur-xl ${
            reducedMotion ? "" : "transition-opacity duration-700 ease-in-out"
          }`}
        />
      ) : null}

      {/* Imagen principal según modo */}
      <img
        key={actual.id}
        src={actual.src}
        alt="Portada de Iglesia Río de Vida"
        decoding="async"
        className={
          esNatural
            ? "relative z-10 block h-auto w-full object-contain"
            : modoEfectivo === "cover"
              ? `relative z-10 h-full w-full object-cover object-center ${
                  reducedMotion
                    ? ""
                    : "transition-opacity duration-700 ease-in-out"
                }`
              : `relative z-10 h-full w-full object-contain object-center ${
                  reducedMotion
                    ? ""
                    : "transition-opacity duration-700 ease-in-out"
                }`
        }
      />

      {/* Imagen saliente absoluta durante el crossfade para evitar saltos de altura en modo natural */}
      {previousItem && previousItem.id !== actual.id && !reducedMotion ? (
        <img
          key={`${previousItem.id}-prev`}
          src={previousItem.src}
          alt=""
          aria-hidden="true"
          decoding="async"
          className={`pointer-events-none absolute inset-0 z-[15] h-full w-full transition-opacity duration-700 ease-in-out ${
            modoEfectivo === "cover" ? "object-cover" : "object-contain"
          } object-center ${fadeOutPrev ? "opacity-0" : "opacity-100"}`}
        />
      ) : null}

      {/* Imagen siguiente precargada oculta */}
      {siguiente ? (
        <link rel="prefetch" as="image" href={siguiente.src} />
      ) : null}

      {/* Micro-píldora discreta en esquina superior derecha */}
      {total > 1 ? (
        <div className="absolute right-2.5 top-2.5 z-20 flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm tabular-nums">
          <span>
            {index + 1} / {total}
          </span>
          <button
            type="button"
            aria-label={
              pausadoManual
                ? "Reanudar rotación de portadas"
                : "Pausar rotación de portadas"
            }
            onClick={() => setPausadoManual((p) => !p)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full transition hover:bg-white/20"
          >
            {pausadoManual ? (
              <Play className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Pause className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>
      ) : null}

      {/* Flechas translúcidas en hover desktop */}
      {total > 1 ? (
        <>
          <button
            type="button"
            aria-label="Portada anterior"
            onClick={() => irA(-1)}
            className="absolute left-2.5 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-sm transition hover:bg-black/60 focus:opacity-100 group-hover:opacity-100 md:inline-flex"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Siguiente portada"
            onClick={() => irA(1)}
            className="absolute right-2.5 top-1/2 z-20 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 text-white opacity-0 backdrop-blur-sm transition hover:bg-black/60 focus:opacity-100 group-hover:opacity-100 md:inline-flex"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </section>
  );
}
