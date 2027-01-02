"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Clock,
  ExternalLink,
  HeartHandshake,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Phone
} from "lucide-react";
import { useState } from "react";
import { formatWhatsAppUrl } from "@sami/contracts";
import { samiWebApi } from "../../shared/api/sami-api";
import { validarUrlHttpsSegura } from "../../shared/contracts";
import { samiQueryKeys } from "../../shared/query/sami-query-client";
import { SolicitarAcompanamientoModal } from "./SolicitarAcompanamientoModal";

export function PortalInfoView() {
  const [modalAcompanamiento, setModalAcompanamiento] = useState(false);

  const infoQuery = useQuery({
    queryKey: samiQueryKeys.portalInfo(),
    queryFn: () => samiWebApi.obtenerPortalInfo()
  });

  const data = infoQuery.data;
  const infoPortal = data?.infoPortal;
  const horariosSincronizados = data?.horariosSincronizados ?? [];
  const horariosManuales = infoPortal?.horariosHabituales ?? [];
  const contactos = data?.contactos ?? [];
  const mapaUrlValida =
    infoPortal?.mapaUrl && validarUrlHttpsSegura(infoPortal.mapaUrl)
      ? infoPortal.mapaUrl
      : null;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--text)] sm:text-2xl">
          <Info
            className="h-5 w-5 text-[#005A70] dark:text-[#67C6D4]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Información Útil y Contactos</span>
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Horarios de reunión, ubicación del templo y vías de contacto de{" "}
          {data?.iglesiaNombre ?? "Iglesia Río de Vida"}.
        </p>
      </header>

      {infoQuery.isLoading ? (
        <div className="space-y-3">
          <div className="h-32 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
          <div className="h-40 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
        </div>
      ) : (
        <>
          {/* Horarios habituales (sincronizados con Agenda + recesos/excepciones) */}
          <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--text)]">
              <Clock
                className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                aria-hidden="true"
              />
              <span>Horarios Habituales de Reunión</span>
            </h2>

            {horariosSincronizados.length > 0 ? (
              <ul className="divide-y divide-[var(--border)]">
                {horariosSincronizados.map((h) => (
                  <li
                    key={h.cronogramaId}
                    className="flex flex-col justify-between gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold text-[var(--text)]">
                          {h.titulo}
                        </p>
                        {h.ministerioNombre ? (
                          <span className="rounded-full bg-[var(--surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            {h.ministerioNombre}
                          </span>
                        ) : null}
                      </div>
                      {h.lugar ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {h.lugar}
                        </p>
                      ) : null}
                      {h.avisoEstado ? (
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            h.estado === "CANCELADA"
                              ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200"
                              : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                          }`}
                        >
                          {h.avisoEstado}
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-[#005A70] tabular-nums dark:text-[#7DD3DF]">
                      {h.frecuenciaTexto} · {h.horarioTexto}
                    </span>
                  </li>
                ))}
              </ul>
            ) : horariosManuales.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                Aún no se cargaron horarios habituales.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {horariosManuales.map((h, idx) => (
                  <li
                    key={`${h.dia}-${h.horario}-${idx}`}
                    className="flex flex-col justify-between gap-1 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="text-[15px] font-semibold text-[var(--text)]">
                        {h.titulo}
                      </p>
                      {h.lugar ? (
                        <p className="text-xs text-[var(--text-muted)]">
                          {h.lugar}
                        </p>
                      ) : null}
                    </div>
                    <span className="text-sm font-semibold text-[#005A70] tabular-nums dark:text-[#7DD3DF]">
                      {h.dia} · {h.horario} hs
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Dirección y Google Maps */}
          {infoPortal?.direccion || mapaUrlValida ? (
            <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-[16px] font-semibold text-[var(--text)]">
                <MapPin
                  className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]"
                  aria-hidden="true"
                />
                <span>Ubicación del Templo</span>
              </h2>
              {infoPortal?.direccion ? (
                <p className="text-[15px] text-[var(--text)]">
                  {infoPortal.direccion}
                </p>
              ) : null}
              {mapaUrlValida ? (
                <a
                  href={mapaUrlValida}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#005A70] px-4 text-sm font-semibold text-white transition hover:bg-[#004657]"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Abrir en Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              ) : null}
            </section>
          ) : null}

          {/* Contactos importantes */}
          <section className="space-y-3">
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text)]">
              Contactos Importantes
            </h2>

            {contactos.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-6 text-center text-sm text-[var(--text-muted)]">
                No hay contactos publicados por el momento.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {contactos.map((c) => {
                  const waHref = c.whatsapp
                    ? formatWhatsAppUrl(c.whatsapp)
                    : null;
                  const telHref = c.telefono
                    ? `tel:${c.telefono.replace(/[^\d+]/g, "")}`
                    : null;
                  return (
                    <article
                      key={c.id}
                      className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4"
                    >
                      <div className="space-y-0.5">
                        <h3 className="text-[15.5px] font-semibold text-[var(--text)]">
                          {c.area}
                        </h3>
                        {c.nombre ? (
                          <p className="text-sm font-medium text-[#005A70] dark:text-[#7DD3DF]">
                            {c.nombre}
                          </p>
                        ) : null}
                        {c.descripcion ? (
                          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                            {c.descripcion}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {telHref ? (
                          <a
                            href={telHref}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] tabular-nums transition hover:opacity-85"
                          >
                            <Phone className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                            <span>Llamar</span>
                          </a>
                        ) : null}
                        {waHref ? (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2F6B5D] px-3.5 text-xs font-semibold text-white transition hover:bg-[#245449]"
                          >
                            <MessageCircle className="h-4 w-4" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </a>
                        ) : null}
                        {c.email ? (
                          <a
                            href={`mailto:${c.email}`}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:opacity-85"
                          >
                            <Mail className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                            <span>Correo</span>
                          </a>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Solicitar acompañamiento pastoral (RN-06) */}
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]">
                  <HeartHandshake className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-semibold text-[var(--text)]">
                    Solicitar acompañamiento pastoral
                  </h2>
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    ¿Necesitás oración, una charla personal o consejería? Escribinos de forma confidencial.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalAcompanamiento(true)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-[#2F6B5D]/40 bg-[#E9F2EC] px-4 text-xs font-semibold text-[#2F6B5D] transition hover:opacity-90 dark:border-[#7EC7B4]/30 dark:bg-[#1A2F24] dark:text-[#7EC7B4]"
              >
                Escribir al equipo pastoral
              </button>
            </div>
          </section>
        </>
      )}

      <SolicitarAcompanamientoModal
        open={modalAcompanamiento}
        onClose={() => setModalAcompanamiento(false)}
      />
    </div>
  );
}
