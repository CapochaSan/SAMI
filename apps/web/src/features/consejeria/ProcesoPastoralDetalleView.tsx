"use client";

import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Share2,
  X
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CelulaResumenDto,
  MinisterioWebItemDto,
  NotaConfidencialVisibleDto,
  PersonaListaItemDto,
  ProcesoPastoralResumenDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { PaginationBar } from "../../shared/ui/PaginationBar";
import { useAuth } from "../auth/AuthContext";
import { CompartirConsejeriaModal } from "./CompartirConsejeriaModal";
import { CompromisoConfidencialidadModal } from "./CompromisoConfidencialidadModal";
import { NotaConfidencialCard } from "./NotaConfidencialCard";
import { NuevaNotaConfidencialModal } from "./NuevaNotaConfidencialModal";
import { ProcesoPastoralModal } from "./ProcesoPastoralModal";

function formatearFechaHoraCorta(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function ProcesoPastoralDetalleView({
  procesoId
}: {
  procesoId: string;
}) {
  const { usuario } = useAuth();
  const puedeCrear = Boolean(usuario?.esAncianoOPastor);

  const [proceso, setProceso] = useState<ProcesoPastoralResumenDto | null>(
    null
  );
  const [procesos, setProcesos] = useState<ProcesoPastoralResumenDto[]>([]);
  const [notasProceso, setNotasProceso] = useState<
    NotaConfidencialVisibleDto[]
  >([]);
  const [personas, setPersonas] = useState<PersonaListaItemDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [celulas, setCelulas] = useState<CelulaResumenDto[]>([]);
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [cargando, setCargando] = useState(true);
  const [reabriendo, setReabriendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);

  const [modalNuevaNota, setModalNuevaNota] = useState(false);
  const [procesoModalState, setProcesoModalState] = useState<{
    abierto: boolean;
    modo: "editar" | "concluir" | "compartir";
  }>({ abierto: false, modo: "editar" });
  const [notasParaCompartir, setNotasParaCompartir] = useState<
    NotaConfidencialVisibleDto[] | null
  >(null);
  const [compromisoPendiente, setCompromisoPendiente] = useState<{
    reglaComparticionId?: string | null;
    accesoId?: string | null;
    etiqueta?: string;
  } | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [
        proc,
        resNotas,
        resProcesos,
        resPersonas,
        resMinisterios,
        resCelulas,
        resUsuarios
      ] = await Promise.all([
        samiWebApi.obtenerProcesoPastoral(procesoId),
        samiWebApi.listarMisNotasConfidenciales(),
        samiWebApi.listarProcesosPastorales().catch(() => []),
        samiWebApi.listarPersonas().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarCelulas().catch(() => ({ total: 0, items: [] })),
        samiWebApi.listarUsuariosActivos().catch(() => [])
      ]);

      setProceso(proc);
      setProcesos(resProcesos);
      const todas = [
        ...(resNotas.misNotas ?? []),
        ...(resNotas.compartidasConmigo ?? [])
      ]
        .filter((n) => n.procesoId === procesoId)
        .sort(
          (a, b) =>
            new Date(b.fechaCreacion).getTime() -
            new Date(a.fechaCreacion).getTime()
        );
      setNotasProceso(todas);
      setPersonas(resPersonas.items);
      setMinisterios(resMinisterios.items);
      setCelulas(resCelulas.items);
      setUsuariosActivos(resUsuarios);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el proceso pastoral solicitado."
      );
    } finally {
      setCargando(false);
    }
  }, [procesoId]);

  useEffect(() => {
    void cargar();
    return () => {
      setProceso(null);
      setProcesos([]);
      setNotasProceso([]);
    };
  }, [cargar]);

  const notasPaginadas = useMemo(() => {
    const start = (page - 1) * pageSize;
    return notasProceso.slice(start, start + pageSize);
  }, [notasProceso, page, pageSize]);

  async function manejarReabrir() {
    if (!proceso) return;
    setReabriendo(true);
    setError(null);
    try {
      const res = await samiWebApi.reabrirProcesoPastoral(proceso.id);
      setConfirmacion(res.mensaje);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos reabrir el proceso."
      );
    } finally {
      setReabriendo(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/consejeria?tab=procesos"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Procesos</span>
        </Link>
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <span className="flex items-center gap-2.5">
            <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
            <span>{confirmacion}</span>
          </span>
          <button
            type="button"
            onClick={() => setConfirmacion(null)}
            aria-label="Cerrar aviso"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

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
          Descifrando proceso pastoral...
        </div>
      ) : !proceso ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-lg font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No encontramos este proceso pastoral
          </p>
        </div>
      ) : (
        <>
          {/* Encabezado completo del Proceso */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac sm:p-6 dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-semibold ${
                      proceso.estado === "CONCLUIDO"
                        ? "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#242725] dark:text-[#9E9B93]"
                        : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    }`}
                  >
                    {proceso.estado === "CONCLUIDO" ? "Concluido" : "En curso"}
                  </span>
                  <span
                    title="Cifrado AES-256-GCM activo · Sin caché local ni modo offline (RN-06)"
                    className="inline-flex cursor-help items-center gap-1 rounded-full border border-[#E6E3DC] bg-[#F7F5F0] px-2.5 py-0.5 text-xs font-medium text-[#6E6B63] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#9E9B93]"
                  >
                    <Lock className="h-3 w-3 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Cifrado RN-06</span>
                  </span>
                </div>

                <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                  <FolderKanban
                    className="h-6 w-6 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                    aria-hidden="true"
                  />
                  <span>{proceso.titulo}</span>
                </h1>

                {/* Participantes con enlace a su ficha */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                    Participantes:
                  </span>
                  {proceso.participantes.map((part) => (
                    <Link
                      key={part.personaId}
                      href={`/personas/${part.personaId}`}
                      className="inline-flex items-center rounded-full bg-[#E6F2F4] px-3 py-1 text-xs font-semibold text-[#005A70] transition hover:bg-[#D4EAEF] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                    >
                      {part.nombreCompleto}
                    </Link>
                  ))}
                </div>

                {/* Fechas opcionales */}
                {(proceso.fechaInicio ||
                  proceso.fechaFin ||
                  proceso.fechaConclusion) ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                    {proceso.fechaInicio ? (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Inicio: {formatearFechaHoraCorta(proceso.fechaInicio)}
                      </span>
                    ) : null}
                    {proceso.fechaFin ? (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Fin: {formatearFechaHoraCorta(proceso.fechaFin)}
                      </span>
                    ) : null}
                    {proceso.fechaConclusion ? (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        Concluido el{" "}
                        {formatearFechaHoraCorta(proceso.fechaConclusion)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {proceso.esAutor ? (
                <div className="flex flex-wrap items-center gap-2">
                  {puedeCrear && proceso.estado === "EN_CURSO" ? (
                    <button
                      type="button"
                      onClick={() => setModalNuevaNota(true)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Nueva nota</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() =>
                      setProcesoModalState({ abierto: true, modo: "editar" })
                    }
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                    <span>Editar</span>
                  </button>

                  {notasProceso.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setProcesoModalState({
                          abierto: true,
                          modo: "compartir"
                        })
                      }
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E6E3DC] bg-white px-3.5 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                    >
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      <span>Compartir</span>
                    </button>
                  ) : null}

                  {proceso.estado === "EN_CURSO" ? (
                    <button
                      type="button"
                      onClick={() =>
                        setProcesoModalState({
                          abierto: true,
                          modo: "concluir"
                        })
                      }
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#005A70] bg-white px-3.5 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/60 dark:border-[#67C6D4] dark:bg-transparent dark:text-[#67C6D4]"
                    >
                      <span>Concluir</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={reabriendo}
                      onClick={() => void manejarReabrir()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#005A70] bg-white px-3.5 text-sm font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/60 disabled:opacity-60 dark:border-[#67C6D4] dark:bg-transparent dark:text-[#67C6D4]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>{reabriendo ? "Reabriendo..." : "Reabrir"}</span>
                    </button>
                  )}
                </div>
              ) : null}
            </div>

            {proceso.conclusion ? (
              <div className="mt-4 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6E6B63] dark:text-[#9E9B93]">
                  Conclusión pastoral
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[#1C1B18] dark:text-[#F3F2EE]">
                  {proceso.conclusion}
                </p>
              </div>
            ) : null}
          </section>

          {/* Listado paginado de notas del proceso */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Notas del proceso ({notasProceso.length})
              </h2>
            </div>

            {notasProceso.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-10 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Este proceso todavía no tiene notas registradas
                </p>
                {puedeCrear && proceso.esAutor && proceso.estado === "EN_CURSO" ? (
                  <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                    Usá «+ Nueva nota» para registrar la primera nota asociada a
                    todos los participantes.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-4">
                {notasPaginadas.map((nota) => (
                  <NotaConfidencialCard
                    key={nota.notaId}
                    nota={nota}
                    usuariosActivos={usuariosActivos}
                    procesos={procesos}
                    mostrarNombrePersona
                    onSolicitarCompartirIndividual={(n) =>
                      setNotasParaCompartir([n])
                    }
                    onSolicitarAceptarConfidencialidad={(n) =>
                      setCompromisoPendiente({
                        reglaComparticionId: n.reglaComparticionId,
                        accesoId: n.accesoIdDestinatario,
                        etiqueta: n.autorNombre
                          ? `Compartida por ${n.autorNombre}`
                          : undefined
                      })
                    }
                    onActualizada={(msg) => {
                      setConfirmacion(msg);
                      void cargar();
                    }}
                  />
                ))}

                <PaginationBar
                  page={page}
                  pageSize={pageSize}
                  totalItems={notasProceso.length}
                  pageSizeOptions={[10, 20]}
                  itemLabel="notas"
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size);
                    setPage(1);
                  }}
                />
              </div>
            )}
          </section>

          <NuevaNotaConfidencialModal
            abierto={modalNuevaNota}
            personas={personas}
            ministerios={ministerios}
            celulas={celulas}
            procesos={procesos}
            initialProcesoId={proceso.id}
            onCerrar={() => setModalNuevaNota(false)}
            onCreada={(msg) => {
              setModalNuevaNota(false);
              setConfirmacion(msg);
              void cargar();
            }}
          />

          <ProcesoPastoralModal
            abierto={procesoModalState.abierto}
            modo={procesoModalState.modo}
            proceso={proceso}
            personas={personas}
            ministerios={ministerios}
            celulas={celulas}
            usuariosActivos={usuariosActivos}
            usuarioActualId={usuario?.id}
            onCerrar={() =>
              setProcesoModalState({ abierto: false, modo: "editar" })
            }
            onGuardado={(msg) => {
              setProcesoModalState({ abierto: false, modo: "editar" });
              setConfirmacion(msg);
              void cargar();
            }}
          />

          {usuario ? (
            <CompartirConsejeriaModal
              abierto={Boolean(
                notasParaCompartir && notasParaCompartir.length > 0
              )}
              notas={notasParaCompartir ?? []}
              usuariosActivos={usuariosActivos}
              autorUsuarioId={usuario.id}
              onCerrar={() => setNotasParaCompartir(null)}
              onCompartido={(msg) => {
                setNotasParaCompartir(null);
                setConfirmacion(msg);
                void cargar();
              }}
            />
          ) : null}

          <CompromisoConfidencialidadModal
            abierto={Boolean(compromisoPendiente)}
            reglaComparticionId={compromisoPendiente?.reglaComparticionId}
            accesoId={compromisoPendiente?.accesoId}
            etiquetaContexto={compromisoPendiente?.etiqueta}
            onCerrar={() => setCompromisoPendiente(null)}
            onAceptado={(msg) => {
              setCompromisoPendiente(null);
              setConfirmacion(msg);
              void cargar();
            }}
          />
        </>
      )}
    </div>
  );
}
