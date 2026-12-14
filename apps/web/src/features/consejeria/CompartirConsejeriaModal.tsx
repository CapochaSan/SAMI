"use client";

import { KeyRound, Search } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  NotaConfidencialVisibleDto,
  RolSistema,
  TipoAlcanceComparticionDto,
  UsuarioActivoItemDto
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { normalizarTextoConsejeria } from "./categoria-consejeria";

export interface CompartirConsejeriaModalProps {
  abierto: boolean;
  notas: NotaConfidencialVisibleDto[];
  usuariosActivos: UsuarioActivoItemDto[];
  autorUsuarioId: string;
  ministerioFiltroId?: string;
  ministerioFiltroNombre?: string;
  onCerrar: () => void;
  onCompartido: (mensaje: string) => void;
}

export function CompartirConsejeriaModal({
  abierto,
  notas,
  usuariosActivos,
  autorUsuarioId,
  ministerioFiltroId,
  ministerioFiltroNombre,
  onCerrar,
  onCompartido
}: CompartirConsejeriaModalProps) {
  const [busqueda, setBusqueda] = useState("");
  const [destinatarioId, setDestinatarioId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [incluirFuturasNotas, setIncluirFuturasNotas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const personasUnicas = useMemo(
    () => [...new Set(notas.map((n) => n.personaId))],
    [notas]
  );
  const esMismaPersona = personasUnicas.length === 1;
  const nombrePersonaUnica = esMismaPersona
    ? (notas[0]?.personaNombreCompleto ?? "la persona")
    : null;

  const tipoAlcance: TipoAlcanceComparticionDto = useMemo(() => {
    if (ministerioFiltroId || personasUnicas.length > 1) return "LOTE_FILTRO";
    if (esMismaPersona && (notas.length > 1 || incluirFuturasNotas)) {
      return "PERSONA";
    }
    return "INDIVIDUAL";
  }, [
    ministerioFiltroId,
    personasUnicas.length,
    esMismaPersona,
    notas.length,
    incluirFuturasNotas
  ]);

  const etiquetaResumen = useMemo(() => {
    const sufijo = `${notas.length} nota${notas.length === 1 ? "" : "s"}`;
    if (ministerioFiltroNombre) {
      return `${ministerioFiltroNombre} (${sufijo})`;
    }
    if (esMismaPersona && nombrePersonaUnica) {
      return `Persona: ${nombrePersonaUnica} (${sufijo})`;
    }
    return `Selección filtrada (${sufijo})`;
  }, [ministerioFiltroNombre, esMismaPersona, nombrePersonaUnica, notas.length]);

  useEffect(() => {
    if (abierto) {
      setBusqueda("");
      setDestinatarioId("");
      setMotivo("");
      setIncluirFuturasNotas(false);
      setError(null);
    }
  }, [abierto]);

  const destinatariosPermitidos = useMemo(() => {
    const q = normalizarTextoConsejeria(busqueda.trim());
    return usuariosActivos.filter((u) => {
      if (u.id === autorUsuarioId) return false;
      if (
        u.rol !== RolSistema.ADMIN_PASTOR &&
        u.rol !== RolSistema.LIDER_MINISTERIO
      ) {
        return false;
      }
      if (!q) return true;
      return (
        normalizarTextoConsejeria(u.email).includes(q) ||
        normalizarTextoConsejeria(u.rol).includes(q)
      );
    });
  }, [usuariosActivos, autorUsuarioId, busqueda]);

  async function manejarSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!destinatarioId) {
      setError("Seleccioná el pastor, anciano o líder destinatario.");
      return;
    }
    if (motivo.trim().length < 3) {
      setError("Indicá un motivo pastoral breve (mínimo 3 caracteres).");
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.compartirLoteNotasConfidenciales({
        notaIds: notas.map((n) => n.notaId),
        destinatarioUsuarioId: destinatarioId,
        tipoAlcance,
        personaId: esMismaPersona ? personasUnicas[0]! : null,
        ministerioId: ministerioFiltroId || null,
        etiquetaResumen,
        incluirFuturasNotas: esMismaPersona && incluirFuturasNotas,
        motivo: motivo.trim()
      });
      onCompartido(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos otorgar el acceso compartido en este momento."
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <BottomSheet
      open={abierto}
      title="Compartir notas confidenciales"
      subtitle={`Alcance: ${etiquetaResumen}. El destinatario verá únicamente estas notas en modo solo lectura y deberá aceptar el secreto pastoral.`}
      onClose={onCerrar}
      closeOnBackdropClick={false}
    >
      <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
          >
            {error}
          </div>
        ) : null}

        <div className="rounded-xl border border-[#B7DDE3] bg-[#E6F2F4] p-3.5 text-sm font-medium text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]">
          <strong>Resumen de compartición:</strong> {etiquetaResumen}. Podrás
          revocar este acceso de inmediato en cualquier momento desde{" "}
          <strong>Compartidas y Accesos</strong>.
        </div>

        <div>
          <label
            htmlFor="compartir-buscar-dest"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Destinatario autorizado (Pastor/Anciano o Líder/Encargado) *
          </label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
            />
            <input
              id="compartir-buscar-dest"
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar usuario por correo..."
              className="min-h-[46px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] pl-10 pr-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <select
            aria-label="Seleccionar destinatario"
            value={destinatarioId}
            onChange={(e) => setDestinatarioId(e.target.value)}
            className="mt-2 min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-white px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
          >
            <option value="">-- Seleccioná un destinatario activo --</option>
            {destinatariosPermitidos.map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} (
                {u.rol === RolSistema.ADMIN_PASTOR
                  ? u.esAncianoOPastor
                    ? "Pastor / Anciano"
                    : "Admin"
                  : "Líder / Encargado"}
                )
              </option>
            ))}
          </select>
        </div>

        {esMismaPersona ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E6E3DC] bg-[#F7F5F0]/80 p-3.5 text-base text-[#1C1B18] dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:text-[#F3F2EE]">
            <input
              type="checkbox"
              checked={incluirFuturasNotas}
              onChange={(e) => setIncluirFuturasNotas(e.target.checked)}
              className="mt-1 h-5 w-5 shrink-0 accent-[#005A70]"
            />
            <span>
              <span className="block font-semibold">
                Incluir futuras notas mías sobre {nombrePersonaUnica}
              </span>
              <span className="block text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Las nuevas notas que crees sobre esta persona también quedarán
                compartidas bajo esta regla hasta que la revoques.
              </span>
            </span>
          </label>
        ) : null}

        <div>
          <label
            htmlFor="compartir-lote-motivo"
            className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
          >
            Motivo pastoral (obligatorio · auditoría ciega RN-06) *
          </label>
          <input
            id="compartir-lote-motivo"
            type="text"
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Traspaso de acompañamiento del ministerio / Co-consejería"
            className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={enviando}
            onClick={onCerrar}
            className="min-h-[48px] rounded-xl bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={enviando || notas.length === 0}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-6 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
          >
            <KeyRound aria-hidden="true" className="h-4 w-4" />
            <span>
              {enviando
                ? "Compartiendo..."
                : `Compartir (${notas.length})`}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
