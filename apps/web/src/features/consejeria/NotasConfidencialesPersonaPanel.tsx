"use client";

import { CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  NotaConfidencialVisibleDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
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
  const [usuariosActivos, setUsuariosActivos] = useState<
    UsuarioActivoItemDto[]
  >([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [resNotas, resUsuarios] = await Promise.all([
        samiWebApi.consultarNotasConfidencialesPersona(personaId),
        samiWebApi.listarUsuariosActivos()
      ]);
      setNotas(resNotas.notas);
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
            No hay notas confidenciales disponibles para tu usuario sobre{" "}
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
              onActualizada={(msg) => {
                setConfirmacion(msg);
                void cargar();
              }}
            />
          ))}
        </div>
      )}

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
    </div>
  );
}
