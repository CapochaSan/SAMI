"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { ApiClientError } from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import {
  LoginRequestSchema,
  SolicitarCodigoRegistroSchema,
  VerificarCodigoYCrearUsuarioSchema
} from "../../shared/contracts";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import { useAuth } from "./AuthContext";
import { OtpCodeInput } from "./OtpCodeInput";

type ModoAuth = "login" | "registro_email" | "registro_otp";

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          prompt: () => void;
        };
      };
    };
  }
}

export function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenInvitacionUrl = searchParams.get("invitacion") ?? "";

  const { usuario, login, aplicarSesionAuth, avisoSesion, limpiarAvisoSesion } =
    useAuth();

  const [modo, setModo] = useState<ModoAuth>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [codigoOtp, setCodigoOtp] = useState("");
  const [mensajeInfo, setMensajeInfo] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Si llega con ?invitacion=... y ya está logueado, redirige a dashboard
  useEffect(() => {
    if (usuario) {
      if (tokenInvitacionUrl && usuario.estadoVinculacion === "SIN_IGLESIA") {
        void samiWebApi
          .aceptarInvitacion(tokenInvitacionUrl)
          .then((res) => aplicarSesionAuth(res, true))
          .catch(() => router.replace("/dashboard"));
      } else {
        router.replace("/dashboard");
      }
    }
  }, [usuario, router, tokenInvitacionUrl, aplicarSesionAuth]);

  // Cargar SDK de Google Identity Services si NEXT_PUBLIC_GOOGLE_CLIENT_ID está configurado
  useEffect(() => {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
    if (!clientId || typeof window === "undefined") return;
    if (document.getElementById("google-gsi-script")) return;

    const script = document.createElement("script");
    script.id = "google-gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, []);

  async function manejarLogin(event: FormEvent) {
    event.preventDefault();
    setErrorGeneral(null);
    setMensajeInfo(null);
    limpiarAvisoSesion();

    const validacion = LoginRequestSchema.safeParse({ email, password });
    if (!validacion.success) {
      setErrorGeneral({
        message:
          validacion.error.issues[0]?.message ??
          "Por favor, revisá los datos ingresados."
      });
      return;
    }

    setEnviando(true);
    try {
      await login(validacion.data.email, validacion.data.password);
    } catch (error) {
      setErrorGeneral(
        error instanceof ApiClientError
          ? { message: error.message, detail: error.detail || undefined }
          : {
              message: "No pudimos iniciar tu sesión en este momento.",
              detail: "Intentá nuevamente en unos segundos."
            }
      );
    } finally {
      setEnviando(false);
    }
  }

  async function manejarSolicitarCodigo(event: FormEvent) {
    event.preventDefault();
    setErrorGeneral(null);
    setMensajeInfo(null);

    const validacion = SolicitarCodigoRegistroSchema.safeParse({ email });
    if (!validacion.success) {
      setErrorGeneral({
        message:
          validacion.error.issues[0]?.message ??
          "El correo electrónico no es válido."
      });
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.solicitarCodigoRegistro(
        validacion.data.email
      );
      setMensajeInfo(res.mensaje);
      setCodigoOtp("");
      setModo("registro_otp");
    } catch (error) {
      setErrorGeneral(
        error instanceof ApiClientError
          ? { message: error.message, detail: error.detail || undefined }
          : { message: "No pudimos enviar el código de verificación." }
      );
    } finally {
      setEnviando(false);
    }
  }

  async function manejarVerificarCodigo(event: FormEvent) {
    event.preventDefault();
    setErrorGeneral(null);

    const validacion = VerificarCodigoYCrearUsuarioSchema.safeParse({
      email,
      codigo: codigoOtp,
      password
    });
    if (!validacion.success) {
      setErrorGeneral({
        message:
          validacion.error.issues[0]?.message ??
          "Revisá el código de 6 dígitos y tu contraseña."
      });
      return;
    }

    setEnviando(true);
    try {
      const res = await samiWebApi.verificarCodigoYCrearUsuario(
        validacion.data
      );
      aplicarSesionAuth(res, true);
    } catch (error) {
      setErrorGeneral(
        error instanceof ApiClientError
          ? { message: error.message, detail: error.detail || undefined }
          : { message: "No pudimos completar la creación de tu cuenta." }
      );
    } finally {
      setEnviando(false);
    }
  }

  function manejarContinuarConGoogle() {
    setErrorGeneral(null);
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();

    if (!clientId || !window.google?.accounts?.id) {
      setErrorGeneral({
        message:
          "El acceso con Google todavía no tiene un GOOGLE_CLIENT_ID configurado en este entorno local.",
        detail:
          "Configurá NEXT_PUBLIC_GOOGLE_CLIENT_ID en apps/web/.env.local y GOOGLE_CLIENT_ID en apps/api/.env, o creá tu cuenta con correo y código de 6 dígitos."
      });
      return;
    }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: (resp) => {
        if (!resp.credential) return;
        setEnviando(true);
        void samiWebApi
          .loginConGoogle(resp.credential)
          .then((authRes) => aplicarSesionAuth(authRes, true))
          .catch((err) => {
            setErrorGeneral(
              err instanceof ApiClientError
                ? { message: err.message, detail: err.detail || undefined }
                : { message: "No pudimos validar tu sesión con Google." }
            );
          })
          .finally(() => setEnviando(false));
      }
    });

    window.google.accounts.id.prompt();
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F9F7F3] px-4 py-10 dark:bg-[#141615]">
      <div className="w-full max-w-md rounded-2xl border border-[#E7E5E0] bg-white p-7 sm:p-8 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandLogo variant="horizontal" theme="auto" />
          <p className="mt-3 text-base text-[#57534E] dark:text-stone-300">
            Portal Pastoral · Iglesia Río de Vida (Río II)
          </p>
        </div>

        {tokenInvitacionUrl ? (
          <div className="mb-5 rounded-xl border border-brand-teal bg-brand-teal/10 p-4 text-base font-semibold text-brand-petrol dark:text-brand-teal">
            ✉ Tenés una invitación lista. Iniciá sesión o creá tu cuenta con el
            correo invitado para sumarte automáticamente.
          </div>
        ) : null}

        {avisoSesion ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-brand-amber bg-amber-50 p-4 text-base font-semibold text-amber-950 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {avisoSesion}
          </div>
        ) : null}

        {mensajeInfo ? (
          <div
            role="status"
            className="mb-5 rounded-xl border border-emerald-500 bg-emerald-50 p-4 text-base font-semibold text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            ✓ {mensajeInfo}
          </div>
        ) : null}

        {errorGeneral ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-base text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            <p className="font-bold">{errorGeneral.message}</p>
            {errorGeneral.detail ? (
              <p className="mt-1 text-sm font-normal">{errorGeneral.detail}</p>
            ) : null}
          </div>
        ) : null}

        {modo === "login" ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void manejarLogin(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Correo electrónico
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="pastor@riodevida.org"
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] placeholder:text-stone-400 focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
                >
                  Contraseña
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresá tu contraseña"
                  className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] placeholder:text-stone-400 focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
                />
              </div>

              <button
                type="submit"
                disabled={enviando}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
              >
                <span aria-hidden="true">→</span>
                <span>{enviando ? "Ingresando..." : "Iniciar Sesión"}</span>
              </button>
            </form>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E7E5E0] dark:border-[#2E3331]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-sm font-semibold text-[#57534E] dark:bg-[#1E2120] dark:text-stone-400">
                  o también podés
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={enviando}
              onClick={manejarContinuarConGoogle}
              className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-xl border-[1.5px] border-[#E7E5E0] bg-white px-5 text-base font-bold text-[#18181B] transition hover:border-brand-petrol hover:bg-[#F9F7F3] dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F9F7F3] text-base font-extrabold text-[#005A70]"
              >
                G
              </span>
              <span>Continuar con Google</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorGeneral(null);
                setMensajeInfo(null);
                setModo("registro_email");
              }}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl border-[1.5px] border-brand-petrol bg-[#F9F7F3] px-5 text-base font-bold text-brand-petrol transition hover:bg-brand-petrol/10 dark:border-brand-teal dark:bg-[#141615] dark:text-brand-teal"
            >
              <span aria-hidden="true">✉</span>
              <span>Crear usuario con correo</span>
            </button>
          </div>
        ) : modo === "registro_email" ? (
          <form
            onSubmit={(e) => void manejarSolicitarCodigo(e)}
            className="space-y-4"
          >
            <div>
              <h1 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
                Crear cuenta con correo
              </h1>
              <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                Te enviaremos un código de 6 dígitos para verificar tu correo y
                explorar SAMI en modo demostración o aceptar una invitación.
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Tu correo electrónico
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu.correo@ejemplo.com"
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <button
              type="submit"
              disabled={enviando}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              <span aria-hidden="true">✉</span>
              <span>
                {enviando ? "Enviando código..." : "Enviar código de 6 dígitos"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorGeneral(null);
                setModo("login");
              }}
              className="min-h-[48px] w-full rounded-xl border border-[#E7E5E0] text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              ← Volver a Iniciar Sesión
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => void manejarVerificarCodigo(e)}
            className="space-y-5"
          >
            <div>
              <h1 className="text-xl font-bold text-[#18181B] dark:text-[#F4F4F5]">
                Ingresá el código de 6 dígitos
              </h1>
              <p className="mt-1 text-base text-[#57534E] dark:text-stone-300">
                Enviado a <strong>{email}</strong>. Podés escribirlo o pegarlo
                con <strong>Ctrl+V</strong>.
              </p>
            </div>

            <OtpCodeInput
              value={codigoOtp}
              onChange={setCodigoOtp}
              disabled={enviando}
            />

            <div>
              <label
                htmlFor="reg-password"
                className="mb-1.5 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
              >
                Elegí tu contraseña (mín. 8 caracteres)
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Creá una contraseña segura"
                className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] focus:border-brand-petrol focus:outline-none dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5]"
              />
            </div>

            <button
              type="submit"
              disabled={enviando || codigoOtp.length < 6}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
            >
              <span aria-hidden="true">✓</span>
              <span>
                {enviando ? "Verificando..." : "Verificar y Crear Cuenta"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorGeneral(null);
                setModo("registro_email");
              }}
              className="min-h-[48px] w-full rounded-xl border border-[#E7E5E0] text-base font-bold text-[#57534E] dark:border-[#2E3331] dark:text-stone-300"
            >
              ← Cambiar correo o reenviar código
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
