import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Lock, Tent } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Card } from "@/components/ui/Card";
import { formatDateAR } from "@/lib/format";
import { authService } from "@/services/auth.service";
import { campamentosAdapter } from "@/services/campamentos.adapter";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ROL_EQUIPO_LABELS,
  type InvitacionExternaPublicaDto
} from "@/types/campamentos";

export function ExternalInvitePage({
  token,
  onAccepted
}: {
  token: string;
  onAccepted: (campamentoId: string) => void;
}) {
  const [info, setInfo] = useState<InvitacionExternaPublicaDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    campamentosAdapter
      .obtenerInvitacionPublica(token)
      .then((res) => {
        if (!cancelled) setInfo(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "No se pudo validar la invitación."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setError(null);
    setSubmitting(true);
    try {
      const authRes = await campamentosAdapter.aceptarInvitacionPublica(token, {
        ...(password.trim().length > 0 ? { password: password.trim() } : {})
      });
      useAuthStore
        .getState()
        .setSession(authRes.accessToken, authRes.refreshToken, authRes.usuario);
      try {
        const fresh = await authService.me();
        useAuthStore.getState().updateUser(fresh);
      } catch {
        // keep initial user
      }
      useAppStore.getState().setActiveCampamentoId(info.campamentoId);
      useAppStore.getState().setActiveSection("dashboard");
      onAccepted(info.campamentoId);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo aceptar la invitación. Si es una cuenta nueva, ingresá una contraseña de al menos 8 caracteres."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-8 text-[var(--text)]">
      <div className="w-full max-w-md space-y-5">
        <BrandLogo variant="login" />

        <Card className="border-[var(--border)] bg-[var(--surface)] p-6 shadow-none">
          {loading ? (
            <p className="py-6 text-center text-[15px] text-[var(--text-muted)]">
              Validando invitación...
            </p>
          ) : error && !info ? (
            <div className="space-y-4 text-center">
              <p className="text-[16px] font-bold">Invitación no disponible</p>
              <p className="text-[14px] text-[var(--text-muted)]">{error}</p>
              <a
                href="/"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white"
              >
                Ir al inicio de sesión
              </a>
            </div>
          ) : info && info.estado !== "VIGENTE" ? (
            <div className="space-y-3 text-center">
              <p className="text-[18px] font-bold">
                Invitación {info.estado.toLowerCase()}
              </p>
              <p className="text-[14px] text-[var(--text-muted)]">
                Este enlace para <strong>{info.campamentoNombre}</strong> ya no está activo.
              </p>
              <a
                href="/"
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[var(--primary)] text-[14px] font-semibold text-white"
              >
                Ir al inicio de sesión
              </a>
            </div>
          ) : info ? (
            <form onSubmit={handleAccept} className="space-y-4">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Tent className="h-6 w-6" />
                </div>
                <h2 className="text-[20px] font-bold">¡Te invitaron al equipo!</h2>
                <p className="mt-1 text-[14px] text-[var(--text-muted)]">
                  <strong>{info.campamentoNombre}</strong> · Rol:{" "}
                  <strong className="text-[var(--primary)]">
                    {ROL_EQUIPO_LABELS[info.rolCampamento]}
                  </strong>
                </p>
                <p className="mt-0.5 text-[12px] tabular-nums text-[var(--text-muted)]">
                  Vence el {formatDateAR(info.expiraEn)}
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold">
                  Contraseña (solo si aún no tenés cuenta en SAMI)
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-3 text-[16px]"
                  />
                </div>
                <p className="mt-1.5 text-[12px] text-[var(--text-muted)]">
                  Si ya tenés cuenta en SAMI con ese correo, dejá este campo vacío y tus roles previos se conservarán intactos.
                </p>
              </div>

              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary)] text-[15px] font-semibold text-white"
              >
                <CheckCircle2 className="h-5 w-5" />
                <span>{submitting ? "Aceptando..." : "Aceptar e ingresar"}</span>
              </button>
            </form>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
