"use client";

import {
  CheckCircle2,
  HeartHandshake,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  Users,
  X
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  MiSolicitudAcompanamientoDto,
  PreferenciaContactoAcompanamientoDto,
  TipoSolicitudAcompanamientoDto
} from "../../shared/contracts";

const TIPOS: Array<{ value: TipoSolicitudAcompanamientoDto; label: string }> = [
  { value: "ORACION", label: "Oración" },
  { value: "CHARLA_PERSONAL", label: "Charla personal" },
  { value: "CONSEJERIA", label: "Consejería" },
  { value: "VISITA", label: "Visita" },
  { value: "OTRO", label: "Otro" }
];

const PREFERENCIAS: Array<{
  value: PreferenciaContactoAcompanamientoDto;
  label: string;
  Icon: typeof MessageCircle;
}> = [
  { value: "WHATSAPP", label: "WhatsApp", Icon: MessageCircle },
  { value: "LLAMADA", label: "Llamada", Icon: Phone },
  { value: "PRESENCIAL", label: "Presencial", Icon: Users }
];

const ETIQUETA_ESTADO: Record<string, string> = {
  PENDIENTE: "Recibida",
  EN_CONTACTO: "En contacto",
  ATENDIDA: "Atendida",
  ARCHIVADA: "Finalizada"
};

export interface SolicitarAcompanamientoModalProps {
  open: boolean;
  onClose: () => void;
}

export function SolicitarAcompanamientoModal({
  open,
  onClose
}: SolicitarAcompanamientoModalProps) {
  const [mounted, setMounted] = useState(false);
  const [tipo, setTipo] = useState<TipoSolicitudAcompanamientoDto>("ORACION");
  const [mensaje, setMensaje] = useState("");
  const [preferencia, setPreferencia] =
    useState<PreferenciaContactoAcompanamientoDto>("WHATSAPP");
  const [disponibilidad, setDisponibilidad] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [historial, setHistorial] = useState<MiSolicitudAcompanamientoDto[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEnviado(false);
    void samiWebApi
      .listarMisSolicitudesAcompanamiento()
      .then((res) => setHistorial(res))
      .catch(() => setHistorial([]));
  }, [open]);

  if (!mounted || !open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const nueva = await samiWebApi.crearSolicitudAcompanamiento({
        tipo,
        mensaje: mensaje.trim() || null,
        preferenciaContacto: preferencia,
        disponibilidadHoraria: disponibilidad.trim() || null
      });
      setEnviado(true);
      setMensaje("");
      setDisponibilidad("");
      setHistorial((prev) => [nueva, ...prev]);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos enviar tu solicitud. Intentá nuevamente en unos minutos."
      );
    } finally {
      setEnviando(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-acompanamiento-modal"
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] sm:rounded-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#E9F2EC] text-[#2F6B5D] dark:bg-[#1A2F24] dark:text-[#7EC7B4]">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="titulo-acompanamiento-modal"
                className="text-base font-semibold text-[var(--text)]"
              >
                Solicitar acompañamiento pastoral
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Confidencial · Solo lo lee el equipo pastoral
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--surface-soft)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {enviado ? (
            <div className="space-y-3 rounded-2xl border border-[#BBE0C9] bg-[#E6F4EC] p-5 text-center dark:border-[#245238] dark:bg-[#142A1E]">
              <CheckCircle2
                className="mx-auto h-10 w-10 text-[#156A3B] dark:text-[#6EE7A0]"
                aria-hidden="true"
              />
              <h3 className="text-base font-semibold text-[#156A3B] dark:text-[#6EE7A0]">
                Tu solicitud fue recibida
              </h3>
              <p className="text-sm text-[#1F5A38] dark:text-[#A7E8BE]">
                Un pastor se va a poner en contacto con vos pronto.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2F6B5D] px-6 text-sm font-semibold text-white"
              >
                Cerrar
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error ? (
                <div
                  role="alert"
                  className="rounded-xl border border-[#F4C2C2] bg-[#FDECEC] px-3.5 py-2.5 text-sm text-[#991B1B]"
                >
                  {error}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Motivo / Tipo
                </label>
                <div className="flex flex-wrap gap-2">
                  {TIPOS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => setTipo(t.value)}
                      className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-semibold transition ${
                        tipo === t.value
                          ? "border-[#005A70] bg-[#005A70] text-white"
                          : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Mensaje breve (opcional)
                </span>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={mensaje}
                  onChange={(e) => setMensaje(e.target.value)}
                  placeholder="Contanos brevemente en qué podemos acompañarte..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] p-3 text-[16px] leading-relaxed text-[var(--text)] focus:border-[#005A70] focus:outline-none sm:text-sm"
                />
                <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Tu mensaje es confidencial y solo lo leerá el equipo pastoral.
                  </span>
                </span>
              </label>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--text-muted)]">
                  Preferencia de contacto
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PREFERENCIAS.map(({ value, label, Icon }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setPreferencia(value)}
                      className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition ${
                        preferencia === value
                          ? "border-[#2F6B5D] bg-[#2F6B5D] text-white"
                          : "border-[var(--border)] bg-[var(--surface-soft)] text-[var(--text)]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-[var(--text-muted)]">
                  Disponibilidad horaria (opcional)
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={disponibilidad}
                  onChange={(e) => setDisponibilidad(e.target.value)}
                  placeholder="Ej. Lunes a viernes después de las 18 hs"
                  className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 text-[16px] text-[var(--text)] focus:border-[#005A70] focus:outline-none sm:text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={enviando}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-sm font-semibold text-white transition hover:bg-[#004657] disabled:opacity-50"
              >
                {enviando ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{enviando ? "Enviando..." : "Enviar solicitud confidencial"}</span>
              </button>
            </form>
          )}

          {historial.length > 0 ? (
            <div className="space-y-2 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Mis solicitudes recientes
              </p>
              <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]">
                {historial.slice(0, 5).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <span className="text-[var(--text-muted)] tabular-nums">
                      {new Intl.DateTimeFormat("es-AR", {
                        timeZone: "America/Argentina/Cordoba",
                        day: "2-digit",
                        month: "short",
                        year: "numeric"
                      }).format(new Date(item.createdAt))}
                    </span>
                    <span className="rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--text)]">
                      {ETIQUETA_ESTADO[item.estado] ?? item.estado}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body
  );
}
