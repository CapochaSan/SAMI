"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  EstadoPersonaDto,
  PersonaListaItemDto
} from "../../shared/contracts";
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
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargarPersonas = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const res = await samiWebApi.listarPersonas({
        estado: estadoFiltro,
        q: busqueda
      });
      setPersonas(res.items);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el directorio de personas."
      );
    } finally {
      setCargando(false);
    }
  }, [estadoFiltro, busqueda]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void cargarPersonas();
    }, 200);
    return () => clearTimeout(timer);
  }, [cargarPersonas]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">
          Directorio de Personas
        </h1>
        <p className="mt-1 text-base text-slate-600">
          Buscá por nombre, apellido o teléfono y filtrá según su etapa
          espiritual.
        </p>
      </header>

      {/* Buscador y pills de estado (sin dropdowns complejos) */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="mb-5">
          <label
            htmlFor="directorio-busqueda"
            className="mb-2 block text-lg font-semibold text-[#0F172A]"
          >
            Buscar persona
          </label>
          <input
            id="directorio-busqueda"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Escribí nombre, apellido o número de teléfono..."
            className="min-h-[48px] w-full rounded-xl border-[1.5px] border-slate-400 bg-white px-4 text-lg text-[#0F172A] placeholder:text-slate-400 focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20"
          />
        </div>

        <div>
          <p className="mb-2.5 text-base font-semibold text-slate-700">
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
                      ? "border-brand-petrol bg-brand-petrol text-white shadow-sm"
                      : "border-slate-300 bg-white text-slate-800 hover:border-brand-petrol hover:text-brand-petrol"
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
          className="rounded-xl border border-red-300 bg-red-50 p-5 text-base font-semibold text-red-900"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-600">
          Buscando personas...
        </div>
      ) : personas.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-xl font-bold text-[#0F172A]">
            No encontramos personas con esos filtros
          </p>
          <p className="mt-2 text-base text-slate-600">
            Probá limpiando el buscador o seleccionando la opción &ldquo;Todos&rdquo;.
          </p>
        </div>
      ) : (
        <section className="space-y-3">
          <p className="text-base font-semibold text-slate-600">
            Mostrando {personas.length} persona(s)
          </p>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {personas.map((persona) => (
              <Link
                key={persona.id}
                href={`/personas/${persona.id}`}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm transition hover:border-brand-petrol hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-[#0F172A]">
                      {persona.nombreCompleto}
                    </h2>
                    <p className="mt-1 text-base font-medium text-slate-700">
                      Tel: {persona.telefono}
                    </p>
                    {persona.email ? (
                      <p className="text-base text-slate-600">
                        {persona.email}
                      </p>
                    ) : null}
                  </div>
                  <EstadoBadge estado={persona.estado} />
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-base text-slate-600">
                  <span>
                    Primera visita: {formatearFechaCorta(persona.fechaVisita)}
                  </span>
                  <span className="font-bold text-brand-petrol">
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
