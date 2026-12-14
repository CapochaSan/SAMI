"use client";

import { Archive, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  NotaConfidencialVisibleDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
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
      const [resNotas, resUsuarios] = await Promise.all([
        samiWebApi.consultarNotasConfidencialesPersona(personaId),
        samiWebApi.listarUsuariosActivos()
      ]);
      setNotas(resNotas.notas);
      setArchivadasCount(resNotas.archivadasCount ?? 0);
      setNotasArchivadas(resNotas.notasArchivadas ?? []);
      setUsuariosActivos(resUsuarios);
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
    };
  }, [cargar]);

  return (
    <div className="space-y-4">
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
      ) : notas.length === 0 ? (
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
            No hay notas confidenciales activas disponibles para tu usuario sobre{" "}
            {personaNombre}.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {notas.map((nota) => (
            <NotaConfidencialCard
              key={nota.notaId}
              nota={nota}
              usuariosActivos={usuariosActivos}
              mostrarNombrePersona={false}
              onSolicitarCompartirIndividual={(n) => setNotasParaCompartir([n])}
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
