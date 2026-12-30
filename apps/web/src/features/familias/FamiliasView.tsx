"use client";

import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  Home,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  SAMI_QUERY_STALE_TIME_MS,
  samiQueryKeys
} from "../../shared/query/sami-query-client";
import {
  FamiliaConsultaItemDto,
  PersonaListaItemDto,
  RolFamiliarDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { SkeletonCard } from "../../shared/ui/Skeleton";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { EstadoBadge } from "../personas/estado-badge";

const ETIQUETA_ROL_FAMILIAR: Record<RolFamiliarDto, string> = {
  ESPOSO: "Esposo",
  ESPOSA: "Esposa",
  PADRE: "Padre",
  MADRE: "Madre",
  HIJO: "Hijo / Hija",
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

export function FamiliasView() {
  const queryClient = useQueryClient();
  const cachedFam = queryClient.getQueryData<{
    total: number;
    items: FamiliaConsultaItemDto[];
  }>(samiQueryKeys.familiasLista());
  const cachedPer = queryClient.getQueryData<{
    items: PersonaListaItemDto[];
  }>(samiQueryKeys.personasLista(""));
  const [busqueda, setBusqueda] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [todasFamilias, setTodasFamilias] = useState<FamiliaConsultaItemDto[]>(
    cachedFam?.items ?? []
  );
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>(
    () =>
      cachedPer?.items
        ? [...cachedPer.items].sort((a, b) =>
            a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
          )
        : []
  );
  const [cargando, setCargando] = useState(!cachedFam);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  // Tarjetas compactas desplegables (set de IDs expandidos manualmente)
  const [expandidasManual, setExpandidasManual] = useState<Set<string>>(
    () => new Set()
  );
  // Si el usuario colapsa explícitamente una tarjeta durante una búsqueda
  const [colapsadasEnBusqueda, setColapsadasEnBusqueda] = useState<Set<string>>(
    () => new Set()
  );

  // Estados de acciones por fila (sin recargar la página)
  const [quitandoKey, setQuitandoKey] = useState<string | null>(null);
  const [cambiandoRolKey, setCambiandoRolKey] = useState<string | null>(null);
  const [confirmandoEliminarId, setConfirmandoEliminarId] = useState<
    string | null
  >(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  // Modal Editar / Renombrar Familia
  const [familiaEditando, setFamiliaEditando] =
    useState<FamiliaConsultaItemDto | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editNotas, setEditNotas] = useState("");
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  // Modal Crear Nueva Familia o Sumar Integrantes (multiselección)
  const [modalMiembrosModo, setModalMiembrosModo] = useState<
    | { tipo: "CREAR" }
    | { tipo: "SUMAR"; familia: FamiliaConsultaItemDto }
    | null
  >(null);
  const [nuevoNombreFamilia, setNuevoNombreFamilia] = useState("");
  const [nuevasNotasFamilia, setNuevasNotasFamilia] = useState("");
  const [busquedaModal, setBusquedaModal] = useState("");
  const [soloSinFamilia, setSoloSinFamilia] = useState(false);
  const [seleccionados, setSeleccionados] = useState<
    Record<string, RolFamiliarDto>
  >({});
  const [moverDesdeOtraFamilia, setMoverDesdeOtraFamilia] = useState(false);
  const [guardandoModal, setGuardandoModal] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const cargarInicial = useCallback(
    async (silencioso = false) => {
      if (!silencioso && !queryClient.getQueryData(samiQueryKeys.familiasLista())) {
        setCargando(true);
      }
      setError(null);
      try {
        const staleTime = silencioso ? 0 : SAMI_QUERY_STALE_TIME_MS;
        const [resFam, resPer] = await Promise.all([
          queryClient.fetchQuery({
            queryKey: samiQueryKeys.familiasLista(),
            queryFn: () => samiWebApi.listarFamilias(),
            staleTime
          }),
          queryClient.fetchQuery({
            queryKey: samiQueryKeys.personasLista(""),
            queryFn: () => samiWebApi.listarPersonas(),
            staleTime
          })
        ]);
        setTodasFamilias(resFam.items);
        setTodasPersonas(
          [...resPer.items].sort((a, b) =>
            a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
          )
        );
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el directorio de familias."
        );
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [queryClient]
  );

  useEffect(() => {
    void cargarInicial(false);
  }, [cargarInicial]);

  // Reiniciar overrides de colapso y página al cambiar la búsqueda
  useEffect(() => {
    setColapsadasEnBusqueda(new Set());
    setPage(1);
  }, [busqueda]);

  // Mapa personaId -> familia actual (para avisar en el selector si ya pertenece a otra)
  const familiaPorPersonaId = useMemo(() => {
    const mapa = new Map<string, { id: string; nombre: string }>();
    for (const fam of todasFamilias) {
      for (const i of fam.integrantes) {
        mapa.set(i.personaId, { id: fam.id, nombre: fam.apellidoFamilia });
      }
    }
    return mapa;
  }, [todasFamilias]);

  const consultaActiva = busqueda.trim();
  const hayBusqueda = consultaActiva.length > 0;

  // Filtrado instantáneo en cliente + detección de integrantes que coinciden
  const familiasFiltradas = useMemo(() => {
    if (!consultaActiva) return todasFamilias;
    const qDigitos = consultaActiva.replace(/\D/g, "");
    return todasFamilias.filter(
      (g) =>
        coincideTextoNormalizado(g.apellidoFamilia, consultaActiva) ||
        (g.notas && coincideTextoNormalizado(g.notas, consultaActiva)) ||
        g.integrantes.some(
          (i) =>
            coincideTextoNormalizado(i.nombreCompleto, consultaActiva) ||
            (qDigitos.length >= 2 &&
              i.telefono.replace(/\D/g, "").includes(qDigitos))
        )
    );
  }, [todasFamilias, consultaActiva]);

  // Personas candidatas dentro del modal de crear / sumar (muestra todas las disponibles)
  const personasDisponiblesModal = useMemo(() => {
    const idsEnEstaFamilia =
      modalMiembrosModo?.tipo === "SUMAR"
        ? new Set(modalMiembrosModo.familia.integrantes.map((i) => i.personaId))
        : new Set<string>();

    const q = busquedaModal.trim();
    const qDigitos = q.replace(/\D/g, "");

    return todasPersonas.filter((p) => {
      if (idsEnEstaFamilia.has(p.id)) return false;
      if (soloSinFamilia && familiaPorPersonaId.has(p.id)) return false;
      if (!q) return true;
      const coincideNombre = coincideTextoNormalizado(p.nombreCompleto, q);
      const coincideTel =
        qDigitos.length >= 2 &&
        (p.telefono ?? "").replace(/\D/g, "").includes(qDigitos);
      return coincideNombre || coincideTel;
    });
  }, [
    todasPersonas,
    modalMiembrosModo,
    busquedaModal,
    soloSinFamilia,
    familiaPorPersonaId
  ]);

  const idsSeleccionados = Object.keys(seleccionados);
  const haySeleccionadosEnOtraFamilia = useMemo(
    () =>
      idsSeleccionados.some((id) => {
        const fam = familiaPorPersonaId.get(id);
        if (!fam) return false;
        if (
          modalMiembrosModo?.tipo === "SUMAR" &&
          fam.id === modalMiembrosModo.familia.id
        ) {
          return false;
        }
        return true;
      }),
    [idsSeleccionados, familiaPorPersonaId, modalMiembrosModo]
  );

  function estaExpandida(famId: string): boolean {
    if (hayBusqueda) {
      return !colapsadasEnBusqueda.has(famId);
    }
    return expandidasManual.has(famId);
  }

  function toggleExpandir(famId: string) {
    if (hayBusqueda) {
      setColapsadasEnBusqueda((prev) => {
        const next = new Set(prev);
        if (next.has(famId)) next.delete(famId);
        else next.add(famId);
        return next;
      });
      return;
    }
    setExpandidasManual((prev) => {
      const next = new Set(prev);
      if (next.has(famId)) next.delete(famId);
      else next.add(famId);
      return next;
    });
  }

  const todasExpandidas = useMemo(() => {
    if (familiasFiltradas.length === 0) return false;
    return familiasFiltradas.every((f) =>
      hayBusqueda
        ? !colapsadasEnBusqueda.has(f.id)
        : expandidasManual.has(f.id)
    );
  }, [familiasFiltradas, hayBusqueda, colapsadasEnBusqueda, expandidasManual]);

  function toggleTodasExpandidas() {
    if (todasExpandidas) {
      if (hayBusqueda) {
        setColapsadasEnBusqueda(new Set(familiasFiltradas.map((f) => f.id)));
      } else {
        setExpandidasManual(new Set());
      }
    } else {
      if (hayBusqueda) {
        setColapsadasEnBusqueda(new Set());
      } else {
        setExpandidasManual(new Set(familiasFiltradas.map((f) => f.id)));
      }
    }
  }

  function actualizarFamiliaEnEstado(
    actualizada: FamiliaConsultaItemDto,
    idsMovidos?: Set<string>
  ) {
    setTodasFamilias((prev) => {
      const existe = prev.some((f) => f.id === actualizada.id);
      const base = existe
        ? prev.map((f) => {
            if (f.id === actualizada.id) return actualizada;
            if (idsMovidos && idsMovidos.size > 0) {
              return {
                ...f,
                integrantes: f.integrantes.filter(
                  (i) => !idsMovidos.has(i.personaId)
                )
              };
            }
            return f;
          })
        : [
            ...prev.map((f) =>
              idsMovidos && idsMovidos.size > 0
                ? {
                    ...f,
                    integrantes: f.integrantes.filter(
                      (i) => !idsMovidos.has(i.personaId)
                    )
                  }
                : f
            ),
            actualizada
          ];
      return [...base].sort((a, b) =>
        a.apellidoFamilia.localeCompare(b.apellidoFamilia, "es")
      );
    });
  }

  function abrirModalCrear() {
    setErrorModal(null);
    setNuevoNombreFamilia("");
    setNuevasNotasFamilia("");
    setBusquedaModal("");
    setSoloSinFamilia(false);
    setSeleccionados({});
    setMoverDesdeOtraFamilia(false);
    setModalMiembrosModo({ tipo: "CREAR" });
  }

  function abrirModalSumar(familia: FamiliaConsultaItemDto) {
    setErrorModal(null);
    setBusquedaModal("");
    setSoloSinFamilia(false);
    setSeleccionados({});
    setMoverDesdeOtraFamilia(false);
    setModalMiembrosModo({ tipo: "SUMAR", familia });
  }

  function abrirModalEditar(familia: FamiliaConsultaItemDto) {
    setErrorEdit(null);
    setFamiliaEditando(familia);
    setEditNombre(familia.apellidoFamilia);
    setEditNotas(familia.notas ?? "");
  }

  function toggleSeleccionado(personaId: string) {
    setSeleccionados((prev) => {
      if (personaId in prev) {
        const next = { ...prev };
        delete next[personaId];
        return next;
      }
      return { ...prev, [personaId]: "INTEGRANTE" };
    });
  }

  function seleccionarVisiblesModal() {
    setSeleccionados((prev) => {
      const next = { ...prev };
      for (const p of personasDisponiblesModal.slice(0, 50)) {
        if (!(p.id in next)) {
          next[p.id] = "INTEGRANTE";
        }
      }
      return next;
    });
  }

  async function manejarGuardarModalMiembros(e: FormEvent) {
    e.preventDefault();
    if (!modalMiembrosModo) return;
    setErrorModal(null);
    setGuardandoModal(true);

    const listaIntegrantes = idsSeleccionados.map((personaId) => ({
      personaId,
      rolFamiliar: seleccionados[personaId] ?? "INTEGRANTE"
    }));
    const setIdsSeleccionados = new Set(idsSeleccionados);

    try {
      if (modalMiembrosModo.tipo === "CREAR") {
        if (nuevoNombreFamilia.trim().length < 2) {
          setErrorModal(
            "Ingresá un nombre para el grupo familiar (al menos 2 caracteres)."
          );
          setGuardandoModal(false);
          return;
        }
        const res = await samiWebApi.crearFamiliaDirecta({
          apellidoFamilia: nuevoNombreFamilia.trim(),
          notas: nuevasNotasFamilia.trim() ? nuevasNotasFamilia.trim() : null,
          integrantes: listaIntegrantes,
          moverSiEstabaEnOtraFamilia: moverDesdeOtraFamilia
        });
        actualizarFamiliaEnEstado(
          res.familia,
          moverDesdeOtraFamilia ? setIdsSeleccionados : undefined
        );
        // Expandir automáticamente la familia recién creada para ver sus integrantes
        setExpandidasManual((prev) => new Set(prev).add(res.familia.id));
        setConfirmacion(res.mensaje);
        setModalMiembrosModo(null);
      } else {
        if (listaIntegrantes.length === 0) {
          setErrorModal(
            "Seleccioná al menos una persona para sumar a esta familia."
          );
          setGuardandoModal(false);
          return;
        }
        const res = await samiWebApi.agregarIntegrantesFamilia(
          modalMiembrosModo.familia.id,
          {
            integrantes: listaIntegrantes,
            moverSiEstabaEnOtraFamilia: moverDesdeOtraFamilia
          }
        );
        actualizarFamiliaEnEstado(
          res.familia,
          moverDesdeOtraFamilia ? setIdsSeleccionados : undefined
        );
        setExpandidasManual((prev) => new Set(prev).add(res.familia.id));
        setConfirmacion(res.mensaje);
        setModalMiembrosModo(null);
      }
    } catch (err) {
      setErrorModal(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar los integrantes en la familia."
      );
    } finally {
      setGuardandoModal(false);
    }
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    if (!familiaEditando) return;
    setErrorEdit(null);
    setGuardandoEdit(true);
    try {
      const res = await samiWebApi.actualizarFamilia(familiaEditando.id, {
        apellidoFamilia: editNombre.trim(),
        notas: editNotas.trim() ? editNotas.trim() : null
      });
      actualizarFamiliaEnEstado(res.familia);
      setConfirmacion(res.mensaje);
      setFamiliaEditando(null);
    } catch (err) {
      setErrorEdit(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el grupo familiar."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function manejarCambiarRol(
    familiaId: string,
    personaId: string,
    nuevoRol: RolFamiliarDto
  ) {
    const key = `${familiaId}:${personaId}`;
    setCambiandoRolKey(key);
    setError(null);
    try {
      const res = await samiWebApi.actualizarRolIntegranteFamilia(
        familiaId,
        personaId,
        nuevoRol
      );
      actualizarFamiliaEnEstado(res.familia);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cambiar el rol familiar."
      );
    } finally {
      setCambiandoRolKey(null);
    }
  }

  async function manejarQuitarIntegrante(
    familiaId: string,
    personaId: string,
    nombrePersona: string
  ) {
    const key = `${familiaId}:${personaId}`;
    setQuitandoKey(key);
    setError(null);
    try {
      const res = await samiWebApi.quitarIntegranteFamilia(
        familiaId,
        personaId
      );
      actualizarFamiliaEnEstado(res.familia);
      setConfirmacion(`${nombrePersona} fue desvinculado/a del grupo familiar.`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos desvincular al integrante."
      );
    } finally {
      setQuitandoKey(null);
    }
  }

  async function manejarEliminarFamilia(familia: FamiliaConsultaItemDto) {
    setEliminandoId(familia.id);
    setError(null);
    try {
      const res = await samiWebApi.eliminarFamilia(familia.id);
      setTodasFamilias((prev) => prev.filter((f) => f.id !== familia.id));
      setConfirmandoEliminarId(null);
      setConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el grupo familiar."
      );
    } finally {
      setEliminandoId(null);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="hidden items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:flex">
          <Home className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]" />
          <span>Grupos Familiares</span>
        </h1>

        <button
          type="button"
          onClick={abrirModalCrear}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nueva Familia</span>
        </button>
      </header>

      {/* Buscador + barra de control compacta */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar familia por apellido, referencia, nombre de integrante o teléfono..."
              aria-label="Buscar grupo familiar"
              className="min-h-[46px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {busqueda.length > 0 ? (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <X className="h-4 w-4" />
              <span>Limpiar</span>
            </button>
          ) : null}

          {familiasFiltradas.length > 0 ? (
            <button
              type="button"
              onClick={toggleTodasExpandidas}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-xs font-semibold text-[#57534E] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
            >
              {todasExpandidas ? (
                <>
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  <span>Contraer todas</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  <span>Desplegar todas</span>
                </>
              )}
            </button>
          ) : null}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
          <span className="tabular-nums">
            Mostrando <strong>{familiasFiltradas.length}</strong> de{" "}
            {todasFamilias.length} grupo
            {todasFamilias.length === 1 ? "" : "s"} familiar
            {todasFamilias.length === 1 ? "" : "es"}
          </span>
          {hayBusqueda ? (
            <span>
              Se despliegan y resaltan automáticamente las coincidencias con{" "}
              <strong className="text-[#1C1B18] dark:text-[#F3F2EE]">
                &ldquo;{consultaActiva}&rdquo;
              </strong>
            </span>
          ) : null}
        </div>
      </section>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFE0E5] bg-[#E6F2F4] px-4 py-3 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
        >
          <span>{confirmacion}</span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar aviso"
            className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div
          className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
          aria-label="Cargando grupos familiares"
        >
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : familiasFiltradas.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {todasFamilias.length === 0
              ? "Todavía no hay grupos familiares cargados"
              : "No encontramos familias con ese criterio"}
          </p>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Tocá <strong>+ Nueva Familia</strong> para armar un grupo familiar
            seleccionando varios integrantes a la vez.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <section className="grid grid-cols-1 items-start gap-3.5 lg:grid-cols-2">
            {familiasFiltradas
              .slice((page - 1) * pageSize, page * pageSize)
              .map((fam) => {
            const confirmandoEliminar = confirmandoEliminarId === fam.id;
            const expandida = estaExpandida(fam.id);
            const qDigitos = consultaActiva.replace(/\D/g, "");

            const integrantesCoincidentes = hayBusqueda
              ? fam.integrantes.filter(
                  (i) =>
                    coincideTextoNormalizado(
                      i.nombreCompleto,
                      consultaActiva
                    ) ||
                    (qDigitos.length >= 2 &&
                      i.telefono.replace(/\D/g, "").includes(qDigitos))
                )
              : [];

            return (
              <article
                key={fam.id}
                className={`rounded-2xl border bg-white p-4 shadow-saac transition dark:bg-[#1C1E1D] ${
                  expandida
                    ? "border-[#005A70]/35 dark:border-[#33A1A6]/40"
                    : "border-[#E6E3DC] hover:border-[#CFCAC0] dark:border-[#2B2E2C] dark:hover:border-[#3E423F]"
                }`}
              >
                {/* Encabezado simétrico: Fila 1 (título 1 línea + acciones) + Fila 2 (conteo e integrantes) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleExpandir(fam.id)}
                      aria-expanded={expandida}
                      title={
                        fam.notas
                          ? `${formatearNombreFamilia(fam.apellidoFamilia)} — ${fam.notas}`
                          : formatearNombreFamilia(fam.apellidoFamilia)
                      }
                      className="group min-w-0 flex-1 text-left"
                    >
                      <h2 className="truncate text-[15px] font-semibold leading-snug text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                        <HighlightedText
                          text={formatearNombreFamilia(fam.apellidoFamilia)}
                          query={consultaActiva}
                        />
                      </h2>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => abrirModalSumar(fam)}
                        title="Sumar integrantes"
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#005A70] px-2.5 text-xs font-semibold text-white transition hover:bg-[#004657]"
                      >
                        <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="hidden sm:inline">Sumar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalEditar(fam)}
                        title="Renombrar o editar referencia"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F3EE] text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmandoEliminarId(
                            confirmandoEliminar ? null : fam.id
                          )
                        }
                        title="Eliminar grupo familiar"
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F3EE] text-[#B91C1C] transition hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExpandir(fam.id)}
                        aria-label={
                          expandida
                            ? "Contraer integrantes"
                            : "Desplegar integrantes"
                        }
                        title={expandida ? "Contraer" : "Desplegar"}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E6E3DC] bg-white text-[#57534E] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
                      >
                        {expandida ? (
                          <ChevronUp className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Fila 2: metadatos e integrantes siempre en 1 línea uniforme */}
                  <button
                    type="button"
                    onClick={() => toggleExpandir(fam.id)}
                    aria-expanded={expandida}
                    className="flex min-w-0 w-full items-center gap-2 text-left"
                  >
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                      <Users className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {fam.integrantes.length}{" "}
                        {fam.integrantes.length === 1
                          ? "integrante"
                          : "integrantes"}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      {hayBusqueda && integrantesCoincidentes.length > 0 ? (
                        <>
                          · Coincide:{" "}
                          {integrantesCoincidentes.map((m, idx) => (
                            <span key={m.personaId}>
                              {idx > 0 ? ", " : ""}
                              <HighlightedText
                                text={m.nombreCompleto}
                                query={consultaActiva}
                              />
                            </span>
                          ))}
                        </>
                      ) : fam.integrantes.length > 0 ? (
                        `· ${fam.integrantes
                          .map((i) => i.nombreCompleto.split(" ")[0])
                          .join(" · ")}`
                      ) : (
                        "· Sin integrantes cargados"
                      )}
                    </span>
                  </button>
                </div>

                {confirmandoEliminar ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F3C6C6] bg-[#FDECEC]/80 px-3 py-2.5 text-xs dark:border-[#5C2B2B] dark:bg-[#3A1E1E]/70">
                    <span className="font-medium text-[#991B1B] dark:text-[#FCA5A5]">
                      ¿Eliminar este grupo familiar? Las personas no se borran,
                      solo se desvinculan.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmandoEliminarId(null)}
                        className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#1C1B18] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={eliminandoId === fam.id}
                        onClick={() => void manejarEliminarFamilia(fam)}
                        className="rounded-lg bg-[#B91C1C] px-2.5 py-1 font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
                      >
                        {eliminandoId === fam.id
                          ? "Eliminando..."
                          : "Sí, eliminar"}
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Detalle desplegable de integrantes */}
                {expandida ? (
                  <div className="mt-3 border-t border-[#EFECE6] pt-2.5 dark:border-[#2B2E2C]">
                    {fam.notas ? (
                      <p className="mb-2 rounded-lg bg-[#F7F5F0] px-3 py-1.5 text-xs text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                        <HighlightedText
                          text={fam.notas}
                          query={consultaActiva}
                        />
                      </p>
                    ) : null}
                    {fam.integrantes.length === 0 ? (
                      <p className="rounded-xl bg-[#F7F5F0] px-3.5 py-3 text-sm text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                        Este grupo no tiene integrantes todavía. Tocá{" "}
                        <strong>Sumar</strong> para vincular personas.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                        {fam.integrantes.map((i) => {
                          const rowKey = `${fam.id}:${i.personaId}`;
                          const coincideIntegrante =
                            hayBusqueda &&
                            (coincideTextoNormalizado(
                              i.nombreCompleto,
                              consultaActiva
                            ) ||
                              (qDigitos.length >= 2 &&
                                i.telefono
                                  .replace(/\D/g, "")
                                  .includes(qDigitos)));

                          return (
                            <li
                              key={i.personaId}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-2.5 transition ${
                                coincideIntegrante
                                  ? "bg-[#FEF9E7] dark:bg-amber-950/25"
                                  : ""
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Link
                                    href={`/personas/${i.personaId}`}
                                    className="inline-flex items-center gap-1 text-sm font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                                  >
                                    <span>
                                      <HighlightedText
                                        text={i.nombreCompleto}
                                        query={consultaActiva}
                                      />
                                    </span>
                                    <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
                                  </Link>
                                  <EstadoBadge estado={i.estado} />
                                </div>
                                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                                  <span>
                                    {i.edad !== null
                                      ? `${i.edad} años`
                                      : "Edad s/d"}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Phone className="h-3 w-3" />
                                    {i.telefono ? (
                                      <HighlightedText
                                        text={i.telefono}
                                        query={consultaActiva}
                                      />
                                    ) : (
                                      "Sin teléfono"
                                    )}
                                  </span>
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <select
                                  aria-label={`Rol familiar de ${i.nombreCompleto}`}
                                  disabled={cambiandoRolKey === rowKey}
                                  value={i.rolFamiliar}
                                  onChange={(e) =>
                                    void manejarCambiarRol(
                                      fam.id,
                                      i.personaId,
                                      e.target.value as RolFamiliarDto
                                    )
                                  }
                                  className="h-8 rounded-lg border border-[#E6E3DC] bg-[#F5F3EE] px-2 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                                >
                                  {ROLES_FAMILIARES.map((r) => (
                                    <option key={r} value={r}>
                                      {ETIQUETA_ROL_FAMILIAR[r]}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  disabled={quitandoKey === rowKey}
                                  onClick={() =>
                                    void manejarQuitarIntegrante(
                                      fam.id,
                                      i.personaId,
                                      i.nombreCompleto
                                    )
                                  }
                                  title="Desvincular de esta familia"
                                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F5F3EE] px-2 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                                >
                                  <UserMinus
                                    className="h-3.5 w-3.5"
                                    aria-hidden="true"
                                  />
                                  <span className="hidden sm:inline">
                                    {quitandoKey === rowKey ? "..." : "Quitar"}
                                  </span>
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })}
          </section>

          <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <PaginationBar
              totalItems={familiasFiltradas.length}
              page={page}
              pageSize={pageSize}
              pageSizeOptions={[10, 20, 40, 80]}
              itemLabel="familias"
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </div>
        </div>
      )}

      {/* Modal Renombrar / Editar Familia */}
      <BottomSheet
        open={Boolean(familiaEditando)}
        title="Editar grupo familiar"
        subtitle="Cambiá el nombre para diferenciar apellidos repetidos o sumá una nota de referencia."
        closeOnBackdropClick={false}
        onClose={() => setFamiliaEditando(null)}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          {errorEdit ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorEdit}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="modal-edit-fam-nombre"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre de la familia *
            </label>
            <input
              id="modal-edit-fam-nombre"
              type="text"
              required
              minLength={2}
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              placeholder="Ingresá el apellido o nombre del grupo familiar"
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="modal-edit-fam-notas"
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota / referencia (opcional)
            </label>
            <input
              id="modal-edit-fam-notas"
              type="text"
              value={editNotas}
              onChange={(e) => setEditNotas(e.target.value)}
              placeholder="Referencia breve opcional (barrio, aclaración, etc.)"
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFamiliaEditando(null)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar cambios"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Modal Crear Familia o Sumar Múltiples Integrantes */}
      <BottomSheet
        open={Boolean(modalMiembrosModo)}
        title={
          modalMiembrosModo?.tipo === "CREAR"
            ? "Nueva Familia"
            : modalMiembrosModo?.tipo === "SUMAR"
              ? `Sumar integrantes · ${formatearNombreFamilia(modalMiembrosModo.familia.apellidoFamilia)}`
              : ""
        }
        subtitle="Buscá por apellido o nombre, tildá a todas las personas que correspondan y asignales su rol en un solo paso."
        closeOnBackdropClick={false}
        onClose={() => setModalMiembrosModo(null)}
      >
        <form
          onSubmit={(e) => void manejarGuardarModalMiembros(e)}
          className="space-y-4"
        >
          {errorModal ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorModal}
            </div>
          ) : null}

          {modalMiembrosModo?.tipo === "CREAR" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="nueva-fam-nombre"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Nombre de la familia *
                </label>
                <input
                  id="nueva-fam-nombre"
                  type="text"
                  required
                  minLength={2}
                  value={nuevoNombreFamilia}
                  onChange={(e) => setNuevoNombreFamilia(e.target.value)}
                  placeholder="Ingresá el apellido o nombre del grupo"
                  className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              <div>
                <label
                  htmlFor="nueva-fam-notas"
                  className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Referencia (opcional)
                </label>
                <input
                  id="nueva-fam-notas"
                  type="text"
                  value={nuevasNotasFamilia}
                  onChange={(e) => setNuevasNotasFamilia(e.target.value)}
                  placeholder="Referencia breve opcional"
                  className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          ) : null}

          {/* Buscador instantáneo de personas */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  type="text"
                  value={busquedaModal}
                  onChange={(e) => setBusquedaModal(e.target.value)}
                  placeholder="Buscar por apellido, nombre o teléfono..."
                  aria-label="Buscar personas para la familia"
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
              {busquedaModal ? (
                <button
                  type="button"
                  onClick={() => setBusquedaModal("")}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Limpiar</span>
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={soloSinFamilia}
                  onChange={(e) => setSoloSinFamilia(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#005A70]"
                />
                <span>Solo personas sin familia asignada</span>
              </label>

              <div className="flex items-center gap-2.5">
                <span className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  {personasDisponiblesModal.length} disp. ·{" "}
                  {idsSeleccionados.length} selec.
                </span>
                {personasDisponiblesModal.length > 0 ? (
                  <button
                    type="button"
                    onClick={seleccionarVisiblesModal}
                    className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                  >
                    Tildar visibles
                  </button>
                ) : null}
                {idsSeleccionados.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSeleccionados({})}
                    className="font-semibold text-[#6E6B63] hover:underline"
                  >
                    Destildar
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Lista multi-select completa */}
          <div className="max-h-72 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            {personasDisponiblesModal.length === 0 ? (
              <p className="p-5 text-center text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                No hay personas disponibles con ese filtro.
              </p>
            ) : (
              personasDisponiblesModal.map((p) => {
                const marcado = p.id in seleccionados;
                const famActual = familiaPorPersonaId.get(p.id);
                return (
                  <div
                    key={p.id}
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
                        onChange={() => toggleSeleccionado(p.id)}
                        className="h-4 w-4 shrink-0 rounded accent-[#005A70]"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            <HighlightedText
                              text={p.nombreCompleto}
                              query={busquedaModal}
                            />
                          </span>
                          {famActual ? (
                            <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-950/60 dark:text-amber-300">
                              En {formatearNombreFamilia(famActual.nombre)}
                            </span>
                          ) : null}
                        </div>
                        <p className="truncate text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {p.telefono ? (
                            <HighlightedText
                              text={p.telefono}
                              query={busquedaModal}
                            />
                          ) : (
                            "Sin teléfono"
                          )}
                          {p.edad !== null ? ` · ${p.edad} años` : ""}
                        </p>
                      </div>
                    </label>

                    {marcado ? (
                      <select
                        aria-label={`Rol familiar para ${p.nombreCompleto}`}
                        value={seleccionados[p.id] ?? "INTEGRANTE"}
                        onChange={(e) =>
                          setSeleccionados((prev) => ({
                            ...prev,
                            [p.id]: e.target.value as RolFamiliarDto
                          }))
                        }
                        className="h-9 rounded-lg border border-[#005A70]/40 bg-white px-2.5 text-xs font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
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

          {haySeleccionadosEnOtraFamilia ? (
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#F5D6B0] bg-[#FEF3E6]/70 px-3 py-2.5 text-xs font-medium text-[#92400E] dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              <input
                type="checkbox"
                checked={moverDesdeOtraFamilia}
                onChange={(e) => setMoverDesdeOtraFamilia(e.target.checked)}
                className="h-4 w-4 shrink-0 rounded accent-[#005A70]"
              />
              <span>
                Alguna persona seleccionada ya figura en otra familia. Tildá
                esta opción para <strong>moverla a este grupo</strong> (por ej.
                cuando un hijo forma una nueva familia).
              </span>
            </label>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalMiembrosModo(null)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                guardandoModal ||
                (modalMiembrosModo?.tipo === "SUMAR" &&
                  idsSeleccionados.length === 0)
              }
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>
                {guardandoModal
                  ? "Guardando..."
                  : modalMiembrosModo?.tipo === "CREAR"
                    ? idsSeleccionados.length > 0
                      ? `Crear familia con ${idsSeleccionados.length} integrante${idsSeleccionados.length === 1 ? "" : "s"}`
                      : "Crear familia"
                    : `Sumar ${idsSeleccionados.length} integrante${idsSeleccionados.length === 1 ? "" : "s"}`}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
