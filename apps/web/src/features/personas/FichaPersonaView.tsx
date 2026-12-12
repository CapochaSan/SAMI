"use client";

import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bell,
  BellOff,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Link2,
  Lock,
  MessageCircle,
  Pencil,
  Trash2,
  Unlink,
  Users
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  EliminarPersonaPorErrorSchema,
  PersonaDetalleDto,
  PromoverAMiembroOutput,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { CelebrationFeedback } from "../../shared/ui/CelebrationFeedback";
import { useAuth } from "../auth/AuthContext";
import { registrarPersonaReciente } from "../busqueda/recientes-storage";
import { NotasConfidencialesPersonaPanel } from "../consejeria/NotasConfidencialesPersonaPanel";
import { EditarPersonaModal } from "./EditarPersonaModal";
import { EstadoBadge } from "./estado-badge";
import { GrupoFamiliarCard } from "./GrupoFamiliarCard";
import { PromoverMiembroModal } from "./PromoverMiembroModal";

const ETIQUETA_TIPO_SEGUIMIENTO: Record<string, string> = {
  SEGUIMIENTO_INICIAL: "Seguimiento inicial de bienvenida",
  REINGRESO_VISITA: "Nueva visita / reingreso",
  CAMBIO_ESTADO: "Cambio de vínculo en la iglesia",
  ASIGNACION_MINISTERIO: "Asignación a ministerio",
  CONTACTO_PASTORAL: "Contacto pastoral operativo",
  REACTIVACION: "Reactivación pastoral",
  ACTUALIZACION_DATOS: "Actualización de datos personales"
};

const ETIQUETA_SEXO: Record<string, string> = {
  MASCULINO: "Masculino",
  FEMENINO: "Femenino"
};

const ETIQUETA_ESTADO_CIVIL: Record<string, string> = {
  SOLTERO: "Soltero/a",
  CASADO: "Casado/a",
  VIUDO: "Viudo/a",
  DIVORCIADO: "Divorciado/a",
  UNION_DE_HECHO: "Unión de hecho"
};

function etiquetaRolMinisterio(rol: string): string {
  if (rol === "TITULAR_LIDER") return "Titular / Líder";
  if (rol === "ASISTENTE_MINISTERIO") return "Asistente del Ministerio";
  return "Servidor / Colaborador";
}

function formatearFecha(iso: string | null): string {
  if (!iso) return "No registrada";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "No registrada";
  return fecha.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

export function FichaPersonaView({ personaId }: { personaId: string }) {
  const { usuario } = useAuth();
  const router = useRouter();
  const [persona, setPersona] = useState<PersonaDetalleDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [modalEliminarAbierto, setModalEliminarAbierto] = useState(false);
  const [motivoEliminacion, setMotivoEliminacion] = useState("");
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [avanzandoEtapa, setAvanzandoEtapa] = useState(false);
  const [mensajeConfirmacion, setMensajeConfirmacion] = useState<string | null>(
    null
  );
  const [mostrarCelebracion, setMostrarCelebracion] = useState(false);
  const [tabActiva, setTabActiva] = useState<"operativa" | "consejeria">(
    "operativa"
  );
  const [tieneNotasConfidencialesPersona, setTieneNotasConfidencialesPersona] =
    useState(false);
  const [suscriptoSeguimiento, setSuscriptoSeguimiento] = useState(false);
  const [cambiandoSuscripcion, setCambiandoSuscripcion] = useState(false);
  const [puedeModificarPersonas, setPuedeModificarPersonas] = useState(
    () => usuario?.rol === RolSistema.ADMIN_PASTOR
  );

  // Vincular cuenta de usuario desde la ficha (solo ADMIN_PASTOR)
  const [mostrandoVincularUsuario, setMostrandoVincularUsuario] =
    useState(false);
  const [usuariosDisponibles, setUsuariosDisponibles] = useState<
    Array<{
      id: string;
      email: string;
      rol: string;
      personaId: string | null;
      sinIglesia?: boolean;
    }>
  >([]);
  const [busquedaUsuarioVinc, setBusquedaUsuarioVinc] = useState("");
  const [vinculandoUsuario, setVinculandoUsuario] = useState(false);

  const cargarDetalle = useCallback(
    async (silencioso = false) => {
      if (!silencioso) {
        setCargando(true);
      }
      setError(null);
      try {
        const data = await samiWebApi.obtenerPersonaDetalle(personaId);
        setPersona(data);
        registrarPersonaReciente({
          id: data.id,
          nombreCompleto: data.nombreCompleto,
          telefono: data.telefono ?? "",
          estado: data.estado
        });
      } catch (err) {
        setError(
          err instanceof ApiClientError
            ? err.message
            : "No pudimos cargar la ficha de esta persona."
        );
      } finally {
        if (!silencioso) {
          setCargando(false);
        }
      }
    },
    [personaId]
  );

  useEffect(() => {
    void cargarDetalle();
  }, [cargarDetalle]);

  useEffect(() => {
    if (!usuario) return;
    if (usuario.rol === RolSistema.ADMIN_PASTOR) {
      setPuedeModificarPersonas(true);
      return;
    }
    let activo = true;
    samiWebApi
      .obtenerMiAlcance()
      .then((alc) => {
        if (activo) {
          setPuedeModificarPersonas(Boolean(alc.puedeModificarPersonas));
        }
      })
      .catch(() => {
        if (activo) setPuedeModificarPersonas(false);
      });
    return () => {
      activo = false;
    };
  }, [usuario]);

  useEffect(() => {
    if (
      !usuario ||
      (usuario.rol !== RolSistema.ADMIN_PASTOR &&
        usuario.rol !== RolSistema.LIDER_MINISTERIO)
    ) {
      return;
    }
    let activo = true;
    samiWebApi
      .listarMisSuscripcionesSeguimiento()
      .then((res) => {
        if (activo) {
          setSuscriptoSeguimiento(res.personaIds.includes(personaId));
        }
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [usuario, personaId]);

  async function manejarToggleSuscripcionSeguimiento() {
    if (!persona) return;
    setCambiandoSuscripcion(true);
    setError(null);
    try {
      if (suscriptoSeguimiento) {
        const res = await samiWebApi.desuscribirseSeguimiento(persona.id);
        setSuscriptoSeguimiento(false);
        setMensajeConfirmacion(res.mensaje);
      } else {
        const res = await samiWebApi.suscribirseSeguimiento(persona.id);
        setSuscriptoSeguimiento(true);
        setMensajeConfirmacion(res.mensaje);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar tu suscripción de seguimiento."
      );
    } finally {
      setCambiandoSuscripcion(false);
    }
  }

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
    void cargarDetalle(true);
  }

  async function abrirSelectorUsuario() {
    if (mostrandoVincularUsuario) {
      setMostrandoVincularUsuario(false);
      return;
    }
    setMostrandoVincularUsuario(true);
    try {
      const panel = await samiWebApi.obtenerPanelUsuariosEInvitaciones();
      const lista = [
        ...panel.usuarios.map((u) => ({
          id: u.id,
          email: u.email,
          rol: u.rol,
          personaId: u.personaId,
          sinIglesia: false
        })),
        ...(panel.usuariosSinIglesia ?? []).map((u) => ({
          id: u.id,
          email: u.email,
          rol: "SIN_IGLESIA",
          personaId: null,
          sinIglesia: true
        }))
      ];
      setUsuariosDisponibles(lista);
    } catch {
      setError("No pudimos cargar el listado de cuentas de usuario.");
    }
  }

  async function manejarVincularUsuario(usuarioId: string, vincular: boolean) {
    if (!persona) return;
    setVinculandoUsuario(true);
    setError(null);
    try {
      const res = await samiWebApi.vincularUsuarioAPersona(
        usuarioId,
        vincular ? persona.id : null
      );
      setPersona((prev) =>
        prev
          ? {
              ...prev,
              usuarioVinculado: vincular
                ? {
                    id: res.usuario.id,
                    email: res.usuario.email,
                    rol: res.usuario.rol,
                    activo: res.usuario.activo
                  }
                : null
            }
          : prev
      );
      setMostrandoVincularUsuario(false);
      setBusquedaUsuarioVinc("");
      setMensajeConfirmacion(res.mensaje);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la vinculación de usuario."
      );
    } finally {
      setVinculandoUsuario(false);
    }
  }

  async function manejarAvanzarEtapa(
    destino: "ASISTENTE_RECURRENTE" | "EN_DISCIPULADO"
  ) {
    if (!persona) return;
    setAvanzandoEtapa(true);
    setError(null);
    try {
      const res = await samiWebApi.avanzarEtapaPersona(persona.id, {
        destino
      });
      setMensajeConfirmacion(res.mensaje);
      void cargarDetalle(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la etapa de integración."
      );
    } finally {
      setAvanzandoEtapa(false);
    }
  }

  async function manejarEliminarPorError(e: FormEvent) {
    e.preventDefault();
    if (!persona) return;
    setErrorEliminar(null);

    const validacion = EliminarPersonaPorErrorSchema.safeParse({
      motivo: motivoEliminacion
    });
    if (!validacion.success) {
      setErrorEliminar(
        validacion.error.issues[0]?.message ??
          "Escribí el motivo de eliminación (al menos 5 caracteres)."
      );
      return;
    }

    setEliminando(true);
    try {
      await samiWebApi.eliminarPersonaPorError(
        persona.id,
        validacion.data.motivo
      );
      router.replace("/personas");
    } catch (err) {
      setErrorEliminar(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos eliminar el registro en este momento."
      );
    } finally {
      setEliminando(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando ficha de la persona...
      </div>
    );
  }

  if (error && !persona) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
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

  if (!persona) return null;

  const rolPuedePromover =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const estadoPermitePromocion =
    persona.estado !== "MIEMBRO_BAUTIZADO" &&
    persona.estado !== "LIDER_ACTIVO" &&
    persona.estado !== "INACTIVO";

  const mostrarBotonPromover =
    puedeModificarPersonas && rolPuedePromover && estadoPermitePromocion;
  const digitosTelefono = (persona.telefono ?? "").replace(/\D/g, "");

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

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-base font-medium text-[#B91C1C] dark:border-[#5C2B2B] dark:bg-[#3A1E1E] dark:text-[#F8B4B4]"
        >
          {error}
        </div>
      ) : null}

      {/* Cabecera de ficha */}
      <section className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="flex-1">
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
                {persona.telefono ?? "Sin teléfono cargado"}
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
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Sexo:
                </strong>{" "}
                {persona.sexo
                  ? ETIQUETA_SEXO[persona.sexo] ?? persona.sexo
                  : "Sin especificar"}
              </p>
              <p>
                <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Estado Civil:
                </strong>{" "}
                {persona.estadoCivil
                  ? ETIQUETA_ESTADO_CIVIL[persona.estadoCivil] ??
                    persona.estadoCivil
                  : "Sin especificar"}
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

          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col lg:items-end">
            {puedeModificarPersonas ? (
              <button
                type="button"
                onClick={() => setModalEditarAbierto(true)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E3230]"
              >
                <Pencil aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                <span>Editar datos</span>
              </button>
            ) : null}

            {mostrarBotonPromover ? (
              <button
                type="button"
                onClick={() => setModalAbierto(true)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657]"
              >
                <Award aria-hidden="true" className="h-4 w-4" />
                <span>Promover a Miembro Bautizado</span>
              </button>
            ) : null}

            {digitosTelefono ? (
              <a
                href={`https://wa.me/${digitosTelefono}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-[#E6E3DC] bg-white px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#F5F3EE] dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE] dark:hover:bg-[#242725]"
              >
                <MessageCircle
                  aria-hidden="true"
                  className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                />
                <span>Contactar por WhatsApp</span>
              </a>
            ) : null}

            {rolPuedePromover ? (
              <button
                type="button"
                disabled={cambiandoSuscripcion}
                onClick={() => void manejarToggleSuscripcionSeguimiento()}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold transition disabled:opacity-60 ${
                  suscriptoSeguimiento
                    ? "border-[#005A70] bg-[#E6F2F4] text-[#005A70] hover:bg-[#D4E8EC] dark:border-[#67C6D4] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]"
                    : "border-[#E6E3DC] bg-[#F5F3EE] text-[#1C1B18] hover:bg-[#EAE6DE] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
                }`}
              >
                {suscriptoSeguimiento ? (
                  <>
                    <BellOff aria-hidden="true" className="h-4 w-4" />
                    <span>Dejar seguimiento</span>
                  </>
                ) : (
                  <>
                    <Bell aria-hidden="true" className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Suscribirme a seguimiento</span>
                  </>
                )}
              </button>
            ) : null}

            {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
              <button
                type="button"
                onClick={() => {
                  setErrorEliminar(null);
                  setMotivoEliminacion("");
                  setModalEliminarAbierto(true);
                }}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FDECEC] px-4 text-xs font-semibold text-[#B91C1C] transition hover:bg-[#FAD7D7] dark:bg-[#3A1E1E] dark:text-[#FCA5A5]"
              >
                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                <span>Eliminar registro por error</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Avance de Etapa de Integración Intermedia */}
        {puedeModificarPersonas &&
        rolPuedePromover &&
        (persona.estado === "VISITANTE_NUEVO" ||
          persona.estado === "ASISTENTE_RECURRENTE") ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-4 dark:border-[#2B2E2C]">
            <div>
              <p className="text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Proceso de Integración
              </p>
              <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                Actualizá el proceso de integración o promovelo directamente a
                Miembro Bautizado cuando corresponda.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {persona.estado === "VISITANTE_NUEVO" ? (
                <button
                  type="button"
                  disabled={avanzandoEtapa}
                  onClick={() =>
                    void manejarAvanzarEtapa("ASISTENTE_RECURRENTE")
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] disabled:opacity-50 dark:bg-[#242725] dark:text-[#F3F2EE]"
                >
                  <span>Pasar a Asistente Recurrente</span>
                  <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button
                type="button"
                disabled={avanzandoEtapa}
                onClick={() => void manejarAvanzarEtapa("EN_DISCIPULADO")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] disabled:opacity-50 dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <span>Pasar a En Discipulado</span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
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
            <span>Ficha Operativa</span>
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
            <span>Consejería Confidencial</span>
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
          {/* Grupo Familiar */}
          <GrupoFamiliarCard
            personaId={persona.id}
            personaApellido={persona.apellido}
            grupoFamiliar={persona.grupoFamiliar ?? null}
            soloLectura={!puedeModificarPersonas}
            onActualizado={(msg, grupoActualizado) => {
              setMensajeConfirmacion(msg);
              if (grupoActualizado !== undefined) {
                setPersona((prev) =>
                  prev ? { ...prev, grupoFamiliar: grupoActualizado } : prev
                );
              } else {
                void cargarDetalle(true);
              }
            }}
          />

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
                {persona.asignacionesMinisterio.map((asig) => {
                  const color = asig.colorAcento || "#005A70";
                  const iniciales = asig.ministerioNombre
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0] ?? "")
                    .join("")
                    .toUpperCase();

                  return (
                    <Link
                      key={asig.ministerioId}
                      href={`/ministerios/${asig.ministerioId}`}
                      className="group relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 p-4 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/70 dark:hover:border-[#33A1A6] dark:hover:bg-[#1C1E1D]"
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: color }}
                        className="absolute bottom-0 left-0 top-0 w-1.5"
                      />

                      {asig.logoUrl ? (
                        <img
                          src={asig.logoUrl}
                          alt={`Logo de ${asig.ministerioNombre}`}
                          className="ml-1 h-11 w-11 shrink-0 rounded-xl border border-[#E6E3DC] bg-white object-cover dark:border-[#2B2E2C]"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          style={{ backgroundColor: color }}
                          className="ml-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white shadow-sm"
                        >
                          {iniciales || "M"}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-base font-semibold text-[#1C1B18] group-hover:text-[#005A70] dark:text-[#F3F2EE] dark:group-hover:text-[#67C6D4]">
                            {asig.ministerioNombre}
                          </p>
                          <ArrowUpRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[#78746C] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                          />
                        </div>
                        <p className="mt-0.5 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                          Rol:{" "}
                          <strong className="font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                            {etiquetaRolMinisterio(asig.rolEnMinisterio)}
                          </strong>
                        </p>
                        {asig.esExcepcionAutorizada ? (
                          <span className="mt-2 inline-block rounded-full bg-[#FEF3E6] px-2.5 py-0.5 text-xs font-semibold text-[#B45309] dark:bg-[#B45309]/25 dark:text-[#FCD39D]">
                            Ingreso por excepción autorizada
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>

          {/* Células / Grupos Pequeños */}
          {persona.celulas && persona.celulas.length > 0 ? (
            <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="mb-3 flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                >
                  <BookOpen className="h-4 w-4" />
                </span>
                <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                  Células y Grupos Pequeños
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {persona.celulas.map((cel) => (
                  <Link
                    key={cel.celulaId}
                    href={`/celulas/${cel.celulaId}`}
                    className="group relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/70 px-4 py-3 transition hover:border-[#005A70] hover:bg-white dark:border-[#2B2E2C] dark:bg-[#242725]/70"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: cel.colorAcento || "#005A70" }}
                      className="absolute bottom-0 left-0 top-0 w-1.5"
                    />
                    <div className="ml-1.5 min-w-0">
                      <p className="truncate text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                        {cel.celulaNombre}
                      </p>
                      <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                        {cel.rolEnCelula === "ENCARGADO"
                          ? "Encargado de célula"
                          : "Asistente"}
                      </p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[#78746C] opacity-60 group-hover:opacity-100" />
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {/* Cuenta de usuario asociada (solo ADMIN_PASTOR) */}
          {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
            <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#9E9B93]"
                  >
                    <Link2 className="h-4 w-4" />
                  </span>
                  <div>
                    <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                      Cuenta de usuario asociada
                    </h2>
                    <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
                      {persona.usuarioVinculado
                        ? persona.usuarioVinculado.email
                        : "Sin cuenta de acceso vinculada"}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {persona.usuarioVinculado ? (
                    <button
                      type="button"
                      disabled={vinculandoUsuario}
                      onClick={() =>
                        void manejarVincularUsuario(
                          persona.usuarioVinculado!.id,
                          false
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] dark:bg-[#242725] dark:text-[#FCA5A5]"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                      <span>Desvincular</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void abrirSelectorUsuario()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#005A70] px-3.5 text-xs font-semibold text-white hover:bg-[#004657]"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>
                      {mostrandoVincularUsuario
                        ? "Cerrar"
                        : persona.usuarioVinculado
                          ? "Cambiar cuenta"
                          : "Asociar usuario"}
                    </span>
                  </button>
                </div>
              </div>

              {mostrandoVincularUsuario ? (
                <div className="mt-3.5 space-y-2.5 rounded-xl border border-[#EFECE6] bg-[#F7F5F0]/80 p-3.5 dark:border-[#2B2E2C] dark:bg-[#242725]/70">
                  <input
                    type="text"
                    value={busquedaUsuarioVinc}
                    onChange={(e) => setBusquedaUsuarioVinc(e.target.value)}
                    placeholder="Buscar cuenta por correo electrónico..."
                    className="min-h-[40px] w-full rounded-xl border border-[#E6E3DC] bg-white px-3 text-sm text-[#1C1B18] focus:border-[#005A70] focus:outline-none dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#F3F2EE]"
                  />
                  <div className="max-h-44 divide-y divide-[#EFECE6] overflow-y-auto rounded-xl border border-[#E6E3DC] bg-white dark:divide-[#2B2E2C] dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
                    {usuariosDisponibles
                      .filter((u) =>
                        busquedaUsuarioVinc.trim()
                          ? u.email
                              .toLowerCase()
                              .includes(busquedaUsuarioVinc.trim().toLowerCase())
                          : true
                      )
                      .map((u) => {
                        const esActual = persona.usuarioVinculado?.id === u.id;
                        return (
                          <div
                            key={u.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
                                {u.email}
                              </p>
                              <p className="text-[11px] text-[#78746C]">
                                {u.sinIglesia
                                  ? "Cuenta sin iglesia asignada"
                                  : u.personaId && !esActual
                                    ? "Vinculada a otra ficha"
                                    : u.rol}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={vinculandoUsuario || esActual}
                              onClick={() =>
                                void manejarVincularUsuario(u.id, true)
                              }
                              className="h-8 shrink-0 rounded-lg bg-[#E6F2F4] px-3 text-xs font-semibold text-[#005A70] hover:bg-[#D1E8EC] disabled:opacity-50 dark:bg-[#005A70]/30 dark:text-[#7DD3DF]"
                            >
                              {esActual ? "Actual" : "Vincular"}
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Línea de tiempo operativa */}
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
                  Registro cronológico de visitas, ediciones, contactos y
                  cambios de etapa.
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

      <EditarPersonaModal
        abierto={modalEditarAbierto}
        persona={persona}
        onCerrar={() => setModalEditarAbierto(false)}
        onGuardado={(msg) => {
          setModalEditarAbierto(false);
          setMensajeConfirmacion(msg);
          void cargarDetalle(true);
        }}
      />

      <PromoverMiembroModal
        abierto={modalAbierto}
        personaId={persona.id}
        personaNombre={persona.nombreCompleto}
        onCerrar={() => setModalAbierto(false)}
        onExito={manejarPromocionExitosa}
      />

      <BottomSheet
        open={modalEliminarAbierto}
        title="Eliminar registro por error"
        subtitle={`Esta acción quitará a ${persona.nombreCompleto} del directorio, ministerios y estadísticas, dejando constancia del motivo.`}
        onClose={() => setModalEliminarAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarEliminarPorError(e)}
          className="space-y-4"
        >
          {errorEliminar ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEliminar}
            </div>
          ) : null}

          <div className="rounded-xl border border-[#F3D7B3] bg-[#FEF3E6] p-3.5 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]">
            Usá esta opción únicamente si el registro fue cargado por error o
            está duplicado. Para miembros que dejaron de asistir, pasalos a
            estado <strong>Inactivo</strong>.
          </div>

          <div>
            <label
              htmlFor="motivo-eliminacion"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nota obligatoria de justificación *
            </label>
            <textarea
              id="motivo-eliminacion"
              rows={3}
              required
              value={motivoEliminacion}
              onChange={(e) => setMotivoEliminacion(e.target.value)}
              placeholder="Ej. Persona duplicada por error de tipeo en el teléfono al cargar en recepción."
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#B91C1C] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={eliminando}
              onClick={() => setModalEliminarAbierto(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={eliminando}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-5 text-sm font-semibold text-white transition hover:bg-[#991B1B] disabled:opacity-60"
            >
              <Trash2 aria-hidden="true" className="h-4 w-4" />
              <span>
                {eliminando ? "Eliminando..." : "Confirmar Eliminación"}
              </span>
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
