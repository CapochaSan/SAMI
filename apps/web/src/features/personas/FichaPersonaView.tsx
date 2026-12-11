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
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";
import { useAuth } from "../auth/AuthContext";
import { registrarPersonaReciente } from "../busqueda/recientes-storage";
import { NotasConfidencialesPersonaPanel } from "../consejeria/NotasConfidencialesPersonaPanel";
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
  const [mostrarCelebracion, setMostrarCelebracion] = useState(false);
  const [tabActiva, setTabActiva] = useState<"operativa" | "consejeria">(
    "operativa"
  );
  const [tieneNotasConfidencialesPersona, setTieneNotasConfidencialesPersona] =
    useState(false);

  const cargarDetalle = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await samiWebApi.obtenerPersonaDetalle(personaId);
      setPersona(data);
      registrarPersonaReciente({
        id: data.id,
        nombreCompleto: data.nombreCompleto,
        telefono: data.telefono,
        estado: data.estado
      });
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

  useEffect(() => {
    if (!usuario || usuario.esAncianoOPastor) return;
    let activo = true;
    async function chequearAccesoConfidencial() {
      try {
        const res = await samiWebApi.consultarNotasConfidencialesPersona(
          personaId
        );
        if (activo) {
          setTieneNotasConfidencialesPersona(res.notas.length > 0);
        }
      } catch {
        if (activo) setTieneNotasConfidencialesPersona(false);
      }
    }
    void chequearAccesoConfidencial();
    return () => {
      activo = false;
    };
  }, [usuario, personaId]);

  function manejarPromocionExitosa(resultado: PromoverAMiembroOutput) {
    setModalAbierto(false);
    setMensajeConfirmacion(
      `¡Membresía registrada! ${resultado.nombreCompleto} ahora figura como Miembro Bautizado.`
    );
    setMostrarCelebracion(true);
    void cargarDetalle();
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-lg font-semibold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300">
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
      <CelebrationFeedback
        visible={mostrarCelebracion}
        message={mensajeConfirmacion ?? "¡Nueva membresía registrada!"}
        onComplete={() => setMostrarCelebracion(false)}
      />

      <div>
        <Link
          href="/personas"
          className="inline-flex min-h-[44px] items-center gap-2 text-base font-bold text-brand-petrol hover:underline dark:text-brand-teal"
        >
          <span>←</span>
          <span>Volver al Directorio de Personas</span>
        </Link>
      </div>

      {mensajeConfirmacion ? (
        <div
          role="status"
          className="rounded-2xl border-2 border-emerald-600 bg-emerald-50 p-5 text-lg font-bold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          ✓ {mensajeConfirmacion}
        </div>
      ) : null}

      {/* Cabecera de ficha */}
      <section className="rounded-2xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
                {persona.nombreCompleto}
              </h1>
              <EstadoBadge estado={persona.estado} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-base text-[#57534E] dark:text-stone-300 sm:grid-cols-2">
              <p>
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">Teléfono:</strong>{" "}
                {persona.telefono}
              </p>
              <p>
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">Correo:</strong>{" "}
                {persona.email ?? "Sin correo cargado"}
              </p>
              <p>
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">Primera visita:</strong>{" "}
                {formatearFecha(persona.fechaVisita)}
              </p>
              <p>
                <strong className="text-[#18181B] dark:text-[#F4F4F5]">Nacimiento:</strong>{" "}
                {formatearFecha(persona.fechaNacimiento)}
                {persona.edad !== null ? ` (${persona.edad} años)` : ""}
              </p>
              {persona.fechaBautismo ? (
                <p>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Fecha de bautismo:</strong>{" "}
                  {formatearFecha(persona.fechaBautismo)}
                </p>
              ) : null}
              {persona.iglesiaOrigen ? (
                <p>
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">Iglesia de origen:</strong>{" "}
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
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
              >
                <span aria-hidden="true">★</span>
                <span>Promover a Miembro Bautizado</span>
              </button>
            ) : null}

            <a
              href={`https://wa.me/${digitosTelefono}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-[1.5px] border-emerald-700 bg-white px-5 text-base font-bold text-emerald-800 transition hover:bg-emerald-50 dark:bg-[#141615] dark:text-emerald-300 dark:hover:bg-emerald-950/30"
            >
              <span aria-hidden="true">💬</span>
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      {/* Pestañas Ficha Operativa vs Consejería Confidencial (RN-06) */}
      {Boolean(usuario?.esAncianoOPastor) || tieneNotasConfidencialesPersona ? (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setTabActiva("operativa")}
            className={`min-h-[48px] rounded-xl border-[1.5px] px-5 text-base font-bold transition ${
              tabActiva === "operativa"
                ? "border-brand-petrol bg-brand-petrol text-white"
                : "border-[#E7E5E0] bg-white text-[#18181B] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5]"
            }`}
          >
            Ficha Operativa (RN-04)
          </button>
          <button
            type="button"
            onClick={() => setTabActiva("consejeria")}
            className={`min-h-[48px] rounded-xl border-[1.5px] px-5 text-base font-bold transition ${
              tabActiva === "consejeria"
                ? "border-brand-petrol bg-brand-petrol text-white"
                : "border-[#E7E5E0] bg-white text-[#18181B] hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-[#F4F4F5]"
            }`}
          >
            🔒 Consejería Confidencial (RN-06)
          </button>
        </div>
      ) : null}

      {tabActiva === "consejeria" ? (
        <NotasConfidencialesPersonaPanel
          personaId={persona.id}
          personaNombre={persona.nombreCompleto}
        />
      ) : (
        <>
      {/* Asignaciones a Ministerios */}
      <section className="rounded-2xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <h2 className="mb-4 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
          Ministerios y Equipos
        </h2>

        {persona.asignacionesMinisterio.length === 0 ? (
          <p className="text-base text-[#57534E] dark:text-stone-300">
            Esta persona todavía no tiene asignaciones activas en ministerios.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {persona.asignacionesMinisterio.map((asig) => (
              <div
                key={asig.ministerioId}
                className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]"
              >
                <p className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                  {asig.ministerioNombre}
                </p>
                <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                  Rol:{" "}
                  <strong className="text-[#18181B] dark:text-[#F4F4F5]">
                    {asig.rolEnMinisterio === "TITULAR_LIDER"
                      ? "Titular / Líder"
                      : "Servidor de Equipo"}
                  </strong>
                </p>
                {asig.esExcepcionAutorizada ? (
                  <span className="mt-2 inline-block rounded-full bg-brand-amber/20 px-3 py-0.5 text-sm font-bold text-amber-900 dark:text-amber-300">
                    Ingreso por excepción autorizada
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Línea de tiempo operativa RN-04 */}
      <section className="rounded-2xl border border-[#E7E5E0] bg-white p-6 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <h2 className="mb-4 text-2xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
          Historial de Seguimiento Operativo
        </h2>

        {persona.seguimientosOperativos.length === 0 ? (
          <p className="text-base text-[#57534E] dark:text-stone-300">
            Aún no hay registros de seguimiento operativo para esta persona.
          </p>
        ) : (
          <ol className="space-y-4 border-l-2 border-brand-teal pl-5">
            {persona.seguimientosOperativos.map((seg) => (
              <li
                key={seg.id}
                className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-bold text-[#18181B] dark:text-[#F4F4F5]">
                    {ETIQUETA_TIPO_SEGUIMIENTO[seg.tipo] ?? seg.tipo}
                  </span>
                  <span
                    className={`rounded-full px-3 py-0.5 text-sm font-bold ${
                      seg.completado
                        ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                    }`}
                  >
                    {seg.completado ? "Completado" : "Pendiente"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#57534E] dark:text-stone-400">
                  {formatearFecha(seg.fecha)}
                </p>
                <p className="mt-2 text-base text-[#18181B] dark:text-stone-200">{seg.nota}</p>
              </li>
            ))}
          </ol>
        )}
      </section>
        </>
      )}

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
