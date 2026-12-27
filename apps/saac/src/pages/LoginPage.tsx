import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, KeyRound, Lock, Mail, UserPlus, WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Card } from "@/components/ui/Card";
import { offlineDb } from "@/lib/db";
import { authService } from "@/services/auth.service";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || "";

type AuthView = "login" | "register_form" | "register_verify";

export function LoginPage() {
  const setSession = useAuthStore((s) => s.setSession);
  const lastOfflineUser = useAuthStore((s) => s.lastOfflineUser);
  const enterOfflineSession = useAuthStore((s) => s.enterOfflineSession);
  const isOnline = useAppStore((s) => s.isOnline);
  const setActiveCampamentoId = useAppStore((s) => s.setActiveCampamentoId);

  const [view, setView] = useState<AuthView>("login");
  const [hasOfflineSnapshot, setHasOfflineSnapshot] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regCode, setRegCode] = useState("");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!lastOfflineUser) {
      setHasOfflineSnapshot(false);
      return;
    }
    offlineDb.campamentos
      .count()
      .then((count) => setHasOfflineSnapshot(count > 0))
      .catch(() => setHasOfflineSnapshot(false));
  }, [lastOfflineUser]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || view !== "login") return;

    const handleCredential = async (response: { credential?: string }) => {
      if (!response.credential) {
        setError("Google no devolvió un token válido.");
        return;
      }
      setError(null);
      setLoading(true);
      try {
        const res = await authService.loginGoogle(response.credential);
        const me = await authService
          .me()
          .catch(() => res.usuario);
        // Set token first so me() works
        setSession(res.accessToken, res.refreshToken, me);
        try {
          const fresh = await authService.me();
          useAuthStore.getState().updateUser(fresh);
        } catch {
          // keep initial user
        }
        setActiveCampamentoId(null);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "No se pudo iniciar sesión con Google."
        );
      } finally {
        setLoading(false);
      }
    };

    const renderBtn = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleCredential
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "signin_with",
        locale: "es",
        width: 320
      });
    };

    if (window.google?.accounts?.id) {
      renderBtn();
      return;
    }

    const id = "google-gsi-client";
    let script = document.getElementById(id) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = id;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", renderBtn);
    return () => script?.removeEventListener("load", renderBtn);
  }, [setActiveCampamentoId, setSession, view]);

  const applyLogin = async (res: {
    accessToken: string;
    refreshToken: string;
    usuario: Parameters<typeof setSession>[2];
  }) => {
    setActiveCampamentoId(null);
    setSession(res.accessToken, res.refreshToken, res.usuario);
    try {
      const fresh = await authService.me();
      useAuthStore.getState().updateUser(fresh);
    } catch {
      // keep initial profile
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.login(email, password);
      await applyLogin(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "El correo o la contraseña no son correctos."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.solicitarCodigo(regEmail);
      setInfoMsg(
        res.mensaje ||
          `Te enviamos un código de 6 dígitos a ${res.email} (válido por ${res.expiraEnMinutos} min).`
      );
      setView("register_verify");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No pudimos enviar el código."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.verificarCodigo({
        email: regEmail,
        codigo: regCode,
        password: regPassword
      });
      await applyLogin(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "El código no es válido o expiró."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 py-8 text-[var(--text)]">
      <div className="w-full max-w-md space-y-5">
        <BrandLogo variant="login" />

        <Card className="border-[var(--border)] bg-[var(--surface)] p-6 shadow-none">
          {view === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nombre@iglesia.org"
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-3 text-[16px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-3 text-[16px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-[15px] font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {loading ? "Ingresando..." : "Iniciar sesión"}
              </button>

              {GOOGLE_CLIENT_ID && (
                <div className="flex flex-col items-center gap-2 pt-2">
                  <div ref={googleBtnRef} />
                </div>
              )}

              <div className="border-t border-[var(--border)] pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setView("register_form");
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border)] text-[14px] font-medium text-[var(--text)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <UserPlus className="h-4 w-4" strokeWidth={1.75} />
                  <span>Crear cuenta con código por correo</span>
                </button>
              </div>
            </form>
          )}

          {view === "register_form" && (
            <form onSubmit={handleRequestCode} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("login");
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver al inicio de sesión
              </button>
              <h2 className="text-[18px] font-bold text-[var(--text)]">
                Registro con código OTP
              </h2>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="nombre@iglesia.org"
                  className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] outline-none focus:border-[var(--primary)]"
                />
              </div>
              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-xl bg-[var(--primary)] text-[15px] font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {loading ? "Enviando..." : "Enviar código"}
              </button>
            </form>
          )}

          {view === "register_verify" && (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setView("register_form");
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-[13px] font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <ArrowLeft className="h-4 w-4" />
                Cambiar correo
              </button>
              {infoMsg && (
                <p className="rounded-xl border border-[var(--border)] bg-[var(--primary-soft)] px-3 py-2 text-[13px] text-[var(--primary)]">
                  {infoMsg}
                </p>
              )}
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                  Código de 6 dígitos
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={regCode}
                    onChange={(e) => setRegCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="123456"
                    className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-3 text-[16px] tracking-widest tabular-nums outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-[var(--text)]">
                  Nueva contraseña (mín. 8 caracteres)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-[16px] outline-none focus:border-[var(--primary)]"
                />
              </div>
              {error && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-xl bg-[var(--primary)] text-[15px] font-semibold text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-60"
              >
                {loading ? "Verificando..." : "Confirmar y entrar"}
              </button>
            </form>
          )}
        </Card>

        {!isOnline && hasOfflineSnapshot && (
          <button
            type="button"
            onClick={() => enterOfflineSession()}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 text-[14px] font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <WifiOff className="h-4 w-4" />
            <span>Entrar con datos guardados (modo offline)</span>
          </button>
        )}
      </div>
    </div>
  );
}
