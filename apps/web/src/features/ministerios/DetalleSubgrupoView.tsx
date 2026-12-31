"use client";

import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { descargarBlobArchivo } from "../../shared/api/download-helper";
import { AlertasAusenciasBanner } from "../acompanamiento/AlertasAusenciasBanner";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarSubgrupoSchema,
  CrearEncuentroSubgrupoSchema,
  EncuentroSubgrupoDto,
  EspacioComunDto,
  IntegranteSubgrupoDto,
  PersonaListaItemDto,
  RolEnSubgrupoDto,
  SubgrupoDetalleDto
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { SkeletonCard, SkeletonTable } from "../../shared/ui/Skeleton";
import { SubSectionTabs } from "../../shared/ui/SubSectionTabs";
import { useAuth } from "../auth/AuthContext";
import { BibliotecaMaterialesTab } from "../celulas/BibliotecaMaterialesTab";
import { NuevaNotaConfidencialModal } from "../consejeria/NuevaNotaConfidencialModal";

type TabSubgrupo = "integrantes" | "clases" | "material" | "resumen";

const ETIQUETA_ROL_SUBGRUPO: Record<RolEnSubgrupoDto, string> = {
  ENCARGADO_CLASE: "Encargado de clase",
  MAESTRO: "Maestro",
  ALUMNO: "Alumno"
};

function hoyCordobaIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Cordoba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());
}

function calcularEdadCordoba(fechaNacimientoIso: string | null): number | null {
  if (!fechaNacimientoIso) return null;
  const hoy = hoyCordobaIso();
  const [hy, hm, hd] = hoy.split("-").map(Number);
  const soloFecha = fechaNacimientoIso.slice(0, 10);
  const [ny, nm, nd] = soloFecha.split("-").map(Number);
  if (!hy || !hm || !hd || !ny || !nm || !nd) return null;
  let edad = hy - ny;
  if (hm < nm || (hm === nm && hd < nd)) {
    edad -= 1;
  }
  return edad >= 0 ? edad : null;
}

function normalizarTexto(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function DetalleSubgrupoView({
  ministerioId,
  subgrupoId
}: {
  ministerioId: string;
  subgrupoId: string;
}) {
  const router = useRouter();
  const { usuario } = useAuth();

  const [subgrupo, setSubgrupo] = useState<SubgrupoDetalleDto | null>(null);
  const [encuentros, setEncuentros] = useState<EncuentroSubgrupoDto[]>([]);
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [espaciosComunes, setEspaciosComunes] = useState<EspacioComunDto[]>([]);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [tab, setTab] = useState<TabSubgrupo>("integrantes");
  const [paginaEncuentros, setPaginaEncuentros] = useState(1);
  const [pageSizeEncuentros, setPageSizeEncuentros] = useState(10);

  // Modal Editar Subgrupo
  const [modalEditar, setModalEditar] = useState(false);
  const [editNombre, setEditNombre] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editEdadMin, setEditEdadMin] = useState("");
  const [editEdadMax, setEditEdadMax] = useState("");
  const [editEspacioId, setEditEspacioId] = useState("");
  const [editLugarLibre, setEditLugarLibre] = useState("");
  const [editUmbralAusencias, setEditUmbralAusencias] = useState("");
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  // Modal Sumar Integrantes
  const [modalSumar, setModalSumar] = useState(false);
  const [sumarRol, setSumarRol] = useState<RolEnSubgrupoDto>("ALUMNO");
  const [busquedaPersona, setBusquedaPersona] = useState("");
  const [soloDelMinisterio, setSoloDelMinisterio] = useState(true);
  const [agregarAlMinisterioPadre, setAgregarAlMinisterioPadre] =
    useState(true);
  const [integrantesMinisterioIds, setIntegrantesMinisterioIds] = useState<
    Set<string>
  >(new Set());
  const [nombreMinisterioPadre, setNombreMinisterioPadre] = useState("");
  const [filtrarPorEdad, setFiltrarPorEdad] = useState(true);
  const [seleccionadosIds, setSeleccionadosIds] = useState<string[]>([]);
  const [guardandoSumar, setGuardandoSumar] = useState(false);
  const [errorSumar, setErrorSumar] = useState<string | null>(null);

  // Modal Registrar Clase / Asistencia
  const [modalEncuentro, setModalEncuentro] = useState(false);
  const [encFecha, setEncFecha] = useState(hoyCordobaIso);
  const [encTema, setEncTema] = useState("");
  const [encNota, setEncNota] = useState("");
  const [asistenciaMap, setAsistenciaMap] = useState<Record<string, boolean>>({});
  const [guardandoEnc, setGuardandoEnc] = useState(false);
  const [errorEnc, setErrorEnc] = useState<string | null>(null);

  // Modal Detalle de Encuentro
  const [encuentroDetalle, setEncuentroDetalle] =
    useState<EncuentroSubgrupoDto | null>(null);

  // Modal Nota Confidencial (RN-06)
  const [modalNotaConfidencial, setModalNotaConfidencial] = useState(false);
  const [notaPersona, setNotaPersona] = useState<{
    id: string;
    nombre: string;
  } | null>(null);

  const [exportando, setExportando] = useState<"PDF" | "CSV" | null>(null);

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCargando(true);
      setError(null);
      try {
        const [det, encs, pers, esps, detMin] = await Promise.all([
          samiWebApi.obtenerSubgrupoMinisterio(ministerioId, subgrupoId),
          samiWebApi.listarEncuentrosSubgrupo(ministerioId, subgrupoId),
          samiWebApi.listarPersonas().catch(() => ({ total: 0, items: [] })),
          samiWebApi.listarEspaciosComunes().catch(() => []),
          samiWebApi.obtenerDetalleMinisterio(ministerioId).catch(() => null)
        ]);
        setSubgrupo(det);
        setEncuentros(Array.isArray(encs) ? encs : []);
        setTodasPersonas(Array.isArray(pers?.items) ? pers.items : []);
        setEspaciosComunes(
          Array.isArray(esps) ? esps.filter((e) => e.activo) : []
        );
        if (detMin) {
          setNombreMinisterioPadre(detMin.nombre);
          setIntegrantesMinisterioIds(
            new Set([
              ...detMin.titulares.map((i) => i.personaId),
              ...detMin.servidores.map((i) => i.personaId),
              ...detMin.asistentes.map((i) => i.personaId)
            ])
          );
        }
        setEditNombre(det.nombre);
        setEditDescripcion(det.descripcion);
        setEditEdadMin(det.edadMinima !== null ? String(det.edadMinima) : "");
        setEditEdadMax(det.edadMaxima !== null ? String(det.edadMaxima) : "");
        setEditEspacioId(
          det.espacioComunId
            ? det.espacioComunId
            : det.lugarLibre
              ? "OTRO"
              : ""
        );
        setEditLugarLibre(det.lugarLibre ?? "");
        setEditUmbralAusencias(
          det.umbralAusenciasConsecutivas != null
            ? String(det.umbralAusenciasConsecutivas)
            : ""
        );
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar los datos de esta clase."
        );
      } finally {
        if (!silencioso) setCargando(false);
      }
    },
    [ministerioId, subgrupoId]
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const tieneRangoEdad =
    subgrupo !== null &&
    (subgrupo.edadMinima !== null || subgrupo.edadMaxima !== null);

  const idsYaEnRol = useMemo(() => {
    if (!subgrupo) return new Set<string>();
    if (sumarRol === "ENCARGADO_CLASE") {
      return new Set(subgrupo.encargados.map((i) => i.personaId));
    }
    if (sumarRol === "MAESTRO") {
      return new Set(subgrupo.maestros.map((i) => i.personaId));
    }
    return new Set(subgrupo.alumnos.map((i) => i.personaId));
  }, [subgrupo, sumarRol]);

  const candidatosFiltrados = useMemo(() => {
    const q = normalizarTexto(busquedaPersona.trim());
    return todasPersonas
      .filter((p) => !idsYaEnRol.has(p.id))
      .filter((p) => {
        if (soloDelMinisterio && !integrantesMinisterioIds.has(p.id)) {
          return false;
        }
        if (q && !normalizarTexto(p.nombreCompleto).includes(q)) return false;
        if (filtrarPorEdad && sumarRol === "ALUMNO" && tieneRangoEdad && subgrupo) {
          const edad = calcularEdadCordoba(p.fechaNacimiento);
          if (edad === null) return false;
          if (subgrupo.edadMinima !== null && edad < subgrupo.edadMinima)
            return false;
          if (subgrupo.edadMaxima !== null && edad > subgrupo.edadMaxima)
            return false;
        }
        return true;
      })
      .slice(0, 60);
  }, [
    todasPersonas,
    idsYaEnRol,
    soloDelMinisterio,
    integrantesMinisterioIds,
    busquedaPersona,
    filtrarPorEdad,
    sumarRol,
    tieneRangoEdad,
    subgrupo
  ]);

  const externosSeleccionadosIds = useMemo(
    () =>
      seleccionadosIds.filter((id) => !integrantesMinisterioIds.has(id)),
    [seleccionadosIds, integrantesMinisterioIds]
  );

  const totalPaginas = Math.max(
    1,
    Math.ceil(encuentros.length / pageSizeEncuentros)
  );
  const encuentrosPaginados = useMemo(() => {
    const start = (paginaEncuentros - 1) * pageSizeEncuentros;
    return encuentros.slice(start, start + pageSizeEncuentros);
  }, [encuentros, paginaEncuentros, pageSizeEncuentros]);

  const promedioAsistencia = useMemo(() => {
    if (encuentros.length === 0) return 0;
    const suma = encuentros.reduce((acc, e) => acc + e.porcentajeAsistencia, 0);
    return Math.round(suma / encuentros.length);
  }, [encuentros]);

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    setErrorEdit(null);
    const min = editEdadMin.trim() ? Number(editEdadMin.trim()) : null;
    const max = editEdadMax.trim() ? Number(editEdadMax.trim()) : null;
    const validacion = ActualizarSubgrupoSchema.safeParse({
      nombre: editNombre,
      descripcion: editDescripcion,
      edadMinima: Number.isNaN(min) ? null : min,
      edadMaxima: Number.isNaN(max) ? null : max,
      espacioComunId:
        editEspacioId && editEspacioId !== "OTRO" ? editEspacioId : null,
      lugarLibre: editEspacioId === "OTRO" ? editLugarLibre : "",
      umbralAusenciasConsecutivas:
        editUmbralAusencias === "" ? null : Number(editUmbralAusencias)
    });
    if (!validacion.success) {
      setErrorEdit(
        validacion.error.issues[0]?.message ?? "Revisá los datos de la clase."
      );
      return;
    }

    setGuardandoEdit(true);
    try {
      await samiWebApi.actualizarSubgrupoMinisterio(
        ministerioId,
        subgrupoId,
        validacion.data
      );
      setModalEditar(false);
      setConfirmacion("Configuración de la clase actualizada.");
      await cargar(true);
    } catch (err) {
      setErrorEdit(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la clase."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function manejarEliminarClase() {
    if (!subgrupo) return;
    if (
      !window.confirm(
        `¿Dar de baja la clase "${subgrupo.nombre}"? Se conservará su historial.`
      )
    ) {
      return;
    }
    try {
      await samiWebApi.eliminarSubgrupoMinisterio(ministerioId, subgrupoId);
      router.push(`/ministerios/${ministerioId}`);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos dar de baja la clase."
      );
    }
  }

  async function manejarSumarIntegrantes(e: FormEvent) {
    e.preventDefault();
    if (seleccionadosIds.length === 0) return;
    setErrorSumar(null);
    setGuardandoSumar(true);
    try {
      if (agregarAlMinisterioPadre && externosSeleccionadosIds.length > 0) {
        await samiWebApi.asignarMasivoAMinisterio(ministerioId, {
          personaIds: externosSeleccionadosIds,
          rolEnMinisterio:
            sumarRol === "ALUMNO"
              ? "ASISTENTE_MINISTERIO"
              : "SERVIDOR_COLABORADOR"
        });
      }
      await samiWebApi.asignarIntegrantesSubgrupo(ministerioId, subgrupoId, {
        asignaciones: seleccionadosIds.map((id) => ({
          personaId: id,
          rol: sumarRol
        }))
      });
      setModalSumar(false);
      setSeleccionadosIds([]);
      setBusquedaPersona("");
      setConfirmacion("Integrantes asignados correctamente.");
      await cargar(true);
    } catch (err) {
      setErrorSumar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos asignar los integrantes."
      );
    } finally {
      setGuardandoSumar(false);
    }
  }

  async function manejarQuitarIntegrante(personaId: string, nombre: string) {
    if (!window.confirm(`¿Quitar a ${nombre} de esta clase?`)) return;
    try {
      await samiWebApi.quitarIntegranteSubgrupo(
        ministerioId,
        subgrupoId,
        personaId
      );
      setConfirmacion(`${nombre} fue quitado de la clase.`);
      await cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante."
      );
    }
  }

  function abrirModalEncuentro() {
    setErrorEnc(null);
    setEncFecha(hoyCordobaIso());
    setEncTema("");
    setEncNota("");
    const mapaInicial: Record<string, boolean> = {};
    for (const al of subgrupo?.alumnos ?? []) {
      mapaInicial[al.personaId] = false;
    }
    setAsistenciaMap(mapaInicial);
    setModalEncuentro(true);
  }

  async function manejarRegistrarEncuentro(e: FormEvent) {
    e.preventDefault();
    if (!subgrupo) return;
    setErrorEnc(null);
    const asistencias = subgrupo.alumnos.map((al) => ({
      personaId: al.personaId,
      presente: Boolean(asistenciaMap[al.personaId])
    }));
    const validacion = CrearEncuentroSubgrupoSchema.safeParse({
      fecha: encFecha,
      temaBiblico: encTema,
      notaGeneral: encNota,
      asistencias
    });
    if (!validacion.success) {
      setErrorEnc(
        validacion.error.issues[0]?.message ?? "Revisá los datos de la clase."
      );
      return;
    }

    setGuardandoEnc(true);
    try {
      await samiWebApi.crearEncuentroSubgrupo(
        ministerioId,
        subgrupoId,
        validacion.data
      );
      setModalEncuentro(false);
      setConfirmacion("Clase y asistencia registradas correctamente.");
      setPaginaEncuentros(1);
      await cargar(true);
    } catch (err) {
      setErrorEnc(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos registrar la clase."
      );
    } finally {
      setGuardandoEnc(false);
    }
  }

  async function manejarExportar(formato: "PDF" | "CSV") {
    if (!subgrupo) return;
    setExportando(formato);
    try {
      const filas: string[][] = encuentros.map((enc) => [
        enc.fecha.slice(0, 10),
        enc.temaBiblico || "Sin tema registrado",
        `${enc.totalPresentes}/${enc.totalAsistencias}`,
        `${enc.porcentajeAsistencia}%`
      ]);
      const res = await samiWebApi.exportarTablaFiltrada({
        formato: formato === "PDF" ? "pdf" : "csv",
        titulo: `Resumen de Clase: ${subgrupo.nombre}`,
        subtitulo: `Promedio asistencia: ${promedioAsistencia}% · ${subgrupo.totalAlumnos} alumnos`,
        nombreArchivoBase: `SAMI-Clase-${subgrupo.nombre.replace(/\s+/g, "-")}-${hoyCordobaIso()}`,
        kpiCards: [
          {
            etiqueta: "Promedio asistencia",
            valor: `${promedioAsistencia}%`,
            color: "#005A70"
          },
          {
            etiqueta: "Clases registradas",
            valor: String(encuentros.length),
            color: "#0F766E"
          },
          {
            etiqueta: "Alumnos activos",
            valor: String(subgrupo.totalAlumnos),
            color: "#B45309"
          }
        ],
        columnas: ["Fecha", "Tema Bíblico", "Presentes", "% Asistencia"],
        filas,
        graficos: [
          {
            titulo: "Asistencia (%) en las clases recientes",
            maxValor: 100,
            unidad: "%",
            barras: encuentros
              .slice(0, 10)
              .reverse()
              .map((enc) => ({
                etiqueta: enc.fecha.slice(0, 10),
                valor: enc.porcentajeAsistencia,
                etiquetaValor: `${enc.porcentajeAsistencia}% (${enc.totalPresentes}/${enc.totalAsistencias})`,
                color: "#005A70"
              }))
          }
        ]
      });
      descargarBlobArchivo(res.blob, res.filename);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos exportar el resumen de la clase."
      );
    } finally {
      setExportando(null);
    }
  }

  if (cargando) {
    return (
      <div className="space-y-4" aria-label="Cargando detalle de la clase">
        <SkeletonCard lines={2} />
        <SkeletonTable rows={5} columns={4} />
      </div>
    );
  }

  if (!subgrupo) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <p className="text-base font-semibold text-[#B91C1C]">
          {error ?? "No encontramos esta clase."}
        </p>
        <Link
          href={`/ministerios/${ministerioId}`}
          className="mt-4 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver al ministerio</span>
        </Link>
      </div>
    );
  }

  const rangoEdad =
    subgrupo.edadMinima !== null && subgrupo.edadMaxima !== null
      ? `${subgrupo.edadMinima}–${subgrupo.edadMaxima} años`
      : subgrupo.edadMinima !== null
        ? `Desde ${subgrupo.edadMinima} años`
        : subgrupo.edadMaxima !== null
          ? `Hasta ${subgrupo.edadMaxima} años`
          : null;
  const aula = subgrupo.espacioComunNombre || subgrupo.lugarLibre || null;
  const equipo: IntegranteSubgrupoDto[] = [
    ...subgrupo.encargados,
    ...subgrupo.maestros
  ];

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <Link
            href={`/ministerios/${ministerioId}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Volver al ministerio</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
              {subgrupo.nombre}
            </h1>
            {rangoEdad ? (
              <span className="rounded-full bg-[#EAF4F6] px-3 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#173036] dark:text-[#7DD3DF]">
                {rangoEdad}
              </span>
            ) : null}
          </div>
          {subgrupo.descripcion ? (
            <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
              {subgrupo.descripcion}
            </p>
          ) : null}
          {aula ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#6E6B63] dark:text-[#9E9B93]">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{aula}</span>
            </p>
          ) : null}
        </div>

        {subgrupo.puedeGestionar ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorEdit(null);
                setModalEditar(true);
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Editar clase</span>
            </button>
            <button
              type="button"
              onClick={() => void manejarEliminarClase()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#F5D0D0] bg-[#FDECEC] px-3.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FADADA] dark:border-[#5C2626] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dar de baja</span>
            </button>
          </div>
        ) : null}
      </div>

      <AlertasAusenciasBanner ambito="SUBGRUPO" ambitoId={subgrupo.id} />

      {error ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
        >
          {error}
        </div>
      ) : null}

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] px-4 py-3 text-sm font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{confirmacion}</span>
          </span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            className="text-xs underline"
          >
            Ocultar
          </button>
        </div>
      ) : null}

      <SubSectionTabs<TabSubgrupo>
        ariaLabel="Secciones de la clase"
        activeId={tab}
        onChange={setTab}
        items={[
          {
            id: "integrantes",
            label: "Integrantes",
            count: equipo.length + subgrupo.alumnos.length,
            Icon: Users
          },
          {
            id: "clases",
            label: "Clases / Asistencia",
            count: encuentros.length,
            Icon: ClipboardCheck
          },
          {
            id: "material",
            label: "Material",
            Icon: BookOpen
          },
          {
            id: "resumen",
            label: "Resumen",
            Icon: TrendingUp
          }
        ]}
      />

      {/* ================================================================ */}
      {/* TAB 1: INTEGRANTES                                               */}
      {/* ================================================================ */}
      {tab === "integrantes" ? (
        <div className="space-y-5">
          {subgrupo.puedeGestionar ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setErrorSumar(null);
                  setSeleccionadosIds([]);
                  setBusquedaPersona("");
                  setSoloDelMinisterio(true);
                  setAgregarAlMinisterioPadre(true);
                  setFiltrarPorEdad(tieneRangoEdad);
                  setModalSumar(true);
                }}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Sumar integrantes</span>
              </button>
            </div>
          ) : null}

          {/* Bloque 1: Maestros / Encargados */}
          <BentoCard>
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <GraduationCap className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
              <span>Maestros / Encargados ({equipo.length})</span>
            </h2>
            {equipo.length === 0 ? (
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                No hay maestros ni encargados asignados todavía.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {equipo.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div>
                      <Link
                        href={`/personas/${item.personaId}`}
                        className="font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                      >
                        {item.nombreCompleto}
                      </Link>
                      <span className="ml-2 rounded-full bg-[#EAF4F6] px-2.5 py-0.5 text-[11px] font-semibold text-[#005A70] dark:bg-[#173036] dark:text-[#7DD3DF]">
                        {ETIQUETA_ROL_SUBGRUPO[item.rol]}
                      </span>
                    </div>
                    {subgrupo.puedeGestionar ? (
                      <button
                        type="button"
                        onClick={() =>
                          void manejarQuitarIntegrante(
                            item.personaId,
                            item.nombreCompleto
                          )
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC]"
                      >
                        <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Quitar</span>
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>

          {/* Bloque 2: Alumnos */}
          <BentoCard>
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <Users className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
              <span>Alumnos ({subgrupo.alumnos.length})</span>
            </h2>
            {subgrupo.alumnos.length === 0 ? (
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                No hay alumnos inscriptos en esta clase todavía.
              </p>
            ) : (
              <ul className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {subgrupo.alumnos.map((al) => (
                  <li
                    key={al.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/personas/${al.personaId}`}
                        className="font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                      >
                        {al.nombreCompleto}
                      </Link>
                      {al.edad !== null ? (
                        <span className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                          {al.edad} años
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {usuario?.esAncianoOPastor ? (
                        <button
                          type="button"
                          onClick={() => {
                            setNotaPersona({
                              id: al.personaId,
                              nombre: al.nombreCompleto
                            });
                            setModalNotaConfidencial(true);
                          }}
                          title="Crear nota confidencial (Consejería RN-06)"
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#67C6D4]"
                        >
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            Crear nota confidencial (Consejería)
                          </span>
                        </button>
                      ) : (
                        <Link
                          href={`/consejeria?personaId=${al.personaId}&origen=SUBGRUPO`}
                          title="Crear nota confidencial (Consejería RN-06)"
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 text-xs font-medium text-[#005A70] hover:bg-[#E6F2F4] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#67C6D4]"
                        >
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">
                            Crear nota confidencial (Consejería)
                          </span>
                        </Link>
                      )}

                      {subgrupo.puedeGestionar ? (
                        <button
                          type="button"
                          onClick={() =>
                            void manejarQuitarIntegrante(
                              al.personaId,
                              al.nombreCompleto
                            )
                          }
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC]"
                        >
                          <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Quitar</span>
                        </button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>
        </div>
      ) : null}

      {/* ================================================================ */}
      {/* TAB 2: CLASES / ASISTENCIA                                       */}
      {/* ================================================================ */}
      {tab === "clases" ? (
        <div className="space-y-4">
          {subgrupo.puedeRegistrarEncuentro || subgrupo.puedeGestionar ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={abrirModalEncuentro}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white hover:bg-[#004657]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>+ Registrar clase</span>
              </button>
            </div>
          ) : null}

          {encuentros.length === 0 ? (
            <BentoCard className="py-8 text-center">
              <CalendarDays
                className="mx-auto h-8 w-8 text-[#6E6B63] dark:text-[#9E9B93]"
                aria-hidden="true"
              />
              <p className="mt-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Todavía no hay clases registradas
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Registrá el tema bíblico y la asistencia de los alumnos.
              </p>
            </BentoCard>
          ) : (
            <div className="space-y-3">
              {encuentrosPaginados.map((enc) => (
                <div
                  key={enc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E6E3DC] bg-white p-4 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {enc.fecha.slice(0, 10)}
                      </span>
                      <span className="rounded-full bg-[#EAF4F6] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#173036] dark:text-[#7DD3DF]">
                        {enc.porcentajeAsistencia}% asistencia ({enc.totalPresentes}/
                        {enc.totalAsistencias})
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {enc.temaBiblico || "Clase sin tema especificado"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEncuentroDetalle(enc)}
                    className="min-h-[38px] rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    Ver detalle
                  </button>
                </div>
              ))}

              {totalPaginas > 1 ? (
                <PaginationBar
                  page={paginaEncuentros}
                  totalItems={encuentros.length}
                  pageSize={pageSizeEncuentros}
                  onPageChange={setPaginaEncuentros}
                  onPageSizeChange={(nextSize) => {
                    setPageSizeEncuentros(nextSize);
                    setPaginaEncuentros(1);
                  }}
                  itemLabel="clases"
                />
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      {tab === "material" ? (
        <BibliotecaMaterialesTab
          contexto="clase"
          ministerioIdFijo={ministerioId}
          claseIdFija={subgrupoId}
        />
      ) : null}

      {/* ================================================================ */}
      {/* TAB 3: RESUMEN                                                   */}
      {/* ================================================================ */}
      {tab === "resumen" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <BentoCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                % Promedio de asistencia
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#7DD3DF]">
                {promedioAsistencia}%
              </p>
            </BentoCard>
            <BentoCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Clases registradas
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {encuentros.length}
              </p>
            </BentoCard>
            <BentoCard>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                Alumnos activos
              </p>
              <p className="mt-1 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                {subgrupo.totalAlumnos}
              </p>
            </BentoCard>
          </div>

          <BentoCard>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                <BookOpen className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                <span>Últimos temas bíblicos dictados</span>
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={exportando !== null || encuentros.length === 0}
                  onClick={() => void manejarExportar("PDF")}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{exportando === "PDF" ? "Generando..." : "PDF (con gráfico)"}</span>
                </button>
                <button
                  type="button"
                  disabled={exportando !== null || encuentros.length === 0}
                  onClick={() => void manejarExportar("CSV")}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#F7F5F0] disabled:opacity-50 dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{exportando === "CSV" ? "Exportando..." : "Excel (CSV)"}</span>
                </button>
              </div>
            </div>

            {encuentros.length === 0 ? (
              <p className="mt-3 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                No hay temas bíblicos registrados aún.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                {encuentros.slice(0, 6).map((enc) => (
                  <li
                    key={enc.id}
                    className="flex items-center justify-between gap-2 py-2 text-sm"
                  >
                    <span className="font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                      {enc.temaBiblico || "Sin tema especificado"}
                    </span>
                    <span className="text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      {enc.fecha.slice(0, 10)} · {enc.porcentajeAsistencia}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </BentoCard>
        </div>
      ) : null}

      {/* ================================================================ */}
      {/* MODAL: EDITAR CLASE                                              */}
      {/* ================================================================ */}
      <BottomSheet
        open={modalEditar}
        title="Editar configuración de la clase"
        onClose={() => setModalEditar(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          {errorEdit ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorEdit}
            </p>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
              Nombre *
            </label>
            <input
              type="text"
              required
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
              Descripción
            </label>
            <textarea
              rows={2}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Edad mínima
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={editEdadMin}
                onChange={(e) => setEditEdadMin(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Edad máxima
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={editEdadMax}
                onChange={(e) => setEditEdadMax(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
              Aula / Espacio común
            </label>
            <select
              value={editEspacioId}
              onChange={(e) => setEditEspacioId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Sin aula asignada</option>
              {espaciosComunes.map((ec) => (
                <option key={ec.id} value={ec.id}>
                  {ec.nombre}
                </option>
              ))}
              <option value="OTRO">Otro (lugar libre)</option>
            </select>
          </div>
          {editEspacioId === "OTRO" ? (
            <input
              type="text"
              value={editLugarLibre}
              onChange={(e) => setEditLugarLibre(e.target.value)}
              placeholder="Nombre del lugar"
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          ) : null}
          <div>
            <label
              htmlFor="edit-sg-umbral-ausencias"
              className="mb-1 block text-xs font-semibold text-[#6E6B63] dark:text-[#9E9B93]"
            >
              Aviso de acompañamiento por ausencias
            </label>
            <select
              id="edit-sg-umbral-ausencias"
              value={editUmbralAusencias}
              onChange={(e) => setEditUmbralAusencias(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-[16px] text-[#1C1B18] sm:text-sm dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <option value="">Usar valor de la iglesia</option>
              {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <option key={n} value={String(n)}>
                  Avisar a las {n} ausencias consecutivas
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalEditar(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ================================================================ */}
      {/* MODAL: SUMAR INTEGRANTES                                         */}
      {/* ================================================================ */}
      <BottomSheet
        open={modalSumar}
        title="Sumar integrantes a la clase"
        onClose={() => setModalSumar(false)}
      >
        <form
          onSubmit={(e) => void manejarSumarIntegrantes(e)}
          className="space-y-4"
        >
          {errorSumar ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorSumar}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Rol en la clase
              </label>
              <select
                value={sumarRol}
                onChange={(e) => {
                  setSumarRol(e.target.value as RolEnSubgrupoDto);
                  setSeleccionadosIds([]);
                }}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="ALUMNO">Alumno</option>
                <option value="MAESTRO">Maestro</option>
                <option value="ENCARGADO_CLASE">Encargado de clase</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Buscar persona
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6E6B63]" />
                <input
                  type="text"
                  value={busquedaPersona}
                  onChange={(e) => setBusquedaPersona(e.target.value)}
                  placeholder="Nombre o apellido..."
                  className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-9 pr-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
            <input
              type="checkbox"
              checked={soloDelMinisterio}
              onChange={(e) => setSoloDelMinisterio(e.target.checked)}
              className="h-4 w-4 accent-[#005A70]"
            />
            <span>
              Solo integrantes de{" "}
              <strong>{nombreMinisterioPadre || "este ministerio"}</strong>
              {!soloDelMinisterio
                ? " (buscando en toda la congregación)"
                : ""}
            </span>
          </label>

          {tieneRangoEdad && sumarRol === "ALUMNO" ? (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] px-3.5 py-2.5 text-xs font-medium text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]">
              <input
                type="checkbox"
                checked={filtrarPorEdad}
                onChange={(e) => setFiltrarPorEdad(e.target.checked)}
                className="h-4 w-4 accent-[#005A70]"
              />
              <span>
                Filtrar automáticamente por edad ({rangoEdad}). Destildalo para hacer excepciones.
              </span>
            </label>
          ) : null}

          <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-[#E6E3DC] p-2 dark:border-[#2B2E2C]">
            {candidatosFiltrados.length === 0 ? (
              <p className="p-3 text-center text-xs text-[#6E6B63]">
                No hay personas disponibles con ese criterio.
              </p>
            ) : (
              candidatosFiltrados.map((p) => {
                const marcado = seleccionadosIds.includes(p.id);
                const edad = calcularEdadCordoba(p.fechaNacimiento);
                const esExterno = !integrantesMinisterioIds.has(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-[#F7F5F0] dark:hover:bg-[#242725]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSeleccionadosIds((prev) => [...prev, p.id]);
                          } else {
                            setSeleccionadosIds((prev) =>
                              prev.filter((id) => id !== p.id)
                            );
                          }
                        }}
                        className="h-4 w-4 shrink-0 accent-[#005A70]"
                      />
                      <span className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                        {p.nombreCompleto}
                      </span>
                      {esExterno ? (
                        <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-[#3B2A10] dark:text-[#FCD34D]">
                          Fuera del ministerio
                        </span>
                      ) : null}
                    </span>
                    {edad !== null ? (
                      <span className="shrink-0 text-xs text-[#6E6B63]">
                        {edad} años
                      </span>
                    ) : null}
                  </label>
                );
              })
            )}
          </div>

          {externosSeleccionadosIds.length > 0 ? (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#F3D8A3] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-medium text-[#92400E] dark:border-[#5C4114] dark:bg-[#2B200B] dark:text-[#FCD34D]">
              <input
                type="checkbox"
                checked={agregarAlMinisterioPadre}
                onChange={(e) => setAgregarAlMinisterioPadre(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#005A70]"
              />
              <span>
                <strong>También agregar al ministerio padre</strong> (
                {externosSeleccionadosIds.length} persona
                {externosSeleccionadosIds.length === 1 ? "" : "s"} externa
                {externosSeleccionadosIds.length === 1 ? "" : "s"}) como{" "}
                <strong>
                  {sumarRol === "ALUMNO" ? "Asistente" : "Siervo / Colaborador"}
                </strong>
                .
              </span>
            </label>
          ) : null}

          <div className="sticky bottom-0 flex justify-end gap-2 bg-white pt-2 dark:bg-[#1C1E1D]">
            <button
              type="button"
              onClick={() => setModalSumar(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoSumar || seleccionadosIds.length === 0}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-50"
            >
              {guardandoSumar
                ? "Asignando..."
                : `Asignar (${seleccionadosIds.length})`}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ================================================================ */}
      {/* MODAL: REGISTRAR CLASE Y ASISTENCIA                              */}
      {/* ================================================================ */}
      <BottomSheet
        open={modalEncuentro}
        title="Registrar clase y asistencia"
        subtitle="Solo se guardan tema bíblico, nota operativa general y asistencia (RN-06)."
        onClose={() => setModalEncuentro(false)}
      >
        <form
          onSubmit={(e) => void manejarRegistrarEncuentro(e)}
          className="space-y-4"
        >
          {errorEnc ? (
            <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
              {errorEnc}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Fecha *
              </label>
              <input
                type="date"
                required
                value={encFecha}
                onChange={(e) => setEncFecha(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-base tabular-nums text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
                Tema bíblico
              </label>
              <input
                type="text"
                value={encTema}
                onChange={(e) => setEncTema(e.target.value)}
                placeholder="Ej. El Buen Pastor (Juan 10)"
                className="min-h-[44px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-3.5 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-[#6E6B63]">
              Nota operativa general (opcional)
            </label>
            <textarea
              rows={2}
              value={encNota}
              onChange={(e) => setEncNota(e.target.value)}
              placeholder="Resumen general de la clase (sin datos confidenciales de alumnos)..."
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] p-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-[#6E6B63]">
                Asistencia de alumnos ({subgrupo.alumnos.length})
              </span>
              {subgrupo.alumnos.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const todosPresentes = subgrupo.alumnos.every(
                      (al) => asistenciaMap[al.personaId]
                    );
                    const next: Record<string, boolean> = {};
                    for (const al of subgrupo.alumnos) {
                      next[al.personaId] = !todosPresentes;
                    }
                    setAsistenciaMap(next);
                  }}
                  className="text-xs font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                >
                  Marcar / desmarcar todos
                </button>
              ) : null}
            </div>

            {subgrupo.alumnos.length === 0 ? (
              <p className="rounded-xl border border-[#E6E3DC] p-3 text-xs text-[#6E6B63] dark:border-[#2B2E2C]">
                No hay alumnos asignados aún.
              </p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-[#E6E3DC] p-2 dark:border-[#2B2E2C]">
                {subgrupo.alumnos.map((al) => {
                  const presente = Boolean(asistenciaMap[al.personaId]);
                  return (
                    <button
                      key={al.personaId}
                      type="button"
                      onClick={() =>
                        setAsistenciaMap((prev) => ({
                          ...prev,
                          [al.personaId]: !presente
                        }))
                      }
                      className={`flex min-h-[42px] w-full items-center justify-between rounded-xl px-3 text-left text-sm font-medium transition ${
                        presente
                          ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#173036] dark:text-[#7DD3DF]"
                          : "bg-[#F7F5F0]/60 text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
                      }`}
                    >
                      <span>{al.nombreCompleto}</span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold">
                        {presente ? (
                          <>
                            <Check className="h-4 w-4" aria-hidden="true" />
                            <span>Presente</span>
                          </>
                        ) : (
                          <span className="text-[#6E6B63]">Ausente</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-[#EFECE6] bg-white pt-3 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <button
              type="button"
              onClick={() => setModalEncuentro(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEnc}
              className="min-h-[44px] rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEnc ? "Guardando..." : "Guardar clase"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* ================================================================ */}
      {/* MODAL: DETALLE DE ENCUENTRO                                      */}
      {/* ================================================================ */}
      <BottomSheet
        open={encuentroDetalle !== null}
        title={encuentroDetalle?.temaBiblico || "Detalle de la clase"}
        subtitle={
          encuentroDetalle
            ? `${encuentroDetalle.fecha.slice(0, 10)} · ${encuentroDetalle.porcentajeAsistencia}% asistencia`
            : undefined
        }
        onClose={() => setEncuentroDetalle(null)}
      >
        {encuentroDetalle ? (
          <div className="space-y-4">
            {encuentroDetalle.notaGeneral ? (
              <div className="rounded-xl bg-[#F7F5F0] p-3.5 text-sm text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]">
                <p className="mb-1 text-xs font-semibold uppercase text-[#6E6B63]">
                  Nota general
                </p>
                <p className="whitespace-pre-line">
                  {encuentroDetalle.notaGeneral}
                </p>
              </div>
            ) : null}
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-[#6E6B63]">
                Asistencia ({encuentroDetalle.totalPresentes}/
                {encuentroDetalle.totalAsistencias})
              </p>
              <ul className="divide-y divide-[#EFECE6] rounded-xl border border-[#E6E3DC] dark:divide-[#2B2E2C] dark:border-[#2B2E2C]">
                {encuentroDetalle.asistencias.map((a) => (
                  <li
                    key={a.personaId}
                    className="flex items-center justify-between px-3.5 py-2 text-sm"
                  >
                    <span>{a.nombreCompleto}</span>
                    <span
                      className={`text-xs font-semibold ${
                        a.presente ? "text-[#0F766E]" : "text-[#9E9B93]"
                      }`}
                    >
                      {a.presente ? "Presente" : "Ausente"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </BottomSheet>

      <NuevaNotaConfidencialModal
        abierto={modalNotaConfidencial}
        personas={todasPersonas}
        personaFijaId={notaPersona?.id}
        personaFijaNombre={notaPersona?.nombre}
        onCerrar={() => {
          setModalNotaConfidencial(false);
          setNotaPersona(null);
        }}
        onCreada={(msg) => {
          setModalNotaConfidencial(false);
          setNotaPersona(null);
          setConfirmacion(`${msg} (Guardada en Consejería Confidencial RN-06)`);
        }}
      />
    </div>
  );
}
