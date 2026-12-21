"use client";

import { ArrowRight, CheckCircle2, KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { useAuth } from "../../features/auth/AuthContext";
import {
  ApiClientError,
  limpiarCacheYAlmacenamientoDemo
} from "../../shared/api/http-client";
import { samiWebApi } from "../../shared/api/sami-api";
import { BrandLogo } from "../../shared/ui/BrandLogo";

const PENDING_JOIN_CODE_KEY = "sami_pending_join_code";

function UnirsePorCodigoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { usuario, cargando, aplicarSesionAuth } = useAuth();

  const codigoUrl = (searchParams.get("codigo") ?? "").trim().toUpperCase();
  const [codigo, setCodigo] = useState(codigoUrl);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (codigoUrl) {
      setCodigo(codigoUrl);
      window.sessionStorage.setItem(PENDING_JOIN_CODE_KEY, codigoUrl);
    } else {
      const guardado =
        window.sessionStorage.getItem(PENDING_JOIN_CODE_KEY) ?? "";
      if (guardado) {
        setCodigo(guardado.toUpperCase());
      }
    }
  }, [codigoUrl]);

  useEffect(() => {
    if (cargando) return;
    if (!usuario) {
      if (codigoUrl && typeof window !== "undefined") {
        window.sessionStorage.setItem(PENDING_JOIN_CODE_KEY, codigoUrl);
      }
      router.replace(
        codigoUrl
          ? `/login?codigo=${encodeURIComponent(codigoUrl)}`
          : "/login"
      );
    }
  }, [cargando, usuario, codigoUrl, router]);

  async function manejarConfirmar(e: FormEvent) {
    e.preventDefault();
    const limpio = codigo.trim().toUpperCase();
    if (!limpio) {
      setError("Ingresá un código válido para continuar.");
      return;
    }

    setEnviando(true);
    setError(null);
    try {
      const res = await samiWebApi.unirsePorCodigo({ codigo: limpio });
      if (res.accessToken && res.refreshToken && res.usuario) {
        aplicarSesionAuth(
          {
            accessToken: res.accessToken,
            refreshToken: res.refreshToken,
            expiresIn: res.expiresIn ?? 900,
            usuario: res.usuario
          },
          false
        );
      }
      await limpiarCacheYAlmacenamientoDemo();
      setMensajeOk(res.mensaje);
      window.location.assign("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "No pudimos vincular tu cuenta con ese código."
      );
    } finally {
      setEnviando(false);
    }
  }

  if (cargando || !usuario) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] px-4 dark:bg-[#141615]">
        <div className="w-full max-w-md rounded-2xl border border-[#E6E3DC] bg-white p-6 text-center shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D]">
          <p className="text-sm font-medium text-[#6E6B63] dark:text-[#9E9B93]">
            Preparando tu acceso...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F5F0] px-4 py-10 dark:bg-[#141615]">
      <div className="w-full max-w-[420px] rounded-2xl border border-[#E6E3DC] bg-white p-6 shadow-saac dark:border-[#2B2E2C] dark:bg-[#1C1E1D] sm:p-7">
        <div className="mb-5 flex flex-col items-center text-center">
          <BrandLogo variant="login" />
          <h1 className="mt-3 text-[20px] font-semibold tracking-tight text-[#1C1B18] dark:text-[#F3F2EE]">
            Unirse a una congregación
          </h1>
          <p className="mt-1 text-sm text-[#6E6B63] dark:text-[#9E9B93]">
            Sesión iniciada como <strong>{usuario.email}</strong>
          </p>
        </div>

        {mensajeOk ? (
          <div className="space-y-3 rounded-xl bg-[#E6F2F4] p-4 text-center dark:bg-[#0F2A30]">
            <CheckCircle2
              className="mx-auto h-7 w-7 text-[#005A70] dark:text-[#7DD3DF]"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-[#005A70] dark:text-[#7DD3DF]">
              {mensajeOk}
            </p>
            <p className="text-xs text-[#6E6B63] dark:text-[#9E9B93]">
              Redirigiendo al inicio...
            </p>
          </div>
        ) : (
          <form onSubmit={(e) => void manejarConfirmar(e)} className="space-y-4">
            {error ? (
              <p className="rounded-xl bg-[#FDECEC] p-3 text-sm font-semibold text-[#B91C1C]">
                {error}
              </p>
            ) : null}

            <div>
              <label
                htmlFor="codigo-unirse-qr"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-[#1C1B18] dark:text-[#F3F2EE]"
              >
                <KeyRound className="h-4 w-4 text-[#005A70] dark:text-[#67C6D4]" aria-hidden="true" />
                <span>Código de invitación</span>
              </label>
              <input
                id="codigo-unirse-qr"
                type="text"
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="Ej. RIO-4K9M"
                className="min-h-[48px] w-full rounded-xl border border-[#E6E3DC] bg-[#F7F5F0] px-4 font-mono text-base uppercase tracking-widest text-[#1C1B18] focus:border-[#005A70] focus:bg-white focus:outline-none dark:border-[#2B2E2C] dark:bg-[#242725] dark:text-[#F3F2EE]"
              />
            </div>

            <button
              type="submit"
              disabled={enviando || !codigo.trim()}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#005A70] px-5 text-base font-semibold text-white transition hover:bg-[#004657] disabled:opacity-60"
            >
              <span>{enviando ? "Vinculando..." : "Confirmar y unirme"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="pt-1 text-center">
              <Link
                href="/dashboard"
                className="text-xs font-semibold text-[#6E6B63] transition hover:text-[#005A70] dark:text-[#9E9B93] dark:hover:text-[#67C6D4]"
              >
                Volver al Inicio
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function UnirsePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F5F0] text-sm text-[#6E6B63] dark:bg-[#141615] dark:text-[#9E9B93]">
          Cargando...
        </div>
      }
    >
      <UnirsePorCodigoContent />
    </Suspense>
  );
}
