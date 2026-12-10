"use client";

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
    <div className="space-y-5">
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-petrol/30 bg-brand-petrol/10 px-5 py-4"
      >
        <p className="text-base font-bold text-brand-petrol">
          🛡️ Cifrado de extremo a reposo activo (Solo vos y tus autorizados
          pueden leer esto)
        </p>

        {puedeCrear ? (
          <button
            type="button"
            onClick={() => setModalAbierto(true)}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white hover:bg-brand-petrol-dark"
          >
            <span aria-hidden="true">🔒</span>
            <span>Nueva Nota Confidencial</span>
          </button>
        ) : null}
      </div>

      {confirmacion ? (
        <div
          role="status"
          className="rounded-xl border-2 border-emerald-600 bg-emerald-50 p-4 text-base font-bold text-emerald-900"
        >
          ✓ {confirmacion}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-4 text-base font-semibold text-red-900"
        >
          {error}
        </div>
      ) : null}

      {cargando ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-base font-semibold text-slate-600">
          Consultando bóveda confidencial...
        </div>
      ) : notas.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center">
          <p className="text-lg font-bold text-[#0F172A]">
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
