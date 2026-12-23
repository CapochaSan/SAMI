"use client";

import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  Share2,
  ShieldCheck,
  Trash2,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  AuditoriaConfidencialItemDto,
  CategoriaNotaConfidencialDto,
  NotaConfidencialVisibleDto,
  ProcesoPastoralResumenDto,
  RolSistema,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import {
  ActionBottomSheet,
  type ActionSheetItem
} from "../../components/mobile/ActionBottomSheet";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import {
  CATEGORIAS_CONSEJERIA,
  MAPA_CATEGORIAS_CONSEJERIA,
  normalizarTextoConsejeria
} from "./categoria-consejeria";

const ETIQUETA_EVENTO_AUDITORIA: Record<string, string> = {
  CREACION: "Creación cifrada",
  ACCESO_OTORGADO: "Acceso compartido otorgado",
  ACCESO_REVOCADO: "Acceso revocado",
  LECTURA_CONSULTADA: "Lectura consultada",
  NOTA_ARCHIVADA: "Nota archivada",
  NOTA_DESARCHIVADA: "Nota desarchivada",
  CONFIDENCIALIDAD_ACEPTADA: "Compromiso de secreto pastoral aceptado",
  NOTA_EDITADA: "Nota editada",
  NOTA_ELIMINADA: "Nota eliminada"
};

function formatearFechaHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "-";
  return fecha.toLocaleString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export interface NotaConfidencialCardProps {
  nota: NotaConfidencialVisibleDto;
  usuariosActivos: UsuarioActivoItemDto[];
  procesos?: ProcesoPastoralResumenDto[];
  mostrarNombrePersona?: boolean;
  compacta?: boolean;
  seleccionable?: boolean;
  seleccionada?: boolean;
  onToggleSeleccion?: (notaId: string) => void;
  onSolicitarCompartirIndividual?: (nota: NotaConfidencialVisibleDto) => void;
  onSolicitarAceptarConfidencialidad?: (
    nota: NotaConfidencialVisibleDto
  ) => void;
  onActualizada: (mensajeConfirmacion: string) => void;
}

export function NotaConfidencialCard({
  nota,
  usuariosActivos,
  procesos = [],
  mostrarNombrePersona = true,
  seleccionable = false,
  seleccionada = false,
  onToggleSeleccion,
  onSolicitarCompartirIndividual,
  onSolicitarAceptarConfidencialidad,
  onActualizada
}: NotaConfidencialCardProps) {
  const [contenidoVisible, setContenidoVisible] = useState(false);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [mobileSheetAbierto, setMobileSheetAbierto] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [editando, setEditando] = useState(false);
  const [editTitulo, setEditTitulo] = useState(nota.tituloResumen ?? "");
  const [editContenido, setEditContenido] = useState(nota.contenido ?? "");
  const [editCategoria, setEditCategoria] =
    useState<CategoriaNotaConfidencialDto>(nota.categoria);
  const [editProcesoId, setEditProcesoId] = useState(nota.procesoId ?? "");
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  const [mostrarAcl, setMostrarAcl] = useState(false);
  const [busquedaUsuario, setBusquedaUsuario] = useState("");
  const [destinatarioId, setDestinatarioId] = useState("");
  const [motivoCompartir, setMotivoCompartir] = useState("");
  const [errorAcl, setErrorAcl] = useState<string | null>(null);
  const [procesandoAcl, setProcesandoAcl] = useState(false);
  const [archivando, setArchivando] = useState(false);

  const [mostrarAuditoria, setMostrarAuditoria] = useState(false);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);
  const [auditoria, setAuditoria] = useState<AuditoriaConfidencialItemDto[]>(
    []
  );
  const [errorAuditoria, setErrorAuditoria] = useState<string | null>(null);

  useEffect(() => {
    if (!menuAbierto) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAbierto(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuAbierto(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [menuAbierto]);

  const accesosActivos = nota.accesosActivos ?? [];
  const catConfig = MAPA_CATEGORIAS_CONSEJERIA[nota.categoria];
  const procesoAsociado = useMemo(
    () =>
      nota.procesoId
        ? procesos.find((p) => p.id === nota.procesoId) ?? null
        : null,
    [nota.procesoId, procesos]
  );

  const usuariosDisponibles = useMemo(() => {
    const idsConAcceso = new Set(
      accesosActivos.map((a) => a.destinatarioUsuarioId)
    );
    const filtro = normalizarTextoConsejeria(busquedaUsuario.trim());

    return usuariosActivos.filter((u) => {
      if (u.id === nota.autorUsuarioId || idsConAcceso.has(u.id)) {
        return false;
      }
      if (
        u.rol !== RolSistema.ADMIN_PASTOR &&
        u.rol !== RolSistema.LIDER_MINISTERIO
      ) {
        return false;
      }
      if (!filtro) return true;
      return (
        normalizarTextoConsejeria(u.email).includes(filtro) ||
        normalizarTextoConsejeria(u.rol).includes(filtro)
      );
    });
  }, [usuariosActivos, accesosActivos, nota.autorUsuarioId, busquedaUsuario]);

  async function manejarCompartir(e: FormEvent) {
    e.preventDefault();
    setErrorAcl(null);

    if (!destinatarioId) {
      setErrorAcl("Por favor, seleccioná un usuario activo para compartir.");
      return;
    }

    if (motivoCompartir.trim().length < 3) {
      setErrorAcl(
        "Por favor, indicá brevemente el motivo pastoral (al menos 3 caracteres)."
      );
      return;
    }

    setProcesandoAcl(true);
    try {
      const res = await samiWebApi.compartirNotaConfidencial(nota.notaId, {
        destinatarioUsuarioId: destinatarioId,
        motivo: motivoCompartir.trim()
      });
      setDestinatarioId("");
      setBusquedaUsuario("");
      setMotivoCompartir("");
      onActualizada(res.mensaje);
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos compartir la nota en este momento."
      );
    } finally {
      setProcesandoAcl(false);
    }
  }

  async function manejarRevocar(destinatarioUsuarioId: string, email: string) {
    setErrorAcl(null);
    setProcesandoAcl(true);
    try {
      await samiWebApi.revocarAccesoNotaConfidencial(nota.notaId, {
        destinatarioUsuarioId,
        motivo: "Revocado manualmente por el pastor/anciano autor."
      });
      onActualizada(
        `Acceso revocado de inmediato para ${email}. Ya no podrá leer esta nota.`
      );
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos revocar el acceso en este momento."
      );
    } finally {
      setProcesandoAcl(false);
    }
  }

  async function manejarAlternarArchivo() {
    setArchivando(true);
    setErrorAcl(null);
    try {
      const res = await samiWebApi.archivarNotasConfidencialesLote(
        [nota.notaId],
        !nota.archivada
      );
      onActualizada(res.mensaje);
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar el estado de archivo de esta nota."
      );
    } finally {
      setArchivando(false);
    }
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    if (editContenido.trim().length < 5) {
      setErrorAcl("El contenido debe tener al menos 5 caracteres.");
      return;
    }
    setGuardandoEdit(true);
    setErrorAcl(null);
    try {
      const res = await samiWebApi.editarNotaConfidencial(nota.notaId, {
        tituloResumen: editTitulo.trim() || null,
        contenido: editContenido.trim(),
        categoria: editCategoria,
        procesoId: editProcesoId || null
      });
      setEditando(false);
      onActualizada(res.mensaje);
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar los cambios de la nota."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  async function manejarEliminarNota() {
    setEliminando(true);
    setErrorAcl(null);
    try {
      const res = await samiWebApi.eliminarNotaConfidencial(nota.notaId);
      setConfirmandoEliminar(false);
      onActualizada(res.mensaje);
    } catch (err) {
      setErrorAcl(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar esta nota."
      );
    } finally {
      setEliminando(false);
    }
  }

  async function alternarAuditoria() {
    if (mostrarAuditoria) {
      setMostrarAuditoria(false);
      return;
    }
    setMostrarAuditoria(true);
    setCargandoAuditoria(true);
    setErrorAuditoria(null);
    try {
      const eventos = await samiWebApi.consultarAuditoriaNotaConfidencial(
        nota.notaId
      );
      setAuditoria(eventos);
    } catch (err) {
      setErrorAuditoria(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la auditoría ciega."
      );
    } finally {
      setCargandoAuditoria(false);
    }
  }

  return (
    <article
      onClick={(e) => {
        if (nota.requiereAceptacionConfidencialidad) return;
        const target = e.target as HTMLElement;
        if (
          target.closest(
            "button, a, input, select, textarea, [role='menu'], [role='dialog']"
          )
        ) {
          return;
        }
        setContenidoVisible((prev) => !prev);
      }}
      className={`rounded-xl border bg-white p-3.5 shadow-none transition md:rounded-2xl md:p-6 md:shadow-saac dark:bg-[#1C1E1D] ${
        !nota.requiereAceptacionConfidencialidad ? "cursor-pointer hover:border-[#C9C4B9] dark:hover:border-[#3A3E3B]" : ""
      } ${
        seleccionada
          ? "border-[#005A70] ring-1 ring-[#005A70] dark:border-[#67C6D4] dark:ring-[#67C6D4]"
          : "border-[#E6E3DC] dark:border-[#2B2E2C]"
      }`}
    >
      {/* Encabezado de la nota: 2 bloques verticales en mobile (cero aplastamiento) */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex w-full min-w-0 flex-1 items-start gap-2.5 md:gap-3">
          {seleccionable && nota.esAutor && onToggleSeleccion ? (
            <input
              type="checkbox"
              checked={seleccionada}
              onChange={() => onToggleSeleccion(nota.notaId)}
              aria-label={`Seleccionar nota ${nota.tituloResumen || nota.personaNombreCompleto || ""}`}
              className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#005A70] md:mt-1"
            />
          ) : null}

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 md:gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  catConfig?.claseBadge ??
                  "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                }`}
              >
                {catConfig?.etiqueta ?? nota.categoria}
              </span>

              {nota.esAutor ? (
                <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-xs font-semibold text-[#57534E] tabular-nums dark:bg-[#2A2D2B] dark:text-[#C8C4BC]">
                  Tu nota · {nota.accesosActivosCount} compartido(s)
                </span>
              ) : (
                <span className="rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                  Compartida por {nota.autorNombre ?? nota.autorEmail ?? "pastor"}
                </span>
              )}

              {nota.archivada ? (
                <span className="rounded-full bg-[#EFECE6] px-2.5 py-0.5 text-xs font-semibold text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]">
                  Archivada
                </span>
              ) : null}

              {procesoAsociado ? (
                <span className="max-w-full truncate rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]">
                  Proceso: {procesoAsociado.titulo}
                </span>
              ) : null}
            </div>

            <h3 className="break-words text-[16px] font-semibold leading-snug text-[#1C1B18] md:text-lg dark:text-[#F3F2EE]">
              {nota.requiereAceptacionConfidencialidad
                ? "Nota confidencial compartida (pendiente de aceptación)"
                : nota.tituloResumen || "Nota de acompañamiento confidencial"}
            </h3>

            <p className="break-words text-[13px] leading-snug text-[#6E6B63] md:text-sm dark:text-[#9E9B93]">
              {mostrarNombrePersona &&
              procesoAsociado &&
              procesoAsociado.participantes.length > 1 ? (
                <>
                  Participantes:{" "}
                  {procesoAsociado.participantes.map((part, idx) => (
                    <span key={part.personaId}>
                      {idx > 0 ? ", " : ""}
                      <Link
                        href={`/personas/${part.personaId}`}
                        className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                      >
                        {part.nombreCompleto}
                      </Link>
                    </span>
                  ))}{" "}
                  ·{" "}
                </>
              ) : mostrarNombrePersona && nota.personaNombreCompleto ? (
                <>
                  Persona:{" "}
                  <Link
                    href={`/personas/${nota.personaId}`}
                    className="font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
                  >
                    {nota.personaNombreCompleto}
                  </Link>{" "}
                  {nota.personaEdad !== null && nota.personaEdad !== undefined
                    ? `(${nota.personaEdad} años) `
                    : ""}
                  ·{" "}
                </>
              ) : null}
              Emitida el{" "}
              <span className="tabular-nums">
                {formatearFechaHora(nota.fechaCreacion)}
              </span>
            </p>
          </div>
        </div>

        {/* Acciones rápidas: fila inferior horizontal en mobile / lateral en desktop */}
        <div className="flex w-full items-center gap-2 border-t border-[var(--border)] pt-2.5 md:w-auto md:shrink-0 md:border-t-0 md:pt-0">
          {!nota.requiereAceptacionConfidencialidad ? (
            <button
              type="button"
              onClick={() => setContenidoVisible((prev) => !prev)}
              aria-expanded={contenidoVisible}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E6E3DC] bg-[#F7F5F0] px-3 text-[14px] font-medium text-[#1C1B18] transition hover:bg-[#EAE6DE] md:min-h-[40px] md:flex-initial md:rounded-xl md:text-xs md:font-semibold dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
            >
              {contenidoVisible ? (
                <>
                  <EyeOff className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Ocultar</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 md:h-3.5 md:w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Ver contenido</span>
                </>
              )}
            </button>
          ) : null}

          {nota.esAutor ? (
            <>
              {/* Móvil (< md): abre ActionBottomSheet */}
              <button
                type="button"
                onClick={() => setMobileSheetAbierto(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-[#005A70]/35 bg-white px-3.5 text-[14px] font-medium text-[#005A70] md:hidden dark:border-[#67C6D4]/40 dark:bg-[#1C1E1D] dark:text-[#7DD3DF]"
              >
                <span>Gestionar</span>
                <ChevronDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              {/* Desktop (>= md): menú desplegable intacto */}
              <div ref={menuRef} className="relative hidden md:block">
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuAbierto}
                  onClick={() => setMenuAbierto((prev) => !prev)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#005A70]/35 bg-white px-3.5 text-xs font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/60 dark:border-[#67C6D4]/40 dark:bg-[#1C1E1D] dark:text-[#7DD3DF] dark:hover:bg-[#005A70]/25"
                >
                  <span>Gestionar</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      menuAbierto ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>

              {menuAbierto ? (
                <div
                  role="menu"
                  aria-label="Acciones de la nota"
                  className="absolute right-0 z-30 mt-1.5 w-52 overflow-hidden rounded-xl border border-[#E6E3DC] bg-white py-1 shadow-lg dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                >
                  {onSolicitarCompartirIndividual && !nota.archivada ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuAbierto(false);
                        onSolicitarCompartirIndividual(nota);
                      }}
                      className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                    >
                      <Share2 className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                      <span>Compartir</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuAbierto(false);
                      setMostrarAcl((prev) => !prev);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                  >
                    <KeyRound className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                    <span>
                      {mostrarAcl
                        ? "Ocultar Accesos"
                        : `Accesos (${accesosActivos.length})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    disabled={archivando}
                    onClick={() => {
                      setMenuAbierto(false);
                      void manejarAlternarArchivo();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] disabled:opacity-50 dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                  >
                    {nota.archivada ? (
                      <>
                        <ArchiveRestore className="h-4 w-4 text-[#6E6B63]" aria-hidden="true" />
                        <span>{archivando ? "Procesando..." : "Desarchivar"}</span>
                      </>
                    ) : (
                      <>
                        <Archive className="h-4 w-4 text-[#6E6B63]" aria-hidden="true" />
                        <span>{archivando ? "Procesando..." : "Archivar"}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuAbierto(false);
                      void alternarAuditoria();
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                  >
                    <ClipboardList className="h-4 w-4 text-[#6E6B63]" aria-hidden="true" />
                    <span>
                      {mostrarAuditoria ? "Ocultar Auditoría" : "Ver Auditoría"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuAbierto(false);
                      setEditTitulo(nota.tituloResumen ?? "");
                      setEditContenido(nota.contenido ?? "");
                      setEditCategoria(nota.categoria);
                      setEditProcesoId(nota.procesoId ?? "");
                      setEditando(true);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
                  >
                    <Pencil className="h-4 w-4 text-[#6E6B63]" aria-hidden="true" />
                    <span>Editar</span>
                  </button>

                  <div className="my-1 border-t border-[#EFECE6] dark:border-[#2B2E2C]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuAbierto(false);
                      setConfirmandoEliminar(true);
                    }}
                    className="flex min-h-[42px] w-full items-center gap-2.5 px-3.5 text-left text-sm font-medium text-[#B91C1C] transition hover:bg-[#FDECEC] dark:text-[#FCA5A5] dark:hover:bg-[#3A1E1E]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>Eliminar</span>
                  </button>
                </div>
              ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>

      {/* Contenido descifrado SOLO al desplegar (privacidad visual RN-06) */}
      {nota.requiereAceptacionConfidencialidad ? (
        <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4]/80 p-4 sm:flex-row sm:items-center dark:border-[#1E4B55] dark:bg-[#0F2A30]">
          <div className="flex items-start gap-2.5 text-base text-[#005A70] dark:text-[#7DD3DF]">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 h-5 w-5 shrink-0"
            />
            <div>
              <p className="font-semibold">
                Compromiso de secreto pastoral requerido
              </p>
              <p className="text-sm opacity-90">
                Antes de ver el contenido por primera vez, confirmá el
                compromiso de confidencialidad (queda auditado).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSolicitarAceptarConfidencialidad?.(nota)}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-base font-semibold text-white transition hover:bg-[#004657]"
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            <span>Aceptar y leer</span>
          </button>
        </div>
      ) : contenidoVisible ? (
        <div className="mt-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-3.5 text-base leading-relaxed text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:text-[#F3F2EE]">
          <p className="whitespace-pre-wrap">{nota.contenido}</p>
        </div>
      ) : null}

      {/* Paneles desplegables exclusivos del autor (ACL + Auditoría Ciega) */}
      {nota.esAutor && (errorAcl || mostrarAcl || mostrarAuditoria) ? (
        <div className="mt-4 space-y-4 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]">

          {errorAcl ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
            >
              {errorAcl}
            </div>
          ) : null}

          {/* Panel ACL directo */}
          {mostrarAcl ? (
            <div className="space-y-4 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-5 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
              <div>
                <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Personas con acceso activo
                </h4>
                {accesosActivos.length === 0 ? (
                  <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Solo vos podés leer esta nota actualmente.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {accesosActivos.map((acc) => (
                      <li
                        key={acc.accesoId}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6E3DC] bg-white p-3.5 sm:flex-row sm:items-center dark:border-[#2B2E2C] dark:bg-[#1C1E1D]"
                      >
                        <div>
                          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {acc.destinatarioEmail}
                          </p>
                          <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                            Motivo: {acc.motivo} · Desde{" "}
                            <span className="tabular-nums">
                              {formatearFechaHora(acc.fechaOtorgamiento)}
                            </span>
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={procesandoAcl}
                          onClick={() =>
                            void manejarRevocar(
                              acc.destinatarioUsuarioId,
                              acc.destinatarioEmail
                            )
                          }
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#FDECEC] px-4 text-sm font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] disabled:opacity-50 dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                          <span>Revocar acceso</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <form
                onSubmit={(e) => void manejarCompartir(e)}
                className="space-y-3.5 border-t border-[#E6E3DC] pt-4 dark:border-[#2B2E2C]"
              >
                <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Otorgar acceso individual rápido
                </h4>

                <div>
                  <label
                    htmlFor={`buscar-usr-${nota.notaId}`}
                    className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Buscar usuario autorizado (Pastor/Anciano o Líder/Encargado)
                  </label>
                  <input
                    id={`buscar-usr-${nota.notaId}`}
                    type="search"
                    value={busquedaUsuario}
                    onChange={(e) => setBusquedaUsuario(e.target.value)}
                    placeholder="Escribí para filtrar usuarios activos..."
                    className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                  <select
                    aria-label="Seleccionar usuario activo"
                    value={destinatarioId}
                    onChange={(e) => setDestinatarioId(e.target.value)}
                    className="mt-2 min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <option value="">-- Seleccioná un usuario activo --</option>
                    {usuariosDisponibles.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.email} ({u.rol.replace(/_/g, " ")})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`motivo-acl-${nota.notaId}`}
                    className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
                  >
                    Motivo pastoral (obligatorio) *
                  </label>
                  <input
                    id={`motivo-acl-${nota.notaId}`}
                    type="text"
                    value={motivoCompartir}
                    onChange={(e) => setMotivoCompartir(e.target.value)}
                    placeholder="Ej. Co-consejería matrimonial"
                    className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={procesandoAcl}
                  className="min-h-[48px] rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
                >
                  {procesandoAcl ? "Otorgando acceso..." : "Compartir lectura"}
                </button>
              </form>
            </div>
          ) : null}

          {/* Visor desplegable de Auditoría Ciega */}
          {mostrarAuditoria ? (
            <div className="rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/70 p-5 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
              <h4 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Historial de Accesos (Auditoría Ciega)
              </h4>
              <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Registra quién y cuándo creó, compartió, aceptó, archivó, revocó
                o leyó esta nota sin guardar jamás su contenido.
              </p>

              {cargandoAuditoria ? (
                <p className="mt-3 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                  Cargando auditoría...
                </p>
              ) : errorAuditoria ? (
                <p className="mt-3 text-sm font-semibold text-[#B91C1C] dark:text-[#FCA5A5]">
                  {errorAuditoria}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {auditoria.map((ev) => (
                    <li
                      key={ev.id}
                      className="rounded-xl border border-[#E6E3DC] bg-white px-4 py-2.5 text-sm text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#E5E3DD]"
                    >
                      <span className="font-semibold text-[#005A70] dark:text-[#67C6D4]">
                        {ETIQUETA_EVENTO_AUDITORIA[ev.tipoEvento] ??
                          ev.tipoEvento}
                      </span>{" "}
                      · Por <strong>{ev.actorEmail}</strong>
                      {ev.destinatarioEmail ? (
                        <>
                          {" "}
                          → Destinatario:{" "}
                          <strong>{ev.destinatarioEmail}</strong>
                        </>
                      ) : null}{" "}
                      ·{" "}
                      <span className="tabular-nums">
                        {formatearFechaHora(ev.fecha)}
                      </span>
                      {ev.motivoOperacion ? (
                        <span className="mt-0.5 block text-[#6E6B63] dark:text-[#9E9B93]">
                          Motivo: {ev.motivoOperacion}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      <BottomSheet
        open={editando}
        title="Editar Nota Confidencial"
        subtitle="El contenido actualizado volverá a cifrarse con AES-256-GCM."
        onClose={() => setEditando(false)}
        closeOnBackdropClick={false}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor={`edit-cat-${nota.notaId}`}
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Categoría
            </label>
            <select
              id={`edit-cat-${nota.notaId}`}
              value={editCategoria}
              onChange={(e) =>
                setEditCategoria(e.target.value as CategoriaNotaConfidencialDto)
              }
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              {CATEGORIAS_CONSEJERIA.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.etiqueta}
                </option>
              ))}
            </select>
          </div>

          {procesos.some((p) => p.esAutor) ? (
            <div>
              <label
                htmlFor={`edit-proc-${nota.notaId}`}
                className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Proceso Pastoral (opcional)
              </label>
              <select
                id={`edit-proc-${nota.notaId}`}
                value={editProcesoId}
                onChange={(e) => setEditProcesoId(e.target.value)}
                className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <option value="">Sin proceso asociado</option>
                {procesos
                  .filter((p) => p.esAutor)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.titulo} ({p.estado === "CONCLUIDO" ? "Concluido" : "En curso"})
                    </option>
                  ))}
              </select>
            </div>
          ) : null}

          <div>
            <label
              htmlFor={`edit-titulo-${nota.notaId}`}
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Título resumen (opcional)
            </label>
            <input
              id={`edit-titulo-${nota.notaId}`}
              type="text"
              maxLength={120}
              value={editTitulo}
              onChange={(e) => setEditTitulo(e.target.value)}
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] px-3.5 text-base text-[#1C1B18] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor={`edit-contenido-${nota.notaId}`}
              className="mb-1 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Contenido confidencial *
            </label>
            <textarea
              id={`edit-contenido-${nota.notaId}`}
              rows={5}
              required
              value={editContenido}
              onChange={(e) => setEditContenido(e.target.value)}
              className="w-full rounded-xl border border-[#E6E3DC] bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={guardandoEdit}
              onClick={() => setEditando(false)}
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

      <BottomSheet
        open={confirmandoEliminar}
        title="Eliminar Nota Confidencial"
        subtitle="Esta acción ocultará la nota de tus bandejas y quedará registrada en auditoría ciega."
        onClose={() => setConfirmandoEliminar(false)}
      >
        <div className="space-y-4">
          <p className="text-base text-[#1C1B18] dark:text-[#F3F2EE]">
            ¿Confirmás eliminar la nota{" "}
            <strong>
              {nota.tituloResumen || "de acompañamiento confidencial"}
            </strong>
            ?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={eliminando}
              onClick={() => setConfirmandoEliminar(false)}
              className="min-h-[44px] rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={eliminando}
              onClick={() => void manejarEliminarNota()}
              className="min-h-[44px] rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white hover:bg-[#991B1B] disabled:opacity-60"
            >
              {eliminando ? "Eliminando..." : "Confirmar eliminación"}
            </button>
          </div>
        </div>
      </BottomSheet>
      <ActionBottomSheet
        open={mobileSheetAbierto}
        title={nota.tituloResumen || "Gestionar nota"}
        subtitle={
          nota.personaNombreCompleto
            ? `${nota.personaNombreCompleto}`
            : undefined
        }
        onClose={() => setMobileSheetAbierto(false)}
        actions={
          [
            ...(onSolicitarCompartirIndividual && !nota.archivada
              ? [
                  {
                    id: "share",
                    label: "Compartir",
                    icon: Share2,
                    tone: "accent" as const,
                    onClick: () => onSolicitarCompartirIndividual(nota)
                  }
                ]
              : []),
            {
              id: "acl",
              label: mostrarAcl
                ? "Ocultar Accesos"
                : `Accesos (${accesosActivos.length})`,
              icon: KeyRound,
              onClick: () => setMostrarAcl((prev) => !prev)
            },
            {
              id: "archive",
              label: nota.archivada ? "Desarchivar" : "Archivar",
              icon: nota.archivada ? ArchiveRestore : Archive,
              disabled: archivando,
              onClick: () => void manejarAlternarArchivo()
            },
            {
              id: "audit",
              label: mostrarAuditoria ? "Ocultar Auditoría" : "Ver Auditoría",
              icon: ClipboardList,
              onClick: () => void alternarAuditoria()
            },
            {
              id: "edit",
              label: "Editar",
              icon: Pencil,
              onClick: () => {
                setEditTitulo(nota.tituloResumen ?? "");
                setEditContenido(nota.contenido ?? "");
                setEditCategoria(nota.categoria);
                setEditProcesoId(nota.procesoId ?? "");
                setEditando(true);
              }
            },
            {
              id: "delete",
              label: "Eliminar",
              icon: Trash2,
              tone: "danger" as const,
              onClick: () => setConfirmandoEliminar(true)
            }
          ] satisfies ActionSheetItem[]
        }
      />
    </article>
  );
}
