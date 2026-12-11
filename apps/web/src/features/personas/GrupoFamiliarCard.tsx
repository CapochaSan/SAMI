"use client";

import { Home, Plus, Search, UserMinus, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  GrupoFamiliarDetalleDto,
  PersonaListaItemDto,
  RolFamiliarDto
} from "../../shared/contracts";
import { useDebounce } from "../../shared/hooks/useDebounce";
import { EstadoBadge } from "./estado-badge";

const ETIQUETA_ROL_FAMILIAR: Record<RolFamiliarDto, string> = {
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  PADRE: "Padre",
  MADRE: "Madre",
  HIJO: "Hijo/a",
  INTEGRANTE: "Integrante"
};

export interface GrupoFamiliarCardProps {
  personaId: string;
  personaApellido: string;
  grupoFamiliar: GrupoFamiliarDetalleDto | null;
  onActualizado: (mensaje: string) => void;
}

export function GrupoFamiliarCard({
  personaId,
  personaApellido,
  grupoFamiliar,
  onActualizado
}: GrupoFamiliarCardProps) {
  const [mostrandoCrear, setMostrandoCrear] = useState(false);
  const [apellidoFamilia, setApellidoFamilia] = useState(
    `Familia ${personaApellido}`
  );
  const [rolInicial, setRolInicial] = useState<RolFamiliarDto>("INTEGRANTE");

  const [mostrandoVincular, setMostrandoVincular] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const busquedaDebounced = useDebounce(busqueda, 300);
  const [candidatos, setCandidatos] = useState<PersonaListaItemDto[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [personaSeleccionadaId, setPersonaSeleccionadaId] = useState("");
  const [rolNuevoFamiliar, setRolNuevoFamiliar] =
    useState<RolFamiliarDto>("INTEGRANTE");

  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mostrandoVincular) return;
    const controller = new AbortController();
    const termino = busquedaDebounced.trim();

    async function buscarPersonas() {
      setBuscando(true);
      try {
        if (termino.length >= 2) {
          const res = await samiWebApi.buscarGlobal({
            q: termino,
            limite: 15,
            signal: controller.signal
          });
          const existentes = new Set(
            grupoFamiliar?.integrantes.map((i) => i.personaId) ?? []
          );
          setCandidatos(
            res.personas
              .filter((p) => !existentes.has(p.id))
              .map((p) => ({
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
          const res = await samiWebApi.listarPersonas({
            signal: controller.signal
          });
          const existentes = new Set(
            grupoFamiliar?.integrantes.map((i) => i.personaId) ?? []
          );
          setCandidatos(
            res.items.filter((p) => !existentes.has(p.id)).slice(0, 15)
          );
        }
      } catch {
        // Silenciar aborts
      } finally {
        if (!controller.signal.aborted) {
          setBuscando(false);
        }
      }
    }

    void buscarPersonas();
    return () => controller.abort();
  }, [mostrandoVincular, busquedaDebounced, grupoFamiliar]);

  async function manejarCrearGrupo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "CREAR_GRUPO",
        apellidoFamilia: apellidoFamilia.trim(),
        rolInicial
      });
      setMostrandoCrear(false);
      onActualizado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear el grupo familiar."
      );
    } finally {
      setProcesando(false);
    }
  }

  async function manejarVincularFamiliar(e: FormEvent) {
    e.preventDefault();
    if (!grupoFamiliar || !personaSeleccionadaId) {
      setError("Seleccioná una persona para vincular a la familia.");
      return;
    }
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "AGREGAR_INTEGRANTE",
        grupoFamiliarId: grupoFamiliar.id,
        personaVinculadaId: personaSeleccionadaId,
        rolFamiliar: rolNuevoFamiliar
      });
      setPersonaSeleccionadaId("");
      setBusqueda("");
      setMostrandoVincular(false);
      onActualizado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos vincular al familiar."
      );
    } finally {
      setProcesando(false);
    }
  }

  async function manejarCambiarRol(
    integrantePersonaId: string,
    nuevoRol: RolFamiliarDto
  ) {
    if (!grupoFamiliar) return;
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "ACTUALIZAR_ROL",
        grupoFamiliarId: grupoFamiliar.id,
        personaVinculadaId: integrantePersonaId,
        rolFamiliar: nuevoRol
      });
      onActualizado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el rol familiar."
      );
    } finally {
      setProcesando(false);
    }
  }

  async function manejarQuitarIntegrante(integrantePersonaId: string) {
    if (!grupoFamiliar) return;
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "QUITAR_INTEGRANTE",
        grupoFamiliarId: grupoFamiliar.id,
        personaVinculadaId: integrantePersonaId
      });
      onActualizado(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos desvincular al integrante."
      );
    } finally {
      setProcesando(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
          >
            <Home className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Grupo Familiar
              {grupoFamiliar ? ` · ${grupoFamiliar.apellidoFamilia}` : ""}
            </h2>
            <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
              Vínculos familiares para acompañamiento integral de la casa.
            </p>
          </div>
        </div>

        {grupoFamiliar ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMostrandoVincular((prev) => !prev);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            <span>
              {mostrandoVincular ? "Cerrar búsqueda" : "Vincular familiar"}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setMostrandoCrear((prev) => !prev);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <Plus aria-hidden="true" className="h-4 w-4" />
            <span>Crear Grupo Familiar</span>
          </button>
        )}
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {/* Formulario crear grupo familiar */}
      {!grupoFamiliar && mostrandoCrear ? (
        <form
          onSubmit={(e) => void manejarCrearGrupo(e)}
          className="mb-4 space-y-3.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="familia-apellido"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Apellido o nombre de la familia *
              </label>
              <input
                id="familia-apellido"
                type="text"
                required
                value={apellidoFamilia}
                onChange={(e) => setApellidoFamilia(e.target.value)}
                placeholder="Ej. Familia Vagni"
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="familia-rol-inicial"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Rol en la Familia *
              </label>
              <select
                id="familia-rol-inicial"
                value={rolInicial}
                onChange={(e) =>
                  setRolInicial(e.target.value as RolFamiliarDto)
                }
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="ESPOSO">Esposo</option>
                <option value="ESPOSA">Esposa</option>
                <option value="PADRE">Padre</option>
                <option value="MADRE">Madre</option>
                <option value="HIJO">Hijo/a</option>
                <option value="INTEGRANTE">Integrante</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrandoCrear(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={procesando}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {procesando ? "Creando..." : "Confirmar Familia"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Formulario vincular familiar con buscador debounced */}
      {grupoFamiliar && mostrandoVincular ? (
        <form
          onSubmit={(e) => void manejarVincularFamiliar(e)}
          className="mb-4 space-y-3.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <label htmlFor="buscar-familiar" className="sr-only">
                Buscar persona existente para vincular
              </label>
              <input
                id="buscar-familiar"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar persona por nombre, apellido o teléfono..."
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>

            {busqueda ? (
              <button
                type="button"
                onClick={() => setBusqueda("")}
                className="inline-flex min-h-[46px] items-center justify-center gap-1 rounded-xl bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="select-familiar"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Persona a vincular *
              </label>
              <select
                id="select-familiar"
                required
                value={personaSeleccionadaId}
                onChange={(e) => setPersonaSeleccionadaId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="">
                  {buscando
                    ? "Buscando personas..."
                    : "-- Seleccioná una persona --"}
                </option>
                {candidatos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombreCompleto} ({c.telefono})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="rol-nuevo-familiar"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Rol en la Familia *
              </label>
              <select
                id="rol-nuevo-familiar"
                value={rolNuevoFamiliar}
                onChange={(e) =>
                  setRolNuevoFamiliar(e.target.value as RolFamiliarDto)
                }
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              >
                <option value="ESPOSO">Esposo</option>
                <option value="ESPOSA">Esposa</option>
                <option value="PADRE">Padre</option>
                <option value="MADRE">Madre</option>
                <option value="HIJO">Hijo/a</option>
                <option value="INTEGRANTE">Integrante</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrandoVincular(false)}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={procesando || !personaSeleccionadaId}
              className="min-h-[42px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {procesando ? "Vinculando..." : "Sumar a la Familia"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Listado de integrantes */}
      {!grupoFamiliar ? (
        <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
          Esta persona todavía no está vinculada a un grupo familiar.
        </p>
      ) : (
        <div className="divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
          {grupoFamiliar.integrantes.map((miembro) => (
            <div
              key={miembro.personaId}
              className="flex flex-col justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/personas/${miembro.personaId}`}
                    className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                  >
                    {miembro.nombreCompleto}
                  </Link>
                  <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                    {ETIQUETA_ROL_FAMILIAR[miembro.rolFamiliar]}
                  </span>
                  <EstadoBadge estado={miembro.estado} />
                </div>
                <p className="mt-0.5 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                  {miembro.telefono}
                  {miembro.edad !== null ? ` · ${miembro.edad} años` : ""}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <select
                  aria-label={`Rol familiar de ${miembro.nombreCompleto}`}
                  disabled={procesando}
                  value={miembro.rolFamiliar}
                  onChange={(e) =>
                    void manejarCambiarRol(
                      miembro.personaId,
                      e.target.value as RolFamiliarDto
                    )
                  }
                  className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <option value="ESPOSO">Esposo</option>
                  <option value="ESPOSA">Esposa</option>
                  <option value="PADRE">Padre</option>
                  <option value="MADRE">Madre</option>
                  <option value="HIJO">Hijo/a</option>
                  <option value="INTEGRANTE">Integrante</option>
                </select>

                <button
                  type="button"
                  disabled={procesando}
                  onClick={() => void manejarQuitarIntegrante(miembro.personaId)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                >
                  <UserMinus aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Quitar</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
