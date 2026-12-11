"use client";

import { ArrowRight, CheckCircle2, Search, X } from "lucide-react";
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
  { value: "", label: "Todos los estados" },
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

function inicialesPersona(nombreCompleto: string): string {
  const partes = nombreCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "P";
  if (partes.length === 1) return partes[0]!.slice(0, 2).toUpperCase();
  return `${partes[0]![0] ?? ""}${partes[partes.length - 1]![0] ?? ""}`.toUpperCase();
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
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Directorio de Personas
          </h1>
          <p className="mt-0.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
            Buscá por nombre, apellido o teléfono (tolera acentos y errores
            leves) y filtrá según etapa espiritual.
          </p>
        </div>

        <span className="inline-flex shrink-0 items-center self-start rounded-full bg-[#E6F2F4] px-3 py-1 text-sm font-semibold tabular-nums text-[#005A70] sm:self-center dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
          {cargando
            ? "Actualizando..."
            : `${personas.length} persona${personas.length === 1 ? "" : "s"}`}
        </span>
      </header>

      {/* Barra superior de filtros estilo SAAC */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C] dark:text-[#9E9B93]"
              />
              <label htmlFor="directorio-busqueda" className="sr-only">
                Buscar persona por nombre, apellido o teléfono
              </label>
              <input
                id="directorio-busqueda"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar persona por nombre, apellido o teléfono..."
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#8E8A82] dark:focus:border-[#33A1A6] dark:focus:bg-[#1C1E1D]"
              />
            </div>

            {busqueda.length > 0 ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-base font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
              >
                <X aria-hidden="true" className="h-4 w-4" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <label htmlFor="directorio-estado" className="sr-only">
              Filtrar por estado espiritual
            </label>
            <select
              id="directorio-estado"
              value={estadoFiltro}
              onChange={(e) =>
                setEstadoFiltro(e.target.value as EstadoPersonaDto | "")
              }
              className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-base font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] focus:border-[#005A70] focus:bg-white focus:outline-none md:w-64 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:focus:border-[#33A1A6]"
            >
              {FILTROS_ESTADO.map((filtro) => (
                <option key={filtro.value || "TODOS"} value={filtro.value}>
                  {filtro.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {usandoBusquedaDifusa ? (
          <p className="mt-2.5 inline-flex items-center gap-1.5 text-sm font-medium text-[#005A70] dark:text-[#67C6D4]">
            <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>
              Búsqueda inteligente activa (tolera acentos, mayúsculas y errores
              de tipeo).
            </span>
          </p>
        ) : null}
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          Buscando personas...
        </div>
      ) : personas.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No encontramos personas con esos filtros
          </p>
          <p className="mt-1.5 text-base text-[#6E6B63] dark:text-[#9E9B93]">
            Probá limpiando el buscador o seleccionando &ldquo;Todos los
            estados&rdquo;.
          </p>
        </div>
      ) : (
        <section className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Persona
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Teléfono / Correo
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Estado
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Primera Visita
                  </th>
                  <th
                    scope="col"
                    className="px-5 py-3.5 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
                  >
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {personas.map((persona) => (
                  <tr
                    key={persona.id}
                    className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F2EFE9] text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                        >
                          {inicialesPersona(persona.nombreCompleto)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            href={`/personas/${persona.id}`}
                            className="block truncate text-base font-semibold text-[#1C1B18] hover:text-[#005A70] dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                          >
                            {persona.nombreCompleto}
                          </Link>
                          {persona.email ? (
                            <p className="truncate text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                              {persona.email}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <p className="text-base font-medium tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                        {persona.telefono}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <EstadoBadge estado={persona.estado} />
                    </td>

                    <td className="px-4 py-3.5 text-base tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      {formatearFechaCorta(persona.fechaVisita)}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/personas/${persona.id}`}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
                      >
                        <span>Ver ficha</span>
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
