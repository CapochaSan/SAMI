"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  BusquedaGlobalResponseDto,
  EstadoPersonaDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { EstadoBadge } from "../personas/estado-badge";
import {
  obtenerPersonasRecientes,
  PersonaRecienteItem,
  registrarPersonaReciente
} from "./recientes-storage";

export interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface NavigableItem {
  key: string;
  href: string;
  personaParaRecientes?: PersonaRecienteItem;
}

const ACCESOS_RAPIDOS = [
  {
    key: "acceso-visitantes",
    titulo: "Ver visitantes pendientes",
    subtitulo: "Ir al directorio filtrado por Visitante Nuevo",
    icon: "👋",
    href: "/personas?estado=VISITANTE_NUEVO"
  },
  {
    key: "acceso-cumpleanos",
    titulo: "Cumpleaños del mes",
    subtitulo: "Ver celebraciones de la congregación en el tablero",
    icon: "🎂",
    href: "/dashboard#cumpleanos"
  }
] as const;

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [texto, setTexto] = useState("");
  const textoDebounced = useDebounce(texto, 300);

  const [recientes, setRecientes] = useState<PersonaRecienteItem[]>([]);
  const [resultados, setResultados] =
    useState<BusquedaGlobalResponseDto | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [indiceActivo, setIndiceActivo] = useState(0);

  // Cargar recientes y enfocar input al abrir
  useEffect(() => {
    if (!open) return;
    setRecientes(obtenerPersonasRecientes());
    setIndiceActivo(0);
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => clearTimeout(timer);
  }, [open]);

  // Búsqueda difusa con debounce 300ms + AbortController
  useEffect(() => {
    if (!open) return;
    const limpio = textoDebounced.trim();

    if (limpio.length < 2) {
      setResultados(null);
      setBuscando(false);
      setError(null);
      setIndiceActivo(0);
      return;
    }

    const controller = new AbortController();
    setBuscando(true);
    setError(null);

    samiWebApi
      .buscarGlobal({ q: limpio, limite: 10, signal: controller.signal })
      .then((res) => {
        setResultados(res);
        setIndiceActivo(0);
      })
      .catch((err: unknown) => {
        if (
          typeof err === "object" &&
          err !== null &&
          "name" in err &&
          (err as { name?: string }).name === "AbortError"
        ) {
          return;
        }
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos realizar la búsqueda en este momento."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBuscando(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open, textoDebounced]);

  const mostrandoSugerencias = texto.trim().length < 2;

  const itemsNavegables = useMemo<NavigableItem[]>(() => {
    if (mostrandoSugerencias) {
      return [
        ...recientes.map((p) => ({
          key: `reciente-${p.id}`,
          href: `/personas/${p.id}`,
          personaParaRecientes: p
        })),
        ...ACCESOS_RAPIDOS.map((a) => ({
          key: a.key,
          href: a.href
        }))
      ];
    }

    if (!resultados) return [];

    return [
      ...resultados.personas.map((p) => ({
        key: `persona-${p.id}`,
        href: `/personas/${p.id}`,
        personaParaRecientes: {
          id: p.id,
          nombreCompleto: p.nombreCompleto,
          telefono: p.telefono,
          estado: p.estado as EstadoPersonaDto
        }
      })),
      ...resultados.ministerios.map((m) => ({
        key: `ministerio-${m.id}`,
        href: "/ministerios"
      }))
    ];
  }, [mostrandoSugerencias, recientes, resultados]);

  const navegarA = useCallback(
    (item: NavigableItem) => {
      if (item.personaParaRecientes) {
        registrarPersonaReciente(item.personaParaRecientes);
      }
      setTexto("");
      setResultados(null);
      onClose();
      router.push(item.href);
    },
    [onClose, router]
  );

  // Navegación por teclado (Flecha Arriba, Flecha Abajo, Enter, Esc)
  useEffect(() => {
    if (!open) return;

    function manejarTeclado(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }

      if (itemsNavegables.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setIndiceActivo((prev) => (prev + 1) % itemsNavegables.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setIndiceActivo(
          (prev) => (prev - 1 + itemsNavegables.length) % itemsNavegables.length
        );
      } else if (e.key === "Enter") {
        const seleccionado = itemsNavegables[indiceActivo];
        if (seleccionado) {
          e.preventDefault();
          navegarA(seleccionado);
        }
      }
    }

    document.addEventListener("keydown", manejarTeclado);
    return () => document.removeEventListener("keydown", manejarTeclado);
  }, [open, itemsNavegables, indiceActivo, navegarA, onClose]);

  if (!open) return null;

  const indicePorKey = new Map(
    itemsNavegables.map((item, idx) => [item.key, idx])
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador global de SAMI"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/45 px-4 pt-12 backdrop-blur-md sm:pt-20"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Tarjeta 100% sólida (regla estricta: glassmorphism solo en backdrop) */}
      <div className="sami-animate-sheet flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E7E5E0] bg-white shadow-2xl dark:border-[#2E3331] dark:bg-[#1E2120]">
        {/* Cabecera con input >= 18px y botones explícitos Limpiar + Esc · Cerrar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E7E5E0] p-4 dark:border-[#2E3331]">
          <div className="relative flex min-w-[200px] flex-1 items-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 text-xl text-[#57534E] dark:text-stone-400"
            >
              🔍
            </span>
            <input
              ref={inputRef}
              type="text"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar miembro, teléfono o ministerio..."
              aria-label="Buscar miembro, teléfono o ministerio"
              className="min-h-[52px] w-full rounded-xl border-[1.5px] border-stone-300 bg-[#F9F7F3] pl-11 pr-4 text-lg text-[#18181B] placeholder:text-[#57534E] focus:border-brand-petrol focus:bg-white focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5] dark:placeholder:text-stone-400"
            />
          </div>

          {texto.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setTexto("");
                setResultados(null);
                setError(null);
                inputRef.current?.focus();
              }}
              className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] px-3.5 text-base font-bold text-[#18181B] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
            >
              <span aria-hidden="true">✕</span>
              <span>Limpiar</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] bg-white px-3.5 text-base font-semibold text-[#57534E] transition hover:bg-stone-100 dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-200 dark:hover:bg-stone-800"
          >
            <span>Esc · Cerrar</span>
          </button>
        </div>

        {/* Cuerpo scrolleable */}
        <div className="flex-1 overflow-y-auto p-4">
          {buscando ? (
            <div
              role="status"
              className="flex items-center gap-3 rounded-xl bg-[#F9F7F3] px-4 py-4 text-base font-semibold text-brand-petrol dark:bg-[#141615] dark:text-brand-teal"
            >
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-brand-petrol border-t-transparent dark:border-brand-teal dark:border-t-transparent"
              />
              <span>Buscando en Iglesia Río de Vida...</span>
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {error}
            </div>
          ) : mostrandoSugerencias ? (
            <div className="space-y-5">
              {texto.trim().length === 1 ? (
                <p className="rounded-xl bg-[#F9F7F3] px-4 py-3 text-base text-[#57534E] dark:bg-[#141615] dark:text-stone-300">
                  Escribí al menos <strong>2 caracteres</strong> para iniciar la
                  búsqueda (tolera acentos y errores leves).
                </p>
              ) : null}

              {recientes.length > 0 ? (
                <div>
                  <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                    Consultados recientemente
                  </p>
                  <div className="space-y-1.5">
                    {recientes.map((persona) => {
                      const key = `reciente-${persona.id}`;
                      const idx = indicePorKey.get(key) ?? -1;
                      const activo = idx === indiceActivo;
                      return (
                        <button
                          key={key}
                          type="button"
                          onMouseEnter={() => setIndiceActivo(idx)}
                          onClick={() =>
                            navegarA({
                              key,
                              href: `/personas/${persona.id}`,
                              personaParaRecientes: persona
                            })
                          }
                          className={`flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition ${
                            activo
                              ? "border-brand-petrol bg-brand-petrol/10 dark:border-brand-teal dark:bg-brand-teal/15"
                              : "border-transparent bg-[#F9F7F3] hover:border-[#E7E5E0] dark:bg-[#141615]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                              {persona.nombreCompleto}
                            </p>
                            <p className="text-sm text-[#57534E] dark:text-stone-300">
                              {persona.telefono}
                            </p>
                          </div>
                          <EstadoBadge estado={persona.estado} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                  Accesos rápidos
                </p>
                <div className="space-y-1.5">
                  {ACCESOS_RAPIDOS.map((acceso) => {
                    const idx = indicePorKey.get(acceso.key) ?? -1;
                    const activo = idx === indiceActivo;
                    return (
                      <button
                        key={acceso.key}
                        type="button"
                        onMouseEnter={() => setIndiceActivo(idx)}
                        onClick={() =>
                          navegarA({ key: acceso.key, href: acceso.href })
                        }
                        className={`flex min-h-[56px] w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${
                          activo
                            ? "border-brand-petrol bg-brand-petrol/10 dark:border-brand-teal dark:bg-brand-teal/15"
                            : "border-transparent bg-[#F9F7F3] hover:border-[#E7E5E0] dark:bg-[#141615]"
                        }`}
                      >
                        <span aria-hidden="true" className="text-xl">
                          {acceso.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                            {acceso.titulo}
                          </p>
                          <p className="text-sm text-[#57534E] dark:text-stone-300">
                            {acceso.subtitulo}
                          </p>
                        </div>
                        <span
                          aria-hidden="true"
                          className="text-base font-bold text-brand-petrol dark:text-brand-teal"
                        >
                          →
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : resultados && resultados.total === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E7E5E0] bg-[#F9F7F3] p-8 text-center dark:border-[#2E3331] dark:bg-[#141615]">
              <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                No encontramos coincidencias para &ldquo;{resultados.termino}
                &rdquo;
              </p>
              <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                Probá buscando por apellido, nombre o últimos dígitos del
                teléfono.
              </p>
            </div>
          ) : resultados ? (
            <div className="space-y-5">
              {/* Grupo Personas */}
              {resultados.personas.length > 0 ? (
                <div>
                  <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                    Personas ({resultados.personas.length})
                  </p>
                  <div className="space-y-1.5">
                    {resultados.personas.map((persona) => {
                      const key = `persona-${persona.id}`;
                      const idx = indicePorKey.get(key) ?? -1;
                      const activo = idx === indiceActivo;
                      return (
                        <button
                          key={key}
                          type="button"
                          onMouseEnter={() => setIndiceActivo(idx)}
                          onClick={() =>
                            navegarA({
                              key,
                              href: `/personas/${persona.id}`,
                              personaParaRecientes: {
                                id: persona.id,
                                nombreCompleto: persona.nombreCompleto,
                                telefono: persona.telefono,
                                estado: persona.estado
                              }
                            })
                          }
                          className={`flex min-h-[58px] w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left transition ${
                            activo
                              ? "border-brand-petrol bg-brand-petrol/10 dark:border-brand-teal dark:bg-brand-teal/15"
                              : "border-transparent bg-[#F9F7F3] hover:border-[#E7E5E0] dark:bg-[#141615]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                              {persona.nombreCompleto}
                            </p>
                            <p className="text-sm text-[#57534E] dark:text-stone-300">
                              Tel: {persona.telefono}
                            </p>
                          </div>
                          <EstadoBadge estado={persona.estado} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Grupo Ministerios */}
              {resultados.ministerios.length > 0 ? (
                <div>
                  <p className="mb-2 px-1 text-sm font-bold uppercase tracking-wider text-[#57534E] dark:text-stone-400">
                    Ministerios ({resultados.ministerios.length})
                  </p>
                  <div className="space-y-1.5">
                    {resultados.ministerios.map((min) => {
                      const key = `ministerio-${min.id}`;
                      const idx = indicePorKey.get(key) ?? -1;
                      const activo = idx === indiceActivo;
                      return (
                        <button
                          key={key}
                          type="button"
                          onMouseEnter={() => setIndiceActivo(idx)}
                          onClick={() =>
                            navegarA({ key, href: "/ministerios" })
                          }
                          className={`flex min-h-[58px] w-full flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left transition ${
                            activo
                              ? "border-brand-petrol bg-brand-petrol/10 dark:border-brand-teal dark:bg-brand-teal/15"
                              : "border-transparent bg-[#F9F7F3] hover:border-[#E7E5E0] dark:bg-[#141615]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                              ✦ {min.nombre}
                            </p>
                            <p className="text-sm text-[#57534E] dark:text-stone-300">
                              {min.cantidadIntegrantes} integrante(s) activos
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              min.esSensible
                                ? "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                                : "bg-brand-teal/15 text-brand-petrol dark:text-brand-teal"
                            }`}
                          >
                            {min.esSensible
                              ? "Ministerio Sensible"
                              : "Área de Apoyo"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Pie con ayuda de teclado y privacidad RN-06 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] bg-[#F9F7F3] px-4 py-2.5 text-xs font-medium text-[#57534E] dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-400">
          <span>↑ ↓ para moverse · Enter para abrir · Esc para cerrar</span>
          <span>🔒 Sin notas confidenciales (RN-06)</span>
        </div>
      </div>
    </div>
  );
}
