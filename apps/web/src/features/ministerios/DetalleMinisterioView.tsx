"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  Cake,
  CheckCircle2,
  FileSpreadsheet,
  MessageCircle,
  Palette,
  Pencil,
  ShieldAlert,
  Star,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState
} from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarMinisterioSchema,
  AsignacionMasivaMinisterioOutput,
  DetalleMinisterioWebDto,
  IntegranteDetalleMinisterioDto,
  MinisterioWebItemDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useMobileHeader } from "../../shared/ui/MobileHeaderContext";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import {
  compareSortable,
  nextSortState,
  SortableHeader,
  SortState
} from "../../shared/ui/SortableHeader";
import { AgendaWorkspace } from "../agenda/AgendaWorkspace";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge } from "../personas/estado-badge";
import { ImportarLoteModal } from "../personas/ImportarLoteModal";
import { AsignacionMasivaModal } from "./AsignacionMasivaModal";

type TabRol = "TITULAR_LIDER" | "SERVIDOR_COLABORADOR" | "ASISTENTE_MINISTERIO";
type IntegranteSortField = "nombre" | "edad" | "estado" | "telefono";

const PALETA_MINISTERIO: Array<{ hex: string; nombre: string }> = [
  { hex: "#005A70", nombre: "Petróleo Río de Vida" },
  { hex: "#1F624E", nombre: "Bosque" },
  { hex: "#0F766E", nombre: "Turquesa" },
  { hex: "#B45309", nombre: "Ámbar Cálido" },
  { hex: "#6D28D9", nombre: "Violeta" },
  { hex: "#9F1239", nombre: "Borgoña" },
  { hex: "#334155", nombre: "Pizarra" }
];

function comprimirImagenLogoLocal(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Seleccioná un archivo de imagen válido (PNG, JPG o WebP)."));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("La imagen supera el máximo de 5 MB."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No pudimos leer la imagen seleccionada."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("No pudimos procesar la imagen seleccionada."));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Tu navegador no pudo preparar la vista previa."));
          return;
        }
        // Recorte cuadrado centrado (cover) manteniendo proporción en PNG para compatibilidad total (web + PDF)
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        const png = canvas.toDataURL("image/png");
        if (png.length <= 220000) {
          resolve(png);
        } else {
          resolve(canvas.toDataURL("image/jpeg", 0.88));
        }
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  });
}

export function DetalleMinisterioView({
  ministerioId
}: {
  ministerioId: string;
}) {
  const router = useRouter();
  const { usuario } = useAuth();
  const { setOverride: setMobileHeader } = useMobileHeader();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const puedeGestionar =
    esAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [detalle, setDetalle] = useState<DetalleMinisterioWebDto | null>(null);
  const esSoloLectura = detalle?.nivelAccesoUsuario === "SOLO_LECTURA";
  const puedeGestionarEfectivo =
    !esSoloLectura &&
    (puedeGestionar || detalle?.nivelAccesoUsuario === "GESTION");
  const [otrosMinisterios, setOtrosMinisterios] = useState<
    MinisterioWebItemDto[]
  >([]);
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [omitidosMasivo, setOmitidosMasivo] = useState<
    AsignacionMasivaMinisterioOutput["omitidos"]
  >([]);
  const [tabActiva, setTabActiva] = useState<TabRol>("TITULAR_LIDER");
  const [quitandoId, setQuitandoId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortState<IntegranteSortField>>({
    key: "nombre",
    dir: "asc"
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [logoConError, setLogoConError] = useState(false);

  // Modal Agregar Integrantes (Multi-selección) y Modal Importar desde Excel
  const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);
  const [modalImportarAbierto, setModalImportarAbierto] = useState(false);

  // Modal Editar Información y Personalización del Ministerio (solo ADMIN_PASTOR)
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [editNombre, setEditNombre] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editEsSensible, setEditEsSensible] = useState(false);
  const [editRequiereSeguimiento, setEditRequiereSeguimiento] = useState(true);
  const [editColorAcento, setEditColorAcento] = useState("#005A70");
  const [editLogoUrl, setEditLogoUrl] = useState("");
  const [procesandoLogo, setProcesandoLogo] = useState(false);
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  async function manejarSubirLogoLocal(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;

    setErrorEdit(null);
    setProcesandoLogo(true);
    try {
      const dataUrl = await comprimirImagenLogoLocal(archivo);
      setEditLogoUrl(dataUrl);
    } catch (err) {
      setErrorEdit(
        err instanceof Error
          ? err.message
          : "No pudimos cargar la imagen seleccionada."
      );
    } finally {
      setProcesandoLogo(false);
    }
  }

  const cargar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) {
        setCargando(true);
      }
      setError(null);
      setLogoConError(false);
      try {
        const [det, per, mins] = await Promise.all([
          samiWebApi.obtenerDetalleMinisterio(ministerioId),
          samiWebApi.listarPersonas(),
          samiWebApi.listarMinisterios()
        ]);
        setDetalle(det);
        setTodasPersonas(per.items);
        setOtrosMinisterios(mins.items);
        setEditNombre(det.nombre);
        setEditDescripcion(det.descripcion);
        setEditEsSensible(det.esSensible);
        setEditRequiereSeguimiento(det.requiereSeguimiento ?? true);
        setEditColorAcento(det.colorAcento || "#005A70");
        setEditLogoUrl(det.logoUrl ?? "");
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar el portal de este ministerio."
        );
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [ministerioId]
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Encabezado móvil contextual con el logo y nombre del ministerio
  useEffect(() => {
    if (!detalle) return;
    setMobileHeader({
      title: detalle.nombre,
      logoUrl: logoConError ? null : detalle.logoUrl,
      colorAcento: detalle.colorAcento,
      backHref: "/ministerios"
    });
    return () => setMobileHeader(null);
  }, [detalle, logoConError, setMobileHeader]);

  useEffect(() => {
    setPage(1);
  }, [tabActiva, sort]);

  const idsYaActivos = useMemo(() => {
    if (!detalle) return new Set<string>();
    return new Set([
      ...detalle.titulares.map((i) => i.personaId),
      ...detalle.servidores.map((i) => i.personaId),
      ...detalle.asistentes.map((i) => i.personaId)
    ]);
  }, [detalle]);

  async function manejarQuitar(personaId: string, nombre: string) {
    setQuitandoId(personaId);
    setError(null);
    try {
      await samiWebApi.desasignarDeMinisterio(ministerioId, personaId);
      setDetalle((prev) =>
        prev
          ? {
              ...prev,
              titulares: prev.titulares.filter((i) => i.personaId !== personaId),
              servidores: prev.servidores.filter(
                (i) => i.personaId !== personaId
              ),
              asistentes: prev.asistentes.filter(
                (i) => i.personaId !== personaId
              )
            }
          : prev
      );
      setConfirmacion(`${nombre} fue retirado del ministerio.`);
      void cargar(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante."
      );
    } finally {
      setQuitandoId(null);
    }
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    setErrorEdit(null);
    const validacion = ActualizarMinisterioSchema.safeParse({
      nombre: editNombre,
      descripcion: editDescripcion,
      esSensible: editEsSensible,
      requiereSeguimiento: editRequiereSeguimiento,
      colorAcento: editColorAcento,
      logoUrl: editLogoUrl.trim() ? editLogoUrl.trim() : null
    });
    if (!validacion.success) {
      setErrorEdit(
        validacion.error.issues[0]?.message ??
          "Revisá los datos del ministerio."
      );
      return;
    }

    setGuardandoEdit(true);
    try {
      await samiWebApi.actualizarMinisterio(ministerioId, validacion.data);
      setModalEditarAbierto(false);
      setConfirmacion("Información del ministerio actualizada correctamente.");
      await cargar(true);
    } catch (err) {
      setErrorEdit(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la información del ministerio."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  const listaActualBase: IntegranteDetalleMinisterioDto[] = useMemo(() => {
    if (!detalle) return [];
    return tabActiva === "TITULAR_LIDER"
      ? detalle.titulares
      : tabActiva === "SERVIDOR_COLABORADOR"
        ? detalle.servidores
        : detalle.asistentes;
  }, [detalle, tabActiva]);

  const listaActual = useMemo(() => {
    return [...listaActualBase].sort((a, b) => {
      switch (sort.key) {
        case "nombre":
          return compareSortable(a.nombreCompleto, b.nombreCompleto, sort.dir);
        case "edad":
          return compareSortable(a.edad, b.edad, sort.dir);
        case "estado":
          return compareSortable(a.estado, b.estado, sort.dir);
        case "telefono":
          return compareSortable(a.telefono, b.telefono, sort.dir);
      }
    });
  }, [listaActualBase, sort]);

  const listaActualPaginada = useMemo(() => {
    const inicio = (page - 1) * pageSize;
    return listaActual.slice(inicio, inicio + pageSize);
  }, [listaActual, page, pageSize]);

  function manejarOrdenar(campo: IntegranteSortField) {
    setSort((prev) => nextSortState(prev, campo));
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando portal del ministerio...
      </div>
    );
  }

  if (error && !detalle) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C]"
        >
          {error}
        </div>
        <Link
          href="/ministerios"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Ministerios</span>
        </Link>
      </div>
    );
  }

  if (!detalle) return null;

  const acento = detalle.colorAcento || "#005A70";
  const inicialesMinisterio = detalle.nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0] ?? "")
    .join("")
    .toUpperCase();

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/ministerios"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Volver al Tablero de Ministerios</span>
        </Link>

        {otrosMinisterios.length > 1 ? (
          <div className="flex items-center gap-2">
            <label
              htmlFor="switcher-portal-ministerio"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cambiar de portal</span>
            </label>
            <select
              id="switcher-portal-ministerio"
              value={detalle.id}
              onChange={(e) => {
                if (e.target.value && e.target.value !== detalle.id) {
                  router.push(`/ministerios/${e.target.value}`);
                }
              }}
              className="min-h-[40px] rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm font-semibold text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
            >
              {otrosMinisterios.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      {/* Cabecera estilo SAAC con personalización visual (color + logo) */}
      <header className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="h-2 w-full" style={{ backgroundColor: acento }} />
        <div className="flex flex-col justify-between gap-4 p-6 lg:flex-row lg:items-start">
          <div className="flex items-start gap-4">
            {detalle.logoUrl && !logoConError ? (
              <img
                src={detalle.logoUrl}
                alt={`Logo del ministerio ${detalle.nombre}`}
                decoding="async"
                onError={() => setLogoConError(true)}
                className="h-14 w-14 shrink-0 rounded-2xl border border-[#E6E3DC] object-cover dark:border-[#2B2E2C]"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white"
                style={{ backgroundColor: acento }}
              >
                {inicialesMinisterio || "MN"}
              </div>
            )}

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                  {detalle.nombre}
                </h1>
                {detalle.esSensible ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ministerio Sensible</span>
                  </span>
                ) : (
                  <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                    Área de Apoyo
                  </span>
                )}
                {detalle.requiereSeguimiento === false ? (
                  <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                    Sin seguimiento operativo
                  </span>
                ) : null}
                {esSoloLectura ? (
                  <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200">
                    Solo vista (Supervisión)
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
                {detalle.descripcion ||
                  "Sin descripción cargada para este ministerio."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {esAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setErrorEdit(null);
                  setModalEditarAbierto(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Pencil className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                <span>Personalizar y editar</span>
              </button>
            ) : null}

            {puedeGestionarEfectivo ? (
              <>
                <button
                  type="button"
                  onClick={() => setModalImportarAbierto(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <FileSpreadsheet className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                  <span>Importar Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOmitidosMasivo([]);
                    setModalAgregarAbierto(true);
                  }}
                  style={{ backgroundColor: acento }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition hover:opacity-90"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Agregar integrantes</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{confirmacion}</span>
        </div>
      ) : null}

      {omitidosMasivo.length > 0 ? (
        <div
          role="note"
          className="rounded-2xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
        >
          <p className="font-semibold">
            Integrantes omitidos ({omitidosMasivo.length}):
          </p>
          <ul className="mt-1.5 list-inside list-disc space-y-1">
            {omitidosMasivo.map((o) => (
              <li key={o.personaId}>
                <strong>{o.nombreCompleto}:</strong> {o.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {/* 4 Tarjetas KPI del Ministerio */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Titulares / Líderes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalTitulares}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Servidores / Colaboradores
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalServidores}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Asistentes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalAsistentes}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Cumpleaños del Mes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
            {detalle.kpis.totalCumpleanosDelMes}
          </p>
        </div>
      </section>

      {/* Cumpleaños del mes dentro del ministerio */}
      {detalle.cumpleanosDelMes.length > 0 ? (
        <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="mb-3 flex items-center gap-2">
            <Cake
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Cumpleaños del Mes en {detalle.nombre}
            </h2>
          </div>

          <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {detalle.cumpleanosDelMes.map((c) => {
              const digitos = c.telefono.replace(/\D/g, "");
              return (
                <div
                  key={c.personaId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        c.esHoy
                          ? "bg-[#FEF3E6] text-[#B45309]"
                          : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                      }`}
                    >
                      {c.esHoy ? `Hoy · Día ${c.diaDelMes}` : `Día ${c.diaDelMes}`}
                    </span>
                    <Link
                      href={`/personas/${c.personaId}`}
                      className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE]"
                    >
                      {c.nombreCompleto}
                    </Link>
                    <span className="text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      Cumple {c.edadQueCumple} años
                    </span>
                  </div>

                  <a
                    href={`https://wa.me/${digitos}?text=${encodeURIComponent(`¡Feliz cumpleaños ${c.nombreCompleto}! Bendiciones desde ${detalle.nombre} · Iglesia Río de Vida.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Saludar por WhatsApp</span>
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Pestañas de 3 niveles + Tabla SAAC */}
      <section className="space-y-3">
        <div className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <button
            type="button"
            onClick={() => setTabActiva("TITULAR_LIDER")}
            style={
              tabActiva === "TITULAR_LIDER"
                ? { backgroundColor: acento }
                : undefined
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "TITULAR_LIDER"
                ? "text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <Star className="h-4 w-4" aria-hidden="true" />
            <span>Titulares / Líderes ({detalle.titulares.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva("SERVIDOR_COLABORADOR")}
            style={
              tabActiva === "SERVIDOR_COLABORADOR"
                ? { backgroundColor: acento }
                : undefined
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "SERVIDOR_COLABORADOR"
                ? "text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Servidores / Colaboradores ({detalle.servidores.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva("ASISTENTE_MINISTERIO")}
            style={
              tabActiva === "ASISTENTE_MINISTERIO"
                ? { backgroundColor: acento }
                : undefined
            }
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "ASISTENTE_MINISTERIO"
                ? "text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Asistentes ({detalle.asistentes.length})</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {listaActual.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Todavía no hay integrantes cargados en este nivel
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Usá el botón &ldquo;Agregar integrantes&rdquo; para sumar
                personas filtrando por edad, sexo o etapa.
              </p>
            </div>
          ) : (
            <>
              {/* Vista móvil: tarjetas compactas sin scroll lateral */}
              <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C] md:hidden">
                {listaActualPaginada.map((item) => (
                  <div
                    key={item.personaId}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-3"
                  >
                    <Link
                      href={`/personas/${item.personaId}`}
                      className="min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[14.5px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.nombreCompleto}
                        </span>
                        {item.esExcepcionAutorizada ? (
                          <span className="rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309]">
                            Excepción
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        <span>{item.telefono || "Sin teléfono"}</span>
                        {item.edad !== null ? (
                          <span>· {item.edad} años</span>
                        ) : null}
                        <EstadoBadge estado={item.estado} />
                      </div>
                    </Link>

                    {puedeGestionarEfectivo ? (
                      <button
                        type="button"
                        disabled={quitandoId === item.personaId}
                        onClick={() =>
                          void manejarQuitar(
                            item.personaId,
                            item.nombreCompleto
                          )
                        }
                        aria-label={`Quitar a ${item.nombreCompleto}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F3EE] text-[#B91C1C] hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              {/* Vista escritorio: tabla ordenable */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                      <th className="px-5 py-3">
                        <SortableHeader
                          label="Persona"
                          sortKey="nombre"
                          currentSort={sort}
                          onSort={manejarOrdenar}
                        />
                      </th>
                      <th className="px-4 py-3">
                        <SortableHeader
                          label="Edad / Sexo"
                          sortKey="edad"
                          currentSort={sort}
                          onSort={manejarOrdenar}
                        />
                      </th>
                      <th className="px-4 py-3">
                        <SortableHeader
                          label="Estado"
                          sortKey="estado"
                          currentSort={sort}
                          onSort={manejarOrdenar}
                        />
                      </th>
                      <th className="px-4 py-3">
                        <SortableHeader
                          label="Teléfono"
                          sortKey="telefono"
                          currentSort={sort}
                          onSort={manejarOrdenar}
                        />
                      </th>
                      <th className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                    {listaActualPaginada.map((item) => (
                      <tr
                        key={item.personaId}
                        className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                      >
                        <td className="px-5 py-3.5">
                          <Link
                            href={`/personas/${item.personaId}`}
                            className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                          >
                            {item.nombreCompleto}
                          </Link>
                          {item.esExcepcionAutorizada ? (
                            <span className="ml-2 inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                              Excepción autorizada
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3.5 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                          {item.edad !== null ? `${item.edad} años` : "—"} ·{" "}
                          {item.sexo === "MASCULINO"
                            ? "Masculino"
                            : item.sexo === "FEMENINO"
                              ? "Femenino"
                              : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <EstadoBadge estado={item.estado} />
                        </td>
                        <td className="px-4 py-3.5 text-sm tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                          {item.telefono || "Sin teléfono"}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <Link
                              href={`/personas/${item.personaId}`}
                              className="inline-flex min-h-[38px] items-center rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                            >
                              Ver ficha
                            </Link>
                            {puedeGestionarEfectivo ? (
                              <button
                                type="button"
                                disabled={quitandoId === item.personaId}
                                onClick={() =>
                                  void manejarQuitar(
                                    item.personaId,
                                    item.nombreCompleto
                                  )
                                }
                                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5]"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Quitar</span>
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                totalItems={listaActual.length}
                page={page}
                pageSize={pageSize}
                pageSizeOptions={[10, 15, 30, 50]}
                itemLabel="integrantes"
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            </>
          )}
        </div>
      </section>

      {/* Programación, Cronogramas Recurrentes, Suscripciones y Reuniones de Equipo */}
      <AgendaWorkspace
        ministerioId={detalle.id}
        ministerioNombre={detalle.nombre}
        colorAcento={acento}
      />

      {/* Modal Importar Excel preseleccionado para este ministerio */}
      <ImportarLoteModal
        abierto={modalImportarAbierto}
        ministerios={otrosMinisterios}
        ministerioPreseleccionadoId={detalle.id}
        onCerrar={() => setModalImportarAbierto(false)}
        onImportado={(res) => {
          setConfirmacion(res.mensaje);
          void cargar(true);
        }}
      />

      {/* Modal Multi-selección con Filtros */}
      <AsignacionMasivaModal
        abierto={modalAgregarAbierto}
        ministerioId={detalle.id}
        ministerioNombre={detalle.nombre}
        esSensible={detalle.esSensible}
        esAdmin={esAdmin}
        personas={todasPersonas}
        idsYaActivos={idsYaActivos}
        onCerrar={() => setModalAgregarAbierto(false)}
        onCompletado={(res) => {
          setModalAgregarAbierto(false);
          setConfirmacion(res.mensaje);
          setOmitidosMasivo(res.omitidos);
          void cargar(true);
        }}
      />

      {/* Modal Editar Información y Personalización del Ministerio */}
      <BottomSheet
        open={modalEditarAbierto && esAdmin}
        title="Personalizar y editar ministerio"
        subtitle="Modificá el nombre, identidad visual (color y logo) o descripción."
        onClose={() => setModalEditarAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          {errorEdit ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEdit}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="edit-min-nombre"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre *
            </label>
            <input
              id="edit-min-nombre"
              type="text"
              required
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-min-desc"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción
            </label>
            <textarea
              id="edit-min-desc"
              rows={3}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          {/* Personalización visual del portal: Color de acento + Logo */}
          <div className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 space-y-3 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              <Palette className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
              <span>Identidad Visual del Portal</span>
            </p>

            <div>
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Color principal del ministerio
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {PALETA_MINISTERIO.map((c) => {
                  const seleccionado =
                    editColorAcento.toLowerCase() === c.hex.toLowerCase();
                  return (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.nombre}
                      onClick={() => setEditColorAcento(c.hex)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition ${
                        seleccionado
                          ? "border-[#1C1B18] bg-white text-[#1C1B18] dark:border-white dark:bg-[#1C1E1D] dark:text-white"
                          : "border-[#E6E3DC] bg-white/70 text-[#57534E] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.nombre.split(" ")[0]}</span>
                    </button>
                  );
                })}
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-2.5 text-xs font-semibold text-[#57534E] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#C8C4BC]">
                  <input
                    type="color"
                    value={/^#[0-9A-Fa-f]{6}$/.test(editColorAcento) ? editColorAcento : "#005A70"}
                    onChange={(e) => setEditColorAcento(e.target.value)}
                    className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                  />
                  <span className="tabular-nums">{editColorAcento.toUpperCase()}</span>
                </label>
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                Logo o Emblema (opcional)
              </span>

              <div className="flex flex-wrap items-center gap-3">
                {editLogoUrl ? (
                  <img
                    src={editLogoUrl}
                    alt={`Vista previa del logo de ${editNombre || "ministerio"}`}
                    decoding="async"
                    className="h-12 w-12 shrink-0 rounded-xl border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ backgroundColor: editColorAcento || "#005A70" }}
                  >
                    {inicialesMinisterio || "MN"}
                  </div>
                )}

                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#005A70] bg-white px-4 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4] dark:border-[#67C6D4] dark:bg-[#1C1E1D] dark:text-[#7DD3DF]">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {procesandoLogo
                      ? "Procesando imagen..."
                      : "Subir imagen (PC / Celular)"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => void manejarSubirLogoLocal(e)}
                    disabled={procesandoLogo}
                    className="sr-only"
                  />
                </label>

                {editLogoUrl ? (
                  <button
                    type="button"
                    onClick={() => setEditLogoUrl("")}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-white px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#1C1E1D] dark:text-[#FCA5A5]"
                  >
                    Quitar imagen
                  </button>
                ) : null}
              </div>

              <div className="mt-2.5">
                <label
                  htmlFor="edit-min-logo"
                  className="mb-1 block text-xs text-[#6E6B63] dark:text-[#9E9B93]"
                >
                  O pegá una URL externa de imagen (opcional):
                </label>
                <input
                  id="edit-min-logo"
                  type="text"
                  placeholder="https://... o /images/logo-ministerio.png"
                  value={editLogoUrl.startsWith("data:image/") ? "" : editLogoUrl}
                  onChange={(e) => setEditLogoUrl(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={editEsSensible}
              onChange={(e) => setEditEsSensible(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong>Ministerio Sensible</strong> (exige Miembro Bautizado o
              Líder Activo sin excepciones para Líderes y Servidores).
            </span>
          </label>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={editRequiereSeguimiento}
              onChange={(e) => setEditRequiereSeguimiento(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong>Habilitar seguimiento pastoral de participantes</strong>{" "}
              (desmarcalo en áreas técnicas o de servicio como Música o
              Multimedia).
            </span>
          </label>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalEditarAbierto(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar Cambios"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
