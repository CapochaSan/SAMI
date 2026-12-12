"use client";

import {
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Check,
  MapPin,
  Plus,
  Search,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  FrecuenciaCelulaDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  coincideTextoNormalizado,
  HighlightedText
} from "../../shared/ui/HighlightedText";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { useAuth } from "../auth/AuthContext";

const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado"
];

const ETIQUETA_FRECUENCIA: Record<FrecuenciaCelulaDto, string> = {
  SEMANAL: "Semanal",
  QUINCENAL: "Quincenal",
  MENSUAL: "Mensual"
};

const COLORES_CELULA = [
  "#005A70",
  "#147A7D",
  "#2F6F4E",
  "#B45309",
  "#7C3AED",
  "#BE185D",
  "#334155"
];

export function formatearHorarioCelula(c: {
  diaSemana: number | null;
  horario: string | null;
  frecuencia: FrecuenciaCelulaDto;
}): string {
  const partes: string[] = [];
  if (c.diaSemana !== null && c.diaSemana >= 0 && c.diaSemana <= 6) {
    partes.push(DIAS_SEMANA[c.diaSemana]!);
  }
  if (c.horario) {
    partes.push(`${c.horario} hs`);
  }
  partes.push(ETIQUETA_FRECUENCIA[c.frecuencia] ?? "Semanal");
  return partes.join(" · ");
}

export function CelulasView() {
  const { usuario } = useAuth();
  const puedeGestionar =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [celulas, setCelulas] = useState<CelulaResumenDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState("");
  const [filtroMinisterio, setFiltroMinisterio] = useState<string>("TODOS");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  // Modal Crear Célula
  const [modalCrear, setModalCrear] = useState(false);
  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [ministerioId, setMinisterioId] = useState("");
  const [diaSemana, setDiaSemana] = useState<string>("4"); // Jueves
  const [horario, setHorario] = useState("20:00");
  const [frecuencia, setFrecuencia] = useState<FrecuenciaCelulaDto>("SEMANAL");
  const [lugar, setLugar] = useState("");
  const [colorAcento, setColorAcento] = useState("#005A70");
  const [busquedaEncargado, setBusquedaEncargado] = useState("");
  const [encargadosIds, setEncargadosIds] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    setError(null);
    try {
      const [resCel, resMin, resPer] = await Promise.all([
        samiWebApi.listarCelulas(),
        samiWebApi.listarMinisterios(),
        samiWebApi.listarPersonas()
      ]);
      setCelulas(resCel.items);
      setMinisterios(resMin.items);
      setPersonas(
        [...resPer.items].sort((a, b) =>
          a.nombreCompleto.localeCompare(b.nombreCompleto, "es")
        )
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar las células en este momento."
      );
    } finally {
      if (!silencioso) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar(false);
  }, [cargar]);

  useEffect(() => {
    setPage(1);
  }, [busqueda, filtroMinisterio]);

  const celulasFiltradas = useMemo(() => {
    const q = busqueda.trim();
    return celulas.filter((c) => {
      if (filtroMinisterio === "SIN_MINISTERIO" && c.ministerioId !== null) {
        return false;
      }
      if (
        filtroMinisterio !== "TODOS" &&
        filtroMinisterio !== "SIN_MINISTERIO" &&
        c.ministerioId !== filtroMinisterio
      ) {
        return false;
      }
      if (!q) return true;
      return (
        coincideTextoNormalizado(c.nombre, q) ||
        coincideTextoNormalizado(c.lugar, q) ||
        (c.ministerioNombre &&
          coincideTextoNormalizado(c.ministerioNombre, q)) ||
        c.encargados.some((e) => coincideTextoNormalizado(e.nombreCompleto, q))
      );
    });
  }, [celulas, busqueda, filtroMinisterio]);

  const celulasPaginadas = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return celulasFiltradas.slice(inicio, inicio + pageSize);
  }, [celulasFiltradas, page, pageSize]);

  const candidatosEncargado = useMemo(() => {
    const q = busquedaEncargado.trim();
    if (!q) return personas.slice(0, 40);
    return personas.filter((p) =>
      coincideTextoNormalizado(p.nombreCompleto, q)
    );
  }, [personas, busquedaEncargado]);

  function toggleEncargado(id: string) {
    setEncargadosIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function manejarCrear(e: FormEvent) {
    e.preventDefault();
    setErrorModal(null);
    if (nombre.trim().length < 2) {
      setErrorModal("Ingresá un nombre para la célula (al menos 2 caracteres).");
      return;
    }

    setGuardando(true);
    try {
      const res = await samiWebApi.crearCelula({
        nombre: nombre.trim(),
        descripcion: descripcion.trim(),
        ministerioId: ministerioId || null,
        diaSemana: diaSemana === "" ? null : Number(diaSemana),
        horario: horario.trim() || null,
        frecuencia,
        lugar: lugar.trim(),
        colorAcento,
        encargadosIds
      });
      setModalCrear(false);
      setNombre("");
      setDescripcion("");
      setMinisterioId("");
      setLugar("");
      setEncargadosIds([]);
      setBusquedaEncargado("");
      setConfirmacion(res.mensaje);
      void cargar(true);
    } catch (err) {
      setErrorModal(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos crear la célula."
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="hidden items-center gap-2 text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE] lg:flex">
          <BookOpen className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]" />
          <span>Células y Grupos Pequeños</span>
        </h1>

        {puedeGestionar ? (
          <button
            type="button"
            onClick={() => {
              setErrorModal(null);
              setModalCrear(true);
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nueva Célula</span>
          </button>
        ) : null}
      </header>

      {/* Buscador + filtro por ministerio */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-3.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por nombre, encargado o lugar..."
              aria-label="Buscar células"
              className="min-h-[42px] w-full rounded-xl bg-[#F2EFE9] pl-9 pr-3 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005A70]/30 dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <select
            aria-label="Filtrar células por ministerio"
            value={filtroMinisterio}
            onChange={(e) => setFiltroMinisterio(e.target.value)}
            className="min-h-[42px] rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-3 text-sm font-medium text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            <option value="TODOS">Todos los ministerios</option>
            <option value="SIN_MINISTERIO">Independientes (sin ministerio)</option>
            {ministerios.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>

          {busqueda ? (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              className="inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpiar</span>
            </button>
          ) : null}
        </div>
      </section>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-xl border border-[#BFE0E5] bg-[#E6F2F4] px-3.5 py-2.5 text-sm font-semibold text-[#005A70] dark:border-[#1E4B56] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
        >
          <span>{confirmacion}</span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 text-sm text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          Cargando células...
        </div>
      ) : celulasFiltradas.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            {celulas.length === 0
              ? "Todavía no hay células creadas"
              : "No encontramos células con ese filtro"}
          </p>
          {puedeGestionar && celulas.length === 0 ? (
            <button
              type="button"
              onClick={() => setModalCrear(true)}
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
            >
              <Plus className="h-4 w-4" />
              <span>Crear primera célula</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-2 sm:p-4 lg:grid-cols-3">
            {celulasPaginadas.map((c) => (
              <Link
                key={c.id}
                href={`/celulas/${c.id}`}
                className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[#E6E3DC] bg-[#F7F5F0]/55 p-4 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/60 dark:hover:border-[#33A1A6] dark:hover:bg-[#1C1E1D]"
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: c.colorAcento || "#005A70" }}
                  className="absolute left-0 right-0 top-0 h-1"
                />

                <div>
                  <div className="flex items-start justify-between gap-2 pt-0.5">
                    <h2 className="text-[15.5px] font-semibold leading-snug text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                      <HighlightedText text={c.nombre} query={busqueda} />
                    </h2>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#78746C] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-[11.5px] font-semibold text-[#57534E] ring-1 ring-[#E6E3DC] dark:bg-[#1C1E1D] dark:text-[#C8C4BC] dark:ring-[#2B2E2C]">
                      <CalendarClock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatearHorarioCelula(c)}</span>
                    </span>

                    {c.ministerioNombre ? (
                      <span
                        style={{
                          backgroundColor: `${c.ministerioColor || "#005A70"}1A`,
                          color: c.ministerioColor || "#005A70"
                        }}
                        className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                      >
                        {c.ministerioNombre}
                      </span>
                    ) : null}
                  </div>

                  {c.lugar ? (
                    <p className="mt-2 flex items-center gap-1 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        <HighlightedText text={c.lugar} query={busqueda} />
                      </span>
                    </p>
                  ) : null}
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EFECE6] pt-2.5 text-xs dark:border-[#2B2E2C]">
                  <span className="truncate text-[#6E6B63] dark:text-[#9E9B93]">
                    {c.encargados.length > 0
                      ? c.encargados
                          .map((e) => e.nombreCompleto.split(" ")[0])
                          .join(", ")
                      : "Sin encargado"}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E6F2F4] px-2 py-0.5 font-semibold tabular-nums text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                    <Users className="h-3 w-3" aria-hidden="true" />
                    <span>{c.totalEncargados + c.totalAsistentes}</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>

          <PaginationBar
            totalItems={celulasFiltradas.length}
            page={page}
            pageSize={pageSize}
            pageSizeOptions={[12, 24, 48]}
            itemLabel="células"
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      {/* Modal Nueva Célula */}
      <BottomSheet
        open={modalCrear}
        title="Nueva Célula"
        closeOnBackdropClick={false}
        onClose={() => setModalCrear(false)}
      >
        <form onSubmit={(e) => void manejarCrear(e)} className="space-y-4">
          {errorModal ? (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] p-3 text-sm font-medium text-[#B91C1C]"
            >
              {errorModal}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cel-nombre"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Nombre de la célula *
              </label>
              <input
                id="cel-nombre"
                type="text"
                required
                minLength={2}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ingresá un nombre"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="cel-ministerio"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Ministerio asociado (opcional)
              </label>
              <select
                id="cel-ministerio"
                value={ministerioId}
                onChange={(e) => setMinisterioId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Ninguno (independiente)</option>
                {ministerios.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label
                htmlFor="cel-dia"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Día
              </label>
              <select
                id="cel-dia"
                value={diaSemana}
                onChange={(e) => setDiaSemana(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">A definir</option>
                {DIAS_SEMANA.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cel-hora"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Horario
              </label>
              <input
                id="cel-hora"
                type="time"
                value={horario}
                onChange={(e) => setHorario(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2 text-sm tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <label
                htmlFor="cel-frecuencia"
                className="mb-1 block text-xs font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Período
              </label>
              <select
                id="cel-frecuencia"
                value={frecuencia}
                onChange={(e) =>
                  setFrecuencia(e.target.value as FrecuenciaCelulaDto)
                }
                className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-2 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="SEMANAL">Semanal</option>
                <option value="QUINCENAL">Quincenal</option>
                <option value="MENSUAL">Mensual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cel-lugar"
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Lugar / dirección (opcional)
              </label>
              <input
                id="cel-lugar"
                type="text"
                value={lugar}
                onChange={(e) => setLugar(e.target.value)}
                placeholder="Casa anfitriona, salón, etc."
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <div>
              <span className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Color identificador
              </span>
              <div className="flex items-center gap-2 pt-1.5">
                {COLORES_CELULA.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColorAcento(col)}
                    aria-label={`Color ${col}`}
                    style={{ backgroundColor: col }}
                    className={`h-7 w-7 rounded-full transition ${
                      colorAcento === col
                        ? "ring-2 ring-[#1C1B18] ring-offset-2 dark:ring-white"
                        : "opacity-75 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Selección de uno o más encargados */}
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Encargados de célula ({encargadosIds.length} seleccionados)
            </label>
            <input
              type="text"
              value={busquedaEncargado}
              onChange={(e) => setBusquedaEncargado(e.target.value)}
              placeholder="Buscar encargado por nombre o apellido..."
              className="mb-2 min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
            <div className="max-h-36 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              {candidatosEncargado.map((p) => {
                const checked = encargadosIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm ${
                      checked ? "bg-[#E6F2F4]/60 dark:bg-[#005A70]/20" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleEncargado(p.id)}
                      className="h-4 w-4 rounded accent-[#005A70]"
                    />
                    <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {p.nombreCompleto}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalCrear(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>{guardando ? "Creando..." : "Crear Célula"}</span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
