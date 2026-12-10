"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  PersonaDetalleDto,
  PromoverAMiembroOutput,
  RolSistema
} from "../../shared/contracts";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge } from "./estado-badge";
import { PromoverMiembroModal } from "./PromoverMiembroModal";

const ETIQUETA_TIPO_SEGUIMIENTO: Record<string, string> = {
  SEGUIMIENTO_INICIAL: "Seguimiento inicial de bienvenida",
  REINGRESO_VISITA: "Nueva visita / reingreso",
  CAMBIO_ESTADO: "Cambio de etapa espiritual",
  ASIGNACION_MINISTERIO: "Asignación a ministerio",
  CONTACTO_PASTORAL: "Contacto pastoral operativo",
  REACTIVACION: "Reactivación pastoral"
};

function formatearFecha(iso: string | null): string {
  if (!iso) return "No registrada";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "No registrada";
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

export function FichaPersonaView({ personaId }: { personaId: string }) {
  const { usuario } = useAuth();
  const [persona, setPersona] = useState<PersonaDetalleDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [mensajeConfirmacion, setMensajeConfirmacion] = useState<string | null>(
    null
  );

  const cargarDetalle = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await samiWebApi.obtenerPersonaDetalle(personaId);
      setPersona(data);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar la ficha de esta persona."
      );
    } finally {
      setCargando(false);
    }
  }, [personaId]);

  useEffect(() => {
    void cargarDetalle();
  }, [cargarDetalle]);

  function manejarPromocionExitosa(resultado: PromoverAMiembroOutput) {
    setModalAbierto(false);
    setMensajeConfirmacion(
      `¡Membresía registrada! ${resultado.nombreCompleto} ahora figura como Miembro Bautizado.`
    );
    void cargarDetalle();
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-600">
        Cargando ficha de la persona...
      </div>
    );
  }

  if (error || !persona) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-6 text-lg font-semibold text-red-900"
        >
          {error ?? "No se encontró la persona solicitada."}
        </div>
        <Link
          href="/personas"
          className="inline-flex min-h-[48px] items-center rounded-xl bg-brand-petrol px-5 text-base font-bold text-white"
        >
          ← Volver al Directorio
        </Link>
      </div>
    );
  }

  const rolPuedePromover =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const estadoPermitePromocion =
    persona.estado !== "MIEMBRO_BAUTIZADO" &&
    persona.estado !== "LIDER_ACTIVO" &&
    persona.estado !== "INACTIVO";

  const mostrarBotonPromover = rolPuedePromover && estadoPermitePromocion;

  const digitosTelefono = persona.telefono.replace(/\D/g, "");

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/personas"
          className="inline-flex min-h-[44px] items-center gap-2 text-base font-bold text-brand-petrol hover:underline"
        >
          <span>←</span>
          <span>Volver al Directorio de Personas</span>
        </Link>
      </div>

      {mensajeConfirmacion ? (
        <div
          role="status"
          className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-5 text-lg font-bold text-emerald-900"
        >
          ✓ {mensajeConfirmacion}
        </div>
      ) : null}

      {/* Cabecera de ficha */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">
                {persona.nombreCompleto}
              </h1>
              <EstadoBadge estado={persona.estado} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-base text-slate-700 sm:grid-cols-2">
              <p>
                <strong className="text-[#0F172A]">Teléfono:</strong>{" "}
                {persona.telefono}
              </p>
              <p>
                <strong className="text-[#0F172A]">Correo:</strong>{" "}
                {persona.email ?? "Sin correo cargado"}
              </p>
              <p>
                <strong className="text-[#0F172A]">Primera visita:</strong>{" "}
                {formatearFecha(persona.fechaVisita)}
              </p>
              <p>
                <strong className="text-[#0F172A]">Nacimiento:</strong>{" "}
                {formatearFecha(persona.fechaNacimiento)}
                {persona.edad !== null ? ` (${persona.edad} años)` : ""}
              </p>
              {persona.fechaBautismo ? (
                <p>
                  <strong className="text-[#0F172A]">Fecha de bautismo:</strong>{" "}
                  {formatearFecha(persona.fechaBautismo)}
                </p>
              ) : null}
              {persona.iglesiaOrigen ? (
                <p>
                  <strong className="text-[#0F172A]">Iglesia de origen:</strong>{" "}
                  {persona.iglesiaOrigen}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:items-end">
            {mostrarBotonPromover ? (
              <button
                type="button"
                onClick={() => setModalAbierto(true)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white shadow-sm transition hover:bg-brand-petrol-dark"
              >
                <span aria-hidden="true">★</span>
                <span>Promover a Miembro Bautizado</span>
              </button>
            ) : null}

            <a
              href={`https://wa.me/${digitosTelefono}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-emerald-700 bg-white px-5 text-base font-bold text-emerald-800 transition hover:bg-emerald-50"
            >
              <span aria-hidden="true">💬</span>
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      {/* Asignaciones a Ministerios */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-[#0F172A]">
          Ministerios y Equipos
        </h2>

        {persona.asignacionesMinisterio.length === 0 ? (
          <p className="text-base text-slate-600">
            Esta persona todavía no tiene asignaciones activas en ministerios.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {persona.asignacionesMinisterio.map((asig) => (
              <div
                key={asig.ministerioId}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <p className="text-lg font-bold text-[#0F172A]">
                  {asig.ministerioNombre}
                </p>
                <p className="mt-1 text-base text-slate-700">
                  Rol:{" "}
                  <strong>
                    {asig.rolEnMinisterio === "TITULAR_LIDER"
                      ? "Titular / Líder"
                      : "Servidor de Equipo"}
                  </strong>
                </p>
                {asig.esExcepcionAutorizada ? (
                  <span className="mt-2 inline-block rounded-full bg-brand-amber/20 px-3 py-0.5 text-sm font-bold text-amber-900">
                    Ingreso por excepción autorizada
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Línea de tiempo operativa RN-04 */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold text-[#0F172A]">
          Historial de Seguimiento Operativo
        </h2>

        {persona.seguimientosOperativos.length === 0 ? (
          <p className="text-base text-slate-600">
            Aún no hay registros de seguimiento operativo para esta persona.
          </p>
        ) : (
          <ol className="space-y-4 border-l-2 border-brand-teal pl-5">
            {persona.seguimientosOperativos.map((seg) => (
              <li
                key={seg.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-bold text-[#0F172A]">
                    {ETIQUETA_TIPO_SEGUIMIENTO[seg.tipo] ?? seg.tipo}
                  </span>
                  <span
                    className={`rounded-full px-3 py-0.5 text-sm font-bold ${
                      seg.completado
                        ? "bg-emerald-100 text-emerald-900"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {seg.completado ? "Completado" : "Pendiente"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-slate-500">
                  {formatearFecha(seg.fecha)}
                </p>
                <p className="mt-2 text-base text-slate-800">{seg.nota}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <PromoverMiembroModal
        abierto={modalAbierto}
        personaId={persona.id}
        personaNombre={persona.nombreCompleto}
        onCerrar={() => setModalAbierto(false)}
        onExito={manejarPromocionExitosa}
      />
    </div>
  );
}
