"use client";

import {
  ArrowLeft,
  Cake,
  CheckCircle2,
  MessageCircle,
  Pencil,
  ShieldAlert,
  Star,
  UserCheck,
  UserPlus,
  Users,
  X
} from "lucide-react";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  ActualizarMinisterioSchema,
  AsignacionMasivaMinisterioOutput,
  DetalleMinisterioOutput,
  IntegranteDetalleMinisterioDto,
  PersonaListaItemDto,
  RolSistema
} from "../../shared/contracts";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { useAuth } from "../auth/AuthContext";
import { EstadoBadge } from "../personas/estado-badge";
import { AsignacionMasivaModal } from "./AsignacionMasivaModal";

type TabRol = "TITULAR_LIDER" | "SERVIDOR_COLABORADOR" | "ASISTENTE_MINISTERIO";

export function DetalleMinisterioView({
  ministerioId
}: {
  ministerioId: string;
}) {
  const { usuario } = useAuth();
  const esAdmin = usuario?.rol === RolSistema.ADMIN_PASTOR;
  const puedeGestionar =
    esAdmin || usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const [detalle, setDetalle] = useState<DetalleMinisterioOutput | null>(null);
  const [todasPersonas, setTodasPersonas] = useState<PersonaListaItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [omitidosMasivo, setOmitidosMasivo] = useState<
    AsignacionMasivaMinisterioOutput["omitidos"]
  >([]);
  const [tabActiva, setTabActiva] = useState<TabRol>("TITULAR_LIDER");
  const [quitandoId, setQuitandoId] = useState<string | null>(null);

  // Modal Agregar Integrantes (Multi-selección)
  const [modalAgregarAbierto, setModalAgregarAbierto] = useState(false);

  // Modal Editar Información del Ministerio (solo ADMIN_PASTOR)
  const [modalEditarAbierto, setModalEditarAbierto] = useState(false);
  const [editNombre, setEditNombre] = useState("");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editEsSensible, setEditEsSensible] = useState(false);
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const [errorEdit, setErrorEdit] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [det, per] = await Promise.all([
        samiWebApi.obtenerDetalleMinisterio(ministerioId),
        samiWebApi.listarPersonas()
      ]);
      setDetalle(det);
      setTodasPersonas(per.items);
      setEditNombre(det.nombre);
      setEditDescripcion(det.descripcion);
      setEditEsSensible(det.esSensible);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el portal de este ministerio."
      );
    } finally {
      setCargando(false);
    }
  }, [ministerioId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const idsYaActivos = useMemo(() => {
    if (!detalle) return new Set<string>();
    return new Set([
      ...detalle.titulares.map((i) => i.personaId),
      ...detalle.servidores.map((i) => i.personaId),
      ...detalle.asistentes.map((i) => i.personaId)
    ]);
  }, [detalle]);

  async function manejarQuitar(personaId: string, nombre: string) {
    setQuitandoId(personaId);
    setError(null);
    try {
      await samiWebApi.desasignarDeMinisterio(ministerioId, personaId);
      setConfirmacion(`${nombre} fue retirado del ministerio.`);
      await cargar();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos quitar al integrante."
      );
    } finally {
      setQuitandoId(null);
    }
  }

  async function manejarGuardarEdicion(e: FormEvent) {
    e.preventDefault();
    setErrorEdit(null);
    const validacion = ActualizarMinisterioSchema.safeParse({
      nombre: editNombre,
      descripcion: editDescripcion,
      esSensible: editEsSensible
    });
    if (!validacion.success) {
      setErrorEdit(
        validacion.error.issues[0]?.message ??
          "Revisá los datos del ministerio."
      );
      return;
    }

    setGuardandoEdit(true);
    try {
      await samiWebApi.actualizarMinisterio(ministerioId, validacion.data);
      setModalEditarAbierto(false);
      setConfirmacion("Información del ministerio actualizada correctamente.");
      await cargar();
    } catch (err) {
      setErrorEdit(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos actualizar la información del ministerio."
      );
    } finally {
      setGuardandoEdit(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E6E3DC] bg-white p-8 text-base font-medium text-[#6E6B63] shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
        Cargando portal del ministerio...
      </div>
    );
  }

  if (error && !detalle) {
    return (
      <div className="space-y-4">
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-5 text-base font-medium text-[#B91C1C]"
        >
          {error}
        </div>
        <Link
          href="/ministerios"
          className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Volver a Ministerios</span>
        </Link>
      </div>
    );
  }

  if (!detalle) return null;

  const listaActual: IntegranteDetalleMinisterioDto[] =
    tabActiva === "TITULAR_LIDER"
      ? detalle.titulares
      : tabActiva === "SERVIDOR_COLABORADOR"
        ? detalle.servidores
        : detalle.asistentes;

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/ministerios"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-[#005A70] hover:underline dark:text-[#67C6D4]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          <span>Volver al Tablero de Ministerios</span>
        </Link>
      </div>

      {/* Cabecera estilo SAAC */}
      <header className="rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[22px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
                {detalle.nombre}
              </h1>
              {detalle.esSensible ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEC] px-2.5 py-0.5 text-xs font-semibold text-[#B91C1C] dark:bg-red-950/60 dark:text-red-300">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ministerio Sensible</span>
                </span>
              ) : (
                <span className="rounded-full bg-[#E6F2F4] px-2.5 py-0.5 text-xs font-semibold text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#7DD3DF]">
                  Área de Apoyo
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[15px] text-[#6E6B63] dark:text-[#9E9B93]">
              {detalle.descripcion ||
                "Sin descripción cargada para este ministerio."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {esAdmin ? (
              <button
                type="button"
                onClick={() => {
                  setErrorEdit(null);
                  setModalEditarAbierto(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-4 text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
              >
                <Pencil className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" />
                <span>Editar información</span>
              </button>
            ) : null}

            {puedeGestionar ? (
              <button
                type="button"
                onClick={() => {
                  setOmitidosMasivo([]);
                  setModalAgregarAbierto(true);
                }}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
              >
                <UserPlus className="h-4 w-4" />
                <span>Agregar integrantes</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {confirmacion ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-[#B7DDE3] bg-[#E6F2F4] p-4 text-base font-semibold text-[#005A70] dark:border-[#1E4B55] dark:bg-[#0F2A30] dark:text-[#7DD3DF]"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{confirmacion}</span>
        </div>
      ) : null}

      {omitidosMasivo.length > 0 ? (
        <div
          role="note"
          className="rounded-2xl border border-[#F3D7B3] bg-[#FEF3E6] p-4 text-sm text-[#92400E] dark:border-[#5C411D] dark:bg-[#2B2214] dark:text-[#FCD39D]"
        >
          <p className="font-semibold">
            Integrantes omitidos por reglas RN-03 ({omitidosMasivo.length}):
          </p>
          <ul className="mt-1.5 list-inside list-disc space-y-1">
            {omitidosMasivo.map((o) => (
              <li key={o.personaId}>
                <strong>{o.nombreCompleto}:</strong> {o.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#F3C6C6] bg-[#FDECEC] p-4 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      ) : null}

      {/* 4 Tarjetas KPI del Ministerio */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Titulares / Líderes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalTitulares}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Servidores / Colaboradores
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalServidores}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Asistentes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
            {detalle.kpis.totalAsistentes}
          </p>
        </div>

        <div className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
            Cumpleaños del Mes
          </p>
          <p className="mt-2 text-3xl font-bold tabular-nums text-[#005A70] dark:text-[#67C6D4]">
            {detalle.kpis.totalCumpleanosDelMes}
          </p>
        </div>
      </section>

      {/* Cumpleaños del mes dentro del ministerio */}
      {detalle.cumpleanosDelMes.length > 0 ? (
        <section className="rounded-2xl border border-[#E6E3DC] bg-white p-5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <div className="mb-3 flex items-center gap-2">
            <Cake
              className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
              Cumpleaños del Mes en {detalle.nombre}
            </h2>
          </div>

          <div className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
            {detalle.cumpleanosDelMes.map((c) => {
              const digitos = c.telefono.replace(/\D/g, "");
              return (
                <div
                  key={c.personaId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        c.esHoy
                          ? "bg-[#FEF3E6] text-[#B45309]"
                          : "bg-[#F2EFE9] text-[#57534E] dark:bg-[#242725] dark:text-[#C8C4BC]"
                      }`}
                    >
                      {c.esHoy ? `Hoy · Día ${c.diaDelMes}` : `Día ${c.diaDelMes}`}
                    </span>
                    <Link
                      href={`/personas/${c.personaId}`}
                      className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE]"
                    >
                      {c.nombreCompleto}
                    </Link>
                    <span className="text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                      Cumple {c.edadQueCumple} años
                    </span>
                  </div>

                  <a
                    href={`https://wa.me/${digitos}?text=${encodeURIComponent(`¡Feliz cumpleaños ${c.nombreCompleto}! Bendiciones desde ${detalle.nombre} · Iglesia Río de Vida.`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#005A70] dark:text-[#67C6D4]" />
                    <span>Saludar por WhatsApp</span>
                  </a>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Pestañas de 3 niveles + Tabla SAAC */}
      <section className="space-y-3">
        <div className="inline-flex flex-wrap gap-2 rounded-2xl border border-[#E6E3DC] bg-white p-1.5 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <button
            type="button"
            onClick={() => setTabActiva("TITULAR_LIDER")}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "TITULAR_LIDER"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <Star className="h-4 w-4" aria-hidden="true" />
            <span>Titulares / Líderes ({detalle.titulares.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva("SERVIDOR_COLABORADOR")}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "SERVIDOR_COLABORADOR"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            <span>Servidores / Colaboradores ({detalle.servidores.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTabActiva("ASISTENTE_MINISTERIO")}
            className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition ${
              tabActiva === "ASISTENTE_MINISTERIO"
                ? "bg-[#005A70] text-white"
                : "text-[#57534E] hover:bg-[#F5F3EE] dark:text-[#C8C4BC] dark:hover:bg-[#242725]"
            }`}
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Asistentes ({detalle.asistentes.length})</span>
          </button>
        </div>

        <div className="overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          {listaActual.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Todavía no hay integrantes cargados en este nivel
              </p>
              <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
                Usá el botón &ldquo;Agregar integrantes&rdquo; para sumar
                personas filtrando por edad, sexo o etapa.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#EFECE6] bg-[#F7F5F0]/70 dark:border-[#2B2E2C] dark:bg-[#141514]/70">
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Persona
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Edad / Sexo
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Estado
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Teléfono
                    </th>
                    <th className="px-5 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:text-[#9E9B93]">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6] dark:divide-[#2B2E2C]">
                  {listaActual.map((item) => (
                    <tr
                      key={item.personaId}
                      className="transition hover:bg-[#FAF8F4] dark:hover:bg-[#222524]"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/personas/${item.personaId}`}
                          className="text-base font-semibold text-[#1C1B18] hover:text-[#005A70] hover:underline dark:text-[#F3F2EE] dark:hover:text-[#67C6D4]"
                        >
                          {item.nombreCompleto}
                        </Link>
                        {item.esExcepcionAutorizada ? (
                          <span className="ml-2 inline-block rounded-full bg-[#FEF3E6] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                            Excepción RN-03
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-sm tabular-nums text-[#6E6B63] dark:text-[#9E9B93]">
                        {item.edad !== null ? `${item.edad} años` : "—"} ·{" "}
                        {item.sexo === "MASCULINO"
                          ? "Masculino"
                          : item.sexo === "FEMENINO"
                            ? "Femenino"
                            : "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        <EstadoBadge estado={item.estado} />
                      </td>
                      <td className="px-4 py-3.5 text-sm tabular-nums text-[#1C1B18] dark:text-[#F3F2EE]">
                        {item.telefono}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link
                            href={`/personas/${item.personaId}`}
                            className="inline-flex min-h-[38px] items-center rounded-xl bg-[#F5F3EE] px-3.5 text-xs font-semibold text-[#1C1B18] hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
                          >
                            Ver ficha
                          </Link>
                          {puedeGestionar ? (
                            <button
                              type="button"
                              disabled={quitandoId === item.personaId}
                              onClick={() =>
                                void manejarQuitar(
                                  item.personaId,
                                  item.nombreCompleto
                                )
                              }
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#F5F3EE] px-3 text-xs font-semibold text-[#B91C1C] hover:bg-[#FDECEC] disabled:opacity-50 dark:bg-[#242725] dark:text-[#FCA5A5]"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Quitar</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modal Multi-selección con Filtros */}
      <AsignacionMasivaModal
        abierto={modalAgregarAbierto}
        ministerioId={detalle.id}
        ministerioNombre={detalle.nombre}
        esSensible={detalle.esSensible}
        esAdmin={esAdmin}
        personas={todasPersonas}
        idsYaActivos={idsYaActivos}
        onCerrar={() => setModalAgregarAbierto(false)}
        onCompletado={(res) => {
          setModalAgregarAbierto(false);
          setConfirmacion(res.mensaje);
          setOmitidosMasivo(res.omitidos);
          void cargar();
        }}
      />

      {/* Modal Editar Información del Ministerio */}
      <BottomSheet
        open={modalEditarAbierto && esAdmin}
        title="Editar información del ministerio"
        subtitle="Modificá el nombre, descripción o nivel de sensibilidad (RN-03)."
        onClose={() => setModalEditarAbierto(false)}
      >
        <form
          onSubmit={(e) => void manejarGuardarEdicion(e)}
          className="space-y-4"
        >
          {errorEdit ? (
            <div
              role="alert"
              className="rounded-xl border border-[#F3C6C6] bg-[#FDECEC] p-3.5 text-sm font-semibold text-[#B91C1C]"
            >
              {errorEdit}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="edit-min-nombre"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Nombre *
            </label>
            <input
              id="edit-min-nombre"
              type="text"
              required
              value={editNombre}
              onChange={(e) => setEditNombre(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <div>
            <label
              htmlFor="edit-min-desc"
              className="mb-1.5 block text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
            >
              Descripción
            </label>
            <textarea
              id="edit-min-desc"
              rows={3}
              value={editDescripcion}
              onChange={(e) => setEditDescripcion(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F2EFE9] p-3.5 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EFECE6] bg-[#F7F5F0] p-4 dark:border-[#2B2E2C] dark:bg-[#242725]">
            <input
              type="checkbox"
              checked={editEsSensible}
              onChange={(e) => setEditEsSensible(e.target.checked)}
              className="mt-1 h-5 w-5 accent-[#005A70]"
            />
            <span className="text-sm font-medium text-[#1C1B18] dark:text-[#F3F2EE]">
              <strong>Ministerio Sensible</strong> (exige Miembro Bautizado o
              Líder Activo sin excepciones para Líderes y Servidores).
            </span>
          </label>

          <div className="flex flex-col-reverse gap-2.5 pt-1 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setModalEditarAbierto(false)}
              className="min-h-[46px] rounded-xl bg-[#F5F3EE] px-5 text-sm font-semibold text-[#1C1B18] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoEdit}
              className="min-h-[46px] rounded-xl bg-[#005A70] px-6 text-sm font-semibold text-white hover:bg-[#004657] disabled:opacity-60"
            >
              {guardandoEdit ? "Guardando..." : "Guardar Cambios"}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
