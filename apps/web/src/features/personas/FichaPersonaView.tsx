"use client";

import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  Lock,
  MessageCircle,
  Users
} from "lucide-react";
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
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando ficha de la persona...
      </div>
    );
  }

  if (error || !persona) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error ?? "No se encontró la persona solicitada."}
        </div>
        <Link
          href="/personas"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white hover:bg-[#004657]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Volver al Directorio</span>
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
    <div className="space-y-5">
      <CelebrationFeedback
        visible={mostrarCelebracion}
        message={mensajeConfirmacion ?? "¡Nueva membresía registrada!"}
        onComplete={() => setMostrarCelebracion(false)}
      />

      <div>
        <Link
          href="/personas"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Volver al Directorio de Personas</span>
        </Link>
      </div>

      {mensajeConfirmacion ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <CheckCircle2 aria-hidden="true" className="h-5 w-5 shrink-0" />
          <span>{mensajeConfirmacion}</span>
        </div>
      ) : null}

      {/* Cabecera de ficha */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                {persona.nombreCompleto}
              </h1>
              <EstadoBadge estado={persona.estado} />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-base text-[#6E6B63] sm:grid-cols-2 dark:text-[#9E9B93]">
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Teléfono:
                </strong>{" "}
                {persona.telefono}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Correo:
                </strong>{" "}
                {persona.email ?? "Sin correo cargado"}
              </p>
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Primera visita:
                </strong>{" "}
                {formatearFecha(persona.fechaVisita)}
              </p>
              <p className="tabular-nums">
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Nacimiento:
                </strong>{" "}
                {formatearFecha(persona.fechaNacimiento)}
                {persona.edad !== null ? ` (${persona.edad} años)` : ""}
              </p>
              {persona.fechaBautismo ? (
                <p className="tabular-nums">
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Fecha de bautismo:
                  </strong>{" "}
                  {formatearFecha(persona.fechaBautismo)}
                </p>
              ) : null}
              {persona.iglesiaOrigen ? (
                <p>
                  <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                    Iglesia de origen:
                  </strong>{" "}
                  {persona.iglesiaOrigen}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:items-end">
            {mostrarBotonPromover ? (
              <button
                type="button"
                onClick={() => setModalAbierto(true)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657]"
              >
                <Award aria-hidden="true" className="h-4 w-4" />
                <span>Promover a Miembro Bautizado</span>
              </button>
            ) : null}

            <a
              href={`https://wa.me/${digitosTelefono}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-5 text-base font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
            >
              <MessageCircle aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
              <span>Contactar por WhatsApp</span>
            </a>
          </div>
        </div>
      </section>

      {/* Pestañas Ficha Operativa vs Consejería Confidencial (RN-06) */}
      {Boolean(usuario?.esAncianoOPastor) || tieneNotasConfidencialesPersona ? (
        <div className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <button
            type="button"
            onClick={() => setTabActiva("operativa")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "operativa"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <ClipboardList aria-hidden="true" className="h-4 w-4" />
            <span>Ficha Operativa (RN-04)</span>
          </button>
          <button
            type="button"
            onClick={() => setTabActiva("consejeria")}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "consejeria"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            <span>Consejería Confidencial (RN-06)</span>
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
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <Users className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Ministerios y Equipos
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Participación actual en áreas de servicio congregacional.
                </p>
              </div>
            </div>

            {persona.asignacionesMinisterio.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Esta persona todavía no tiene asignaciones activas en
                ministerios.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {persona.asignacionesMinisterio.map((asig) => (
                  <div
                    key={asig.ministerioId}
                    className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      {asig.ministerioNombre}
                    </p>
                    <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                      Rol:{" "}
                      <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {asig.rolEnMinisterio === "TITULAR_LIDER"
                          ? "Titular / Líder"
                          : "Servidor de Equipo"}
                      </strong>
                    </p>
                    {asig.esExcepcionAutorizada ? (
                      <span className="mt-2 inline-block rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                        Ingreso por excepción autorizada
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Línea de tiempo operativa RN-04 */}
          <section className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
            <div className="mb-4 flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
              >
                <ClipboardList className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Historial de Seguimiento Operativo
                </h2>
                <p className="text-[13px] text-[#78746C] dark:text-[#9E9B93]">
                  Registro cronológico de visitas, contactos y cambios de etapa
                  (RN-04).
                </p>
              </div>
            </div>

            {persona.seguimientosOperativos.length === 0 ? (
              <p className="text-base text-[#6E6B63] dark:text-[#9E9B93]">
                Aún no hay registros de seguimiento operativo para esta persona.
              </p>
            ) : (
              <ol className="space-y-3 border-l-2 border-[#E6E3DC] pl-5 dark:border-[#2B2E2C]">
                {persona.seguimientosOperativos.map((seg) => (
                  <li
                    key={seg.id}
                    className="rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/60 p-4 dark:border-[#2B2E2C] dark:bg-[#242725]/60"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {ETIQUETA_TIPO_SEGUIMIENTO[seg.tipo] ?? seg.tipo}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          seg.completado
                            ? "bg-[#E6F2F4] text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                            : "bg-[#FEF3E6] text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]"
                        }`}
                      >
                        {seg.completado ? "Completado" : "Pendiente"}
                      </span>
                    </div>
                    <p className="mt-1 text-sm tabular-nums text-[#78746C] dark:text-[#9E9B93]">
                      {formatearFecha(seg.fecha)}
                    </p>
                    <p className="mt-2 text-base text-[#1C1B18] dark:text-[#E5E3DD]">
                      {seg.nota}
                    </p>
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
