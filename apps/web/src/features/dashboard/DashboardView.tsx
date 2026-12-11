"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  BandejaSeguimientoItemDto,
  CanalContactoOperativoDto,
  CumpleaneroDelMesDto,
  DashboardResumenOutput,
  EstadoPersonaDto,
  MinisterioWebItemDto,
  RolSistema
} from "../../shared/contracts";
import { BentoCard } from "../../shared/ui/BentoCard";
import { BottomSheet } from "../../shared/ui/BottomSheet";
import { UndoSnackbar } from "../../shared/ui/UndoSnackbar";
import { useAuth } from "../auth/AuthContext";

interface KpiEstadoConfig {
  estado: EstadoPersonaDto;
  titulo: string;
  barColor: string;
  dotColor: string;
}

const KPIS_EMBUDO: KpiEstadoConfig[] = [
  {
    estado: "VISITANTE_NUEVO",
    titulo: "Visitante Nuevo",
    barColor: "bg-brand-amber",
    dotColor: "bg-brand-amber"
  },
  {
    estado: "ASISTENTE_RECURRENTE",
    titulo: "Asistente Recurrente",
    barColor: "bg-brand-teal",
    dotColor: "bg-brand-teal"
  },
  {
    estado: "EN_DISCIPULADO",
    titulo: "En Discipulado",
    barColor: "bg-sky-600",
    dotColor: "bg-sky-600"
  },
  {
    estado: "MIEMBRO_BAUTIZADO",
    titulo: "Miembro Bautizado",
    barColor: "bg-brand-petrol",
    dotColor: "bg-brand-petrol"
  },
  {
    estado: "LIDER_ACTIVO",
    titulo: "Líder Activo",
    barColor: "bg-emerald-700",
    dotColor: "bg-emerald-700"
  }
];

interface ContactoEnEspera {
  item: BandejaSeguimientoItemDto;
  canalContacto: CanalContactoOperativoDto;
  nota: string;
  confirmarAsistenteRecurrente: boolean;
}

function construirEnlaceSaludoWhatsApp(cumpleanero: CumpleaneroDelMesDto): string {
  const digitos = cumpleanero.telefono.replace(/\D/g, "");
  const primerNombre = cumpleanero.nombreCompleto.split(" ")[0] ?? "";
  const texto = encodeURIComponent(
    `¡Muy feliz cumpleaños ${primerNombre}! Desde Iglesia Río de Vida te enviamos un abrazo grande y bendiciones en este día tan especial.`
  );
  return `https://wa.me/${digitos}?text=${texto}`;
}

function calcularDiasDesdeVisita(iso: string): number {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return 0;
  const diffMs = Date.now() - fecha.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function construirEnlaceBienvenidaWhatsApp(
  item: BandejaSeguimientoItemDto
): string {
  const digitos = item.personaTelefono.replace(/\D/g, "");
  const primerNombre = item.personaNombreCompleto.split(" ")[0] ?? "";
  const texto = encodeURIComponent(
    `¡Hola ${primerNombre}! Qué alegría haberte recibido en Iglesia Río de Vida. ¿Cómo estás?`
  );
  return `https://wa.me/${digitos}?text=${texto}`;
}

export function DashboardView() {
  const { usuario } = useAuth();
  const [resumen, setResumen] = useState<DashboardResumenOutput | null>(null);
  const [bandeja, setBandeja] = useState<BandejaSeguimientoItemDto[]>([]);
  const [ministerios, setMinisterios] = useState<MinisterioWebItemDto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [enviandoRecordatorio, setEnviandoRecordatorio] = useState(false);
  const [mensajeRecordatorio, setMensajeRecordatorio] = useState<string | null>(
    null
  );

  // Estado del BottomSheet de registro rápido de contacto
  const [itemActivo, setItemActivo] =
    useState<BandejaSeguimientoItemDto | null>(null);
  const [canalContacto, setCanalContacto] =
    useState<CanalContactoOperativoDto>("MENSAJE");
  const [notaContacto, setNotaContacto] = useState("");
  const [confirmarRecurrente, setConfirmarRecurrente] = useState(false);
  const [errorContacto, setErrorContacto] = useState<string | null>(null);

  // Estado para UndoSnackbar (5 segundos para revertir antes de persistir)
  const [contactoPendiente, setContactoPendiente] =
    useState<ContactoEnEspera | null>(null);
  const contactoPendienteRef = useRef<ContactoEnEspera | null>(null);
  const [errorSyncContacto, setErrorSyncContacto] = useState<string | null>(
    null
  );

  const puedeVerBandeja =
    usuario?.rol === RolSistema.ADMIN_PASTOR ||
    usuario?.rol === RolSistema.LIDER_MINISTERIO;

  const cargarTablero = useCallback(async () => {
    try {
      const [resResumen, resMinisterios, resBandeja] = await Promise.all([
        samiWebApi.obtenerResumenDashboard(),
        samiWebApi.listarMinisterios().catch(() => ({ total: 0, items: [] })),
        puedeVerBandeja
          ? samiWebApi
              .listarBandejaSeguimiento()
              .catch(() => ({ totalPendientes: 0, items: [] }))
          : Promise.resolve({ totalPendientes: 0, items: [] })
      ]);

      setResumen(resResumen);
      setMinisterios(resMinisterios.items);
      setBandeja(resBandeja.items);
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos cargar el tablero pastoral."
      );
    } finally {
      setCargando(false);
    }
  }, [puedeVerBandeja]);

  useEffect(() => {
    void cargarTablero();
  }, [cargarTablero]);

  const confirmarEnvioContactoPendiente = useCallback(async () => {
    const pendiente = contactoPendienteRef.current;
    if (!pendiente) return;

    contactoPendienteRef.current = null;
    setContactoPendiente(null);

    try {
      await samiWebApi.registrarContactoOperativo({
        personaId: pendiente.item.personaId,
        seguimientoPendienteId: pendiente.item.seguimientoId,
        canalContacto: pendiente.canalContacto,
        nota: pendiente.nota,
        confirmarAsistenteRecurrente: pendiente.confirmarAsistenteRecurrente
      });
      await cargarTablero();
    } catch (err) {
      setErrorSyncContacto(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos guardar el contacto operativo. Volvé a intentarlo."
      );
      setBandeja((prev) => [pendiente.item, ...prev]);
    }
  }, [cargarTablero]);

  const deshacerContactoPendiente = useCallback(() => {
    const pendiente = contactoPendienteRef.current;
    if (!pendiente) return;

    contactoPendienteRef.current = null;
    setContactoPendiente(null);
    setBandeja((prev) => [pendiente.item, ...prev]);
  }, []);

  function abrirSheetContacto(item: BandejaSeguimientoItemDto) {
    setItemActivo(item);
    setCanalContacto("MENSAJE");
    setNotaContacto("");
    setConfirmarRecurrente(false);
    setErrorContacto(null);
  }

  function manejarConfirmacionSheet(event: FormEvent) {
    event.preventDefault();
    if (!itemActivo) return;

    if (notaContacto.trim().length < 5) {
      setErrorContacto(
        "Escribí una breve nota operativa de al menos 5 caracteres."
      );
      return;
    }

    // Si ya había un contacto pendiente sin confirmar, lo confirmamos antes de iniciar otro
    if (contactoPendienteRef.current) {
      void confirmarEnvioContactoPendiente();
    }

    const nuevoPendiente: ContactoEnEspera = {
      item: itemActivo,
      canalContacto,
      nota: notaContacto.trim(),
      confirmarAsistenteRecurrente: confirmarRecurrente
    };

    setErrorSyncContacto(null);
    setBandeja((prev) =>
      prev.filter((i) => i.seguimientoId !== itemActivo.seguimientoId)
    );
    contactoPendienteRef.current = nuevoPendiente;
    setContactoPendiente(nuevoPendiente);
    setItemActivo(null);
  }

  async function dispararRecordatorioAhora() {
    setEnviandoRecordatorio(true);
    setMensajeRecordatorio(null);
    try {
      const res = await samiWebApi.notificarCumpleanosAhora();
      setMensajeRecordatorio(res.mensaje);
    } catch (err) {
      setMensajeRecordatorio(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar el recordatorio en este momento."
      );
    } finally {
      setEnviandoRecordatorio(false);
    }
  }

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E7E5E0] bg-white p-8 text-lg font-semibold text-[#57534E] dark:border-[#2E3331] dark:bg-[#1E2120] dark:text-stone-300">
        Cargando tablero pastoral...
      </div>
    );
  }

  if (error || !resumen) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50 p-6 text-lg font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
      >
        {error ?? "No pudimos cargar los datos del tablero."}
      </div>
    );
  }

  const totalEmbudo = Math.max(resumen.embudo.totalActivos, 1);

  return (
    <div className="space-y-6">
      {/* Encabezado editorial */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-brand-petrol dark:text-brand-teal">
            Resumen congregacional
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] sm:text-3xl">
            Tablero Pastoral
          </h1>
          <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
            Iglesia Río de Vida (Río II) · {resumen.embudo.totalActivos}{" "}
            personas activas acompañadas
          </p>
        </div>

        <Link
          href="/personas"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
        >
          <span aria-hidden="true">👥</span>
          <span>Directorio de Personas</span>
        </Link>
      </header>

      {/* Bento Grid Asimétrico (Superficies 100% sólidas) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 1. Embudo Congregacional (7 columnas) */}
        <BentoCard
          className="lg:col-span-7"
          accent="petrol"
          title="Embudo Congregacional"
          subtitle="Distribución actual por etapa de crecimiento espiritual."
          action={
            <span className="inline-flex items-center rounded-full bg-brand-petrol/10 px-3.5 py-1 text-sm font-bold text-brand-petrol dark:bg-brand-teal/15 dark:text-brand-teal">
              {resumen.embudo.totalActivos} activas
            </span>
          }
        >
          {/* Barra proporcional */}
          <div
            aria-label="Proporción del embudo espiritual"
            className="mb-6 flex h-4 w-full overflow-hidden rounded-full bg-[#F9F7F3] dark:bg-[#141615]"
          >
            {KPIS_EMBUDO.map((kpi) => {
              const cantidad = resumen.embudo[kpi.estado];
              if (cantidad <= 0) return null;
              const porcentaje = (cantidad / totalEmbudo) * 100;
              return (
                <div
                  key={kpi.estado}
                  title={`${kpi.titulo}: ${cantidad}`}
                  className={`${kpi.barColor} h-full transition-all`}
                  style={{ width: `${Math.max(porcentaje, 4)}%` }}
                />
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {KPIS_EMBUDO.map((kpi) => {
              const cantidad = resumen.embudo[kpi.estado];
              return (
                <Link
                  key={kpi.estado}
                  href={`/personas?estado=${kpi.estado}`}
                  className="flex flex-col justify-between rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 transition hover:border-brand-petrol dark:border-[#2E3331] dark:bg-[#141615] dark:hover:border-brand-teal"
                >
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${kpi.dotColor}`}
                    />
                    <span className="text-sm font-bold text-[#57534E] dark:text-stone-300">
                      {kpi.titulo}
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold text-[#18181B] dark:text-[#F4F4F5]">
                    {cantidad}
                  </p>
                </Link>
              );
            })}
          </div>
        </BentoCard>

        {/* 2. Seguimientos Pendientes (5 columnas) */}
        <BentoCard
          className="lg:col-span-5"
          accent={bandeja.length > 0 || resumen.totalSeguimientosPendientes > 0 ? "amber" : "teal"}
          title="Seguimientos Pendientes"
          subtitle="Visitantes esperando un llamado o mensaje de bienvenida."
          action={
            <span
              className={`inline-flex items-center rounded-full px-3.5 py-1 text-sm font-bold text-white ${
                (puedeVerBandeja
                  ? bandeja.length
                  : resumen.totalSeguimientosPendientes) > 0
                  ? "bg-brand-amber"
                  : "bg-emerald-700"
              }`}
            >
              {puedeVerBandeja
                ? bandeja.length
                : resumen.totalSeguimientosPendientes}{" "}
              pendiente(s)
            </span>
          }
        >
          <div id="seguimientos">
            {errorSyncContacto ? (
              <div
                role="alert"
                className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
              >
                {errorSyncContacto}
              </div>
            ) : null}

            {!puedeVerBandeja ? (
              <div className="space-y-4">
                <p className="text-base text-[#57534E] dark:text-stone-300">
                  {resumen.totalSeguimientosPendientes > 0
                    ? `Hay ${resumen.totalSeguimientosPendientes} visitante(s) en seguimiento activo con el equipo pastoral.`
                    : "¡Al día! No hay seguimientos operativos pendientes."}
                </p>
                <Link
                  href="/personas?estado=VISITANTE_NUEVO"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-brand-petrol px-4 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5 dark:border-brand-teal dark:text-brand-teal"
                >
                  <span aria-hidden="true">👥</span>
                  <span>Ver Visitantes Nuevos</span>
                </Link>
              </div>
            ) : bandeja.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E7E5E0] bg-[#F9F7F3] p-6 text-center dark:border-[#2E3331] dark:bg-[#141615]">
                <p className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  ✓ ¡Al día!
                </p>
                <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                  No hay visitantes pendientes de contactar en este momento.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {bandeja.slice(0, 4).map((item) => {
                  const diasDesdeVisita = calcularDiasDesdeVisita(
                    item.fechaVisita
                  );
                  return (
                    <div
                      key={item.seguimientoId}
                      className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            href={`/personas/${item.personaId}`}
                            className="text-lg font-bold text-[#18181B] hover:text-brand-petrol hover:underline dark:text-[#F4F4F5] dark:hover:text-brand-teal"
                          >
                            {item.personaNombreCompleto}
                          </Link>
                          <p className="text-sm text-[#57534E] dark:text-stone-300">
                            {item.personaTelefono}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-brand-amber/15 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:text-amber-300">
                          {diasDesdeVisita === 0
                            ? "Hoy"
                            : `Hace ${diasDesdeVisita} d`}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <a
                          href={construirEnlaceBienvenidaWhatsApp(item)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white transition hover:bg-emerald-800"
                        >
                          <span aria-hidden="true">💬</span>
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => abrirSheetContacto(item)}
                          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-petrol px-3 text-sm font-bold text-white transition hover:bg-brand-petrol-dark"
                        >
                          <span aria-hidden="true">✓</span>
                          <span>Contactado</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </BentoCard>

        {/* 3. Cumpleaños del Mes (7 columnas) */}
        <BentoCard
          className="lg:col-span-7"
          accent="amber"
          title={`🎂 Cumpleaños de ${resumen.mesActualNombre}`}
          subtitle="Personas activas de la congregación ordenadas por día."
          action={
            <div id="cumpleanos" className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-brand-teal/15 px-3.5 py-1 text-sm font-bold text-brand-petrol dark:text-brand-teal">
                {resumen.cumpleanosDelMes.length} en este mes
              </span>
              {usuario?.rol === RolSistema.ADMIN_PASTOR ? (
                <button
                  type="button"
                  disabled={enviandoRecordatorio}
                  onClick={() => void dispararRecordatorioAhora()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-brand-petrol px-3.5 text-sm font-bold text-brand-petrol transition hover:bg-brand-petrol/5 disabled:opacity-60 dark:border-brand-teal dark:text-brand-teal"
                >
                  <span aria-hidden="true">✉</span>
                  <span>
                    {enviandoRecordatorio ? "Enviando..." : "Notificar hoy"}
                  </span>
                </button>
              ) : null}
            </div>
          }
        >
          {mensajeRecordatorio ? (
            <div
              role="status"
              className="mb-4 rounded-xl border border-brand-teal bg-teal-50 p-4 text-base font-semibold text-brand-petrol dark:bg-teal-950/40 dark:text-brand-teal"
            >
              ✓ {mensajeRecordatorio}
            </div>
          ) : null}

          {resumen.cumpleanosDelMes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E7E5E0] bg-[#F9F7F3] p-6 text-center text-base text-[#57534E] dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-300">
              No hay cumpleaños registrados con fecha de nacimiento para{" "}
              {resumen.mesActualNombre}.
            </div>
          ) : (
            <div className="space-y-3">
              {resumen.cumpleanosDelMes.map((persona) => (
                <div
                  key={persona.personaId}
                  className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
                    persona.esHoy
                      ? "border-brand-amber bg-amber-50/70 dark:border-brand-amber dark:bg-amber-950/30"
                      : "border-[#E7E5E0] bg-[#F9F7F3] dark:border-[#2E3331] dark:bg-[#141615]"
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold ${
                        persona.esHoy
                          ? "bg-brand-amber text-white"
                          : "bg-brand-petrol/10 text-brand-petrol dark:bg-brand-teal/20 dark:text-brand-teal"
                      }`}
                    >
                      <span className="text-lg leading-none">
                        {persona.diaDelMes}
                      </span>
                      <span className="text-xs uppercase">
                        {resumen.mesActualNombre.slice(0, 3)}
                      </span>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/personas/${persona.personaId}`}
                          className="text-lg font-bold text-[#18181B] hover:text-brand-petrol hover:underline dark:text-[#F4F4F5] dark:hover:text-brand-teal"
                        >
                          {persona.nombreCompleto}
                        </Link>
                        {persona.esHoy ? (
                          <span className="rounded-full bg-brand-amber px-3 py-0.5 text-sm font-bold text-white">
                            ¡Hoy!
                          </span>
                        ) : null}
                      </div>
                      <p className="text-base text-[#57534E] dark:text-stone-300">
                        Cumple {persona.edadQueCumple} años · {persona.telefono}
                      </p>
                    </div>
                  </div>

                  <a
                    href={construirEnlaceSaludoWhatsApp(persona)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-base font-bold text-white transition hover:bg-emerald-800"
                  >
                    <span aria-hidden="true">💬</span>
                    <span>Saludar por WhatsApp</span>
                  </a>
                </div>
              ))}
            </div>
          )}
        </BentoCard>

        {/* 4. Resumen Ministerial (5 columnas) */}
        <BentoCard
          className="lg:col-span-5"
          accent="teal"
          title="Resumen Ministerial"
          subtitle="Ocupación de equipos de servicio activos."
          action={
            puedeVerBandeja ? (
              <Link
                href="/ministerios"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E7E5E0] px-3.5 text-sm font-bold text-brand-petrol transition hover:border-brand-petrol dark:border-[#2E3331] dark:text-brand-teal"
              >
                <span>Gestionar</span>
                <span aria-hidden="true">→</span>
              </Link>
            ) : null
          }
        >
          {ministerios.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E7E5E0] bg-[#F9F7F3] p-6 text-center text-base text-[#57534E] dark:border-[#2E3331] dark:bg-[#141615] dark:text-stone-300">
              Aún no hay ministerios registrados.
            </div>
          ) : (
            <div className="space-y-3">
              {ministerios.slice(0, 5).map((min) => {
                const integrantes = min.integrantesActivos.length;
                const barraPct = Math.min(100, Math.max(12, integrantes * 20));
                return (
                  <div
                    key={min.id}
                    className="rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-4 dark:border-[#2E3331] dark:bg-[#141615]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-base font-bold text-[#18181B] dark:text-[#F4F4F5]">
                        {min.nombre}
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          min.esSensible
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-brand-teal/15 text-brand-petrol dark:text-brand-teal"
                        }`}
                      >
                        {min.esSensible ? "Sensible" : "Apoyo"}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-sm text-[#57534E] dark:text-stone-300">
                      <span>{integrantes} integrante(s) activos</span>
                      <span>
                        {min.titularId ? "Con titular" : "Sin titular"}
                      </span>
                    </div>

                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E7E5E0] dark:bg-[#2E3331]">
                      <div
                        className="h-full rounded-full bg-brand-teal"
                        style={{ width: `${barraPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>
      </div>

      {/* BottomSheet para Registrar Contacto Operativo (RN-04) */}
      <BottomSheet
        open={Boolean(itemActivo)}
        title={
          itemActivo
            ? `Registrar contacto con ${itemActivo.personaNombreCompleto}`
            : "Registrar contacto"
        }
        subtitle="Esta nota queda en el seguimiento operativo del equipo de bienvenida."
        onClose={() => setItemActivo(null)}
      >
        <form onSubmit={manejarConfirmacionSheet} className="space-y-4">
          {errorContacto ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-base font-semibold text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
            >
              {errorContacto}
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Medio de contacto
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "MENSAJE", label: "WhatsApp", icon: "💬" },
                  { id: "LLAMADA", label: "Llamada", icon: "☎" },
                  { id: "VISITA_PRESENCIAL", label: "Visita", icon: "🤝" }
                ] as const
              ).map((opcion) => (
                <button
                  key={opcion.id}
                  type="button"
                  onClick={() => setCanalContacto(opcion.id)}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl border-2 px-2 py-2 text-sm font-bold transition ${
                    canalContacto === opcion.id
                      ? "border-brand-petrol bg-brand-petrol text-white"
                      : "border-[#E7E5E0] bg-[#F9F7F3] text-[#18181B] dark:border-[#2E3331] dark:bg-[#141615] dark:text-[#F4F4F5]"
                  }`}
                >
                  <span aria-hidden="true">{opcion.icon}</span>
                  <span>{opcion.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="dashboard-nota-contacto"
              className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Nota operativa *
            </label>
            <textarea
              id="dashboard-nota-contacto"
              rows={3}
              required
              value={notaContacto}
              onChange={(e) => setNotaContacto(e.target.value)}
              placeholder="Ej. Conversamos por WhatsApp, agradeció la bienvenida y volverá el domingo."
              className="w-full rounded-xl border-[1.5px] border-stone-400 bg-white p-3.5 text-base text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            />
          </div>

          <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border border-[#E7E5E0] bg-[#F9F7F3] p-3.5 dark:border-[#2E3331] dark:bg-[#141615]">
            <input
              type="checkbox"
              checked={confirmarRecurrente}
              onChange={(e) => setConfirmarRecurrente(e.target.checked)}
              className="h-5 w-5 accent-brand-petrol"
            />
            <span className="text-base font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Confirmar que ya asiste regularmente (Pasar a Asistente Recurrente)
            </span>
          </label>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => setItemActivo(null)}
              className="inline-flex min-h-[48px] items-center justify-center rounded-xl border border-[#E7E5E0] px-5 text-base font-semibold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-base font-bold text-white transition hover:bg-brand-petrol-dark"
            >
              <span aria-hidden="true">✓</span>
              <span>Guardar contacto</span>
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* UndoSnackbar de 5 segundos para revertir contactos marcados por error */}
      <UndoSnackbar
        open={Boolean(contactoPendiente)}
        message={
          contactoPendiente
            ? `Contacto con ${contactoPendiente.item.personaNombreCompleto} registrado.`
            : ""
        }
        durationMs={5000}
        onUndo={deshacerContactoPendiente}
        onDismiss={() => void confirmarEnvioContactoPendiente()}
      />
    </div>
  );
}
