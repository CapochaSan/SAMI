"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageCircle,
  Pin
} from "lucide-react";
import Link from "next/link";
import { formatWhatsAppUrl } from "@sami/contracts";
import { TouchEvent, useEffect, useRef, useState } from "react";
import {
  AnuncioIglesiaDto,
  EnlaceRutaInternaSeguraSchema,
  validarUrlHttpsSegura
} from "../../shared/contracts";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api/v1"
).replace(/\/api\/v1\/?$/, "");

function resolverSrcImagen(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/")) {
    return `${API_BASE}${trimmed}`;
  }
  if (validarUrlHttpsSegura(trimmed)) {
    return trimmed;
  }
  return null;
}

function resolverCta(anuncio: AnuncioIglesiaDto): {
  kind: "internal" | "external" | "whatsapp";
  href: string;
  label: string;
} | null {
  if (anuncio.ctaTipo === "LINK_EXTERNO" && anuncio.ctaUrl) {
    if (!validarUrlHttpsSegura(anuncio.ctaUrl)) return null;
    return {
      kind: "external",
      href: anuncio.ctaUrl,
      label: anuncio.ctaTexto?.trim() || "Ver más"
    };
  }
  if (anuncio.ctaTipo === "WHATSAPP" && anuncio.ctaUrl) {
    const href = /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(anuncio.ctaUrl)
      ? validarUrlHttpsSegura(anuncio.ctaUrl)
        ? anuncio.ctaUrl
        : null
      : formatWhatsAppUrl(anuncio.ctaUrl);
    if (!href) return null;
    return {
      kind: "whatsapp",
      href,
      label: anuncio.ctaTexto?.trim() || "Escribir por WhatsApp"
    };
  }
  if (anuncio.ctaTipo === "RUTA_INTERNA" && anuncio.ctaUrl) {
    if (!EnlaceRutaInternaSeguraSchema.safeParse(anuncio.ctaUrl).success) {
      return null;
    }
    return {
      kind: "internal",
      href: anuncio.ctaUrl,
      label: anuncio.ctaTexto?.trim() || "Ver detalle"
    };
  }
  if (
    anuncio.enlaceRuta &&
    EnlaceRutaInternaSeguraSchema.safeParse(anuncio.enlaceRuta).success
  ) {
    return {
      kind: "internal",
      href: anuncio.enlaceRuta,
      label: "Ver más"
    };
  }
  return null;
}

export interface AnunciosCarruselDestacadoProps {
  anuncios: AnuncioIglesiaDto[];
  tituloSeccion?: string;
}

export function AnunciosCarruselDestacado({
  anuncios
}: AnunciosCarruselDestacadoProps) {
  const [indice, setIndice] = useState(0);
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (indice >= anuncios.length) {
      setIndice(0);
    }
  }, [anuncios.length, indice]);

  if (anuncios.length === 0) return null;

  const total = anuncios.length;
  const actual = anuncios[indice] ?? anuncios[0]!;
  const webSrc = resolverSrcImagen(actual.imagenWebUrl);
  const mobileSrc = resolverSrcImagen(actual.imagenMobileUrl);
  const tieneImagen = Boolean(webSrc || mobileSrc);
  const cta = resolverCta(actual);
  const estaExpandido = expandidos.has(actual.id);
  const esLargo = actual.cuerpo.length > 180;

  const irAnterior = () => setIndice((prev) => (prev - 1 + total) % total);
  const irSiguiente = () => setIndice((prev) => (prev + 1) % total);

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartX.current = t.clientX;
    touchStartY.current = t.clientY;
  };

  const onTouchEnd = (e: TouchEvent) => {
    if (total <= 1 || touchStartX.current === null || touchStartY.current === null) {
      return;
    }
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartX.current;
    const dy = t.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) irSiguiente();
      else irAnterior();
    }
  };

  const toggleExpandir = (id: string) => {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div
      data-horizontal-scroll={total > 1 ? "true" : undefined}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] [touch-action:pan-y]"
    >
      {tieneImagen ? (
        <>
          {/* DESKTOP (>= md): prioriza Web (21:9 cover); si solo hay Mobile -> ambient-blur + contain */}
          <div className="relative hidden w-full overflow-hidden bg-[#0F2A30] md:block">
            {webSrc ? (
              <div className="aspect-[21/9] max-h-[340px] w-full">
                <img
                  src={webSrc}
                  alt={actual.titulo}
                  className="h-full w-full object-cover object-center"
                />
              </div>
            ) : mobileSrc ? (
              <div className="relative aspect-[21/9] max-h-[340px] w-full overflow-hidden">
                <img
                  src={mobileSrc}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl"
                />
                <img
                  src={mobileSrc}
                  alt={actual.titulo}
                  className="relative z-10 h-full w-full object-contain object-center"
                />
              </div>
            ) : null}
          </div>

          {/* MOBILE (< md): prioriza Mobile (4:5 cover); si solo hay Web -> 16:9 ambient-blur + contain */}
          <div className="relative w-full overflow-hidden bg-[#0F2A30] md:hidden">
            {mobileSrc ? (
              <div className="aspect-[4/5] max-h-[420px] w-full">
                <img
                  src={mobileSrc}
                  alt={actual.titulo}
                  className="h-full w-full object-cover object-center"
                />
              </div>
            ) : webSrc ? (
              <div className="relative aspect-[16/9] w-full overflow-hidden">
                <img
                  src={webSrc}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 h-full w-full scale-110 object-cover opacity-45 blur-xl"
                />
                <img
                  src={webSrc}
                  alt={actual.titulo}
                  className="relative z-10 h-full w-full object-contain object-center"
                />
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      {/* Panel de texto sobrio de alto contraste */}
      <div
        className={`space-y-2.5 p-4 sm:p-5 ${
          !tieneImagen ? "border-l-4 border-l-[#005A70] dark:border-l-[#67C6D4]" : ""
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          {actual.fijado ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
              <Pin className="h-3 w-3" aria-hidden="true" />
              <span>Destacado</span>
            </span>
          ) : null}
          {actual.ministerioNombre ? (
            <span className="inline-flex items-center rounded-full bg-[#E9F2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]">
              {actual.ministerioNombre}
            </span>
          ) : null}
        </div>

        <h3 className="text-[17px] font-bold leading-snug tracking-tight text-[var(--text)] sm:text-lg">
          {actual.titulo}
        </h3>

        <div className="space-y-1">
          <p
            className={`whitespace-pre-line text-sm leading-relaxed text-[var(--text-muted)] ${
              !estaExpandido && esLargo ? "line-clamp-3" : ""
            }`}
          >
            {actual.cuerpo}
          </p>
          {esLargo ? (
            <button
              type="button"
              onClick={() => toggleExpandir(actual.id)}
              className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#7DD3DF]"
            >
              {estaExpandido ? "Ver menos" : "Ver más"}
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {cta ? (
            cta.kind === "internal" ? (
              <Link
                href={cta.href}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
              >
                <span>{cta.label}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : cta.kind === "whatsapp" ? (
              <a
                href={cta.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#2F6B5D] px-4 text-xs font-semibold text-white transition hover:bg-[#245449]"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>{cta.label}</span>
              </a>
            ) : (
              <a
                href={cta.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-xs font-semibold text-white transition hover:bg-[#004657]"
              >
                <span>{cta.label}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )
          ) : (
            <span />
          )}

          {total > 1 ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Anuncios">
                {anuncios.map((a, i) => (
                  <button
                    key={a.id}
                    type="button"
                    role="tab"
                    aria-selected={i === indice}
                    aria-label={`Ver anuncio ${i + 1}: ${a.titulo}`}
                    onClick={() => setIndice(i)}
                    className={`h-2 rounded-full transition-all ${
                      i === indice
                        ? "w-5 bg-[#005A70] dark:bg-[#67C6D4]"
                        : "w-2 bg-[var(--border)] hover:bg-[var(--text-muted)]"
                    }`}
                  />
                ))}
              </div>
              <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                {indice + 1}/{total}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      {/* Flechas laterales discretas */}
      {total > 1 ? (
        <>
          <button
            type="button"
            onClick={irAnterior}
            aria-label="Anuncio anterior"
            className="absolute left-2.5 top-[120px] inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65 md:top-[155px]"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={irSiguiente}
            aria-label="Siguiente anuncio"
            className="absolute right-2.5 top-[120px] inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/65 md:top-[155px]"
          >
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </>
      ) : null}
    </div>
  );
}
