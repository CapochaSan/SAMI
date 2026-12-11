"use client";

import { ArrowLeft, Lock, Mail, User, UserPlus } from "lucide-react";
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
          "El acceso con Google todavía no tiene un GOOGLE_CLIENT_ID configurado en este entorno.",
        detail:
          "Configurá NEXT_PUBLIC_GOOGLE_CLIENT_ID en apps/web/.env.local y GOOGLE_CLIENT_ID en apps/api/.env, o creá tu cuenta con correo."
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F0] px-4 py-10 dark:bg-[#141514]">
      <div className="mb-6">
        <BrandLogo variant="login" />
      </div>

      {/* Tarjeta central blanca calco exacto de SAAC (max-w-[420px]) */}
      <div className="w-full max-w-[420px] rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-7">
        {tokenInvitacionUrl ? (
          <div className="mb-4 rounded-xl bg-[#E6F2F4] px-4 py-3 text-sm font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]">
            Tenés una invitación pendiente. Iniciá sesión o creá tu cuenta con
            el correo invitado para vincularla.
          </div>
        ) : null}

        {avisoSesion ? (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-[#FEF3E6] px-4 py-3 text-sm font-medium text-[#B45309] dark:bg-amber-950/50 dark:text-amber-200"
          >
            {avisoSesion}
          </div>
        ) : null}

        {mensajeInfo ? (
          <div
            role="status"
            className="mb-4 rounded-xl bg-[#E6F2F4] px-4 py-3 text-sm font-medium text-[#005A70] dark:bg-[#005A70]/25 dark:text-[#67C6D4]"
          >
            {mensajeInfo}
          </div>
        ) : null}

        {errorGeneral ? (
          <div
            role="alert"
            className="mb-4 rounded-xl bg-[#FDECEC] px-4 py-3 text-sm text-[#B91C1C] dark:bg-red-950/50 dark:text-red-200"
          >
            <p className="font-semibold">{errorGeneral.message}</p>
            {errorGeneral.detail ? (
              <p className="mt-1 opacity-90">{errorGeneral.detail}</p>
            ) : null}
          </div>
        ) : null}

        {modo === "login" ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void manejarLogin(e)} className="space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1.5 block text-[14px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Usuario o Correo
                </label>
                <div className="relative">
                  <User
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Tu correo o usuario"
                    className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#9E9B93] dark:focus:bg-[#1C1E1D]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 block text-[14px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
                >
                  Contraseña
                </label>
                <div className="relative">
                  <Lock
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                  />
                  <input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] transition focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE] dark:placeholder:text-[#9E9B93] dark:focus:bg-[#1C1E1D]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={enviando}
                className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
              >
                {enviando ? "Ingresando..." : "Iniciar Sesión"}
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                setErrorGeneral(null);
                setMensajeInfo(null);
                setModo("registro_email");
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-[#005A70] bg-white px-5 text-base font-semibold text-[#005A70] transition hover:bg-[#E6F2F4]/60 dark:border-[#0E7490] dark:bg-transparent dark:text-[#67C6D4] dark:hover:bg-[#005A70]/20"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Crear Usuario con Correo</span>
            </button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#EFECE6] dark:border-[#2B2E2C]" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-[#78746C] dark:bg-[#1C1E1D] dark:text-[#9E9B93]">
                  O CONTINUÁ CON
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={enviando}
              onClick={manejarContinuarConGoogle}
              className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full border border-[#E6E3DC] bg-white px-5 text-base font-medium text-[#1C1B18] transition hover:bg-[#F7F5F0] dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE] dark:hover:bg-[#2E312F]"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F2EFE9] text-sm font-bold text-[#005A70] dark:bg-[#1C1E1D] dark:text-[#67C6D4]"
              >
                G
              </span>
              <span>Iniciar sesión con Google</span>
            </button>
          </div>
        ) : modo === "registro_email" ? (
          <form
            onSubmit={(e) => void manejarSolicitarCodigo(e)}
            className="space-y-4"
          >
            <div>
              <h2 className="text-[18px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Crear cuenta con correo
              </h2>
              <p className="mt-1 text-[14px] text-[#6E6B63] dark:text-[#9E9B93]">
                Te enviaremos un código de 6 dígitos para verificar tu dirección
                y comenzar en modo demostración o aceptar una invitación.
              </p>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="mb-1.5 block text-[14px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                Tu correo electrónico
              </label>
              <div className="relative">
                <Mail
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78746C]"
                />
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu.correo@ejemplo.com"
                  className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] pl-10 pr-4 text-base text-[#1C1B18] placeholder:text-[#78746C] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={enviando}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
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
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5F3EE] text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Volver a Iniciar Sesión</span>
            </button>
          </form>
        ) : (
          <form
            onSubmit={(e) => void manejarVerificarCodigo(e)}
            className="space-y-5"
          >
            <div>
              <h2 className="text-[18px] font-semibold text-[#1C1B18] dark:text-[#F3F2EE]">
                Ingresá el código de 6 dígitos
              </h2>
              <p className="mt-1 text-[14px] text-[#6E6B63] dark:text-[#9E9B93]">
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
                className="mb-1.5 block text-[14px] font-medium text-[#1C1B18] dark:text-[#F3F2EE]"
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
                className="min-h-[48px] w-full rounded-xl border border-transparent bg-[#F2EFE9] px-4 text-base text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <button
              type="submit"
              disabled={enviando || codigoOtp.length < 6}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              {enviando ? "Verificando..." : "Verificar y Crear Cuenta"}
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorGeneral(null);
                setModo("registro_email");
              }}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5F3EE] text-sm font-semibold text-[#1C1B18] transition hover:bg-[#EAE6DE] dark:bg-[#242725] dark:text-[#F3F2EE]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Cambiar correo o reenviar código</span>
            </button>
          </form>
        )}
      </div>

      <p className="mt-6 text-center text-[13px] text-[#78746C] dark:text-[#9E9B93]">
        Acompañá a cada persona de tu congregación con orden, cercanía y cuidado
        pastoral.
      </p>
    </div>
  );
}
