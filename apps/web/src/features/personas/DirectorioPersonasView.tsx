"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  EstadoPersonaDto,
  PersonaListaItemDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { EstadoBadge, ETIQUETA_ESTADO_PERSONA } from "./estado-badge";

const FILTROS_ESTADO: Array<{ value: EstadoPersonaDto | ""; label: string }> = [
  { value: "", label: "Todos" },
  {
    value: "VISITANTE_NUEVO",
    label: ETIQUETA_ESTADO_PERSONA.VISITANTE_NUEVO
  },
  {
    value: "ASISTENTE_RECURRENTE",
    label: ETIQUETA_ESTADO_PERSONA.ASISTENTE_RECURRENTE
  },
  {
    value: "EN_DISCIPULADO",
    label: ETIQUETA_ESTADO_PERSONA.EN_DISCIPULADO
  },
  {
    value: "MIEMBRO_BAUTIZADO",
    label: ETIQUETA_ESTADO_PERSONA.MIEMBRO_BAUTIZADO
  },
  {
    value: "LIDER_ACTIVO",
    label: ETIQUETA_ESTADO_PERSONA.LIDER_ACTIVO
  },
  {
    value: "INACTIVO",
    label: ETIQUETA_ESTADO_PERSONA.INACTIVO
  }
];

function formatearFechaCorta(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "-";
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function DirectorioPersonasView() {
  const searchParams = useSearchParams();
  const estadoInicial = (searchParams.get("estado") ?? "") as
    | EstadoPersonaDto
    | "";

  const [estadoFiltro, setEstadoFiltro] = useState<EstadoPersonaDto | "">(
    estadoInicial
  );
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);

  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [usandoBusquedaDifusa, setUsandoBusquedaDifusa] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const termino = busquedaDebounced.trim();

    async function cargarPersonas() {
      setCargando(true);
      setError(null);
      try {
        // Reutilizamos el endpoint de búsqueda difusa (unaccent + pg_trgm) cuando hay >= 2 caracteres
        if (termino.length >= 2) {
          setUsandoBusquedaDifusa(true);
          const resDifuso = await samiWebApi.buscarGlobal({
            q: termino,
            limite: 20,
            estado: estadoFiltro,
            signal: controller.signal
          });
          setPersonas(
            resDifuso.personas.map((p) => ({
              id: p.id,
              nombre: p.nombre,
              apellido: p.apellido,
              nombreCompleto: p.nombreCompleto,
              telefono: p.telefono,
              email: p.email,
              fechaVisita: p.fechaVisita,
              fechaNacimiento: null,
              edad: null,
              categoriaEtaria: null,
              estado: p.estado,
              estadoPrevio: null,
              fechaBautismo: null,
              bautismoAprobadoPorId: null,
              tipoIncorporacion: null,
              iglesiaOrigen: null
            }))
          );
        } else {
          setUsandoBusquedaDifusa(false);
          const res = await samiWebApi.listarPersonas({
            estado: estadoFiltro,
            q: termino,
            signal: controller.signal
          });
          setPersonas(res.items);
        }
      } catch (err: unknown) {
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
            : "No pudimos cargar el directorio de personas."
        );
      } finally {
        if (!controller.signal.aborted) {
          setCargando(false);
        }
      }
    }

    void cargarPersonas();
    return () => {
      controller.abort();
    };
  }, [estadoFiltro, busquedaDebounced]);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
          Congregación
        </p>
        <h1 className="mt-1 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
          Directorio de Personas
        </h1>
        <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
          Buscá por nombre, apellido o teléfono (tolera acentos y errores leves)
          y filtrá según su etapa espiritual.
        </p>
      </header>

      {/* Buscador debounced (300ms) con botón explícito Limpiar y pills de estado */}
      <section className="rounded-2xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <div className="mb-5">
          <label
            htmlFor="directorio-busqueda"
            className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
          >
            Buscar persona
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="directorio-busqueda"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Ej. Jose, Vani o 3572 15-44..."
              className="min-h-[52px] flex-1 rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] placeholder:text-stone-400 focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20 dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
            {busqueda.length > 0 ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-[#E7E5E0] bg-[#F9F7F3] px-5 text-base font-bold text-[#18181B] transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
              >
                <span aria-hidden="true">✕</span>
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>
          {usandoBusquedaDifusa ? (
            <p className="mt-2 text-sm font-medium text-brand-petrol dark:text-brand-teal">
              ✓ Búsqueda inteligente activa (tolera acentos, mayúsculas y
              errores de tipeo).
            </p>
          ) : null}
        </div>

        <div>
          <p className="mb-2.5 text-base font-semibold text-[#57534E] dark:text-stone-300">
            Filtrar por estado espiritual:
          </p>
          <div className="flex flex-wrap gap-2.5">
            {FILTROS_ESTADO.map((filtro) => {
              const seleccionado = estadoFiltro === filtro.value;
              return (
                <button
                  key={filtro.value || "TODOS"}
                  type="button"
                  onClick={() => setEstadoFiltro(filtro.value)}
                  className={`min-h-[48px] rounded-xl border-[1.5px] px-4 text-base font-bold transition ${
                    seleccionado
                      ? "border-brand-petrol bg-brand-petrol text-white"
                      : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] hover:border-brand-petrol hover:text-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5] dark:hover:border-brand-teal dark:hover:text-brand-teal"
                  }`}
                >
                  {filtro.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-lg font-semibold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300">
          Buscando personas...
        </div>
      ) : personas.length === 0 ? (
        <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-center dark:border-[#2E3331] dark:bg-[#1E2120]">
          <p className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
            No encontramos personas con esos filtros
          </p>
          <p className="mt-2 text-base text-[#57534E] dark:text-stone-300">
            Probá limpiando el buscador o seleccionando la opción &ldquo;Todos&rdquo;.
          </p>
        </div>
      ) : (
        <section className="space-y-3">
          <p className="text-base font-semibold text-[#57534E] dark:text-stone-300">
            Mostrando {personas.length} persona(s)
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {personas.map((persona) => (
              <Link
                key={persona.id}
                href={`/personas/${persona.id}`}
                className="flex flex-col justify-between rounded-2xl border border-[#E7E5E0] bg-white p-5 transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:hover:border-brand-teal"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
                      {persona.nombreCompleto}
                    </h2>
                    <p className="mt-1 text-base font-medium text-[#57534E] dark:text-stone-300">
                      Tel: {persona.telefono}
                    </p>
                    {persona.email ? (
                      <p className="text-base text-[#57534E] dark:text-stone-400">
                        {persona.email}
                      </p>
                    ) : null}
                  </div>
                  <EstadoBadge estado={persona.estado} />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#E7E5E0] pt-3 text-base text-[#57534E] dark:border-[#2E3331] dark:text-stone-300">
                  <span>
                    Primera visita: {formatearFechaCorta(persona.fechaVisita)}
                  </span>
                  <span className="font-bold text-brand-petrol dark:text-brand-teal">
                    Ver ficha →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
