"use client";

import {
  Archive,
  ArrowRight,
  CheckCircle2,
  FolderKanban,
  Lock,
  ShieldCheck
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  NotaConfidencialVisibleDto,
  ProcesoPastoralResumenDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
import { PastoralVaultHeaderIllustration } from "../../shared/ui/EditorialIllustrations";
import { CompartirConsejeriaModal } from "./CompartirConsejeriaModal";
import { CompromisoConfidencialidadModal } from "./CompromisoConfidencialidadModal";
import { NotaConfidencialCard } from "./NotaConfidencialCard";
import { NuevaNotaConfidencialModal } from "./NuevaNotaConfidencialModal";

export interface NotasConfidencialesPersonaPanelProps {
  personaId: string;
  personaNombre: string;
}

export function NotasConfidencialesPersonaPanel({
  personaId,
  personaNombre
}: NotasConfidencialesPersonaPanelProps) {
  const { usuario } = useAuth();
  const puedeCrear = Boolean(usuario?.esAncianoOPastor);

  // Solo en memoria React (nunca en storage persistente)
  const [notas, setNotas] = useState<NotaConfidencialVisibleDto[]>([]);
  const [notasArchivadas, setNotasArchivadas] = useState<
    NotaConfidencialVisibleDto[]
  >([]);
  const [procesos, setProcesos] = useState<ProcesoPastoralResumenDto[]>([]);
  const [archivadasCount, setArchivadasCount] = useState(0);
  const [mostrandoArchivadas, setMostrandoArchivadas] = useState(false);

  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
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
      const [resNotas, resUsuarios, resProcesos] = await Promise.all([
        samiWebApi.consultarNotasConfidencialesPersona(personaId),
        samiWebApi.listarUsuariosActivos(),
        samiWebApi.listarProcesosPastorales().catch(() => [])
      ]);
      setNotas(resNotas.notas);
      setArchivadasCount(resNotas.archivadasCount ?? 0);
      setNotasArchivadas(resNotas.notasArchivadas ?? []);
      setUsuariosActivos(resUsuarios);
      setProcesos(resProcesos);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos consultar las notas confidenciales de esta persona."
      );
    } finally {
      setCargando(false);
    }
  }, [personaId]);

  useEffect(() => {
    void cargar();
    return () => {
      setNotas([]);
      setNotasArchivadas([]);
      setProcesos([]);
    };
  }, [cargar]);

  const procesosPersona = useMemo(
    () =>
      procesos.filter((p) =>
        p.participantes.some((x) => x.personaId === personaId)
      ),
    [procesos, personaId]
  );

  return (
    <div className="space-y-4">
      <PastoralVaultHeaderIllustration
        title="Carpeta Confidencial · RN-06"
        subtitle={`Expediente reservado de ${personaNombre}`}
      />
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] px-5 py-3.5 dark:border-[#1E4B55] dark:bg-[#0F2A30]"
      >
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-[#005A70] dark:text-[#7DD3DF]">
          <ShieldCheck aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>
            Cifrado de extremo a reposo activo (Solo vos y tus autorizados
            pueden leer esto)
          </span>
        </p>

        {puedeCrear ? (
          <button
            type="button"
            onClick={() => setModalAbierto(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            <span>Nueva Nota Confidencial</span>
          </button>
        ) : null}
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{confirmacion}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-6 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
          Consultando bóveda confidencial...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Bloque 1: Procesos Pastorales de esta persona */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                <FolderKanban
                  className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>Procesos Pastorales ({procesosPersona.length})</span>
              </h3>
            </div>

            {procesosPersona.length === 0 ? (
              <p className="text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                {personaNombre} no participa en procesos pastorales visibles en
                este momento.
              </p>
            ) : (
              <div className="space-y-2.5">
                {procesosPersona.map((proc) => (
                  <Link
                    key={proc.id}
                    href={`/consejeria/procesos/${proc.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 px-4 py-3 transition hover:border-[#005A70]/40 hover:bg-[#E6F2F4]/40 dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:hover:bg-[#005A70]/20"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                          {proc.titulo}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            proc.estado === "CONCLUIDO"
                              ? "bg-[#EFECE6] text-[#6E6B63] dark:bg-[#1C1E1D] dark:text-[#9E9B93]"
                              : "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                          }`}
                        >
                          {proc.estado === "CONCLUIDO" ? "Concluido" : "En curso"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {proc.participantes.map((x) => x.nombreCompleto).join(", ")} ·{" "}
                        {proc.totalNotas} nota(s)
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#005A70] dark:text-[#67C6D4]"
                      aria-hidden="true"
                    />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Bloque 2: Notas de Consejería (individuales + de procesos) */}
          <section className="space-y-3">
            <h3 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Notas de Consejería ({notas.length})
            </h3>
            {notas.length === 0 ? (
              <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  No hay notas confidenciales activas disponibles para tu
                  usuario sobre {personaNombre}.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {notas.map((nota) => (
                  <NotaConfidencialCard
                    key={nota.notaId}
                    nota={nota}
                    usuariosActivos={usuariosActivos}
                    procesos={procesos}
                    mostrarNombrePersona={Boolean(nota.procesoId)}
                    onSolicitarCompartirIndividual={(n) =>
                      setNotasParaCompartir([n])
                    }
                    onSolicitarAceptarConfidencialidad={(n) =>
                      setCompromisoPendiente({
                        reglaComparticionId: n.reglaComparticionId,
                        accesoId: n.accesoIdDestinatario,
                        etiqueta: n.autorEmail
                          ? `Compartida por ${n.autorEmail}`
                          : undefined
                      })
                    }
                    onActualizada={(msg) => {
                      setConfirmacion(msg);
                      void cargar();
                    }}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Acceso discreto a notas archivadas propias solo si existen */}
      {archivadasCount > 0 ? (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setMostrandoArchivadas((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 text-sm font-semibold text-[#57534E] transition hover:bg-[#EFECE6] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#C8C4BC]"
          >
            <Archive aria-hidden="true" className="h-4 w-4" />
            <span>
              {mostrandoArchivadas
                ? `Ocultar notas archivadas (${archivadasCount})`
                : `Ver ${archivadasCount} nota${archivadasCount === 1 ? "" : "s"} archivada${archivadasCount === 1 ? "" : "s"}`}
            </span>
          </button>

          {mostrandoArchivadas ? (
            <div className="mt-3 space-y-3 border-t border-[#E6E3DC] pt-4 dark:border-[#2B2E2C]">
              {notasArchivadas.map((nota) => (
                <NotaConfidencialCard
                  key={nota.notaId}
                  nota={nota}
                  usuariosActivos={usuariosActivos}
                  mostrarNombrePersona={false}
                  onActualizada={(msg) => {
                    setConfirmacion(msg);
                    void cargar();
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <NuevaNotaConfidencialModal
        abierto={modalAbierto}
        personas={[]}
        procesos={procesos}
        personaFijaId={personaId}
        personaFijaNombre={personaNombre}
        onCerrar={() => setModalAbierto(false)}
        onCreada={(msg) => {
          setModalAbierto(false);
          setConfirmacion(msg);
          void cargar();
        }}
      />

      {usuario ? (
        <CompartirConsejeriaModal
          abierto={Boolean(notasParaCompartir && notasParaCompartir.length > 0)}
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
    </div>
  );
}
