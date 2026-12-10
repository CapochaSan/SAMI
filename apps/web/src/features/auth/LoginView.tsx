"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError } from "../../shared/api/http-client";
import { LoginRequestSchema } from "../../shared/contracts";
import { BrandLogo } from "../../shared/ui/BrandLogo";
import { useAuth } from "./AuthContext";

export function LoginView() {
  const router = useRouter();
  const { usuario, login, avisoSesion, limpiarAvisoSesion } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [erroresCampo, setErroresCampo] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [errorGeneral, setErrorGeneral] = useState<{
    message: string;
    detail?: string;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (usuario) {
      router.replace("/dashboard");
    }
  }, [usuario, router]);

  async function manejarSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorGeneral(null);
    limpiarAvisoSesion();

    const validacion = LoginRequestSchema.safeParse({ email, password });
    if (!validacion.success) {
      const nuevos: { email?: string; password?: string } = {};
      for (const issue of validacion.error.issues) {
        const campo = issue.path[0];
        if (campo === "email" && !nuevos.email) nuevos.email = issue.message;
        if (campo === "password" && !nuevos.password) {
          nuevos.password = issue.message;
        }
      }
      setErroresCampo(nuevos);
      return;
    }

    setErroresCampo({});
    setEnviando(true);
    try {
      await login(validacion.data.email, validacion.data.password);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorGeneral({
          message: error.message,
          detail: error.detail || undefined
        });
      } else {
        setErrorGeneral({
          message: "No pudimos iniciar tu sesión en este momento.",
          detail: "Intentá nuevamente en unos segundos."
        });
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F9F7F3] px-4 py-12 dark:bg-[#141615]">
      <div className="w-full max-w-md rounded-2xl border border-[#E7E5E0] bg-white p-8 dark:border-[#2E3331] dark:bg-[#1E2120]">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandLogo variant="horizontal" theme="auto" />
          <p className="mt-4 text-base text-[#57534E] dark:text-stone-300">
            Portal Pastoral y Administrativo · Iglesia Río de Vida (Río II)
          </p>
        </div>

        {avisoSesion ? (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-brand-amber bg-amber-50 p-4 text-base font-semibold text-amber-950 dark:bg-amber-950/40 dark:text-amber-200"
          >
            {avisoSesion}
          </div>
        ) : null}

        {errorGeneral ? (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-300 bg-red-50 p-4 text-base text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
          >
            <p className="font-bold">{errorGeneral.message}</p>
            {errorGeneral.detail ? (
              <p className="mt-1 text-base font-normal">
                {errorGeneral.detail}
              </p>
            ) : null}
          </div>
        ) : null}

        <form onSubmit={(e) => void manejarSubmit(e)} className="space-y-5">
          <div>
            <label
              htmlFor="login-email"
              className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="pastor@riodevida.org"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] placeholder:text-stone-400 focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20 dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5] dark:placeholder:text-stone-500"
            />
            {erroresCampo.email ? (
              <p className="mt-1.5 text-base font-semibold text-red-700 dark:text-red-400">
                {erroresCampo.email}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-2 block text-lg font-semibold text-[#18181B] dark:text-[#F4F4F5]"
            >
              Contraseña
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ingresá tu contraseña"
              className="min-h-[48px] w-full rounded-xl border-[1.5px] border-stone-400 bg-white px-4 text-lg text-[#18181B] placeholder:text-stone-400 focus:border-brand-petrol focus:outline-none focus:ring-2 focus:ring-brand-petrol/20 dark:border-[#3A403E] dark:bg-[#141615] dark:text-[#F4F4F5] dark:placeholder:text-stone-500"
            />
            {erroresCampo.password ? (
              <p className="mt-1.5 text-base font-semibold text-red-700 dark:text-red-400">
                {erroresCampo.password}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={enviando}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-petrol px-6 text-lg font-bold text-white transition hover:bg-brand-petrol-dark disabled:opacity-60"
          >
            <span aria-hidden="true">→</span>
            <span>{enviando ? "Ingresando..." : "Ingresar"}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
