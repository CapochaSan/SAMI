"use client";

import {
  Check,
  Home,
  Pencil,
  Plus,
  Search,
  UserMinus,
  UserPlus,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  GrupoFamiliarDetalleDto,
  PersonaListaItemDto,
  RolFamiliarDto
} from "../../shared/contracts";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { EstadoBadge } from "./estado-badge";
import { FamilyTreeConnectors } from "../../shared/ui/EditorialIllustrations";

const ETIQUETA_ROL_FAMILIAR: Record<RolFamiliarDto, string> = {
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  PADRE: "Padre",
  MADRE: "Madre",
  HIJO: "Hijo/a",
  INTEGRANTE: "Integrante"
};

const ROLES_FAMILIARES: RolFamiliarDto[] = [
  "ESPOSO",
  "ESPOSA",
  "PADRE",
  "MADRE",
  "HIJO",
  "INTEGRANTE"
];

function formatearNombreFamilia(nombre: string): string {
  const limpio = nombre.trim();
  if (!limpio) return "Grupo Familiar";
  return /^familia\b/i.test(limpio) ? limpio : `Familia ${limpio}`;
}

export interface GrupoFamiliarCardProps {
  personaId: string;
  personaApellido: string;
  grupoFamiliar: GrupoFamiliarDetalleDto | null;
  soloLectura?: boolean;
  onActualizado: (
    mensaje: string,
    grupoActualizado?: GrupoFamiliarDetalleDto | null
  ) => void;
}

export function GrupoFamiliarCard({
  personaId,
  personaApellido,
  grupoFamiliar,
  soloLectura = false,
  onActualizado
}: GrupoFamiliarCardProps) {
  // Crear grupo familiar
  const [mostrandoCrear, setMostrandoCrear] = useState(false);
  const [apellidoFamilia, setApellidoFamilia] = useState(
    personaApellido.trim()
  );
  const [notasCrear, setNotasCrear] = useState("");
  const [rolInicial, setRolInicial] = useState<RolFamiliarDto>("INTEGRANTE");

  // Renombrar / editar grupo existente
  const [mostrandoRenombrar, setMostrandoRenombrar] = useState(false);
  const [editNombreFamilia, setEditNombreFamilia] = useState("");
  const [editNotasFamilia, setEditNotasFamilia] = useState("");

  // Vincular múltiples familiares (carga todas las personas disponibles y filtra al instante)
  const [mostrandoVincular, setMostrandoVincular] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargandoPersonas, setCargandoPersonas] = useState(false);
  const [personasCargadas, setPersonasCargadas] = useState(false);
  const [seleccionados, setSeleccionados] = useState<
    Record<string, RolFamiliarDto>
  >({});
  const [moverDesdeOtraFamilia, setMoverDesdeOtraFamilia] = useState(false);

  const [procesando, setProcesando] = useState(false);
  const [quitandoPersonaId, setQuitandoPersonaId] = useState<string | null>(
    null
  );
  const [cambiandoRolId, setCambiandoRolId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Cargar el listado completo de personas una sola vez al abrir la búsqueda
  useEffect(() => {
    if (!mostrandoVincular || personasCargadas) return;
    let activo = true;
    setCargandoPersonas(true);
    samiWebApi
      .listarPersonas()
      .then((res) => {
        if (!activo) return;
        const ordenadas = [...res.items].sort((a, b) =>
          a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
        );
        setTodasPersonas(ordenadas);
        setPersonasCargadas(true);
      })
      .catch(() => {
        if (activo) {
          setError("No pudimos cargar el listado de personas disponibles.");
        }
      })
      .finally(() => {
        if (activo) setCargandoPersonas(false);
      });

    return () => {
      activo = false;
    };
  }, [mostrandoVincular, personasCargadas]);

  const candidatos = useMemo(() => {
    const existentes = new Set(
      grupoFamiliar?.integrantes.map((i) => i.personaId) ?? []
    );
    const q = busqueda.trim();
    const qDigitos = q.replace(/\D/g, "");

    return todasPersonas.filter((p) => {
      if (existentes.has(p.id)) return false;
      if (!q) return true;
      if (coincideTextoNormalizado(p.nombreCompleto, q)) return true;
      if (
        qDigitos.length >= 2 &&
        (p.telefono ?? "").replace(/\D/g, "").includes(qDigitos)
      ) {
        return true;
      }
      return false;
    });
  }, [todasPersonas, grupoFamiliar, busqueda]);

  const idsSeleccionados = Object.keys(seleccionados);

  function toggleSeleccionado(id: string) {
    setSeleccionados((prev) => {
      if (id in prev) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: "INTEGRANTE" };
    });
  }

  function cambiarRolSeleccionado(id: string, rol: RolFamiliarDto) {
    setSeleccionados((prev) => ({ ...prev, [id]: rol }));
  }

  function seleccionarTodosVisibles() {
    setSeleccionados((prev) => {
      const next = { ...prev };
      for (const c of candidatos.slice(0, 50)) {
        if (!(c.id in next)) {
          next[c.id] = "INTEGRANTE";
        }
      }
      return next;
    });
  }

  async function manejarCrearGrupo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "CREAR_GRUPO",
        apellidoFamilia: apellidoFamilia.trim(),
        notas: notasCrear.trim() ? notasCrear.trim() : null,
        rolInicial
      });
      setMostrandoCrear(false);
      setNotasCrear("");
      onActualizado(res.mensaje, res.grupoFamiliar);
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

  async function manejarRenombrarGrupo(e: FormEvent) {
    e.preventDefault();
    if (!grupoFamiliar) return;
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "RENOMBRAR_GRUPO",
        grupoFamiliarId: grupoFamiliar.id,
        apellidoFamilia: editNombreFamilia.trim(),
        notas: editNotasFamilia.trim() ? editNotasFamilia.trim() : null
      });
      setMostrandoRenombrar(false);
      onActualizado(res.mensaje, res.grupoFamiliar);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el nombre de la familia."
      );
    } finally {
      setProcesando(false);
    }
  }

  async function manejarVincularMultiples(e: FormEvent) {
    e.preventDefault();
    if (!grupoFamiliar || idsSeleccionados.length === 0) {
      setError("Seleccioná al menos una persona para vincular a la familia.");
      return;
    }
    setError(null);
    setProcesando(true);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "AGREGAR_INTEGRANTES_MASIVO",
        grupoFamiliarId: grupoFamiliar.id,
        integrantes: idsSeleccionados.map((id) => ({
          personaId: id,
          rolFamiliar: seleccionados[id] ?? "INTEGRANTE"
        })),
        moverSiEstabaEnOtraFamilia: moverDesdeOtraFamilia
      });
      setSeleccionados({});
      onActualizado(res.mensaje, res.grupoFamiliar);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos vincular a los familiares seleccionados."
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
    setCambiandoRolId(integrantePersonaId);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "ACTUALIZAR_ROL",
        grupoFamiliarId: grupoFamiliar.id,
        personaVinculadaId: integrantePersonaId,
        rolFamiliar: nuevoRol
      });
      onActualizado(res.mensaje, res.grupoFamiliar);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el rol familiar."
      );
    } finally {
      setCambiandoRolId(null);
    }
  }

  async function manejarQuitarIntegrante(integrantePersonaId: string) {
    if (!grupoFamiliar) return;
    setError(null);
    setQuitandoPersonaId(integrantePersonaId);
    try {
      const res = await samiWebApi.gestionarFamilia(personaId, {
        accion: "QUITAR_INTEGRANTE",
        grupoFamiliarId: grupoFamiliar.id,
        personaVinculadaId: integrantePersonaId
      });
      onActualizado(res.mensaje, res.grupoFamiliar);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos desvincular al integrante."
      );
    } finally {
      setQuitandoPersonaId(null);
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
              {grupoFamiliar
                ? formatearNombreFamilia(grupoFamiliar.apellidoFamilia)
                : "Grupo Familiar"}
            </h2>
            <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
              {grupoFamiliar?.notas
                ? grupoFamiliar.notas
                : "Vínculos familiares para acompañamiento integral de la casa."}
            </p>
          </div>
        </div>

        {soloLectura ? null : grupoFamiliar ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setEditNombreFamilia(grupoFamiliar.apellidoFamilia);
                setEditNotasFamilia(grupoFamiliar.notas ?? "");
                setMostrandoRenombrar((prev) => !prev);
                setMostrandoVincular(false);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Editar nombre</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setMostrandoVincular((prev) => !prev);
                setMostrandoRenombrar(false);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
            >
              <UserPlus aria-hidden="true" className="h-4 w-4" />
              <span>
                {mostrandoVincular ? "Cerrar búsqueda" : "Vincular familiares"}
              </span>
            </button>
          </div>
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
                placeholder="Ingresá el apellido o nombre del grupo familiar"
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
                {ROLES_FAMILIARES.map((r) => (
                  <option key={r} value={r}>
                    {ETIQUETA_ROL_FAMILIAR[r]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="familia-notas-crear"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Referencia o nota (opcional)
            </label>
            <input
              id="familia-notas-crear"
              type="text"
              value={notasCrear}
              onChange={(e) => setNotasCrear(e.target.value)}
              placeholder="Nota breve para distinguir apellidos repetidos"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            />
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

      {/* Formulario renombrar / editar notas */}
      {grupoFamiliar && mostrandoRenombrar ? (
        <form
          onSubmit={(e) => void manejarRenombrarGrupo(e)}
          className="mb-4 space-y-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="editar-nombre-familia"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Nombre del grupo familiar *
              </label>
              <input
                id="editar-nombre-familia"
                type="text"
                required
                minLength={2}
                value={editNombreFamilia}
                onChange={(e) => setEditNombreFamilia(e.target.value)}
                placeholder="Ingresá el nombre del grupo familiar"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label
                htmlFor="editar-notas-familia"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Referencia / nota (opcional)
              </label>
              <input
                id="editar-notas-familia"
                type="text"
                value={editNotasFamilia}
                onChange={(e) => setEditNotasFamilia(e.target.value)}
                placeholder="Referencia breve opcional"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMostrandoRenombrar(false)}
              className="min-h-[40px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={procesando}
              className="min-h-[40px] rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {procesando ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      ) : null}

      {/* Panel multiselección para vincular varios familiares a la vez */}
      {grupoFamiliar && mostrandoVincular ? (
        <form
          onSubmit={(e) => void manejarVincularMultiples(e)}
          className="mb-4 space-y-3.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
              />
              <label htmlFor="buscar-familiar" className="sr-only">
                Buscar personas existentes para vincular
              </label>
              <input
                id="buscar-familiar"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscá por apellido, nombre o teléfono y marcá varios..."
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

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
            <span>
              {cargandoPersonas
                ? "Cargando personas disponibles..."
                : `${candidatos.length} persona${candidatos.length === 1 ? "" : "s"} disponible${candidatos.length === 1 ? "" : "s"} · ${idsSeleccionados.length} seleccionada${idsSeleccionados.length === 1 ? "" : "s"}`}
            </span>
            <div className="flex items-center gap-2">
              {candidatos.length > 0 ? (
                <button
                  type="button"
                  onClick={seleccionarTodosVisibles}
                  className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Seleccionar visibles
                </button>
              ) : null}
              {idsSeleccionados.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSeleccionados({})}
                  className="font-semibold text-[#6E6B63] hover:underline dark:text-[#9E9B93]"
                >
                  Destildar todos
                </button>
              ) : null}
            </div>
          </div>

          {/* Lista completa scrolleable con checkboxes, resaltado y rol por persona */}
          <div className="max-h-72 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {candidatos.length === 0 ? (
              <p className="p-4 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                {cargandoPersonas
                  ? "Cargando personas..."
                  : "No encontramos personas disponibles con ese criterio."}
              </p>
            ) : (
              candidatos.map((c) => {
                const marcado = c.id in seleccionados;
                return (
                  <div
                    key={c.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 transition ${
                      marcado
                        ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20"
                        : "hover:bg-[#F7F5F0]/70 dark:hover:bg-[#242725]/60"
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => toggleSeleccionado(c.id)}
                        className="h-4 w-4 rounded border-[#C8C4BC] accent-[#005A70]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          <HighlightedText
                            text={c.nombreCompleto}
                            query={busqueda}
                          />
                        </p>
                        <p className="truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {c.telefono ? (
                            <HighlightedText
                              text={c.telefono}
                              query={busqueda}
                            />
                          ) : (
                            "Sin teléfono"
                          )}
                          {c.edad !== null ? ` · ${c.edad} años` : ""}
                        </p>
                      </div>
                    </label>

                    {marcado ? (
                      <select
                        aria-label={`Rol familiar para ${c.nombreCompleto}`}
                        value={seleccionados[c.id] ?? "INTEGRANTE"}
                        onChange={(e) =>
                          cambiarRolSeleccionado(
                            c.id,
                            e.target.value as RolFamiliarDto
                          )
                        }
                        className="min-h-[36px] rounded-lg border border-[#005A70]/40 bg-white px-2.5 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        {ROLES_FAMILIARES.map((r) => (
                          <option key={r} value={r}>
                            {ETIQUETA_ROL_FAMILIAR[r]}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#57534E] dark:text-[#C8C4BC]">
            <input
              type="checkbox"
              checked={moverDesdeOtraFamilia}
              onChange={(e) => setMoverDesdeOtraFamilia(e.target.checked)}
              className="h-4 w-4 rounded border-[#C8C4BC] accent-[#005A70]"
            />
            <span>
              Si alguna persona ya estaba en otra familia, moverla a esta
              automáticamente
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setMostrandoVincular(false);
                setSeleccionados({});
              }}
              className="min-h-[42px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              Cerrar
            </button>
            <button
              type="submit"
              disabled={procesando || idsSeleccionados.length === 0}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>
                {procesando
                  ? "Vinculando..."
                  : idsSeleccionados.length <= 1
                    ? "Sumar a la Familia"
                    : `Sumar ${idsSeleccionados.length} a la Familia`}
              </span>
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
        <>
          <FamilyTreeConnectors
            integrantes={grupoFamiliar.integrantes}
            personaActualId={personaId}
          />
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
                  {miembro.telefono || "Sin teléfono"}
                  {miembro.edad !== null ? ` · ${miembro.edad} años` : ""}
                </p>
              </div>

              {!soloLectura ? (
                <div className="flex shrink-0 items-center gap-2">
                  <select
                    aria-label={`Rol familiar de ${miembro.nombreCompleto}`}
                    disabled={cambiandoRolId === miembro.personaId}
                    value={miembro.rolFamiliar}
                    onChange={(e) =>
                      void manejarCambiarRol(
                        miembro.personaId,
                        e.target.value as RolFamiliarDto
                      )
                    }
                    className="min-h-[38px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-2.5 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    {ROLES_FAMILIARES.map((r) => (
                      <option key={r} value={r}>
                        {ETIQUETA_ROL_FAMILIAR[r]}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={quitandoPersonaId === miembro.personaId}
                    onClick={() => void manejarQuitarIntegrante(miembro.personaId)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                  >
                    <UserMinus aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {quitandoPersonaId === miembro.personaId
                        ? "Quitando..."
                        : "Quitar"}
                    </span>
                  </button>
                </div>
              ) : null}
            </div>
          ))}
          </div>
        </>
      )}
    </section>
  );
}
