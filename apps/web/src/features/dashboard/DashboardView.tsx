"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  CumpleaneroDelMesDto,
  DashboardResumenOutput,
  EstadoPersonaDto
} from "../../shared/contracts";

interface KpiEstadoConfig {
  estado: EstadoPersonaDto;
  titulo: string;
  descripcion: string;
  accentClass: string;
}

const KPIS_EMBUDO: KpiEstadoConfig[] = [
  {
    estado: "VISITANTE_NUEVO",
    titulo: "Visitante Nuevo",
    descripcion: "Recién llegados para dar bienvenida",
    accentClass: "border-l-brand-amber"
  },
  {
    estado: "ASISTENTE_RECURRENTE",
    titulo: "Asistente Recurrente",
    descripcion: "Acompañamiento hacia discipulado",
    accentClass: "border-l-brand-teal"
  },
  {
    estado: "EN_DISCIPULADO",
    titulo: "En Discipulado",
    descripcion: "En formación hacia el bautismo",
    accentClass: "border-l-sky-600"
  },
  {
    estado: "MIEMBRO_BAUTIZADO",
    titulo: "Miembro Bautizado",
    descripcion: "Membresía oficial activa",
    accentClass: "border-l-brand-petrol"
  },
  {
    estado: "LIDER_ACTIVO",
    titulo: "Líder Activo",
    descripcion: "Conduciendo equipos y ministerios",
    accentClass: "border-l-emerald-700"
  }
];

function construirEnlaceSaludoWhatsApp(cumpleanero: CumpleaneroDelMesDto): string {
  const digitos = cumpleanero.telefono.replace(/\D/g, "");
  const primerNombre = cumpleanero.nombreCompleto.split(" ")[0] ?? "";
  const texto = encodeURIComponent(
    `¡Muy feliz cumpleaños ${primerNombre}! Desde Iglesia Río de Vida te enviamos un abrazo grande y bendiciones en este día tan especial.`
  );
  return `https://wa.me/${digitos}?text=${texto}`;
}

export function DashboardView() {
  const [resumen, setResumen] = useState<DashboardResumenOutput | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    async function cargar() {
      try {
        const data = await samiWebApi.obtenerResumenDashboard();
        if (activo) {
          setResumen(data);
        }
      } catch (err) {
        if (activo) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "No pudimos cargar el tablero pastoral."
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    void cargar();
    return () => {
      activo = false;
    };
  }, []);

  if (cargando) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-lg font-semibold text-slate-700">
        Cargando resumen pastoral...
      </div>
    );
  }

  if (error || !resumen) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-red-300 bg-red-50 p-6 text-lg font-semibold text-red-900"
      >
        {error ?? "No pudimos cargar los datos del tablero."}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Encabezado */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A] sm:text-3xl">
            Tablero Pastoral
          </h1>
          <p className="mt-1 text-base text-slate-600">
            Iglesia Río de Vida (Río II) · {resumen.embudo.totalActivos}{" "}
            personas activas en seguimiento
          </p>
        </div>

        <Link
          href="/personas"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-brand-petrol px-5 text-lg font-semibold text-white transition hover:bg-brand-petrol-dark"
        >
          <span aria-hidden="true">👥</span>
          <span>Ver Directorio de Personas</span>
        </Link>
      </header>

      {/* Alerta rápida de seguimientos operativos pendientes */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-start gap-4">
          <div
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold text-white ${
              resumen.totalSeguimientosPendientes > 0
                ? "bg-brand-amber"
                : "bg-emerald-700"
            }`}
          >
            {resumen.totalSeguimientosPendientes}
          </div>
          <div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              Seguimientos operativos pendientes
            </h2>
            <p className="mt-1 text-base text-slate-600">
              {resumen.totalSeguimientosPendientes > 0
                ? `Hay ${resumen.totalSeguimientosPendientes} persona(s) aguardando contacto de bienvenida o acompañamiento.`
                : "¡Excelente! Todos los seguimientos operativos están al día."}
            </p>
          </div>
        </div>

        <Link
          href="/personas?estado=VISITANTE_NUEVO"
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-brand-petrol bg-white px-5 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/5"
        >
          <span aria-hidden="true">☎</span>
          <span>Revisar Visitantes</span>
        </Link>
      </section>

      {/* Embudo Espiritual - 5 KPIs */}
      <section aria-labelledby="embudo-heading">
        <h2
          id="embudo-heading"
          className="mb-4 text-2xl font-bold text-[#0F172A]"
        >
          Embudo Espiritual
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {KPIS_EMBUDO.map((kpi) => {
            const cantidad = resumen.embudo[kpi.estado];
            return (
              <Link
                key={kpi.estado}
                href={`/personas?estado=${kpi.estado}`}
                className={`flex flex-col justify-between rounded-2xl border border-[#E2E8F0] border-l-4 ${kpi.accentClass} bg-white p-5 shadow-sm transition hover:shadow-md`}
              >
                <p className="text-base font-bold text-slate-700">
                  {kpi.titulo}
                </p>
                <p className="my-3 text-4xl font-extrabold text-[#0F172A]">
                  {cantidad}
                </p>
                <p className="text-sm text-slate-600">{kpi.descripcion}</p>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Widget Cumpleaños del Mes */}
      <section
        aria-labelledby="cumpleanos-heading"
        className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="cumpleanos-heading"
              className="text-2xl font-bold text-[#0F172A]"
            >
              🎂 Cumpleaños de {resumen.mesActualNombre}
            </h2>
            <p className="mt-1 text-base text-slate-600">
              Personas activas de la congregación ordenadas por día del mes.
            </p>
          </div>
          <span className="rounded-full bg-brand-teal/15 px-4 py-1.5 text-base font-bold text-brand-petrol">
            {resumen.cumpleanosDelMes.length} en este mes
          </span>
        </div>

        {resumen.cumpleanosDelMes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-base text-slate-600">
            No hay cumpleaños registrados con fecha de nacimiento para{" "}
            {resumen.mesActualNombre}.
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {resumen.cumpleanosDelMes.map((persona) => (
              <div
                key={persona.personaId}
                className={`flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center ${
                  persona.esHoy
                    ? "rounded-xl bg-amber-50/80 px-4 ring-1 ring-brand-amber"
                    : ""
                }`}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl font-bold ${
                      persona.esHoy
                        ? "bg-brand-amber text-white"
                        : "bg-brand-petrol/10 text-brand-petrol"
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
                        className="text-lg font-bold text-[#0F172A] hover:text-brand-petrol hover:underline"
                      >
                        {persona.nombreCompleto}
                      </Link>
                      {persona.esHoy ? (
                        <span className="rounded-full bg-brand-amber px-3 py-0.5 text-sm font-bold text-white">
                          ¡Hoy!
                        </span>
                      ) : null}
                    </div>
                    <p className="text-base text-slate-600">
                      Cumple {persona.edadQueCumple} años · {persona.telefono}
                    </p>
                  </div>
                </div>

                <a
                  href={construirEnlaceSaludoWhatsApp(persona)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 text-base font-bold text-white transition hover:bg-emerald-800"
                >
                  <span aria-hidden="true">💬</span>
                  <span>Saludar por WhatsApp</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
